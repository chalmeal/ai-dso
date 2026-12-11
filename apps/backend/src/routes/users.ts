// ユーザーの API。第 2 段階ではアイコンの取得だけ（ほかは第 3 段階で作る）。
// 設計書: docs/spec/api/users/get-user-avatar.md
import { Hono } from "hono";
import type { AppDependencies, AppEnv } from "../context.js";
import { AppError } from "../errors.js";
import { USER_ID_PATTERN } from "../auth/crypto.js";
import { requireSession } from "../middleware/auth.js";
import { validationError } from "../validation.js";

export function usersRoute(deps: AppDependencies) {
  const { prisma } = deps;
  const route = new Hono<AppEnv>();
  route.use(requireSession(deps));

  // ログイン中のユーザーなら、誰のアイコンでも取得できる（画面の表示に使う）
  route.get("/:userId/avatar", async (c) => {
    const userId = c.req.param("userId");
    if (!USER_ID_PATTERN.test(userId)) {
      throw validationError([{ field: "userId", reason: "invalid_format" }]);
    }
    // 画像の列は既定では読まない設定（ADR-023）のため、ここでだけ明示して読む
    const user = await prisma.user.findFirst({
      where: { userId, deletedAt: null },
      select: { avatarImage: true, avatarContentType: true },
    });
    if (!user?.avatarImage || !user.avatarContentType) throw new AppError("NOT_FOUND");
    return c.body(new Uint8Array(user.avatarImage), 200, {
      "Content-Type": user.avatarContentType,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=300",
    });
  });

  return route;
}
