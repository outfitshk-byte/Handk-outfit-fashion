"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  deleteDoc,
  waitForPendingWrites,
  writeBatch,
  runTransaction,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase/client";
import { isFirebaseConfigured } from "@/lib/firebase/config";
import { useSyncStore } from "@/store/sync.store";

export const COLLECTIONS = {
  products: "products",
  sales: "sales",
  categories: "categories",
  settings: "settings",
  users: "users",
};

/** Firestore rejects `undefined` — strip recursively. */
export function sanitizeForFirestore(value) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item)).filter((item) => item !== undefined);
  }
  if (typeof value === "object" && !(value instanceof Date)) {
    const out = {};
    for (const [key, nested] of Object.entries(value)) {
      if (nested === undefined) continue;
      const cleaned = sanitizeForFirestore(nested);
      if (cleaned !== undefined) out[key] = cleaned;
    }
    return out;
  }
  return value;
}

function trackPending(promise) {
  useSyncStore.getState().beginWrite();
  return Promise.resolve(promise)
    .finally(() => {
      useSyncStore.getState().endWrite();
      waitForPendingWrites(getFirebaseDb())
        .then(() => {
          useSyncStore.getState().setSource({ fromCache: false, hasPendingWrites: false });
        })
        .catch(() => {});
    });
}

export async function upsertCloudDoc(collectionName, id, data) {
  if (!isFirebaseConfigured()) return;
  const ref = doc(getFirebaseDb(), collectionName, id);
  return trackPending(setDoc(ref, sanitizeForFirestore({ ...data, id }), { merge: true }));
}

function padInvoice(n) {
  return String(n).padStart(5, "0");
}

/** Atomically reserve the next invoice number so two counters cannot print the same bill. */
export async function allocateNextInvoiceNumber({ prefix = "HK", floor = 1 } = {}) {
  if (!isFirebaseConfigured()) return null;
  const db = getFirebaseDb();
  const ref = doc(db, COLLECTIONS.settings, "app");
  const safeFloor = Math.max(1, Number(floor) || 1);
  return trackPending(
    runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const data = snap.exists() ? snap.data() : {};
      const invoicePrefix = String(data.invoicePrefix || prefix || "HK").trim() || "HK";
      const cloudNext = Math.max(1, Number(data.nextInvoiceNumber) || 1);
      const next = Math.max(cloudNext, safeFloor);
      tx.set(
        ref,
        sanitizeForFirestore({
          id: "app",
          invoicePrefix,
          nextInvoiceNumber: next + 1,
        }),
        { merge: true }
      );
      return {
        invoiceNumber: `${invoicePrefix}-${padInvoice(next)}`,
        nextInvoiceNumber: next + 1,
        invoicePrefix,
      };
    })
  );
}

export async function deleteCloudDoc(collectionName, id) {
  if (!isFirebaseConfigured()) return;
  return trackPending(deleteDoc(doc(getFirebaseDb(), collectionName, id)));
}

export async function upsertCloudBatch(collectionName, items) {
  if (!isFirebaseConfigured() || !items?.length) return;
  const db = getFirebaseDb();
  const chunkSize = 400;
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const item of chunk) {
      if (!item?.id) continue;
      batch.set(doc(db, collectionName, item.id), sanitizeForFirestore({ ...item, id: item.id }), {
        merge: true,
      });
    }
    await trackPending(batch.commit());
  }
}

export async function getCloudDoc(collectionName, id) {
  if (!isFirebaseConfigured()) return null;
  const snap = await getDoc(doc(getFirebaseDb(), collectionName, id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function listCloudCollection(collectionName) {
  if (!isFirebaseConfigured()) return [];
  const snap = await getDocs(collection(getFirebaseDb(), collectionName));
  return snap.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export function subscribeCloudCollection(collectionName, onChange, onError) {
  if (!isFirebaseConfigured()) return () => {};
  let emitted = false;
  return onSnapshot(
    collection(getFirebaseDb(), collectionName),
    { includeMetadataChanges: true },
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      const hasPending = snap.metadata.hasPendingWrites;
      useSyncStore.getState().setSource({ fromCache, hasPendingWrites: hasPending });
      // Metadata-only snapshots (pending→synced) must not rewrite the whole store —
      // that was causing UI jank and localStorage thrash on every write.
      const dataChanged = snap.docChanges({ includeMetadataChanges: false }).length > 0;
      if (!emitted || dataChanged) {
        emitted = true;
        const rows = snap.docs.map((item) => ({ id: item.id, ...item.data() }));
        onChange(rows, { fromCache, hasPending });
      }
    },
    onError
  );
}

export function subscribeCloudDoc(collectionName, id, onChange, onError) {
  if (!isFirebaseConfigured()) return () => {};
  let emitted = false;
  let lastExists = null;
  let lastSignature = "";
  return onSnapshot(
    doc(getFirebaseDb(), collectionName, id),
    { includeMetadataChanges: true },
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      if (!snap.exists()) {
        if (!emitted || lastExists !== false) {
          emitted = true;
          lastExists = false;
          lastSignature = "";
          onChange(null, { fromCache });
        }
        return;
      }
      const data = snap.data();
      const signature = JSON.stringify(data);
      if (!emitted || lastExists !== true || signature !== lastSignature) {
        emitted = true;
        lastExists = true;
        lastSignature = signature;
        onChange({ id: snap.id, ...data }, { fromCache });
      }
    },
    onError
  );
}
