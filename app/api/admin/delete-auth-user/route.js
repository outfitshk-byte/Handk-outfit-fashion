import { NextResponse } from "next/server";
import { firebaseConfig } from "@/lib/firebase/config";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";

async function lookupToken(idToken) {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data?.users?.[0] || null;
}

export async function POST(request) {
  try {
    const authHeader = request.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!idToken) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const uid = String(body?.uid || "").trim();
    if (!uid) {
      return NextResponse.json({ ok: false, error: "invalid" }, { status: 400 });
    }

    const caller = await lookupToken(idToken);
    if (!caller?.localId) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const adminDb = getAdminDb();
    let role = null;
    if (adminDb) {
      const snap = await adminDb.collection("users").doc(caller.localId).get();
      role = snap.exists ? snap.data()?.role : null;
    } else {
      // Fallback: verify via Firestore REST with the caller's ID token.
      const res = await fetch(
        `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/users/${caller.localId}`,
        { headers: { Authorization: `Bearer ${idToken}` } }
      );
      if (res.ok) {
        const doc = await res.json();
        role = doc?.fields?.role?.stringValue || null;
      }
    }

    if (role !== "owner") {
      return NextResponse.json({ ok: false, error: "permission" }, { status: 403 });
    }
    if (caller.localId === uid) {
      return NextResponse.json({ ok: false, error: "cannotDeleteSelf" }, { status: 400 });
    }

    const adminAuth = getAdminAuth();
    if (!adminAuth) {
      // Firestore profile is already deleted by the client; Auth cleanup needs admin creds.
      return NextResponse.json({ ok: true, authDeleted: false, reason: "admin_not_configured" });
    }

    await adminAuth.deleteUser(uid);
    return NextResponse.json({ ok: true, authDeleted: true });
  } catch (error) {
    console.error("delete-auth-user", error);
    return NextResponse.json({ ok: false, error: "server" }, { status: 500 });
  }
}
