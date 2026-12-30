import { join } from "node:path";
import {
  doctorSite,
  fillSiteFolder,
  formatIssues,
  validateSiteFile,
} from "@uptime-status/cli/commands";

export function openSiteFolder(folder: string) {
  const isNew = fillSiteFolder(folder);
  const sitePath = join(folder, "status.config.json");
  const result = validateSiteFile(sitePath);
  if (!result.ok) {
    throw new Error(`Fix status.config.json, then start again:\n${formatIssues(result.issues)}`);
  }
  const missingFiles = doctorSite({ sitePath }).filter(
    (check) => !check.ok && check.name.startsWith("Asset "),
  );
  if (missingFiles.length > 0) {
    const lines = missingFiles.map((check) => `${check.name}: ${check.message}`);
    throw new Error(`Add these files, then start again:\n${lines.join("\n")}`);
  }
  return { site: result.config, isNew };
}
