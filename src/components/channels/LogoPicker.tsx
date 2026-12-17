import { useRef, useState } from "react";
import { ImagePlus, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useContentStore } from "@/stores/contentStore";
import { processLogo, validateImageFile } from "@/services/images/process";
import { fileToBase64 } from "@/utils/download";
import { toast } from "@/stores/toastStore";
import type { LogoAsset } from "@/types";

export function LogoPicker({
  logoPath, logoUrl, onChange,
}: {
  logoPath: string | undefined;
  logoUrl: string | undefined;
  onChange: (v: { logoPath?: string; logoUrl?: string }) => void;
}) {
  const { logos, settings, addLogo } = useContentStore();
  const [open, setOpen] = useState(false);
  const [extUrl, setExtUrl] = useState(logoUrl ?? "");
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const base = settings.repository.pagesBaseUrl;

  const upload = async (file: File) => {
    const v = validateImageFile(file, settings.images.maxUploadBytes);
    if (!v.ok) {
      toast.error("Invalid image", v.error);
      return;
    }
    setBusy(true);
    try {
      const processed = await processLogo(file, settings.images);
      const base64 = await fileToBase64(processed.blob);
      const path = `public/logos/${processed.filename}`;
      const asset: LogoAsset = {
        path,
        publicPath: `logos/${processed.filename}`,
        name: processed.filename,
        size: processed.blob.size,
        pendingContentBase64: base64,
      };
      addLogo(asset);
      onChange({ logoPath: asset.publicPath, logoUrl: undefined });
      toast.success("Logo staged", "It will upload on Save & Publish.");
      setOpen(false);
    } catch (e) {
      toast.error("Processing failed", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const currentPreview = logoPath
    ? logos.find((l) => l.publicPath === logoPath)?.pendingContentBase64
      ? `data:image/${logoPath.split(".").pop()};base64,${logos.find((l) => l.publicPath === logoPath)!.pendingContentBase64}`
      : `${base.replace(/\/$/, "")}/${logoPath}`
    : logoUrl;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-24 items-center justify-center rounded-md border bg-muted">
          {currentPreview ? <img src={currentPreview} alt="Channel logo" className="max-h-14 max-w-20 object-contain" /> : <ImagePlus className="h-5 w-5 text-muted-foreground" />}
        </div>
        <div className="space-x-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>Choose logo</Button>
          {(logoPath || logoUrl) && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ logoPath: undefined, logoUrl: undefined })}>Remove</Button>
          )}
        </div>
      </div>
      {logoUrl && !logoPath && <p className="text-xs text-muted-foreground break-all">{logoUrl}</p>}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Channel logo</DialogTitle></DialogHeader>
          <Tabs defaultValue="upload">
            <TabsList>
              <TabsTrigger value="upload">Upload</TabsTrigger>
              <TabsTrigger value="library">Library ({logos.filter((l) => !l.pendingDelete).length})</TabsTrigger>
              <TabsTrigger value="url">External URL</TabsTrigger>
            </TabsList>
            <TabsContent value="upload">
              <div
                className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 text-center ${dragOver ? "border-primary bg-primary/5" : "border-border"}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) void upload(f);
                }}
              >
                {busy ? <Loader2 className="h-8 w-8 animate-spin text-primary" /> : <Upload className="h-8 w-8 text-muted-foreground" />}
                <p className="text-sm text-muted-foreground">Drag a PNG / JPEG / WebP here (max {Math.round(settings.images.maxUploadBytes / 1024 / 1024)} MB, resized to ≤{settings.images.maxDimension}px)</p>
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={busy}>Browse files</Button>
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
              </div>
            </TabsContent>
            <TabsContent value="library">
              <div className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
                {logos.filter((l) => !l.pendingDelete).map((l) => (
                  <button
                    key={l.path}
                    type="button"
                    onClick={() => { onChange({ logoPath: l.publicPath, logoUrl: undefined }); setOpen(false); }}
                    className="flex flex-col items-center gap-1 rounded-md border p-2 hover:border-primary/60"
                  >
                    {l.pendingContentBase64 ? (
                      <img src={`data:image/${l.name.split(".").pop()};base64,${l.pendingContentBase64}`} alt={l.name} className="h-12 w-full object-contain" />
                    ) : (
                      <img src={`${base.replace(/\/$/, "")}/${l.publicPath}`} alt={l.name} className="h-12 w-full object-contain" loading="lazy" />
                    )}
                    <span className="w-full truncate text-xs text-muted-foreground">{l.name}</span>
                  </button>
                ))}
                {logos.filter((l) => !l.pendingDelete).length === 0 && <p className="col-span-full py-6 text-center text-sm text-muted-foreground">Library is empty — upload a logo first.</p>}
              </div>
            </TabsContent>
            <TabsContent value="url">
              <div className="space-y-2">
                <Label htmlFor="ext-logo">External logo URL (https)</Label>
                <Input id="ext-logo" value={extUrl} onChange={(e) => setExtUrl(e.target.value)} placeholder="https://example.com/logo.png" />
                <Button
                  size="sm"
                  disabled={!/^https?:\/\//.test(extUrl.trim())}
                  onClick={() => { onChange({ logoUrl: extUrl.trim(), logoPath: undefined }); setOpen(false); }}
                >
                  Use URL
                </Button>
                <p className="text-xs text-muted-foreground">External URLs are referenced, not re-hosted. Only link to images you are authorized to use.</p>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
    </div>
  );
}
