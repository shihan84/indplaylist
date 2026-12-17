import { useEffect, useMemo, useState } from "react";
import { Copy, Download, Eye, ListMusic, Plus, Trash2, QrCode as QrIcon } from "lucide-react";
import QRCode from "qrcode";
import type { CustomPlaylist } from "@/types";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { usePublishStore } from "@/stores/publishStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { generateM3U } from "@/services/playlist/generate";
import { copyToClipboard, downloadText } from "@/utils/download";
import { formatRelative } from "@/utils/date";
import { toast } from "@/stores/toastStore";

interface PlaylistRow {
  name: string;
  type: string;
  url: string;
  filePath: string;
  count: number;
}

function QrImage({ text }: { text: string }) {
  const [dataUrl, setDataUrl] = useState("");
  useEffect(() => {
    QRCode.toDataURL(text, { width: 192, margin: 1 }).then(setDataUrl).catch(() => setDataUrl(""));
  }, [text]);
  return dataUrl ? <img src={dataUrl} alt={`QR code for ${text}`} className="rounded" /> : null;
}

export function PlaylistsPage() {
  const { channels, categories, customPlaylists, settings, lastPublishedAt, upsertCustomPlaylist, deleteCustomPlaylist } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const lastCommitSha = usePublishStore((s) => s.lastCommitSha);
  const [preview, setPreview] = useState<{ title: string; content: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [cpName, setCpName] = useState("");
  const [cpMode, setCpMode] = useState<"channels" | "filters">("filters");
  const [selChannels, setSelChannels] = useState<Set<string>>(new Set());
  const [fCats, setFCats] = useState<Set<string>>(new Set());
  const [fCountries, setFCountries] = useState("");
  const [fLangs, setFLangs] = useState("");
  const [fFeatured, setFFeatured] = useState(false);

  const genOpts = { settings, categories };
  const base = settings.repository.pagesBaseUrl;
  const enabledChannels = useMemo(
    () => channels.filter((c) => c.enabled && categories.find((x) => x.id === c.categoryId)?.enabled),
    [channels, categories],
  );

  const rows = useMemo<PlaylistRow[]>(() => {
    const out: PlaylistRow[] = [
      { name: "Master playlist", type: "All channels", url: `${base}/playlist.m3u`, filePath: "playlist.m3u", count: enabledChannels.length },
      { name: "UTF-8 playlist", type: "All channels", url: `${base}/playlist.m3u8`, filePath: "playlist.m3u8", count: enabledChannels.length },
    ];
    if (settings.playlist.generateCategoryPlaylists) {
      for (const c of [...categories].sort((a, b) => a.sortOrder - b.sortOrder)) {
        if (!c.enabled) continue;
        const count = enabledChannels.filter((ch) => ch.categoryId === c.id).length;
        out.push({ name: c.name, type: "Category", url: `${base}/playlists/categories/${c.slug}.m3u`, filePath: `playlists/categories/${c.slug}.m3u`, count });
      }
    }
    if (settings.playlist.generateLanguagePlaylists) {
      for (const lang of new Set(enabledChannels.map((c) => c.language).filter(Boolean) as string[])) {
        out.push({ name: lang, type: "Language", url: `${base}/playlists/languages/${lang.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.m3u`, filePath: "", count: enabledChannels.filter((c) => c.language === lang).length });
      }
    }
    if (settings.playlist.generateCountryPlaylists) {
      for (const c of new Set(enabledChannels.map((c) => c.country).filter(Boolean) as string[])) {
        out.push({ name: c, type: "Country", url: `${base}/playlists/countries/${c.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.m3u`, filePath: "", count: enabledChannels.filter((x) => x.country === c).length });
      }
    }
    for (const cp of customPlaylists) {
      if (!cp.enabled) continue;
      const count = cp.mode.kind === "channels" ? cp.mode.channelIds.filter((id) => enabledChannels.some((c) => c.id === id)).length : enabledChannels.length;
      out.push({ name: cp.name, type: "Custom", url: `${base}/playlists/custom/${cp.slug}.m3u`, filePath: `playlists/custom/${cp.slug}.m3u`, count });
    }
    return out;
  }, [base, categories, enabledChannels, customPlaylists, settings]);

  const previewPlaylist = (row: PlaylistRow) => {
    let list = enabledChannels;
    if (row.type === "Category") {
      const cat = categories.find((c) => c.name === row.name);
      list = enabledChannels.filter((c) => c.categoryId === cat?.id);
    } else if (row.type === "Language") list = enabledChannels.filter((c) => c.language === row.name);
    else if (row.type === "Country") list = enabledChannels.filter((c) => c.country === row.name);
    else if (row.type === "Custom") {
      const cp = customPlaylists.find((p) => p.name === row.name);
      if (cp && cp.mode.kind === "channels") list = enabledChannels.filter((c) => (cp.mode as { kind: "channels"; channelIds: string[] }).channelIds.includes(c.id));
    }
    setPreview({ title: row.name, content: generateM3U(list, genOpts).content });
  };

  const createPlaylist = () => {
    const mode: CustomPlaylist["mode"] =
      cpMode === "channels"
        ? { kind: "channels", channelIds: [...selChannels] }
        : {
            kind: "filters",
            categoryIds: fCats.size ? [...fCats] : undefined,
            countries: fCountries.trim() ? fCountries.split(",").map((s) => s.trim()) : undefined,
            languages: fLangs.trim() ? fLangs.split(",").map((s) => s.trim()) : undefined,
            featuredOnly: fFeatured || undefined,
          };
    upsertCustomPlaylist({ name: cpName.trim(), mode });
    setCreateOpen(false);
    setCpName(""); setSelChannels(new Set()); setFCats(new Set()); setFCountries(""); setFLangs(""); setFFeatured(false);
    toast.success("Custom playlist created", "It will be generated on next publish.");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Playlists</h1>
          <p className="text-sm text-muted-foreground">
            {lastPublishedAt ? `Last published ${formatRelative(lastPublishedAt)}` : "Not yet published"}
            {lastCommitSha && ` · ${lastCommitSha.slice(0, 7)}`}
          </p>
        </div>
        {!readOnly && <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" />Custom playlist</Button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <Card key={`${r.type}-${r.name}`}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <ListMusic className="h-4 w-4 shrink-0 text-primary" />
                    <span className="truncate font-medium">{r.name}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="secondary">{r.type}</Badge>
                    <span className="text-xs text-muted-foreground">{r.count} channels</span>
                  </div>
                </div>
                <Badge variant="outline" className="shrink-0">{lastPublishedAt ? "published" : "draft"}</Badge>
              </div>
              <code className="mt-3 block truncate rounded bg-muted px-2 py-1.5 text-xs">{r.url}</code>
              <div className="mt-3 flex gap-1">
                <Button size="sm" variant="outline" onClick={async () => (await copyToClipboard(r.url)) ? toast.success("URL copied") : toast.error("Copy failed")}><Copy className="h-3.5 w-3.5" />URL</Button>
                <Button size="sm" variant="outline" onClick={() => previewPlaylist(r)}><Eye className="h-3.5 w-3.5" />Preview</Button>
                <Button size="sm" variant="outline" onClick={() => { previewPlaylist(r); setTimeout(() => downloadText(`${r.name.replace(/\s+/g, "-").toLowerCase()}.m3u`, preview?.content ?? generateM3U(enabledChannels, genOpts).content, "audio/x-mpegurl"), 0); }}><Download className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="outline" onClick={() => setQr(r.url)} aria-label="QR code"><QrIcon className="h-3.5 w-3.5" /></Button>
                {r.type === "Custom" && !readOnly && (
                  <Button size="sm" variant="ghost" className="text-destructive" onClick={() => { const cp = customPlaylists.find((p) => p.name === r.name); if (cp) deleteCustomPlaylist(cp.id); }} aria-label={`Delete ${r.name}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!preview} onOpenChange={() => setPreview(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{preview?.title}</DialogTitle></DialogHeader>
          <pre className="max-h-96 overflow-auto rounded-md bg-muted p-4 text-xs">{preview?.content}</pre>
          <DialogFooter><Button variant="outline" onClick={() => downloadText(`${preview?.title ?? "playlist"}.m3u`, preview?.content ?? "", "audio/x-mpegurl")}><Download className="h-4 w-4" />Download</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!qr} onOpenChange={() => setQr(null)}>
        <DialogContent className="max-w-xs text-center">
          <DialogHeader><DialogTitle>Scan to open playlist</DialogTitle></DialogHeader>
          <div className="mx-auto">{qr && <QrImage text={qr} />}</div>
          <code className="block truncate text-xs text-muted-foreground">{qr}</code>
        </DialogContent>
      </Dialog>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>New custom playlist</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Name</Label><Input value={cpName} onChange={(e) => setCpName(e.target.value)} placeholder="e.g. Hindi Entertainment" /></div>
            <Tabs value={cpMode} onValueChange={(v) => setCpMode(v as "channels" | "filters")}>
              <TabsList><TabsTrigger value="filters">By filters</TabsTrigger><TabsTrigger value="channels">Pick channels</TabsTrigger></TabsList>
              <TabsContent value="filters" className="space-y-3">
                <div>
                  <Label>Categories</Label>
                  <div className="mt-1 flex flex-wrap gap-3">
                    {categories.map((c) => (
                      <label key={c.id} className="flex items-center gap-1.5 text-sm">
                        <Checkbox checked={fCats.has(c.id)} onCheckedChange={(v) => { const n = new Set(fCats); v ? n.add(c.id) : n.delete(c.id); setFCats(n); }} />{c.name}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5"><Label>Countries (comma separated)</Label><Input value={fCountries} onChange={(e) => setFCountries(e.target.value)} placeholder="India" /></div>
                  <div className="space-y-1.5"><Label>Languages (comma separated)</Label><Input value={fLangs} onChange={(e) => setFLangs(e.target.value)} placeholder="Hindi, English" /></div>
                </div>
                <label className="flex items-center gap-2 text-sm"><Switch checked={fFeatured} onCheckedChange={setFFeatured} />Featured channels only</label>
              </TabsContent>
              <TabsContent value="channels">
                <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
                  {channels.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-muted">
                      <Checkbox checked={selChannels.has(c.id)} onCheckedChange={(v) => { const n = new Set(selChannels); v ? n.add(c.id) : n.delete(c.id); setSelChannels(n); }} />
                      <span className="truncate">{c.name}</span>
                    </label>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={createPlaylist} disabled={!cpName.trim() || (cpMode === "channels" && selChannels.size === 0)}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
