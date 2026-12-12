// CSV でのユーザーの登録（文字コードの判別・CSV の解析・ファイルの確認・誤りのメッセージ）のテスト
import { describe, expect, it } from "vitest";
import {
  FILE_MESSAGES,
  importRowsSchema,
  malformedMessage,
  readUserCsv,
  rowIssueMessages,
  toApiRows,
  USER_CSV_MAX_BYTES,
} from "@/lib/admin/user-import";
import { decodeCsv } from "@/lib/csv/decode";
import { parseCsv, parseCsvLine } from "@/lib/csv/parse";

const utf8 = (text: string) => new TextEncoder().encode(text);
const withBom = (text: string) => new Uint8Array([0xef, 0xbb, 0xbf, ...utf8(text)]);
const HEADER = "ユーザー名,メールアドレス,ロール";

// 「ユーザー名,メールアドレス,ロール\r\n佐藤 花子,hanako@example.com,一般\r\n」の Shift_JIS
const SHIFT_JIS = new Uint8Array([
  131, 134, 129, 91, 131, 85, 129, 91, 150, 188, 44, 131, 129, 129, 91, 131, 139, 131, 65, 131, 104,
  131, 140, 131, 88, 44, 131, 141, 129, 91, 131, 139, 13, 10, 141, 178, 147, 161, 32, 137, 212, 142,
  113, 44, 104, 97, 110, 97, 107, 111, 64, 101, 120, 97, 109, 112, 108, 101, 46, 99, 111, 109, 44,
  136, 234, 148, 202, 13, 10,
]);

describe("decodeCsv", () => {
  it("BOM 付きの UTF-8 は BOM を除いて読む", () => {
    expect(decodeCsv(withBom("あ,い"))).toBe("あ,い");
  });

  it("BOM のない UTF-8 を読む", () => {
    expect(decodeCsv(utf8("あ,い"))).toBe("あ,い");
  });

  it("UTF-8 として読めなければ Shift_JIS として読む", () => {
    expect(decodeCsv(SHIFT_JIS)).toBe(`${HEADER}\r\n佐藤 花子,hanako@example.com,一般\r\n`);
  });

  it("どちらとしても読めなければ undefined", () => {
    expect(decodeCsv(new Uint8Array([0x82, 0xff, 0xff]))).toBeUndefined();
  });

  it("BOM のあとが UTF-8 として正しくなければ undefined", () => {
    expect(decodeCsv(new Uint8Array([0xef, 0xbb, 0xbf, 0x82, 0xa0]))).toBeUndefined();
  });
});

describe("parseCsvLine・parseCsv", () => {
  it('カンマで分け、ダブルクォートの中のカンマと "" を値として扱う', () => {
    expect(parseCsvLine("a,b,c")).toEqual(["a", "b", "c"]);
    expect(parseCsvLine('"a,b","say ""hi""",')).toEqual(["a,b", 'say "hi"', ""]);
    expect(parseCsvLine('""')).toEqual([""]);
    expect(parseCsvLine(",")).toEqual(["", ""]);
  });

  it("ダブルクォートの誤りは undefined", () => {
    expect(parseCsvLine('"abc')).toBeUndefined();
    expect(parseCsvLine('"a"b,c')).toBeUndefined();
    expect(parseCsvLine('a"b,c')).toBeUndefined();
  });

  it("改行（CRLF・LF・CR）で行に分け、空の行を読み飛ばす。行番号はファイルの行", () => {
    expect(parseCsv("a,b\r\n\r\n  \nc,d\re,f\n")).toEqual({
      ok: true,
      records: [
        { line: 1, fields: ["a", "b"] },
        { line: 4, fields: ["c", "d"] },
        { line: 5, fields: ["e", "f"] },
      ],
    });
  });

  it("形式の誤りは行番号を返す（ダブルクォートの中の改行は扱わない）", () => {
    expect(parseCsv('a,b\n"c\nd",e')).toEqual({ ok: false, reason: "malformed", line: 2 });
  });
});

