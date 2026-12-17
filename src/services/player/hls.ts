export interface PlayerError {
  kind: "network" | "manifest" | "codec" | "cors" | "auth" | "mixed-content" | "protocol" | "unknown";
  message: string;
  fatal: boolean;
}

export function classifyPlaybackError(err: unknown, url: string): PlayerError {
  const msg = err instanceof Error ? err.message : String(err);
  if (location.protocol === "https:" && url.startsWith("http:")) {
    return { kind: "mixed-content", message: "Blocked by browser: this page is HTTPS but the stream is HTTP.", fatal: true };
  }
  if (!/^https?:/i.test(url)) {
    return { kind: "protocol", message: "This protocol cannot be played in the browser.", fatal: true };
  }
  const lower = msg.toLowerCase();
  if (lower.includes("manifest") && (lower.includes("401") || lower.includes("403"))) {
    return { kind: "auth", message: `Stream requires authorization (${msg})`, fatal: true };
  }
  if (lower.includes("manifest") || lower.includes("m3u8")) {
    return { kind: "manifest", message: msg, fatal: true };
  }
  if (lower.includes("codec") || lower.includes("buffer")) {
    return { kind: "codec", message: msg, fatal: false };
  }
  if (lower.includes("network") || lower.includes("fetch") || lower.includes("frag")) {
    return { kind: "network", message: msg, fatal: false };
  }
  return { kind: "unknown", message: msg || "Playback failed", fatal: false };
}

export interface AttachResult {
  destroy: () => void;
  setLevel?: (level: number) => void;
}

export function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|$)/i.test(url);
}

/**
 * Attach playback for a URL to a video element, using hls.js when needed.
 * hls.js is dynamically imported (code-split): only loaded on first preview.
 */
export async function attachStream(
  video: HTMLVideoElement,
  url: string,
  callbacks: { onError: (e: PlayerError) => void; onLevels?: (levels: { height: number; bitrate: number }[]) => void },
): Promise<AttachResult> {
  const { default: Hls } = await import("hls.js");
  if (isHlsUrl(url) && Hls.isSupported()) {
    const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
    hls.loadSource(url);
    hls.attachMedia(video);
    hls.on(Hls.Events.MANIFEST_PARSED, (_e, data) => {
      callbacks.onLevels?.(data.levels.map((l) => ({ height: l.height, bitrate: l.bitrate })));
      void video.play().catch(() => undefined);
    });
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (data.fatal) callbacks.onError(classifyPlaybackError(new Error(`${data.type}: ${data.details}`), url));
    });
    return { destroy: () => hls.destroy(), setLevel: (l) => { hls.currentLevel = l; } };
  }
  // Native HLS (Safari) or plain file/http stream
  video.src = url;
  const onErr = () => {
    const err = video.error;
    callbacks.onError(
      classifyPlaybackError(
        new Error(err ? `MediaError ${err.code}: ${err.message || "decode/network error"}` : "Playback failed"),
        url,
      ),
    );
  };
  video.addEventListener("error", onErr);
  void video.play().catch(() => undefined);
  return {
    destroy: () => {
      video.removeEventListener("error", onErr);
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
  };
}
