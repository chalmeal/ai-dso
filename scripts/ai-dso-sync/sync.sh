#!/usr/bin/env bash
# ai-dso: 取り込み先のリポジトリと ai-dso の差分の検出・取り込み
#
# 使い方（取り込み先のリポジトリの中で実行する）:
#   sync.sh check <ai-dso> [<新しい版の ai-dso>]
#       .ai-dso/lock の版の ai-dso と比べ、sync のファイルの改変・余分なファイル、sync・adapt のファイルの配置漏れを報告する。
#       新しい版を渡すと、版の間で変わった sync・adapt のファイルも報告する。ファイルは変更しない。
#   sync.sh init <ai-dso> <取得元の URL> <版> <コミット SHA>
#       初回導入。sync（base-sec を除く）・seed のファイルと、取り込み先にない adapt のファイルを配置し、.ai-dso/lock を作る。
#       既存の adapt のファイルは上書きしない。内容の違う sync・seed のファイルがあれば、何も変更せずに失敗する。
#   sync.sh apply <ai-dso> <版> <コミット SHA>
#       sync のファイル（base-sec を除く）を指定した版に揃え、.ai-dso/lock を更新する。adapt・seed のファイルは変更しない。
#   sync.sh apply-base-sec <ai-dso>
#       docs/security/base-sec/ を .ai-dso/lock の版に揃える（変更履歴の行を含めてそのまま）。人間が実行する（ADR-031）。
#
# <ai-dso> は fetch.sh（初回導入では git clone）でリポジトリの外に取得した ai-dso のディレクトリ。
# 終了コード: 0 問題なし / 1 改変・配置漏れ・衝突・不一致 / 3 新しい版に更新がある（check のみ）/ 64 使い方の誤り
# 詳細: ai-dso/methods/develop/adoption.md
set -euo pipefail
export LC_ALL=C # sort と comm の並び順を揃える

LOCK=.ai-dso/lock
MANIFEST=.ai-dso/manifest.tsv
BASE_SEC=docs/security/base-sec/
CLASSES="sync adapt seed"

die() { # <終了コード> <メッセージ>
  echo "[ai-dso] $2" >&2
  exit "$1"
}
usage() {
  sed -n '3,16p' "$0" | sed 's/^# \{0,1\}//' >&2
  exit 64
}

