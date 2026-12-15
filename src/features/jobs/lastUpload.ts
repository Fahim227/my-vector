import type { DeclaredKind, Upload } from "@/lib/api/types";

const KEY = "f2v:lastUpload";

export interface LastUpload {
  id: string;
  mode: DeclaredKind;
  expires_at: string;
}

export function readLastUpload(): LastUpload | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LastUpload>;
    if (
      typeof v.id !== "string" ||
      typeof v.expires_at !== "string" ||
      (v.mode !== "flat_sketch" && v.mode !== "photo") ||
      !(new Date(v.expires_at).getTime() > Date.now())
    ) {
      window.sessionStorage.removeItem(KEY);
      return null;
    }
    return { id: v.id, mode: v.mode, expires_at: v.expires_at };
  } catch {
    try {
      window.sessionStorage.removeItem(KEY);
    } catch {
      /* storage unavailable */
    }
    return null;
  }
}

export function writeLastUpload(upload: Upload): void {
  try {
    const value: LastUpload = {
      id: upload.id,
      mode: upload.declared_kind,
      expires_at: upload.expires_at,
    };
    window.sessionStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

export function clearLastUpload(): void {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
}
