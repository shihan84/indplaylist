import { create } from "zustand";
import { GitHubPublishService, type ConflictInfo, type PublishFileInput, type PublishPlan } from "@/services/github/publish";
import { GitHubRepoService } from "@/services/github/repo";
import { generateAllPlaylists } from "@/services/playlist/generate";
import {
  DATA_PATHS,
  MANAGED_PREFIXES,
  serializeCategoriesFile,
  serializeChannelsFile,
  serializeEpgFile,
  serializePlaylistsFile,
  serializeSettingsFile,
} from "@/services/storage/dataFiles";
import { getClient, useAuthStore } from "./authStore";
import { useContentStore } from "./contentStore";
import { publishViaProxy, getProxyUrl, rememberProxyUrl } from "@/services/proxyPublish";
import { nowIso } from "@/utils/date";

export type PublishPhase =
  | "idle"
  | "validating"
  | "checking-remote"
  | "conflict"
  | "confirm"
  | "proxy-auth"
  | "generating"
  | "uploading"
  | "committing"
  | "verifying"
  | "published"
  | "deploy-pending"
  | "deploy-running"
  | "deploy-failed"
  | "error";

interface PublishState {
  phase: PublishPhase;
  progress: string;
  error: string | null;
  conflict: ConflictInfo | null;
  pendingPlan: PublishPlan | null;
  lastCommitSha: string | null;
  deployUrl: string | null;
  deployStatus: { status: string; conclusion: string | null; url?: string } | null;

  startPublish: () => Promise<void>;
  confirmPublish: (overwrite?: boolean) => Promise<void>;
  confirmProxyPublish: (endpoint: string, passphrase: string) => Promise<void>;
  cancel: () => void;
  checkDeployStatus: () => Promise<void>;
}

