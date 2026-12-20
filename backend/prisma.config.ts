import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // An empty DIRECT_URL= line counts as unset, so it falls back too.
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
