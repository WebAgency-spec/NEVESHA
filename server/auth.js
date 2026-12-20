import { betterAuth } from "better-auth";
import { pool } from "./db.js";

export const auth = betterAuth({
  appName: "NEVESHA",
  ...(pool ? { database: pool } : {}),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128
  },
  advanced: {
    database: {
      generateId: "uuid"
    }
  },
  trustedOrigins: process.env.BETTER_AUTH_URL
    ? [process.env.BETTER_AUTH_URL]
    : undefined
});
