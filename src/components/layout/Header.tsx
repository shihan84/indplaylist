import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, Search, Sun, Moon, CloudUpload, LogOut, Github, CircleDot, Loader2, Eye } from "lucide-react";
import { useUiStore, applyTheme } from "@/stores/uiStore";
import { useAuthStore } from "@/stores/authStore";
import { useContentStore } from "@/stores/contentStore";
import { usePublishStore } from "@/stores/publishStore";
import { getProxyUrl } from "@/services/proxyPublish";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/utils/cn";

const CRUMBS: Record<string, string> = {
  "/": "Overview",
  "/channels": "Channels",
  "/channels/new": "Add Channel",
  "/categories": "Categories",
  "/logos": "Logo Library",
  "/playlists": "Playlists",
  "/import-export": "Import & Export",
  "/monitor": "Stream Monitor",
  "/epg": "EPG Manager",
  "/history": "GitHub History",
  "/backup": "Backup & Restore",
  "/settings": "Settings",
};

export function Header() {
  const { theme, setTheme, setMobileNavOpen } = useUiStore();
  const { user, readOnly, logout } = useAuthStore();
  const { dirty, channels } = useContentStore();
  const settingsProxy = useContentStore((s) => s.settings.repository.publishProxyUrl);
  const { phase, startPublish } = usePublishStore();
  const proxyAvailable = !!getProxyUrl(settingsProxy);
  const location = useLocation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");

  useEffect(() => applyTheme(theme), [theme]);

  const crumb = CRUMBS[location.pathname] ?? (location.pathname.startsWith("/channels/") ? "Edit Channel" : "Page");
  const publishing = ["validating", "checking-remote", "generating", "uploading", "committing", "verifying", "deploy-pending", "deploy-running"].includes(phase);

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-sidebar px-3 sm:px-4">
      <button className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground md:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>

      <nav className="hidden items-center gap-1 text-sm text-muted-foreground sm:flex" aria-label="Breadcrumb">
        <Link to="/" className="hover:text-foreground">Home</Link>
        <span>/</span>
        <span className="text-foreground font-medium">{crumb}</span>
      </nav>

      <div className="flex-1" />

      <form
        className="relative hidden sm:block"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(`/channels?q=${encodeURIComponent(q)}`);
        }}
      >
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search channels…"
          className="w-40 pl-8 md:w-56"
          aria-label="Search channels"
        />
      </form>

      <div className="flex items-center gap-1.5" title={user ? `Connected as ${user.login}` : "Not connected"}>
        <CircleDot className={cn("h-3.5 w-3.5", user ? "text-success" : "text-muted-foreground")} />
        <span className="hidden text-xs text-muted-foreground lg:inline">{user ? user.login : "offline"}</span>
      </div>

      {dirty && !readOnly && (
        <span className="hidden items-center gap-1.5 rounded-md bg-warning/15 px-2 py-1 text-xs font-medium text-warning sm:flex">
          Unsaved changes
        </span>
      )}

      {!readOnly && (
        <Button size="sm" onClick={() => startPublish()} disabled={!dirty || publishing || (!user && !proxyAvailable)} className="gap-1.5" title={user ? "Save & Publish to GitHub" : proxyAvailable ? "Publish with passphrase" : "Sign in to publish"}>
          {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
          <span className="hidden sm:inline">{publishing ? "Publishing…" : "Save & Publish"}</span>
        </Button>
      )}

      <button
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="rounded-md p-2 text-muted-foreground hover:bg-accent hover:text-foreground"
        aria-label="Toggle theme"
      >
        {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-sm font-medium hover:bg-accent" aria-label="Account menu">
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-8 w-8 rounded-full" />
            ) : readOnly ? (
              <Eye className="h-4 w-4" />
            ) : (
              <Github className="h-4 w-4" />
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            {user ? `Signed in as ${user.login}` : readOnly ? "Read-only preview" : "Not signed in"}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => window.open(`https://github.com/${useContentStore.getState().settings.repository.owner}/${useContentStore.getState().settings.repository.repo}`, "_blank")}>
            <Github className="h-4 w-4" /> View repository
          </DropdownMenuItem>
          {!readOnly && user && (
            <DropdownMenuItem onClick={logout}>
              <LogOut className="h-4 w-4" /> Sign out
            </DropdownMenuItem>
          )}
          {(readOnly || !user) && <DropdownMenuItem onClick={() => navigate("/login")}>Sign in</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {channels.length === 0 && <span className="sr-only">empty library</span>}
    </header>
  );
}
