import { betterAuth } from "better-auth";
import { pool } from "./db.js";

const appBaseURL = process.env.BETTER_AUTH_URL || process.env.RENDER_EXTERNAL_URL;
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

export const auth = betterAuth({
  appName: "NEVESHA",
  ...(appBaseURL ? { baseURL: appBaseURL, trustedOrigins: [appBaseURL] } : {}),
  ...(pool ? { database: pool } : {}),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128
  },
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret
          }
        }
      }
    : {}),
  advanced: {
    database: {
      generateId: "uuid"
    }
  }
});
