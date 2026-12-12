import fs from "fs";
import path from "path";
import os from "os";
import { prisma } from "@/lib/prisma";
import { dumpTursoToSqliteFile, isUsingTursoDatabase, restoreSqliteFileToTurso } from "@/lib/tursoBackup";

export interface BackupItem {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  sizeFormatted: string;
  createdAt: string;
  note?: string;
}

function getPaths() {
  const rootDir = process.cwd();
  const dbPath = path.join(rootDir, "prisma", "dev.db");

  // Prefer parent directory Backups (F:\ERB_System\Backups), fallback to local or tmpdir on serverless
  let backupDir = path.resolve(rootDir, "..", "Backups");
  const ensureDir = (dir: string): boolean => {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  };

  if (!ensureDir(backupDir)) {
    backupDir = path.join(rootDir, "Backups");
    if (!ensureDir(backupDir)) {
      backupDir = path.join(os.tmpdir(), "ERB_Backups");
      ensureDir(backupDir);
    }
  }

  return { dbPath, backupDir };
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

/**
 * Perform a safe database backup snapshot
 */
export async function createDatabaseBackup(customNote?: string): Promise<{
  success: boolean;
  message: string;
  backup?: BackupItem;
}> {
  try {
    const { dbPath, backupDir } = getPaths();
    const useCloudDump = isUsingTursoDatabase();
    const hasLocalDb = !useCloudDump && fs.existsSync(dbPath);

    if (!hasLocalDb && !useCloudDump) {
      return { success: false, message: "ملف قاعدة البيانات (dev.db) غير موجود حالياً." };
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const timestampStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const fileName = `ERP_Backup_${timestampStr}.db`;
    const destPath = path.join(backupDir, fileName);

    if (useCloudDump) {
      // Cloud/Turso: dump every table including AuditLog and all Blood Bank tables into .db snapshot
      const dumpedPath = await dumpTursoToSqliteFile();
      fs.copyFileSync(dumpedPath, destPath);
      try { fs.unlinkSync(dumpedPath); } catch { }
    } else {
      // Flush SQLite WAL frames so latest AuditLog & Blood Bank entries are inside dev.db before copying
      try {
        await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
      } catch { }
      fs.copyFileSync(dbPath, destPath);
    }

    const stats = fs.statSync(destPath);
    const backupItem: BackupItem = {
      fileName,
      filePath: destPath,
      sizeBytes: stats.size,
      sizeFormatted: formatBytes(stats.size),
      createdAt: now.toISOString(),
      note: customNote || "نسخة احتياطية آلية للمنظومة"
    };

    // Save metadata file
    const metaPath = path.join(backupDir, `${fileName}.json`);
    fs.writeFileSync(metaPath, JSON.stringify(backupItem, null, 2), "utf-8");

    // Auto-clean: keep the latest 25 backups to prevent disk space exhaustion
    rotateBackups(backupDir, 25);

    // Optional: Log to auditLog
    try {
      await prisma.auditLog.create({
        data: {
          action: "نسخ احتياطي لقاعدة البيانات",
          details: `تم إنشاء نسخة احتياطية بنجاح باسم "${fileName}" بحجم (${backupItem.sizeFormatted})`
        }
      });
    } catch { }

    return {
      success: true,
      message: `تم إنشاء النسخة الاحتياطية بنجاح: ${fileName} (${backupItem.sizeFormatted})`,
      backup: backupItem
    };
  } catch (error: any) {
    console.error("createDatabaseBackup error:", error);
    return {
      success: false,
      message: `فشل أثناء إنشاء النسخة الاحتياطية: ${error?.message || "خطأ غير معروف"}`
    };
  }
}

/**
 * List all available backups ordered by newest first
 */
export async function listDatabaseBackups(): Promise<BackupItem[]> {
  try {
    const { backupDir } = getPaths();
    if (!fs.existsSync(backupDir)) return [];

    const files = fs.readdirSync(backupDir);
    const dbFiles = files.filter((f) => f.endsWith(".db") || f.endsWith(".bak"));

    const items: BackupItem[] = [];

    for (const f of dbFiles) {
      const fullPath = path.join(backupDir, f);
      try {
        const stat = fs.statSync(fullPath);
        let note: string | undefined = undefined;

        const metaPath = path.join(backupDir, `${f}.json`);
        if (fs.existsSync(metaPath)) {
          try {
            const meta = JSON.parse(fs.readFileSync(metaPath, "utf-8"));
            note = meta.note;
          } catch { }
        }

        items.push({
          fileName: f,
          filePath: fullPath,
          sizeBytes: stat.size,
          sizeFormatted: formatBytes(stat.size),
          createdAt: stat.mtime.toISOString(),
          note
        });
      } catch { }
    }

    // Sort newest first
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return items;
  } catch (error) {
    console.error("listDatabaseBackups error:", error);
    return [];
  }
}

/**
 * Restore a backup file safely
 */
export async function restoreDatabaseBackup(targetFileName: string): Promise<{
  success: boolean;
  message: string;
}> {
  try {
    const { dbPath, backupDir } = getPaths();
    const sourcePath = path.join(backupDir, targetFileName);

    if (!fs.existsSync(sourcePath)) {
      return { success: false, message: `الملف المحدد (${targetFileName}) غير موجود في مجلد النسخ الاحتياطية.` };
    }

    if (isUsingTursoDatabase()) {
      const restoredCount = await restoreSqliteFileToTurso(sourcePath);
      return {
        success: true,
        message: `تم استعادة ${restoredCount} جدولاً في قاعدة البيانات السحابية بنجاح من النسخة (${targetFileName}).`,
      };
    }

    const hasLocalDb = fs.existsSync(dbPath);

    // 1. Take safety snapshot of current DB before replacing
    if (hasLocalDb) {
      try {
        await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
      } catch { }
      const safetyName = `ERP_PreRestore_Safety_${Date.now()}.db`;
      fs.copyFileSync(dbPath, path.join(backupDir, safetyName));
    }

    // 2. Overwrite dev.db with selected backup and remove stale WAL/SHM files
    fs.copyFileSync(sourcePath, dbPath);
    for (const ext of ["-wal", "-shm"]) {
      const sidecar = `${dbPath}${ext}`;
      if (fs.existsSync(sidecar)) {
        try { fs.unlinkSync(sidecar); } catch { }
      }
    }

    return {
      success: true,
      message: `تم استعادة قاعدة البيانات بنجاح من النسخة (${targetFileName}). تم حفظ نسخة أمان قبل الاستعادة.`
    };
  } catch (error: any) {
    console.error("restoreDatabaseBackup error:", error);
    return {
      success: false,
      message: `فشل استعادة قاعدة البيانات: ${error?.message || "خطأ غير معروف"}`
    };
  }
}

/**
 * Clean up older backups keeping only the most recent N files
 */
function rotateBackups(backupDir: string, maxCount: number) {
  try {
    const files = fs.readdirSync(backupDir);
    const dbFiles = files
      .filter((f) => f.startsWith("ERP_Backup_") && f.endsWith(".db"))
      .map((f) => ({
        name: f,
        time: fs.statSync(path.join(backupDir, f)).mtime.getTime()
      }))
      .sort((a, b) => b.time - a.time);

    if (dbFiles.length > maxCount) {
      const toDelete = dbFiles.slice(maxCount);
      for (const item of toDelete) {
        try {
          fs.unlinkSync(path.join(backupDir, item.name));
          const metaPath = path.join(backupDir, `${item.name}.json`);
          if (fs.existsSync(metaPath)) {
            fs.unlinkSync(metaPath);
          }
        } catch { }
      }
    }
  } catch { }
}
