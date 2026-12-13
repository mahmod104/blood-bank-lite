import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";
import { revalidatePath } from "next/cache";

const PRISMA_DB_PATH = path.join(process.cwd(), "prisma", "dev.db");
const BACKUPS_DIR = path.resolve(process.cwd(), "..", "Backups");

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("backupFile") as File | null;

    if (!file || file.size === 0) {
      return NextResponse.json(
        { success: false, error: "يرجى تحديد ملف النسخة الاحتياطية لرفعه" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { isUsingTursoDatabase } = await import("@/lib/tursoBackup");
    const isCloud = isUsingTursoDatabase();

    if (isCloud) {
      // Cloud environment (Vercel + Turso Cloud)
      const tempPath = path.join(
        os.tmpdir(),
        `temp_restore_${Date.now()}_${Math.random().toString(36).substring(7)}.db`
      );
      fs.writeFileSync(tempPath, buffer);

      const { restoreSqliteFileToTurso } = await import("@/lib/tursoBackup");
      const restoredCount = await restoreSqliteFileToTurso(tempPath);

      try { fs.unlinkSync(tempPath); } catch {}

      revalidatePath("/hr/backup");
      revalidatePath("/blood-bank");
      revalidatePath("/hr/employees");
      revalidatePath("/hr");
      revalidatePath("/hr/attendance");
      revalidatePath("/hr/payroll");

      return NextResponse.json({
        success: true,
        message: `تم استيراد النسخة الاحتياطية بنجاح واستعادة ${restoredCount} جداول في قاعدة بيانات Turso السحابية!`,
      });
    }

    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }

    // 1. Create safety snapshot of current DB if exists
    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, "0");
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

    if (fs.existsSync(PRISMA_DB_PATH)) {
      try {
        const { prisma } = await import("@/lib/prisma");
        await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
      } catch { }
      const safetyPath = path.join(BACKUPS_DIR, `AutoSafety_PreRestore_${timestamp}.db`);
      try {
        fs.copyFileSync(PRISMA_DB_PATH, safetyPath);
      } catch (err) {
        console.warn("Could not create pre-restore safety copy:", err);
      }
    }

    // 2. Save the uploaded file in Backups directory
    const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uploadedBackupArchive = path.join(BACKUPS_DIR, `Restored_Upload_${timestamp}_${cleanFileName}`);
    fs.writeFileSync(uploadedBackupArchive, buffer);

    // 3. Overwrite prisma/dev.db with the uploaded backup
    fs.writeFileSync(PRISMA_DB_PATH, buffer);

    // 4. Clean WAL and SHM
    const walPath = `${PRISMA_DB_PATH}-wal`;
    const shmPath = `${PRISMA_DB_PATH}-shm`;
    if (fs.existsSync(walPath)) {
      try { fs.unlinkSync(walPath); } catch {}
    }
    if (fs.existsSync(shmPath)) {
      try { fs.unlinkSync(shmPath); } catch {}
    }

    revalidatePath("/hr/backup");
    revalidatePath("/blood-bank");
    revalidatePath("/");
    revalidatePath("/hr/employees");
    revalidatePath("/hr");
    revalidatePath("/hr/attendance");
    revalidatePath("/hr/payroll");

    return NextResponse.json({
      success: true,
      message: `تم استقبال النسخة الاحتياطية بنجاح واستعادة كافة بيانات المنظومة! (تم حفظ نسخة أرشيفية باسم ${path.basename(uploadedBackupArchive)})`,
    });
  } catch (error: any) {
    console.error("Error in upload-restore backup route:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "فشل في معالجة واستعادة ملف النسخة الاحتياطية" },
      { status: 500 }
    );
  }
}
