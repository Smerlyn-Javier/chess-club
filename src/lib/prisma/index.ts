import { connectionString } from "../supabase/database-env";

import { PrismaClient } from "../../generated/prisma/client";

import { PrismaPg } from "@prisma/adapter-pg";

const shared = globalThis as unknown as { chessDatabase?: PrismaClient };
export const db =
  shared.chessDatabase ??
  new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL
        ? connectionString.parse(process.env.DATABASE_URL)
        : undefined,
      max: 2,
    }),
  });
if (process.env.NODE_ENV !== "production") shared.chessDatabase = db;
