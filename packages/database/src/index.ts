import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function database() {
  if (!process.env.DATABASE_URL)
    throw new Error("Set DATABASE_URL in .env before connecting to PostgreSQL.");
  globalForPrisma.prisma ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  return globalForPrisma.prisma;
}

export async function closeDatabase() {
  if (globalForPrisma.prisma) await globalForPrisma.prisma.$disconnect();
}
