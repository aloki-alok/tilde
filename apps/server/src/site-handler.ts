import { join, resolve } from "node:path";

const SECURITY_HEADERS = {
  "content-security-policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
};
const YEAR = "public, max-age=31536000, immutable";

type SiteHandlerOptions = {
  pageDirectory: () => string;
  snapshotPath: string;
  forwardApi?: (request: Request) => Promise<Response>;
};

function answer(body: BodyInit | null, status: number, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, ...headers } });
}

const LONGEST_PATH = 1024;

function decodedPath(pathname: string) {
  try {
    const path = decodeURIComponent(pathname);
    return path.includes("\0") || path.length > LONGEST_PATH ? null : path;
  } catch {
    return null;
  }
}

async function pageFile(root: string, pathname: string) {
  const path = resolve(join(root, pathname));
  if (path !== root && !path.startsWith(`${root}/`)) return null;
  const file = Bun.file(pathname.endsWith("/") ? join(path, "index.html") : path);
  if (await file.exists()) return { file, isFolder: false };
  const isFolder = await Bun.file(join(path, "index.html")).exists();
  return isFolder ? { file, isFolder } : null;
}

export function createSiteHandler(options: SiteHandlerOptions) {
  return async function handle(request: Request) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      return options.forwardApi ? options.forwardApi(request) : answer("Not found", 404);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return answer("Method not allowed", 405, { allow: "GET, HEAD" });
    }
    if (pathname === "/current.json") {
      return answer(Bun.file(options.snapshotPath), 200, { "cache-control": "no-cache" });
    }
    const path = decodedPath(pathname);
    const found = path && (await pageFile(resolve(options.pageDirectory()), path));
    if (!found) return answer("Not found", 404);
    if (found.isFolder) {
      return answer(null, 308, { location: `/${pathname.replace(/^\/+/, "")}/` });
    }
    const cache = pathname.startsWith("/assets/") ? YEAR : "no-cache";
    return answer(found.file, 200, { "cache-control": cache });
  };
}
