import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import os from "os";
import { prisma } from "@/lib/prisma";
import { dumpTursoToSqliteFile, isUsingTursoDatabase } from "@/lib/tursoBackup";

const PRISMA_DB_PATH = path.join(process.cwd(), "prisma", "dev.db");
const BACKUPS_DIR = path.resolve(process.cwd(), "..", "Backups");

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fileName = searchParams.get("file");
    const isLive = searchParams.get("live") === "1";

    let fileBuffer: Buffer | null = null;
    let downloadFileName = "";
    let tempPathToCleanup: string | null = null;

    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, "0");
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;

    if (isLive) {
      if (!isUsingTursoDatabase() && fs.existsSync(PRISMA_DB_PATH)) {
        try {
          await prisma.$queryRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);");
        } catch { }
        fileBuffer = fs.readFileSync(PRISMA_DB_PATH);
      } else {
        // Cloud / Turso Mode: Dump directly from Turso Cloud Database
        const dumpedPath = await dumpTursoToSqliteFile();
        tempPathToCleanup = dumpedPath;
        fileBuffer = fs.readFileSync(dumpedPath);
      }
      downloadFileName = `ERP_Full_Database_${dateStr}.db`;
    } else if (fileName) {
      const safeName = path.basename(fileName);
      const candidates = [
        path.join(BACKUPS_DIR, safeName),
        path.join(process.cwd(), "Backups", safeName),
        path.join(os.tmpdir(), "ERB_Backups", safeName),
      ];
      const targetFilePath = candidates.find((p) => fs.existsSync(/*turbopackIgnore: true*/ p));
      if (targetFilePath) {
        fileBuffer = fs.readFileSync(/*turbopackIgnore: true*/ targetFilePath);
        downloadFileName = safeName;
      } else {
        // Cloud fallback
        const dumpedPath = await dumpTursoToSqliteFile();
        tempPathToCleanup = dumpedPath;
        fileBuffer = fs.readFileSync(dumpedPath);
        downloadFileName = `ERP_Cloud_Backup_${dateStr}.db`;
      }
    } else {
      return new NextResponse("Missing file parameter", { status: 400 });
    }

    if (tempPathToCleanup && fs.existsSync(/*turbopackIgnore: true*/ tempPathToCleanup)) {
      try { fs.unlinkSync(tempPathToCleanup); } catch {}
    }

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(downloadFileName)}"`,
        "Content-Length": fileBuffer.length.toString(),
      },
    });
  } catch (error: any) {
    console.error("Error in download backup route:", error);
    return new NextResponse(`Error downloading database: ${error?.message || "Internal error"}`, { status: 500 });
  }
}
