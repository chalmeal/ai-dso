// 管理者向けのユーザーの返し方（GET /users の要素・GET /users/{userId} など。docs/spec/api/users/list-users.md）。
// 内部の id・パスワードハッシュ・ロックの状態・画像そのものは返さない。

export interface UserRow {
  userId: string;
  name: string;
  email: string;
  role: string;
  status: string;
  isMfaEnabled: boolean;
  avatarContentType: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** 返す列だけを読む（avatar_image・password_hash は読まない） */
export const userRowSelect = {
  id: true,
  userId: true,
  name: true,
  email: true,
  role: true,
  status: true,
  isMfaEnabled: true,
  avatarContentType: true,
  passwordHash: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export function userResponse(user: UserRow) {
  const hasAvatar = user.avatarContentType !== null;
  return {
    id: user.userId,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    isMfaEnabled: user.isMfaEnabled,
    hasAvatar,
    avatarUpdatedAt: hasAvatar ? user.updatedAt.toISOString() : null,
    lastLoginAt: user.lastLoginAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
