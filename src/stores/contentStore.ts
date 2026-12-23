import { create } from "zustand";
import type { Category, CustomPlaylist, EpgSource, IPTVChannel, LogoAsset, Settings } from "@/types";
import { channelSchema } from "@/schemas/channel";
import { createId } from "@/utils/id";
import { nowIso } from "@/utils/date";
import { slugify, uniqueSlug } from "@/utils/slug";
import {
  DATA_PATHS,
  loadLocalData,
  parseCategoriesFile,
  parseChannelsFile,
  parseEpgFile,
  parsePlaylistsFile,
  parseSettingsFile,
} from "@/services/storage/dataFiles";
import { clearDraft, loadDraft, saveDraft } from "@/services/storage/drafts";
import { GitHubRepoService } from "@/services/github/repo";
import { getClient } from "./authStore";
import { toast } from "./toastStore";
import type { GitHubClient } from "@/services/github";

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: 1,
  repository: {
    owner: "shihan84",
    repo: "indplaylist",
    branch: "main",
    pagesBaseUrl: "https://shihan84.github.io/indplaylist", publishProxyUrl: "",
  },
  playlist: {
    sortBy: "sortOrder",
    includeChannelNumbers: true,
    includeTvgId: true,
    includeLogos: true,
    epgUrl: "",
    generateCategoryPlaylists: true,
    generateLanguagePlaylists: true,
    generateCountryPlaylists: true,
  },
  images: { maxDimension: 512, quality: 0.85, maxUploadBytes: 5 * 1024 * 1024, defaultFormat: "webp" },
  preferences: {
    theme: "dark",
    channelView: "table",
    pageSize: 50,
    defaultCountry: "India",
    defaultLanguage: "Hindi",
    sessionTimeoutMinutes: 60,
  },
};

interface ContentState {
  loaded: boolean;
  loading: boolean;
  source: "none" | "local" | "github" | "draft";
  baseSha: string | null;
  lastPublishedAt: string | null;
  channels: IPTVChannel[];
  categories: Category[];
  settings: Settings;
  epgSources: EpgSource[];
  customPlaylists: CustomPlaylist[];
  logos: LogoAsset[];
  dirty: boolean;
  dirtySections: Set<string>;

  loadLocal: () => Promise<void>;
  loadFromGitHub: (client: GitHubClient) => Promise<void>;
  restoreDraftIfAny: () => boolean;
  markDirty: (section: string) => void;
  discardChanges: () => Promise<void>;
  snapshotDraft: () => void;
  markPublished: (headSha: string) => void;
  setLibrary: (data: Partial<Pick<ContentState, "channels" | "categories" | "settings" | "epgSources" | "customPlaylists" | "logos">>, baseSha?: string | null) => void;

  // channels
  upsertChannel: (ch: Partial<IPTVChannel> & { name: string; streamUrl: string; categoryId: string }) => IPTVChannel;
  deleteChannels: (ids: string[]) => void;
  setChannelEnabled: (ids: string[], enabled: boolean) => void;
  updateChannels: (ids: string[], patch: Partial<IPTVChannel>) => void;
  reorderChannels: (categoryId: string, orderedIds: string[]) => void;

  // categories
  upsertCategory: (c: Partial<Category> & { name: string }) => Category;
  deleteCategories: (ids: string[]) => void;
  reorderCategories: (orderedIds: string[]) => void;
  mergeCategory: (fromId: string, toId: string) => void;

