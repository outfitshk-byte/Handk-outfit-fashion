"use client";

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";

export const USERS_COLLECTION = "users";

export function mapUserDoc(id, data = {}) {
  return {
    id,
    name: data.name || "",
    email: data.email || "",
    phone: data.phone || "",
    role: data.role || "cashier",
    status: data.status || "active",
    code: data.code || "",
    avatar: data.avatar ?? null,
    createdAt: data.createdAt || null,
    lastActiveAt: data.lastActiveAt || null,
  };
}

export async function fetchUserProfile(uid) {
  const snap = await getDoc(doc(getFirebaseDb(), USERS_COLLECTION, uid));
  if (!snap.exists()) return null;
  return mapUserDoc(snap.id, snap.data());
}

export function subscribeUsers(onChange, onError) {
  return onSnapshot(
    collection(getFirebaseDb(), USERS_COLLECTION),
    (snap) => {
      const users = snap.docs.map((item) => mapUserDoc(item.id, item.data()));
      onChange(users);
    },
    onError
  );
}

export async function createUserProfile(uid, payload) {
  const createdAt = new Date().toISOString();
  await setDoc(doc(getFirebaseDb(), USERS_COLLECTION, uid), {
    name: payload.name,
    email: payload.email,
    phone: payload.phone || "",
    role: payload.role,
    status: payload.status || "active",
    code: payload.code || "",
    avatar: null,
    createdAt,
    lastActiveAt: null,
    updatedAt: serverTimestamp(),
  });
  return mapUserDoc(uid, {
    ...payload,
    createdAt,
    lastActiveAt: null,
    avatar: null,
  });
}

export async function patchUserProfile(uid, patch) {
  await updateDoc(doc(getFirebaseDb(), USERS_COLLECTION, uid), {
    ...patch,
    updatedAt: serverTimestamp(),
  });
}

/** Permanently remove the staff profile from Firestore. */
export async function deleteUserProfile(uid) {
  await deleteDoc(doc(getFirebaseDb(), USERS_COLLECTION, uid));
}

export async function touchLastActive(uid) {
  try {
    await updateDoc(doc(getFirebaseDb(), USERS_COLLECTION, uid), {
      lastActiveAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-blocking for POS speed
  }
}


/// salesmane are return option done