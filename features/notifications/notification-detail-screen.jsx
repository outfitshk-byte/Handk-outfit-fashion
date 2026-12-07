"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, BellOff } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { InvoicePreview } from "@/features/pos/invoice-preview";
import { printSaleReceipt } from "@/lib/print-invoice";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { useDataStore } from "@/store/data.store";
import { notificationService } from "@/services/notification.service";
import { salesService } from "@/services/sales.service";
import { formatDateTime } from "@/lib/format";
import { formatMoney } from "@/lib/currency";
import { useSettingsStore } from "@/store/settings.store";
import { useReceiptDownload } from "@/hooks/use-receipt-download";
import { ROUTES, productPath } from "@/constants/routes";
import { ProductThumb } from "@/components/products/product-thumb";

function typeTone(type) {
  if (type === "warning") return "warning";
  if (type === "error") return "error";
  if (type === "sale") return "success";
  return "info";
}

export function NotificationDetailScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const notifications = useUiStore((s) => s.notifications);
  const markRead = useUiStore((s) => s.markRead);
  const markUnread = useUiStore((s) => s.markUnread);
  const removeNotification = useUiStore((s) => s.removeNotification);
  const products = useDataStore((s) => s.products);
  const currency = useSettingsStore((s) => s.settings.currency);
  const { busy, downloadPdf } = useReceiptDownload();
  const [receiptOpen, setReceiptOpen] = useState(false);

  const item = useMemo(() => {
    void notifications;
    return id ? notificationService.get(id) : null;
  }, [id, notifications]);

  useEffect(() => {
    if (item && !item.read) markRead(item.id);
  }, [item, markRead]);

  const product = item?.productId ? products.find((p) => p.id === item.productId) : null;
  const sale = item?.saleId ? salesService.get(item.saleId) : null;

  if (!item) {
    return (
      <div>
        <Button variant="ghost" className="mb-4" onClick={() => router.push(ROUTES.notifications)}>
          <ArrowLeft className="h-4 w-4" />
          {t("notifications.back")}
        </Button>
        <EmptyState icon={BellOff} title={t("notifications.notFound")} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={item.title}
        subtitle={formatDateTime(item.createdAt)}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => router.push(ROUTES.notifications)}>
              <ArrowLeft className="h-4 w-4" />
              {t("notifications.back")}
            </Button>
            {item.read ? (
              <Button variant="outline" onClick={() => markUnread(item.id)}>
                {t("notifications.markUnread")}
              </Button>
            ) : (
              <Button variant="outline" onClick={() => markRead(item.id)}>
                {t("notifications.markRead")}
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => {
                removeNotification(item.id);
                router.push(ROUTES.notifications);
              }}
            >
              {t("notifications.remove")}
            </Button>
          </div>
        }
      />

      <Card className="mb-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Badge tone={typeTone(item.type)}>{t(`notifications.${item.type}`)}</Badge>
          <Badge tone={item.read ? "muted" : "brand"}>
            {item.read ? t("notifications.readBadge") : t("notifications.unreadBadge")}
          </Badge>
        </div>
        <p className="text-sm text-secondary">{item.body}</p>
        {item.details ? <p className="mt-3 text-sm leading-6">{item.details}</p> : null}
      </Card>

      {product ? (
        <Card className="mb-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {t("notifications.related")}
          </p>
          <div className="flex items-center gap-3">
            <ProductThumb product={product} className="h-16 w-16 shrink-0 rounded-lg" sizes="64px" />
            <div>
              <p className="font-medium">{product.name}</p>
              <p className="mt-1 text-sm text-secondary">
                {product.articleNumber} · {product.color} / {product.size} · {product.stock} {t("dashboard.units")}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => router.push(productPath(product.id))}>
              {t("notifications.openProduct")}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                router.push(item.href || `${ROUTES.inventory}?q=${encodeURIComponent(product.articleNumber)}`)
              }
            >
              {t("notifications.openInventory")}
            </Button>
          </div>
        </Card>
      ) : null}

      {sale ? (
        <Card className="mb-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            {t("notifications.related")}
          </p>
          <p className="font-display text-xl tracking-wide">{sale.invoiceNumber}</p>
          <p className="mt-1 text-sm text-secondary">
            {formatDateTime(sale.createdAt)} · {t(`pos.${sale.paymentMethod}`)} ·{" "}
            {formatMoney(sale.grandTotal, currency)}
          </p>
          <p className="mt-1 text-sm text-secondary">
            {t("sales.cashier")}: {sale.cashier?.name ?? "—"} · {t("sales.salesman")}: {sale.salesman?.name ?? "—"}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => setReceiptOpen(true)}>{t("notifications.viewReceipt")}</Button>
            <Button variant="outline" disabled={busy} onClick={() => downloadPdf(sale, { style: "thermal" })}>
              {t("sales.download")}
            </Button>
            <Button variant="outline" onClick={() => router.push(`${ROUTES.sales}?sale=${sale.id}`)}>
              {t("notifications.openSale")}
            </Button>
          </div>
        </Card>
      ) : item.href && !product ? (
        <Button variant="outline" onClick={() => router.push(item.href)}>
          {t("common.details")}
        </Button>
      ) : null}

      <Modal
        wide
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        title={sale ? sale.invoiceNumber : t("invoice.title")}
      >
        {sale ? (
          <InvoicePreview
            sale={sale}
            onPrint={() => printSaleReceipt({ sale, t })}
          />
        ) : null}
      </Modal>
    </div>
  );
}
