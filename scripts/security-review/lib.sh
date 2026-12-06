#!/usr/bin/env bash
# ai-dso: コミット前セキュリティレビューの共通関数
#
# レビュー結果は「ステージ済み内容のツリーハッシュ（git write-tree）」単位で記録する。
# ステージ内容が1バイトでも変わればハッシュが変わり、再レビューが必要になる。
# 記録先は .git 配下（リポジトリにはコミットされない）。

# ステージ済み内容のツリーハッシュ（GIT_INDEX_FILE を尊重するため git commit -a でも正しく動く）
aidso_staged_tree() {
  git write-tree
}

# HEAD のツリーハッシュ（初回コミット前は空ツリー）
aidso_head_tree() {
  git rev-parse --verify --quiet 'HEAD^{tree}' || git hash-object -t tree /dev/null
}

# レビュー記録の保存ディレクトリ
aidso_review_dir() {
  local dir
  dir="$(git rev-parse --git-path ai-dso/security-reviews)"
  mkdir -p "$dir"
  printf '%s\n' "$dir"
}

# ステージ済み内容に対するレビュー記録ファイルのパス
aidso_review_file() {
  printf '%s/%s.md\n' "$(aidso_review_dir)" "$(aidso_staged_tree)"
}

# ステージ済み内容がレビュー済み（またはHEADから変更なし）なら 0 を返す
aidso_is_reviewed() {
  local tree
  tree="$(aidso_staged_tree)" || return 1
  # 変更なし（メッセージだけの --amend など）はレビュー不要
  [ "$tree" = "$(aidso_head_tree)" ] && return 0
  [ -f "$(aidso_review_dir)/${tree}.md" ]
}

# ステージ済み差分（レビュー対象）
aidso_staged_diff() {
  git diff --cached --no-color --no-ext-diff "$@"
}

# シークレットの簡易検出（gitleaks があればそちらを優先）
# 検出時は 1 を返す
aidso_secret_scan() {
  if command -v gitleaks >/dev/null 2>&1; then
    gitleaks git --pre-commit --staged --redact --no-banner
    return $?
  fi

  # フォールバック: 追加行のみを対象に代表的なシークレットパターンを検出
  local patterns found=0 f
  patterns='AKIA[0-9A-Z]{16}|BEGIN( [A-Z]+)? PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{36}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|AIza[0-9A-Za-z_-]{35}'
  while IFS= read -r f; do
    if aidso_staged_diff -U0 -- "$f" | grep -E '^\+[^+]' | grep -qE "$patterns"; then
      # 値そのものは表示しない（ターミナルやログへの二次漏えい防止）
      [ "$found" -eq 0 ] && echo "[ai-dso] シークレットと思われる文字列がステージされています:" >&2
      echo "  - $f" >&2
      found=1
    fi
  done < <(git diff --cached --name-only --diff-filter=ACMR)
  return "$found"
}
