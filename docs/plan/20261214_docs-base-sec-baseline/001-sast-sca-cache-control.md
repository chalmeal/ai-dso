# SAST・SCA の CI と Cache-Control の対応

| 項目 | 内容 |
| --- | --- |
| 状態 | 完了 |
| 作成日 | 2026-12-14 |
| 承認 | mizusawa |
| 完了日 | 2026-12-14 |
| 関連 | [base-sec](../../security/base-sec/baseline.md) BS-CICD-07・BS-CICD-10・BS-WEB-05 |

## 背景・目的

base-sec を ID 付きの具体的な基準に拡充した（同じブランチのコミット）。テンプレートで未対応の次の 3 項目に対応する。

- **BS-CICD-07**: 依存パッケージの既知の脆弱性スキャン（SCA）を CI で実行する。High 以上が残った状態でリリースしない。
- **BS-CICD-10**: 静的解析（SAST）を CI で実行する。新たに検出された High 以上の指摘が残った状態でマージしない。
- **BS-WEB-05**: 個人情報や認証が必要な情報を含む応答に `Cache-Control: no-store` を付ける。現状、利用者のアイコンの画像が `private, max-age=300` でブラウザにキャッシュされる。

## 対応内容

### 1. Cache-Control（BS-WEB-05）

| ファイル | 変更 |
| --- | --- |
| `apps/backend/src/routes/users.ts` | `GET /users/{userId}/avatar` の `Cache-Control` を `no-store` にする |
| `apps/backend/src/app.ts` | すべての応答に、ルートが `Cache-Control` を付けていなければ `no-store` を付けるミドルウェアを追加する |
| `apps/web/src/lib/avatar-proxy.ts` | `GET /avatars/{userId}` の `Cache-Control` を `no-store` にする |
| `apps/backend/test/app.test.ts` | 既定で `no-store` が付くことのテストを追加する |
| `apps/backend/test/auth.integration.test.ts`、`apps/web/test/avatar.test.ts` | アイコンの期待値を `no-store` に直す |
| `docs/spec/api/users/get-user-avatar.md` | 応答ヘッダーの表を `no-store` に直す |
| `docs/spec/screen/layout.md` | 画像の URL の `?v=` の説明を、キャッシュしない前提の書き方に直す（`?v=` 自体は残す） |
| `docs/spec/api/conventions.md` | API の応答に既定で `Cache-Control: no-store` を付けることを追記する |

web の画面（ログイン後の画面）は、Next.js が動的な描画の応答に `no-store` 相当の `Cache-Control` を付ける想定。
`pnpm build` → `pnpm start` で起動し、ログイン後の画面・Server Action の応答のヘッダーを curl で確認する。付いていない場合は、
`src/proxy.ts` でログイン後の画面に `no-store` を付ける対応を追加する（静的なファイル（`/_next/static`）のキャッシュは変えない）。

### 2. SCA（BS-CICD-07）

| ファイル | 変更 |
| --- | --- |
| `.github/workflows/security.yml` | ジョブ「#8 依存パッケージの脆弱性スキャン」を追加する。`apps/` で `pnpm audit --audit-level=high` を実行し、High 以上があれば失敗する |
| `apps/package.json` | `packageManager` に pnpm のハッシュ（`pnpm@12.26.0+sha512.<hash>`）を付け、corepack が取得した pnpm の完全性を検証する |

- 実行タイミング: PR、master への push、毎週の定期実行（新しく公開された脆弱性を検出するため）。
- Node.js は `actions/setup-node`（コミット SHA で固定、`node-version: 24`）で入れ、`corepack enable` で `packageManager` の版の pnpm を使う。
- 現時点の `pnpm audit --audit-level=high` の結果は「No known vulnerabilities found」（手元で確認済み）。

### 3. SAST（BS-CICD-10）

| ファイル | 変更 |
| --- | --- |
| `.github/workflows/security.yml` | ジョブ「#9 静的解析（SAST）」を追加する。Semgrep CE で `apps/` を解析する |
| `.semgrepignore` | 生成コード（`apps/backend/src/generated/` など）・`node_modules`・ビルド成果物を対象外にする |

- PR: `--baseline-commit <PR のベース>` で、PR で新たに検出された指摘だけを対象にし、重大度 `ERROR`（High 相当）があれば失敗する。
- master への push・定期実行: 全体を解析し、`ERROR` があれば失敗する（既存の指摘の検知）。
- ルール: Semgrep Registry の JavaScript・TypeScript・React・Node.js 向けのルールセット（`p/javascript`、`p/typescript`、`p/react`、`p/nodejsscan` を想定。実装時に存在と内容を確認する）。`--metrics=off` で利用状況の送信を止める。
- 導入前に、現在のコードで全体を解析して指摘を確認する。`ERROR` の指摘は、修正するか、誤検知なら理由を付けて抑制（`nosemgrep` コメント）する。抑制の一覧は計画の「実施結果」に記録する。

