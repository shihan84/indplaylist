export type Quality = "SD" | "HD" | "FHD" | "UHD" | "Unknown";
export type StreamType = "HLS" | "HTTP" | "Other";

export interface IPTVChannel {
  id: string;
  name: string;
  tvgId: string;
  tvgName: string;
  channelNumber?: number;
  streamUrl: string;
  logoUrl?: string;
  logoPath?: string;
  categoryId: string;
  country?: string;
  language?: string;
  quality?: Quality;
  streamType?: StreamType;
  enabled: boolean;
  featured: boolean;
  sortOrder: number;
  epgId?: string;
  description?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  enabled: boolean;
  icon?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EpgSource {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  lastTestedAt?: string;
  lastTestStatus?: "untested" | "ok" | "failed";
  createdAt: string;
  updatedAt: string;
}

export type CustomPlaylistMode =
  | { kind: "channels"; channelIds: string[] }
  | { kind: "filters"; categoryIds?: string[]; countries?: string[]; languages?: string[]; qualities?: Quality[]; featuredOnly?: boolean };

export interface CustomPlaylist {
  id: string;
  name: string;
  slug: string;
  description?: string;
  mode: CustomPlaylistMode;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settings {
  schemaVersion: number;
  repository: {
    owner: string;
    repo: string;
    branch: string;
    pagesBaseUrl: string;
    publishProxyUrl: string;
  };
  playlist: {
    sortBy: "sortOrder" | "name" | "channelNumber" | "category";
    includeChannelNumbers: boolean;
    includeTvgId: boolean;
    includeLogos: boolean;
    epgUrl: string;
    generateCategoryPlaylists: boolean;
    generateLanguagePlaylists: boolean;
    generateCountryPlaylists: boolean;
  };
  images: {
    maxDimension: number;
    quality: number;
    maxUploadBytes: number;
    defaultFormat: "webp" | "png" | "jpeg";
  };
  preferences: {
    theme: "dark" | "light";
    channelView: "table" | "grid";
    pageSize: number;
    defaultCountry: string;
    defaultLanguage: string;
    sessionTimeoutMinutes: number;
  };
}

export interface LogoAsset {
  /** Repo-relative path, e.g. public/logos/foo-a1b2.webp */
  path: string;
  /** Public URL path relative to base, e.g. logos/foo-a1b2.webp */
  publicPath: string;
  name: string;
  size: number;
  sha?: string;
  /** Base64-encoded content when staged locally and not yet published. */
  pendingContentBase64?: string;
  /** Marked for deletion on next publish. */
  pendingDelete?: boolean;
}

export interface PublishMeta {
  publishedAt: string;
  commitSha?: string;
  channelCount: number;
  playlistFiles: string[];
}

export interface BackupFile {
  schemaVersion: number;
  backupVersion: 1;
  createdAt: string;
  channels: IPTVChannel[];
  categories: Category[];
  epgSources: EpgSource[];
  customPlaylists: CustomPlaylist[];
  settings: Settings;
  logos?: { path: string; contentBase64: string }[];
}

export interface StreamTestResult {
  channelId: string;
  status:
    | "untested"
    | "testing"
    | "reachable"
    | "playback-verified"
    | "network-failure"
    | "cors-inconclusive"
    | "auth-required"
    | "unsupported"
    | "unknown";
  testedAt?: string;
  latencyMs?: number;
  httpStatus?: number;
  error?: string;
}

export interface GitHubUser {
  login: string;
  name: string | null;
  avatarUrl: string;
}

export interface RepoConfig {
  owner: string;
  repo: string;
  branch: string;
  pagesBaseUrl: string;
  publishProxyUrl?: string;
}

export interface RepoFile {
  path: string;
  sha: string;
  content?: string;
}

export interface CommitInfo {
  sha: string;
  message: string;
  author: string;
  date: string;
  url: string;
}
