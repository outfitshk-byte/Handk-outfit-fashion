import { useUiStore } from "@/store/ui.store";

export const notificationService = {
  list({ query = "", filter = "all" } = {}) {
    let items = [...useUiStore.getState().notifications];
    if (filter === "unread") items = items.filter((n) => !n.read);
    if (filter === "read") items = items.filter((n) => n.read);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((n) =>
        [n.title, n.body, n.details, n.type].join(" ").toLowerCase().includes(q)
      );
    }
    return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },

  get(id) {
    return useUiStore.getState().notifications.find((n) => n.id === id) ?? null;
  },

  unreadCount() {
    return useUiStore.getState().notifications.filter((n) => !n.read).length;
  },
};