describe("readUserCsv", () => {
  it("見出しのあとの行を読み、前後の空白を除き、ロールを API の値にする", () => {
    const result = readUserCsv(
      withBom(
        `${HEADER}\r\n 佐藤 花子 , Hanako@Example.com ,一般\r\n"鈴木, 一郎",ichiro@example.com,管理者\r\n`,
      ),
    );
    expect(result).toEqual({
      ok: true,
      rows: [
        {
          line: 2,
          name: "佐藤 花子",
          email: "Hanako@Example.com",
          role: "normal",
          roleLabel: "一般",
        },
        {
          line: 3,
          name: "鈴木, 一郎",
          email: "ichiro@example.com",
          role: "admin",
          roleLabel: "管理者",
        },
      ],
    });
  });

  it("Shift_JIS のファイルを読む", () => {
    const result = readUserCsv(SHIFT_JIS);
    expect(result.ok && result.rows).toEqual([
      {
        line: 2,
        name: "佐藤 花子",
        email: "hanako@example.com",
        role: "normal",
        roleLabel: "一般",
      },
    ]);
  });

  it("ロールが「管理者」「一般」でなければ、そのまま送って backend で誤りにする", () => {
    const result = readUserCsv(utf8(`${HEADER}\n佐藤,a@example.com,admin\n`));
    expect(result.ok && result.rows[0]).toMatchObject({ role: "admin", roleLabel: "admin" });
    const other = readUserCsv(utf8(`${HEADER}\n佐藤,a@example.com,オーナー\n`));
    expect(other.ok && other.rows[0]).toMatchObject({ role: "オーナー", roleLabel: "オーナー" });
  });

  it("長すぎる値は、誤りのままになる長さで切る", () => {
    const result = readUserCsv(
      utf8(`${HEADER}\n${"名".repeat(300)},${"a".repeat(1000)},${"x".repeat(100)}\n`),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [row] = result.rows;
    expect(Array.from(row?.name ?? "")).toHaveLength(51);
    expect(row?.email).toHaveLength(255);
    expect(row?.role).toHaveLength(20);
    expect(importRowsSchema.safeParse(result.rows).success).toBe(true);
  });

  it("ファイルの誤りをメッセージで返す", () => {
    const cases: [Uint8Array, string][] = [
      [new Uint8Array(USER_CSV_MAX_BYTES + 1).fill(0x61), FILE_MESSAGES.tooLarge],
      [new Uint8Array(), FILE_MESSAGES.unreadable],
      [withBom(""), FILE_MESSAGES.unreadable],
      [new Uint8Array([0x82, 0xff, 0xff]), FILE_MESSAGES.unreadable],
      [utf8("名前,メール,ロール\n佐藤,a@example.com,一般\n"), FILE_MESSAGES.header],
      [utf8(`\n${HEADER}\n佐藤,a@example.com,一般\n`), FILE_MESSAGES.header],
      [utf8(`"${HEADER}\n`), FILE_MESSAGES.header],
      [utf8(`${HEADER}\r\n\r\n`), FILE_MESSAGES.empty],
      [utf8(`${HEADER}\n佐藤,a@example.com\n`), malformedMessage(2)],
      [
        utf8(`${HEADER}\n佐藤,a@example.com,一般\n\n"鈴木,b@example.com,一般\n`),
        malformedMessage(4),
      ],
    ];
    for (const [bytes, message] of cases) {
      expect(readUserCsv(bytes)).toEqual({ ok: false, message });
    }
  });

  it("100 件まで読み、101 件はエラー", () => {
    const lines = (count: number) =>
      Array.from({ length: count }, (_, i) => `利用者 ${i},user${i}@example.com,一般`).join("\n");
    const hundred = readUserCsv(utf8(`${HEADER}\n${lines(100)}`));
    expect(hundred.ok && hundred.rows).toHaveLength(100);
    expect(readUserCsv(utf8(`${HEADER}\n${lines(101)}`))).toEqual({
      ok: false,
      message: FILE_MESSAGES.tooMany,
    });
  });

  it("API に送る行には、表示のためだけの値を入れない", () => {
    expect(
      toApiRows([{ line: 2, name: "a", email: "b", role: "normal", roleLabel: "一般" }]),
    ).toEqual([{ line: 2, name: "a", email: "b", role: "normal" }]);
  });
});

describe("rowIssueMessages", () => {
  it("行ごとの誤りをメッセージにまとめる", () => {
    expect(
      rowIssueMessages([
        { line: 2, field: "name", reason: "invalid" },
        { line: 2, field: "role", reason: "invalid" },
        { line: 3, field: "email", reason: "duplicate_in_file" },
        { line: 4, field: "email", reason: "already_used" },
      ]),
    ).toEqual({
      2: [
        "ユーザー名を 1〜50 文字で入力してください。",
        "ロールは「管理者」か「一般」を入力してください。",
      ],
      3: ["ファイルの中に、同じメールアドレスの行がほかにもあります。"],
      4: ["このメールアドレスはすでに使われています。"],
    });
  });

  it("行の誤りとして読めないときは undefined", () => {
    expect(rowIssueMessages([])).toBeUndefined();
    expect(rowIssueMessages([{ field: "rows", reason: "invalid" }])).toBeUndefined();
    expect(rowIssueMessages([{ line: 2, field: "email", reason: "unknown" }])).toBeUndefined();
  });
});
