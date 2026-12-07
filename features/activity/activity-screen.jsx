"use client";

import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, paginate } from "@/components/ui/pagination";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { activityService } from "@/services/activity.service";
import { userService } from "@/services/user.service";
import { canViewActivity } from "@/lib/permissions";
import { formatDate, formatTime } from "@/lib/format";
import { History } from "lucide-react";

const ACTIONS = [
  "login",
  "logout",
  "price_changed",
  "discount_applied",
  "product_created",
  "product_edited",
  "product_deleted",
  "stock_changed",
  "sale_created",
  "sale_cancelled",
  "sale_returned",
  "user_created",
  "permission_changed",
];

export function ActivityScreen() {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const tick = useDataStore((s) => s.activity);
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("all");
  const [userId, setUserId] = useState("all");
  const [page, setPage] = useState(1);
  const users = userService.list();
  const rows = useMemo(() => {
    void tick;
    return activityService.list({ query, action, userId });
  }, [query, action, userId, tick]);
  const table = paginate(rows, page, 12);

  if (!canViewActivity(role)) {
    return <EmptyState icon={History} title={t("reports.noAccess")} />;
  }

  return (
    <div>
      <PageHeader title={t("activity.title")} subtitle={t("activity.subtitle")} />
      <div className="mb-4 flex flex-wrap gap-2">
        <Input className="max-w-xs" placeholder={t("common.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-48" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="all">{t("common.all")}</option>
          {ACTIONS.map((a) => <option key={a} value={a}>{t(`activity.${a}`)}</option>)}
        </Select>
        <Select className="w-48" value={userId} onChange={(e) => setUserId(e.target.value)}>
          <option value="all">{t("activity.user")}</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
      </div>
      <TableWrap>
        <THead>
          <tr>
            <Th>{t("activity.user")}</Th>
            <Th>{t("activity.role")}</Th>
            <Th>{t("activity.action")}</Th>
            <Th>{t("activity.description")}</Th>
            <Th>{t("activity.date")}</Th>
            <Th>{t("activity.time")}</Th>
            <Th>{t("activity.device")}</Th>
          </tr>
        </THead>
        <tbody>
          {table.rows.map((a) => (
            <tr key={a.id}>
              <Td className="font-medium">{a.user?.name ?? "—"}</Td>
              <Td>{a.user ? t(`roles.${a.user.role}`) : "—"}</Td>
              <Td><Badge tone="accent">{t(`activity.${a.action}`)}</Badge></Td>
              <Td className="max-w-sm text-secondary">{a.description}</Td>
              <Td>{formatDate(a.createdAt)}</Td>
              <Td>{formatTime(a.createdAt)}</Td>
              <Td className="text-xs text-muted">{a.ip} · {a.device}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />
    </div>
  );
}
