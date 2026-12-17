import { X, CheckCircle2, AlertCircle, Info } from "lucide-react";
import { useToastStore } from "@/stores/toastStore";
import { cn } from "@/utils/cn";

const icons = {
  default: Info,
  success: CheckCircle2,
  destructive: AlertCircle,
};

export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div className="fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => {
        const Icon = icons[t.variant];
        return (
          <div
            key={t.id}
            className={cn(
              "flex items-start gap-3 rounded-lg border bg-panel p-4 shadow-lg animate-slide-in",
              t.variant === "destructive" && "border-destructive/50",
              t.variant === "success" && "border-success/50",
            )}
          >
            <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.variant === "destructive" ? "text-destructive" : t.variant === "success" ? "text-success" : "text-primary")} />
            <div className="flex-1 text-sm">
              <div className="font-medium">{t.title}</div>
              {t.description && <div className="mt-1 text-muted-foreground break-words">{t.description}</div>}
            </div>
            <button onClick={() => dismiss(t.id)} className="text-muted-foreground hover:text-foreground" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
