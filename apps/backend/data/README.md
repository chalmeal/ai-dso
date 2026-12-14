# data

backend が実行時に読むデータファイルを置くディレクトリです。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [common-passwords.txt](common-passwords.txt) | よく使われるパスワードの一覧（12 文字以上、英小文字に揃えたもの、1 万件）。新しいパスワードがこの一覧にあれば受け付けない（ASVS `6.2.4`） |
| [common-passwords.LICENSE](common-passwords.LICENSE) | 上の一覧の元データ（SecLists）のライセンス（MIT） |

## common-passwords.txt の作り方

元データは [SecLists](https://github.com/danielmiessler/SecLists) の
`Passwords/Common-Credentials/xato-net-10-million-passwords-1000000.txt`（コミット `71e15663e90f800cfe7b48dd321387537316fb6a`）です。
パスワードの方針（12〜128 文字）に合わないものは照合しても意味がないため、次の手順で絞り込んでいます。

1. 12〜128 文字の行だけを残す（元データは使われた回数の多い順に並んでいる）。
2. 英小文字に揃え、重複を除く。
3. 先頭から 1 万件を取る。

```bash
awk 'length($0)>=12 && length($0)<=128' xato-net-10-million-passwords-1000000.txt \
  | tr 'A-Z' 'a-z' | awk '!seen[$0]++' | head -10000 > common-passwords.txt
```

- 一覧には、実際に漏えいしたパスワードの中によく現れる語（不適切な語を含む）がそのまま入っている。
- 照合するときは、入力されたパスワードを英小文字に揃えてから比べる。
