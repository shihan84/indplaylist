import { useMemo, useRef, useState } from "react";
import { Upload, Search, Copy, Download, Trash2, Loader2, AlertTriangle } from "lucide-react";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { getClient } from "@/stores/authStore";
import { GitHubRepoService } from "@/services/github/repo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { processLogo, validateImageFile } from "@/services/images/process";
import { copyToClipboard, downloadBlob, fileToBase64 } from "@/utils/download";
import { toast } from "@/stores/toastStore";
import { cn } from "@/utils/cn";

export function LogosPage() {
  const { logos, channels, settings, addLogo, markLogoDeleted } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = settings.repository.pagesBaseUrl;

  const usage = useMemo(() => {
    const m = new Map<string, number>();
    channels.forEach((c) => { if (c.logoPath) m.set(`public/${c.logoPath}`, (m.get(`public/${c.logoPath}`) ?? 0) + 1); });
    return m;
  }, [channels]);

  const visible = logos.filter((l) => !l.pendingDelete && (!q || l.name.toLowerCase().includes(q.toLowerCase())));
  const orphaned = logos.filter((l) => !l.pendingDelete && !usage.get(l.path) && !l.pendingContentBase64);

  const uploadFiles = async (files: FileList | File[]) => {
    setBusy(true);
    for (const file of Array.from(files)) {
      const v = validateImageFile(file, settings.images.maxUploadBytes);
      if (!v.ok) { toast.error(file.name, v.error); continue; }
      try {
        const p = await processLogo(file, settings.images);
        const base64 = await fileToBase64(p.blob);
        addLogo({ path: `public/logos/${p.filename}`, publicPath: `logos/${p.filename}`, name: p.filename, size: p.blob.size, pendingContentBase64: base64 });
      } catch (e) { toast.error(file.name, (e as Error).message); }
    }
    setBusy(false);
    toast.success("Logos staged", "They upload on Save & Publish.");
  };

  const downloadLogo = async (path: string, name: string) => {
    const logo = logos.find((l) => l.path === path);
    if (logo?.pendingContentBase64) {
      const bin = atob(logo.pendingContentBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      downloadBlob(name, new Blob([bytes]));
      return;
    }
    const client = getClient();
    if (client && logo?.sha) {
      const text = await new GitHubRepoService(client).getBlobText(logo.sha);
      downloadBlob(name, new Blob([text]));
      return;
    }
    const res = await fetch(`${base}/${logo?.publicPath}`);
    downloadBlob(name, await res.blob());
  };

  const usedCount = (path: string) => usage.get(path) ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Logo Library</h1>
          <p className="text-sm text-muted-foreground">{visible.length} assets{orphaned.length ? ` · ${orphaned.length} unused` : ""}</p>
        </div>
        {!readOnly && <Button onClick={() => fileRef.current?.click()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Upload logos</Button>}
      </div>
      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => { if (e.target.files?.length) void uploadFiles(e.target.files); e.target.value = ""; }} />

      {!readOnly && (
        <div
          className={cn("flex items-center justify-center rounded-lg border-2 border-dashed p-6 text-sm text-muted-foreground", drag && "border-primary bg-primary/5")}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) void uploadFiles(e.dataTransfer.files); }}
        >
          Drop PNG / JPEG / WebP here to upload — max {Math.round(settings.images.maxUploadBytes / 1048576)} MB each, resized to ≤{settings.images.maxDimension}px
        </div>
      )}

      <div className="relative max-w-xs">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search logos…" className="pl-8" />
      </div>

      {orphaned.length > 0 && !readOnly && (
        <div className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="h-4 w-4" /> {orphaned.length} logo(s) are not referenced by any channel.
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {visible.map((l) => {
          const url = l.pendingContentBase64
            ? `data:image/${l.name.split(".").pop()};base64,${l.pendingContentBase64}`
            : `${base.replace(/\/$/, "")}/${l.publicPath}`;
          const used = usedCount(l.path);
          return (
            <div key={l.path} className="group rounded-lg border bg-card p-3">
              <div className="flex h-20 items-center justify-center rounded bg-muted"><img src={url} alt={l.name} className="max-h-16 max-w-full object-contain" loading="lazy" /></div>
              <div className="mt-2 truncate text-xs font-medium" title={l.name}>{l.name}</div>
              <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>{(l.size / 1024).toFixed(0)} KB</span>
                <Badge variant={used ? "secondary" : "outline"}>{used ? `${used} ch` : "unused"}</Badge>
              </div>
              <div className="mt-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button className="rounded p-1 hover:bg-accent" title="Copy public URL" onClick={async () => (await copyToClipboard(`${base}/${l.publicPath}`)) ? toast.success("URL copied") : toast.error("Copy failed")}><Copy className="h-3.5 w-3.5" /></button>
                <button className="rounded p-1 hover:bg-accent" title="Download" onClick={() => void downloadLogo(l.path, l.name)}><Download className="h-3.5 w-3.5" /></button>
                {!readOnly && <button className="rounded p-1 hover:bg-destructive/10 hover:text-destructive" title="Delete" onClick={() => setDeleteTarget(l.path)}><Trash2 className="h-3.5 w-3.5" /></button>}
              </div>
            </div>
          );
        })}
      </div>
      {visible.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">No logos yet. Upload channel logos to reuse them across channels.</p>}

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete logo?</AlertDialogTitle>
            <AlertDialogDescription>
              {usedCount(deleteTarget ?? "") > 0
                ? `This logo is used by ${usedCount(deleteTarget ?? "")} channel(s). Deleting it will clear their logo reference.`
                : "The file is removed from the repository on next publish."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={() => {
              const path = deleteTarget!;
              const publicPath = path.replace(/^public\//, "");
              markLogoDeleted(path);
              if (usedCount(path) > 0) {
                useContentStore.getState().updateChannels(channels.filter((c) => c.logoPath === publicPath).map((c) => c.id), { logoPath: undefined });
              }
              setDeleteTarget(null);
            }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
