import { createClient } from "@libsql/client";
import fs from "fs";
import path from "path";
import os from "os";

export function getTursoCredentials() {
  const url =
    process.env.TURSO_DATABASE_URL ||
    "libsql://erb-system-asran1.aws-ap-south-1.turso.io";
  const authToken =
    process.env.TURSO_AUTH_TOKEN ||
    "eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTA3MjQzMTUsImlkIjoiMDFhMGVmN2EtOWMwMS03MjQ4LWE5OWQtMDBiNzRjMmRlY2U4Iiwia2lkIjoieUxvT1pSbXRfSVNlTmtyeVFaWFZ1Wmg3ck0wdGx0THNqRWc2VVUybjBQVSIsInJpZCI6IjI0MDZhODRiLTg0MzQtNGQ3Yi04YTVjLTliNTU4MDBkODMwMiJ9.BD-10v1OzqyXvQcuA0YstLd1CaT8fnipd2FSFallE_ZCHy6SQTjY2iI_TOxclv8tdx3cpBtQEsd7mp3qhyGpAg";

  return { url: url.trim(), authToken: authToken.trim() };
}

export function isCloudEnvironment(): boolean {
  const isSqlServer =
    process.env.DB_PROVIDER === "sqlserver" ||
    Boolean(process.env.DATABASE_URL?.startsWith("sqlserver"));
  const hasTursoEnv = Boolean(
    process.env.TURSO_DATABASE_URL?.trim() && process.env.TURSO_AUTH_TOKEN?.trim()
  );
  if (!isSqlServer && hasTursoEnv) {
    return true;
  }
  const localDb = path.join(process.cwd(), "prisma", "dev.db");
  return Boolean(process.env.VERCEL || !fs.existsSync(localDb));
}

export const isUsingTursoDatabase = isCloudEnvironment;

function toCreateIfNotExistsTableSql(sql: string): string {
  return sql.replace(
    /^\s*CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS\b)/i,
    "CREATE TABLE IF NOT EXISTS "
  );
}

function toCreateIfNotExistsIndexSql(sql: string): string {
  return sql.replace(
    /^\s*CREATE\s+(UNIQUE\s+)?INDEX\s+(?!IF\s+NOT\s+EXISTS\b)/i,
    (_m, uniq) => `CREATE ${uniq ? "UNIQUE " : ""}INDEX IF NOT EXISTS `
  );
}

/**
 * Dumps the entire Turso Cloud Database into a local SQLite .db file.
 * Returns the path to the newly created SQLite file in os.tmpdir().
 */
export async function dumpTursoToSqliteFile(): Promise<string> {
  const { url, authToken } = getTursoCredentials();
  const turso = createClient({ url, authToken });

  const tempDbPath = path.join(
    os.tmpdir(),
    `turso_dump_${Date.now()}_${Math.random().toString(36).substring(7)}.db`
  );

  if (fs.existsSync(tempDbPath)) {
    try { fs.unlinkSync(tempDbPath); } catch {}
  }

  const local = createClient({ url: `file:${tempDbPath}` });

  try {
    await local.execute("PRAGMA foreign_keys = OFF;");

    // 1. Fetch all tables from Turso (including AuditLog, User, all Blood* tables, store & license tables)
    const tablesRes = await turso.execute(
      "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL;"
    );

    // 2. Re-create schema and copy all rows
    for (const tableRow of tablesRes.rows) {
      const tableName = String(tableRow.name);
      const tableSql = String(tableRow.sql);

      await local.execute(tableSql);

      const rowsRes = await turso.execute(`SELECT * FROM "${tableName}";`);
      if (rowsRes.rows.length > 0) {
        const columns = rowsRes.columns;
        const placeholders = columns.map(() => "?").join(", ");
        const insertSql = `INSERT INTO "${tableName}" (${columns.map(c => `"${c}"`).join(", ")}) VALUES (${placeholders})`;

        const batchStatements = rowsRes.rows.map(row => ({
          sql: insertSql,
          args: columns.map(col => row[col])
        }));

        // Insert in chunks of 100 to avoid payload limits
        const CHUNK_SIZE = 100;
        for (let i = 0; i < batchStatements.length; i += CHUNK_SIZE) {
          const chunk = batchStatements.slice(i, i + CHUNK_SIZE);
          await local.batch(chunk, "write");
        }
      }
    }

    // 3. Preserve explicit indexes
    const indexesRes = await turso.execute(
      "SELECT name, sql FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL;"
    );
    for (const idxRow of indexesRes.rows) {
      const idxSql = String(idxRow.sql);
      try {
        await local.execute(toCreateIfNotExistsIndexSql(idxSql));
      } catch {}
    }

    await local.execute("PRAGMA foreign_keys = ON;");
    try {
      await local.execute("PRAGMA wal_checkpoint(TRUNCATE);");
    } catch {}
  } finally {
    try { local.close(); } catch {}
    try { turso.close(); } catch {}
  }

  return tempDbPath;
}

