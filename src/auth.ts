import NextAuth, { type NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { db } from "@/lib/db";
import { emailHash } from "@/lib/crypto";

/**
 * Đăng nhập: Google (scope openid email profile).
 * Người mới: KHÔNG tạo User ngay - token giữ thông tin tạm (pending) cho đến khi
 * người dùng tích đồng ý tại /dang-ky/hoan-tat. Xem src/server/auth/signup.ts.
 */

export const devLoginEnabled = process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

const providers: NextAuthConfig["providers"] = [];
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: { params: { scope: "openid email profile", prompt: "select_account" } },
    }),
  );
}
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

async function lookupUserId(sub: string | undefined, email: string | undefined) {
  if (!sub && !email) return null;
  const or = [] as Array<{ googleSub: string } | { emailHash: string }>;
  if (sub) or.push({ googleSub: sub });
  if (email) or.push({ emailHash: emailHash(email) });
  const user = await db.user.findFirst({
    where: { OR: or, status: { not: "DELETED" } },
    select: { id: true, status: true },
  });
  return user;
}

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 14 },
  pages: { signIn: "/dang-nhap", error: "/dang-nhap" },
  providers,
  callbacks: {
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
        token.locked = found?.status === "LOCKED";
        token.checkedAt = Date.now();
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
      return session;
    },
  },
});
