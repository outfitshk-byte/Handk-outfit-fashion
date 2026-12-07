import { ROLE_PERMISSIONS, ROLES } from "@/constants/roles";

export function getPermissions(role) {
  return ROLE_PERMISSIONS[role] ?? ROLE_PERMISSIONS[ROLES.CASHIER];
}

export function canViewCostPrice(role) {
  return Boolean(getPermissions(role).canViewCostPrice);
}

export function canViewProfit(role) {
  return Boolean(getPermissions(role).canViewProfit);
}

export function canEditPrice(role) {
  return Boolean(getPermissions(role).canEditPrice);
}

export function canApplyDiscount(role) {
  return Boolean(getPermissions(role).canApplyDiscount);
}

export function canManageInventory(role) {
  return Boolean(getPermissions(role).canManageInventory);
}

export function canManageUsers(role) {
  return Boolean(getPermissions(role).canManageUsers);
}

export function canViewReports(role) {
  return Boolean(getPermissions(role).canViewReports);
}

export function canManageSettings(role) {
  return Boolean(getPermissions(role).canManageSettings);
}

export function canManageProducts(role) {
  return Boolean(getPermissions(role).canManageProducts);
}

export function canCreateSale(role) {
  return Boolean(getPermissions(role).canCreateSale);
}

export function canProcessReturn(role) {
  return Boolean(getPermissions(role).canProcessReturn);
}

export function canDeleteSale(role) {
  return Boolean(getPermissions(role).canDeleteSale);
}

export function canViewActivity(role) {
  return Boolean(getPermissions(role).canViewActivity);
}

export function maxDiscountPercent(role) {
  return getPermissions(role).maxDiscountPercent ?? 0;
}
