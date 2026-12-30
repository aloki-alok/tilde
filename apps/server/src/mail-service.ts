import { resolve } from "node:path";

const mailEntry = resolve(import.meta.dir, "../../api/src/server.ts");

type MailProcess = { stop: () => void };

type MailServiceOptions = {
  start: (onExit: (exitCode: number) => void) => MailProcess;
  restartAfterMs: number;
  port: number;
  log: (line: Record<string, unknown>) => void;
};

export function startMailProcess(
  environment: Record<string, string | undefined>,
  onExit: (exitCode: number) => void,
): MailProcess {
  const child = Bun.spawn(["bun", mailEntry], {
    env: environment,
    stdout: "inherit",
    stderr: "inherit",
    onExit: (_child, exitCode) => onExit(exitCode ?? 1),
  });
  return { stop: () => child.kill() };
}

export function createMailService({ start, restartAfterMs, port, log }: MailServiceOptions) {
  let isStopping = false;
  let restart: Timer | undefined;
  let running = start(onExit);

  function onExit(exitCode: number) {
    if (isStopping) return;
    log({ kind: "mail.stopped", exitCode, restartsInSeconds: restartAfterMs / 1000 });
    restart = setTimeout(() => {
      running = start(onExit);
    }, restartAfterMs);
  }

  return {
    async forward(request: Request, visitor: string) {
      const { pathname, search } = new URL(request.url);
      const headers = new Headers(request.headers);
      headers.set("x-forwarded-for", visitor);
      try {
        return await fetch(`http://127.0.0.1:${port}${pathname}${search}`, {
          method: request.method,
          headers,
          body: request.body,
          redirect: "manual",
        });
      } catch (error) {
        log({ kind: "mail.unreachable", message: String(error) });
        return new Response("Email updates are not available right now", { status: 503 });
      }
    },
    stop() {
      isStopping = true;
      clearTimeout(restart);
      running.stop();
    },
  };
}
