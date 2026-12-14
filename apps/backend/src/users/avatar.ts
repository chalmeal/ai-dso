// アイコンの画像の形式の判定（docs/spec/feature/personal-settings.md#アイコン、ASVS V5）。
// ファイル名・Content-Type は信用せず、ファイルの先頭のバイト（マジックナンバー）で判定する。
// SVG はスクリプトを含みうるため受け付けない（判定の対象にしない）。

export const AVATAR_MAX_BYTES = 1024 * 1024;

export type AvatarContentType = "image/png" | "image/jpeg" | "image/webp";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** 画像の形式を判定する。PNG・JPEG・WebP でなければ null */
export function detectAvatarType(bytes: Uint8Array): AvatarContentType | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return "image/png";
  if (startsWith(bytes, JPEG_SIGNATURE)) return "image/jpeg";
  // WebP: "RIFF" + 4 バイトの長さ + "WEBP"
  if (
    bytes.length >= 12 &&
    startsWith(bytes, ascii("RIFF")) &&
    startsWith(bytes, ascii("WEBP"), 8)
  ) {
    return "image/webp";
  }
  return null;
}
