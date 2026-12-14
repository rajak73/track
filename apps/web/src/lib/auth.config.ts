import type { NextAuthConfig } from "next-auth";

/** Edge-safe config (no Prisma) used by middleware. */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt" },
  trustHost: true,
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const path = request.nextUrl.pathname;
      const isProtected =
        path.startsWith("/app") || path.startsWith("/admin") || path.startsWith("/onboarding");
      if (!isProtected) return true;
      return Boolean(auth?.user);
    },
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id;
        token.isSuperAdmin = (user as { isSuperAdmin?: boolean }).isSuperAdmin ?? false;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        (session.user as { isSuperAdmin?: boolean }).isSuperAdmin = Boolean(token.isSuperAdmin);
        // Password marker (set in auth.ts at sign-in); compared with the stored hash per request.
        (session.user as { pwf?: unknown }).pwf = token.pwf;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
