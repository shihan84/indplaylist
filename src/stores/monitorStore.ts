import { create } from "zustand";
import type { StreamTestResult } from "@/types";
import { testBatch } from "@/services/monitor/tester";

interface MonitorState {
  results: Map<string, StreamTestResult>;
  running: boolean;
  done: number;
  total: number;
  abort: AbortController | null;
  runTests: (items: { channelId: string; streamUrl: string }[]) => Promise<void>;
  cancel: () => void;
  clear: () => void;
}

export const useMonitorStore = create<MonitorState>((set, get) => ({
  results: new Map(),
  running: false,
  done: 0,
  total: 0,
  abort: null,
  runTests: async (items) => {
    if (get().running) return;
    const abort = new AbortController();
    const testing = new Map(get().results);
    for (const i of items) testing.set(i.channelId, { channelId: i.channelId, status: "testing" });
    set({ running: true, done: 0, total: items.length, abort, results: testing });
    const res = await testBatch(items, {
      concurrency: 3,
      signal: abort.signal,
      onProgress: (done, total) => set({ done, total }),
    });
    set((s) => {
      const merged = new Map(s.results);
      for (const [k, v] of res) merged.set(k, v);
      return { results: merged, running: false, abort: null };
    });
  },
  cancel: () => {
    get().abort?.abort();
    set({ running: false, abort: null });
  },
  clear: () => set({ results: new Map(), done: 0, total: 0 }),
}));
