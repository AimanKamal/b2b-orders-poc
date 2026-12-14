import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

const globalDb = globalThis as typeof globalThis & { db?: PrismaClient };
export const db = globalDb.db ?? createClient();

if (process.env.NODE_ENV !== "production") globalDb.db = db;
