import { useMemo, useState } from "react";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Pencil, Trash2, Merge, Copy, Tv } from "lucide-react";
import type { Category } from "@/types";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { copyToClipboard } from "@/utils/download";
import { toast } from "@/stores/toastStore";
import { cn } from "@/utils/cn";

function SortableRow({ cat, count, onEdit, onMerge, onDelete, readOnly, playlistUrl }: {
  cat: Category; count: number; readOnly: boolean;
  onEdit: () => void; onMerge: () => void; onDelete: () => void; playlistUrl: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: cat.id, disabled: readOnly });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("flex items-center gap-3 rounded-md border bg-card p-3", isDragging && "z-10 shadow-lg opacity-90", !cat.enabled && "opacity-55")}
    >
      <button {...attributes} {...listeners} className="cursor-grab text-muted-foreground hover:text-foreground disabled:cursor-not-allowed" disabled={readOnly} aria-label={`Drag to reorder ${cat.name}`}>
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="shrink-0 font-medium">{cat.name}</span>
          <code className="truncate rounded bg-muted px-1.5 text-xs text-muted-foreground">{cat.slug}</code>
          {!cat.enabled && <Badge variant="outline">disabled</Badge>}
        </div>
        {cat.description && <p className="hidden truncate text-xs text-muted-foreground sm:block">{cat.description}</p>}
      </div>
      <Badge variant="secondary" className="gap-1"><Tv className="h-3 w-3" />{count}</Badge>
      <button onClick={async () => (await copyToClipboard(playlistUrl)) ? toast.success("Playlist URL copied") : toast.error("Copy failed")} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Copy playlist URL" aria-label={`Copy playlist URL for ${cat.name}`}>
        <Copy className="h-4 w-4" />
      </button>
      {!readOnly && (
        <>
          <button onClick={onEdit} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Edit" aria-label={`Edit ${cat.name}`}><Pencil className="h-4 w-4" /></button>
          <button onClick={onMerge} className="rounded p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" title="Merge into another category" aria-label={`Merge ${cat.name}`}><Merge className="h-4 w-4" /></button>
          <button onClick={onDelete} className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive" title="Delete" aria-label={`Delete ${cat.name}`}><Trash2 className="h-4 w-4" /></button>
        </>
      )}
    </div>
  );
}

export function CategoriesPage() {
  const { categories, channels, settings, upsertCategory, deleteCategories, reorderCategories, mergeCategory, updateChannels } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const [ordered, setOrdered] = useState<Category[] | null>(null);
  const [editCat, setEditCat] = useState<Category | "new" | null>(null);
  const [mergeFrom, setMergeFrom] = useState<Category | null>(null);
  const [mergeTo, setMergeTo] = useState("");
  const [deleteCat, setDeleteCat] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const list = useMemo(() => (ordered ?? [...categories].sort((a, b) => a.sortOrder - b.sortOrder)), [ordered, categories]);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    channels.forEach((c) => m.set(c.categoryId, (m.get(c.categoryId) ?? 0) + 1));
    return m;
  }, [channels]);
  const base = settings.repository.pagesBaseUrl;

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = list.map((c) => c.id);
    const next = arrayMove(list, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setOrdered(next);
    reorderCategories(next.map((c) => c.id));
  };

  const openEdit = (cat: Category | "new") => {
    setEditCat(cat);
    setName(cat === "new" ? "" : cat.name);
    setDesc(cat === "new" ? "" : cat.description ?? "");
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
          <p className="text-sm text-muted-foreground">Drag to reorder. Order controls playlist grouping.</p>
        </div>
        {!readOnly && <Button onClick={() => openEdit("new")}><Plus className="h-4 w-4" />New category</Button>}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={list.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {list.map((cat) => (
              <SortableRow
                key={cat.id}
                cat={cat}
                count={counts.get(cat.id) ?? 0}
                readOnly={!!readOnly}
                playlistUrl={`${base}/playlists/categories/${cat.slug}.m3u`}
                onEdit={() => openEdit(cat)}
                onMerge={() => { setMergeFrom(cat); setMergeTo(""); }}
                onDelete={() => setDeleteCat(cat)}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Dialog open={!!editCat} onOpenChange={() => setEditCat(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editCat === "new" ? "New category" : "Edit category"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sports" /></div>
            <div className="space-y-1.5"><Label>Description (optional)</Label><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
            {editCat !== "new" && editCat && (
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={editCat.enabled} onCheckedChange={(v) => upsertCategory({ ...editCat, enabled: v })} /> Enabled (channels in disabled categories are excluded from playlists)
              </label>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditCat(null)}>Cancel</Button>
            <Button
              disabled={!name.trim()}
              onClick={() => {
                upsertCategory(editCat === "new" ? { name: name.trim(), description: desc || undefined } : { ...editCat!, name: name.trim(), description: desc || undefined });
                setOrdered(null);
                setEditCat(null);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!mergeFrom} onOpenChange={() => setMergeFrom(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Merge “{mergeFrom?.name}”</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">All {counts.get(mergeFrom?.id ?? "") ?? 0} channel(s) move to the target category and “{mergeFrom?.name}” is removed.</p>
          <Select value={mergeTo} onChange={(e) => setMergeTo(e.target.value)}>
            <option value="">Choose target…</option>
            {categories.filter((c) => c.id !== mergeFrom?.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMergeFrom(null)}>Cancel</Button>
            <Button disabled={!mergeTo} onClick={() => { mergeCategory(mergeFrom!.id, mergeTo); setOrdered(null); setMergeFrom(null); toast.success("Categories merged"); }}>Merge</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteCat} onOpenChange={() => setDeleteCat(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteCat?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {(counts.get(deleteCat?.id ?? "") ?? 0) > 0
                ? `This category still has ${counts.get(deleteCat?.id ?? "")} channel(s). Move them first, or delete anyway — channels will be moved to the first remaining category.`
                : "This empty category will be removed. Takes effect after Save & Publish."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={() => {
                const used = counts.get(deleteCat!.id) ?? 0;
                if (used > 0) {
                  const fallback = categories.find((c) => c.id !== deleteCat!.id);
                  if (!fallback) { toast.error("No other category exists"); return; }
                  updateChannels(channels.filter((c) => c.categoryId === deleteCat!.id).map((c) => c.id), { categoryId: fallback.id });
                }
                deleteCategories([deleteCat!.id]);
                setOrdered(null);
                setDeleteCat(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
