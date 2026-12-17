import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  Tv, CheckCircle2, XCircle, FolderTree, Globe, Languages, Image as ImageIcon, ListMusic,
  ImageOff, Copy, Clock, GitCommitHorizontal, Rocket, PlusCircle, Upload, CloudUpload, AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { usePublishStore } from "@/stores/publishStore";
import { ChannelLogo } from "@/components/channels/ChannelLogo";
import { formatRelative } from "@/utils/date";
import { toast } from "@/stores/toastStore";
import { copyToClipboard } from "@/utils/download";

function StatCard({ label, value, icon: Icon, hint }: { label: string; value: number | string; icon: React.ElementType; hint?: string }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-4 p-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
          <Icon className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-2xl font-semibold tabular-nums">{value}</div>
          <div className="truncate text-xs text-muted-foreground" title={hint}>{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

export function OverviewPage() {
  const { channels, categories, logos, customPlaylists, settings, lastPublishedAt, dirty, source } = useContentStore();
  const { user, readOnly } = useAuthStore();
  const { phase, startPublish } = usePublishStore();

  const stats = useMemo(() => {
    const enabled = channels.filter((c) => c.enabled).length;
    const countries = new Set(channels.map((c) => c.country?.trim()).filter(Boolean));
    const languages = new Set(channels.map((c) => c.language?.trim()).filter(Boolean));
    const missingLogo = channels.filter((c) => !c.logoPath && !c.logoUrl).length;
    const urlCount = new Map<string, number>();
    for (const c of channels) urlCount.set(c.streamUrl, (urlCount.get(c.streamUrl) ?? 0) + 1);
    const dupUrls = [...urlCount.values()].filter((n) => n > 1).length;
    const recent = [...channels].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);
    const byCat = categories
      .map((cat) => ({ name: cat.name, count: channels.filter((c) => c.categoryId === cat.id).length }))
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count);
    const byQuality = ["UHD", "FHD", "HD", "SD", "Unknown"].map((q) => ({
      name: q,
      count: channels.filter((c) => (c.quality ?? "Unknown") === q).length,
    }));
    const added = [...channels].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
    return { enabled, disabled: channels.length - enabled, countries, languages, missingLogo, dupUrls, recent, byCat, byQuality, added };
  }, [channels, categories]);

  const base = settings.repository.pagesBaseUrl;
  const publishing = ["checking-remote", "generating", "uploading", "committing", "verifying", "deploy-pending", "deploy-running"].includes(phase);
  const maxCat = Math.max(1, ...stats.byCat.map((c) => c.count));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-sm text-muted-foreground">
            {source === "github" ? "Connected to GitHub repository" : source === "draft" ? "Working from a recovered draft" : "Local data loaded"}
            {readOnly && " · read-only mode"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild><Link to="/channels/new"><PlusCircle className="h-4 w-4" />Add channel</Link></Button>
          <Button variant="outline" size="sm" asChild><Link to="/import-export"><Upload className="h-4 w-4" />Import M3U</Link></Button>
          {!readOnly && (
            <Button size="sm" onClick={startPublish} disabled={!dirty || publishing || !user}>
              <CloudUpload className="h-4 w-4" />{publishing ? "Publishing…" : "Save & Publish"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Total channels" value={channels.length} icon={Tv} />
        <StatCard label="Enabled" value={stats.enabled} icon={CheckCircle2} />
        <StatCard label="Disabled" value={stats.disabled} icon={XCircle} />
        <StatCard label="Categories" value={categories.length} icon={FolderTree} />
        <StatCard label="Countries" value={stats.countries.size} icon={Globe} />
        <StatCard label="Languages" value={stats.languages.size} icon={Languages} />
        <StatCard label="Uploaded logos" value={logos.filter((l) => !l.pendingDelete).length} icon={ImageIcon} />
        <StatCard label="Custom playlists" value={customPlaylists.length} icon={ListMusic} />
        <StatCard label="Missing logos" value={stats.missingLogo} icon={ImageOff} />
        <StatCard label="Duplicate stream URLs" value={stats.dupUrls} icon={Copy} />
        <StatCard label="Last publish" value={formatRelative(lastPublishedAt ?? undefined)} icon={Rocket} />
        <StatCard label="Data source" value={source} icon={GitCommitHorizontal} />
      </div>

      {stats.dupUrls > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-warning/50 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="h-4 w-4" /> {stats.dupUrls} stream URL(s) are used by more than one channel. Check Channels → bulk cleanup.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-base">Channels by category</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {stats.byCat.length === 0 && <p className="text-sm text-muted-foreground">No channels yet.</p>}
            {stats.byCat.slice(0, 12).map((c) => (
              <div key={c.name} className="space-y-1">
                <div className="flex justify-between text-xs"><span>{c.name}</span><span className="text-muted-foreground">{c.count}</span></div>
                <div className="h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${(c.count / maxCat) * 100}%` }} /></div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Channels by quality</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {stats.byQuality.map((q) => (
              <div key={q.name} className="flex items-center justify-between text-sm">
                <span>{q.name}</span><span className="tabular-nums text-muted-foreground">{q.count}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Playlist URLs</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[`${base}/playlist.m3u`, `${base}/playlist.m3u8`].map((u) => (
              <div key={u} className="flex items-center justify-between gap-2 rounded-md bg-muted px-3 py-2">
                <code className="min-w-0 flex-1 truncate text-xs">{u}</code>
                <button onClick={async () => (await copyToClipboard(u)) ? toast.success("URL copied") : toast.error("Copy failed")} className="text-muted-foreground hover:text-foreground" aria-label="Copy URL">
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <Button variant="link" size="sm" className="px-0" asChild><Link to="/playlists">All playlists →</Link></Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Recently modified channels</CardTitle>
          <Clock className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {stats.recent.length === 0 && <p className="text-sm text-muted-foreground">No channels yet — add one or import an M3U.</p>}
          <div className="divide-y">
            {stats.recent.map((c) => (
              <Link key={c.id} to={`/channels/${c.id}`} className="flex items-center gap-3 py-2 hover:bg-muted/40 rounded px-2 -mx-2">
                <ChannelLogo channel={c} baseUrl={base} logos={logos} size="sm" />
                <span className="flex-1 truncate text-sm font-medium">{c.name}</span>
                <span className="text-xs text-muted-foreground">{formatRelative(c.updatedAt)}</span>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
