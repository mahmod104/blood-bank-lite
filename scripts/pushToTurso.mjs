/**
 * pushToTurso.mjs
 * ==========================================================
 * يرسل الـ Schema الكامل (جميع الجداول) إلى قاعدة بيانات Turso السحابية.
 * يستخدم IF NOT EXISTS حتى لا يمحو البيانات الموجودة.
 *
 * الاستخدام:
 *   node scripts/pushToTurso.mjs
 *
 * يجب وجود المتغيرات البيئية:
 *   TURSO_DATABASE_URL
 *   TURSO_AUTH_TOKEN
 * ==========================================================
 */

import { createClient } from "@libsql/client";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// --- جلب بيانات الاتصال ---
const url =
  process.env.TURSO_DATABASE_URL ||
  "libsql://erb-system-asran1.aws-ap-south-1.turso.io";

const authToken =
  process.env.TURSO_AUTH_TOKEN ||
  "eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9.eyJhIjoicnciLCJpYXQiOjE3OTA3MjQzMTUsImlkIjoiMDFhMGVmN2EtOWMwMS03MjQ4LWE5OWQtMDBiNzRjMmRlY2U4Iiwia2lkIjoieUxvT1pSbXRfSVNlTmtyeVFaWFZ1Wmg3ck0wdGx0THNqRWc2VVUybjBQVSIsInJpZCI6IjI0MDZhODRiLTg0MzQtNGQ3Yi04YTVjLTliNTU4MDBkODMwMiJ9.BD-10v1OzqyXvQcuA0YstLd1CaT8fnipd2FSFallE_ZCHy6SQTjY2iI_TOxclv8tdx3cpBtQEsd7mp3qhyGpAg";

console.log(`\n🔗 Connecting to Turso: ${url.replace(/libsql:\/\//, "")}`);

const client = createClient({ url: url.trim(), authToken: authToken.trim() });

// --- تحميل ملف الـ SQL ---
const sqlFile = path.join(__dirname, "..", "prisma", "turso_schema_full.sql");
if (!fs.existsSync(sqlFile)) {
  console.error("❌ لم يتم العثور على ملف prisma/turso_schema_full.sql");
  process.exit(1);
}

const rawSql = fs.readFileSync(sqlFile, "utf-8");

// --- تقسيم SQL إلى جمل منفردة ---
// نحوّل CREATE TABLE إلى CREATE TABLE IF NOT EXISTS
const convertedSql = rawSql
  .replace(/\bCREATE TABLE\b/g, "CREATE TABLE IF NOT EXISTS")
  .replace(/\bCREATE UNIQUE INDEX\b/g, "CREATE UNIQUE INDEX IF NOT EXISTS")
  .replace(/\bCREATE INDEX\b/g, "CREATE INDEX IF NOT EXISTS");

// تقسيم حسب الـ ; مع مراعاة الجمل المتعددة الأسطر
const statements = convertedSql
  .split(/;\s*\n/)
  .map((s) => s.trim())
  .filter((s) => s.length > 0 && !s.startsWith("--"));

console.log(`📋 تم قراءة ${statements.length} جملة SQL من الملف.\n`);

let success = 0;
let skipped = 0;
let failed = 0;

for (const stmt of statements) {
  if (!stmt || stmt.startsWith("--")) continue;
  try {
    await client.execute(stmt + ";");
    success++;
    // طباعة اسم الجدول/الـ Index
    const match = stmt.match(/CREATE\s+(?:TABLE|UNIQUE\s+INDEX|INDEX)\s+(?:IF NOT EXISTS\s+)?"?(\w+)"?/i);
    if (match) {
      console.log(`  ✅ ${match[1]}`);
    }
  } catch (err) {
    if (
      err.message?.includes("already exists") ||
      err.message?.includes("UNIQUE constraint")
    ) {
      skipped++;
    } else {
      failed++;
      console.warn(`  ⚠️  فشل: ${err.message?.slice(0, 100)}`);
      console.warn(`     SQL: ${stmt.slice(0, 80)}...`);
    }
  }
}

console.log(`\n${"=".repeat(55)}`);
console.log(`✅ ناجح   : ${success}`);
console.log(`⏭️  موجود  : ${skipped}`);
console.log(`❌ فشل    : ${failed}`);
console.log(`${"=".repeat(55)}\n`);

if (failed === 0) {
  console.log("🎉 تم تهيئة قاعدة بيانات Turso بنجاح!");
} else {
  console.log("⚠️  بعض الجمل فشلت - راجع الأخطاء أعلاه.");
}

process.exit(failed > 0 ? 1 : 0);
