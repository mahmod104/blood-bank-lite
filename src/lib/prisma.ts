import { PrismaClient } from '@prisma/client';
import { PrismaLibSQL } from '@prisma/adapter-libsql';
import { createClient } from '@libsql/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const rawUrl = process.env.TURSO_DATABASE_URL;
  const rawToken = process.env.TURSO_AUTH_TOKEN;

  const url = rawUrl ? rawUrl.trim().replace(/[\r\n\t]/g, '') : undefined;
  const authToken = rawToken ? rawToken.trim().replace(/[\r\n\t]/g, '') : undefined;

  const isSqlServer = process.env.DB_PROVIDER === 'sqlserver' || process.env.DATABASE_URL?.startsWith('sqlserver');

  if (!isSqlServer && url && authToken) {
    const libsql = createClient({
      url,
      authToken,
    });
    const adapter = new PrismaLibSQL(libsql);
    return new PrismaClient({ adapter });
  }

  return new PrismaClient();
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

// Keep Prisma singleton in globalThis to avoid recreating connection pools on every request
globalForPrisma.prisma = prisma;
