import "dotenv/config";
import { betterAuth } from "better-auth";
import { oAuthProxy } from "better-auth/plugins";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";
import { createAuthMiddleware, APIError } from "better-auth/api";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is not configured");
}

if (!process.env.BETTER_AUTH_SECRET) {
  throw new Error("BETTER_AUTH_SECRET is not configured");
}

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
throw new Error("Google OAuth credentials are not configured");
}

const adapter = new PrismaPg({
  connectionString: databaseUrl,
});

const prisma = new PrismaClient({ adapter });

// Whitelisted admin emails
const adminEmails = (process.env.ADMIN_EMAILS || "")
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);


/**
 * Generate a username from the user's name.
 *
 * Examples:
 * "Alex Santos"        -> "alexsantos"
 * "Maria Clara Cruz"   -> "mariaclaracruz"
 * "Alex Santos" taken  -> "alexsantosabc123"
 */
async function generateUniqueUsername(name: string): Promise<string> {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 40);

  // If the name has no English letters or numbers,
  // use "user" as the base instead.
  const usernameBase = base || "user";

  const existing = await prisma.users.findUnique({
    where: { username: usernameBase },
    select: { id: true },
  });

  if (!existing) {
    return usernameBase;
  }

  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = crypto.randomUUID().replace(/-/g, "").slice(0, 6);
    const username = `${usernameBase.slice(0, 43)}${suffix}`.slice(0, 50);

    const duplicate = await prisma.users.findUnique({
      where: { username },
      select: { id: true },
    });

    if (!duplicate) {
      return username;
    }
  }

  throw new Error("Could not generate a unique username.");
}

const appUrl =
  process.env.VERCEL_ENV === "production"
    ? "https://archers-notes.vercel.app"
    : process.env.VERCEL_ENV === "preview"
      ? undefined
      : process.env.BETTER_AUTH_URL || "http://localhost:5000";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  baseURL: appUrl,
  secret: process.env.BETTER_AUTH_SECRET,

  trustedOrigins: [
    "http://localhost:3000",
    "https://archers-notes.vercel.app",
    "https://*.vercel.app",
  ],

  emailAndPassword: {
    enabled: true,
  },

  plugins: [
    oAuthProxy({
      productionURL: "https://archers-notes.vercel.app",
    }),
  ],

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },

  // This is the stuff that only dlsu emails are allowed
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;

      const email = ctx.body?.email;

      if (
        typeof email !== "string" ||
        !email.trim().toLowerCase().endsWith("@dlsu.edu.ph")
      ) {
        throw new APIError("BAD_REQUEST", {
          message: "Only DLSU email addresses are allowed.",
        });
      }
    }),
  },

  // Generate a username before inserting a new user into the database.
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          console.log("User data before creation:", user);

          const username = await generateUniqueUsername(user.name);

          const email = user.email.trim().toLowerCase();

          const role = adminEmails.includes(email) ? "admin" : undefined;

          return {
            data: {
              ...user,
              username,
              ...(role ? { role } : {}),
            },
          };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const deletedUser = await prisma.users.findFirst({
            where: {
              id: session.userId,
              deleted_at: {
                not: null,
              },
            },
            select: {
              id: true,
            },
          });

          if (deletedUser) {
            throw new APIError("FORBIDDEN", {
              message: "This account has been deactivated.",
            });
          }

          return {
            data: session,
          };
        },
      },
    },
  },


  user: {
    modelName: "users",

    validateUserInfo: async ({ user, source }) => {
      if (source.oauth?.providerId !== "google") {
        return;
      }

      const email = user.email?.trim().toLowerCase();

      // Prevent deleted accounts from signing in again.
      if (email) {
        const existingUser = await prisma.users.findFirst({
          where: {
            gmail: email,
            deleted_at: {
              not: null,
            },
          },
          select: {
            id: true,
          },
        });

        if (existingUser) {
          return {
            error: "account_deleted",
            errorDescription:
              "This account has been deactivated and can no longer sign in.",
          };
        }
      }

      const isDlsuEmail = email?.endsWith("@dlsu.edu.ph");
      const isAdminEmail = adminEmails.includes(email ?? "");

      if (
        user.emailVerified !== true ||
        (!isDlsuEmail && !isAdminEmail)
      ) {
        return {
          error: "email_not_allowed",
          errorDescription:
            "Your email is not authorized to access Archer's Notes.",
        };
      }

      // Promote an existing whitelisted account.
      if (isAdminEmail && email) {
        await prisma.users.updateMany({
          where: {
            gmail: email,
            role: "student",
          },
          data: {
            role: "admin",
          },
        });
      }
    },

    fields: {
      email: "gmail",
      image: "avatar_url",
      createdAt: "created_at",
      updatedAt: "updatedAt",
    },

    /* 
    required - Better Auth doesn't require the username in its normal input validation.
    input - Users cannot provide the username directly through Better Auth's normal input fields. Your server should generate it.
    I put them both to false
    */
    additionalFields: {
      username: {
        type: "string",
        required: false,
        input: false,
      },

      role: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },

  advanced: {
    database: {
      generateId: "uuid",
    },
  },
});