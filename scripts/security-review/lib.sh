#!/usr/bin/env bash
# ai-dso: コミット前セキュリティレビューの共通関数
#
# レビュー結果は「ステージ済み内容のツリーハッシュ（git write-tree）」単位で記録する。
# ステージ内容が1バイトでも変わればハッシュが変わり、再レビューが必要になる。
# 記録先は .git 配下（リポジトリにはコミットされない）。

# 代表的なシークレット（APIキー・トークン・秘密鍵）の検出パターン（grep -E）
# コミット前のシークレット検出（gitleaks がない場合）と、Claude Code へのプロンプトの検査で共用する。
# 秘密鍵は、鍵の話題に触れただけの文章で止まらないよう、PEM のヘッダ行の形（-----BEGIN ... PRIVATE KEY-----、PGP は ... PRIVATE KEY BLOCK-----）で検出する。
# shellcheck disable=SC2034 # source した側で使う
AIDSO_SECRET_PATTERNS='AKIA[0-9A-Z]{16}|-----BEGIN( [A-Z]+)? PRIVATE KEY( BLOCK)?-----|gh[pousr]_[A-Za-z0-9]{36}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|AIza[0-9A-Za-z_-]{35}'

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

# 全プロジェクト共通のセキュリティ基準（変更にはプロジェクト責任者の承認が必要）
# 承認は、変更したドキュメント最下部の「変更履歴」表に、変更者自身が
# 「日付・変更者・承認者・変更内容」をすべて記入した行を追加することで示す。
AIDSO_BASE_SEC_DIR="docs/security/base-sec"

# base-sec の比較範囲。既定はコミット前の確認（HEAD とステージの比較）。
# CI では PR の範囲を比較するため、lib.sh を読み込んだ後に上書きする。
# 回避に使われないよう、環境変数からは読み込まない。
AIDSO_CMP_BASE="HEAD"
AIDSO_CMP_HEAD=""   # 空ならステージ（インデックス）

# 比較範囲の差分（リネームは削除＋追加として扱う）
aidso_cmp_diff() {
  if [ -n "$AIDSO_CMP_HEAD" ]; then
    git diff --no-renames "$AIDSO_CMP_BASE" "$AIDSO_CMP_HEAD" "$@"
  else
    git diff --cached --no-renames "$@"
  fi
}

# 比較範囲に base-sec の変更（追加・変更・削除・移動）が含まれれば 0 を返す
aidso_base_sec_changed() {
  [ -n "$(aidso_cmp_diff --name-only -- "$AIDSO_BASE_SEC_DIR")" ]
}

# 標準入力の Markdown から「変更履歴」セクションの表のデータ行を
# 「日付<TAB>変更者<TAB>承認者<TAB>変更内容」の形式で出力する
aidso_history_rows() {
  awk '
    function trim(s) { gsub(/^[ \t]+|[ \t]+$/, "", s); return s }
    /^#+[ \t]*変更履歴[ \t]*$/ { in_sec = 1; next }
    /^#/ { in_sec = 0 }
    in_sec && /^[ \t]*\|/ {
      line = $0
      sub(/^[ \t]*\|/, "", line); sub(/\|[ \t]*$/, "", line)
      if (split(line, c, "|") != 4) next
      for (i = 1; i <= 4; i++) c[i] = trim(c[i])
      if (c[2] == "変更者" && c[3] == "承認者") next
      if (c[1] ~ /^:?-+:?$/) next
      printf "%s\t%s\t%s\t%s\n", c[1], c[2], c[3], c[4]
    }'
}

# 変更者または承認者が記入済みの変更履歴の行（並べ替え済み）。AI による記入・改変の検知に使う
aidso_filled_history_rows() {
  aidso_history_rows | awk -F'\t' '$2 != "" || $3 != ""' | LC_ALL=C sort
}

# base-sec の変更に対して変更履歴の記入が必要なファイルを出力する
# （削除や Markdown 以外のファイルの変更は base-sec/README.md に記入する）
aidso_base_sec_required_docs() {
  local status path
  aidso_cmp_diff --name-status -- "$AIDSO_BASE_SEC_DIR" |
    while IFS=$'\t' read -r status path; do
      if [ "$status" != D ] && [ "${path##*.}" = md ]; then
        printf '%s\n' "$path"
      else
        printf '%s\n' "$AIDSO_BASE_SEC_DIR/README.md"
      fi
    done | LC_ALL=C sort -u
}

