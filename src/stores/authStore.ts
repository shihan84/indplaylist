import { create } from "zustand";
import type { GitHubUser, RepoConfig } from "@/types";
import type { GitHubClient } from "@/services/github";

interface AuthState {
  /** Token lives ONLY in this in-memory store — never persisted. */
  token: string | null;
  user: GitHubUser | null;
  /** Session-scoped publish passphrase for the proxy endpoint — memory only. */
  publishKey: string | null;
  readOnly: boolean;
  lastActivity: number;
  sessionTimeoutMinutes: number;
  setSession: (token: string, user: GitHubUser, client: GitHubClient) => void;
  setPublishKey: (key: string | null) => void;
  setReadOnly: (v: boolean) => void;
  touch: () => void;
  isExpired: () => boolean;
  logout: () => void;
  setSessionTimeout: (minutes: number) => void;
}

let clientRef: GitHubClient | null = null;
export const getClient = () => clientRef;
export const clearClient = () => {
  clientRef = null;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  token: null,
  user: null,
  publishKey: null,
  readOnly: false,
  lastActivity: Date.now(),
  sessionTimeoutMinutes: 60,
  setSession: (token, user, client) => {
    clientRef = client;
    set({ token, user, readOnly: false, lastActivity: Date.now() });
  },
  setPublishKey: (key) => set({ publishKey: key }),
  setReadOnly: (v) => set({ readOnly: v, lastActivity: Date.now() }),
  touch: () => set({ lastActivity: Date.now() }),
  isExpired: () => {
    const { token, lastActivity, sessionTimeoutMinutes } = get();
    if (!token) return false;
    return Date.now() - lastActivity > sessionTimeoutMinutes * 60_000;
  },
  logout: () => {
    clientRef = null;
    set({ token: null, user: null, publishKey: null, readOnly: false });
  },
  setSessionTimeout: (m) => set({ sessionTimeoutMinutes: m }),
}));

export function getRepoConfig(defaults: RepoConfig, settings?: { repository: RepoConfig } | null): RepoConfig {
  return settings?.repository ?? defaults;
}
