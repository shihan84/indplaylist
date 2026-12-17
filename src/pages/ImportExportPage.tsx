import { useMemo, useRef, useState } from "react";
import { Upload, FileText, Globe, CheckCircle2, AlertTriangle, Download, ChevronRight, ChevronLeft } from "lucide-react";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { parseM3U, findExistingDuplicates } from "@/services/playlist/parse";
import { generateM3U } from "@/services/playlist/generate";
import { buildBackup } from "@/services/backup/backup";
import { downloadText } from "@/utils/download";
import { toast } from "@/stores/toastStore";
import { nowIso } from "@/utils/date";
import { cn } from "@/utils/cn";

type DupPolicy = "skip" | "merge" | "update" | "separate";
type Step = 0 | 1 | 2;

export function ImportExportPage() {
  const { channels, categories, settings, epgSources, customPlaylists, upsertChannel, updateChannels } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const [step, setStep] = useState<Step>(0);
  const [parsed, setParsed] = useState<ReturnType<typeof parseM3U> | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [dupPolicy, setDupPolicy] = useState<DupPolicy>("skip");
  const [defaultCat, setDefaultCat] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [remoteUrl, setRemoteUrl] = useState("");
  const [fetching, setFetching] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const existingDupes = useMemo(
    () => (parsed ? findExistingDuplicates(parsed.entries, channels) : new Set<number>()),
    [parsed, channels],
  );
  const internalDupUrls = useMemo(() => {
    const m = new Map<string, number>();
    parsed?.entries.forEach((e) => m.set(e.streamUrl, (m.get(e.streamUrl) ?? 0) + 1));
    return new Set([...m.entries()].filter(([, n]) => n > 1).map(([u]) => u));
  }, [parsed]);

  const loadText = (text: string) => {
    const res = parseM3U(text);
    if (!res.entries.length) {
      toast.error("No channels found", "The file did not contain any #EXTINF entries.");
      return;
    }
    setParsed(res);
    setSelected(new Set(res.entries.map((_, i) => i)));
    setStep(1);
  };

  const confirmImport = () => {
    if (!parsed) return;
    const catId = defaultCat || categories[0]?.id;
    if (!catId) { toast.error("Create a category first"); return; }
    const now = nowIso();
    let added = 0, updated = 0, skipped = 0;
    const urlToExisting = new Map(channels.map((c) => [c.streamUrl, c]));
    const nameToExisting = new Map(channels.map((c) => [c.name.toLowerCase(), c]));

    parsed.entries.forEach((e, i) => {
      if (!selected.has(i) || !e.valid) { skipped++; return; }
      const isDupe = existingDupes.has(i);
      const existing = urlToExisting.get(e.streamUrl) ?? nameToExisting.get(e.name.toLowerCase());
      if (isDupe && existing) {
        if (dupPolicy === "skip") { skipped++; return; }
        if (dupPolicy === "update" || dupPolicy === "merge") {
          updateChannels([existing.id], dupPolicy === "update"
            ? { name: e.name, tvgId: e.tvgId ?? existing.tvgId, tvgName: e.tvgName ?? existing.tvgName, logoUrl: e.tvgLogo ?? existing.logoUrl, updatedAt: now }
            : { tvgId: existing.tvgId || e.tvgId || "", tvgName: existing.tvgName || e.tvgName || "", logoUrl: existing.logoUrl || e.tvgLogo, updatedAt: now });
          updated++;
          return;
        }
      }
      const catMatch = e.groupTitle
        ? categories.find((c) => c.name.toLowerCase() === e.groupTitle!.toLowerCase() || c.slug === e.groupTitle!.toLowerCase())
        : undefined;
      upsertChannel({
        name: e.name,
        tvgId: e.tvgId ?? "",
        tvgName: e.tvgName ?? e.name,
        streamUrl: e.streamUrl,
        logoUrl: e.tvgLogo || undefined,
        categoryId: catMatch?.id ?? catId,
        channelNumber: e.tvgChno ? parseInt(e.tvgChno, 10) || undefined : undefined,
        enabled: true,
        featured: false,
        createdAt: now,
        updatedAt: now,
      });
      added++;
    });
    toast.success("Import complete", `${added} added, ${updated} updated, ${skipped} skipped. Save & Publish to push.`);
    setStep(0); setParsed(null); setPasteText(""); setRemoteUrl("");
  };

  const exportJson = () => {
    const backup = buildBackup({ channels, categories, epgSources, customPlaylists, settings });
    downloadText(`ind-iptv-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2), "application/json");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Import & Export</h1>

      <Card>
        <CardHeader><CardTitle className="text-base">Import M3U playlist</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {step === 0 && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Button variant="outline" className="h-20 flex-col gap-2" onClick={() => fileRef.current?.click()} disabled={readOnly}>
                  <Upload className="h-5 w-5" /> Upload .m3u / .m3u8
                </Button>
                <input ref={fileRef} type="file" accept=".m3u,.m3u8,.txt,audio/x-mpegurl,audio/mpegurl" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) loadText(await f.text()); e.target.value = ""; }} />
                <div className="space-y-2">
                  <Label className="flex items-center gap-1 text-xs"><Globe className="h-3 w-3" /> Remote URL</Label>
                  <div className="flex gap-1">
                    <Input value={remoteUrl} onChange={(e) => setRemoteUrl(e.target.value)} placeholder="https://…/list.m3u" disabled={readOnly} />
                    <Button variant="outline" disabled={readOnly || fetching || !remoteUrl.trim()} onClick={async () => {
                      setFetching(true);
                      try {
                        const r = await fetch(remoteUrl);
                        if (!r.ok) throw new Error(`HTTP ${r.status}`);
                        loadText(await r.text());
                      } catch (e) { toast.error("Fetch failed", `${(e as Error).message} — the remote server may not allow browser (CORS) access.`); }
                      setFetching(false);
                    }}>Fetch</Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-1 text-xs"><FileText className="h-3 w-3" /> Paste M3U text</Label>
                  <Button variant="outline" disabled={readOnly || !pasteText.trim()} onClick={() => loadText(pasteText)}>Parse pasted text</Button>
                </div>
              </div>
              <Textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} rows={8} placeholder={"#EXTM3U\n#EXTINF:-1 tvg-id=\"demo.news\" group-title=\"News\",Demo News\nhttps://example.com/live/index.m3u8"} className="font-mono text-xs" disabled={readOnly} />
            </>
          )}

          {step === 1 && parsed && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">{parsed.entries.length} entries</Badge>
                <Badge variant="success">{parsed.entries.filter((e) => e.valid).length} valid</Badge>
                <Badge variant="destructive">{parsed.entries.filter((e) => !e.valid).length} invalid</Badge>
                <Badge variant="warning">{existingDupes.size} already exist</Badge>
                <Badge variant="warning">{internalDupUrls.size} duplicated URLs in file</Badge>
                {parsed.entries.some((e) => e.flaggedDirectives.length) && (
                  <Badge variant="destructive">{parsed.entries.filter((e) => e.flaggedDirectives.length).length} with rejected directives</Badge>
                )}
              </div>
              {parsed.warnings.length > 0 && (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
                  {parsed.warnings.slice(0, 5).map((w, i) => <div key={i}>• {w}</div>)}
                  {parsed.warnings.length > 5 && <div>…and {parsed.warnings.length - 5} more</div>}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Duplicate handling (entries matching existing channels)</Label>
                  <Select value={dupPolicy} onChange={(e) => setDupPolicy(e.target.value as DupPolicy)}>
                    <option value="skip">Skip duplicates</option>
                    <option value="merge">Merge metadata (fill empty fields)</option>
                    <option value="update">Update existing channels</option>
                    <option value="separate">Import as separate channels</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Fallback category (when group-title doesn't match)</Label>
                  <Select value={defaultCat} onChange={(e) => setDefaultCat(e.target.value)}>
                    <option value="">Use first category ({categories[0]?.name})</option>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </div>
              </div>
              <div className="max-h-72 overflow-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-panel text-left text-xs text-muted-foreground">
                    <tr><th className="p-2 w-8"><Checkbox checked={selected.size === parsed.entries.length} onCheckedChange={(v) => setSelected(v ? new Set(parsed.entries.map((_, i) => i)) : new Set())} /></th><th className="p-2">Name</th><th className="p-2">Group</th><th className="p-2">Status</th></tr>
                  </thead>
                  <tbody>
                    {parsed.entries.map((e, i) => (
                      <tr key={i} className={cn("border-t", !e.valid && "opacity-50")}>
                        <td className="p-2"><Checkbox checked={selected.has(i)} onCheckedChange={(v) => { const n = new Set(selected); v ? n.add(i) : n.delete(i); setSelected(n); }} /></td>
                        <td className="p-2"><div className="truncate font-medium">{e.name}</div><div className="truncate text-xs text-muted-foreground max-w-xs">{e.streamUrl}</div></td>
                        <td className="p-2 text-xs">{e.groupTitle ?? "—"}</td>
                        <td className="p-2">
                          {!e.valid ? <Badge variant="destructive">{e.error}</Badge>
                            : e.flaggedDirectives.length ? <Badge variant="destructive" title={e.flaggedDirectives.join("; ")}>flagged</Badge>
                            : existingDupes.has(i) ? <Badge variant="warning">duplicate</Badge>
                            : <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" />ok</Badge>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => { setStep(0); setParsed(null); }}><ChevronLeft className="h-4 w-4" />Back</Button>
                <Button onClick={() => setStep(2)} disabled={readOnly || selected.size === 0}>Review import <ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          )}

          {step === 2 && parsed && (
            <div className="space-y-4">
              <h3 className="font-medium">Confirm import</h3>
              <ul className="space-y-1 text-sm text-muted-foreground">
                <li>• {selected.size} entries selected ({[...selected].filter((i) => parsed.entries[i].valid).length} valid)</li>
                <li>• {existingDupes.size} match existing channels → policy: <strong>{dupPolicy}</strong></li>
                <li>• Entries with flagged directives (auth/DRM/headers) import <strong>without</strong> those directives</li>
                <li>• Nothing is published — import lands in your draft</li>
              </ul>
              <div className="flex justify-between">
                <Button variant="outline" onClick={() => setStep(1)}><ChevronLeft className="h-4 w-4" />Back</Button>
                <Button onClick={confirmImport} disabled={readOnly}><CheckCircle2 className="h-4 w-4" />Import {selected.size} entries</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Export</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadText("playlist.m3u", generateM3U(channels, { settings, categories }).content, "audio/x-mpegurl")}>
            <Download className="h-4 w-4" /> Entire library (.m3u)
          </Button>
          <Button variant="outline" onClick={exportJson}><Download className="h-4 w-4" /> JSON backup</Button>
          <p className="w-full text-xs text-muted-foreground">
            <AlertTriangle className="mr-1 inline h-3 w-3" /> Exports contain only playlist data — never credentials.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
