"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, paginate } from "@/components/ui/pagination";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { notificationService } from "@/services/notification.service";
import { formatDateTime } from "@/lib/format";
import { notificationPath } from "@/constants/routes";
import { cn } from "@/lib/utils";

const FILTERS = ["all", "unread", "read"];

function typeTone(type) {
  if (type === "warning") return "warning";
  if (type === "error") return "error";
  if (type === "sale") return "success";
  return "info";
}

export function NotificationsScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const notifications = useUiStore((s) => s.notifications);
  const markAllRead = useUiStore((s) => s.markAllRead);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    void notifications;
    return notificationService.list({ query, filter });
  }, [notifications, query, filter]);
  const table = paginate(rows, page, 8);
  const unread = notifications.filter((n) => !n.read).length;

  return (
    <div>
      <PageHeader
        title={t("notifications.title")}
        subtitle={t("notifications.subtitle")}
        actions={
          unread ? (
            <Button variant="outline" onClick={markAllRead}>
              {t("notifications.markAllRead")}
            </Button>
          ) : null
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input
          className="max-w-xs"
          placeholder={t("common.search")}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        {FILTERS.map((key) => (
          <Button
            key={key}
            size="sm"
            variant={filter === key ? "primary" : "outline"}
            onClick={() => {
              setFilter(key);
              setPage(1);
            }}
          >
            {t(`notifications.${key}`)}
            {key === "unread" && unread ? ` (${unread})` : ""}
          </Button>
        ))}
      </div>
      {table.rows.length ? (
        <div className="space-y-2">
          {table.rows.map((n) => (
            <button
              key={n.id}
              className={cn(
                "flex w-full items-start gap-3 rounded-[10px] border border-border bg-card p-4 text-start shadow-[var(--shadow-sm)] hover:border-border-strong",
                !n.read && "border-brand/40 bg-brand-soft/30"
              )}
              onClick={() => router.push(notificationPath(n.id))}
            >
              <span
                className={cn(
                  "mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full",
                  n.read ? "bg-border-strong" : "bg-brand"
                )}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">{n.title}</p>
                  <Badge tone={typeTone(n.type)}>{t(`notifications.${n.type}`)}</Badge>
                  {!n.read ? <Badge tone="brand">{t("notifications.unreadBadge")}</Badge> : null}
                </div>
                <p className="mt-1 text-sm text-secondary">{n.body}</p>
                <p className="mt-1 text-[11px] text-muted">{formatDateTime(n.createdAt)}</p>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted" />
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Bell}
          title={query || filter !== "all" ? t("notifications.emptyFilter") : t("notifications.empty")}
        />
      )}
      <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />
    </div>
  );
}
