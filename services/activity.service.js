import { useDataStore } from "@/store/data.store";

export const activityService = {
  list({ query = "", action = "all", userId = "all" } = {}) {
    const store = useDataStore.getState();
    let items = store.activity.map((a) => ({
      ...a,
      user: store.users.find((u) => u.id === a.userId) ?? null,
    }));
    if (action !== "all") items = items.filter((a) => a.action === action);
    if (userId !== "all") items = items.filter((a) => a.userId === userId);
    if (query) {
      const q = query.toLowerCase();
      items = items.filter((a) =>
        [a.description, a.action, a.user?.name].join(" ").toLowerCase().includes(q)
      );
    }
    return items;
  },
};
