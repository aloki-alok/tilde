import { resolve } from "node:path";
import type { SiteConfig } from "@uptime-status/domain";

const MAIL_PORT = 3001;
const mailEntry = resolve(import.meta.dir, "../../api/src/server.ts");

type MailServiceOptions = {
  site: SiteConfig;
  siteFolder: string;
  sitePath: string;
  databasePath: string;
  onExit: (exitCode: number) => void;
};

export function startMailService(options: MailServiceOptions) {
  const child = Bun.spawn(["bun", mailEntry], {
    env: {
      STATUS_PUBLIC_BASE_URL: `https://${options.site.domains.primary}`,
      ...process.env,
      STATUS_SITE_CONFIG: options.sitePath,
      STATUS_SITE_ROOT: options.siteFolder,
      STATUS_DATABASE: options.databasePath,
      PORT: String(MAIL_PORT),
    },
    stdout: "inherit",
    stderr: "inherit",
    onExit: (_child, exitCode) => options.onExit(exitCode ?? 1),
  });
  return { stop: () => child.kill() };
}

export function forwardToMailService(request: Request, visitorAddress: string) {
  const { pathname, search } = new URL(request.url);
  const headers = new Headers(request.headers);
  if (!headers.has("x-forwarded-for")) headers.set("x-forwarded-for", visitorAddress);
  return fetch(`http://127.0.0.1:${MAIL_PORT}${pathname}${search}`, {
    method: request.method,
    headers,
    body: request.body,
    redirect: "manual",
  });
}
