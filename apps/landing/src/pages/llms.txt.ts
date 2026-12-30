import type { APIRoute } from "astro";
import { COMPARED_ON, comparison } from "../lib/comparison";
import { DESCRIPTION, GUIDE, questions, REPOSITORY, SETUP_PROMPT } from "../lib/copy";

export const GET: APIRoute = () => {
  const raw = REPOSITORY.replace("github.com", "raw.githubusercontent.com");
  const text = `# Tilde

> ${DESCRIPTION}

- [Source code](${REPOSITORY}): TypeScript, Bun and Astro, AGPL-3.0
- [Self-hosting guide](${GUIDE}): what is ready and how to run it
- [Every setting](${raw}/main/docs/self-hosting/configuration.md): the one JSON file a site needs
- [Set up a site](${raw}/main/skills/status-site-setup/SKILL.md): steps for a coding agent
- [Write an incident](${raw}/main/skills/status-incident-write/SKILL.md): steps for a coding agent

## Set it up with a coding agent

${SETUP_PROMPT}

## How it compares (checked ${COMPARED_ON})

| Project | The page is | Emails your visitors | License |
|---|---|---|---|
${comparison.map(({ name, page, email, license }) => `| ${name} | ${page} | ${email} | ${license} |`).join("\n")}

## Questions

${questions.map(({ question, answer }) => `### ${question}\n\n${answer}`).join("\n\n")}
`;
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