  // epg / playlists / settings / logos
  upsertEpgSource: (s: Partial<EpgSource> & { name: string; url: string }) => EpgSource;
  deleteEpgSource: (id: string) => void;
  upsertCustomPlaylist: (p: Partial<CustomPlaylist> & { name: string; mode: CustomPlaylist["mode"] }) => CustomPlaylist;
  deleteCustomPlaylist: (id: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  addLogo: (logo: LogoAsset) => void;
  markLogoDeleted: (path: string) => void;
  setLogos: (logos: LogoAsset[]) => void;
}

let lastRemote: Pick<ContentState, "channels" | "categories" | "settings" | "epgSources" | "customPlaylists" | "logos"> | null = null;

export const useContentStore = create<ContentState>((set, get) => ({
  loaded: false,
  loading: false,
  source: "none",
  baseSha: null,
  lastPublishedAt: null,
  channels: [],
  categories: [],
  settings: DEFAULT_SETTINGS,
  epgSources: [],
  customPlaylists: [],
  logos: [],
  dirty: false,
  dirtySections: new Set<string>(),

  setLibrary: (data, baseSha) => {
    set((s) => ({
      ...data,
      baseSha: baseSha !== undefined ? baseSha : s.baseSha,
      dirty: false,
      dirtySections: new Set(),
      loaded: true,
    }));
    lastRemote = {
      channels: data.channels ?? get().channels,
      categories: data.categories ?? get().categories,
      settings: data.settings ?? get().settings,
      epgSources: data.epgSources ?? get().epgSources,
      customPlaylists: data.customPlaylists ?? get().customPlaylists,
      logos: data.logos ?? get().logos,
    };
  },

  loadLocal: async () => {
    set({ loading: true });
    try {
      const data = await loadLocalData();
      get().setLibrary(
        {
          channels: data.channels ?? [],
          categories: data.categories ?? [],
          settings: data.settings ?? DEFAULT_SETTINGS,
          epgSources: data.epgSources ?? [],
          customPlaylists: data.customPlaylists ?? [],
          logos: [],
        },
        null,
      );
      set({ source: "local" });
    } finally {
      set({ loading: false });
    }
  },

  loadFromGitHub: async (client) => {
    set({ loading: true });
    try {
      const svc = new GitHubRepoService(client);
      const headSha = await svc.getHeadSha();
      const [channelsF, categoriesF, settingsF, epgF, playlistsF, metaF, logoFiles] = await Promise.all([
        svc.getFileText(DATA_PATHS.channels, headSha),
        svc.getFileText(DATA_PATHS.categories, headSha),
        svc.getFileText(DATA_PATHS.settings, headSha),
        svc.getFileText(DATA_PATHS.epg, headSha),
        svc.getFileText(DATA_PATHS.playlists, headSha),
        svc.getFileText(DATA_PATHS.publishMeta, headSha),
        svc.listDir(DATA_PATHS.logosDir),
      ]);
      get().setLibrary(
        {
          channels: channelsF ? parseChannelsFile(channelsF.content) : [],
          categories: categoriesF ? parseCategoriesFile(categoriesF.content) : [],
          settings: settingsF ? parseSettingsFile(settingsF.content) : DEFAULT_SETTINGS,
          epgSources: epgF ? parseEpgFile(epgF.content) : [],
          customPlaylists: playlistsF ? parsePlaylistsFile(playlistsF.content) : [],
          logos: logoFiles.map((f) => ({
            path: f.path,
            publicPath: f.path.replace(/^public\//, ""),
            name: f.path.split("/").pop() ?? f.path,
            size: f.size,
            sha: f.sha,
          })),
        },
        headSha,
      );
      const meta = metaF ? (JSON.parse(metaF.content) as { publishedAt?: string }) : null;
      set({ source: "github", lastPublishedAt: meta?.publishedAt ?? null });
    } finally {
      set({ loading: false });
    }
  },

  restoreDraftIfAny: () => {
    const draft = loadDraft();
    if (!draft) return false;
    const s = get();
    s.setLibrary(
      {
        channels: draft.channels as IPTVChannel[],
        categories: draft.categories as Category[],
        settings: (draft.settings as Settings) ?? DEFAULT_SETTINGS,
        epgSources: draft.epgSources as EpgSource[],
        customPlaylists: draft.customPlaylists as CustomPlaylist[],
        logos: draft.logos as LogoAsset[],
      },
      draft.baseSha,
    );
    set({ source: "draft", dirty: true, dirtySections: new Set(["draft-restore"]) });
    return true;
  },

  markDirty: (section) => {
    set((s) => {
      const sections = new Set(s.dirtySections);
      sections.add(section);
      return { dirty: true, dirtySections: sections };
    });
    get().snapshotDraft();
  },

  discardChanges: async () => {
    const s = get();
    if (lastRemote) {
      set({ ...lastRemote, dirty: false, dirtySections: new Set() });
      clearDraft();
      return;
    }
    if (s.source === "github") {
      const client = getClient();
      if (client) {
        await s.loadFromGitHub(client);
        clearDraft();
        return;
      }
    }
    await s.loadLocal();
    clearDraft();
  },

  snapshotDraft: () => {
    const s = get();
    saveDraft({
      savedAt: nowIso(),
      baseSha: s.baseSha,
      channels: s.channels,
      categories: s.categories,
      settings: s.settings,
      epgSources: s.epgSources,
      customPlaylists: s.customPlaylists,
      logos: s.logos,
    });
  },

  markPublished: (headSha) => {
    set({ baseSha: headSha, dirty: false, dirtySections: new Set(), lastPublishedAt: nowIso(), source: "github" });
    lastRemote = {
      channels: get().channels,
      categories: get().categories,
      settings: get().settings,
      epgSources: get().epgSources,
      customPlaylists: get().customPlaylists,
      logos: get().logos,
    };
    clearDraft();
  },

  upsertChannel: (input) => {
    const s = get();
    const now = nowIso();
    let result: IPTVChannel;
    if (input.id && s.channels.some((c) => c.id === input.id)) {
      result = { ...s.channels.find((c) => c.id === input.id)!, ...input, updatedAt: now } as IPTVChannel;
      channelSchema.parse(result);
      set({ channels: s.channels.map((c) => (c.id === result.id ? result : c)) });
    } else {
      const maxOrder = Math.max(0, ...s.channels.map((c) => c.sortOrder));
      result = channelSchema.parse({
        id: createId(),
        tvgId: input.tvgId ?? "",
        tvgName: input.tvgName ?? "",
        enabled: true,
        featured: false,
        sortOrder: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
        ...input,
      });
      set({ channels: [...s.channels, result] });
    }
    s.markDirty("channels");
    return result;
  },

  deleteChannels: (ids) => {
    const idSet = new Set(ids);
    set((s) => ({ channels: s.channels.filter((c) => !idSet.has(c.id)) }));
    get().markDirty("channels");
  },

  setChannelEnabled: (ids, enabled) => {
    const idSet = new Set(ids);
    const now = nowIso();
    set((s) => ({
      channels: s.channels.map((c) => (idSet.has(c.id) ? { ...c, enabled, updatedAt: now } : c)),
    }));
    get().markDirty("channels");
  },

  updateChannels: (ids, patch) => {
    const idSet = new Set(ids);
    const now = nowIso();
    set((s) => ({
      channels: s.channels.map((c) => (idSet.has(c.id) ? { ...c, ...patch, id: c.id, updatedAt: now } : c)),
    }));
    get().markDirty("channels");
  },

  reorderChannels: (categoryId, orderedIds) => {
    const order = new Map(orderedIds.map((id, i) => [id, i]));
    const now = nowIso();
    set((s) => ({
      channels: s.channels.map((c) =>
        c.categoryId === categoryId && order.has(c.id) ? { ...c, sortOrder: order.get(c.id)!, updatedAt: now } : c,
      ),
    }));
    get().markDirty("channels");
  },

  upsertCategory: (input) => {
    const s = get();
    const now = nowIso();
    let result: Category;
    if (input.id && s.categories.some((c) => c.id === input.id)) {
      const existing = s.categories.find((c) => c.id === input.id)!;
      result = { ...existing, ...input, updatedAt: now } as Category;
      set({ categories: s.categories.map((c) => (c.id === result.id ? result : c)) });
    } else {
      const slug = uniqueSlug(slugify(input.name), s.categories.map((c) => c.slug));
      const maxOrder = Math.max(-1, ...s.categories.map((c) => c.sortOrder));
      result = {
        id: createId(),
        name: input.name,
        slug,
        description: input.description,
        sortOrder: maxOrder + 1,
        enabled: input.enabled ?? true,
        icon: input.icon,
        createdAt: now,
        updatedAt: now,
      };
      set({ categories: [...s.categories, result] });
    }
    s.markDirty("categories");
    return result;
  },

  deleteCategories: (ids) => {
    const idSet = new Set(ids);
    const used = get().channels.filter((c) => idSet.has(c.categoryId));
    if (used.length) {
      toast.error("Category is not empty", `${used.length} channel(s) still use it. Move or merge first.`);
      return;
    }
    set((s) => ({ categories: s.categories.filter((c) => !idSet.has(c.id)) }));
    get().markDirty("categories");
  },

  reorderCategories: (orderedIds) => {
    const order = new Map(orderedIds.map((id, i) => [id, i]));
    const now = nowIso();
    set((s) => ({
      categories: s.categories.map((c) => (order.has(c.id) ? { ...c, sortOrder: order.get(c.id)!, updatedAt: now } : c)),
    }));
    get().markDirty("categories");
  },

  mergeCategory: (fromId, toId) => {
    const now = nowIso();
    set((s) => ({
      channels: s.channels.map((c) => (c.categoryId === fromId ? { ...c, categoryId: toId, updatedAt: now } : c)),
      categories: s.categories.filter((c) => c.id !== fromId),
    }));
    get().markDirty("categories");
    get().markDirty("channels");
  },

  upsertEpgSource: (input) => {
    const s = get();
    const now = nowIso();
    let result: EpgSource;
    if (input.id && s.epgSources.some((e) => e.id === input.id)) {
      result = { ...s.epgSources.find((e) => e.id === input.id)!, ...input, updatedAt: now } as EpgSource;
      set({ epgSources: s.epgSources.map((e) => (e.id === result.id ? result : e)) });
    } else {
      result = {
        id: createId(),
        name: input.name,
        url: input.url,
        enabled: input.enabled ?? true,
        createdAt: now,
        updatedAt: now,
      };
      set({ epgSources: [...s.epgSources, result] });
    }
    s.markDirty("epg");
    return result;
  },

  deleteEpgSource: (id) => {
    set((s) => ({ epgSources: s.epgSources.filter((e) => e.id !== id) }));
    get().markDirty("epg");
  },

  upsertCustomPlaylist: (input) => {
    const s = get();
    const now = nowIso();
    let result: CustomPlaylist;
    if (input.id && s.customPlaylists.some((p) => p.id === input.id)) {
      result = { ...s.customPlaylists.find((p) => p.id === input.id)!, ...input, updatedAt: now } as CustomPlaylist;
      set({ customPlaylists: s.customPlaylists.map((p) => (p.id === result.id ? result : p)) });
    } else {
      const slug = uniqueSlug(slugify(input.name), s.customPlaylists.map((p) => p.slug));
      result = {
        id: createId(),
        name: input.name,
        slug,
        description: input.description,
        mode: input.mode,
        enabled: input.enabled ?? true,
        createdAt: now,
        updatedAt: now,
      };
      set({ customPlaylists: [...s.customPlaylists, result] });
    }
    s.markDirty("playlists");
    return result;
  },

  deleteCustomPlaylist: (id) => {
    set((s) => ({ customPlaylists: s.customPlaylists.filter((p) => p.id !== id) }));
    get().markDirty("playlists");
  },

  updateSettings: (patch) => {
    set((s) => ({
      settings: {
        ...s.settings,
        ...patch,
        repository: { ...s.settings.repository, ...patch.repository },
        playlist: { ...s.settings.playlist, ...patch.playlist },
        images: { ...s.settings.images, ...patch.images },
        preferences: { ...s.settings.preferences, ...patch.preferences },
      },
    }));
    get().markDirty("settings");
  },

  addLogo: (logo) => {
    set((s) => ({ logos: [...s.logos.filter((l) => l.path !== logo.path), logo] }));
    get().markDirty("logos");
  },

  markLogoDeleted: (path) => {
    set((s) => ({ logos: s.logos.map((l) => (l.path === path ? { ...l, pendingDelete: true } : l)) }));
    get().markDirty("logos");
  },

  setLogos: (logos) => {
    set({ logos });
    get().markDirty("logos");
  },
}));
