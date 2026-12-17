# セキュリティポリシー

## 脆弱性・シークレット漏えいの報告

このリポジトリの脆弱性や、シークレット（API キー・パスワード・トークンなど）の漏えいを見つけた場合は、
**公開の Issue・PR・コミットメッセージには書かず**、GitHub の Private vulnerability reporting で報告してください。

- 報告の方法: リポジトリの **Security** タブ → **Report a vulnerability** から報告します。報告の内容は、報告者とメンテナだけが見られます。
- この窓口が使えない場合（リポジトリが非公開のときなど）は、プロジェクト責任者に非公開の手段で直接連絡してください。

報告には、次の内容を含めてください。シークレットの値そのものは書かないでください。

- 問題の概要と、該当するファイル・コミット・機能
- 再現手順、または確認した状況
- 想定される影響

ai-dso を取り込んだリポジトリでは、この節の窓口を、そのリポジトリの窓口に読み替えてください（[取り込みの手順](ai-dso/methods/develop/adoption.md)）。

## 報告を受けた後の対応

プロジェクト責任者が重大度を判断し、[セキュリティインシデント対応](ai-dso/methods/security/incident/response.md)に従って対応します。
シークレット漏えいは [シークレット漏えい時の対応](ai-dso/methods/security/incident/secret-leak.md) に従い、無効化・ローテーションを最優先で行います。

## セキュリティ方針

このリポジトリのセキュリティ方針は [ai-dso/methods/security/policy.md](ai-dso/methods/security/policy.md)、
全プロジェクト共通の基準は [docs/security/base-sec/](docs/security/base-sec/README.md) を参照してください。
