import { uniqueId } from "@/lib/utils";
import { useDataStore } from "@/store/data.store";
import { cloudSyncService } from "@/services/cloud-sync.service";

const PALETTE = [
  "#C81E2B",
  "#8A6A4F",
  "#2B5C8A",
  "#1F4E79",
  "#5C564E",
  "#C47B16",
  "#1F7A4D",
  "#6B4F3A",
  "#7A3E48",
  "#4A5568",
];

export const categoryService = {
  list() {
    return useDataStore.getState().categories;
  },

  create(name) {
    const label = String(name || "").trim().replace(/\s+/g, " ");
    if (!label) return null;
    const categories = useDataStore.getState().categories;
    const existing = categories.find((c) => String(c.name || "").toLowerCase() === label.toLowerCase());
    if (existing) return existing;
    const category = {
      id: uniqueId("cat"),
      name: label,
      nameUr: label,
      color: PALETTE[categories.length % PALETTE.length],
    };
    useDataStore.getState().upsertCategory(category);
    void cloudSyncService.saveCategory(category).catch((error) => console.error("category sync", error));
    return category;
  },
};