/**
 * Restores a SQLite file into the Turso Cloud Database.
 */
export async function restoreSqliteFileToTurso(sqliteFilePath: string): Promise<number> {
  const { url, authToken } = getTursoCredentials();
  const turso = createClient({ url, authToken });
  const local = createClient({ url: `file:${sqliteFilePath}` });

  try {
    try {
      await turso.execute("PRAGMA foreign_keys = OFF;");
    } catch {}

    const tablesRes = await local.execute(
      "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' AND sql IS NOT NULL;"
    );

    const tables = tablesRes.rows.map((r) => ({
      name: String(r.name),
      sql: String(r.sql),
    }));

    if (tables.length === 0) {
      throw new Error("ملف النسخة الاحتياطية فارغ أو لا يحتوي على جداول قاعدة بيانات صالحة.");
    }

    // 1. Ensure all tables exist in Turso (handles tables created at runtime like BloodStoreItem, BloodLabTest, etc.)
    for (const tbl of tables) {
      try {
        await turso.execute(toCreateIfNotExistsTableSql(tbl.sql));
      } catch (err) {
        console.warn(`Could not ensure table ${tbl.name} in Turso:`, err);
      }
    }

    // 2. Clear all target tables in multiple passes (so child tables clear before parent tables under FK constraints)
    let pendingDelete = tables.map((t) => t.name);
    for (let pass = 0; pass < 4 && pendingDelete.length > 0; pass++) {
      const nextPending: string[] = [];
      for (const tableName of pendingDelete) {
        try {
          await turso.execute(`DELETE FROM "${tableName}";`);
        } catch {
          nextPending.push(tableName);
        }
      }
      if (nextPending.length === 0 || nextPending.length === pendingDelete.length) {
        break;
      }
      pendingDelete = nextPending;
    }

    // 3. Insert all rows from backup (retry across passes so parent tables insert before child tables under FK constraints)
    let pendingInsert = [...tables];
    const syncedTableNames = new Set<string>();
    const CHUNK_SIZE = 50;

    for (let pass = 0; pass < 4 && pendingInsert.length > 0; pass++) {
      const nextInsert: typeof tables = [];
      for (const tbl of pendingInsert) {
        const rowsRes = await local.execute(`SELECT * FROM "${tbl.name}";`);
        if (rowsRes.rows.length === 0) {
          syncedTableNames.add(tbl.name);
          continue;
        }

        const columns = rowsRes.columns;
        const placeholders = columns.map(() => "?").join(", ");
        const insertSql = `INSERT OR REPLACE INTO "${tbl.name}" (${columns.map(c => `"${c}"`).join(", ")}) VALUES (${placeholders})`;

        const batchStatements = rowsRes.rows.map(row => ({
          sql: insertSql,
          args: columns.map(col => row[col])
        }));

        try {
          for (let i = 0; i < batchStatements.length; i += CHUNK_SIZE) {
            const chunk = batchStatements.slice(i, i + CHUNK_SIZE);
            await turso.batch(chunk, "write");
          }
          syncedTableNames.add(tbl.name);
        } catch (err) {
          if (pass === 3) {
            throw err;
          }
          nextInsert.push(tbl);
        }
      }
      pendingInsert = nextInsert;
    }

    // 4. Restore explicit indexes if missing
    try {
      const indexesRes = await local.execute(
        "SELECT name, sql FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL;"
      );
      for (const idxRow of indexesRes.rows) {
        const idxSql = String(idxRow.sql);
        try {
          await turso.execute(toCreateIfNotExistsIndexSql(idxSql));
        } catch {}
      }
    } catch {}

    try {
      await turso.execute("PRAGMA foreign_keys = ON;");
    } catch {}

    return syncedTableNames.size;
  } finally {
    try { local.close(); } catch {}
    try { turso.close(); } catch {}
  }
}
