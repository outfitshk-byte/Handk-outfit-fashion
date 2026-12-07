import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { ROLES } from "@/constants/roles";
import { authService } from "@/services/auth.service";

export const userService = {
  list({ query = "", role = "all", status = "all" } = {}) {
    let items = useDataStore.getState().users;
    if (role !== "all") items = items.filter((u) => u.role === role);
    if (status !== "all") items = items.filter((u) => u.status === status);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((u) =>
        [u.name, u.email, u.phone, u.code].join(" ").toLowerCase().includes(q)
      );
    }
    return items;
  },

  get(id) {
    return useDataStore.getState().users.find((u) => u.id === id) ?? null;
  },

  normalizeCode(code) {
    return String(code || "").trim();
  },

  findByCode(code) {
    const q = this.normalizeCode(code);
    if (!q) return null;
    return this.salesmen().find((u) => this.normalizeCode(u.code) === q) ?? null;
  },

  isCodeTaken(code, exceptId) {
    const q = this.normalizeCode(code);
    if (!q) return false;
    return this.list({ role: ROLES.SALESMAN }).some(
      (u) => this.normalizeCode(u.code) === q && u.id !== exceptId
    );
  },

  salesmen() {
    return this.list({ role: ROLES.SALESMAN, status: "active" });
  },

  cashiers() {
    return this.list().filter(
      (u) =>
        u.status === "active" &&
        (u.role === ROLES.CASHIER || u.role === ROLES.MANAGER || u.role === ROLES.OWNER)
    );
  },

  shape(payload) {
    const code =
      payload.role === ROLES.SALESMAN ? this.normalizeCode(payload.code) : "";
    return { ...payload, code: code || "" };
  },

  async create(payload) {
    const shaped = this.shape(payload);
    const result = await authService.createStaff({
      name: shaped.name,
      email: shaped.email,
      phone: shaped.phone,
      role: shaped.role,
      status: shaped.status,
      code: shaped.code,
      password: payload.password,
    });
    if (!result.ok) return result;
    return { ok: true, user: result.user };
  },

  async update(id, payload) {
    const current = this.get(id);
    if (!current) return { ok: false, error: "invalid" };
    const next = this.shape({ ...current, ...payload, id });
    const result = await authService.updateStaff(id, next);
    if (!result.ok) return result;
    return { ok: true, user: { ...current, ...next } };
  },

  async resetPassword(email) {
    return authService.sendReset(email);
  },

  async remove(id) {
    return authService.removeStaff(id);
  },
};
