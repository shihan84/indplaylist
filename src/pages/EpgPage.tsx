import { useState } from "react";
import { CalendarClock, Plus, Trash2, Globe, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { parseXmltvChannels, type XmltvChannel } from "@/services/epg/xmltv";
import { validateHttpUrl } from "@/utils/sanitize";
import { nowIso } from "@/utils/date";
import { toast } from "@/stores/toastStore";

export function EpgPage() {
  const { epgSources, channels, settings, upsertEpgSource, deleteEpgSource, updateSettings } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [testing, setTesting] = useState<string | null>(null);
  const [xmltvChannels, setXmltvChannels] = useState<XmltvChannel[] | null>(null);

  const unmapped = channels.filter((c) => !c.epgId).length;

  const testSource = async (id: string, srcUrl: string) => {
    setTesting(id);
    try {
      const r = await fetch(srcUrl, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const text = await r.text();
      const chans = parseXmltvChannels(text);
      upsertEpgSource({ ...epgSources.find((e) => e.id === id)!, lastTestedAt: nowIso(), lastTestStatus: "ok" });
      setXmltvChannels(chans);
      toast.success("EPG source OK", `${chans.length} channels in guide.`);
    } catch (e) {
      upsertEpgSource({ ...epgSources.find((e) => e.id === id)!, lastTestedAt: nowIso(), lastTestStatus: "failed" });
      toast.error("EPG test failed", `${(e as Error).message} — the server may not allow browser access (CORS).`);
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">EPG Manager</h1>
          <p className="text-sm text-muted-foreground">{unmapped} of {channels.length} channels have no EPG mapping (epgId).</p>
        </div>
        {!readOnly && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Add source</Button>}
      </div>

      <Card>
        <CardContent className="space-y-2 p-4">
          <Label>Playlist EPG URL (x-tvg-url in generated M3U)</Label>
          <Input
            value={settings.playlist.epgUrl}
            disabled={readOnly}
            onChange={(e) => updateSettings({ playlist: { ...settings.playlist, epgUrl: e.target.value } })}
            placeholder="https://example.com/epg.xml"
          />
          <p className="text-xs text-muted-foreground">This URL is embedded in published playlists so players can fetch the guide themselves.</p>
        </CardContent>
      </Card>

      <div className="space-y-2">
        {epgSources.map((s) => (
          <div key={s.id} className="flex items-center gap-3 rounded-md border bg-card p-3">
            <CalendarClock className="h-4 w-4 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{s.name}</span>
                {s.lastTestStatus === "ok" && <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" />ok</Badge>}
                {s.lastTestStatus === "failed" && <Badge variant="destructive"><XCircle className="mr-1 h-3 w-3" />failed</Badge>}
              </div>
              <code className="block truncate text-xs text-muted-foreground">{s.url}</code>
            </div>
            {!readOnly && <Switch checked={s.enabled} onCheckedChange={(v) => upsertEpgSource({ ...s, enabled: v })} aria-label={`Enable ${s.name}`} />}
            <Button size="sm" variant="outline" disabled={testing === s.id} onClick={() => void testSource(s.id, s.url)}>
              {testing === s.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}Test
            </Button>
            {!readOnly && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => deleteEpgSource(s.id)} aria-label={`Delete ${s.name}`}><Trash2 className="h-4 w-4" /></Button>}
          </div>
        ))}
        {epgSources.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No EPG sources configured.</p>}
      </div>

      {xmltvChannels && (
        <Card>
          <CardContent className="p-4">
            <h3 className="mb-2 font-medium">XMLTV channels ({xmltvChannels.length})</h3>
            <div className="max-h-64 space-y-1 overflow-y-auto text-sm">
              {xmltvChannels.slice(0, 200).map((c) => (
                <div key={c.id} className="flex justify-between rounded px-2 py-1 hover:bg-muted">
                  <code className="text-xs">{c.id}</code>
                  <span className="text-xs text-muted-foreground">{c.displayNames[0] ?? ""}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add EPG source</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Public XMLTV feed" /></div>
            <div className="space-y-1.5"><Label>XMLTV URL</Label><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/epg.xml" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button
              disabled={!name.trim() || !validateHttpUrl(url).ok}
              onClick={() => { upsertEpgSource({ name: name.trim(), url: url.trim() }); setOpen(false); setName(""); setUrl(""); }}
            >Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
