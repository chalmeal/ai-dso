// 認証の API の結合テスト（PostgreSQL を使う）。DATABASE_URL・MIGRATION_DATABASE_URL がない環境では実行しない。
// 監査ログはアプリ用の DB ユーザーでは消せない（REVOKE 済み）ため、片付けはマイグレーション用のユーザーで行う。
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { days, minutes, hours } from "../src/auth/constants.js";
import { generateToken, generateUserId, hashToken } from "../src/auth/crypto.js";
import { hashPassword, verifyPassword } from "../src/auth/password.js";
import { LOCK_KEY, MESSAGES, runCleanup } from "../src/batch/cleanup-expired-auth-data.js";
import { createPrismaClient } from "../src/db.js";
import type { MailMessage } from "../src/mail/mailer.js";
import { memoryLogger, testApp, testClock } from "./helpers.js";

const databaseUrl = process.env.DATABASE_URL;
const migrationUrl = process.env.MIGRATION_DATABASE_URL;

const PASSWORD = "test-password-0001-aaaa";
const NEW_PASSWORD = "test-password-0002-bbbb";

describe.skipIf(!databaseUrl || !migrationUrl)("認証 API（結合テスト）", () => {
  const prisma = createPrismaClient(databaseUrl ?? "");
  const admin = createPrismaClient(migrationUrl ?? "");
  let passwordHash: string;

  beforeEach(async () => {
    await admin.$executeRaw`TRUNCATE "audit_logs", "event_logs", "mfa_challenges", "auth_tokens", "sessions", "users" RESTART IDENTITY CASCADE`;
    passwordHash ??= await hashPassword(PASSWORD);
  });

  afterAll(async () => {
    await admin.$executeRaw`TRUNCATE "audit_logs", "event_logs", "mfa_challenges", "auth_tokens", "sessions", "users" RESTART IDENTITY CASCADE`;
    await prisma.$disconnect();
    await admin.$disconnect();
  });

  async function createUser(
    overrides: {
      email?: string;
      name?: string;
      role?: string;
      status?: string;
      isMfaEnabled?: boolean;
      withPassword?: boolean;
    } = {},
  ) {
    const status = overrides.status ?? "active";
    return prisma.user.create({
      data: {
        userId: generateUserId(),
        email: overrides.email ?? "taro@example.com",
        name: overrides.name ?? "山田 太郎",
        role: overrides.role ?? "normal",
        status,
        passwordHash: overrides.withPassword === false ? null : passwordHash,
        isMfaEnabled: overrides.isMfaEnabled ?? false,
      },
    });
  }

  function setup(config: Record<string, string> = {}) {
    const clock = testClock(new Date());
    const ctx = testApp({
      prisma,
      clock,
      config: { MFA_REQUIRED: "false", TRUST_CLIENT_IP_HEADER: "true", ...config },
    });
    const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
      ctx.app.request(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Client-IP": "192.0.2.10", ...headers },
        body: JSON.stringify(body),
      });
    const get = (path: string, token?: string) =>
      ctx.app.request(path, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    return { ...ctx, post, get };
  }

  const codeFrom = (mail: MailMessage | undefined) =>
    /\b(\d{6})\b/.exec(mail?.text ?? "")?.[1] ?? "";
  const tokenFrom = (mail: MailMessage | undefined) =>
    decodeURIComponent(/#token=([^\s]+)/.exec(mail?.text ?? "")?.[1] ?? "");

  async function auditLogs() {
    return prisma.auditLog.findMany({ orderBy: { id: "asc" } });
  }

  describe("ログイン（POST /sessions）", () => {
    it("MFA が不要なら、セッショントークンを返し、監査ログに成功を記録する", async () => {
      await createUser();
      const { post, get } = setup();
      const res = await post("/sessions", { email: " Taro@Example.com ", password: PASSWORD });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { mfaRequired: boolean; sessionToken: string };
      expect(body.mfaRequired).toBe(false);
      expect(body.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

      const session = await prisma.session.findFirstOrThrow();
      expect(session.tokenHash).toBe(hashToken(body.sessionToken));
      expect(session.ipAddress).toBe("192.0.2.10");

      const logs = await auditLogs();
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ action: "login", result: "success" });

      const me = await get("/me", body.sessionToken);
      expect(me.status).toBe(200);
    });

    it("パスワードの誤り・アカウントなし・無効は、同じ 401 を返す", async () => {
      await createUser();
      await createUser({ email: "disabled@example.com", status: "disabled" });
      const { post } = setup();
      const responses = await Promise.all([
        post("/sessions", { email: "taro@example.com", password: "wrong-password-123" }),
        post("/sessions", { email: "nobody@example.com", password: PASSWORD }),
        post("/sessions", { email: "disabled@example.com", password: PASSWORD }),
      ]);
      const bodies = await Promise.all(responses.map((r) => r.json()));
      for (const res of responses) expect(res.status).toBe(401);
      expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);

      const logs = await auditLogs();
      expect(logs.map((l) => l.result)).toEqual(["failure", "failure", "failure"]);
      expect(logs.map((l) => (l.detail as { reason: string }).reason).sort()).toEqual([
        "inactive",
        "invalid_credentials",
        "invalid_credentials",
      ]);
    });

    it("10 回続けて失敗すると 15 分ロックし、正しいパスワードでもログインできない", async () => {
      const user = await createUser();
      const { post, clock } = setup();
      for (let i = 0; i < 10; i += 1) {
        expect(
          (await post("/sessions", { email: user.email, password: "wrong-password-123" })).status,
        ).toBe(401);
      }
      const locked = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(locked.lockedUntil).not.toBeNull();
      expect(locked.failedLoginCount).toBe(0);

      expect((await post("/sessions", { email: user.email, password: PASSWORD })).status).toBe(401);
      const lastLog = (await auditLogs()).at(-1);
      expect(lastLog?.detail).toEqual({ reason: "locked" });

      clock.advance(minutes(15) + 1000);
      expect((await post("/sessions", { email: user.email, password: PASSWORD })).status).toBe(200);
    });

    it("IP アドレスごとに 15 分 50 回を超えると 429 と Retry-After を返す", async () => {
      const { post } = setup();
      for (let i = 0; i < 50; i += 1) {
        await post("/sessions", { email: "nobody@example.com", password: "x" });
      }
      const res = await post("/sessions", { email: "nobody@example.com", password: "x" });
      expect(res.status).toBe(429);
      expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
      // 別の IP アドレスは数えない
      const other = await post(
        "/sessions",
        { email: "nobody@example.com", password: "x" },
        { "X-Client-IP": "192.0.2.11" },
      );
      expect(other.status).toBe(401);
    });
  });

  describe("多要素認証（POST /mfa-verifications・POST /mfa-codes）", () => {
    async function startMfa() {
      const user = await createUser();
      const ctx = setup({ MFA_REQUIRED: "true" });
      const res = await ctx.post("/sessions", { email: user.email, password: PASSWORD });
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        mfaRequired: boolean;
        challengeToken: string;
        maskedEmail: string;
      };
      return { ...ctx, user, body };
    }

    it("MFA が必須なら仮トークンを返し、確認コードをメールで送る。正しいコードでセッションを返す", async () => {
      const { body, mail, post, get } = await startMfa();
      expect(body.mfaRequired).toBe(true);
      expect(body.maskedEmail).toBe("t***@example.com");
      expect(body).not.toHaveProperty("sessionToken");
      expect(await prisma.session.count()).toBe(0);
      expect(mail.sent).toHaveLength(1);
      expect(mail.sent[0]?.to).toBe("taro@example.com");

      const code = codeFrom(mail.sent[0]);
      const challenge = await prisma.mfaChallenge.findFirstOrThrow();
      expect(challenge.codeHmac).not.toContain(code);

      const res = await post("/mfa-verifications", { challengeToken: body.challengeToken, code });
      expect(res.status).toBe(200);
      const { sessionToken } = (await res.json()) as { sessionToken: string };
      expect((await get("/me", sessionToken)).status).toBe(200);

      // 同じ仮トークンは 2 回使えない
      const again = await post("/mfa-verifications", { challengeToken: body.challengeToken, code });
      expect(again.status).toBe(401);
      expect(((await again.json()) as { error: { code: string } }).error.code).toBe(
        "MFA_CHALLENGE_INVALID",
      );
    });

    it("誤ったコードは残り回数を返し、5 回目でチャレンジを無効にする", async () => {
      const { body, mail, post } = await startMfa();
      const code = codeFrom(mail.sent[0]);
      const wrong = code === "000000" ? "111111" : "000000";
      for (let remaining = 4; remaining >= 1; remaining -= 1) {
        const res = await post("/mfa-verifications", {
          challengeToken: body.challengeToken,
          code: wrong,
        });
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: { code: "MFA_CODE_INVALID", details: [{ remainingAttempts: remaining }] },
        });
      }
      const fifth = await post("/mfa-verifications", {
        challengeToken: body.challengeToken,
        code: wrong,
      });
      expect(fifth.status).toBe(401);
      // 無効にしたあとは正しいコードでも通らない
      const correct = await post("/mfa-verifications", {
        challengeToken: body.challengeToken,
        code,
      });
      expect(correct.status).toBe(401);
    });

    it("期限切れのコードは通らない", async () => {
      const { body, mail, post, clock } = await startMfa();
      clock.advance(minutes(10));
      const res = await post("/mfa-verifications", {
        challengeToken: body.challengeToken,
        code: codeFrom(mail.sent[0]),
      });
      expect(res.status).toBe(401);
    });

    it("再送は 60 秒あけ、3 回までにする。再送すると前のコードは使えない", async () => {
      const { body, mail, post, clock } = await startMfa();
      const first = codeFrom(mail.sent[0]);
      const tooSoon = await post("/mfa-codes", { challengeToken: body.challengeToken });
      expect(tooSoon.status).toBe(429);
      expect(tooSoon.headers.get("retry-after")).toBe("60");

      for (let i = 1; i <= 3; i += 1) {
        clock.advance(60_000);
        const res = await post("/mfa-codes", { challengeToken: body.challengeToken });
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ remainingResends: 3 - i });
      }
      clock.advance(60_000);
      const limit = await post("/mfa-codes", { challengeToken: body.challengeToken });
      expect(limit.status).toBe(429);
      expect(((await limit.json()) as { error: { code: string } }).error.code).toBe(
        "MFA_RESEND_LIMIT_EXCEEDED",
      );
      expect(mail.sent).toHaveLength(4);

      const latest = codeFrom(mail.sent.at(-1));
      if (first !== latest) {
        const old = await post("/mfa-verifications", {
          challengeToken: body.challengeToken,
          code: first,
        });
        expect(old.status).toBe(400);
      }
      const ok = await post("/mfa-verifications", {
        challengeToken: body.challengeToken,
        code: latest,
      });
      expect(ok.status).toBe(200);
    });

    it("メールを送れなければ 500 を返し、仮トークンを返さない", async () => {
      const user = await createUser();
      const { post, mail } = setup({ MFA_REQUIRED: "true" });
      mail.state.fail = true;
      const res = await post("/sessions", { email: user.email, password: PASSWORD });
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain("challengeToken");
    });

    it("MFA_REQUIRED=false でも、本人が MFA を有効にしていれば確認コードを求める", async () => {
      const user = await createUser({ isMfaEnabled: true });
      const { post } = setup({ MFA_REQUIRED: "false" });
      const res = await post("/sessions", { email: user.email, password: PASSWORD });
      expect(await res.json()).toMatchObject({ mfaRequired: true });
    });
  });

  describe("セッション", () => {
    async function login() {
      const user = await createUser();
      const ctx = setup();
      const res = await ctx.post("/sessions", { email: user.email, password: PASSWORD });
      const { sessionToken } = (await res.json()) as { sessionToken: string };
      return { ...ctx, user, sessionToken };
    }

    it("トークンがない・形式が違う・知らないトークンは 401", async () => {
      const { get } = setup();
      expect((await get("/me")).status).toBe(401);
      expect((await get("/me", "not a token!")).status).toBe(401);
      expect((await get("/me", generateToken())).status).toBe(401);
    });

    it("GET /me は本人の情報を返し、内部の id・パスワードハッシュを含めない", async () => {
      const { get, sessionToken, user } = await login();
      const res = await get("/me", sessionToken);
      const text = await res.text();
      const body = JSON.parse(text) as Record<string, unknown>;
      expect(body).toMatchObject({
        id: user.userId,
        email: user.email,
        role: "normal",
        mfaRequired: false,
        hasAvatar: false,
        previousLoginAt: null,
      });
      expect(text).not.toContain("argon2");
      expect(text).not.toContain("passwordHash");
    });

    it("2 回目のログインでは、前回のログイン日時を返す", async () => {
      const { post, get, user, clock } = await login();
      clock.advance(minutes(5));
      const res = await post("/sessions", { email: user.email, password: PASSWORD });
      const { sessionToken } = (await res.json()) as { sessionToken: string };
      const me = (await (await get("/me", sessionToken)).json()) as {
        previousLoginAt: string | null;
      };
      expect(me.previousLoginAt).not.toBeNull();
    });

    it("操作がないまま 30 分たつと無効になる。操作すれば延びる", async () => {
      const { get, sessionToken, clock } = await login();
      clock.advance(minutes(29));
      expect((await get("/me", sessionToken)).status).toBe(200);
      clock.advance(minutes(29));
      expect((await get("/me", sessionToken)).status).toBe(200);
      clock.advance(minutes(30));
      expect((await get("/me", sessionToken)).status).toBe(401);
    });

    it("操作を続けても、ログインから 12 時間たつと無効になる", async () => {
      const { get, sessionToken, clock } = await login();
      for (let elapsed = 0; elapsed < hours(12) - minutes(20); elapsed += minutes(20)) {
        clock.advance(minutes(20));
        expect((await get("/me", sessionToken)).status).toBe(200);
      }
      clock.advance(minutes(20));
      expect((await get("/me", sessionToken)).status).toBe(401);
    });

    it("ログアウトするとトークンは使えなくなり、監査ログに記録する", async () => {
      const { app, get, sessionToken } = await login();
      const res = await app.request("/sessions/current", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      expect(res.status).toBe(204);
      expect((await get("/me", sessionToken)).status).toBe(401);
      expect((await auditLogs()).at(-1)).toMatchObject({ action: "logout", result: "success" });
    });

    it("ユーザーを無効にすると、そのユーザーのセッションは使えない", async () => {
      const { get, sessionToken, user } = await login();
      await prisma.user.update({ where: { id: user.id }, data: { status: "disabled" } });
      expect((await get("/me", sessionToken)).status).toBe(401);
    });
  });

  describe("パスワード再発行（POST /password-reset-requests・POST /password-resets）", () => {
    it("登録の有無にかかわらず 202 を返し、登録があるときだけメールを送る", async () => {
      await createUser();
      const { post, mail } = setup();
      expect((await post("/password-reset-requests", { email: "taro@example.com" })).status).toBe(
        202,
      );
      expect((await post("/password-reset-requests", { email: "nobody@example.com" })).status).toBe(
        202,
      );
      await new Promise((resolve) => setImmediate(resolve));
      expect(mail.sent).toHaveLength(1);
      expect(mail.sent[0]?.text).toContain("https://app.example/password/reset#token=");
      const logs = await auditLogs();
      expect(logs.map((l) => l.detail)).toEqual([null, { reason: "user_not_found" }]);
    });

    it("同じメールアドレスへのメールは 1 時間に 3 通まで（4 回目も 202）", async () => {
      await createUser();
      const { post, mail } = setup();
      for (let i = 0; i < 4; i += 1) {
        expect((await post("/password-reset-requests", { email: "taro@example.com" })).status).toBe(
          202,
        );
      }
      await new Promise((resolve) => setImmediate(resolve));
      expect(mail.sent).toHaveLength(3);
    });

    it("トークンでパスワードを再設定すると、既存のセッションを無効にし、トークンは 1 回しか使えない", async () => {
      const user = await createUser();
      const { post, get, mail } = setup();
      const login = await post("/sessions", { email: user.email, password: PASSWORD });
      const { sessionToken } = (await login.json()) as { sessionToken: string };

      await post("/password-reset-requests", { email: user.email });
      await new Promise((resolve) => setImmediate(resolve));
      const token = tokenFrom(mail.sent[0]);

      const res = await post("/password-resets", { token, newPassword: NEW_PASSWORD });
      expect(res.status).toBe(200);
      expect((await get("/me", sessionToken)).status).toBe(401);

      const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(await verifyPassword(updated.passwordHash ?? "", NEW_PASSWORD)).toBe(true);

      const again = await post("/password-resets", { token, newPassword: "another-long-pass-99" });
      expect(again.status).toBe(400);
      expect(((await again.json()) as { error: { code: string } }).error.code).toBe(
        "TOKEN_INVALID",
      );
    });

    it("期限切れのトークンは TOKEN_INVALID", async () => {
      const user = await createUser();
      const { post, mail, clock } = setup();
      await post("/password-reset-requests", { email: user.email });
      await new Promise((resolve) => setImmediate(resolve));
      clock.advance(minutes(30));
      const res = await post("/password-resets", {
        token: tokenFrom(mail.sent[0]),
        newPassword: NEW_PASSWORD,
      });
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("TOKEN_INVALID");
    });

    it("方針に合わないパスワードは VALIDATION_ERROR で、トークンは使用済みにしない", async () => {
      const user = await createUser();
      const { post, mail } = setup();
      await post("/password-reset-requests", { email: user.email });
      await new Promise((resolve) => setImmediate(resolve));
      const token = tokenFrom(mail.sent[0]);

      const short = await post("/password-resets", { token, newPassword: "short" });
      expect(short.status).toBe(400);
      expect(await short.json()).toMatchObject({
        error: {
          code: "VALIDATION_ERROR",
          details: [{ field: "newPassword", reason: "too_short" }],
        },
      });
      expect((await post("/password-resets", { token, newPassword: NEW_PASSWORD })).status).toBe(
        200,
      );
    });
  });

  describe("招待の受諾（POST /invitation-acceptances）", () => {
    async function invite() {
      const user = await createUser({
        email: "new@example.com",
        status: "invited",
        withPassword: false,
      });
      const token = generateToken();
      await prisma.authToken.create({
        data: {
          userId: user.id,
          purpose: "invitation",
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + hours(72)),
        },
      });
      return { user, token };
    }

    it("パスワードを設定すると active になり、ログインできる", async () => {
      const { user, token } = await invite();
      const { post } = setup();
      const res = await post("/invitation-acceptances", {
        token,
        email: " New@Example.com ",
        password: NEW_PASSWORD,
      });
      expect(res.status).toBe(200);
      const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(updated.status).toBe("active");
      expect((await post("/sessions", { email: user.email, password: NEW_PASSWORD })).status).toBe(
        200,
      );
      expect((await auditLogs()).map((l) => l.action)).toEqual(["invitation_acceptance", "login"]);
    });

    it("再発行のトークンでは受諾できない（用途が違う）", async () => {
      const user = await createUser();
      const token = generateToken();
      await prisma.authToken.create({
        data: {
          userId: user.id,
          purpose: "password_reset",
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + minutes(30)),
        },
      });
      const { post } = setup();
      const res = await post("/invitation-acceptances", {
        token,
        email: user.email,
        password: NEW_PASSWORD,
      });
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("TOKEN_INVALID");
    });

    it("メールアドレスを含むパスワードは contains_user_info", async () => {
      const { token } = await invite();
      const { post } = setup();
      const res = await post("/invitation-acceptances", {
        token,
        email: "new@example.com",
        password: "new@example.com-2026",
      });
      expect(await res.json()).toMatchObject({
        error: { details: [{ field: "password", reason: "contains_user_info" }] },
      });
    });

    it("メールアドレスが招待されたものと違えば設定せず、トークンは使用済みにしない", async () => {
      const { user, token } = await invite();
      const { post } = setup();
      const res = await post("/invitation-acceptances", {
        token,
        email: "other@example.com",
        password: NEW_PASSWORD,
      });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: {
          code: "VALIDATION_ERROR",
          details: [{ field: "email", reason: "email_mismatch" }],
        },
      });
      const unchanged = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(unchanged.status).toBe("invited");
      expect(unchanged.passwordHash).toBeNull();
      const logs = await auditLogs();
      expect(logs.at(-1)).toMatchObject({
        action: "invitation_acceptance",
        result: "failure",
        detail: { reason: "email_mismatch" },
      });
      // 入力されたメールアドレスは監査ログに残さない
      expect(JSON.stringify(logs.map((l) => l.detail))).not.toContain("other@example.com");

      // 正しいメールアドレスで入力し直せる
      const retry = await post("/invitation-acceptances", {
        token,
        email: user.email,
        password: NEW_PASSWORD,
      });
      expect(retry.status).toBe(200);
    });

    it("メールアドレスがない・形式が違うときは VALIDATION_ERROR", async () => {
      const { token } = await invite();
      const { post } = setup();
      for (const body of [
        { token, password: NEW_PASSWORD },
        { token, email: "not-an-email", password: NEW_PASSWORD },
      ]) {
        const res = await post("/invitation-acceptances", body);
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: { code: "VALIDATION_ERROR", details: [{ field: "email" }] },
        });
      }
    });

    it("トークンが使えないときは、メールアドレスより先に TOKEN_INVALID を返す", async () => {
      const { post } = setup();
      const res = await post("/invitation-acceptances", {
        token: generateToken(),
        email: "new@example.com",
        password: NEW_PASSWORD,
      });
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("TOKEN_INVALID");
    });
  });

  describe("監査ログ", () => {
    it("パスワード・トークン・確認コードを記録しない", async () => {
      const user = await createUser();
      const { post, mail } = setup({ MFA_REQUIRED: "true" });
      const login = await post("/sessions", { email: user.email, password: PASSWORD });
      const { challengeToken } = (await login.json()) as { challengeToken: string };
      const code = codeFrom(mail.sent[0]);
      await post("/mfa-verifications", {
        challengeToken,
        code: code === "000000" ? "111111" : "000000",
      });
      const verified = await post("/mfa-verifications", { challengeToken, code });
      const { sessionToken } = (await verified.json()) as { sessionToken: string };
      await post("/password-reset-requests", { email: user.email });
      await new Promise((resolve) => setImmediate(resolve));
      const resetToken = tokenFrom(mail.sent.at(-1));
      await post("/password-resets", { token: resetToken, newPassword: NEW_PASSWORD });

      const dump = JSON.stringify(await auditLogs(), (_k, v: unknown) =>
        typeof v === "bigint" ? v.toString() : v,
      );
      for (const secret of [
        PASSWORD,
        NEW_PASSWORD,
        challengeToken,
        sessionToken,
        resetToken,
        passwordHash,
      ]) {
        expect(dump).not.toContain(secret);
      }
      expect(dump).not.toContain(`"${code}"`);
    });

    it("アプリ用の DB ユーザーは監査ログを更新・削除できない", async () => {
      await prisma.auditLog.create({ data: { action: "login", result: "failure" } });
      await expect(
        prisma.$executeRaw`UPDATE "audit_logs" SET "result" = 'success'`,
      ).rejects.toThrow(/permission denied/i);
      await expect(prisma.$executeRaw`DELETE FROM "audit_logs"`).rejects.toThrow(
        /permission denied/i,
      );
    });
  });

  describe("公開設定（GET /public-settings）", () => {
    it("MFA を必須にするかとパスワードの文字数だけを返す", async () => {
      const { get } = setup({ MFA_REQUIRED: "true" });
      const res = await get("/public-settings");
      expect(await res.json()).toEqual({
        mfaRequired: true,
        passwordMinLength: 12,
        passwordMaxLength: 128,
      });
    });
  });

  describe("本人の設定（/me・GET /users/{userId}/avatar）", () => {
    const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    /** 先頭が PNG のシグネチャで、全体が size バイトの画像（中身は判定しないため、残りはゼロ） */
    const pngOf = (size: number) => {
      const bytes = new Uint8Array(size);
      bytes.set(PNG_SIGNATURE);
      return bytes;
    };
    const errorCode = async (res: Response) =>
      ((await res.json()) as { error: { code: string } }).error.code;

    async function login(email = "taro@example.com", config: Record<string, string> = {}) {
      const user = await prisma.user.findFirst({ where: { email } });
      const created = user ?? (await createUser({ email }));
      const ctx = setup(config);
      const res = await ctx.post("/sessions", { email, password: PASSWORD });
      const { sessionToken } = (await res.json()) as { sessionToken: string };
      const send = (method: string, path: string, body?: unknown, token = sessionToken) =>
        ctx.app.request(path, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Client-IP": "192.0.2.10",
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      const upload = (bytes: Uint8Array, name = "icon.png", type = "image/png") => {
        const form = new FormData();
        form.append("file", new File([bytes], name, { type }));
        return ctx.app.request("/me/avatar", {
          method: "PUT",
          headers: { Authorization: `Bearer ${sessionToken}` },
          body: form,
        });
      };
      return { ...ctx, user: created, sessionToken, send, upload };
    }

    it("PATCH /me は本人の名前だけを変え、メールアドレス・ロールは受け付けない", async () => {
      const other = await createUser({ email: "other@example.com" });
      const { send, user } = await login();
      const res = await send("PATCH", "/me", { name: "  山田 花子  " });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ id: user.userId, name: "山田 花子" });

      expect((await send("PATCH", "/me", { name: "x", role: "admin" })).status).toBe(400);
      expect((await send("PATCH", "/me", { name: "x", email: "x@example.com" })).status).toBe(400);
      expect((await send("PATCH", "/me", { name: "" })).status).toBe(400);
      expect((await send("PATCH", "/me", { name: "a".repeat(51) })).status).toBe(400);
      expect((await send("PATCH", "/me", { name: "a\u0007b" })).status).toBe(400);

      const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(saved).toMatchObject({ name: "山田 花子", role: "normal", email: user.email });
      const untouched = await prisma.user.findUniqueOrThrow({ where: { id: other.id } });
      expect(untouched.name).toBe("山田 太郎");
      const logs = (await auditLogs()).filter((l) => l.action === "profile_update");
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ result: "success", actorUserId: user.id });
    });

    it("アイコンを登録・取得・削除でき、ほかの利用者もアイコンを取得できる", async () => {
      const { upload, send, user } = await login();
      const viewer = await login("viewer@example.com");
      const image = pngOf(100);

      const res = await upload(image);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { hasAvatar: boolean; avatarUpdatedAt: string };
      expect(body.hasAvatar).toBe(true);
      expect((await (await send("GET", "/me")).json()) as object).toMatchObject({
        hasAvatar: true,
        avatarUpdatedAt: body.avatarUpdatedAt,
      });

      const got = await viewer.send("GET", `/users/${user.userId}/avatar`);
      expect(got.status).toBe(200);
      expect(got.headers.get("Content-Type")).toBe("image/png");
      expect(got.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(got.headers.get("Cache-Control")).toBe("private, max-age=300");
      expect(new Uint8Array(await got.arrayBuffer())).toEqual(image);

      // ログインしていない・形式が違う・存在しない
      expect((await viewer.get(`/users/${user.userId}/avatar`)).status).toBe(401);
      expect((await viewer.send("GET", "/users/not-an-id/avatar")).status).toBe(400);
      expect((await viewer.send("GET", `/users/${generateUserId()}/avatar`)).status).toBe(404);

      expect((await send("DELETE", "/me/avatar")).status).toBe(204);
      expect((await viewer.send("GET", `/users/${user.userId}/avatar`)).status).toBe(404);
      // 登録がなくても 204（何もしない）
      expect((await send("DELETE", "/me/avatar")).status).toBe(204);

      const actions = (await auditLogs()).map((l) => l.action);
      expect(actions.filter((a) => a === "avatar_update")).toHaveLength(1);
      expect(actions.filter((a) => a === "avatar_deletion")).toHaveLength(1);
    });

    it("アイコンは先頭のバイトで判定し、SVG・偽装したファイル・空のファイルを受け付けない", async () => {
      const { upload } = await login();
      const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
      const spoofed = new TextEncoder().encode("<html><script>alert(1)</script></html>");
      for (const res of [
        await upload(svg, "icon.svg", "image/svg+xml"),
        await upload(spoofed, "icon.png", "image/png"),
      ]) {
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
          error: {
            code: "VALIDATION_ERROR",
            details: [{ field: "file", reason: "unsupported_type" }],
          },
        });
      }
      const empty = await upload(new Uint8Array(0));
      expect(empty.status).toBe(400);

      const jpeg = new Uint8Array(64);
      jpeg.set([0xff, 0xd8, 0xff]);
      const webp = new Uint8Array(64);
      webp.set(new TextEncoder().encode("RIFF\0\0\0\0WEBP"));
      expect((await upload(jpeg, "a.bin", "application/octet-stream")).status).toBe(200);
      expect((await upload(webp, "a.bin", "application/octet-stream")).status).toBe(200);
      const saved = await prisma.user.findFirstOrThrow({ select: { avatarContentType: true } });
      expect(saved.avatarContentType).toBe("image/webp");
    });

    it("アイコンは 1MB まで。超えると 413。ほかの API のボディの上限は 64KB のまま", async () => {
      const { upload, send } = await login();
      expect((await upload(pngOf(1024 * 1024))).status).toBe(200);
      const over = await upload(pngOf(1024 * 1024 + 1));
      expect(over.status).toBe(413);
      expect(await errorCode(over)).toBe("PAYLOAD_TOO_LARGE");
      expect((await upload(pngOf(2 * 1024 * 1024))).status).toBe(413);

      const big = await send("PATCH", "/me", { name: "a", pad: "x".repeat(70 * 1024) });
      expect(big.status).toBe(413);
    });

    it("パスワードを変えると、今のセッションは残り、ほかのセッションは無効になる", async () => {
      const first = await login();
      const second = await login();
      const res = await second.send("PUT", "/me/password", {
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      });
      expect(res.status).toBe(200);
      expect((await second.send("GET", "/me")).status).toBe(200);
      expect((await first.send("GET", "/me")).status).toBe(401);

      const saved = await prisma.user.findUniqueOrThrow({ where: { id: first.user.id } });
      expect(await verifyPassword(saved.passwordHash ?? "", NEW_PASSWORD)).toBe(true);
      expect(saved.passwordChangedAt).not.toBeNull();
      expect(
        (await second.post("/sessions", { email: saved.email, password: PASSWORD })).status,
      ).toBe(401);

      const logs = (await auditLogs()).filter((l) => l.action === "password_change");
      expect(logs).toHaveLength(1);
      expect(logs[0]).toMatchObject({ result: "success" });
      const dump = JSON.stringify(await auditLogs(), (_k, v: unknown) =>
        typeof v === "bigint" ? v.toString() : v,
      );
      expect(dump).not.toContain(NEW_PASSWORD);
      expect(dump).not.toContain(PASSWORD);
    });

    it("現在のパスワードの誤り・方針に合わない・同じパスワードは 400 で、パスワードは変わらない", async () => {
      const { send, user } = await login();
      const wrong = await send("PUT", "/me/password", {
        currentPassword: "wrong-password-123",
        newPassword: NEW_PASSWORD,
      });
      expect(wrong.status).toBe(400);
      expect(await errorCode(wrong)).toBe("CURRENT_PASSWORD_INCORRECT");

      const short = await send("PUT", "/me/password", {
        currentPassword: PASSWORD,
        newPassword: "short",
      });
      expect(short.status).toBe(400);
      expect(await short.json()).toMatchObject({
        error: { code: "VALIDATION_ERROR", details: [{ field: "newPassword" }] },
      });
      const same = await send("PUT", "/me/password", {
        currentPassword: PASSWORD,
        newPassword: PASSWORD,
      });
      expect(await same.json()).toMatchObject({
        error: { details: [{ field: "newPassword", reason: "same_as_current" }] },
      });

      const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(await verifyPassword(saved.passwordHash ?? "", PASSWORD)).toBe(true);
      const failures = (await auditLogs()).filter((l) => l.action === "password_change");
      expect(failures).toHaveLength(1);
      expect(failures[0]).toMatchObject({
        result: "failure",
        detail: { reason: "current_password_incorrect" },
      });
    });

    it("現在のパスワードの誤りは、パスワードの変更と MFA の無効化を合わせて 5 回までで、超えると 429", async () => {
      const { send } = await login();
      await prisma.user.updateMany({ data: { isMfaEnabled: true } });
      for (let i = 0; i < 3; i += 1) {
        const res = await send("PUT", "/me/password", {
          currentPassword: "wrong-password-123",
          newPassword: NEW_PASSWORD,
        });
        expect(res.status).toBe(400);
      }
      for (let i = 0; i < 2; i += 1) {
        const res = await send("PUT", "/me/mfa", {
          enabled: false,
          currentPassword: "wrong-password-123",
        });
        expect(res.status).toBe(400);
      }
      const limited = await send("PUT", "/me/password", {
        currentPassword: PASSWORD,
        newPassword: NEW_PASSWORD,
      });
      expect(limited.status).toBe(429);
      expect(limited.headers.get("Retry-After")).not.toBeNull();
      expect(
        (await send("PUT", "/me/mfa", { enabled: false, currentPassword: PASSWORD })).status,
      ).toBe(429);
    });

    it("確認コードで MFA を有効にし、現在のパスワードで無効にする", async () => {
      const { send, mail, user } = await login();
      const sent = await send("POST", "/me/mfa-codes");
      expect(sent.status).toBe(200);
      expect(await sent.json()).toMatchObject({ remainingResends: 3 });
      expect(mail.sent).toHaveLength(1);
      expect(mail.sent[0]?.to).toBe(user.email);
      const code = codeFrom(mail.sent[0]);

      // 60 秒たたないうちの再送は 429
      expect((await send("POST", "/me/mfa-codes")).status).toBe(429);

      const wrongCode = code === "000000" ? "111111" : "000000";
      const wrong = await send("PUT", "/me/mfa", { enabled: true, code: wrongCode });
      expect(wrong.status).toBe(400);
      expect(await wrong.json()).toMatchObject({
        error: { code: "MFA_CODE_INVALID", details: [{ remainingAttempts: 4 }] },
      });

      const enabled = await send("PUT", "/me/mfa", { enabled: true, code });
      expect(enabled.status).toBe(200);
      expect(await enabled.json()).toMatchObject({ isMfaEnabled: true });
      // 有効なら、確認コードの送信・有効化は 409
      expect((await send("POST", "/me/mfa-codes")).status).toBe(409);
      expect((await send("PUT", "/me/mfa", { enabled: true, code })).status).toBe(409);

      const wrongPassword = await send("PUT", "/me/mfa", {
        enabled: false,
        currentPassword: "wrong-password-123",
      });
      expect(await errorCode(wrongPassword)).toBe("CURRENT_PASSWORD_INCORRECT");
      const disabled = await send("PUT", "/me/mfa", { enabled: false, currentPassword: PASSWORD });
      expect(disabled.status).toBe(200);
      expect(await disabled.json()).toMatchObject({ isMfaEnabled: false });

      const logs = (await auditLogs())
        .filter((l) => l.action === "mfa_enable" || l.action === "mfa_disable")
        .map((l) => `${l.action}:${l.result}`);
      expect(logs).toEqual([
        "mfa_enable:failure",
        "mfa_enable:success",
        "mfa_disable:failure",
        "mfa_disable:success",
      ]);
      expect(JSON.stringify((await auditLogs()).map((l) => l.detail))).not.toContain(code);
    });

    it("確認コードは発行したセッションでしか使えない", async () => {
      const first = await login();
      const second = await login();
      await first.send("POST", "/me/mfa-codes");
      const code = codeFrom(first.mail.sent[0]);
      const res = await second.send("PUT", "/me/mfa", { enabled: true, code });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({
        error: { code: "MFA_CODE_INVALID", details: [{ remainingAttempts: 0 }] },
      });
      const saved = await prisma.user.findUniqueOrThrow({ where: { id: first.user.id } });
      expect(saved.isMfaEnabled).toBe(false);
    });

    it("MFA が必須の設定では、MFA の有効・無効を変えられない（409）", async () => {
      const { sessionToken, user } = await login();
      await prisma.user.update({ where: { id: user.id }, data: { isMfaEnabled: true } });
      const locked = setup({ MFA_REQUIRED: "true" });
      const send = (method: string, path: string, body?: unknown) =>
        locked.app.request(path, {
          method,
          headers: { Authorization: `Bearer ${sessionToken}`, "Content-Type": "application/json" },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      const me = await send("GET", "/me");
      expect(await me.json()).toMatchObject({ mfaRequired: true, isMfaEnabled: true });
      for (const res of [
        await send("POST", "/me/mfa-codes"),
        await send("PUT", "/me/mfa", { enabled: false, currentPassword: PASSWORD }),
      ]) {
        expect(res.status).toBe(409);
        expect(await errorCode(res)).toBe("MFA_SETTING_LOCKED");
      }
      const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      expect(saved.isMfaEnabled).toBe(true);
    });
  });

  describe("管理者設定（/users・/audit-logs・/event-logs）", () => {
    const errorCode = async (res: Response) =>
      ((await res.json()) as { error: { code: string } }).error.code;

    interface UserBody {
      id: string;
      name: string;
      email: string;
      role: string;
      status: string;
    }

    /** 管理者（または一般利用者）でログインし、API を呼ぶ関数を返す */
    async function loginAs(role: "admin" | "normal" = "admin", email = "admin@example.com") {
      const user = await createUser({
        email,
        role,
        name: role === "admin" ? "管理 花子" : "一般 次郎",
      });
      const ctx = setup();
      const res = await ctx.post("/sessions", { email, password: PASSWORD });
      const { sessionToken } = (await res.json()) as { sessionToken: string };
      ctx.mail.sent.length = 0;
      const send = (method: string, path: string, body?: unknown) =>
        ctx.app.request(path, {
          method,
          headers: {
            Authorization: `Bearer ${sessionToken}`,
            "Content-Type": "application/json",
            "X-Client-IP": "192.0.2.10",
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
      return { ...ctx, user, sessionToken, send };
    }

    describe("ユーザーの登録（POST /users）", () => {
      it("招待中のユーザーを作り、招待メールを送り、監査ログに記録する", async () => {
        const { send, mail } = await loginAs();
        const res = await send("POST", "/users", {
          name: " 佐藤 一郎 ",
          email: " Ichiro@Example.com ",
          role: "normal",
        });
        expect(res.status).toBe(201);
        const body = (await res.json()) as { user: UserBody; invitationEmailSent: boolean };
        expect(body.invitationEmailSent).toBe(true);
        expect(body.user).toMatchObject({
          name: "佐藤 一郎",
          email: "ichiro@example.com",
          role: "normal",
          status: "invited",
        });
        expect(body.user).not.toHaveProperty("passwordHash");
        expect(mail.sent).toHaveLength(1);
        expect(mail.sent[0]?.to).toBe("ichiro@example.com");
        expect(tokenFrom(mail.sent[0])).not.toBe("");

        const created = await prisma.user.findFirstOrThrow({ where: { userId: body.user.id } });
        expect(created.passwordHash).toBeNull();
        const tokens = await prisma.authToken.findMany({ where: { userId: created.id } });
        expect(tokens.map((t) => t.purpose)).toEqual(["invitation"]);

        const log = (await auditLogs()).at(-1);
        expect(log).toMatchObject({
          action: "user_creation",
          result: "success",
          targetType: "user",
          targetId: body.user.id,
          detail: { role: "normal" },
        });
      });

      it("使われているメールアドレスは 409、入力の誤りは 400", async () => {
        const { send } = await loginAs();
        await createUser({ email: "taken@example.com" });
        const dup = await send("POST", "/users", {
          name: "重複",
          email: "TAKEN@example.com",
          role: "normal",
        });
        expect(dup.status).toBe(409);
        expect(await errorCode(dup)).toBe("EMAIL_ALREADY_USED");
        for (const body of [
          { name: "", email: "a@example.com", role: "normal" },
          { name: "x".repeat(51), email: "a@example.com", role: "normal" },
          { name: "名前", email: "not-an-email", role: "normal" },
          { name: "名前", email: "a@example.com", role: "owner" },
          { name: "名前", email: "a@example.com", role: "normal", status: "active" },
        ]) {
          expect((await send("POST", "/users", body)).status).toBe(400);
        }
      });

      it("招待メールを送れなくても登録し、invitationEmailSent を false で返す", async () => {
        const { send, mail } = await loginAs();
        mail.state.fail = true;
        const res = await send("POST", "/users", {
          name: "佐藤 一郎",
          email: "ichiro@example.com",
          role: "admin",
        });
        expect(res.status).toBe(201);
        expect(await res.json()).toMatchObject({ invitationEmailSent: false });
        expect(await prisma.user.count({ where: { email: "ichiro@example.com" } })).toBe(1);
      });
    });

    describe("CSV での登録（POST /user-import-validations・POST /user-imports）", () => {
      const rows = [
        { line: 2, name: " 佐藤 花子 ", email: " Hanako@Example.com ", role: "normal" },
        { line: 3, name: "鈴木 一郎", email: "ichiro@example.com", role: "admin" },
      ];
      const detailsOf = async (res: Response) =>
        ((await res.json()) as { error: { code: string; details: unknown[] } }).error;

      it("確認の API は件数を返し、何も登録しない", async () => {
        const { send, mail } = await loginAs();
        const before = await auditLogs();
        const res = await send("POST", "/user-import-validations", { rows });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ count: 2 });
        expect(await prisma.user.count()).toBe(1);
        expect(mail.sent).toHaveLength(0);
        expect(await auditLogs()).toHaveLength(before.length);
      });

      it("全員を招待中で登録し、1 人ずつ招待メールを送り、監査ログに source: csv を記録する", async () => {
        const { send, mail } = await loginAs();
        const res = await send("POST", "/user-imports", { rows });
        expect(res.status).toBe(201);
        const body = (await res.json()) as {
          users: UserBody[];
          invitationFailures: unknown[];
        };
        expect(body.invitationFailures).toEqual([]);
        expect(body.users).toMatchObject([
          { name: "佐藤 花子", email: "hanako@example.com", role: "normal", status: "invited" },
          { name: "鈴木 一郎", email: "ichiro@example.com", role: "admin", status: "invited" },
        ]);
        expect(mail.sent.map((m) => m.to)).toEqual(["hanako@example.com", "ichiro@example.com"]);
        expect(mail.sent.every((m) => tokenFrom(m) !== "")).toBe(true);

        const logs = (await auditLogs()).filter((log) => log.action === "user_creation");
        expect(logs).toMatchObject([
          {
            result: "success",
            targetId: body.users[0]?.id,
            detail: { role: "normal", source: "csv" },
          },
          {
            result: "success",
            targetId: body.users[1]?.id,
            detail: { role: "admin", source: "csv" },
          },
        ]);
        const tokens = await prisma.authToken.count({ where: { purpose: "invitation" } });
        expect(tokens).toBe(2);
      });

      it("行の誤りは、行番号・項目・理由をまとめて返し、1 件も登録しない", async () => {
        const { send, mail } = await loginAs();
        await createUser({ email: "taken@example.com" });
        const bad = [
          { line: 2, name: "", email: "ok1@example.com", role: "normal" },
          { line: 3, name: "x".repeat(51), email: "not-an-email", role: "owner" },
          { line: 4, name: "重複 一", email: "dup@example.com", role: "normal" },
          { line: 5, name: "重複 二", email: "DUP@example.com", role: "normal" },
          { line: 6, name: "使用済み", email: "Taken@example.com", role: "admin" },
          { line: 7, name: "正しい 行", email: "ok2@example.com", role: "normal" },
        ];
        const expected = [
          { line: 2, field: "name", reason: "invalid" },
          { line: 3, field: "name", reason: "invalid" },
          { line: 3, field: "email", reason: "invalid" },
          { line: 3, field: "role", reason: "invalid" },
          { line: 4, field: "email", reason: "duplicate_in_file" },
          { line: 5, field: "email", reason: "duplicate_in_file" },
          { line: 6, field: "email", reason: "already_used" },
        ];
        for (const path of ["/user-import-validations", "/user-imports"]) {
          const res = await send("POST", path, { rows: bad });
          expect(res.status).toBe(400);
          const error = await detailsOf(res);
          expect(error.code).toBe("VALIDATION_ERROR");
          expect(error.details).toEqual(expected);
        }
        expect(await prisma.user.count()).toBe(2);
        expect(mail.sent).toHaveLength(0);
        expect((await auditLogs()).some((log) => log.action === "user_creation")).toBe(false);
      });

      it("ボディの形が正しくない（0 件・101 件・項目の誤り）ときは field: rows の 400", async () => {
        const { send } = await loginAs();
        const many = Array.from({ length: 101 }, (_, i) => ({
          line: i + 2,
          name: `利用者 ${i}`,
          email: `user${i}@example.com`,
          role: "normal",
        }));
        for (const body of [
          { rows: [] },
          { rows: many },
          { rows: [{ ...rows[0], extra: "x" }] },
          { rows: [{ line: 1, name: "a", email: "a@example.com", role: "normal" }] },
          { rows: [{ line: 2, name: 1, email: "a@example.com", role: "normal" }] },
          {},
        ]) {
          for (const path of ["/user-import-validations", "/user-imports"]) {
            const res = await send("POST", path, body);
            expect(res.status).toBe(400);
            expect((await detailsOf(res)).details).toEqual([{ field: "rows", reason: "invalid" }]);
          }
        }
        expect(await prisma.user.count()).toBe(1);
      });

      it("100 件まで登録できる", async () => {
        const { send, mail } = await loginAs();
        const hundred = Array.from({ length: 100 }, (_, i) => ({
          line: i + 2,
          name: `利用者 ${i}`,
          email: `user${i}@example.com`,
          role: "normal",
        }));
        const res = await send("POST", "/user-imports", { rows: hundred });
        expect(res.status).toBe(201);
        expect(await prisma.user.count({ where: { status: "invited" } })).toBe(100);
        expect(mail.sent).toHaveLength(100);
      });

      it("招待メールを送れなくても登録し、送れなかった人を返す", async () => {
        const { send, mail } = await loginAs();
        mail.state.fail = true;
        const res = await send("POST", "/user-imports", { rows });
        expect(res.status).toBe(201);
        const body = (await res.json()) as {
          users: UserBody[];
          invitationFailures: { line: number; id: string; email: string }[];
        };
        expect(body.invitationFailures).toEqual([
          { line: 2, id: body.users[0]?.id, email: "hanako@example.com" },
          { line: 3, id: body.users[1]?.id, email: "ichiro@example.com" },
        ]);
        expect(await prisma.user.count({ where: { status: "invited" } })).toBe(2);
      });
    });

    describe("認可", () => {
      it("一般利用者は管理者の API を使えない（403）。未ログインは 401", async () => {
        const { send } = await loginAs("normal", "normal@example.com");
        const other = await createUser({ email: "other@example.com" });
        for (const res of [
          await send("GET", "/users"),
          await send("POST", "/users", { name: "x", email: "x@example.com", role: "admin" }),
          await send("POST", "/user-import-validations", { rows: [] }),
          await send("POST", "/user-imports", {
            rows: [{ line: 2, name: "x", email: "x@example.com", role: "admin" }],
          }),
          await send("GET", `/users/${other.userId}`),
          await send("PATCH", `/users/${other.userId}`, { role: "admin" }),
          await send("POST", `/users/${other.userId}/invitations`),
          await send("GET", "/audit-logs"),
          await send("GET", "/event-logs"),
        ]) {
          expect(res.status).toBe(403);
          expect(await errorCode(res)).toBe("PERMISSION_DENIED");
        }
        const saved = await prisma.user.findUniqueOrThrow({ where: { id: other.id } });
        expect(saved.role).toBe("normal");

        const { get, post } = setup();
        expect((await get("/users")).status).toBe(401);
        expect((await get("/audit-logs")).status).toBe(401);
        expect((await post("/user-imports", { rows: [] })).status).toBe(401);
      });
    });

    describe("ユーザーの一覧（GET /users）", () => {
      it("名前・メールアドレスの部分一致、ロール・状態で絞り込み、ページングする", async () => {
        const { send } = await loginAs();
        await createUser({ email: "suzuki@example.com", name: "鈴木 一郎" });
        await createUser({ email: "tanaka@example.com", name: "田中 二郎", status: "disabled" });
        await createUser({ email: "100%_user@example.com", name: "記号 太郎" });

        const all = (await (await send("GET", "/users?perPage=2")).json()) as {
          items: UserBody[];
          totalCount: number;
          page: number;
          perPage: number;
        };
        expect(all).toMatchObject({ totalCount: 4, page: 1, perPage: 2 });
        expect(all.items).toHaveLength(2);

        const byName = (await (await send("GET", "/users?q=%E9%88%B4%E6%9C%A8")).json()) as {
          items: UserBody[];
        };
        expect(byName.items.map((u) => u.email)).toEqual(["suzuki@example.com"]);

        const byStatus = (await (await send("GET", "/users?status=disabled")).json()) as {
          items: UserBody[];
        };
        expect(byStatus.items.map((u) => u.email)).toEqual(["tanaka@example.com"]);

        const byRole = (await (await send("GET", "/users?role=admin")).json()) as {
          items: UserBody[];
        };
        expect(byRole.items.map((u) => u.email)).toEqual(["admin@example.com"]);

        // % と _ はワイルドカードではなく文字として扱う
        const percent = (await (await send("GET", "/users?q=%25")).json()) as {
          items: UserBody[];
        };
        expect(percent.items.map((u) => u.email)).toEqual(["100%_user@example.com"]);
        const underscore = (await (await send("GET", "/users?q=0_u")).json()) as {
          items: UserBody[];
        };
        expect(underscore.items).toHaveLength(0);

        const byNameAsc = (await (await send("GET", "/users?sort=name")).json()) as {
          items: UserBody[];
        };
        expect(byNameAsc.items).toHaveLength(4);

        for (const query of ["page=0", "perPage=101", "sort=email", "role=owner", "status=x"]) {
          expect((await send("GET", `/users?${query}`)).status).toBe(400);
        }
      });

      it("ユーザーの詳細を返す。ない・形式が違う ID は 404・400", async () => {
        const { send, user } = await loginAs();
        const res = await send("GET", `/users/${user.userId}`);
        expect(await res.json()).toMatchObject({ id: user.userId, role: "admin" });
        expect((await send("GET", `/users/${generateUserId()}`)).status).toBe(404);
        expect((await send("GET", "/users/INVALID")).status).toBe(400);
      });
    });

    describe("ユーザーの更新（PATCH /users/{userId}）", () => {
      it("ロールを変えるとセッションを失効し、監査ログに変更前後を記録する", async () => {
        const { send } = await loginAs();
        const target = await createUser({ email: "target@example.com" });
        const other = setup();
        const login = await other.post("/sessions", { email: target.email, password: PASSWORD });
        const { sessionToken } = (await login.json()) as { sessionToken: string };

        const res = await send("PATCH", `/users/${target.userId}`, {
          role: "admin",
          name: "新しい名前",
        });
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({
          user: { role: "admin", name: "新しい名前" },
          invitationEmailSent: false,
        });
        expect((await other.get("/me", sessionToken)).status).toBe(401);
        const log = (await auditLogs()).at(-1);
        expect(log).toMatchObject({
          action: "user_update",
          targetId: target.userId,
          detail: {
            changedFields: ["name", "role"],
            before: { role: "normal" },
            after: { role: "admin" },
          },
        });
        // メールアドレス・ユーザー名の値は監査ログに入れない
        expect(JSON.stringify(log?.detail)).not.toContain("新しい名前");
      });

      it("無効にするとセッションと未使用のトークンを無効にし、有効に戻せる", async () => {
        const { send } = await loginAs();
        const target = await createUser({ email: "target@example.com" });
        await prisma.authToken.create({
          data: {
            userId: target.id,
            purpose: "password_reset",
            tokenHash: hashToken(generateToken()),
            expiresAt: new Date(Date.now() + hours(1)),
          },
        });
        const disable = await send("PATCH", `/users/${target.userId}`, { status: "disabled" });
        expect(await disable.json()).toMatchObject({ user: { status: "disabled" } });
        expect(
          await prisma.authToken.count({ where: { userId: target.id, deletedAt: null } }),
        ).toBe(0);
        expect((await auditLogs()).at(-1)?.detail).toMatchObject({
          changedFields: ["status"],
          before: { status: "active" },
          after: { status: "disabled" },
        });

        const enable = await send("PATCH", `/users/${target.userId}`, { status: "active" });
        expect(await enable.json()).toMatchObject({
          user: { status: "active" },
          invitationEmailSent: false,
        });
      });

      it("パスワードのない無効のユーザーを有効に戻すと、招待中にして招待を送り直す", async () => {
        const { send, mail } = await loginAs();
        const target = await createUser({
          email: "target@example.com",
          status: "disabled",
          withPassword: false,
        });
        const res = await send("PATCH", `/users/${target.userId}`, { status: "active" });
        expect(await res.json()).toMatchObject({
          user: { status: "invited" },
          invitationEmailSent: true,
        });
        expect(mail.sent.map((m) => m.to)).toEqual(["target@example.com"]);
      });

      it("招待中のユーザーを有効にはできない（409）", async () => {
        const { send } = await loginAs();
        const target = await createUser({
          email: "target@example.com",
          status: "invited",
          withPassword: false,
        });
        const res = await send("PATCH", `/users/${target.userId}`, { status: "active" });
        expect(res.status).toBe(409);
        expect(await errorCode(res)).toBe("INVALID_STATUS_TRANSITION");
      });

      it("メールアドレスを変えると、元のアドレスに通知し、セッションを失効する", async () => {
        const { send, mail } = await loginAs();
        const target = await createUser({ email: "old@example.com" });
        await createUser({ email: "used@example.com" });

        const dup = await send("PATCH", `/users/${target.userId}`, { email: "used@example.com" });
        expect(dup.status).toBe(409);
        expect(await errorCode(dup)).toBe("EMAIL_ALREADY_USED");

        const res = await send("PATCH", `/users/${target.userId}`, { email: "New@Example.com" });
        expect(await res.json()).toMatchObject({ user: { email: "new@example.com" } });
        expect(mail.sent.map((m) => m.to)).toEqual(["old@example.com"]);
        expect(mail.sent[0]?.text).not.toContain("new@example.com");
        const log = (await auditLogs()).at(-1);
        expect(log?.detail).toEqual({ changedFields: ["email"] });
      });

      it("招待中のユーザーのメールアドレスを変えると、新しいアドレスに招待を送り直す", async () => {
        const { send, mail } = await loginAs();
        const target = await createUser({
          email: "old@example.com",
          status: "invited",
          withPassword: false,
        });
        const res = await send("PATCH", `/users/${target.userId}`, { email: "new@example.com" });
        expect(await res.json()).toMatchObject({ invitationEmailSent: true });
        expect(mail.sent.map((m) => m.to).sort()).toEqual(["new@example.com", "old@example.com"]);
        const tokens = await prisma.authToken.findMany({
          where: { userId: target.id, deletedAt: null },
        });
        expect(tokens).toHaveLength(1);
      });

      it("自分のロールの変更と無効化はできない（409）。名前は変えられる", async () => {
        const { send, user } = await loginAs();
        for (const body of [{ role: "normal" }, { status: "disabled" }]) {
          const res = await send("PATCH", `/users/${user.userId}`, body);
          expect(res.status).toBe(409);
          expect(await errorCode(res)).toBe("SELF_MODIFICATION_FORBIDDEN");
        }
        const res = await send("PATCH", `/users/${user.userId}`, { name: "改名 花子" });
        expect(res.status).toBe(200);
      });

      it("空のボディ・知らない項目は 400", async () => {
        const { send } = await loginAs();
        const target = await createUser({ email: "target@example.com" });
        expect((await send("PATCH", `/users/${target.userId}`, {})).status).toBe(400);
        expect((await send("PATCH", `/users/${target.userId}`, { passwordHash: "x" })).status).toBe(
          400,
        );
        expect((await send("PATCH", `/users/${target.userId}`, { status: "invited" })).status).toBe(
          400,
        );
      });
    });

    describe("招待の再送（POST /users/{userId}/invitations）", () => {
      it("前の招待のトークンを無効にして送り直す。招待中でなければ 409", async () => {
        const { send, mail } = await loginAs();
        const target = await createUser({
          email: "target@example.com",
          status: "invited",
          withPassword: false,
        });
        await send("POST", `/users/${target.userId}/invitations`);
        const res = await send("POST", `/users/${target.userId}/invitations`);
        expect(res.status).toBe(201);
        expect(await res.json()).toMatchObject({ invitationEmailSent: true });
        expect(mail.sent).toHaveLength(2);
        expect(
          await prisma.authToken.count({ where: { userId: target.id, deletedAt: null } }),
        ).toBe(1);
        expect((await auditLogs()).at(-1)).toMatchObject({ action: "invitation_resend" });

        const active = await createUser({ email: "active@example.com" });
        const conflict = await send("POST", `/users/${active.userId}/invitations`);
        expect(conflict.status).toBe(409);
        expect(await errorCode(conflict)).toBe("USER_NOT_INVITED");

        mail.state.fail = true;
        const failed = await send("POST", `/users/${target.userId}/invitations`);
        expect(failed.status).toBe(500);
      });
    });

    describe("監査ログの一覧（GET /audit-logs）", () => {
      it("新しい順に返し、操作者・操作・結果・期間で絞り込む", async () => {
        const { send, user, clock } = await loginAs();
        await send("POST", "/users", {
          name: "佐藤 一郎",
          email: "ichiro@example.com",
          role: "normal",
        });

        // 期間の終了（既定は現在）は含まないため、時計を進めてから取得する
        clock.advance(1000);
        const res = await send("GET", "/audit-logs");
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          items: { id: string; action: string; actor: { id: string; name: string } | null }[];
          totalCount: number;
        };
        expect(body.totalCount).toBe(2);
        expect(body.items.map((i) => i.action)).toEqual(["user_creation", "login"]);
        expect(body.items[0]?.actor).toEqual({
          id: user.userId,
          name: "管理 花子",
          hasAvatar: false,
        });

        const filtered = (await (
          await send("GET", `/audit-logs?actorUserId=${user.userId}&action=login&result=success`)
        ).json()) as { totalCount: number };
        expect(filtered.totalCount).toBe(1);

        const past = new Date(Date.now() - days(30)).toISOString();
        const pastEnd = new Date(Date.now() - days(29)).toISOString();
        const empty = (await (
          await send("GET", `/audit-logs?from=${past}&to=${pastEnd}`)
        ).json()) as { totalCount: number };
        expect(empty.totalCount).toBe(0);
      });

      it("期間が 366 日を超える・終了が開始より前・不明な操作は 400", async () => {
        const { send } = await loginAs();
        const now = Date.now();
        const iso = (ms: number) => new Date(ms).toISOString();
        for (const query of [
          `from=${iso(now - days(367))}&to=${iso(now)}`,
          `from=${iso(now)}&to=${iso(now - 1000)}`,
          "action=drop_table",
          "from=2026-12-01",
          "actorUserId=ABC",
        ]) {
          const res = await send("GET", `/audit-logs?${query}`);
          expect(res.status).toBe(400);
        }
        expect(
          (await send("GET", `/audit-logs?from=${iso(now - days(366))}&to=${iso(now)}`)).status,
        ).toBe(200);
      });
    });

    describe("期限切れの認証データの削除（バッチ）とイベントログ", () => {
      it("保存期間を過ぎた行だけを消し、イベントログに件数を記録する", async () => {
        const user = await createUser();
        const now = new Date();
        const old = new Date(now.getTime() - days(8));
        const recent = new Date(now.getTime() - days(1));
        const session = (expiresAt: Date, deletedAt: Date | null = null) =>
          prisma.session.create({
            data: {
              userId: user.id,
              tokenHash: hashToken(generateToken()),
              expiresAt,
              // 作成日時は期限・削除日時より前にする（チェック制約）
              createdAt: new Date(old.getTime() - hours(12)),
              lastAccessedAt: new Date(old.getTime() - hours(12)),
              deletedAt,
            },
          });
        const expired = await session(old);
        await session(new Date(now.getTime() + hours(1)), old);
        await session(new Date(now.getTime() + hours(1)), recent);
        await session(new Date(now.getTime() + hours(1)));
        await prisma.mfaChallenge.create({
          data: {
            userId: user.id,
            purpose: "login",
            challengeTokenHash: hashToken(generateToken()),
            codeHmac: hashToken("123456"),
            codeExpiresAt: old,
            expiresAt: old,
          },
        });
        for (const data of [
          { expiresAt: old },
          { expiresAt: new Date(now.getTime() + hours(1)), usedAt: old },
          { expiresAt: new Date(now.getTime() + hours(1)), usedAt: recent },
        ]) {
          await prisma.authToken.create({
            data: {
              userId: user.id,
              purpose: "password_reset",
              tokenHash: hashToken(generateToken()),
              createdAt: new Date(old.getTime() - hours(1)),
              ...data,
            },
          });
        }

        const { logger } = memoryLogger();
        const ok = await runCleanup({ prisma, logger, now: () => new Date(), batchSize: 1 });
        expect(ok).toBe(true);
        expect(await prisma.session.count()).toBe(2);
        expect(await prisma.session.findUnique({ where: { id: expired.id } })).toBeNull();
        expect(await prisma.mfaChallenge.count()).toBe(0);
        expect(await prisma.authToken.count()).toBe(1);

        const event = await prisma.eventLog.findFirstOrThrow();
        expect(event).toMatchObject({
          eventType: "batch",
          name: "cleanup-expired-auth-data",
          status: "succeeded",
          message: "セッション 2 件、確認コード 1 件、トークン 2 件を削除しました",
          detail: { sessions: 2, mfaChallenges: 1, authTokens: 2 },
        });
        expect(event.finishedAt).not.toBeNull();

        // イベントログの一覧の API で見られる
        const { send } = await loginAs();
        const res = await send("GET", "/event-logs?eventType=batch&status=succeeded");
        const body = (await res.json()) as {
          items: { id: string; name: string }[];
          totalCount: number;
        };
        expect(body.totalCount).toBe(1);
        expect(body.items[0]).toMatchObject({
          id: event.id.toString(),
          name: "cleanup-expired-auth-data",
        });
        expect((await send("GET", "/event-logs?status=done")).status).toBe(400);
      });

      it("ほかのプロセスが実行中なら、何も消さずに失敗を記録する", async () => {
        const user = await createUser();
        await prisma.mfaChallenge.create({
          data: {
            userId: user.id,
            purpose: "login",
            challengeTokenHash: hashToken(generateToken()),
            codeHmac: hashToken("123456"),
            codeExpiresAt: new Date(Date.now() - days(8)),
            expiresAt: new Date(Date.now() - days(8)),
          },
        });
        const { logger } = memoryLogger();
        let ok = true;
        await admin.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
          ok = await runCleanup({ prisma, logger, now: () => new Date() });
        });
        expect(ok).toBe(false);
        expect(await prisma.mfaChallenge.count()).toBe(1);
        expect(await prisma.eventLog.findFirstOrThrow()).toMatchObject({
          status: "failed",
          message: MESSAGES.locked,
        });
      });

      it("タイムアウトを過ぎたら止めて、失敗を記録する", async () => {
        const { logger } = memoryLogger();
        const clock = testClock(new Date());
        const now = () => {
          const value = clock.now();
          clock.advance(minutes(6));
          return value;
        };
        const ok = await runCleanup({ prisma, logger, now });
        expect(ok).toBe(false);
        expect(await prisma.eventLog.findFirstOrThrow()).toMatchObject({
          status: "failed",
          message: MESSAGES.timeout,
        });
      });
    });
  });
});
