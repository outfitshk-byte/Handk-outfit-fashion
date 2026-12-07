"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BRAND } from "@/config/brand";
import { loginSchema } from "@/schemas/forms";
import { authService } from "@/services/auth.service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { useI18n } from "@/i18n/provider";
import { useUiStore } from "@/store/ui.store";
import { ROUTES } from "@/constants/routes";
import { ROLE_LABELS } from "@/constants/roles";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useSettingsStore } from "@/store/settings.store";

export function LoginScreen() {
  const { t, locale } = useI18n();
  const setLocale = useUiStore((s) => s.setLocale);
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [forgot, setForgot] = useState(false);
  const demos = useMemo(
    () => (isFirebaseConfigured() ? [] : authService.demoUsers().slice(0, 4)),
    []
  );
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember: true },
  });

  const onSubmit = async (values) => {
    const result = await authService.login(values);
    if (!result.ok) {
      toast.error(t(`auth.${result.error}`));
      return;
    }
    router.replace(ROUTES.dashboard);
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#0b0b0b] text-[#f4f0e6]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -start-24 top-10 h-72 w-72 rounded-full bg-brand/20 blur-3xl" />
        <div className="absolute bottom-0 end-0 h-80 w-80 rounded-full bg-accent/10 blur-3xl" />
      </div>
      <div className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-10 lg:grid-cols-2">
        <div className="hidden lg:block">
          <img
            src={BRAND.logoSrc}
            alt={BRAND.logoAlt}
            className="h-auto w-full max-w-md"
          />
          <p className="mt-5 max-w-md text-sm text-white/60">{t("brand.tagline")}</p>
        </div>
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center justify-between">
            <div className="lg:hidden">
              <Image
                src={BRAND.logoSrc}
                alt={BRAND.logoAlt}
                width={220}
                height={155}
                className="h-auto w-40"
              />
            </div>
            <div className="ms-auto flex rounded-lg border border-white/10 p-0.5">
              <button
                className={`rounded-md px-2 py-1 text-xs ${locale === "en" ? "bg-brand text-on-brand" : "text-white/70"}`}
                onClick={() => {
                  setLocale("en");
                  useSettingsStore.getState().updateSettings({ language: "en" });
                }}
              >
                EN
              </button>
              <button
                className={`rounded-md px-2 py-1 text-xs ${locale === "ur" ? "bg-brand text-on-brand" : "text-white/70"}`}
                onClick={() => {
                  setLocale("ur");
                  useSettingsStore.getState().updateSettings({ language: "ur" });
                }}
              >
                اردو
              </button>
            </div>
          </div>
          <p className="font-display text-4xl tracking-[0.08em]">{t("auth.welcome")}</p>
          <p className="mt-2 text-sm text-white/60">{t("auth.subtitle")}</p>
          <form className="mt-8 space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
            <Field
              className="[&_label]:text-white/70"
              label={t("auth.email")}
              htmlFor="email"
              error={form.formState.errors.email ? t(form.formState.errors.email.message) : ""}
            >
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <Input
                  id="email"
                  className="border-white/10 bg-white/5 ps-9 text-white placeholder:text-white/30"
                  autoComplete="username"
                  {...form.register("email")}
                />
              </div>
            </Field>
            <Field
              className="[&_label]:text-white/70"
              label={t("auth.password")}
              htmlFor="password"
              error={form.formState.errors.password ? t(form.formState.errors.password.message) : ""}
            >
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <Input
                  id="password"
                  type={show ? "text" : "password"}
                  className="border-white/10 bg-white/5 px-9 text-white placeholder:text-white/30"
                  autoComplete="current-password"
                  {...form.register("password")}
                />
                <button
                  type="button"
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-white/50"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? t("auth.hidePassword") : t("auth.showPassword")}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </Field>
            <div className="flex items-center justify-between text-sm">
              <label className="flex items-center gap-2 text-white/70">
                <input type="checkbox" className="accent-[var(--brand)]" {...form.register("remember")} />
                {t("auth.remember")}
              </label>
              <button type="button" className="text-brand" onClick={() => setForgot(true)}>
                {t("auth.forgot")}
              </button>
            </div>
            <Button type="submit" className="h-12 w-full" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t("auth.signingIn") : t("auth.login")}
            </Button>
          </form>
          {forgot ? (
            <div className="mt-4 rounded-[10px] border border-white/10 bg-white/5 p-4 text-sm text-white/70">
              <p className="font-semibold text-white">{t("auth.forgotTitle")}</p>
              <p className="mt-1">{t("auth.forgotBody")}</p>
              <Button
                type="button"
                variant="outline"
                className="mt-3 border-white/20 text-white hover:bg-white/10"
                onClick={async () => {
                  const email = form.getValues("email");
                  if (!email) {
                    toast.error(t("validation.required"));
                    return;
                  }
                  const result = await authService.sendReset(email);
                  if (!result.ok) {
                    toast.error(t(`auth.${result.error}`));
                    return;
                  }
                  toast.success(t("auth.resetSent"));
                }}
              >
                {t("auth.forgot")}
              </Button>
            </div>
          ) : null}
          {demos.length ? (
            <div className="mt-8">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/40">
                {t("auth.demo")}
              </p>
              <p className="mt-1 text-xs text-white/50">
                {t("auth.demoHint")} <span className="text-white">{authService.demoPassword}</span>
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {demos.map((user) => (
                  <button
                    key={user.id}
                    className="rounded-[10px] border border-white/10 bg-white/5 px-3 py-2 text-start hover:border-brand"
                    onClick={async () => {
                      const result = await authService.login({
                        email: user.email,
                        password: authService.demoPassword,
                        remember: true,
                      });
                      if (!result.ok) {
                        toast.error(t(`auth.${result.error}`));
                        return;
                      }
                      router.replace(ROUTES.dashboard);
                    }}
                  >
                    <p className="text-sm font-medium">{user.name}</p>
                    <p className="text-[11px] text-white/50">{ROLE_LABELS[user.role]}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
