import "dotenv/config";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDatabaseStatus, initializeDatabase } from "./db.js";

const app = express();
const port = Number(process.env.PORT) || 10000;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(currentDir, "../dist");

app.disable("x-powered-by");
app.use(helmet());
app.use(express.json({ limit: "20kb" }));

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", service: "nevesha-api" });
});

app.get("/api/status", async (_req, res) => {
  const database = await getDatabaseStatus();
  res.json({
    api: "online",
    database: database.database,
    schemaReady: database.schemaReady
  });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

app.use(express.static(distDir));
app.get(/.*/, (_req, res) => {
  res.sendFile(path.join(distDir, "index.html"));
});

async function start() {
  try {
    await initializeDatabase();
  } catch (error) {
    console.error("Database initialization failed:", error.message);
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`NEVESHA server listening on port ${port}`);
  });
}

start();
