import { useRef, useState } from "react";
import { DatabaseBackup, Download, Upload, Loader2, ShieldCheck } from "lucide-react";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { buildBackup, buildZipBackup, validateBackup } from "@/services/backup/backup";
import { downloadBlob, downloadText } from "@/utils/download";
import { formatDateTime } from "@/utils/date";
import { toast } from "@/stores/toastStore";
import type { BackupFile } from "@/types";

export function BackupPage() {
  const { channels, categories, epgSources, customPlaylists, settings, logos, setLibrary, markDirty } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const doBackup = (zip: boolean) => {
    const backup = buildBackup({ channels, categories, epgSources, customPlaylists, settings });
    const stamp = new Date().toISOString().slice(0, 10);
    if (zip) {
      setBusy(true);
      buildZipBackup(backup).then((b) => downloadBlob(`ind-iptv-backup-${stamp}.zip`, b)).finally(() => setBusy(false));
    } else {
      downloadText(`ind-iptv-backup-${stamp}.json`, JSON.stringify(backup, null, 2), "application/json");
    }
  };

  const onFile = async (f: File) => {
    try {
      const raw = JSON.parse(await f.text());
      const v = validateBackup(raw);
      if (!v.ok) { toast.error("Invalid backup", v.errors.join("; ")); return; }
      setPending(v.backup!);
    } catch {
      toast.error("Invalid backup", "File is not valid JSON.");
    }
  };

  const applyRestore = () => {
    if (!pending) return;
    setLibrary({
      channels: pending.channels,
      categories: pending.categories,
      settings: pending.settings,
      epgSources: pending.epgSources,
      customPlaylists: pending.customPlaylists,
    });
    markDirty("backup-restore");
    toast.success("Backup loaded into draft", "Review the library, then Save & Publish to apply.");
    setPending(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Backup & Restore</h1>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><DatabaseBackup className="h-4 w-4" />Create backup</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Contains all channels, categories, EPG config, playlists and settings — <strong>never credentials</strong>.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => doBackup(false)}><Download className="h-4 w-4" />Download JSON</Button>
            <Button variant="outline" onClick={() => doBackup(true)} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Download ZIP</Button>
          </div>
          <p className="text-xs text-muted-foreground">Current library: {channels.length} channels · {categories.length} categories · {logos.length} logos</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Upload className="h-4 w-4" />Restore backup</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">Restore loads the backup into a draft. Existing content is replaced only after you Save &amp; Publish.</p>
          <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={readOnly}><Upload className="h-4 w-4" />Choose backup file</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(f); e.target.value = ""; }} />
        </CardContent>
      </Card>

      <AlertDialog open={!!pending} onOpenChange={() => setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-success" />Restore this backup?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="secondary">{pending?.channels.length} channels</Badge>
                  <Badge variant="secondary">{pending?.categories.length} categories</Badge>
                  <Badge variant="secondary">{pending?.epgSources.length} EPG sources</Badge>
                  <Badge variant="secondary">{pending?.customPlaylists.length} playlists</Badge>
                </div>
                <p>Created: {formatDateTime(pending?.createdAt)} · Schema v{pending?.schemaVersion}</p>
                <p>This replaces the current draft ({channels.length} channels). Publish to apply.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={applyRestore}>Load into draft</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
