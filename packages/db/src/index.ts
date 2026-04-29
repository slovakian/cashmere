import { PrismaD1 } from "@prisma/adapter-d1";
import { env } from "@wageslav3/env/server";

import { PrismaClient } from "../prisma/generated/client";

export function createPrismaClient() {
  const adapter = new PrismaD1(env.DB);
  return new PrismaClient({ adapter });
}
