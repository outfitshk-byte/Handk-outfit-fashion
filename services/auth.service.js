"use client";

import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import { DEMO_PASSWORD, USERS } from "@/mock/users";
import { useAuthStore } from "@/store/auth.store";
import { useDataStore } from "@/store/data.store";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { uniqueId } from "@/lib/utils";
import { getFirebaseAuth, getSecondaryAuth } from "@/lib/firebase/client";
import {
  createUserProfile,
  deleteUserProfile,
  fetchUserProfile,
  patchUserProfile,
  subscribeUsers,
  touchLastActive,
} from "@/lib/firebase/users";

function localUsers() {
  const current = useDataStore.getState().users;
  return current.length ? current : USERS;
}

const localAuth = {
  demoUsers() {
    return localUsers().filter((user) => user.status === "active");
  },

  async login({ email, password, remember = true }) {
    const user = localUsers().find(
      (item) => item.email.toLowerCase() === String(email).trim().toLowerCase()
    );
    const expected = user?.localPassword || DEMO_PASSWORD;
    if (!user || password !== expected) return { ok: false, error: "invalid" };
    if (user.status !== "active") return { ok: false, error: "disabled" };
    const session = { ...user, lastActiveAt: new Date().toISOString() };
    useAuthStore.getState().setRemember(remember);
    useAuthStore.getState().setSession(session, remember);
    useDataStore.getState().upsertUser(session);
    useDataStore.getState().logActivity({
      userId: user.id,
      action: "login",
      description: `${user.name} signed in.`,
    });
    return { ok: true, user: session };
  },

  async logout() {
    const user = useAuthStore.getState().user;
    if (user) {
      useDataStore.getState().logActivity({
        userId: user.id,
        action: "logout",
        description: `${user.name} signed out.`,
      });
    }
    useAuthStore.getState().clearSession();
  },

  async sendReset() {
    return { ok: false, error: "config" };
  },

  async createStaff({ email, password, name, phone, role, status, code }) {
    const normalized = String(email).trim().toLowerCase();
    if (localUsers().some((user) => user.email.toLowerCase() === normalized)) {
      return { ok: false, error: "emailTaken" };
    }
    if (String(password || "").length < 6) return { ok: false, error: "weakPassword" };
    const profile = {
      id: uniqueId("usr"),
      name,
      email: normalized,
      phone: phone || "",
      role,
      status: status || "active",
      code: code || "",
      localPassword: password,
      avatar: null,
      createdAt: new Date().toISOString(),
      lastActiveAt: null,
    };
    useDataStore.getState().upsertUser(profile);
    const actor = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: actor?.id,
      action: "user_created",
      description: `Added ${profile.role} ${profile.name}.`,
    });
    return { ok: true, user: profile };
  },

  async updateStaff(id, payload) {
    const current = localUsers().find((user) => user.id === id);
    if (!current) return { ok: false, error: "invalid" };
    const next = {
      ...current,
      name: payload.name,
      email: payload.email,
      phone: payload.phone || "",
      role: payload.role,
      status: payload.status,
      code: payload.code || "",
    };
    useDataStore.getState().upsertUser(next);
    const actor = useAuthStore.getState().user;
    useDataStore.getState().logActivity({
      userId: actor?.id,
      action: "permission_changed",
      description: `${payload.name} updated.`,
    });
    if (actor?.id === id) useAuthStore.getState().updateUser(next);
    return { ok: true };
  },

  async removeStaff(id) {
    const actor = useAuthStore.getState().user;
    if (!actor || actor.role !== "owner") return { ok: false, error: "permission" };
    if (actor.id === id) return { ok: false, error: "cannotDeleteSelf" };
    const target = localUsers().find((user) => user.id === id);
    if (!target) return { ok: false, error: "invalid" };
    if (target.role === "owner") {
      const owners = localUsers().filter((user) => user.role === "owner");
      if (owners.length <= 1) return { ok: false, error: "lastOwner" };
    }
    useDataStore.getState().removeUser(id);
    useDataStore.getState().logActivity({
      userId: actor.id,
      action: "user_deleted",
      description: `Permanently deleted ${target.role} ${target.name}.`,
    });
    return { ok: true };
  },
};

