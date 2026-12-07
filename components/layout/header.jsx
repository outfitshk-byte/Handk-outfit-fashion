"use client";

import { useMemo, useState, forwardRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Bell,
  Languages,
  Menu,
  Monitor,
  Moon,
  PanelLeft,
  Search,
  Sun,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { UserMenu } from "@/components/layout/user-menu";
import { SyncStatusBadge } from "@/components/layout/sync-status";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { useSettingsStore } from "@/store/settings.store";
import { ROUTES, notificationPath, productPath } from "@/constants/routes";
import { ProductThumb } from "@/components/products/product-thumb";
import { productService } from "@/services/product.service";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const TITLES = {
  [ROUTES.dashboard]: "nav.dashboard",
  [ROUTES.pos]: "nav.pos",
  [ROUTES.quickSale]: "nav.quickSale",
  [ROUTES.sales]: "nav.sales",
  [ROUTES.returns]: "nav.returns",
  [ROUTES.products]: "nav.products",
  [ROUTES.barcodes]: "nav.barcodes",
  [ROUTES.inventory]: "nav.inventory",
  [ROUTES.reports]: "nav.reports",
  [ROUTES.users]: "nav.users",
  [ROUTES.activity]: "nav.activity",
  [ROUTES.settings]: "nav.settings",
  [ROUTES.profile]: "nav.profile",
  [ROUTES.notifications]: "nav.notifications",
};

const HeaderIconButton = forwardRef(function HeaderIconButton({ className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        "relative inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface text-foreground",
        "transition-colors hover:bg-surface-2 data-[state=open]:border-border-strong data-[state=open]:bg-surface-2",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale } = useI18n();
  const { theme, setTheme } = useTheme();
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const setMobileOpen = useUiStore((s) => s.setMobileOpen);
  const setLocale = useUiStore((s) => s.setLocale);
  const notifications = useUiStore((s) => s.notifications);
  const markAllRead = useUiStore((s) => s.markAllRead);
  const markRead = useUiStore((s) => s.markRead);
  const [q, setQ] = useState("");
  const unread = notifications.filter((n) => !n.read).length;
  const recent = notifications.slice(0, 5);
  const titleKey = /^\/products\/[^/]+$/.test(pathname)
    ? "products.view"
    : Object.entries(TITLES).find(([href]) => pathname.startsWith(href))?.[1] ?? "nav.dashboard";

  const results = useMemo(() => {
    if (q.trim().length < 2) return [];
    return productService.search(q).slice(0, 6);
  }, [q]);

  const cycleTheme = () =>
    setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark");

  const setLang = (next) => {
    setLocale(next);
    useSettingsStore.getState().updateSettings({ language: next });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-[var(--header)] px-4 backdrop-blur-md">
      <HeaderIconButton className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
        <Menu className="h-[18px] w-[18px]" />
      </HeaderIconButton>
      <HeaderIconButton
        className="hidden lg:inline-flex"
        onClick={toggleSidebar}
        aria-label={collapsed ? t("header.expand") : t("header.collapse")}
      >
        <PanelLeft className="h-[18px] w-[18px]" />
      </HeaderIconButton>
      <div className="min-w-0">
        <h2 className="truncate font-display text-lg tracking-wide">{t(titleKey)}</h2>
      </div>
      <div className="relative ms-auto hidden w-full max-w-sm md:block">
        <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("header.searchPlaceholder")}
          className="ps-9"
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) {
              router.push(productPath(results[0].id));
              setQ("");
            }
          }}
        />
        {results.length ? (
          <div className="dropdown-panel absolute top-11 z-30 w-full overflow-hidden rounded-[12px] border border-border bg-card p-1 shadow-[var(--shadow)]">
            {results.map((p) => (
              <button
                key={p.id}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm hover:bg-surface-2"
                onClick={() => {
                  setQ("");
                  router.push(productPath(p.id));
                }}
              >
                <ProductThumb product={p} className="h-9 w-9 shrink-0 rounded-md" sizes="36px" />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-muted">{p.articleNumber}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <SyncStatusBadge />
        <div className="hidden h-10 items-center rounded-[10px] border border-border bg-surface p-0.5 sm:flex">
          <button
            type="button"
            className={cn(
              "h-9 rounded-lg px-2.5 text-xs font-semibold",
              locale === "en" ? "bg-ink text-paper" : "text-muted hover:text-foreground"
            )}
            onClick={() => setLang("en")}
          >
            EN
          </button>
          <button
            type="button"
            className={cn(
              "h-9 rounded-lg px-2.5 text-xs font-semibold",
              locale === "ur" ? "bg-ink text-paper" : "text-muted hover:text-foreground"
            )}
            onClick={() => setLang("ur")}
          >
            اردو
          </button>
        </div>
        <HeaderIconButton aria-label={t("header.theme")} onClick={cycleTheme}>
          {theme === "dark" ? (
            <Moon className="h-[18px] w-[18px]" />
          ) : theme === "light" ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Monitor className="h-[18px] w-[18px]" />
          )}
        </HeaderIconButton>
        <HeaderIconButton
          className="sm:hidden"
          aria-label={t("header.language")}
          onClick={() => setLang(locale === "en" ? "ur" : "en")}
        >
          <Languages className="h-[18px] w-[18px]" />
        </HeaderIconButton>
        <Dropdown
          contentClassName="w-80 p-0"
          trigger={
            <HeaderIconButton aria-label={t("header.notifications")}>
              <Bell className="h-[18px] w-[18px]" />
              {unread ? (
                <span className="absolute -end-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-bold leading-none text-on-brand">
                  {unread > 9 ? "9+" : unread}
                </span>
              ) : null}
            </HeaderIconButton>
          }
        >
          <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
            <p className="text-sm font-semibold">
              {t("header.notifications")}
              {unread ? <span className="ms-1 text-xs font-normal text-muted">({unread})</span> : null}
            </p>
            <button type="button" className="text-xs font-medium text-brand" onClick={markAllRead}>
              {t("header.markAllRead")}
            </button>
          </div>
          <div className="max-h-80 overflow-auto p-1">
            {recent.length ? (
              recent.map((n) => (
                <DropdownItem
                  key={n.id}
                  className="items-start"
                  onSelect={() => {
                    markRead(n.id);
                    router.push(notificationPath(n.id));
                  }}
                >
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      n.read ? "bg-border-strong" : "bg-brand"
                    )}
                  />
                  <span className="min-w-0">
                    <span className={`block ${n.read ? "font-medium" : "font-semibold"}`}>{n.title}</span>
                    <span className="mt-0.5 block text-xs text-secondary">{n.body}</span>
                    <span className="mt-1 block text-[11px] text-muted">{formatDateTime(n.createdAt)}</span>
                  </span>
                </DropdownItem>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-sm text-secondary">{t("header.noNotifications")}</p>
            )}
          </div>
          <DropdownSeparator />
          <DropdownItem
            className="justify-center font-medium text-brand data-[highlighted]:text-brand"
            onSelect={() => router.push(ROUTES.notifications)}
          >
            {t("header.viewAll")}
          </DropdownItem>
        </Dropdown>
        <UserMenu />
      </div>
    </header>
  );
}
