import { useEffect, useState } from "react";
import { GitCommitHorizontal, ExternalLink, RotateCcw, Loader2, RefreshCw } from "lucide-react";
import { getClient, useAuthStore } from "@/stores/authStore";
import { useContentStore } from "@/stores/contentStore";
import { GitHubRepoService } from "@/services/github/repo";
import { DATA_PATHS, parseChannelsFile } from "@/services/storage/dataFiles";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { CommitInfo } from "@/types";
import { formatDateTime } from "@/utils/date";
import { toast } from "@/stores/toastStore";
import { nowIso } from "@/utils/date";

export function HistoryPage() {
  const { user, readOnly } = useAuthStore();
  const { channels, baseSha, setLibrary, markDirty } = useContentStore();
  const [commits, setCommits] = useState<CommitInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoreSha, setRestoreSha] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [filesBySha, setFilesBySha] = useState<Map<string, string[]>>(new Map());

  const load = async () => {
    const client = getClient();
    if (!client) return;
    setLoading(true);
    try {
      const svc = new GitHubRepoService(client);
      const list = await svc.listCommits(30);
      setCommits(list);
      // Fetch changed-file lists lazily for the first few content commits
      const managed = list.slice(0, 15);
      const map = new Map<string, string[]>();
      await Promise.all(
        managed.map(async (c) => {
          try {
            const files = await svc.getCommitFiles(c.sha);
            map.set(c.sha, files.filter((f) => f.filename.startsWith("public/")).map((f) => f.filename));
          } catch { map.set(c.sha, []); }
        }),
      );
      setFilesBySha(map);
    } catch (e) {
      toast.error("Could not load history", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [user]);

  const restore = async (sha: string) => {
    const client = getClient();
    if (!client) return;
    setRestoring(true);
    try {
      const svc = new GitHubRepoService(client);
      const file = await svc.getFileText(DATA_PATHS.channels, sha);
      if (!file) throw new Error("channels.json not found in that commit");
      const restoredChannels = parseChannelsFile(file.content);
      setLibrary({ channels: restoredChannels });
      markDirty("channels");
      toast.success("Snapshot loaded into draft", `${restoredChannels.length} channels restored. Review then Save & Publish — history is preserved via a new commit.`);
    } catch (e) {
      toast.error("Restore failed", (e as Error).message);
    } finally {
      setRestoring(false);
      setRestoreSha(null);
    }
  };

  if (!user || readOnly) {
    return <div className="py-20 text-center text-muted-foreground">Sign in to view repository history.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">GitHub History</h1>
          <p className="text-sm text-muted-foreground">Current base: <code>{baseSha?.slice(0, 7) ?? "—"}</code> · {channels.length} channels in draft</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />Refresh</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow><TableHead>Commit</TableHead><TableHead>Author</TableHead><TableHead>Date</TableHead><TableHead>Managed files</TableHead><TableHead></TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {loading && commits.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></TableCell></TableRow>}
              {commits.map((c) => (
                <TableRow key={c.sha}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <GitCommitHorizontal className="h-4 w-4 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <div className="truncate font-medium">{c.message}</div>
                        <code className="text-xs text-muted-foreground">{c.sha.slice(0, 7)}</code>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">{c.author}</TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDateTime(c.date)}</TableCell>
                  <TableCell className="max-w-56">
                    <div className="flex flex-wrap gap-1">
                      {(filesBySha.get(c.sha) ?? []).slice(0, 3).map((f) => <Badge key={f} variant="outline" className="text-xs">{f.split("/").pop()}</Badge>)}
                      {(filesBySha.get(c.sha)?.length ?? 0) > 3 && <Badge variant="outline">+{filesBySha.get(c.sha)!.length - 3}</Badge>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" asChild><a href={c.url} target="_blank" rel="noreferrer" aria-label="View on GitHub"><ExternalLink className="h-4 w-4" /></a></Button>
                      <Button size="sm" variant="outline" onClick={() => setRestoreSha(c.sha)}><RotateCcw className="h-4 w-4" />Restore channels</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && commits.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No commits found.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <AlertDialog open={!!restoreSha} onOpenChange={() => setRestoreSha(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Restore channel snapshot?</AlertDialogTitle>
            <AlertDialogDescription>
              Channels from commit <code>{restoreSha?.slice(0, 7)}</code> will replace the current draft. This is a forward restore —
              nothing is rewritten in history; the change takes effect via a new commit on Save &amp; Publish. Loaded at {nowIso()}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => restoreSha && void restore(restoreSha)} disabled={restoring}>
              {restoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}Restore to draft
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