let usersUnsub = null;
let authUnsub = null;
let bootstrapped = false;

function stopUsersListener() {
  if (usersUnsub) {
    usersUnsub();
    usersUnsub = null;
  }
}

function startUsersListener() {
  if (usersUnsub) return;
  usersUnsub = subscribeUsers(
    (users) => {
      useDataStore.getState().setUsers(users);
    },
    (error) => {
      console.error("users sync failed", error);
    }
  );
}

function mapAuthError(error) {
  const code = error?.code || "";
  if (
    code === "auth/invalid-credential" ||
    code === "auth/wrong-password" ||
    code === "auth/user-not-found" ||
    code === "auth/invalid-email"
  ) {
    return "invalid";
  }
  if (code === "auth/user-disabled") return "disabled";
  if (code === "auth/too-many-requests") return "tooMany";
  if (code === "auth/email-already-in-use") return "emailTaken";
  if (code === "auth/weak-password") return "weakPassword";
  if (code === "auth/network-request-failed" || code === "unavailable") return "network";
  if (code === "permission-denied") return "permission";
  if (code === "auth/configuration-not-found") return "config";
  if (code === "auth/unauthorized-domain") return "unauthorizedDomain";
  console.error("auth error", code, error?.message || error);
  return "invalid";
}

export const authService = {
  demoPassword: DEMO_PASSWORD,

  demoUsers() {
    return localAuth.demoUsers();
  },

  start() {
    if (bootstrapped || typeof window === "undefined") return () => {};
    bootstrapped = true;
    const auth = getFirebaseAuth();
    authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (!fbUser) {
          stopUsersListener();
          import("@/services/cloud-sync.service").then(({ cloudSyncService }) => cloudSyncService.stop());
          useAuthStore.getState().clearSession();
          useAuthStore.getState().setAuthReady(true);
          return;
        }
        const profile = await fetchUserProfile(fbUser.uid);
        if (!profile) {
          await signOut(auth);
          useAuthStore.getState().clearSession();
          useAuthStore.getState().setAuthReady(true);
          return;
        }
        if (profile.status !== "active") {
          await signOut(auth);
          useAuthStore.getState().clearSession();
          useAuthStore.getState().setAuthReady(true);
          return;
        }
        useAuthStore.getState().setSession(
          { ...profile, lastActiveAt: new Date().toISOString() },
          useAuthStore.getState().remember
        );
        startUsersListener();
        import("@/services/cloud-sync.service")
          .then(({ cloudSyncService }) => cloudSyncService.start())
          .catch((error) => console.error("cloud sync start", error));
        touchLastActive(fbUser.uid);
        useAuthStore.getState().setAuthReady(true);
      } catch (error) {
        console.error("auth bootstrap failed", error);
        useAuthStore.getState().setAuthReady(true);
      }
    });
    return () => {
      if (authUnsub) authUnsub();
      authUnsub = null;
      stopUsersListener();
      bootstrapped = false;
    };
  },

  async login({ email, password, remember = true }) {
    if (!isFirebaseConfigured()) return localAuth.login({ email, password, remember });
    try {
      useAuthStore.getState().setRemember(remember);
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(
        auth,
        String(email).trim().toLowerCase(),
        String(password)
      );
      // Ensure Firestore sees the fresh ID token before profile read.
      await cred.user.getIdToken(true);
      const profile = await fetchUserProfile(cred.user.uid);
      if (!profile) {
        await signOut(auth);
        return { ok: false, error: "noProfile" };
      }
      if (profile.status !== "active") {
        await signOut(auth);
        return { ok: false, error: "disabled" };
      }
      const session = { ...profile, lastActiveAt: new Date().toISOString() };
      useAuthStore.getState().setSession(session, remember);
      startUsersListener();
      import("@/services/cloud-sync.service")
        .then(({ cloudSyncService }) => cloudSyncService.start())
        .catch((error) => console.error("cloud sync start", error));
      touchLastActive(cred.user.uid);
      useDataStore.getState().logActivity({
        userId: profile.id,
        action: "login",
        description: `${profile.name} signed in.`,
      });
      return { ok: true, user: session };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async logout() {
    if (!isFirebaseConfigured()) return localAuth.logout();
    const user = useAuthStore.getState().user;
    if (user) {
      useDataStore.getState().logActivity({
        userId: user.id,
        action: "logout",
        description: `${user.name} signed out.`,
      });
    }
    stopUsersListener();
    import("@/services/cloud-sync.service").then(({ cloudSyncService }) => cloudSyncService.stop());
    try {
      await signOut(getFirebaseAuth());
    } catch {
      // ignore
    }
    useDataStore.getState().setUsers([]);
    useAuthStore.getState().clearSession();
  },

  async sendReset(email) {
    if (!isFirebaseConfigured()) return localAuth.sendReset();
    try {
      await sendPasswordResetEmail(getFirebaseAuth(), String(email).trim());
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async createStaff({ email, password, name, phone, role, status, code }) {
    if (!isFirebaseConfigured()) {
      return localAuth.createStaff({ email, password, name, phone, role, status, code });
    }
    const secondary = getSecondaryAuth();
    try {
      const cred = await createUserWithEmailAndPassword(secondary, String(email).trim(), password);
      if (name) {
        await updateProfile(cred.user, { displayName: name });
      }
      const profile = await createUserProfile(cred.user.uid, {
        name,
        email: String(email).trim(),
        phone,
        role,
        status,
        code,
      });
      await signOut(secondary);
      const actor = useAuthStore.getState().user;
      useDataStore.getState().logActivity({
        userId: actor?.id,
        action: "user_created",
        description: `Added ${profile.role} ${profile.name}.`,
      });
      return { ok: true, user: profile };
    } catch (error) {
      try {
        await signOut(secondary);
      } catch {
        // ignore
      }
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async updateStaff(id, payload) {
    if (!isFirebaseConfigured()) return localAuth.updateStaff(id, payload);
    try {
      await patchUserProfile(id, {
        name: payload.name,
        email: payload.email,
        phone: payload.phone || "",
        role: payload.role,
        status: payload.status,
        code: payload.code || "",
      });
      const actor = useAuthStore.getState().user;
      if (payload.role) {
        useDataStore.getState().logActivity({
          userId: actor?.id,
          action: "permission_changed",
          description: `${payload.name} updated.`,
        });
      }
      if (actor?.id === id) {
        useAuthStore.getState().updateUser({
          name: payload.name,
          email: payload.email,
          phone: payload.phone || "",
          role: payload.role,
          status: payload.status,
          code: payload.code || "",
        });
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },

  async removeStaff(id) {
    if (!isFirebaseConfigured()) return localAuth.removeStaff(id);
    const actor = useAuthStore.getState().user;
    if (!actor || actor.role !== "owner") return { ok: false, error: "permission" };
    if (actor.id === id) return { ok: false, error: "cannotDeleteSelf" };
    const target = useDataStore.getState().users.find((u) => u.id === id);
    if (!target) return { ok: false, error: "invalid" };
    if (target.role === "owner") {
      const owners = useDataStore.getState().users.filter((u) => u.role === "owner");
      if (owners.length <= 1) return { ok: false, error: "lastOwner" };
    }
    try {
      await deleteUserProfile(id);
      useDataStore.getState().removeUser(id);
      useDataStore.getState().logActivity({
        userId: actor.id,
        action: "user_deleted",
        description: `Permanently deleted ${target.role} ${target.name}.`,
      });
      // Also remove the Firebase Auth login so the account cannot sign in again.
      try {
        const token = await getFirebaseAuth().currentUser?.getIdToken(true);
        if (token) {
          await fetch("/api/admin/delete-auth-user", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ uid: id }),
          });
        }
      } catch (error) {
        console.warn("auth account cleanup skipped", error);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  },
};
