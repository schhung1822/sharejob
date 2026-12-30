import NextAuth, { CredentialsSignin, type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { tokenSessionVersion } from "@/server/auth/session-version";
import { emailHash } from "@/lib/crypto";
import { loadGoogleConfig, type GoogleAuthConfig } from "@/server/auth/google-config";
import { consumeLoginLink } from "@/server/auth/login-link";
import { checkAdminPasswordLogin } from "@/server/auth/password";
import { syncGoogleImage } from "@/server/auth/google-image";

/** Lỗi đăng nhập mật khẩu có mã (invalid | totp_required | totp_invalid | locked) để trang hiển thị đúng thông báo. */
class PasswordSignInError extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

/**
 * Đăng nhập: Google (scope openid email profile).
 * Người mới: KHÔNG tạo User ngay - token giữ thông tin tạm (pending) cho đến khi
 * người dùng tích đồng ý tại /dang-ky/hoan-tat. Xem src/server/auth/signup.ts.
 */

export const devLoginEnabled = process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

function buildProviders(google: GoogleAuthConfig | null): NextAuthConfig["providers"] {
  const providers: NextAuthConfig["providers"] = [];
  if (google) {
    providers.push(
      Google({
        clientId: google.clientId,
        clientSecret: google.clientSecret,
        authorization: { params: { scope: "openid email profile", prompt: "select_account" } },
      }),
    );
  }
  // Link đăng nhập dùng một lần (tạo bằng `pnpm admin:login-link` trên máy chủ)
  providers.push(
    Credentials({
      id: "login-link",
      name: "Link đăng nhập một lần",
      credentials: { token: { label: "Token", type: "text" } },
      authorize: async (creds) => {
        const email = await consumeLoginLink(String(creds?.token ?? ""));
        if (!email) return null;
        return { id: `link:${email}`, email, name: email.split("@")[0] };
      },
    }),
  );
  // Quản trị viên: email + mật khẩu (+ mã 2FA nếu đã bật). Đặt mật khẩu tại Admin › Tài khoản của tôi.
  providers.push(
    Credentials({
      id: "admin-password",
      name: "Email và mật khẩu quản trị",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Mật khẩu", type: "password" },
        code: { label: "Mã 2FA", type: "text" },
      },
      authorize: async (creds) => {
        const r = await checkAdminPasswordLogin({
          email: String(creds?.email ?? ""),
          password: String(creds?.password ?? ""),
          code: String(creds?.code ?? ""),
        });
        if (!r.ok) throw new PasswordSignInError(r.reason);
        return { id: `pw:${r.email}`, email: r.email, name: r.email.split("@")[0] };
      },
    }),
  );
  if (devLoginEnabled) {
    providers.push(
      Credentials({
        id: "dev",
        name: "Dev login",
        credentials: { email: { label: "Email", type: "email" }, name: { label: "Tên", type: "text" } },
        authorize: async (creds) => {
          const email = String(creds?.email ?? "")
            .trim()
            .toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return null;
          return { id: `dev:${email}`, email, name: String(creds?.name || email.split("@")[0]) };
        },
      }),
    );
  }
  return providers;
}

/** Tìm tài khoản của phiên: ưu tiên khớp Google sub (ổn định), sau đó mới tới email - không để kết quả tuỳ thứ tự DB. */
async function lookupUserId(sub: string | undefined, email: string | undefined) {
  const select = { id: true, status: true, sessionVersion: true } as const;
  if (sub?.startsWith("google:")) {
    const bySub = await db.user.findFirst({ where: { googleSub: sub, status: { not: "DELETED" } }, select });
    if (bySub) return bySub;
  }
  if (!email) return null;
  return db.user.findFirst({ where: { emailHash: emailHash(email), status: { not: "DELETED" } }, select });
}

// Khởi tạo theo từng yêu cầu để cấu hình Google lấy từ Admin (DB) có hiệu lực ngay, không cần khởi động lại
export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth(async () => ({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/dang-nhap", error: "/dang-nhap" },
  providers: buildProviders(await loadGoogleConfig()),
  callbacks: {
    // Tài khoản được nhận diện theo email: chỉ chấp nhận email Google đã xác minh
    async signIn({ account, profile }) {
      if (account?.provider === "google") return profile?.email_verified === true && Boolean(profile.email);
      return true;
    },
    async jwt({ token, account, user, trigger }) {
      if (account) {
        token.sub = account.provider === "google" ? `google:${account.providerAccountId}` : String(user?.id);
        token.email = user?.email ?? token.email;
        token.name = user?.name ?? token.name;
        token.picture = (user as { image?: string } | undefined)?.image ?? token.picture;
      }
      if (
        account ||
        trigger === "update" ||
        !token.uid ||
        !token.checkedAt ||
        Date.now() - Number(token.checkedAt) > 60_000
      ) {
        const found = await lookupUserId(token.sub ?? undefined, token.email ?? undefined);
        token.uid = found && found.status === "ACTIVE" ? found.id : undefined;
        // Phiên bản phiên CHỈ được ghi lúc ĐĂNG NHẬP - không bao giờ đồng bộ lại khi làm mới (kể cả sau khi
        // tài khoản được mở khoá), để phiên đã bị thu hồi (sessionVersion tăng) không thể "sống lại".
        // Người dùng mới (đăng ký sau khi đăng nhập): chưa có tài khoản → sv rỗng = 0, khớp mặc định của User mới.
        token.sv = tokenSessionVersion({
          isSignIn: Boolean(account),
          current: token.sv,
          dbVersion: found?.sessionVersion,
        });
        token.locked = found?.status === "LOCKED";
        token.checkedAt = Date.now();
        // Đăng nhập bằng Google: làm mới ảnh hồ sơ Google của tài khoản đã có (người mới chưa có tài khoản thì ảnh đi
        // theo phiên tới bước đăng ký). Xem src/server/auth/google-image.ts.
        if (account?.provider === "google" && found?.status === "ACTIVE")
          await syncGoogleImage(found.id, (user as { image?: string | null } | undefined)?.image);
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        ...session.user,
        id: (token.uid as string | undefined) ?? "",
        email: token.email ?? "",
        name: token.name ?? null,
        image: (token.picture as string | undefined) ?? null,
      };
      (session as unknown as { pending: boolean }).pending = !token.uid;
      (session as unknown as { locked: boolean }).locked = Boolean(token.locked);
      (session as unknown as { authSub: string }).authSub = String(token.sub ?? "");
      (session as unknown as { sv: number }).sv = Number(token.sv ?? 0);
      return session;
    },
  },
}));