### 4. ドキュメント

| ファイル | 変更 |
| --- | --- |
| `ai-dso/methods/security/ci/security-ci.md` | ジョブ一覧に #8・#9 を追加。実行タイミング、ツールの版の更新手順、手元での実行方法を追記する |
| `ai-dso/methods/security/policy.md` | 「本リポジトリでの実装状況」の SAST・SCA を「導入予定」から実装済みに直す |
| `docs/plan/README.md` | 計画の一覧に本計画と ADR を追加する |

### 対象外

- IaC・コンテナイメージのスキャン（infra の整備時に対応する）。
- GitHub 側の設定（ブランチ保護で #8・#9 を必須のステータスチェックにする、GitHub アカウントの MFA。BS-PROC-04・07）。設定は人間が GitHub の画面で行う。
- Dependabot での npm の依存パッケージの自動更新。
- CodeQL（非公開リポジトリでは GitHub Advanced Security のライセンスが必要なため採用しない。ADR-027）。

## 設計方針

- **Cache-Control は「既定で no-store」にする**: ルートごとに付け忘れても、個人情報を含む応答がキャッシュされないようにする（フェイルセーフ）。キャッシュさせたい応答が今後出てきた場合は、そのルートで明示的に付ける。
- **アイコンもキャッシュしない**: base-sec BS-WEB-05 のとおり。画面の表示のたびに取得するが、画像は 1MB 以下で、表示する箇所も限られるため、性能への影響は小さい。
- **SAST は Semgrep CE を公式のコンテナイメージで実行する（ADR-027）**: Semgrep は Python の依存パッケージが多く、pip でハッシュを固定するには依存を含むロックファイルの管理が必要になる。公式イメージ（`semgrep/semgrep`）をダイジェストで固定すれば、1 つの値で完全性を固定できる（BS-CICD-02）。
- **重複する誤検知の多いルールは除外する**: njsscan のハードコードされた秘密情報のルール（`node_secret`・`node_password`）は変数名で判定するため、テストのダミー値や画面の文言を大量に誤検知する。シークレットの検出は #1（gitleaks、内容で判定）とコミット前の検出が担うため、ルールごと除外する（行ごとの `nosemgrep` はコメントが散らばり、今後も同じ誤検知が続くため採らない）。
- **新たな指摘だけで PR を止める**: 既存の指摘で無関係の PR が止まらないよう、PR では差分（`--baseline-commit`）で判定する（DevSecOpsGuideline の SAST の運用）。既存の指摘は master・定期実行の全体解析で検知する。
- **CI の安全設計を守る**（[security-ci.md](../../../ai-dso/methods/security/ci/security-ci.md)「CI 自体の安全設計」）: 新しいジョブも `contents: read` のみ、シークレットは使わない、`uses:` はコミット SHA で固定、`actions/checkout` は `persist-credentials: false`、PR の情報は環境変数で渡す。
- 設計原則（design-principles.md）:
  - 1. 設定を環境から分離する: 関係しない（Cache-Control は環境で変える値ではない）。
  - 2〜4（バックエンドサービス・ログ・環境の差分）: 関係しない。

## セキュリティ上の考慮

### 関係する基準

- base-sec: BS-WEB-05（Cache-Control）、BS-CICD-07（SCA）、BS-CICD-10（SAST）、BS-CICD-02〜05（CI の安全設計）、BS-LOG-01（エラー応答にも no-store が付く）。
- pj-sec: 該当なし。

### 要件・設計（ASVS L2）

- V14 データ保護: 認証が必要な情報・個人情報（アイコン）を含む応答をブラウザ・中間のキャッシュに残さない。
- V15 セキュアコーディングとアーキテクチャ: 依存パッケージの既知の脆弱性を継続的に検出する。

### 実装（OWASP Top10 2025 / IPA）

- A02 Security Misconfiguration: キャッシュの制御の不足を既定値で防ぐ。
- A03 Software Supply Chain Failures: SCA の導入。新しいツール（pnpm・Semgrep のイメージ・setup-node）はハッシュ・ダイジェスト・SHA で固定する。
- A05 Injection ほか: SAST で検出する。

### CI/CD Top10

- CICD-SEC-3（依存関係の悪用）: SCA で検出する。ツール自体もハッシュで固定する。
- CICD-SEC-4（PPE）: PR から実行されるジョブには書き込み権限・シークレットを渡さない。Semgrep のコンテナにもトークンを渡さない。
- CICD-SEC-8（サードパーティのサービス）: Semgrep のルールは Registry から取得するが、トークン・コードを外部に送らない（`--metrics=off`、ログインしない）。

### LLM Top10

- 該当なし（LLM を使う処理は追加しない）。

## 運用への影響

