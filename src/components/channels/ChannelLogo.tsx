import { useState } from "react";
import { Tv } from "lucide-react";
import type { IPTVChannel, LogoAsset } from "@/types";
import { cn } from "@/utils/cn";

export function logoUrlFor(channel: Pick<IPTVChannel, "logoPath" | "logoUrl">, baseUrl: string, logos?: LogoAsset[]): string | undefined {
  if (channel.logoPath) {
    const pending = logos?.find((l) => `public/${channel.logoPath}` === l.path);
    if (pending?.pendingContentBase64) {
      const ext = pending.name.split(".").pop() ?? "png";
      return `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${pending.pendingContentBase64}`;
    }
    return `${baseUrl.replace(/\/$/, "")}/${channel.logoPath}`;
  }
  return channel.logoUrl || undefined;
}

export function ChannelLogo({ channel, baseUrl, logos, size = "md" }: { channel: Pick<IPTVChannel, "logoPath" | "logoUrl" | "name">; baseUrl: string; logos?: LogoAsset[]; size?: "sm" | "md" | "lg" }) {
  const [err, setErr] = useState(false);
  const url = logoUrlFor(channel, baseUrl, logos);
  const cls = size === "sm" ? "h-6 w-9" : size === "lg" ? "h-16 w-24" : "h-8 w-12";
  if (!url || err) {
    return (
      <div className={cn("flex items-center justify-center rounded bg-muted text-muted-foreground", cls)} title="No logo">
        <Tv className="h-4 w-4" />
      </div>
    );
  }
  return <img src={url} alt="" loading="lazy" onError={() => setErr(true)} className={cn("rounded object-contain bg-muted", cls)} />;
}
