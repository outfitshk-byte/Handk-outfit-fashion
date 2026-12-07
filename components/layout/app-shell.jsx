"use client";

import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { OfflineBanner } from "@/components/layout/sync-status";
import { AuthGuard } from "@/components/layout/auth-guard";
import { useUiStore } from "@/store/ui.store";
import { useAuthStore } from "@/store/auth.store";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";

export function AppShell({ children }) {
  const pathname = usePathname();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const user = useAuthStore((s) => s.user);
  const isLogin = pathname === ROUTES.login;

  if (isLogin || !user) {
    return <AuthGuard>{children}</AuthGuard>;
  }

  return (
    <AuthGuard>
      <div className="min-h-screen bg-background">
        <Sidebar />
        <div
          className={cn(
            "min-h-screen transition-[padding] duration-200",
            collapsed ? "lg:ps-[76px]" : "lg:ps-[252px]"
          )}
        >
          <OfflineBanner />
          <Header />
          <main className="px-4 py-5 lg:px-6">{children}</main>
        </div>
      </div>
    </AuthGuard>
  );
}
