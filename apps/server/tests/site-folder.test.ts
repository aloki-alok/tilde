import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openSiteFolder } from "../src/site-folder";

const folders: string[] = [];

function emptyFolder() {
  const folder = mkdtempSync(join(tmpdir(), "status-folder-"));
  folders.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

describe("site folder", () => {
  test("starts from an empty folder", () => {
    const opened = openSiteFolder(emptyFolder());
    expect(opened.isNew).toBe(true);
    expect(opened.site.components).toHaveLength(1);
  });

  test("names the field to fix in a broken config", () => {
    const folder = emptyFolder();
    openSiteFolder(folder);
    const path = join(folder, "status.config.json");
    const config = JSON.parse(readFileSync(path, "utf8"));
    config.domains.primary = "https://status.example.com";
    writeFileSync(path, JSON.stringify(config));
    expect(() => openSiteFolder(folder)).toThrow("/domains/primary");
  });

  test("names a logo file that is missing", () => {
    const folder = emptyFolder();
    openSiteFolder(folder);
    rmSync(join(folder, "assets/logo-dark.svg"));
    expect(() => openSiteFolder(folder)).toThrow("logo-dark.svg");
  });
});
