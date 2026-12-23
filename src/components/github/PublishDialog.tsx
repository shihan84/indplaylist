import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CloudUpload, KeyRound, Loader2, XCircle, Rocket } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePublishStore } from "@/stores/publishStore";
import { getClient, useAuthStore } from "@/stores/authStore";
import { useContentStore } from "@/stores/contentStore";
import { getProxyUrl } from "@/services/proxyPublish";

const PHASE_LABEL: Record<string, string> = {
  "checking-remote": "Checking remote repository",
  generating: "Generating playlists",
  uploading: "Uploading files",
  committing: "Creating commit",
  verifying: "Verifying",
  "deploy-pending": "Deployment pending",
  "deploy-running": "Deploying to GitHub Pages",
};

const ACTIVE = Object.keys(PHASE_LABEL);

export function PublishDialog() {
  const { phase, progress, error, conflict, confirmPublish, confirmProxyPublish, cancel, checkDeployStatus, deployStatus } = usePublishStore();
  const dirtySections = useContentStore((s) => s.dirtySections);
  const settingsProxy = useContentStore((s) => s.settings.repository.publishProxyUrl);
  const savedKey = useAuthStore((s) => s.publishKey);
  const [endpoint, setEndpoint] = useState(() => getProxyUrl());
  const [key, setKey] = useState(savedKey ?? "");
  const pollRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    if (phase === "proxy-auth") {
      setEndpoint((e) => e || getProxyUrl(settingsProxy));
      setKey((k) => k || savedKey || "");
    }
  }, [phase, settingsProxy, savedKey]);

  const open = phase !== "idle";

  useEffect(() => {
    if (phase === "deploy-pending" || phase === "deploy-running") {
      pollRef.current = setInterval(() => void checkDeployStatus(), 15_000);
      return () => clearInterval(pollRef.current);
    }
    return undefined;
  }, [phase, checkDeployStatus]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) cancel(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><CloudUpload className="h-5 w-5" />Save & Publish</DialogTitle>
        </DialogHeader>

        {phase === "confirm" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">Publish these draft sections as one atomic commit to GitHub:</p>
            <div className="flex flex-wrap gap-1.5">{[...dirtySections].map((s) => <Badge key={s} variant="secondary">{s}</Badge>)}</div>
            <p className="text-xs text-muted-foreground">Data files, all generated playlists and staged logos are committed together. Nothing is force-pushed.</p>
          </div>
        )}

        {phase === "proxy-auth" && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Publish without a GitHub sign-in using the shared publish passphrase.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="proxy-url">Publish endpoint</Label>
              <Input id="proxy-url" value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://indplaylist-publish.example.workers.dev" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="publish-key">Publish passphrase</Label>
              <Input id="publish-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Enter passphrase" autoComplete="off" />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <p className="text-xs text-muted-foreground">The passphrase is kept in memory only for this session. The endpoint URL is saved on this device for convenience.</p>
          </div>
        )}

        {phase === "conflict" && conflict && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-warning"><AlertTriangle className="h-5 w-5" /><span className="font-medium">Remote has changed since you loaded it</span></div>
            <p className="text-sm text-muted-foreground">These managed files changed on GitHub:</p>
            <div className="max-h-32 overflow-y-auto rounded-md bg-muted p-2 text-xs">{conflict.changedManagedPaths.map((p) => <div key={p}>{p}</div>)}</div>
            <p className="text-xs text-muted-foreground">Your draft is preserved in this browser. You can reload remote data (keeps a draft copy), or publish anyway — your version wins but creates a normal merge-forward commit.</p>
          </div>
        )}

        {ACTIVE.includes(phase) && (
          <div className="flex items-center gap-3 py-4">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <div>
              <div className="font-medium">{PHASE_LABEL[phase]}</div>
              <div className="text-sm text-muted-foreground">{progress}</div>
            </div>
          </div>
        )}

        {phase === "published" && (
          <div className="flex items-center gap-3 py-2">
            <CheckCircle2 className="h-6 w-6 text-success" />
            <div>
              <div className="font-medium">Published</div>
              <div className="text-sm text-muted-foreground">Playlist files are live at the public URLs.</div>
            </div>
          </div>
        )}
        {phase === "deploy-failed" && (
          <div className="flex items-center gap-3 py-2">
            <XCircle className="h-6 w-6 text-destructive" />
            <div>
              <div className="font-medium">Deployment failed</div>
              <div className="text-sm text-muted-foreground">The commit was pushed but Pages deployment failed. {deployStatus?.url && <a className="text-primary underline" href={deployStatus.url} target="_blank" rel="noreferrer">View workflow run</a>}</div>
            </div>
          </div>
        )}
        {phase === "error" && (
          <div className="flex items-center gap-3 py-2">
            <XCircle className="h-6 w-6 shrink-0 text-destructive" />
            <div className="text-sm text-destructive">{error}</div>
          </div>
        )}

        <div className="flex justify-end gap-2">
          {phase === "proxy-auth" && (
            <>
              <Button variant="outline" onClick={cancel}>Cancel</Button>
              <Button disabled={!endpoint.trim() || !key.trim()} onClick={() => void confirmProxyPublish(endpoint.trim(), key.trim())}>
                <KeyRound className="h-4 w-4" />Publish via passphrase
              </Button>
            </>
          )}
          {phase === "confirm" && (
            <>
              <Button variant="outline" onClick={cancel}>Cancel</Button>
              <Button onClick={() => void confirmPublish()}><Rocket className="h-4 w-4" />Publish commit</Button>
            </>
          )}
          {phase === "conflict" && (
            <>
              <Button variant="outline" onClick={cancel}>Keep draft, cancel</Button>
              <Button variant="outline" onClick={async () => { cancel(); const c = getClient(); if (c) await useContentStore.getState().loadFromGitHub(c); }}>Reload remote (overwrite draft)</Button>
              <Button variant="destructive" onClick={() => void confirmPublish(true)}>Publish anyway</Button>
            </>
          )}
          {(phase === "published" || phase === "deploy-failed" || phase === "error") && <Button onClick={cancel}>Close</Button>}
          {phase === "error" && <Button variant="outline" onClick={() => void usePublishStore.getState().startPublish()}>Retry</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
