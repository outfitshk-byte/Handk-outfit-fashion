"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useI18n } from "@/i18n/provider";
import { useSettingsStore } from "@/store/settings.store";
import { salesService } from "@/services/sales.service";
import { formatMoney } from "@/lib/currency";
import {
  itemOriginalPrice,
  itemSellingAmount,
  refundForQuantity,
  remainingQty,
} from "@/lib/sales";

function lineKey(item, index) {
  return `${item?.productId || ""}::${item?.color || ""}::${item?.size || ""}::${index}`;
}

export function ReturnModal({ sale, open, onOpenChange, onReturned }) {
  const { t } = useI18n();
  const currency = useSettingsStore((s) => s.settings.currency);
  const [qty, setQty] = useState({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !sale) return;
    const next = {};
    (sale.items ?? []).forEach((item, index) => {
      next[lineKey(item, index)] = remainingQty(item);
    });
    setQty(next);
    setReason("");
  }, [open, sale]);

  const rows = useMemo(() => {
    if (!sale) return [];
    return (sale.items ?? []).map((item, index) => {
      const key = lineKey(item, index);
      const left = remainingQty(item);
      const take = Math.min(left, Math.max(0, Number(qty[key]) || 0));
      return {
        key,
        index,
        item,
        left,
        take,
        refund: refundForQuantity(item, take, sale),
        original: itemOriginalPrice(item),
        selling: itemSellingAmount(item) / Math.max(1, item.quantity),
      };
    });
  }, [sale, qty]);

  const totalRefund = rows.reduce((sum, row) => sum + row.refund, 0);
  const canSubmit = rows.some((row) => row.take > 0);

  if (!sale) return null;

  return (
    <Modal
      wide
      open={open}
      onOpenChange={onOpenChange}
      title={`${t("sales.return")} · ${sale.invoiceNumber}`}
      description={t("sales.returnHint")}
    >
      <div className="space-y-3">
        <div className="rounded-[10px] border border-border bg-surface-2 px-3 py-2 text-sm">
          <p>
            {t("sales.cashier")}: <strong>{sale.cashier?.name ?? "—"}</strong>
          </p>
          <p>
            {t("sales.salesman")}:{" "}
            <strong>
              {sale.salesman?.name ?? "—"}
              {sale.salesman?.code || sale.salesmanCode ? ` · ${sale.salesman?.code || sale.salesmanCode}` : ""}
            </strong>
          </p>
        </div>
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.key} className="rounded-[10px] border border-border p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{row.item.name}</p>
                  <p className="font-mono text-[11px] text-muted">{row.item.articleNumber}</p>
                  {[row.item.color, row.item.size].filter(Boolean).length ? (
                    <p className="text-xs text-muted">
                      {[row.item.color, row.item.size].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  <p className="mt-1 text-xs text-secondary">
                    {t("sales.originalPrice")} {formatMoney(row.original, currency)} ·{" "}
                    {t("sales.sellingPrice")} {formatMoney(row.selling, currency)}
                  </p>
                  <p className="text-xs text-muted">
                    {t("sales.soldQty")}: {row.item.quantity}
                    {row.item.returnedQty ? ` · ${t("sales.previouslyReturned")}: ${row.item.returnedQty}` : ""}
                  </p>
                </div>
                <div className="w-24">
                  <p className="mb-1 text-[10px] uppercase text-muted">{t("sales.returnQty")}</p>
                  <Input
                    type="number"
                    min={0}
                    max={row.left}
                    disabled={!row.left}
                    value={qty[row.key] ?? 0}
                    onChange={(e) =>
                      setQty((prev) => ({
                        ...prev,
                        [row.key]: Math.min(row.left, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    className="h-8"
                  />
                </div>
              </div>
              <p className="mt-2 text-xs font-semibold">
                {t("sales.refund")}: {formatMoney(row.refund, currency)}
              </p>
            </div>
          ))}
        </div>
        <div>
          <p className="mb-1 text-[11px] uppercase text-muted">{t("sales.returnReason")}</p>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("common.optional")} />
        </div>
        <div className="flex items-center justify-between rounded-[10px] bg-surface-2 px-3 py-3">
          <span className="text-sm text-secondary">{t("sales.refundTotal")}</span>
          <span className="font-display text-xl">{formatMoney(totalRefund, currency)}</span>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" type="button" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={!canSubmit || busy}
            onClick={() => {
              setBusy(true);
              const result = salesService.returnSale(
                sale.id,
                rows.map((row) => ({
                  productId: row.item.productId,
                  color: row.item.color,
                  size: row.item.size,
                  index: row.index,
                  quantity: row.take,
                })),
                { reason }
              );
              setBusy(false);
              if (!result.ok) {
                toast.error(t(`sales.${result.error}`));
                return;
              }
              toast.success(
                `${t("sales.returnDone")} · ${formatMoney(result.refund.totalRefund, currency)}`
              );
              onReturned?.(result.sale);
              onOpenChange(false);
            }}
          >
            {t("sales.confirmReturn")}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
