"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Eye, EyeOff, Pencil, Plus, ShieldOff, ShieldCheck, KeyRound, Trash2, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { TableWrap, THead, Th, Td } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Modal, ConfirmDialog } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination, paginate } from "@/components/ui/pagination";
import { useI18n } from "@/i18n/provider";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { userService } from "@/services/user.service";
import { userSchema } from "@/schemas/forms";
import { canManageUsers } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/format";
import { ROLES } from "@/constants/roles";

const empty = { name: "", email: "", phone: "", role: ROLES.SALESMAN, status: "active", code: "", password: "" };

export function UsersScreen() {
  const { t } = useI18n();
  const role = useAuthStore((s) => s.user?.role);
  const me = useAuthStore((s) => s.user);
  const users = useDataStore((s) => s.users);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [resetUser, setResetUser] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm({ resolver: zodResolver(userSchema), defaultValues: empty });
  const watchedRole = form.watch("role");
  const needsCode = watchedRole === ROLES.SALESMAN;

  const filtered = useMemo(() => {
    void users;
    return userService.list({ query, role: roleFilter });
  }, [query, roleFilter, users]);
  const table = paginate(filtered, page, 8);

  if (!canManageUsers(role)) {
    return <EmptyState icon={Users} title={t("users.noAccess")} />;
  }

  return (
    <div>
      <PageHeader
        title={t("users.title")}
        subtitle={t("users.subtitle")}
        actions={
          <Button
            onClick={() => {
              setEditing("new");
              setShowPassword(false);
              form.reset(empty);
            }}
          >
            <Plus className="h-4 w-4" />
            {t("users.add")}
          </Button>
        }
      />
      <div className="mb-4 flex gap-2">
        <Input className="max-w-xs" placeholder={t("common.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-44" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
          <option value="all">{t("common.all")}</option>
          {Object.values(ROLES).map((r) => (
            <option key={r} value={r}>
              {t(`roles.${r}`)}
            </option>
          ))}
        </Select>
      </div>
      <TableWrap>
        <THead>
          <tr>
            <Th>{t("users.name")}</Th>
            <Th>{t("users.code")}</Th>
            <Th>{t("users.email")}</Th>
            <Th>{t("users.phone")}</Th>
            <Th>{t("users.role")}</Th>
            <Th>{t("common.status")}</Th>
            <Th>{t("users.created")}</Th>
            <Th>{t("users.lastActive")}</Th>
            <Th>{t("common.actions")}</Th>
          </tr>
        </THead>
        <tbody>
          {table.rows.map((u) => (
            <tr key={u.id}>
              <Td className="font-medium">{u.name}</Td>
              <Td className="font-mono text-xs">{u.role === "salesman" && u.code ? u.code : "—"}</Td>
              <Td>{u.email}</Td>
              <Td>{u.phone}</Td>
              <Td>
                <Badge tone="brand">{t(`roles.${u.role}`)}</Badge>
              </Td>
              <Td>
                <Badge tone={u.status === "active" ? "success" : "muted"}>
                  {t(`common.${u.status === "active" ? "active" : "disabled"}`)}
                </Badge>
              </Td>
              <Td className="text-xs">{formatDate(u.createdAt)}</Td>
              <Td className="text-xs">{u.lastActiveAt ? formatDateTime(u.lastActiveAt) : "—"}</Td>
              <Td>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditing(u.id);
                      setShowPassword(false);
                      form.reset({ ...empty, ...u, code: u.code || "", password: "" });
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                    {t("common.edit")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      userService.update(u.id, { status: u.status === "active" ? "disabled" : "active" }).then((result) => {
                        if (!result.ok) toast.error(t(`auth.${result.error}`) || t("users.saveFailed"));
                      })
                    }
                  >
                    {u.status === "active" ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                    {u.status === "active" ? t("users.disable") : t("users.enable")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setResetUser(u)}>
                    <KeyRound className="h-4 w-4" />
                    {t("users.resetPassword")}
                  </Button>
                  {me?.id !== u.id ? (
                    <Button size="sm" variant="outline" onClick={() => setDeleting(u)}>
                      <Trash2 className="h-4 w-4" />
                      {t("common.delete")}
                    </Button>
                  ) : null}
                </div>
              </Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <Pagination page={table.page} pageCount={table.pageCount} onPage={setPage} />
      <Modal
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? t("users.add") : t("users.edit")}
      >
        <form
          className="space-y-3"
          onSubmit={form.handleSubmit(async (values) => {
            const taken = users.some((u) => u.email === values.email && u.id !== editing);
            if (taken) {
              toast.error(t("validation.emailTaken"));
              return;
            }
            if (values.role === "salesman" && userService.isCodeTaken(values.code, editing === "new" ? null : editing)) {
              toast.error(t("validation.codeTaken"));
              return;
            }
            if (editing === "new") {
              if (!values.password || String(values.password).length < 6) {
                toast.error(t("validation.minPassword"));
                return;
              }
              const result = await userService.create(values);
              if (!result.ok) {
                toast.error(t(`auth.${result.error}`) || t("users.saveFailed"));
                return;
              }
            } else {
              const result = await userService.update(editing, values);
              if (!result.ok) {
                toast.error(t(`auth.${result.error}`) || t("users.saveFailed"));
                return;
              }
            }
            toast.success(t("users.saved"));
            setEditing(null);
          })}
        >
          <Field label={t("users.name")} error={form.formState.errors.name ? t(form.formState.errors.name.message) : ""}>
            <Input {...form.register("name")} />
          </Field>
          <Field label={t("users.email")} error={form.formState.errors.email ? t(form.formState.errors.email.message) : ""}>
            <Input {...form.register("email")} />
          </Field>
          {editing === "new" ? (
            <Field
              label={t("users.password")}
              error={form.formState.errors.password ? t(form.formState.errors.password.message) : ""}
            >
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  className="pe-10"
                  {...form.register("password")}
                />
                <button
                  type="button"
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
          ) : null}
          <Field label={t("users.phone")}>
            <Input {...form.register("phone")} />
          </Field>
          <Field label={t("users.role")}>
            <Select {...form.register("role")}>
              {Object.values(ROLES).map((r) => (
                <option key={r} value={r}>
                  {t(`roles.${r}`)}
                </option>
              ))}
            </Select>
          </Field>
          {needsCode ? (
            <Field
              label={t("users.salesmanCode")}
              error={form.formState.errors.code ? t(form.formState.errors.code.message) : ""}
            >
              <Input {...form.register("code")} inputMode="numeric" placeholder="11" />
              <p className="mt-1 text-xs text-muted">{t("users.salesmanCodeHint")}</p>
            </Field>
          ) : null}
          <Field label={t("common.status")}>
            <Select {...form.register("status")}>
              <option value="active">{t("common.active")}</option>
              <option value="disabled">{t("common.disabled")}</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={() => setEditing(null)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit">{t("common.save")}</Button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(resetUser)}
        onOpenChange={(open) => !open && setResetUser(null)}
        title={t("users.resetPassword")}
        body={t("users.resetBody")}
        confirmLabel={t("common.confirm")}
        onConfirm={async () => {
          if (!resetUser?.email) return;
          const result = await userService.resetPassword(resetUser.email);
          if (!result.ok) {
            toast.error(t(`auth.${result.error}`) || t("users.saveFailed"));
            return;
          }
          toast.success(t("users.resetDone"));
        }}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("users.deleteTitle")}
        body={t("users.deleteBody")}
        confirmLabel={t("common.delete")}
        danger
        onConfirm={async () => {
          if (!deleting?.id) return;
          const result = await userService.remove(deleting.id);
          if (!result.ok) {
            toast.error(t(`users.${result.error}`) || t(`auth.${result.error}`) || t("users.deleteFailed"));
            return;
          }
          toast.success(t("users.deleted"));
          setDeleting(null);
        }}
      />
    </div>
  );
}
