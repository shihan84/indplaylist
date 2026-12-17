import { useEffect, useRef, useState } from "react";
import { Copy, Loader2, Maximize, RotateCcw, Volume2, VolumeX, Radio } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useContentStore } from "@/stores/contentStore";
import { attachStream, isHlsUrl, type AttachResult, type PlayerError } from "@/services/player/hls";
import { copyToClipboard } from "@/utils/download";
import { toast } from "@/stores/toastStore";

export function StreamPlayerDialog({ channelId, onClose }: { channelId: string; onClose: () => void }) {
  const channel = useContentStore((s) => s.channels.find((c) => c.id === channelId));
  const videoRef = useRef<HTMLVideoElement>(null);
  const attachRef = useRef<AttachResult | null>(null);
  const [error, setError] = useState<PlayerError | null>(null);
  const [loading, setLoading] = useState(true);
  const [muted, setMuted] = useState(false);
  const [levels, setLevels] = useState<{ height: number; bitrate: number }[]>([]);
  const [level, setLevel] = useState(-1);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !channel) return;
    let cancelled = false;
    setError(null);
    setLoading(true);
    attachRef.current?.destroy();
    attachRef.current = null;
    void attachStream(video, channel.streamUrl, {
      onError: (e) => {
        if (cancelled) return;
        setError(e);
        setLoading(false);
      },
      onLevels: (l) => { if (!cancelled) setLevels(l); },
    }).then((r) => {
      if (cancelled) r.destroy();
      else attachRef.current = r;
    });
    const onPlaying = () => setLoading(false);
    const onWaiting = () => setLoading(true);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("waiting", onWaiting);
    return () => {
      cancelled = true;
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("waiting", onWaiting);
      attachRef.current?.destroy();
      attachRef.current = null;
    };
  }, [channel?.streamUrl, retryKey, channel]);

  if (!channel) return null;

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-destructive" /> {channel.name}
            <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-xs font-medium text-destructive">LIVE</span>
          </DialogTitle>
        </DialogHeader>
        <div className="relative aspect-video overflow-hidden rounded-md bg-black">
          <video ref={videoRef} className="h-full w-full" controls muted={muted} playsInline />
          {loading && !error && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <Loader2 className="h-8 w-8 animate-spin text-white" />
            </div>
          )}
          {error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/80 p-6 text-center">
              <p className="text-sm font-medium text-destructive">{error.kind.replace("-", " ")}</p>
              <p className="max-w-md text-xs text-muted-foreground">{error.message}</p>
              <p className="max-w-md text-xs text-muted-foreground">
                Browser playback limits (CORS, codecs, mixed content) do not prove the stream is offline.
              </p>
              <Button size="sm" variant="outline" onClick={() => setRetryKey((k) => k + 1)}><RotateCcw className="h-4 w-4" />Retry</Button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setMuted(!muted)}>
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}{muted ? "Unmute" : "Mute"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => videoRef.current?.requestFullscreen().catch(() => undefined)}>
            <Maximize className="h-4 w-4" />Fullscreen
          </Button>
          <Button size="sm" variant="outline" onClick={async () => (await copyToClipboard(channel.streamUrl)) ? toast.success("URL copied") : toast.error("Copy failed")}>
            <Copy className="h-4 w-4" />Copy URL
          </Button>
          {levels.length > 1 && (
            <Select
              value={String(level)}
              onChange={(e) => {
                const v = Number(e.target.value);
                setLevel(v);
                attachRef.current?.setLevel?.(v);
              }}
              className="w-40"
              aria-label="Quality"
            >
              <option value="-1">Auto quality</option>
              {levels.map((l, i) => <option key={i} value={i}>{l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)}kbps`}</option>)}
            </Select>
          )}
          <span className="ml-auto text-xs text-muted-foreground">{isHlsUrl(channel.streamUrl) ? "HLS" : "Direct stream"}</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
