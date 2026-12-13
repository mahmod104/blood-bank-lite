"use client";

import { useState, useEffect, useRef } from "react";
import {
  getDatabaseBackups,
  createDatabaseBackup,
  restoreBackupFromFile,
  deleteDatabaseBackup,
  BackupItem,
} from "@/actions/backupActions";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

export default function BackupTab() {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [dbSize, setDbSize] = useState<string>(isEn ? "Calculating..." : "جاري الحساب...");
  const [serverBackupDir, setServerBackupDir] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [customNote, setCustomNote] = useState<string>("");


  // Auto-backup configuration state (stored in localStorage)
  const [backupFrequency, setBackupFrequency] = useState<"DAILY" | "WEEKLY" | "STARTUP" | "OFF">("DAILY");
  const [customClientPath, setCustomClientPath] = useState<string>("");
  const [autoDownloadEnabled, setAutoDownloadEnabled] = useState<boolean>(true);
  const [lastAutoBackupDate, setLastAutoBackupDate] = useState<string>("");
  const [scheduleSavedToast, setScheduleSavedToast] = useState<boolean>(false);

  // Restore confirmation modal
  const [restoreConfirmModal, setRestoreConfirmModal] = useState<{
    isOpen: boolean;
    fileName: string;
  }>({ isOpen: false, fileName: "" });

  // Notifications
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load backups list from server
  const loadBackups = async () => {
    try {
      setLoading(true);
      const res = await getDatabaseBackups();
      if (res.success) {
        setBackups(res.backups);
        setDbSize(res.dbSizeFormatted);
        setServerBackupDir(res.backupsDirPath);
      }
    } catch (err: any) {
      console.error("Error loading backups:", err);
    } finally {
      setLoading(false);
    }
  };

  // Initial load and auto-schedule check
  useEffect(() => {
    loadBackups();

    // Load saved client settings from localStorage
    try {
      const savedFreq = localStorage.getItem("erp_backup_freq") as any;
      if (savedFreq) setBackupFrequency(savedFreq);

      const savedPath = localStorage.getItem("erp_backup_custom_client_path");
      if (savedPath) setCustomClientPath(savedPath);

      const savedAutoDl = localStorage.getItem("erp_backup_auto_download");
      if (savedAutoDl !== null) setAutoDownloadEnabled(savedAutoDl === "true");

      const savedLastAuto = localStorage.getItem("erp_backup_last_auto_ts");
      if (savedLastAuto) {
        const d = new Date(parseInt(savedLastAuto, 10));
        setLastAutoBackupDate(d.toLocaleString("ar-EG"));
      }

      // Check auto-backup due status
      checkAndRunAutoBackup(savedFreq || "DAILY", savedAutoDl !== "false");
    } catch (e) {
      console.warn("Could not access localStorage for backup settings:", e);
    }
  }, []);

  // Automatic schedule execution check
  const checkAndRunAutoBackup = async (
    frequency: "DAILY" | "WEEKLY" | "STARTUP" | "OFF",
    shouldDownload: boolean
  ) => {
    if (frequency === "OFF") return;

    try {
      const lastTsStr = localStorage.getItem("erp_backup_last_auto_ts");
      const lastTs = lastTsStr ? parseInt(lastTsStr, 10) : 0;
      const now = Date.now();

      let isDue = false;
      if (frequency === "STARTUP") {
        // Run once per app session / restart if at least 1 hour passed
        isDue = now - lastTs > 1000 * 60 * 60;
      } else if (frequency === "DAILY") {
        // Daily: every 24 hours
        isDue = now - lastTs > 1000 * 60 * 60 * 24;
      } else if (frequency === "WEEKLY") {
        // Weekly: every 7 days
        isDue = now - lastTs > 1000 * 60 * 60 * 24 * 7;
      }

      if (isDue) {
        console.log(`[AutoBackup] Triggering automated scheduled backup (${frequency})...`);
        const result = await createDatabaseBackup(isEn ? `Scheduled Auto Backup (${frequency})` : `نسخة احتياطية دورية آلية (${frequency})`);
        if (result.success) {
          localStorage.setItem("erp_backup_last_auto_ts", now.toString());
          setLastAutoBackupDate(new Date(now).toLocaleString("ar-EG"));
          loadBackups();

          // Auto-trigger browser download if enabled
          if (shouldDownload && result.backup) {
            triggerFileDownload(`/api/backup/download?file=${encodeURIComponent(result.backup.fileName)}`);
          }

          setFeedback({
            type: "info",
            text: isEn ? `Scheduled backup completed successfully (${result.backup?.fileName || ""})` : `تم تنفيذ النسخ الاحتياطي الدوري المجدول بنجاح (${result.backup?.fileName || ""})`,
          });
        }
      }
    } catch (err) {
      console.warn("[AutoBackup] Check error:", err);
    }
  };

  const triggerFileDownload = (url: string) => {
    const link = document.createElement("a");
    link.href = url;
    link.download = "";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Handle Save Auto Schedule Settings
  const handleSaveScheduleSettings = () => {
    try {
      localStorage.setItem("erp_backup_freq", backupFrequency);
      localStorage.setItem("erp_backup_custom_client_path", customClientPath);
      localStorage.setItem("erp_backup_auto_download", autoDownloadEnabled.toString());

      setScheduleSavedToast(true);
      setTimeout(() => setScheduleSavedToast(false), 3000);

      setFeedback({
        type: "success",
        text: tx("تم حفظ إعدادات الجدولة الآلية ومسار المجلد بنجاح!", "Auto-schedule settings and folder path saved successfully!"),
      });
    } catch {
      setFeedback({
        type: "error",
        text: tx("تعذر حفظ الإعدادات في متصفحك.", "Could not save settings in your browser."),
      });
    }
  };

  // Handle Manual Backup Creation
  const handleCreateManualBackup = async () => {
    setActionLoading(true);
    setFeedback(null);
    try {
      const note = customNote.trim() || tx("نسخة احتياطية يدوية من لوحة التحكم", "Manual backup from control panel");
      const res = await createDatabaseBackup(note);
      if (res.success) {
        setCustomNote("");
        setFeedback({
          type: "success",
          text: isEn ? `🎉 Backup created successfully: ${res.backup?.fileName || ""}` : `🎉 تم إنشاء النسخة الاحتياطية بنجاح: ${res.backup?.fileName || ""}`,
        });
        loadBackups();

        // Optional prompt to auto-download immediately
        if (res.backup) {
          triggerFileDownload(`/api/backup/download?file=${encodeURIComponent(res.backup.fileName)}`);
        }
      } else {
        setFeedback({
          type: "error",
          text: res.error || tx("فشل أثناء إنشاء النسخة الاحتياطية.", "Failed to create backup."),
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || tx("حدث خطأ غير متوقع أثناء أخذ النسخة الاحتياطية.", "An unexpected error occurred while taking the backup."),
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Restore Execution
  const handleExecuteRestore = async (fileName: string) => {
    setActionLoading(true);
    setRestoreConfirmModal({ isOpen: false, fileName: "" });
    setFeedback({
      type: "info",
      text: tx("جاري استعادة قاعدة البيانات وأخذ نسخة أمان...", "Restoring database and taking a safety backup..."),
    });

    try {
      const res = await restoreBackupFromFile(fileName);
      if (res.success) {
        setFeedback({
          type: "success",
          text: `🎉 ${res.message || tx("تم استعادة قاعدة البيانات بنجاح!", "Database restored successfully!")}`,
        });
        loadBackups();
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      } else {
        setFeedback({
          type: "error",
          text: res.error || tx("فشل أثناء استعادة النسخة الاحتياطية.", "Failed to restore backup."),
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || tx("حدث خطأ أثناء استعادة النسخة.", "An error occurred while restoring the backup."),
      });
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Delete Backup
  const handleDeleteBackup = async (fileName: string) => {
    if (!confirm(isEn ? `Are you sure you want to permanently delete backup (${fileName})?` : `هل أنت متأكد من رغبتك في حذف ملف النسخة (${fileName}) نهائياً؟`)) {
      return;
    }
    setActionLoading(true);
    try {
      const res = await deleteDatabaseBackup(fileName);
      if (res.success) {
        setFeedback({ type: "success", text: res.message || tx("تم حذف الملف بنجاح.", "File deleted successfully.") });
        loadBackups();
      } else {
        setFeedback({ type: "error", text: res.error || tx("فشل حذف الملف.", "Failed to delete file.") });
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err?.message || tx("حدث خطأ أثناء الحذف.", "An error occurred during deletion.") });
    } finally {
      setActionLoading(false);
    }
  };

  // Handle File Upload and Restore (.db)
  const handleFileUploadAndRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith(".db") && !file.name.endsWith(".bak")) {
      alert(tx("يرجى اختيار ملف قاعدة بيانات سليم بصيغة (.db أو .bak)", "Please select a valid database file (.db or .bak)"));
      return;
    }

    if (!confirm(isEn ? `Important Security Notice:\nYou are about to restore the system from external file:\n"${file.name}"\n\nThe system will take a safety backup before replacement. Continue?` : `تنبيه أمان هام:\nأنت على وشك استعادة المنظومة من الملف الخارجي:\n"${file.name}"\n\nسيقوم النظام بأخذ نسخة أمان قبل الاستبدال. هل تود المتابعة؟`)) {
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setActionLoading(true);
    setFeedback({ type: "info", text: tx("جاري رفع واستعادة ملف النسخة الاحتياطية الخارجي...", "Uploading and restoring external backup file...") });

    try {
      const formData = new FormData();
      formData.append("backupFile", file);

      const resp = await fetch("/api/backup/upload-restore", {
        method: "POST",
        body: formData,
      });

      const data = await resp.json();

      if (data.success) {
        setFeedback({
          type: "success",
          text: `🎉 ${data.message || tx("تم استعادة كافة بيانات المنظومة بنجاح!", "All system data restored successfully!")}`,
        });
        loadBackups();
        setTimeout(() => {
          window.location.reload();
        }, 1500);
      } else {
        setFeedback({
          type: "error",
          text: data.error || tx("فشل استيراد الملف وقاعدة البيانات.", "Failed to import file and database."),
        });
      }
    } catch (err: any) {
      setFeedback({
        type: "error",
        text: err?.message || tx("حدث خطأ أثناء رفع ملف النسخة.", "An error occurred while uploading backup file."),
      });
    } finally {
      setActionLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px", direction: "rtl", fontFamily: "var(--font-cairo), Cairo, sans-serif" }}>
      {/* 1. Header Banner - Clean Crisp White Card */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          padding: "24px 28px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "14px",
              background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.75rem",
              boxShadow: "0 6px 16px rgba(2, 132, 199, 0.25)",
            }}
          >
            💾
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("النسخ الاحتياطي الشامل وإدارة أمان البيانات (Database Backup & Security)", "Database Backup & Security Management")}
            </h2>
            <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "0.82rem", fontWeight: "600" }}>
              {tx("حماية بيانات بنك الدم، الجدولة الآلية (يومياً / أسبوعياً)، التنزيل التلقائي، واستعادة البيانات الآمنة", "Protect blood bank data, automated scheduling (daily / weekly), auto-download, and secure restore")}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <a
            href="/api/backup/download?live=1"
            className="btn"
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              background: "#ffffff",
              border: "1px solid #0284c7",
              color: "#0284c7",
              fontWeight: "700",
              fontSize: "0.82rem",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              textDecoration: "none",
            }}
            title={tx("تنزيل نسخة حية فورية من قاعدة البيانات الحالية مباشرة على جهازك", "Download live backup directly to your device")}
          >
            <span>⬇️</span>
            <span>{tx("تحميل النسخة الحية", "Download Live Backup")}</span>
          </a>

          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={actionLoading}
            className="btn"
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              background: "#f1f5f9",
              border: "1px solid #cbd5e1",
              color: "#334155",
              fontWeight: "700",
              fontSize: "0.82rem",
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
            title={tx("استيراد واستعادة ملف نسخة احتياطية من جهازك", "Import and restore backup file from your device")}
          >
            <span>🔄</span>
            <span>{tx("استعادة ملف (.db)", "Restore File (.db)")}</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUploadAndRestore}
            accept=".db,.bak"
            style={{ display: "none" }}
          />
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          style={{
            padding: "14px 18px",
            borderRadius: "12px",
            fontSize: "0.92rem",
            fontWeight: "700",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            background:
              feedback.type === "success"
                ? "#ecfdf5"
                : feedback.type === "error"
                ? "#fef2f2"
                : "#eff6ff",
            color:
              feedback.type === "success"
                ? "#065f46"
                : feedback.type === "error"
                ? "#991b1b"
                : "#1e40af",
            border: `1px solid ${
              feedback.type === "success"
                ? "#a7f3d0"
                : feedback.type === "error"
                ? "#fecaca"
                : "#bfdbfe"
            }`,
          }}
        >
          <span>{feedback.type === "success" ? "✓" : feedback.type === "error" ? "✕" : "ℹ"}</span>
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 2. Key Metrics Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
        <div style={{ background: "#ffffff", borderRadius: "14px", padding: "18px 20px", border: "1px solid #e2e8f0", borderTop: "4px solid #0284c7" }}>
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("حجم قاعدة البيانات الحالية", "Current Database Size")}</div>
          <div style={{ fontSize: "1.45rem", fontWeight: "800", color: "#0f172a", marginTop: "6px" }}>{dbSize}</div>
          <div style={{ fontSize: "0.75rem", color: "#0284c7", marginTop: "4px", fontWeight: "600" }}>SQLite Database Engine (dev.db)</div>
        </div>

        <div style={{ background: "#ffffff", borderRadius: "14px", padding: "18px 20px", border: "1px solid #e2e8f0", borderTop: "4px solid #10b981" }}>
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("إجمالي النسخ المحفوظة بالأرشيف", "Total Archived Backups")}</div>
          <div style={{ fontSize: "1.45rem", fontWeight: "800", color: "#0f172a", marginTop: "6px" }}>{backups.length} {tx("نسخة", "Backup(s)")}</div>
          <div style={{ fontSize: "0.75rem", color: "#059669", marginTop: "4px", fontWeight: "600" }}>{tx("أحدث 25 نسخة محفوظة بأمان", "Latest 25 Backups Stored Safely")}</div>
        </div>

        <div style={{ background: "#ffffff", borderRadius: "14px", padding: "18px 20px", border: "1px solid #e2e8f0", borderTop: "4px solid #8b5cf6" }}>
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("الجدولة الحالية للنسخ الدوري", "Current Periodic Backup Schedule")}</div>
          <div style={{ fontSize: "1.45rem", fontWeight: "800", color: "#0f172a", marginTop: "6px" }}>
            {backupFrequency === "DAILY" ? tx("يومي (كل 24 س)", "Daily (every 24h)") :
             backupFrequency === "WEEKLY" ? tx("أسبوعي (كل 7 أيام)", "Weekly (every 7 days)") :
             backupFrequency === "STARTUP" ? tx("عند بدء التشغيل", "On Startup") : tx("معطل", "Disabled")}
          </div>
          <div style={{ fontSize: "0.75rem", color: "#6d28d9", marginTop: "4px", fontWeight: "600" }}>
            {lastAutoBackupDate ? isEn ? `Last Auto Backup: ${lastAutoBackupDate}` : `آخر نسخة آلية: ${lastAutoBackupDate}` : tx("جاهز للتنفيذ الآلي", "Ready for Auto Execution")}
          </div>
        </div>

        <div style={{ background: "#ffffff", borderRadius: "14px", padding: "18px 20px", border: "1px solid #e2e8f0", borderTop: "4px solid #e11d48" }}>
          <div style={{ fontSize: "0.82rem", color: "#64748b", fontWeight: "700" }}>{tx("أمان الاستعادة الفوري", "Instant Restore Safety")}</div>
          <div style={{ fontSize: "1.2rem", fontWeight: "800", color: "#059669", marginTop: "8px" }}>
            {tx("🛡️ حماية مضاعفة مفعلة", "🛡️ Double Protection Active")}
          </div>
          <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "4px", fontWeight: "600" }}>
            {tx("أخذ نسخة أمان تلقائية قبل كل استعادة", "Auto safety backup before every restore")}
          </div>
        </div>
      </div>

      {/* 3. Main Operational Sections: Manual Backup + Auto-Schedule Configuration */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
        {/* Card A: إنشاء نسخة فورية */}
        <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
            <span style={{ fontSize: "1.2rem" }}>⚡</span>
            <div>
              <h3 style={{ margin: 0, fontSize: "0.98rem", fontWeight: "800", color: "#0f172a" }}>
                {tx("إنشاء نسخة احتياطية فورية الآن", "Create Instant Backup Now")}
              </h3>
              <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "0.78rem" }}>
                {tx("يتم إنشاء لقطة كاملة لقاعدة البيانات وحفظها في مجلد الأرشيف فوراً", "A full database snapshot is created and saved to the archive folder immediately")}
              </p>
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.88rem", color: "#334155" }}>
              {tx("ملاحظة النسخة (اختياري)", "Backup Note (optional)")}
            </label>
            <input
              type="text"
              className="input-field"
              placeholder={tx("مثال: قبل إغلاق حسابات الشهر / قبل التحديث", "e.g. Before month-end close / Before update")}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              style={{ width: "100%", padding: "10px 14px", borderRadius: "10px", border: "1px solid #cbd5e1" }}
            />
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={handleCreateManualBackup}
              disabled={actionLoading}
              className="btn btn-primary"
              style={{
                flex: 1,
                padding: "12px",
                borderRadius: "10px",
                background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
                border: "none",
                fontWeight: "800",
                fontSize: "0.92rem",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
              }}
            >
              <span>💾</span>
              <span>{actionLoading ? tx("جاري إنشاء النسخة...", "Creating Backup...") : tx("إنشاء وحفظ النسخة فوراً", "Create & Save Backup Now")}</span>
            </button>
          </div>

          <div style={{ marginTop: "14px", padding: "10px 14px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0", fontSize: "0.78rem", color: "#64748b" }}>
            {tx("📁 مسار الحفظ على الخادم:", "📁 Server Save Path:")} <span style={{ fontFamily: "monospace", direction: "ltr", display: "inline-block", fontWeight: "700", color: "#0f172a" }}>{serverBackupDir || "F:\\ERB_System\\Backups"}</span>
          </div>
        </div>

        {/* Card B: جدولة الباكب وتحديد مسار المجلد على جهاز العميل */}
        <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "24px" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <span style={{ fontSize: "1.2rem" }}>⏱️</span>
              <div>
                <h3 style={{ margin: 0, fontSize: "0.98rem", fontWeight: "800", color: "#0f172a" }}>
                  {tx("الجدولة الآلية ومسار الحفظ للعميل", "Automated Scheduling & Client Save Path")}
                </h3>
                <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "0.78rem" }}>
                  {tx("تحديد التكرار الزمني وتنزيل النسخ دورياً إلى جهاز العميل", "Set periodic frequency and auto-download backups to client device")}
                </p>
              </div>
            </div>

            {scheduleSavedToast && (
              <span style={{ fontSize: "0.8rem", color: "#059669", background: "#ecfdf5", padding: "4px 10px", borderRadius: "8px", fontWeight: "700" }}>
                {tx("✓ تم الحفظ", "✓ Saved")}
              </span>
            )}
          </div>

          {/* تكرار النسخ */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                {tx("تكرار النسخ الاحتياطي الدوري *", "Periodic Backup Frequency *")}
              </label>
              <select
                className="input-field"
                value={backupFrequency}
                onChange={(e) => setBackupFrequency(e.target.value as any)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", fontWeight: "700" }}
              >
                <option value="DAILY">{tx("📅 يومي (كل 24 ساعة - مستحسن)", "📅 Daily (every 24 hours - recommended)")}</option>
                <option value="WEEKLY">{tx("📆 أسبوعي (كل 7 أيام)", "📆 Weekly (every 7 days)")}</option>
                <option value="STARTUP">{tx("🚀 عند كل بدء تشغيل للمنظومة", "🚀 On Every System Startup")}</option>
                <option value="OFF">{tx("🚫 إيقاف الجدولة الآلية (يدوي فقط)", "🚫 Disable Auto Schedule (Manual Only)")}</option>
              </select>
            </div>

            <div>
              <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
                {tx("تنزيل تلقائي لجهاز العميل", "Auto-Download to Client Device")}
              </label>
              <div
                onClick={() => setAutoDownloadEnabled(!autoDownloadEnabled)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "9px 14px",
                  background: autoDownloadEnabled ? "rgba(2, 132, 199, 0.08)" : "#f8fafc",
                  border: autoDownloadEnabled ? "1px solid #0284c7" : "1px solid #cbd5e1",
                  borderRadius: "10px",
                  cursor: "pointer",
                  height: "42px",
                }}
              >
                <input
                  type="checkbox"
                  checked={autoDownloadEnabled}
                  onChange={() => {}}
                  style={{ cursor: "pointer", width: "16px", height: "16px" }}
                />
                <span style={{ fontSize: "0.82rem", fontWeight: "700", color: autoDownloadEnabled ? "#0284c7" : "#64748b" }}>
                  {autoDownloadEnabled ? tx("مفعل (تنزيل تلقائي)", "Enabled (Auto Download)") : tx("غير مفعل", "Disabled")}
                </span>
              </div>
            </div>
          </div>

          {/* مسار الحفظ المفضل على جهاز العميل */}
          <div style={{ marginBottom: "16px" }}>
            <label style={{ display: "block", marginBottom: "6px", fontWeight: "700", fontSize: "0.85rem", color: "#334155" }}>
              {tx("مسار مجلد الحفظ المفضل على جهاز العميل (Local/Network Folder)", "Preferred Save Folder Path on Client Device (Local/Network Folder)")}
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="e.g. D:\ERP_Backups or C:\Users\Admin\Desktop\Backups"
              value={customClientPath}
              onChange={(e) => setCustomClientPath(e.target.value)}
              style={{ width: "100%", padding: "9px 12px", borderRadius: "10px", border: "1px solid #cbd5e1", direction: "ltr", textAlign: "left", fontFamily: "monospace", fontSize: "0.85rem" }}
            />
            <small style={{ color: "#64748b", fontSize: "0.75rem", display: "block", marginTop: "4px" }}>
              {tx("💡 يتم حفظ الملفات تلقائياً في مجلد التنزيلات ثم يمكنك توجيهها أو مزامنتها مع هذا المجلد.", "💡 Files are automatically saved to the Downloads folder; you can redirect or sync them with this folder.")}
            </small>
          </div>

          <button
            onClick={handleSaveScheduleSettings}
            className="btn"
            style={{
              width: "100%",
              padding: "10px",
              background: "#10b981",
              color: "white",
              fontWeight: "800",
              fontSize: "0.88rem",
              borderRadius: "10px",
              border: "none",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            <span>✓</span>
            <span>{tx("حفظ إعدادات الجدولة والمسار", "Save Schedule & Path Settings")}</span>
          </button>
        </div>
      </div>

      {/* 4. Backups Archive Table */}
      <div style={{ background: "#ffffff", borderRadius: "16px", border: "1px solid #e2e8f0", padding: "20px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("سجل وأرشيف النسخ الاحتياطية المتوفرة", "Backup Archive & History")}
            </h3>
            <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "0.78rem" }}>
              {tx("يمكنك تحميل أي نسخة لجهازك، أو استعادتها فوراً مع أخذ نسخة أمان تلقائية", "Download any backup to your device, or restore it instantly with an automatic safety backup")}
            </p>
          </div>

          <button
            onClick={loadBackups}
            disabled={loading}
            className="btn btn-sm"
            style={{ background: "#f8fafc", border: "1px solid #cbd5e1", color: "#475569", fontWeight: "700" }}
          >
            {loading ? tx("جاري التحديث...", "Loading...") : tx("تحديث القائمة 🔄", "Refresh List 🔄")}
          </button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right" }}>
            <thead>
              <tr style={{ background: "#f8fafc", borderBottom: "2px solid #e2e8f0", color: "#475569", fontSize: "0.86rem" }}>
                <th style={{ padding: "12px" }}>{tx("اسم ملف النسخة", "Backup File Name")}</th>
                <th style={{ padding: "12px" }}>{tx("تاريخ ووقت الإنشاء", "Date & Time Created")}</th>
                <th style={{ padding: "12px" }}>{tx("حجم الملف", "File Size")}</th>
                <th style={{ padding: "12px" }}>{tx("النوع", "Type")}</th>
                <th style={{ padding: "12px" }}>{tx("ملاحظات التوثيق", "Notes")}</th>
                <th style={{ padding: "12px", textAlign: "center" }}>{tx("الإجراءات", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {backups.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                    {loading ? tx("جاري فحص أرشيف النسخ الاحتياطية...", "Checking backup archive...") : tx("لا توجد نسخ احتياطية مسجلة بعد في مجلد Backups.", "No backups recorded yet in the Backups folder.")}
                  </td>
                </tr>
              ) : (
                backups.map((b) => (
                  <tr key={b.fileName} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "0.88rem" }}>
                    <td style={{ padding: "12px", fontFamily: "monospace", fontWeight: "700", color: "#0f172a", direction: "ltr", textAlign: "right" }}>
                      📁 {b.fileName}
                    </td>
                    <td style={{ padding: "12px", color: "#475569", fontSize: "0.84rem" }}>
                      {b.dateFormatted}
                    </td>
                    <td style={{ padding: "12px", fontWeight: "700", color: "#0284c7" }}>
                      {b.sizeFormatted}
                    </td>
                    <td style={{ padding: "12px" }}>
                      <span
                        style={{
                          padding: "3px 8px",
                          borderRadius: "8px",
                          fontSize: "0.75rem",
                          fontWeight: "800",
                          background: b.type === "AUTO" ? "rgba(139, 92, 246, 0.1)" : "rgba(2, 132, 199, 0.1)",
                          color: b.type === "AUTO" ? "#7c3aed" : "#0284c7",
                        }}
                      >
                        {b.type === "AUTO" ? tx("آلي دوري", "Auto Periodic") : tx("يدوي معتمد", "Manual")}
                      </span>
                    </td>
                    <td style={{ padding: "12px", color: "#64748b", fontSize: "0.84rem" }}>
                      {b.note || tx("نسخة احتياطية للمنظومة", "System Backup")}
                    </td>
                    <td style={{ padding: "12px", textAlign: "center" }}>
                      <div style={{ display: "flex", gap: "6px", justifyContent: "center" }}>
                        <a
                          href={`/api/backup/download?file=${encodeURIComponent(b.fileName)}`}
                          className="btn btn-sm"
                          style={{
                            background: "#ffffff",
                            border: "1px solid #cbd5e1",
                            color: "#0f172a",
                            fontWeight: "700",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                          title={tx("تنزيل الملف لجهازك", "Download to Your Device")}
                        >
                          <span>⬇️</span>
                          <span>{tx("تحميل", "Download")}</span>
                        </a>

                        <button
                          onClick={() => setRestoreConfirmModal({ isOpen: true, fileName: b.fileName })}
                          disabled={actionLoading}
                          className="btn btn-sm"
                          style={{
                            background: "rgba(16, 185, 129, 0.1)",
                            border: "1px solid #10b981",
                            color: "#059669",
                            fontWeight: "800",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                          }}
                          title={tx("استعادة قاعدة البيانات من هذه النسخة", "Restore Database from this Backup")}
                        >
                          <span>🔄</span>
                          <span>{tx("استعادة", "Restore")}</span>
                        </button>

                        <button
                          onClick={() => handleDeleteBackup(b.fileName)}
                          disabled={actionLoading}
                          className="btn btn-sm btn-outline-danger"
                          style={{ padding: "4px 8px", borderRadius: "6px" }}
                          title={tx("حذف هذه النسخة", "Delete this Backup")}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirmation Modal for Restore */}
      {restoreConfirmModal.isOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "18px",
              width: "100%",
              maxWidth: "480px",
              padding: "24px 28px",
              boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.35)",
              border: "1px solid #e2e8f0",
            }}
          >
            <div style={{ textAlign: "center", marginBottom: "16px" }}>
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "50%",
                  background: "#fef3c7",
                  color: "#d97706",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.8rem",
                  margin: "0 auto 12px",
                }}
              >
                ⚠️
              </div>
              <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: "800", color: "#0f172a" }}>
                {tx("تأكيد استعادة قاعدة البيانات", "Confirm Database Restore")}
              </h3>
              <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: "0.88rem" }}>
                {tx("أنت على وشك استعادة بيانات المنظومة من النسخة:", "You are about to restore system data from backup:")}
              </p>
              <div
                style={{
                  background: "#f1f5f9",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  fontFamily: "monospace",
                  fontWeight: "700",
                  color: "#0f172a",
                  marginTop: "8px",
                  direction: "ltr",
                  fontSize: "0.85rem",
                }}
              >
                {restoreConfirmModal.fileName}
              </div>
            </div>

            <div
              style={{
                background: "#ecfdf5",
                border: "1px solid #a7f3d0",
                borderRadius: "10px",
                padding: "12px",
                fontSize: "0.8rem",
                color: "#065f46",
                marginBottom: "20px",
                lineHeight: "1.5",
              }}
            >
              {tx("🛡️ إجراء الأمان التلقائي: سيقوم النظام تلقائياً بأخذ نسخة أمان كاملة لقاعدة البيانات الحالية قبل بدء الاستبدال لضمان عدم ضياع أي بيانات.", "🛡️ Auto Safety Action: The system will automatically take a full safety backup of the current database before restoration to ensure no data loss.")}
            </div>

            <div style={{ display: "flex", gap: "10px" }}>
              <button
                onClick={() => setRestoreConfirmModal({ isOpen: false, fileName: "" })}
                className="btn"
                style={{ flex: 1, padding: "10px", background: "#f1f5f9", color: "#475569", fontWeight: "700" }}
              >{tx("إلغاء", "Cancel")}</button>
              <button
                onClick={() => handleExecuteRestore(restoreConfirmModal.fileName)}
                className="btn"
                style={{ flex: 1, padding: "10px", background: "#059669", color: "white", fontWeight: "800", border: "none" }}
              >
                {tx("تأكيد الاستعادة الآن 🔄", "Confirm Restore Now 🔄")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