- PR で #8・#9 が失敗するとマージできなくなる（ブランチ保護で必須にした場合）。
- 毎週の定期実行で #8 が失敗した場合は、新しく公開された脆弱性への対応が必要（[インシデント対応](../../../ai-dso/methods/security/incident/response.md) の期限に従う）。
- Semgrep のイメージ・setup-node・pnpm の版の更新は、security-ci.md に書く手順で行う。

## 未決事項

なし

## 決定事項（ADR）

### ADR-027: SAST に Semgrep CE を使い、公式のコンテナイメージをダイジェストで固定して実行する

- 状態: 採用
- 背景: base-sec BS-CICD-10 で SAST を CI で実行する必要がある。リポジトリは非公開。
- 選択肢: 1. Semgrep CE（公式イメージをダイジェストで固定） 2. Semgrep CE（pip で依存を含めてハッシュ固定） 3. CodeQL 4. ESLint のセキュリティプラグイン
- 決定: 1。CodeQL は非公開リポジトリでは有料のライセンスが必要。ESLint のプラグインはパターン照合のみで検出力が弱い。pip でのハッシュ固定は Semgrep の多数の依存を管理する必要がある。
- 影響: njsscan のハードコードされた秘密情報のルール 2 つは除外する（#1 と重複し誤検知が多いため）。Semgrep のイメージの更新は手動（security-ci.md の手順）。ルールは Registry から取得するため、ルールの更新で検出結果が変わることがある（PR は差分で判定するため影響は小さい）。

## 実施結果

### 実施した内容

- Cache-Control: backend に既定で `no-store` を付けるミドルウェアを追加し、アイコン（backend・web）を `no-store` にした。テスト（既定値・エラー・404・ルートでの明示）と設計書を更新した。
  - web の画面は、`pnpm build` → `pnpm start` で確認した。全ルートが動的な描画で、Next.js が `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` を付けている（`/login`・`/password/reset` で確認。ログイン後の画面も同じ動的な描画）。`src/proxy.ts` への追加は不要だった。
- SCA: セキュリティ CI に #8 を追加した。`actions/setup-node` は v7.2.0（公開から7日以上）をコミット SHA で固定。`packageManager` にハッシュを付け、正しいハッシュで取得でき、誤ったハッシュでは corepack が拒否することを確認した。手元の `pnpm audit --audit-level=high` は指摘なし。
- SAST: セキュリティ CI に #9 を追加した。Semgrep 1.188.0（公開から7日以上）の公式イメージをダイジェストで固定。ルールセット 4 つが Registry に存在することを確認した。`.semgrepignore` を追加した。
- ワークフローは actionlint（CI と同じ 1.7.12、チェックサム検証済み）で指摘なし。backend・web のテスト・lint・型チェック・整形はすべて成功。
- ドキュメント: security-ci.md（#8・#9、ツールの更新手順、手元での実行、限界）、policy.md（実装状況）を更新した。

### 計画との差分

- ルートの README.md の一覧に `.semgrepignore` を追加した（README の記載ルールによる）。
- Semgrep のイメージは、nonroot 版ではなく通常版を使う。`--baseline-commit` で Semgrep が `.git` を操作するため、マウントしたリポジトリへの書き込み権限で失敗しないようにした。コンテナにはトークン・シークレットを渡さない。
- 現在のコード全体への Semgrep の解析は、開発環境に Docker・pip がないため、ブランチの push 後に CI の手動実行（workflow_dispatch）で行った。
  - 1 回目: 11 件の指摘（重大度 `ERROR`）で失敗。`--severity=ERROR` が Semgrep 1.188.0 で機能することを確認できた。指摘はすべて njsscan の `hardcoded_secrets.node_secret`・`node_password` によるもので、テストのダミー値（`apps/backend/test/` の 4 ファイル、`apps/web/test/password-schema.test.ts`）と画面の文言（`apps/web/src/lib/messages.ts`、`apps/web/src/app/(app)/settings/security/actions.ts`）の誤検知だった。
  - 計画では誤検知を行ごとに `nosemgrep` で抑制する予定だったが、人間の承認を得て、この 2 つのルールを `--exclude-rule` で除外する方針に変更した（設計方針・ADR-027 に反映）。
  - 2 回目（除外後）: #1・#4・#5・#6・#8・#9 のすべてが成功（#2・#3 は PR 以外では実行しない）。

### 抑制した Semgrep の指摘

| ルール | 方法 | 理由 |
| --- | --- | --- |
| `ajinabraham.njsscan.generic.hardcoded_secrets.node_secret` | `--exclude-rule` で除外 | 変数名で判定し誤検知が多い（既存の指摘はすべて誤検知）。シークレットの検出は #1（gitleaks）と重複 |
| `ajinabraham.njsscan.generic.hardcoded_secrets.node_password` | 同上 | 同上 |

行ごとの `nosemgrep` による抑制はなし。
