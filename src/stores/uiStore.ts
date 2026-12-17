import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UiState {
  theme: "dark" | "light";
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  channelView: "table" | "grid";
  pageSize: number;
  setTheme: (t: "dark" | "light") => void;
  toggleSidebar: () => void;
  setMobileNavOpen: (v: boolean) => void;
  setChannelView: (v: "table" | "grid") => void;
  setPageSize: (n: number) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      theme: "dark",
      sidebarCollapsed: false,
      mobileNavOpen: false,
      channelView: "table",
      pageSize: 50,
      setTheme: (theme) => set({ theme }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setChannelView: (channelView) => set({ channelView }),
      setPageSize: (pageSize) => set({ pageSize }),
    }),
    {
      name: "ind-iptv:ui",
      partialize: (s) => ({ theme: s.theme, sidebarCollapsed: s.sidebarCollapsed, channelView: s.channelView, pageSize: s.pageSize }),
    },
  ),
);

export function applyTheme(theme: "dark" | "light") {
  document.documentElement.classList.toggle("dark", theme === "dark");
}
