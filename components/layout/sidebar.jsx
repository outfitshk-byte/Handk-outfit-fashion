"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Barcode,
  BarChart3,
  Boxes,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  ShoppingBag,
  Keyboard,
  Store,
  Undo2,
  UserRound,
  Users,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/logo";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { useAuthStore } from "@/store/auth.store";
import { authService } from "@/services/auth.service";
import { ROUTES } from "@/constants/routes";
import { cn } from "@/lib/utils";
import { canManageProducts, canManageUsers, canProcessReturn, canViewActivity, canViewReports } from "@/lib/permissions";

const NAV = [
  { href: ROUTES.dashboard, key: "nav.dashboard", icon: LayoutDashboard },
  { href: ROUTES.pos, key: "nav.pos", icon: Store },
  { href: ROUTES.quickSale, key: "nav.quickSale", icon: Keyboard },
  { href: ROUTES.sales, key: "nav.sales", icon: ShoppingBag },
  { href: ROUTES.returns, key: "nav.returns", icon: Undo2, check: canProcessReturn },
  { href: ROUTES.products, key: "nav.products", icon: Package, check: canManageProducts },
  { href: ROUTES.barcodes, key: "nav.barcodes", icon: Barcode, check: canManageProducts },
  { href: ROUTES.inventory, key: "nav.inventory", icon: Boxes },
  { href: ROUTES.reports, key: "nav.reports", icon: BarChart3, check: canViewReports },
  { href: ROUTES.users, key: "nav.users", icon: Users, check: canManageUsers },
  { href: ROUTES.activity, key: "nav.activity", icon: Activity, check: canViewActivity },
  { href: ROUTES.settings, key: "nav.settings", icon: Settings },
  { href: ROUTES.profile, key: "nav.profile", icon: UserRound },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const mobileOpen = useUiStore((s) => s.sidebarMobileOpen);
  const setMobileOpen = useUiStore((s) => s.setMobileOpen);
  const user = useAuthStore((s) => s.user);
  const role = user?.role;

  const items = NAV.filter((item) => (item.check ? item.check(role) : true));

  return (
    <>
      {mobileOpen ? (
        <button
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}
      <aside
        className={cn(
          "fixed inset-y-0 z-40 flex flex-col bg-sidebar text-sidebar-text transition-[width,transform] duration-200",
          "start-0",
          collapsed ? "w-[76px]" : "w-[252px]",
          mobileOpen
            ? "translate-x-0"
            : "-translate-x-full rtl:translate-x-full lg:translate-x-0 lg:rtl:translate-x-0"
        )}
      >
        <div
          className={cn(
            "flex items-center border-b border-white/10",
            collapsed ? "h-16 justify-center px-2" : "justify-center px-3 py-3"
          )}
        >
          <BrandLogo width={collapsed ? 56 : 168} compact={collapsed} />
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {items.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  active
                    ? "bg-brand text-on-brand"
                    : "text-sidebar-muted hover:bg-white/5 hover:text-sidebar-text"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed ? <span className="truncate">{t(item.key)}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-2">
          <button
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-sidebar-muted hover:bg-white/5 hover:text-white"
            onClick={async () => {
              await authService.logout();
              router.replace(ROUTES.login);
            }}
          >
            <LogOut className="h-4 w-4" />
            {!collapsed ? <span>{t("nav.logout")}</span> : null}
          </button>
        </div>
      </aside>
    </>
  );
}
