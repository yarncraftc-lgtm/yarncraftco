import { prisma } from "@/lib/prisma";
import { compare } from "bcryptjs";
import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { getServerSession as nextAuthGetServerSession } from "next-auth";
import { z } from "zod";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: string;
};

function extractHeaderIp(headers: Record<string, string | string[] | undefined> | undefined): string {
  if (!headers) return "unknown";
  const forwarded = headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  if (Array.isArray(forwarded) && forwarded[0]) {
    return forwarded[0].split(",")[0]?.trim() || "unknown";
  }
  const realIp = headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }
  return "unknown";
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24, // 24 hours
  },
  secret: process.env.NEXTAUTH_SECRET,
  pages: {
    signIn: "/auth/login",
  },
  providers: [
    CredentialsProvider({
      name: "Email & Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(rawCredentials, req) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) {
          return null;
        }

        const email = parsed.data.email.trim().toLowerCase();
        const ip = extractHeaderIp(req?.headers);
        const ipLimit = checkRateLimit(`login:ip:${ip}`, { limit: 15, windowMs: 15 * 60 * 1000 });
        const emailLimit = checkRateLimit(`login:email:${email}`, { limit: 8, windowMs: 15 * 60 * 1000 });

        if (!ipLimit.allowed || !emailLimit.allowed) {
          throw new Error("Terlalu banyak percobaan login. Silakan coba lagi dalam beberapa menit.");
        }

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user || !user.hashedPassword) {
          return null;
        }

        const isValid = await compare(parsed.data.password, user.hashedPassword);
        if (!isValid) {
          return null;
        }

        resetRateLimit(`login:email:${email}`);

        const authUser: AuthUser = {
          id: user.id,
          email: user.email,
          name: user.name ?? "Admin",
          role: user.role,
        };

        return authUser;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const authUser = user as AuthUser;
        token.id = authUser.id;
        token.role = authUser.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string;
      }
      return session;
    },
  },
};

export function getServerAuthSession() {
  return nextAuthGetServerSession(authOptions);
}
