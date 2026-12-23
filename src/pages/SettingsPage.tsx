import { Save } from "lucide-react";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useUiStore, applyTheme } from "@/stores/uiStore";
import { toast } from "@/stores/toastStore";

export function SettingsPage() {
  const { settings, updateSettings } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const { theme, setTheme, channelView, setChannelView, pageSize, setPageSize } = useUiStore();
  const dis = !!readOnly;

  const num = (v: string, fallback: number) => (Number.isFinite(Number(v)) && v !== "" ? Number(v) : fallback);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">Repository</CardTitle><CardDescription>Changes here are published with the next commit.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Owner</Label><Input value={settings.repository.owner} disabled={dis} onChange={(e) => updateSettings({ repository: { ...settings.repository, owner: e.target.value } })} /></div>
          <div className="space-y-1.5"><Label>Repository</Label><Input value={settings.repository.repo} disabled={dis} onChange={(e) => updateSettings({ repository: { ...settings.repository, repo: e.target.value } })} /></div>
          <div className="space-y-1.5"><Label>Branch</Label><Input value={settings.repository.branch} disabled={dis} onChange={(e) => updateSettings({ repository: { ...settings.repository, branch: e.target.value } })} /></div>
          <div className="space-y-1.5"><Label>Pages base URL</Label><Input value={settings.repository.pagesBaseUrl} disabled={dis} onChange={(e) => updateSettings({ repository: { ...settings.repository, pagesBaseUrl: e.target.value } })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label>Publish proxy endpoint (optional)</Label><Input value={settings.repository.publishProxyUrl} disabled={dis} onChange={(e) => updateSettings({ repository: { ...settings.repository, publishProxyUrl: e.target.value } })} placeholder="https://indplaylist-publish.example.workers.dev" /><p className="text-xs text-muted-foreground">Cloudflare Worker URL for passphrase-based publishing without a GitHub sign-in. Leave empty to require PAT sign-in.</p></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Playlist generation</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Default sorting</Label>
              <Select disabled={dis} value={settings.playlist.sortBy} onChange={(e) => updateSettings({ playlist: { ...settings.playlist, sortBy: e.target.value as typeof settings.playlist.sortBy } })}>
                <option value="sortOrder">Manual order</option><option value="name">Name</option><option value="channelNumber">Channel number</option><option value="category">Category</option>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ["includeChannelNumbers", "Include channel numbers (tvg-chno)"],
              ["includeTvgId", "Include TVG IDs"],
              ["includeLogos", "Include logo metadata"],
              ["generateCategoryPlaylists", "Generate category playlists"],
              ["generateLanguagePlaylists", "Generate language playlists"],
              ["generateCountryPlaylists", "Generate country playlists"],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-3 text-sm">
                <Switch disabled={dis} checked={settings.playlist[key]} onCheckedChange={(v) => updateSettings({ playlist: { ...settings.playlist, [key]: v } })} />
                {label}
              </label>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Image processing</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label>Max dimension (px)</Label><Input type="number" disabled={dis} value={settings.images.maxDimension} onChange={(e) => updateSettings({ images: { ...settings.images, maxDimension: num(e.target.value, 512) } })} /></div>
          <div className="space-y-1.5"><Label>Compression quality (0.1–1)</Label><Input type="number" step="0.05" min="0.1" max="1" disabled={dis} value={settings.images.quality} onChange={(e) => updateSettings({ images: { ...settings.images, quality: num(e.target.value, 0.85) } })} /></div>
          <div className="space-y-1.5"><Label>Max upload size (MB)</Label><Input type="number" disabled={dis} value={Math.round(settings.images.maxUploadBytes / 1048576)} onChange={(e) => updateSettings({ images: { ...settings.images, maxUploadBytes: num(e.target.value, 5) * 1048576 } })} /></div>
          <div className="space-y-1.5">
            <Label>Default format</Label>
            <Select disabled={dis} value={settings.images.defaultFormat} onChange={(e) => updateSettings({ images: { ...settings.images, defaultFormat: e.target.value as typeof settings.images.defaultFormat } })}>
              <option value="webp">WebP</option><option value="png">PNG</option><option value="jpeg">JPEG</option>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Application preferences</CardTitle><CardDescription>Theme and layout preferences are stored locally in this browser.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Theme</Label>
            <Select value={theme} onChange={(e) => { setTheme(e.target.value as "dark" | "light"); applyTheme(e.target.value as "dark" | "light"); }}>
              <option value="dark">Dark</option><option value="light">Light</option>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Default channel view</Label>
            <Select value={channelView} onChange={(e) => setChannelView(e.target.value as "table" | "grid")}>
              <option value="table">Table</option><option value="grid">Grid</option>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Table page size</Label><Input type="number" min={10} max={500} value={pageSize} onChange={(e) => setPageSize(Math.min(500, Math.max(10, num(e.target.value, 50))))} /></div>
          <div className="space-y-1.5"><Label>Session timeout (minutes)</Label><Input type="number" min={5} max={720} disabled={dis} value={settings.preferences.sessionTimeoutMinutes} onChange={(e) => updateSettings({ preferences: { ...settings.preferences, sessionTimeoutMinutes: num(e.target.value, 60) } })} /></div>
          <div className="space-y-1.5"><Label>Default country</Label><Input disabled={dis} value={settings.preferences.defaultCountry} onChange={(e) => updateSettings({ preferences: { ...settings.preferences, defaultCountry: e.target.value } })} /></div>
          <div className="space-y-1.5"><Label>Default language</Label><Input disabled={dis} value={settings.preferences.defaultLanguage} onChange={(e) => updateSettings({ preferences: { ...settings.preferences, defaultLanguage: e.target.value } })} /></div>
        </CardContent>
      </Card>

      <Button onClick={() => toast.success("Preferences saved", "Repository settings publish with the next commit.")}><Save className="h-4 w-4" />Done</Button>
    </div>
  );
}
