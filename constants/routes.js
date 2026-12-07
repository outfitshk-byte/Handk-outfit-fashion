export const ROUTES = {
  login: "/login",
  dashboard: "/dashboard",
  pos: "/pos",
  quickSale: "/quick-sale",
  sales: "/sales",
  returns: "/returns",
  products: "/products",
  barcodes: "/barcodes",
  inventory: "/inventory",
  reports: "/reports",
  users: "/users",
  activity: "/activity",
  settings: "/settings",
  profile: "/profile",
  notifications: "/notifications",
};

export function notificationPath(id) {
  return `${ROUTES.notifications}/${id}`;
}

export function productPath(id) {
  return `${ROUTES.products}/${id}`;
}

export function inventoryPath({ query, status } = {}) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status) params.set("status", status);
  const qs = params.toString();
  return qs ? `${ROUTES.inventory}?${qs}` : ROUTES.inventory;
}

export function salesPath({ saleId, invoice } = {}) {
  const params = new URLSearchParams();
  if (saleId) params.set("sale", saleId);
  if (invoice) params.set("invoice", invoice);
  const qs = params.toString();
  return qs ? `${ROUTES.sales}?${qs}` : ROUTES.sales;
}
