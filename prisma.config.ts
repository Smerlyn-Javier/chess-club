import { connectionString } from "./src/lib/supabase/database-env";

import { defineConfig } from "prisma/config";
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    url: process.env.DIRECT_URL
      ? connectionString.parse(process.env.DIRECT_URL)
      : undefined,
  },
});
