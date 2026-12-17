import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel,
  useReactTable, type ColumnDef, type SortingState,
} from "@tanstack/react-table";
import {
  PlusCircle, MoreHorizontal, Play, Copy, FileText, Pencil, CopyPlus, Trash2, Image as ImageIcon,
  ArrowUpDown, LayoutGrid, Table2, Download, Search, ChevronLeft, ChevronRight, Eraser,
} from "lucide-react";
import type { IPTVChannel } from "@/types";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { useUiStore } from "@/stores/uiStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ChannelLogo } from "@/components/channels/ChannelLogo";
import { StreamPlayerDialog } from "@/components/player/StreamPlayerDialog";
import { BulkAssignDialog, type BulkField } from "@/components/channels/BulkAssignDialog";
import { generateM3U } from "@/services/playlist/generate";
import { copyToClipboard, downloadText } from "@/utils/download";
import { formatRelative } from "@/utils/date";
import { toast } from "@/stores/toastStore";

export function singleChannelM3u(ch: IPTVChannel, ctx: { categories: Parameters<typeof generateM3U>[1]["categories"]; settings: Parameters<typeof generateM3U>[1]["settings"] }): string {
  return generateM3U([{ ...ch, enabled: true }], ctx).content;
}

export function ChannelsPage() {
  const { channels, categories, logos, settings, deleteChannels, setChannelEnabled, upsertChannel } = useContentStore();
  const { readOnly } = useAuthStore();
  const { channelView, setChannelView, pageSize } = useUiStore();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [catFilter, setCatFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [langFilter, setLangFilter] = useState("all");
  const [qualityFilter, setQualityFilter] = useState("all");
  const [enabledFilter, setEnabledFilter] = useState("all");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState({});
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [bulkField, setBulkField] = useState<BulkField | null>(null);
  const [showDupes, setShowDupes] = useState(false);

  const genCtx = { categories, settings };
  const countries = useMemo(() => [...new Set(channels.map((c) => c.country).filter(Boolean))].sort() as string[], [channels]);
  const languages = useMemo(() => [...new Set(channels.map((c) => c.language).filter(Boolean))].sort() as string[], [channels]);
  const dupUrlSet = useMemo(() => {
    const m = new Map<string, number>();
    channels.forEach((c) => m.set(c.streamUrl, (m.get(c.streamUrl) ?? 0) + 1));
    const s = new Set<string>();
    channels.forEach((c) => { if ((m.get(c.streamUrl) ?? 0) > 1) s.add(c.id); });
    return s;
  }, [channels]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return channels.filter((c) => {
      if (q && ![c.name, c.tvgId, c.tvgName, c.streamUrl].some((f) => f?.toLowerCase().includes(q))) return false;
      if (catFilter !== "all" && c.categoryId !== catFilter) return false;
      if (countryFilter !== "all" && c.country !== countryFilter) return false;
      if (langFilter !== "all" && c.language !== langFilter) return false;
      if (qualityFilter !== "all" && (c.quality ?? "Unknown") !== qualityFilter) return false;
      if (enabledFilter === "enabled" && !c.enabled) return false;
      if (enabledFilter === "disabled" && c.enabled) return false;
      if (showDupes && !dupUrlSet.has(c.id)) return false;
      return true;
    });
  }, [channels, search, catFilter, countryFilter, langFilter, qualityFilter, enabledFilter, showDupes, dupUrlSet]);

  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";

  const columns = useMemo<ColumnDef<IPTVChannel>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <Checkbox
            checked={table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? "indeterminate" : false}
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(v === true)}
            aria-label="Select all"
          />
        ),
        cell: ({ row }) => <Checkbox checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(v === true)} aria-label={`Select ${row.original.name}`} />,
        enableSorting: false,
        size: 32,
      },
      {
        id: "logo",
        header: "",
        cell: ({ row }) => <ChannelLogo channel={row.original} baseUrl={settings.repository.pagesBaseUrl} logos={logos} />,
        enableSorting: false,
        size: 60,
      },
      {
        accessorKey: "name",
        header: ({ column }) => (
          <button className="flex items-center gap-1" onClick={() => column.toggleSorting()}>
            Name <ArrowUpDown className="h-3 w-3" />
          </button>
        ),
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate font-medium">{row.original.name}</div>
            <div className="truncate text-xs text-muted-foreground">{row.original.tvgId || row.original.streamUrl}</div>
          </div>
        ),
      },
      { accessorKey: "channelNumber", header: "#", size: 50, cell: ({ row }) => row.original.channelNumber ?? "—" },
      { id: "category", header: "Category", cell: ({ row }) => <Badge variant="secondary">{catName(row.original.categoryId)}</Badge> },
      { accessorKey: "country", header: "Country", cell: ({ row }) => row.original.country ?? "—" },
      { accessorKey: "language", header: "Language", cell: ({ row }) => row.original.language ?? "—" },
      { accessorKey: "quality", header: "Quality", cell: ({ row }) => row.original.quality ?? "Unknown" },
      {
        accessorKey: "enabled",
        header: "Enabled",
        cell: ({ row }) => (
          <Switch
            checked={row.original.enabled}
            disabled={readOnly}
            onCheckedChange={(v) => setChannelEnabled([row.original.id], v)}
            aria-label={`Toggle ${row.original.name}`}
          />
        ),
      },
      { accessorKey: "updatedAt", header: "Modified", cell: ({ row }) => <span className="text-xs text-muted-foreground">{formatRelative(row.original.updatedAt)}</span> },
      {
        id: "actions",
        enableSorting: false,
        cell: ({ row }) => {
          const ch = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="rounded-md p-1.5 hover:bg-accent" aria-label={`Actions for ${ch.name}`}><MoreHorizontal className="h-4 w-4" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{ch.name}</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setPreviewId(ch.id)}><Play /> Preview stream</DropdownMenuItem>
                <DropdownMenuItem onClick={async () => (await copyToClipboard(ch.streamUrl)) ? toast.success("Stream URL copied") : toast.error("Copy failed")}><Copy /> Copy stream URL</DropdownMenuItem>
                <DropdownMenuItem onClick={async () => (await copyToClipboard(singleChannelM3u(ch, genCtx))) ? toast.success("M3U entry copied") : toast.error("Copy failed")}><FileText /> Copy M3U entry</DropdownMenuItem>
                <DropdownMenuSeparator />
                {!readOnly && <DropdownMenuItem asChild><Link to={`/channels/${ch.id}`}><Pencil /> Edit</Link></DropdownMenuItem>}
                {!readOnly && (
                  <DropdownMenuItem
                    onClick={() => {
                      const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = ch;
                      upsertChannel({ ...rest, name: `${ch.name} (copy)`, tvgId: ch.tvgId ? `${ch.tvgId}-copy` : "" });
                      toast.success("Channel duplicated");
                    }}
                  >
                    <CopyPlus /> Duplicate
                  </DropdownMenuItem>
                )}
                {!readOnly && <DropdownMenuItem onClick={() => setBulkField("categoryId")}><ImageIcon /> Move to category…</DropdownMenuItem>}
                {!readOnly && (
                  <DropdownMenuItem
                    onClick={() => {
                      const sib = channels.filter((c) => c.categoryId === ch.categoryId).sort((a, b) => a.sortOrder - b.sortOrder);
                      const i = sib.findIndex((c) => c.id === ch.id);
                      if (i > 0) {
                        const other = sib[i - 1];
                        useContentStore.getState().updateChannels([ch.id], { sortOrder: other.sortOrder });
                        useContentStore.getState().updateChannels([other.id], { sortOrder: ch.sortOrder });
                      }
                    }}
                  >
                    <ArrowUpDown /> Move up in category
                  </DropdownMenuItem>
                )}
                {!readOnly && (
                  <DropdownMenuItem
                    onClick={() => {
                      const sib = channels.filter((c) => c.categoryId === ch.categoryId).sort((a, b) => a.sortOrder - b.sortOrder);
                      const i = sib.findIndex((c) => c.id === ch.id);
                      if (i >= 0 && i < sib.length - 1) {
                        const other = sib[i + 1];
                        useContentStore.getState().updateChannels([ch.id], { sortOrder: other.sortOrder });
                        useContentStore.getState().updateChannels([other.id], { sortOrder: ch.sortOrder });
                      }
                    }}
                  >
                    <ArrowUpDown /> Move down in category
                  </DropdownMenuItem>
                )}
                {!readOnly && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-destructive" onClick={() => setDeleteIds([ch.id])}><Trash2 /> Delete</DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [categories, logos, settings, readOnly],
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize } },
  });

  const selectedIds = table.getSelectedRowModel().rows.map((r) => r.original.id);

  const exportSelection = (ids: string[]) => {
    const list = channels.filter((c) => ids.includes(c.id));
    downloadText("channels-export.m3u", generateM3U(list, genCtx).content, "audio/x-mpegurl");
    toast.success(`Exported ${list.length} channels`);
  };

  const dedupe = () => {
    const seen = new Set<string>();
    const toDelete: string[] = [];
    for (const c of channels) {
      if (seen.has(c.streamUrl)) toDelete.push(c.id);
      else seen.add(c.streamUrl);
    }
    if (toDelete.length) {
      deleteChannels(toDelete);
      toast.success(`Removed ${toDelete.length} duplicate channel(s)`);
    } else toast.info("No duplicate stream URLs found");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Channels</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} of {channels.length} channels</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border">
            <button onClick={() => setChannelView("table")} className={`p-2 ${channelView === "table" ? "bg-accent" : ""}`} aria-label="Table view"><Table2 className="h-4 w-4" /></button>
            <button onClick={() => setChannelView("grid")} className={`p-2 ${channelView === "grid" ? "bg-accent" : ""}`} aria-label="Grid view"><LayoutGrid className="h-4 w-4" /></button>
          </div>
          {!readOnly && <Button asChild><Link to="/channels/new"><PlusCircle className="h-4 w-4" />Add channel</Link></Button>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setParams(e.target.value ? { q: e.target.value } : {}); }} placeholder="Search name, TVG ID or URL…" className="pl-8" />
        </div>
        <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-40" aria-label="Filter by category">
          <option value="all">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="w-36" aria-label="Filter by country">
          <option value="all">All countries</option>
          {countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={langFilter} onChange={(e) => setLangFilter(e.target.value)} className="w-36" aria-label="Filter by language">
          <option value="all">All languages</option>
          {languages.map((l) => <option key={l} value={l}>{l}</option>)}
        </Select>
        <Select value={qualityFilter} onChange={(e) => setQualityFilter(e.target.value)} className="w-32" aria-label="Filter by quality">
          <option value="all">All qualities</option>
          {["SD", "HD", "FHD", "UHD", "Unknown"].map((q) => <option key={q} value={q}>{q}</option>)}
        </Select>
        <Select value={enabledFilter} onChange={(e) => setEnabledFilter(e.target.value)} className="w-32" aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="enabled">Enabled</option>
          <option value="disabled">Disabled</option>
        </Select>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <Checkbox checked={showDupes} onCheckedChange={(v) => setShowDupes(v === true)} /> Duplicates only
        </label>
      </div>

      {selectedIds.length > 0 && !readOnly && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-panel p-2 text-sm">
          <span className="px-2 font-medium">{selectedIds.length} selected</span>
          <Button size="sm" variant="outline" onClick={() => setChannelEnabled(selectedIds, true)}>Enable</Button>
          <Button size="sm" variant="outline" onClick={() => setChannelEnabled(selectedIds, false)}>Disable</Button>
          <Button size="sm" variant="outline" onClick={() => setBulkField("categoryId")}>Category…</Button>
          <Button size="sm" variant="outline" onClick={() => setBulkField("country")}>Country…</Button>
          <Button size="sm" variant="outline" onClick={() => setBulkField("language")}>Language…</Button>
          <Button size="sm" variant="outline" onClick={() => setBulkField("quality")}>Quality…</Button>
          <Button size="sm" variant="outline" onClick={() => exportSelection(selectedIds)}><Download className="h-4 w-4" />Export</Button>
          <Button size="sm" variant="destructive" onClick={() => setDeleteIds(selectedIds)}><Trash2 className="h-4 w-4" />Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setRowSelection({})}>Clear</Button>
        </div>
      )}
      {!readOnly && (
        <div className="flex justify-end">
          <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={dedupe}><Eraser className="h-4 w-4" />Remove duplicate URLs</Button>
        </div>
      )}

      {channelView === "table" ? (
        <>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((hg) => (
                  <TableRow key={hg.id}>
                    {hg.headers.map((h) => (
                      <TableHead key={h.id} style={{ width: h.column.getSize() !== 150 ? h.column.getSize() : undefined }}>
                        {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows.length === 0 && (
                  <TableRow><TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">No channels match. <Link to="/channels/new" className="text-primary">Add one</Link> or import an M3U.</TableCell></TableRow>
                )}
                {table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id} data-state={row.getIsSelected() && "selected"} className={!row.original.enabled ? "opacity-55" : undefined}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span>
            <div className="flex gap-1">
              <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {filtered.slice(0, 200).map((ch) => (
            <Link key={ch.id} to={`/channels/${ch.id}`} className="group rounded-lg border bg-card p-3 hover:border-primary/50">
              <div className="flex h-16 items-center justify-center rounded bg-muted"><ChannelLogo channel={ch} baseUrl={settings.repository.pagesBaseUrl} logos={logos} size="lg" /></div>
              <div className="mt-2 truncate text-sm font-medium">{ch.name}</div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">{catName(ch.categoryId)}</span>
                {!ch.enabled && <Badge variant="outline">off</Badge>}
              </div>
            </Link>
          ))}
          {filtered.length === 0 && <p className="col-span-full py-10 text-center text-muted-foreground">No channels match.</p>}
        </div>
      )}

      {previewId && <StreamPlayerDialog channelId={previewId} onClose={() => setPreviewId(null)} />}

      <AlertDialog open={!!deleteIds} onOpenChange={() => setDeleteIds(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteIds?.length} channel(s)?</AlertDialogTitle>
            <AlertDialogDescription>This removes them from the draft. The change is permanent only after Save &amp; Publish.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={() => { deleteChannels(deleteIds ?? []); setRowSelection({}); setDeleteIds(null); }}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BulkAssignDialog field={bulkField} ids={selectedIds.length ? selectedIds : deleteIds ?? []} onClose={() => setBulkField(null)} />
    </div>
  );
}
