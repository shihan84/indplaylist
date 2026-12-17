import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Tv, PlusCircle, FolderTree, Image as ImageIcon, ListMusic,
  ArrowLeftRight, Activity, CalendarClock, History, DatabaseBackup, Settings as SettingsIcon, PanelLeftClose, PanelLeftOpen, X,
} from "lucide-react";
import { useUiStore } from "@/stores/uiStore";
import { useContentStore } from "@/stores/contentStore";
import { cn } from "@/utils/cn";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/channels", label: "Channels", icon: Tv },
  { to: "/channels/new", label: "Add Channel", icon: PlusCircle },
  { to: "/categories", label: "Categories", icon: FolderTree },
  { to: "/logos", label: "Logo Library", icon: ImageIcon },
  { to: "/playlists", label: "Playlists", icon: ListMusic },
  { to: "/import-export", label: "Import & Export", icon: ArrowLeftRight },
  { to: "/monitor", label: "Stream Monitor", icon: Activity },
  { to: "/epg", label: "EPG Manager", icon: CalendarClock },
  { to: "/history", label: "GitHub History", icon: History },
  { to: "/backup", label: "Backup & Restore", icon: DatabaseBackup },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

export function Sidebar() {
  const { sidebarCollapsed, toggleSidebar, mobileNavOpen, setMobileNavOpen } = useUiStore();
  const channelCount = useContentStore((s) => s.channels.length);

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3" aria-label="Main navigation">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          onClick={() => setMobileNavOpen(false)}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
              isActive && "bg-accent text-foreground font-medium",
              sidebarCollapsed && "justify-center px-2",
            )
          }
          title={sidebarCollapsed ? label : undefined}
        >
          <Icon className="h-4 w-4 shrink-0" />
          {!sidebarCollapsed && (
            <span className="flex-1 truncate">
              {label}
              {to === "/channels" && channelCount > 0 && (
                <span className="ml-2 text-xs text-muted-foreground">({channelCount})</span>
              )}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden md:flex h-full flex-col border-r bg-sidebar transition-all",
          sidebarCollapsed ? "w-16" : "w-60",
        )}
      >
        <div className={cn("flex h-14 items-center border-b px-4", sidebarCollapsed && "justify-center px-2")}>
          {!sidebarCollapsed && (
            <span className="flex-1 truncate font-semibold tracking-tight">
              IND <span className="text-primary">IPTV</span> Manager
            </span>
          )}
          <button onClick={toggleSidebar} className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>
        {nav}
        {!sidebarCollapsed && (
          <div className="border-t p-3 text-xs text-muted-foreground">
            <div>v1.0 · GitHub-backed</div>
            <div className="mt-0.5">Shresht Broadcasting — Ashish</div>
          </div>
        )}
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileNavOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 border-r bg-sidebar flex flex-col animate-slide-in">
            <div className="flex h-14 items-center border-b px-4">
              <span className="flex-1 font-semibold">IND <span className="text-primary">IPTV</span> Manager</span>
              <button onClick={() => setMobileNavOpen(false)} className="p-1.5 text-muted-foreground hover:text-foreground" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            <div className="border-t p-3 text-xs text-muted-foreground">
              <div>v1.0 · GitHub-backed</div>
              <div className="mt-0.5">Shresht Broadcasting — Ashish</div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
