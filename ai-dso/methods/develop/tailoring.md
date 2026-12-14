# プロジェクト裁量の範囲

ai-dso の開発手法は、プロジェクトの特性に合わせて変えてよいものを基本とします。
ただし、開発フロー・AI駆動ハーネス・security・operation に関わる部分は必須とし、プロジェクトの判断では変えません。
ここでは、どこまでを裁量とするか、また security・operation の基準とプロジェクトが合わないときにどうするかを定めます。

## 必須の範囲（変更しない）

| 区分 | 内容 |
| --- | --- |
| 開発フロー | [workflow.md](workflow.md) の手順（起案 → 詳細化 → 対応 → レビュー）、種別、ブランチ名 |
| AI駆動ハーネス | [harness.md](harness.md) の流れ（計画 → 承認 → 実装 → 記録）、[adr.md](adr.md) の ADR の記録 |
| security | [セキュリティ方針](../security/policy.md)、[base-sec](../../../docs/security/base-sec/README.md)、[pj-sec](../../../docs/security/pj-sec/README.md)、[コミット前セキュリティレビュー](../security/git/pre-commit-review.md)、[セキュリティ CI](../security/ci/security-ci.md)、[AI エージェントの権限設定](../security/agent/claude-code.md)、[インシデント対応](../security/incident/README.md) |
| operation | [operation](../operation/README.md) で定める、開発側が守る事項（operation の整備に合わせてここに追加する） |

AI駆動ハーネスについては、計画のひな形への項目の追加（例：性能要件の節を足す）はプロジェクトの判断で行ってよいものとします。
流れそのものや、承認を省くような変更は行いません。

## プロジェクト裁量の範囲

上記以外はプロジェクトの判断で選んでかまいません。例えば次のようなものです。

- タスク管理ツール（GitHub Issues を推奨。Backlog、リポジトリ内のフォルダなども可）
- 開発プロセスの進め方（スクラム、カンバンなど）、作業の単位
- コミットメッセージの書き方
- テストの方針（テストの種類、カバレッジの目標など）
- 言語・フレームワーク・ライブラリ・コーディング規約

選んだ内容は、その計画の中で ADR として記録します（[adr.md](adr.md)）。
ただし、選んだ手法が必須の範囲と衝突する場合は、必須の範囲を優先します。

## security の基準とプロジェクトが合わないとき

security には自由度を持たせません。プロジェクトの特性と基準が合わない場合でも、**基準から外れた実装は行いません**。
先に基準を変更し、変更した基準に沿って対応します
（[ADR-004](../../../docs/plan/20261208_chore-dev-workflow/001-develop-harness.md#adr-004-security-の基準と合わない場合は基準を先に変えてから対応する)）。

| 合わない内容 | 対応 | 承認 |
| --- | --- | --- |
| 基準を**厳しく**したい（追加・厳格化） | [pj-sec](../../../docs/security/pj-sec/README.md) に追記する | 不要（プロジェクトの裁量） |
| 基準を**緩めたい**、または base-sec の基準がプロジェクトに当てはまらない | pj-sec は base-sec を下回れないため、[base-sec](../../../docs/security/base-sec/README.md) を変更する | プロジェクト責任者の承認（[base-sec の変更ルール](../../../docs/security/base-sec/README.md#変更ルール)） |

手順は次のとおりです。

1. 基準と合わない点に気付いたら、AI は作業を止め、どの基準のどの項目が、なぜ合わないかを人間に伝える。
2. 実装の計画がある場合は、基準の変更を計画の最初の手順として明記し、変更の理由を ADR に記録する。
3. 基準を変更する（基準の変更自体には計画は不要）。base-sec の場合は責任者の承認を得て、変更者・承認者を変更者本人が変更履歴に記入する（AI は記入しない）。
4. 変更した基準に沿って実装する。

## operation の基準とプロジェクトが合わないとき

operation の手法で開発側が守る事項を定めた後は、security と同じく、先に operation の手法を変更してから対応します。
具体的な変更ルールは [operation](../operation/README.md) の整備に合わせて定めます。
