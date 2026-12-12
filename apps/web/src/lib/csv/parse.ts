// CSV の解析（RFC 4180。ADR-025）。ライブラリは使わず、必要な範囲だけを実装する。
// - 区切りはカンマ、改行は CRLF・LF・CR のどれでもよい。
// - ダブルクォートで囲んだ値の中では、カンマを値として扱い、"" を " として扱う。
// - ダブルクォートで囲んだ値の中の改行は扱わない（その行は形式の誤りにする）。
// - 空の行（空白だけの行を含む）は読み飛ばす。

export interface CsvRecord {
  /** ファイルの中の行番号（1 から） */
  line: number;
  fields: string[];
}

export type CsvParseResult =
  { ok: true; records: CsvRecord[] } | { ok: false; reason: "malformed"; line: number };

/** 1 行を値に分ける。形式が正しくなければ undefined */
export function parseCsvLine(text: string): string[] | undefined {
  const fields: string[] = [];
  let i = 0;
  for (;;) {
    if (text[i] === '"') {
      // ダブルクォートで囲んだ値
      let value = "";
      i += 1;
      for (;;) {
        if (i >= text.length) return undefined; // 閉じていない
        const char = text[i];
        if (char === '"') {
          if (text[i + 1] === '"') {
            value += '"';
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        value += char;
        i += 1;
      }
      fields.push(value);
      if (i === text.length) return fields;
      if (text[i] !== ",") return undefined; // 閉じたあとにカンマ以外がある
      i += 1;
    } else {
      const end = text.indexOf(",", i);
      const value = end === -1 ? text.slice(i) : text.slice(i, end);
      if (value.includes('"')) return undefined; // 囲んでいない値の中のダブルクォート
      fields.push(value);
      if (end === -1) return fields;
      i = end + 1;
    }
  }
}

export function parseCsv(text: string): CsvParseResult {
  const records: CsvRecord[] = [];
  const lines = text.split(/\r\n|\n|\r/);
  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") continue;
    const fields = parseCsvLine(line);
    if (!fields) return { ok: false, reason: "malformed", line: index + 1 };
    records.push({ line: index + 1, fields });
  }
  return { ok: true, records };
}
