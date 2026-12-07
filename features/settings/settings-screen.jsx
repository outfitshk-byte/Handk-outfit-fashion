"use client";

import { toast } from "sonner";
import Image from "next/image";
import { useTheme } from "next-themes";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { BRAND } from "@/config/brand";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { useDataStore } from "@/store/data.store";
import { useSettingsStore } from "@/store/settings.store";
import { useAuthStore } from "@/store/auth.store";
import { canManageSettings } from "@/lib/permissions";

export function SettingsScreen() {
  const { t, locale } = useI18n();
  const { theme, setTheme } = useTheme();
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.updateSettings);
  const setLocale = useUiStore((s) => s.setLocale);
  const role = useAuthStore((s) => s.user?.role);
  const locked = !canManageSettings(role);

  const save = (patch) => {
    update(patch);
    const settings = { ...useSettingsStore.getState().settings, ...patch };
    import("@/lib/firebase/cloud").then(({ COLLECTIONS, upsertCloudDoc }) => {
      upsertCloudDoc(COLLECTIONS.settings, "app", settings).catch((error) =>
        console.error("settings sync", error)
      );
    });
    toast.success(t("settings.saved"));
  };

  return (
    <div>
      <PageHeader title={t("settings.title")} subtitle={t("settings.subtitle")} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title={t("settings.general")} />
          <div className="space-y-3">
            <Field label={t("settings.company")}>
              <Input defaultValue={settings.companyName} disabled={locked} onBlur={(e) => save({ companyName: e.target.value })} />
            </Field>
            <Field label={t("settings.logo")}>
              <div className="flex items-center gap-3">
                <Image src={BRAND.logoSrc} alt={BRAND.logoAlt} width={160} height={113} className="h-auto w-40 object-contain" />
                <p className="text-xs text-secondary">H&K Outfits brand mark.</p>
              </div>
            </Field>
            <Field label={t("settings.currency")}>
              <Select defaultValue={settings.currency} disabled={locked} onChange={(e) => save({ currency: e.target.value })}>
                <option value="PKR">PKR</option>
                <option value="USD">USD</option>
              </Select>
            </Field>
            <Field label={t("settings.timezone")}>
              <Input defaultValue={settings.timezone} disabled={locked} onBlur={(e) => save({ timezone: e.target.value })} />
            </Field>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("settings.pos")} />
          <div className="space-y-3">
            <Field label={t("settings.footer")}>
              <Textarea defaultValue={settings.receiptFooter} disabled={locked} onBlur={(e) => save({ receiptFooter: e.target.value })} />
            </Field>
            <Field label={t("settings.tax")}>
              <Input type="number" defaultValue={settings.taxPercent} disabled={locked} onBlur={(e) => save({ taxPercent: Number(e.target.value) || 0 })} />
            </Field>
            <Field label={t("settings.defaultDiscount")}>
              <Input type="number" defaultValue={settings.defaultDiscountPercent} disabled={locked} onBlur={(e) => save({ defaultDiscountPercent: Number(e.target.value) || 0 })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("settings.prefix")}>
                <Input defaultValue={settings.invoicePrefix} disabled={locked} onBlur={(e) => save({ invoicePrefix: e.target.value })} />
              </Field>
              <Field label={t("settings.nextNumber")}>
                <Input
                  type="number"
                  defaultValue={settings.nextInvoiceNumber}
                  disabled={locked}
                  onBlur={(e) => {
                    const typed = Number(e.target.value) || 1;
                    const prefix = String(settings.invoicePrefix || "HK").trim() || "HK";
                    const sales = useDataStore.getState().sales;
                    const re = new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-(\\d+)$`, "i");
                    let maxUsed = 0;
                    for (const sale of sales) {
                      const match = String(sale?.invoiceNumber || "").trim().match(re);
                      if (match) maxUsed = Math.max(maxUsed, Number(match[1]) || 0);
                    }
                    const next = Math.max(typed, maxUsed + 1);
                    e.target.value = String(next);
                    save({ nextInvoiceNumber: next });
                  }}
                />
              </Field>
            </div>
          </div>
        </Card>
        <Card>
          <CardHeader title={t("settings.inventory")} />
          <Field label={t("settings.threshold")}>
            <Input type="number" defaultValue={settings.lowStockThreshold} disabled={locked} onBlur={(e) => save({ lowStockThreshold: Number(e.target.value) || 0 })} />
          </Field>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              defaultChecked={settings.allowNegativeStock}
              disabled={locked}
              onChange={(e) => save({ allowNegativeStock: e.target.checked })}
            />
            {t("settings.negativeStock")}
          </label>
        </Card>
        <Card>
          <CardHeader title={t("settings.appearance")} />
          <div className="flex gap-2">
            {["light", "dark", "system"].map((value) => (
              <Button key={value} variant={theme === value ? "primary" : "outline"} onClick={() => setTheme(value)}>
                {t(`header.theme${value[0].toUpperCase()}${value.slice(1)}`)}
              </Button>
            ))}
          </div>
          <div className="mt-6">
            <CardHeader title={t("settings.language")} />
            <div className="flex gap-2">
              <Button
                variant={locale === "en" ? "primary" : "outline"}
                onClick={() => {
                  setLocale("en");
                  save({ language: "en" });
                }}
              >
                English
              </Button>
              <Button
                variant={locale === "ur" ? "primary" : "outline"}
                onClick={() => {
                  setLocale("ur");
                  save({ language: "ur" });
                }}
              >
                اردو
              </Button>
            </div>
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title={t("settings.permissions")} subtitle="Frontend permission ceilings. Backend must enforce these later." />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("settings.cashierDiscount")}>
              <Input defaultValue={5} disabled />
            </Field>
            <Field label={t("settings.managerDiscount")}>
              <Input defaultValue={20} disabled />
            </Field>
          </div>
        </Card>
      </div>
    </div>
  );
}
