import { cpSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { type BuildRunner, buildSite } from "@uptime-status/cli/commands";
import type { SiteConfig } from "@uptime-status/domain";
import { MonitorStore } from "@uptime-status/monitor";
import { createMonitorApp } from "@uptime-status/monitor-app/app";
import { createFilesystemSink } from "@uptime-status/monitor-app/sink";
import { createMailService, startMailProcess } from "./mail-service";
import { createPageBuilds } from "./page-builds";
import { openSiteFolder } from "./site-folder";
import { createSiteHandler } from "./site-handler";
import { visitorAddress } from "./visitor-address";

const MAIL_PORT = 3001;
const MAIL_RESTART_MS = 30_000;
const BUILD_LIMIT_MS = 120_000;

type Paths = ReturnType<typeof sitePaths>;

function sitePaths(folder: string) {
  const data = join(folder, "data");
  return {
    folder,
    data,
    config: join(folder, "status.config.json"),
    database: join(data, "monitor.db"),
    snapshot: join(data, "current.json"),
    pages: join(data, "pages"),
  };
}

function log(line: Record<string, unknown>) {
  console.log(JSON.stringify(line));
}

const quietBuild: BuildRunner = async ({ command, cwd, environment }) => {
  const child = Bun.spawn(command, {
    cwd,
    env: environment,
    stdout: "pipe",
    stderr: "pipe",
    timeout: BUILD_LIMIT_MS,
  });
  const [output, errors, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exitCode !== 0) console.error(`${output}\n${errors}`);
  return exitCode;
};

function pageBuilder(paths: Paths) {
  let count = 0;
  rmSync(paths.pages, { recursive: true, force: true });
  return async function build() {
    const output = await buildSite(
      { sitePath: paths.config, snapshotPath: paths.snapshot },
      quietBuild,
    );
    count += 1;
    const page = join(paths.pages, String(count));
    cpSync(output, page, { recursive: true });
    rmSync(join(paths.pages, String(count - 2)), { recursive: true, force: true });
    return page;
  };
}

function startMonitor(site: SiteConfig, paths: Paths) {
  const files = createFilesystemSink(paths.data);
  const pages = createPageBuilds({
    build: pageBuilder(paths),
    onFailure: (error) => log({ kind: "page.build_failed", message: String(error) }),
  });
  const monitor = createMonitorApp({
    site,
    store: new MonitorStore(paths.database),
    log,
    sink: {
      async publish(name, body) {
        await files.publish(name, body);
        await pages.update(body);
      },
    },
  });
  return { monitor, pages };
}

function mailEnvironment(site: SiteConfig, paths: Paths) {
  return {
    STATUS_PUBLIC_BASE_URL: `https://${site.domains.primary}`,
    ...process.env,
    STATUS_SITE_CONFIG: paths.config,
    STATUS_SITE_ROOT: paths.folder,
    STATUS_DATABASE: paths.database,
    HOST: "127.0.0.1",
    PORT: String(MAIL_PORT),
  };
}

async function main() {
  const paths = sitePaths(resolve(process.argv[2] ?? "my-status"));
  const port = Number(process.env.PORT ?? 8080);
  const { site, isNew } = openSiteFolder(paths.folder);
  if (isNew) console.log("Wrote a starter site. Edit status.config.json, then restart.");
  mkdirSync(paths.data, { recursive: true });

  const { monitor, pages } = startMonitor(site, paths);
  await monitor.checkAll();
  await monitor.publish();
  const firstPage = pages.current();
  if (!firstPage) throw new Error("The page did not build, so there is nothing to serve");
  monitor.start();

  const mail = site.subscriptions.enabled
    ? createMailService({
        start: (onExit) => startMailProcess(mailEnvironment(site, paths), onExit),
        restartAfterMs: MAIL_RESTART_MS,
        port: MAIL_PORT,
        log,
      })
    : null;

  const server = Bun.serve({
    port,
    fetch(request, bunServer) {
      const connection = bunServer.requestIP(request)?.address ?? "";
      const visitor = visitorAddress(connection, request.headers.get("x-forwarded-for"));
      const handle = createSiteHandler({
        pageDirectory: () => pages.current() ?? firstPage,
        snapshotPath: paths.snapshot,
        forwardApi: mail ? (forwarded) => mail.forward(forwarded, visitor) : undefined,
      });
      return handle(request);
    },
  });
  console.log(`Your status page is ready on port ${server.port}`);

  function shutdown() {
    monitor.stop();
    mail?.stop();
    server.stop(true);
    process.exit(0);
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
