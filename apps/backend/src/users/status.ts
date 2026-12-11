// ユーザーの状態遷移（docs/spec/feature/user-management.md#状態遷移）。
// 管理者が指定できるのは active（有効にする）と disabled（無効にする）だけ。

export type UserStatus = "invited" | "active" | "disabled";

/**
 * 管理者が状態を指定したときの遷移先。変わらないときは今の状態、定義していない遷移は undefined。
 * - 有効にする: 無効 → パスワードを設定済みなら active、未設定なら invited
 * - 無効にする: invited・active → disabled
 */
export function nextStatus(
  current: string,
  requested: "active" | "disabled",
  hasPassword: boolean,
): UserStatus | undefined {
  if (requested === "disabled") {
    if (current === "invited" || current === "active" || current === "disabled") return "disabled";
    return undefined;
  }
  if (current === "active") return "active";
  if (current === "disabled") return hasPassword ? "active" : "invited";
  // 招待中のユーザーを「有効」にすることはできない（招待の受諾で active になる）
  return undefined;
}
