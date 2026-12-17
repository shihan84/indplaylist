import { useEffect } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate, useParams, Link } from "react-router-dom";
import { Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LogoPicker } from "@/components/channels/LogoPicker";
import { useContentStore } from "@/stores/contentStore";
import { useAuthStore } from "@/stores/authStore";
import { channelFormSchema } from "@/schemas/channel";
import { toast } from "@/stores/toastStore";
import type { Quality, StreamType } from "@/types";

const formSchema = channelFormSchema.extend({
  channelNumber: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().int().min(0).max(99999).optional()),
  tags: z.preprocess((v) => (typeof v === "string" ? v.split(",").map((t) => t.trim()).filter(Boolean) : v), z.array(z.string()).max(20).optional()),
});
type FormValues = z.input<typeof formSchema>;

export function ChannelFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { channels, categories, epgSources, settings, upsertChannel } = useContentStore();
  const readOnly = useAuthStore((s) => s.readOnly);
  const existing = id ? channels.find((c) => c.id === id) : undefined;
  const isEdit = !!existing;

  const { register, handleSubmit, control, reset, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "", tvgId: "", tvgName: "", streamUrl: "", categoryId: categories[0]?.id ?? "",
      country: settings.preferences.defaultCountry, language: settings.preferences.defaultLanguage,
      enabled: true, featured: false,
    },
  });

  useEffect(() => {
    if (existing) {
      reset({ ...existing, tags: existing.tags ?? [] } as FormValues);
    } else if (categories.length) {
      reset((v) => ({ ...v, categoryId: categories[0].id }));
    }
  }, [existing?.id, reset, categories]);

  const onSubmit = (values: FormValues) => {
    const parsed = formSchema.parse(values);
    upsertChannel({ ...(existing ?? {}), ...parsed } as Parameters<typeof upsertChannel>[0]);
    toast.success(isEdit ? "Channel updated" : "Channel added", "Save & Publish to push changes to GitHub.");
    navigate("/channels");
  };

  if (id && !existing) {
    return <div className="py-20 text-center text-muted-foreground">Channel not found. <Link to="/channels" className="text-primary">Back</Link></div>;
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">{isEdit ? `Edit: ${existing.name}` : "Add channel"}</h1>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => navigate(-1)}><X className="h-4 w-4" />Cancel</Button>
          <Button type="submit" disabled={readOnly}><Save className="h-4 w-4" />{isEdit ? "Save changes" : "Add channel"}</Button>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Basics</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">Channel name *</Label>
            <Input id="name" {...register("name")} placeholder="e.g. Demo News HD" />
            {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="categoryId">Category *</Label>
            <Controller control={control} name="categoryId" render={({ field }) => (
              <Select id="categoryId" {...field}>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            )} />
            {errors.categoryId && <p className="text-xs text-destructive">{errors.categoryId.message}</p>}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="streamUrl">Stream URL *</Label>
            <Input id="streamUrl" {...register("streamUrl")} placeholder="https://example.com/live/index.m3u8" />
            {errors.streamUrl && <p className="text-xs text-destructive">{errors.streamUrl.message}</p>}
            <p className="text-xs text-muted-foreground">Only http(s)/rtmp/rtsp. Never store URLs with embedded credentials — everything here is published publicly.</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Logo</CardTitle></CardHeader>
        <CardContent>
          <Controller control={control} name="logoPath" render={({ field }) => (
            <Controller control={control} name="logoUrl" render={({ field: urlField }) => (
              <LogoPicker logoPath={field.value} logoUrl={urlField.value} onChange={(v) => { field.onChange(v.logoPath); urlField.onChange(v.logoUrl); }} />
            )} />
          )} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Metadata</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="tvgId">TVG ID</Label><Input id="tvgId" {...register("tvgId")} placeholder="demo.news" /></div>
          <div className="space-y-1.5"><Label htmlFor="tvgName">TVG name</Label><Input id="tvgName" {...register("tvgName")} placeholder="Demo News" /></div>
          <div className="space-y-1.5"><Label htmlFor="channelNumber">Channel number</Label><Input id="channelNumber" type="number" {...register("channelNumber")} placeholder="101" /></div>
          <div className="space-y-1.5">
            <Label htmlFor="quality">Quality</Label>
            <Controller control={control} name="quality" render={({ field }) => (
              <Select id="quality" {...field} value={field.value ?? "Unknown"}>
                {(["SD", "HD", "FHD", "UHD", "Unknown"] as Quality[]).map((q) => <option key={q} value={q}>{q}</option>)}
              </Select>
            )} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="streamType">Stream type</Label>
            <Controller control={control} name="streamType" render={({ field }) => (
              <Select id="streamType" {...field} value={field.value ?? ""}>
                <option value="">Auto-detect</option>
                {(["HLS", "HTTP", "Other"] as StreamType[]).map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            )} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="epgId">EPG mapping (XMLTV channel id)</Label>
            <Input id="epgId" {...register("epgId")} list="epg-ids" placeholder="channel.xmltv.id" />
            <datalist id="epg-ids">{epgSources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</datalist>
          </div>
          <div className="space-y-1.5"><Label htmlFor="country">Country</Label><Input id="country" {...register("country")} /></div>
          <div className="space-y-1.5"><Label htmlFor="language">Language</Label><Input id="language" {...register("language")} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="tags">Tags (comma separated)</Label><Input id="tags" {...register("tags")} placeholder="news, india, english" /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="description">Description</Label><Textarea id="description" {...register("description")} rows={2} /></div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap gap-8 p-5">
          <Controller control={control} name="enabled" render={({ field }) => (
            <label className="flex items-center gap-3"><Switch checked={field.value} onCheckedChange={field.onChange} /><span className="text-sm">Enabled (included in playlists)</span></label>
          )} />
          <Controller control={control} name="featured" render={({ field }) => (
            <label className="flex items-center gap-3"><Switch checked={field.value} onCheckedChange={field.onChange} /><span className="text-sm">Featured</span></label>
          )} />
        </CardContent>
      </Card>
    </form>
  );
}
