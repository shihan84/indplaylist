import { useState } from "react";
import { Activity, PlayCircle, StopCircle, Download } from "lucide-react";
import { useContentStore } from "@/stores/contentStore";
import { useMonitorStore } from "@/stores/monitorStore";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { StreamTestResult } from "@/types";
import { formatRelative } from "@/utils/date";
import { downloadText } from "@/utils/download";
import { cn } from "@/utils/cn";

const STATUS_META: Record<StreamTestResult["status"], { label: string; variant: "secondary" | "success" | "destructive" | "warning" | "outline" }> = {
  untested: { label: "Untested", variant: "outline" },
  testing: { label: "Testing…", variant: "secondary" },
  reachable: { label: "Reachable", variant: "success" },
  "playback-verified": { label: "Playback verified", variant: "success" },
  "network-failure": { label: "Network failure", variant: "destructive" },
  "cors-inconclusive": { label: "Inconclusive (CORS)", variant: "warning" },
  "auth-required": { label: "Auth required", variant: "warning" },
  unsupported: { label: "Unsupported", variant: "secondary" },
  unknown: { label: "Unknown", variant: "secondary" },
};

export function MonitorPage() {
  const { channels, categories } = useContentStore();
  const { results, running, done, total, runTests, cancel } = useMonitorStore();
  const [scope, setScope] = useState<"enabled" | "all">("enabled");

  const list = scope === "enabled" ? channels.filter((c) => c.enabled) : channels;
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";

  const exportResults = () => {
    const rows = [["channel", "url", "status", "http", "latency_ms", "error", "tested_at"].join(",")];
    for (const c of channels) {
      const r = results.get(c.id);
      if (r) rows.push([`"${c.name.replace(/"/g, '""')}"`, `"${c.streamUrl}"`, r.status, r.httpStatus ?? "", r.latencyMs ?? "", `"${(r.error ?? "").replace(/"/g, '""')}"`, r.testedAt ?? ""].join(","));
    }
    downloadText("stream-diagnostics.csv", rows.join("\n"), "text/csv");
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stream Monitor</h1>
        <p className="text-sm text-muted-foreground">
          On-demand diagnostics only — no background polling. A browser CORS rejection does not prove a stream is offline. Max 3 concurrent requests.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={scope} onChange={(e) => setScope(e.target.value as "enabled" | "all")} className="w-48">
          <option value="enabled">Enabled channels ({channels.filter((c) => c.enabled).length})</option>
          <option value="all">All channels ({channels.length})</option>
        </Select>
        {!running ? (
          <Button onClick={() => void runTests(list.map((c) => ({ channelId: c.id, streamUrl: c.streamUrl })))} disabled={!list.length}>
            <Activity className="h-4 w-4" />Test {list.length} channel(s)
          </Button>
        ) : (
          <Button variant="destructive" onClick={cancel}><StopCircle className="h-4 w-4" />Cancel</Button>
        )}
        <Button variant="outline" onClick={exportResults} disabled={results.size === 0}><Download className="h-4 w-4" />Export CSV</Button>
        {running && <div className="flex items-center gap-2"><Progress value={(done / Math.max(1, total)) * 100} className="w-40" /><span className="text-xs text-muted-foreground">{done}/{total}</span></div>}
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Channel</TableHead><TableHead>Category</TableHead><TableHead>Status</TableHead><TableHead>Latency</TableHead><TableHead>Detail</TableHead><TableHead>Tested</TableHead><TableHead></TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {list.slice(0, 500).map((c) => {
              const r = results.get(c.id);
              const meta = STATUS_META[r?.status ?? "untested"];
              return (
                <TableRow key={c.id} className={cn(!c.enabled && "opacity-55")}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-xs">{catName(c.categoryId)}</TableCell>
                  <TableCell><Badge variant={meta.variant}>{meta.label}</Badge></TableCell>
                  <TableCell className="text-xs tabular-nums">{r?.latencyMs != null ? `${r.latencyMs} ms` : "—"}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs text-muted-foreground" title={r?.error}>{r?.error ?? ""}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{formatRelative(r?.testedAt)}</TableCell>
                  <TableCell>
                    <Button size="sm" variant="ghost" disabled={running} onClick={() => void runTests([{ channelId: c.id, streamUrl: c.streamUrl }])} aria-label={`Test ${c.name}`}>
                      <PlayCircle className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {list.length === 0 && <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No channels to test.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {list.length > 500 && <p className="text-xs text-muted-foreground">Showing first 500 of {list.length} channels.</p>}
    </div>
  );
}
