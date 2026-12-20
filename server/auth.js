import { betterAuth } from "better-auth";
import { pool } from "./db.js";

const appBaseURL = process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL;

export const auth = betterAuth({
  appName: "NEVESHA",
  ...(appBaseURL ? { baseURL: appBaseURL, trustedOrigins: [appBaseURL] } : {}),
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
  }
});