valid_version() { [[ "$1" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; }
valid_commit() { [[ "$1" =~ ^[0-9a-f]{40}$ ]]; }
valid_url() { # https・ssh・ローカルの絶対パスだけを許可する（ext:: などの任意コマンドを実行しうる形式を拒否）
  [[ "$1" =~ ^(https://|ssh://|git@[A-Za-z0-9.-]+:|/)[A-Za-z0-9._~:/@%+-]+$ ]]
}

lock_get() { sed -n "s/^$1=//p" "$LOCK" | head -n 1; }

write_lock() { # <URL> <版> <コミット SHA>
  mkdir -p "$(dirname "$LOCK")"
  {
    echo "# ai-dso の取り込み元と版。scripts/ai-dso-sync/sync.sh が更新する（手で編集しない）"
    echo "url=$1"
    echo "version=$2"
    echo "commit=$3"
  } > "$LOCK"
}

# 取得した ai-dso のディレクトリを確かめ、絶対パスにする
resolve_upstream() { # <ディレクトリ>
  local dir
  [ -d "$1" ] || die 64 "ai-dso のディレクトリがありません: $1"
  dir="$(cd "$1" && pwd -P)"
  [ "$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)" = "$dir" ] \
    || die 1 "git のリポジトリ（ai-dso を取得したディレクトリ）ではありません: $1"
  [ "$dir" != "$ROOT" ] || die 64 "取り込み先自身は指定できません: $1"
  [ -f "$dir/$MANIFEST" ] || die 1 "ai-dso の $MANIFEST がありません: $1"
  printf '%s\n' "$dir"
}

require_head() { # <ディレクトリ> <コミット SHA>
  local head
  head="$(git -C "$1" rev-parse HEAD)"
  [ "$head" = "$2" ] || die 1 "取得した ai-dso のコミット（${head}）が、指定されたコミット（$2）と一致しません。"
}

require_lock() {
  [ -f "$LOCK" ] || die 1 "$LOCK がありません。ai-dso を導入したリポジトリで実行してください（初回導入は sync.sh init）。"
  LOCK_URL="$(lock_get url)"
  LOCK_VERSION="$(lock_get version)"
  LOCK_COMMIT="$(lock_get commit)"
  if ! { valid_url "$LOCK_URL" && valid_version "$LOCK_VERSION" && valid_commit "$LOCK_COMMIT"; }; then
    die 1 "$LOCK の内容が正しくありません（url・version・commit を確認してください）。"
  fi
}

# manifest の行を「分類<TAB>パス」で出力する（コメント・空行を除き、不正な行は失敗にする）
manifest_entries() { # <manifest のファイル>
  local class path rest
  while IFS=$'\t' read -r class path rest || [ -n "$class" ]; do
    case "$class" in ''|'#'*) continue ;; esac
    case " $CLASSES " in *" $class "*) ;; *) die 1 "manifest の分類が不正です: $class" ;; esac
    case "$path" in ''|/*|*..*|*' '*) die 1 "manifest のパスが不正です: $path" ;; esac
    [ -z "$rest" ] || die 1 "manifest の列が多すぎます: $path"
    printf '%s\t%s\n' "$class" "$path"
  done < "$1"
}

# 分類に属する、ai-dso（取得したディレクトリ）のファイルの一覧（git で管理しているもの）
up_files() { # <ai-dso> <分類>
  local class path
  manifest_entries "$1/$MANIFEST" | while IFS=$'\t' read -r class path; do
    [ "$class" = "$2" ] || continue
    git -C "$1" -c core.quotePath=false ls-files -- ":(literal)$path"
  done | sort -u | while IFS= read -r f; do
    # シンボリックリンクはたどらない（手元の任意のファイルを取り込み先にコピーさせないため）
    if [ -L "$1/$f" ]; then die 1 "ai-dso にシンボリックリンクがあるため中止します（何も変更していません）: $f"; fi
    printf '%s\n' "$f"
  done
}

# 分類のパスに当たる、取り込み先のファイルの一覧（管理しているものと、無視されていない未追跡のもの）
tgt_files() { # <manifest のファイル> <分類>
  local class path
  manifest_entries "$1" | while IFS=$'\t' read -r class path; do
    [ "$class" = "$2" ] || continue
    case "$path" in */) [ -d "$path" ] || continue ;; esac # ないディレクトリは git が警告を出すため飛ばす
    git -c core.quotePath=false ls-files --cached --others --exclude-standard -- ":(literal)$path"
  done | sort -u | while IFS= read -r f; do
    if [ -e "$f" ]; then printf '%s\n' "$f"; fi
  done
}

without_base_sec() { awk -v p="$BASE_SEC" 'index($0, p) != 1'; }
only_base_sec() { awk -v p="$BASE_SEC" 'index($0, p) == 1'; }

same_file() { # <a> <b>：内容と実行権限が同じなら 0
  cmp -s "$1" "$2" || return 1
  if [ -x "$1" ]; then [ -x "$2" ]; else [ ! -x "$2" ]; fi
}

copy_file() { # <ai-dso> <パス>
  mkdir -p "$(dirname "$2")"
  rm -f "$2"
  cp "$1/$2" "$2"
  if [ -x "$1/$2" ]; then chmod +x "$2"; else chmod a-x "$2"; fi
}

# ---------------------------------------------------------------------------
cmd_check() {
  if [ $# -lt 1 ] || [ $# -gt 2 ]; then usage; fi
  require_lock
  local up new="" problems=0 updates=0 f class
  up="$(resolve_upstream "$1")"
  require_head "$up" "$LOCK_COMMIT"
  if [ $# -eq 2 ]; then new="$(resolve_upstream "$2")"; fi

  up_files "$up" sync > "$TMP/up_sync"
  tgt_files "$up/$MANIFEST" sync > "$TMP/tgt_sync"
  echo "ai-dso ${LOCK_VERSION}（${LOCK_COMMIT:0:12}）との比較"
  while IFS= read -r f; do
    if [ ! -e "$f" ]; then
      echo "  配置漏れ（sync）: $f"; problems=$((problems + 1))
    elif ! same_file "$up/$f" "$f"; then
      echo "  改変（sync）: $f"; problems=$((problems + 1))
    fi
  done < "$TMP/up_sync"
  comm -13 "$TMP/up_sync" "$TMP/tgt_sync" > "$TMP/extra"
  while IFS= read -r f; do
    echo "  余分（ai-dso にない sync のファイル）: $f"; problems=$((problems + 1))
  done < "$TMP/extra"
  up_files "$up" adapt > "$TMP/up_adapt"
  while IFS= read -r f; do
    if [ ! -e "$f" ]; then echo "  配置漏れ（adapt）: $f"; problems=$((problems + 1)); fi
  done < "$TMP/up_adapt"
  [ "$problems" -eq 0 ] && echo "  問題なし"

  if [ -n "$new" ]; then
    echo
    echo "新しい版（$(git -C "$new" rev-parse --short=12 HEAD)）での変更"
    for class in sync adapt; do
      up_files "$up" "$class" > "$TMP/old"
      up_files "$new" "$class" > "$TMP/new"
      while IFS= read -r f; do
        echo "  削除（${class}）: $f"; updates=$((updates + 1))
      done < <(comm -23 "$TMP/old" "$TMP/new")
      while IFS= read -r f; do
        echo "  追加（${class}）: $f"; updates=$((updates + 1))
      done < <(comm -13 "$TMP/old" "$TMP/new")
      while IFS= read -r f; do
        same_file "$up/$f" "$new/$f" && continue
        echo "  変更（${class}）: $f"; updates=$((updates + 1))
      done < <(comm -12 "$TMP/old" "$TMP/new")
    done
    [ "$updates" -eq 0 ] && echo "  変更なし"
  fi

  [ "$problems" -eq 0 ] || return 1
  [ "$updates" -eq 0 ] || return 3
  return 0
}

# ---------------------------------------------------------------------------
cmd_init() {
  [ $# -eq 4 ] || usage
  local up url=$2 version=$3 commit=$4 f conflicts=0
  [ ! -e "$LOCK" ] || die 1 "$LOCK があります。導入済みのリポジトリです（更新は sync.sh apply）。"
  valid_url "$url" || die 64 "取得元の URL が不正です（https://・ssh://・git@<ホスト>:・絶対パスのみ）: $url"
  valid_version "$version" || die 64 "版の形式が不正です（vMAJOR.MINOR.PATCH）: $version"
  valid_commit "$commit" || die 64 "コミット SHA の形式が不正です（40桁の16進数）: $commit"
  up="$(resolve_upstream "$1")"
  require_head "$up" "$commit"

  { up_files "$up" sync | without_base_sec; up_files "$up" seed; } | sort -u > "$TMP/place"
  tgt_files "$up/$MANIFEST" sync | without_base_sec > "$TMP/tgt_sync"
  up_files "$up" sync | without_base_sec > "$TMP/up_sync"

  # 衝突の確認（何も変更しない）
  while IFS= read -r f; do
    if [ -e "$f" ] && ! same_file "$up/$f" "$f"; then
      echo "  衝突（内容が違う）: $f" >&2; conflicts=$((conflicts + 1))
    fi
  done < "$TMP/place"
  while IFS= read -r f; do
    echo "  衝突（ai-dso にない sync のファイル）: $f" >&2; conflicts=$((conflicts + 1))
  done < <(comm -13 "$TMP/up_sync" "$TMP/tgt_sync")
  if [ "$conflicts" -gt 0 ]; then
    die 1 "取り込み先の既存のファイルと衝突するため、何も変更していません（${conflicts} 件）。扱いを決めて解消してから再実行してください。"
  fi

  echo "ai-dso ${version}（${commit:0:12}）を導入します"
  while IFS= read -r f; do
    if [ ! -e "$f" ]; then copy_file "$up" "$f"; echo "  配置: $f"; fi
  done < "$TMP/place"
  up_files "$up" adapt > "$TMP/up_adapt"
  while IFS= read -r f; do
    if [ -e "$f" ]; then
      echo "  既存（adapt。調整が必要）: $f"
    else
      copy_file "$up" "$f"; echo "  配置（adapt）: $f"
    fi
  done < "$TMP/up_adapt"
  write_lock "$url" "$version" "$commit"
  echo "  作成: $LOCK"
  if [ -n "$(up_files "$up" sync | only_base_sec)" ]; then
    echo
    echo "[ai-dso] docs/security/base-sec/ は配置していません。人間が scripts/ai-dso-sync/sync.sh apply-base-sec <ai-dso> を実行してください。"
  fi
}

# ---------------------------------------------------------------------------
cmd_apply() {
  [ $# -eq 3 ] || usage
  require_lock
  local up version=$2 commit=$3 f changed=0
  valid_version "$version" || die 64 "版の形式が不正です（vMAJOR.MINOR.PATCH）: $version"
  valid_commit "$commit" || die 64 "コミット SHA の形式が不正です（40桁の16進数）: $commit"
  up="$(resolve_upstream "$1")"
  require_head "$up" "$commit"

  # 上書きする前に、取り込み先の現在の manifest（前の版）で sync だったファイルを控える
  : > "$TMP/old_sync"
  if [ -f "$MANIFEST" ]; then tgt_files "$MANIFEST" sync | without_base_sec > "$TMP/old_sync"; fi
  up_files "$up" sync | without_base_sec > "$TMP/up_sync"
  for class in $CLASSES; do tgt_files "$up/$MANIFEST" "$class"; done | sort -u > "$TMP/tgt_new_all"

  echo "ai-dso ${version}（${commit:0:12}）の sync のファイルを取り込みます"
  while IFS= read -r f; do
    if [ ! -e "$f" ]; then
      copy_file "$up" "$f"; echo "  追加: $f"; changed=$((changed + 1))
    elif ! same_file "$up/$f" "$f"; then
      copy_file "$up" "$f"; echo "  更新: $f"; changed=$((changed + 1))
    fi
  done < "$TMP/up_sync"
  # 新しい版の sync のディレクトリにある余分なファイルと、新しい版の manifest から外れた前の版の sync のファイルを削除する
  {
    tgt_files "$up/$MANIFEST" sync | without_base_sec | comm -23 - "$TMP/up_sync"
    comm -23 "$TMP/old_sync" "$TMP/tgt_new_all"
  } | sort -u > "$TMP/remove"
  while IFS= read -r f; do
    if [ -e "$f" ]; then rm -f "$f"; echo "  削除: $f"; changed=$((changed + 1)); fi
  done < "$TMP/remove"
  write_lock "$LOCK_URL" "$version" "$commit"
  echo "  更新: $LOCK（${LOCK_VERSION} → ${version}）"
  [ "$changed" -eq 0 ] && echo "  sync のファイルに変更はありません"

  while IFS= read -r f; do
    if [ ! -e "$f" ] || ! same_file "$up/$f" "$f"; then
      echo
      echo "[ai-dso] docs/security/base-sec/ に変更があります。人間が scripts/ai-dso-sync/sync.sh apply-base-sec <ai-dso> を実行してください。"
      break
    fi
  done < <(up_files "$up" sync | only_base_sec)
  echo "[ai-dso] adapt のファイルは変更していません。版の間の差分は sync.sh check <前の版> <新しい版> で確認してください。"
}

# ---------------------------------------------------------------------------
cmd_apply_base_sec() {
  [ $# -eq 1 ] || usage
  if [ -n "${CLAUDECODE:-}" ]; then
    die 1 "base-sec の取り込みは人間が実行します。AI エージェント（Claude Code）からは実行できません（ADR-031）。"
  fi
  require_lock
  local up f changed=0
  up="$(resolve_upstream "$1")"
  require_head "$up" "$LOCK_COMMIT"

  up_files "$up" sync | only_base_sec > "$TMP/up_bs"
  tgt_files "$up/$MANIFEST" sync | only_base_sec > "$TMP/tgt_bs"
  echo "ai-dso ${LOCK_VERSION}（${LOCK_COMMIT:0:12}）の ${BASE_SEC} を取り込みます"
  while IFS= read -r f; do
    if [ ! -e "$f" ] || ! same_file "$up/$f" "$f"; then
      copy_file "$up" "$f"; echo "  取り込み: $f"; changed=$((changed + 1))
    fi
  done < "$TMP/up_bs"
  while IFS= read -r f; do
    rm -f "$f"; echo "  削除: $f"; changed=$((changed + 1))
  done < <(comm -13 "$TMP/up_bs" "$TMP/tgt_bs")
  if [ "$changed" -eq 0 ]; then
    echo "  変更はありません"
  else
    echo
    echo "[ai-dso] 変更履歴は ai-dso 側の行をそのまま取り込んでいます。取り込み先の責任者が PR をレビュー・承認してください。"
  fi
}

# ---------------------------------------------------------------------------
[ $# -ge 1 ] || usage
ROOT="$(git rev-parse --show-toplevel 2>/dev/null)" || die 1 "git のリポジトリの中で実行してください。"
cd "$ROOT"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/aidso-sync.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

cmd="$1"; shift
case "$cmd" in
  check) cmd_check "$@" ;;
  init) cmd_init "$@" ;;
  apply) cmd_apply "$@" ;;
  apply-base-sec) cmd_apply_base_sec "$@" ;;
  *) usage ;;
esac
