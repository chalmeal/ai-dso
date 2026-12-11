// アイコンの画像ファイルの確認（画面と Server Action の補助）。
// 形式の判定は backend がファイルの先頭のバイトで行う。ここではファイルの種類とサイズだけを見る。

export const AVATAR_MAX_BYTES = 1024 * 1024;
export const AVATAR_ACCEPT = "image/png,image/jpeg,image/webp";
const ACCEPTED_TYPES = new Set(AVATAR_ACCEPT.split(","));

export const AVATAR_MESSAGES = {
  unsupported_type: "PNG・JPEG・WebP の画像を選んでください。",
  too_large: "1MB 以下の画像を選んでください。",
} as const;

export type AvatarFileProblem = keyof typeof AVATAR_MESSAGES;

/** 受け付けられないときは、その理由を返す */
export function checkAvatarFile(file: {
  type: string;
  size: number;
}): AvatarFileProblem | undefined {
  if (!ACCEPTED_TYPES.has(file.type) || file.size === 0) return "unsupported_type";
  if (file.size > AVATAR_MAX_BYTES) return "too_large";
  return undefined;
}

/** アバターに表示する頭文字（ユーザー名の最初の 1 文字） */
export function initialOf(name: string): string {
  return [...name.trim()][0]?.toUpperCase() ?? "?";
}

/** 利用者のアイコンの画像の URL。更新日時を付けて、変えたときにキャッシュを使わないようにする */
export function avatarUrl(userId: string, avatarUpdatedAt: string | null): string | undefined {
  if (!avatarUpdatedAt) return undefined;
  return `/avatars/${encodeURIComponent(userId)}?v=${encodeURIComponent(avatarUpdatedAt)}`;
}
