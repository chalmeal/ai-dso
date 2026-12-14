// CSV のファイルの文字コードの判別（UTF-8 と Shift_JIS）。設計書: docs/spec/screen/user-import.md
// BOM があれば UTF-8。なければ UTF-8 として厳密に読み、読めなければ Shift_JIS として読む。
// どちらとしても読めなければ undefined を返す（不正なバイトを置き換えて読み進めない）。

const UTF8_BOM = [0xef, 0xbb, 0xbf];

function decodeStrict(encoding: "utf-8" | "shift_jis", bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

export function decodeCsv(bytes: Uint8Array): string | undefined {
  if (UTF8_BOM.every((byte, i) => bytes[i] === byte)) {
    return decodeStrict("utf-8", bytes.subarray(UTF8_BOM.length));
  }
  return decodeStrict("utf-8", bytes) ?? decodeStrict("shift_jis", bytes);
}
