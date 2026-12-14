import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@growthos/db";
import { acceptPendingInvitations, passwordFingerprint } from "@growthos/core";
import { authConfig } from "./auth.config";
import { authorizeCredentials } from "./credentials";

const providers = [
  Credentials({
    name: "Email",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize: (raw, request) => authorizeCredentials(raw, request),
  }),
];
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET)
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      allowDangerousEmailAccountLinking: true,
    }) as never,
  );

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  providers,
  callbacks: {
    ...authConfig.callbacks,
    // Node-only addition to the edge-safe jwt callback: stamp the session with a marker of the
    // password it was opened with, so a password reset ends every older session (see
    // `getSessionUser`). Runs only at sign-in, when `user` is present.
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      if (params.user) {
        const fromAuthorize = (params.user as { pwf?: unknown }).pwf;
        if (typeof fromAuthorize === "string") token.pwf = fromAuthorize;
        else if (params.user.id) {
          const row = await prisma.user.findUnique({
            where: { id: params.user.id },
            select: { passwordHash: true },
          });
          token.pwf = passwordFingerprint(row?.passwordHash);
        }
      }
      return token;
    },
  },
  events: {
    async signIn({ user }) {
      if (user.id && user.email) await acceptPendingInvitations(user.id, user.email);
    },
  },
});

export const googleEnabled = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
