# security（セキュリティ）

開発ライフサイクルに組み込むセキュリティ対策をまとめるディレクトリです。
シフトレフト（早い工程から組み込む）、自動での強制、人による最終判断を方針とします。

## ディレクトリ・ファイル一覧

| パス | 説明 |
| --- | --- |
| [policy.md](policy.md) | セキュリティ方針：参照する標準・ガイドラインの要点、基本方針、開発ライフサイクルとの対応 |
| [standards/](standards/README.md) | 参照する外部標準（OWASP各種、IPA）ごとの具体的内容とai-dsoでの活用方針 |
| [git/](git/README.md) | Git へのコミット時に適用するセキュリティ制御 |
| [ci/](ci/README.md) | GitHub 上の PR で実行するセキュリティ CI |
| [agent/](agent/README.md) | AI エージェント（Claude Code）の権限設定 |
| [incident/](incident/README.md) | 脆弱性・シークレット漏えいなどのインシデント対応手順 |
