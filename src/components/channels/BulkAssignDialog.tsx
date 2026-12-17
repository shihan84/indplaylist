import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useContentStore } from "@/stores/contentStore";
import { toast } from "@/stores/toastStore";
import type { Quality } from "@/types";

export type BulkField = "categoryId" | "country" | "language" | "quality";

export function BulkAssignDialog({ field, ids, onClose }: { field: BulkField | null; ids: string[]; onClose: () => void }) {
  const { categories, updateChannels } = useContentStore();
  const [value, setValue] = useState("");
  if (!field) return null;

  const apply = () => {
    if (!value) return;
    updateChannels(ids, field === "quality" ? { quality: value as Quality } : { [field]: value });
    toast.success(`Updated ${ids.length} channel(s)`);
    setValue("");
    onClose();
  };

  return (
    <Dialog open={!!field} onOpenChange={() => onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Set {field} for {ids.length} channel(s)</DialogTitle></DialogHeader>
        <div className="space-y-2">
          <Label>Value</Label>
          {field === "categoryId" ? (
            <Select value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">Select category…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          ) : field === "quality" ? (
            <Select value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">Select quality…</option>
              {["SD", "HD", "FHD", "UHD", "Unknown"].map((q) => <option key={q} value={q}>{q}</option>)}
            </Select>
          ) : (
            <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={field === "country" ? "e.g. India" : "e.g. Hindi"} />
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={apply} disabled={!value}>Apply</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