# ファイルの変更履歴のうち、比較範囲で追加・更新された記入済みの行を出力する
# 記入済み = 日付（YYYY-MM-DD）・変更者・承認者・変更内容がすべて入力されている
aidso_base_sec_new_entries() {
  local path="$1"
  LC_ALL=C comm -13 \
    <(git show "${AIDSO_CMP_BASE}:${path}" 2>/dev/null | aidso_history_rows | LC_ALL=C sort -u) \
    <(git show "${AIDSO_CMP_HEAD}:${path}" 2>/dev/null | aidso_history_rows | LC_ALL=C sort -u) |
    awk -F'\t' '$1 ~ /^[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]$/ && $2 != "" && $3 != "" && $4 != ""'
}

# base-sec の変更が承認済み（記入が必要な全ファイルに、記入済みの変更履歴が追加されている）なら 0 を返す
aidso_base_sec_approved() {
  local path
  while IFS= read -r path; do
    [ -n "$(aidso_base_sec_new_entries "$path")" ] || return 1
  done < <(aidso_base_sec_required_docs)
}

# 今回の変更履歴に記入された承認者（重複なし、カンマ区切り）
aidso_base_sec_approvers() {
  local path
  aidso_base_sec_required_docs | while IFS= read -r path; do
    aidso_base_sec_new_entries "$path"
  done | cut -f3 | awk '!seen[$0]++' | paste -sd, - | sed 's/,/, /g'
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
  local found=0 f
  while IFS= read -r f; do
    # grep -q は一致した時点で終了し、pipefail 下では前段が SIGPIPE で失敗して「不一致」扱いになるため使わない
    if aidso_staged_diff -U0 -- "$f" | grep -E '^\+[^+]' | grep -E -- "$AIDSO_SECRET_PATTERNS" >/dev/null; then
      # 値そのものは表示しない（ターミナルやログへの二次漏えい防止）
      [ "$found" -eq 0 ] && echo "[ai-dso] シークレットと思われる文字列がステージされています:" >&2
      echo "  - $f" >&2
      found=1
    fi
  done < <(git diff --cached --name-only --diff-filter=ACMR)
  return "$found"
}

# 取り込み先の git hooks（.githooks.local/<フック名>）のパスを検証する（ADR-034）
#   フックがない場合は何も出力せず 0、実行してよい場合はパスを出力して 0、実行できない場合は 1 を返す。
#   委ねる先はワークツリーのルートの .githooks.local/ に固定し、環境変数・$0 などからは作らない。
#   シンボリックリンク・通常のファイルでないもの・実行権限のないものは、安全側に倒して失敗にする。
aidso_local_hook() {
  local name=$1 root dir path
  case "$name" in
    pre-commit | commit-msg | pre-push) ;;
    *) echo "[ai-dso] 取り込み先のフックに委ねられないフック名です: $name" >&2; return 1 ;;
  esac
  root="$(git rev-parse --show-toplevel)" || return 1
  dir="$root/.githooks.local"
  path="$dir/$name"
  if [ -L "$dir" ]; then
    echo "[ai-dso] .githooks.local/ がシンボリックリンクのため、取り込み先のフックを実行しません（通常のディレクトリにしてください）。" >&2
    return 1
  fi
  [ -e "$dir" ] || return 0
  if [ ! -d "$dir" ]; then
    echo "[ai-dso] .githooks.local がディレクトリではないため、取り込み先のフックを実行しません。" >&2
    return 1
  fi
  if [ -L "$path" ]; then
    echo "[ai-dso] .githooks.local/$name がシンボリックリンクのため実行しません（通常のファイルにしてください）。" >&2
    return 1
  fi
  [ -e "$path" ] || return 0
  if [ ! -f "$path" ]; then
    echo "[ai-dso] .githooks.local/$name が通常のファイルではないため実行しません。" >&2
    return 1
  fi
  if [ ! -x "$path" ]; then
    echo "[ai-dso] .githooks.local/$name に実行権限がありません。chmod +x .githooks.local/$name（または scripts/setup.sh）を実行してください。" >&2
    return 1
  fi
  printf '%s\n' "$path"
}