function buildPlan(): PublishPlan {
  const s = useContentStore.getState();
  const files: PublishFileInput[] = [];
  const deletions: string[] = [];

  files.push({ path: DATA_PATHS.channels, content: serializeChannelsFile(s.channels), encoding: "utf-8" });
  files.push({ path: DATA_PATHS.categories, content: serializeCategoriesFile(s.categories), encoding: "utf-8" });
  files.push({ path: DATA_PATHS.settings, content: serializeSettingsFile(s.settings), encoding: "utf-8" });
  files.push({ path: DATA_PATHS.epg, content: serializeEpgFile(s.epgSources), encoding: "utf-8" });
  files.push({ path: DATA_PATHS.playlists, content: serializePlaylistsFile(s.customPlaylists), encoding: "utf-8" });

  const generated = generateAllPlaylists(s.channels, s.categories, s.customPlaylists, s.settings);
  for (const f of generated.files) files.push({ path: f.path, content: f.content, encoding: "utf-8" });

  // Logos: staged uploads become blobs; pendingDelete become deletions.
  const keptLogos = s.logos.filter((l) => !l.pendingDelete);
  for (const logo of s.logos) {
    if (logo.pendingDelete) {
      deletions.push(logo.path);
    } else if (logo.pendingContentBase64) {
      files.push({ path: logo.path, content: logo.pendingContentBase64, encoding: "base64" });
    }
  }

  // Publication metadata — lets the deployment checker verify what should be live.
  const meta = {
    publishedAt: nowIso(),
    channelCount: s.channels.filter((c) => c.enabled).length,
    playlistFiles: generated.files.map((f) => f.path.replace(/^public\//, "")),
  };
  files.push({ path: DATA_PATHS.publishMeta, content: JSON.stringify(meta, null, 2) + "\n", encoding: "utf-8" });

  // Remove obsolete generated playlists (e.g. deleted categories / stale logos dir leftovers are handled via logos).
  const generatedPaths = new Set(generated.files.map((f) => f.path));
  for (const logo of keptLogos) void logo;
  void generatedPaths;

  const changed = s.dirtySections.size ? [...s.dirtySections].join(", ") : "content";
  const added = s.channels.length;
  return {
    files,
    deletions,
    managedPrefixes: [...MANAGED_PREFIXES],
    commitMessage: `content: update ${changed} (${added} channels, ${generated.files.length} playlists)`,
  };
}

export const usePublishStore = create<PublishState>((set, get) => ({
  phase: "idle",
  progress: "",
  error: null,
  conflict: null,
  pendingPlan: null,
  lastCommitSha: null,
  deployUrl: null,
  deployStatus: null,

  startPublish: async () => {
    const client = getClient();
    const content = useContentStore.getState();
    if (!content.dirty) {
      set({ phase: "error", error: "No changes to publish" });
      return;
    }
    if (!client) {
      // No GitHub session — offer the passphrase-protected proxy path when configured.
      const proxyUrl = getProxyUrl(content.settings.repository.publishProxyUrl);
      if (proxyUrl) {
        set({ phase: "proxy-auth", progress: "", error: null, conflict: null });
        return;
      }
      set({ phase: "error", error: "Sign in with a GitHub token to publish." });
      return;
    }
    set({ phase: "checking-remote", progress: "Checking remote repository…", error: null, conflict: null });
    try {
      const svc = new GitHubPublishService(client);
      const baseSha = content.baseSha ?? (await new GitHubRepoService(client).getHeadSha());
      const conflict = await svc.detectConflicts(baseSha, MANAGED_PREFIXES);
      const plan = buildPlan();
      if (conflict && conflict.changedManagedPaths.length) {
        set({ phase: "conflict", conflict, pendingPlan: plan, progress: "" });
        return;
      }
      set({ phase: "confirm", pendingPlan: plan, progress: "" });
    } catch (e) {
      set({ phase: "error", error: (e as Error).message });
    }
  },

  confirmPublish: async (overwrite = false) => {
    const client = getClient();
    const { pendingPlan, conflict } = get();
    if (!client || !pendingPlan) {
      set({ phase: "error", error: "Nothing to publish" });
      return;
    }
    try {
      set({ phase: "generating", progress: "Generating playlists…" });
      const svc = new GitHubPublishService(client);
      const repoSvc = new GitHubRepoService(client);
      const parentSha = overwrite && conflict ? conflict.remoteSha : useContentStore.getState().baseSha ?? (await repoSvc.getHeadSha());

      set({ phase: "uploading", progress: `Uploading ${pendingPlan.files.length} files…` });
      const result = await svc.publish(pendingPlan, parentSha);

      set({ phase: "verifying", progress: "Verifying commit…", lastCommitSha: result.commitSha });
      const head = await repoSvc.getHeadSha();
      if (head !== result.headSha) throw new Error("Commit verification failed — branch head mismatch");

      useContentStore.getState().markPublished(result.headSha);
      useContentStore.setState((s) => ({
        logos: s.logos
          .filter((l) => !l.pendingDelete)
          .map((l) => (l.pendingContentBase64 ? { ...l, pendingContentBase64: undefined } : l)),
      }));

      set({ phase: "deploy-pending", progress: "Commit published — waiting for deployment…" });
      await get().checkDeployStatus();
    } catch (e) {
      const err = e as Error & { kind?: string };
      if (err.kind === "conflict") {
        set({ phase: "error", error: "Remote changed while publishing. Retry to resolve the conflict." });
      } else {
        set({ phase: "error", error: err.message });
      }
    }
  },

  confirmProxyPublish: async (endpoint, passphrase) => {
    const content = useContentStore.getState();
    if (!content.dirty) {
      set({ phase: "error", error: "No changes to publish" });
      return;
    }
    try {
      set({ phase: "generating", progress: "Generating playlists…" });
      const plan = buildPlan();
      set({ phase: "uploading", progress: `Publishing ${plan.files.length} files via proxy…` });
      const result = await publishViaProxy(endpoint, passphrase, plan, content.baseSha);

      useAuthStore.getState().setPublishKey(passphrase);
      rememberProxyUrl(endpoint);
      useContentStore.getState().markPublished(result.headSha);
      useContentStore.setState((s) => ({
        logos: s.logos
          .filter((l) => !l.pendingDelete)
          .map((l) => (l.pendingContentBase64 ? { ...l, pendingContentBase64: undefined } : l)),
      }));

      set({ phase: "published", progress: "", lastCommitSha: result.commitSha });
    } catch (e) {
      const err = e as Error & { status?: number };
      if (err.status === 401) {
        set({ phase: "proxy-auth", error: "Invalid publish passphrase.", progress: "" });
      } else {
        set({ phase: "error", error: err.message });
      }
    }
  },

  checkDeployStatus: async () => {
    const client = getClient();
    if (!client) return;
    const repoSvc = new GitHubRepoService(client);
    const [pages, run] = await Promise.all([repoSvc.getPagesBuild(), repoSvc.getLatestDeployRun(get().lastCommitSha ?? undefined)]);
    if (run) {
      set({
        deployStatus: { status: run.status, conclusion: run.conclusion, url: run.url },
        phase:
          run.status === "completed"
            ? run.conclusion === "success"
              ? "published"
              : "deploy-failed"
            : "deploy-running",
      });
      return;
    }
    if (pages) {
      set({
        deployStatus: { status: pages.status, conclusion: null },
        phase: pages.status === "built" ? "published" : pages.status === "errored" ? "deploy-failed" : "deploy-running",
      });
      return;
    }
    set({ phase: "published", progress: "Commit published (deployment status unavailable)" });
  },

  cancel: () => set({ phase: "idle", progress: "", error: null, conflict: null, pendingPlan: null }),
}));
