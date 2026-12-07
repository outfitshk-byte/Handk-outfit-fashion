"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useI18n } from "@/i18n/provider";
import { useDataStore } from "@/store/data.store";
import { userService } from "@/services/user.service";

export function SalesmanPicker({ value, onChange }) {
  const { t } = useI18n();
  const users = useDataStore((s) => s.users);
  const salesmen = useMemo(() => {
    void users;
    return userService.salesmen();
  }, [users]);
  const selected = salesmen.find((s) => s.id === value) ?? null;
  const [code, setCode] = useState(selected?.code || "");

  useEffect(() => {
    if (!value) return;
    const next = salesmen.find((s) => s.id === value);
    if (next?.code != null) setCode(String(next.code));
  }, [value, salesmen]);

  const applyCode = (raw) => {
    const next = String(raw ?? "");
    setCode(next);
    const match = userService.findByCode(next);
    onChange(match?.id || "");
  };

  return (
    <div className="space-y-2">
      <div>
        <p className="mb-1 text-[11px] uppercase text-muted">{t("pos.salesmanCode")}</p>
        <Input
          value={code}
          inputMode="numeric"
          autoComplete="off"
          placeholder={t("pos.salesmanCodePlaceholder")}
          onChange={(e) => applyCode(e.target.value)}
        />
        {selected ? (
          <p className="mt-1 text-xs font-semibold text-success">
            {t("pos.salesman")}: {selected.name}
            {selected.code ? ` · ${selected.code}` : ""}
          </p>
        ) : code.trim() ? (
          <p className="mt-1 text-xs text-error">{t("pos.unknownSalesmanCode")}</p>
        ) : (
          <p className="mt-1 text-xs text-muted">{t("pos.enterSalesmanCode")}</p>
        )}
      </div>
      <Select
        value={value || ""}
        onChange={(e) => {
          const id = e.target.value;
          if (!id) {
            setCode("");
            onChange("");
            return;
          }
          onChange(id);
        }}
      >
        <option value="">{t("pos.selectSalesman")}</option>
        {salesmen.map((s) => (
          <option key={s.id} value={s.id}>
            {s.code ? `${s.code} — ${s.name}` : s.name}
          </option>
        ))}
      </Select>
    </div>
  );
}
