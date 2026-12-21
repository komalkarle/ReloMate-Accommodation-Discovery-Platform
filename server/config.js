import dotenv from "dotenv";
import { randomBytes } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const serverDirectory = dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: resolve(serverDirectory, "../backend/.env") });

if (!process.env.MONGODB_URI && process.env.NODE_ENV !== "production") {
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/relomate";
}

if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be set in production.");
  }
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  console.warn("JWT_SECRET not set; using a temporary local development secret.");
}

if (Buffer.byteLength(process.env.JWT_SECRET) < 32) {
  throw new Error("JWT_SECRET must be at least 32 bytes long.");
}
