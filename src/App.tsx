import { useEffect } from "react";
import { createHashRouter, RouterProvider, Navigate, Outlet } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { LoginPage } from "@/pages/LoginPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { ChannelsPage } from "@/pages/ChannelsPage";
import { ChannelFormPage } from "@/pages/ChannelFormPage";
import { CategoriesPage } from "@/pages/CategoriesPage";
import { LogosPage } from "@/pages/LogosPage";
import { PlaylistsPage } from "@/pages/PlaylistsPage";
import { ImportExportPage } from "@/pages/ImportExportPage";
import { MonitorPage } from "@/pages/MonitorPage";
import { EpgPage } from "@/pages/EpgPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { BackupPage } from "@/pages/BackupPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { useContentStore } from "@/stores/contentStore";
import { Loader2 } from "lucide-react";

function Boot() {
  const loaded = useContentStore((s) => s.loaded);
  const loading = useContentStore((s) => s.loading);

  useEffect(() => {
    const s = useContentStore.getState();
    if (s.loaded || s.loading) return;
    // Restore an unpublished draft if one exists; otherwise load local bundled data.
    if (!s.restoreDraftIfAny()) void s.loadLocal();
  }, []);

  if (!loaded || loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="flex items-center gap-3 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading library…
        </div>
      </div>
    );
  }
  return <Outlet />;
}

const router = createHashRouter([
  { path: "/login", element: <LoginPage /> },
  {
    element: <Boot />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: "/", element: <OverviewPage /> },
          { path: "/channels", element: <ChannelsPage /> },
          { path: "/channels/new", element: <ChannelFormPage /> },
          { path: "/channels/:id", element: <ChannelFormPage /> },
          { path: "/categories", element: <CategoriesPage /> },
          { path: "/logos", element: <LogosPage /> },
          { path: "/playlists", element: <PlaylistsPage /> },
          { path: "/import-export", element: <ImportExportPage /> },
          { path: "/monitor", element: <MonitorPage /> },
          { path: "/epg", element: <EpgPage /> },
          { path: "/history", element: <HistoryPage /> },
          { path: "/backup", element: <BackupPage /> },
          { path: "/settings", element: <SettingsPage /> },
        ],
      },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
