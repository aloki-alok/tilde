import type { StatusSnapshot } from "@uptime-status/domain";

type PageBuildsOptions = {
  build: () => Promise<string>;
  onFailure: (error: unknown) => void;
};

function writtenContent(snapshotText: string) {
  const snapshot = JSON.parse(snapshotText) as StatusSnapshot;
  return JSON.stringify([
    snapshot.generatedAt.slice(0, 10),
    snapshot.activeIncidents,
    snapshot.scheduledMaintenance,
    snapshot.recentEvents,
  ]);
}

export function createPageBuilds({ build, onFailure }: PageBuildsOptions) {
  let page: string | null = null;
  let builtContent = "";
  let queue = Promise.resolve();

  async function buildIfChanged(content: string) {
    if (content === builtContent) return;
    try {
      page = await build();
      builtContent = content;
    } catch (error) {
      onFailure(error);
    }
  }

  return {
    current: () => page,
    update(snapshotText: string) {
      const content = writtenContent(snapshotText);
      queue = queue.then(() => buildIfChanged(content));
      return queue;
    },
  };
}
