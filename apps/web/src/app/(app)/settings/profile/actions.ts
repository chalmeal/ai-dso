"use server";

// 個人設定 > 基本情報の操作。設計書: docs/spec/screen/settings-profile.md
// API は本人のデータだけを対象にする（ユーザー ID を送らない）。
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { AVATAR_MESSAGES, checkAvatarFile } from "@/lib/avatar-file";
import { redirectIfUnauthenticated } from "@/lib/me";
import { nameSchema, NAME_MESSAGE } from "@/lib/profile-schema";
import { api } from "@/lib/session";

const SAVE_FAILED = "保存できませんでした。時間をおいて、もう一度お試しください。";

export async function updateName(input: unknown): Promise<ActionResult> {
  const parsed = z.object({ name: nameSchema }).safeParse(input);
  if (!parsed.success) return { ok: false, message: NAME_MESSAGE };
  const res = await api("/me", { method: "PATCH", body: parsed.data, withSession: true });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: undefined };
  return { ok: false, message: res.code === "VALIDATION_ERROR" ? NAME_MESSAGE : SAVE_FAILED };
}

export async function uploadAvatar(formData: FormData): Promise<ActionResult> {
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, message: AVATAR_MESSAGES.unsupported_type };
  const problem = checkAvatarFile(file);
  if (problem) return { ok: false, message: AVATAR_MESSAGES[problem] };

  // 受け取ったフォームをそのまま送らず、ファイルだけを入れ直す
  const body = new FormData();
  body.append("file", file, "avatar");
  const res = await api("/me/avatar", { method: "PUT", body, withSession: true });
  redirectIfUnauthenticated(res);
  if (res.ok) return { ok: true, data: undefined };
  switch (res.code) {
    case "VALIDATION_ERROR":
      return { ok: false, message: AVATAR_MESSAGES.unsupported_type };
    case "PAYLOAD_TOO_LARGE":
      return { ok: false, message: AVATAR_MESSAGES.too_large };
    default:
      return { ok: false, message: SAVE_FAILED };
  }
}

export async function deleteAvatar(): Promise<ActionResult> {
  const res = await api("/me/avatar", { method: "DELETE", withSession: true });
  redirectIfUnauthenticated(res);
  return res.ok ? { ok: true, data: undefined } : { ok: false, message: SAVE_FAILED };
}
