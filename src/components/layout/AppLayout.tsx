import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { Toaster } from "./Toaster";
import { PublishDialog } from "@/components/github/PublishDialog";
import { useAuthStore } from "@/stores/authStore";
import { useContentStore } from "@/stores/contentStore";
import { toast } from "@/stores/toastStore";

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isExpired, logout, touch } = useAuthStore();
  const dirty = useContentStore((s) => s.dirty);
  const loaded = useContentStore((s) => s.loaded);

  // Session timeout check
  useEffect(() => {
    const t = setInterval(() => {
      if (isExpired()) {
        logout();
        toast.info("Session expired", "Sign in again to continue editing.");
        navigate("/login");
      }
    }, 30_000);
    return () => clearInterval(t);
  }, [isExpired, logout, navigate]);

  // Activity tracking
  useEffect(() => {
    const handler = () => touch();
    window.addEventListener("pointerdown", handler);
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("pointerdown", handler);
      window.removeEventListener("keydown", handler);
    };
  }, [touch]);

  // Unsaved-changes warning on tab close
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  if (!loaded) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6" key={location.pathname}>
          <Outlet />
        </main>
      </div>
      <PublishDialog />
      <Toaster />
    </div>
  );
}
