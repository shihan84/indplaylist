import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Github, KeyRound, Loader2, ShieldCheck, Eye, EyeOff, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { validateToken } from "@/services/github/auth";
import { GitHubApiError } from "@/services/github/errors";
import { useAuthStore } from "@/stores/authStore";
import { useContentStore } from "@/stores/contentStore";
import { loadDraft } from "@/services/storage/drafts";
import { toast } from "@/stores/toastStore";

export function LoginPage() {
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setSession = useAuthStore((s) => s.setSession);
  const setReadOnly = useAuthStore((s) => s.setReadOnly);
  const settings = useContentStore((s) => s.settings);
  const loadFromGitHub = useContentStore((s) => s.loadFromGitHub);
  const navigate = useNavigate();

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await validateToken(token, settings.repository);
      if (!result.repoAccess.canWrite) {
        setError("Token works, but the repository is read-only for this account. Grant Contents: Read and write on shihan84/indplaylist.");
        setBusy(false);
        return;
      }
      if (!result.repoAccess.branchExists) {
        setError(`Branch "${settings.repository.branch}" was not found in the repository.`);
        setBusy(false);
        return;
      }
      setSession(token, result.user, result.client);
      const pendingDraft = loadDraft();
      await loadFromGitHub(result.client);
      const freshSha = useContentStore.getState().baseSha;
      if (pendingDraft && useContentStore.getState().restoreDraftIfAny()) {
        useContentStore.setState({ baseSha: freshSha });
        toast.info("Unsaved draft restored", "Your local changes were kept. Review them, then Save & Publish.");
      }
      toast.success(`Signed in as ${result.user.login}`);
      navigate("/");
    } catch (err) {
      setError(err instanceof GitHubApiError ? err.message : "Could not validate token. Check your connection.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15">
            <Github className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="text-xl">IND IPTV Manager</CardTitle>
          <CardDescription>
            Sign in with a GitHub fine-grained token to manage the playlist repository.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={signIn} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="token">GitHub personal access token</Label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="token"
                  type={show ? "text" : "password"}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="github_pat_…"
                  className="pl-9 pr-10"
                  autoComplete="off"
                  required
                />
                <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground" aria-label={show ? "Hide token" : "Show token"}>
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Required: fine-grained PAT for <code>{settings.repository.owner}/{settings.repository.repo}</code> with{" "}
                <strong>Contents: Read and write</strong>. The token is kept in memory only — never stored.
              </p>
            </div>
            {error && (
              <div className="flex gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <Button type="submit" className="w-full" disabled={busy || !token.trim()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {busy ? "Validating…" : "Validate & sign in"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={async () => {
                setReadOnly(true);
                const s = useContentStore.getState();
                if (s.source !== "github" && !s.restoreDraftIfAny()) await s.loadLocal();
                navigate("/");
              }}
            >
              Browse read-only without signing in
            </Button>
          </form>
        </CardContent>
      </Card>
      <p className="mt-6 text-center text-xs text-muted-foreground">Shresht Broadcasting — Ashish</p>
    </div>
  );
}
