type RunOptions = {
  cwd: string;
  environment: Record<string, string | undefined>;
  limitMs: number;
};

export async function runWithLimit(command: string[], options: RunOptions) {
  const child = Bun.spawn(command, {
    cwd: options.cwd,
    env: options.environment,
    stdout: "pipe",
    stderr: "pipe",
    detached: true,
  });
  const limit = setTimeout(() => process.kill(-child.pid, "SIGKILL"), options.limitMs);
  const [output, errors, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  clearTimeout(limit);
  if (exitCode !== 0) console.error(`${output}\n${errors}`);
  return exitCode;
}
