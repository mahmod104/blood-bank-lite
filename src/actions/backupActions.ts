"use server";

import fs from "fs";
import path from "path";
import os from "os";
import {
  createDatabaseBackup as libCreateBackup,
  listDatabaseBackups as libListBackups,
  restoreDatabaseBackup as libRestoreBackup,
  BackupItem as LibBackupItem,
} from "@/lib/backup";
import { isUsingTursoDatabase } from "@/lib/tursoBackup";
import { revalidatePath } from "next/cache";

export interface BackupItem {
  id: string;
  name: string;
  fileName: string;
  filePath: string;
  sizeBytes: number;
  sizeFormatted: string;
  type: "AUTO" | "MANUAL";
  dateFormatted: string;
  createdAt: string;
  note?: string;
  downloadUrl?: string;
}

function getDbPaths() {
  const rootDir = process.cwd();
  const dbPath = path.join(rootDir, "prisma", "dev.db");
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

function mapToBackupItem(item: LibBackupItem): BackupItem {
  const isAuto = item.fileName.toLowerCase().includes("auto");
  return {
    id: item.fileName,
    name: item.fileName,
    fileName: item.fileName,
    filePath: item.filePath,
    sizeBytes: item.sizeBytes,
    sizeFormatted: item.sizeFormatted,
    type: isAuto ? "AUTO" : "MANUAL",
    dateFormatted: new Date(item.createdAt).toLocaleString("ar-EG"),
    createdAt: item.createdAt,
    note: item.note,
  };
}

// 1. Get database backups with directory and size info
export async function getDatabaseBackups(): Promise<{
  success: boolean;
  backups: BackupItem[];
  dbSizeFormatted: string;
  backupsDirPath: string;
}> {
  try {
    const { dbPath, backupDir } = getDbPaths();
    const rawBackups = await libListBackups();
    const backups = rawBackups.map(mapToBackupItem);

    let dbSizeFormatted = isUsingTursoDatabase() ? "سحابي (Turso)" : "غير متاح";
    if (!isUsingTursoDatabase() && fs.existsSync(dbPath)) {
      const stats = fs.statSync(dbPath);
      dbSizeFormatted = formatBytes(stats.size);
    }
    return {
      success: true,
      backups,
      dbSizeFormatted,
      backupsDirPath: backupDir,
    };
  } catch (error: any) {
    console.error("getDatabaseBackups error:", error);
    return {
      success: false,
      backups: [],
      dbSizeFormatted: "0 MB",
      backupsDirPath: "Backups",
    };
  }
}

// 2. Create database backup
export async function createDatabaseBackup(customNote?: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
  backup?: BackupItem;
  downloadUrl?: string;
}> {
  const res = await libCreateBackup(customNote);
  revalidatePath("/hr/backup");
  revalidatePath("/blood-bank");
  revalidatePath("/");
  if (!res.success) {
    return { success: false, error: res.message };
  }
  return {
    success: true,
    message: res.message,
    backup: res.backup ? mapToBackupItem(res.backup) : undefined,
  };
}

// 3. Restore database backup from file
export async function restoreBackupFromFile(fileName: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  const res = await libRestoreBackup(fileName);
  revalidatePath("/hr/backup");
  revalidatePath("/blood-bank");
  revalidatePath("/");
  if (!res.success) {
    return { success: false, error: res.message };
  }
  return { success: true, message: res.message };
}

// 4. Delete database backup
export async function deleteDatabaseBackup(fileName: string): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  try {
    const { backupDir } = getDbPaths();
    const filePath = path.join(backupDir, fileName);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      const metaPath = path.join(backupDir, `${fileName}.json`);
      if (fs.existsSync(metaPath)) {
        fs.unlinkSync(metaPath);
      }
      revalidatePath("/hr/backup");
      revalidatePath("/blood-bank");
      return { success: true, message: `تم حذف النسخة الاحتياطية (${fileName}) بنجاح.` };
    }
    return { success: false, error: "الملف غير موجود." };
  } catch (error: any) {
    console.error("deleteDatabaseBackup error:", error);
    return { success: false, error: error?.message || "فشل حذف الملف." };
  }
}

// Backward-compatible aliases for page.tsx
export const createBackupAction = createDatabaseBackup;
export async function getBackupsAction() {
  const res = await libListBackups();
  return res.map(mapToBackupItem);
}
export const restoreBackupAction = restoreBackupFromFile;
