"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { loginAction } from "@/actions/authActions";

export default function BloodBankLiteLoginPage() {
  const router = useRouter();
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("blood_bank_lang") as "ar" | "en";
      if (saved === "ar" || saved === "en") setLang(saved);
    } catch {}
  }, []);

  const toggleLang = () => {
    const next = lang === "ar" ? "en" : "ar";
    setLang(next);
    try {
      localStorage.setItem("blood_bank_lang", next);
    } catch {}
  };

  const isRtl = lang === "ar";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await loginAction(username, password, "BLOOD_BANK");
      if (res.success) {
        window.location.href = "/blood-bank-lite";
      } else {
        setError(
          res.message ||
            (lang === "en"
              ? "Login failed. Please check your credentials."
              : "فشل تسجيل الدخول. يرجى التحقق من بيانات الدخول.")
        );
      }
    } catch {
      setError(
        lang === "en"
          ? "Server connection error, please try again."
          : "حدث خطأ في الاتصال بالخادم، يرجى المحاولة مرة أخرى."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAutofillBlood = () => {
    setUsername("bloodbank@ERBsystem.com");
    setPassword("Blood123!");
    setError(null);
  };

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #042f2e 0%, #0f766e 45%, #0f172a 100%)",
        padding: "24px 16px",
        fontFamily: isRtl
          ? "var(--font-cairo), Cairo, sans-serif"
          : "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      }}
    >
      <div style={{ width: "100%", maxWidth: "460px" }}>
        {/* Navigation & Language Bar */}
        <div style={{ marginBottom: "14px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <button
            type="button"
            onClick={() => router.push("/")}
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.15)",
              color: "#ccfbf1",
              borderRadius: "8px",
              padding: "6px 14px",
              fontSize: "0.85rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            <span>{isRtl ? "←" : "→"}</span>
            <span>{lang === "en" ? "Back to Home" : "العودة للرئيسية"}</span>
          </button>

          <button
            type="button"
            onClick={toggleLang}
            style={{
              background: "rgba(255,255,255,0.12)",
              border: "1px solid rgba(255,255,255,0.22)",
              color: "#ffffff",
              borderRadius: "8px",
              padding: "6px 12px",
              fontSize: "0.80rem",
              fontWeight: "bold",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "5px",
            }}
          >
            <span>🌐</span>
            <span>{lang === "ar" ? "English" : "العربية"}</span>
          </button>
        </div>

        <div
          style={{
            background: "white",
            borderRadius: "16px",
            boxShadow: "0 20px 40px rgba(0,0,0,0.45)",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              background: "linear-gradient(135deg, #0f766e 0%, #0d9488 100%)",
              color: "white",
              padding: "28px 24px",
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: "60px",
                height: "60px",
                margin: "0 auto 12px",
                borderRadius: "16px",
                background: "rgba(255,255,255,0.18)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "2rem",
              }}
            >
              🩸
            </div>
            <h3 style={{ margin: "0 0 6px 0", fontSize: "1.35rem", fontWeight: "bold", color: "#ffffff" }}>
              {lang === "en" ? "Blood Bank Lite ERP" : "برنامج دم مصغر (Blood Bank Lite)"}
            </h3>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#ccfbf1" }}>
              {lang === "en"
                ? "Streamlined staff login & blood bank operations"
                : "تسجيل دخول الأخصائيين — النسخة المصغرة السريعة"}
            </p>
          </div>

          {/* Form */}
          <div style={{ padding: "24px" }}>
            {error && (
              <div
                style={{
                  background: "#fee2e2",
                  color: "#991b1b",
                  border: "1px solid #f87171",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "0.85rem",
                  marginBottom: "16px",
                }}
              >
                ⚠️ {error}
              </div>
            )}

            <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "bold", fontSize: "0.85rem", color: "#334155" }}>
                  {lang === "en" ? "Username or Email" : "اسم المستخدم أو البريد الإلكتروني"}
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="bloodbank@erbsystem.com"
                  required
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    fontSize: "0.9rem",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", marginBottom: "6px", fontWeight: "bold", fontSize: "0.85rem", color: "#334155" }}>
                  {lang === "en" ? "Password" : "كلمة المرور"}
                </label>
                <div style={{ display: "flex", position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    required
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: isRtl ? "0 8px 8px 0" : "8px 0 0 8px",
                      border: "1px solid #cbd5e1",
                      borderLeft: isRtl ? "none" : undefined,
                      borderRight: !isRtl ? "none" : undefined,
                      fontSize: "0.9rem",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      border: "1px solid #cbd5e1",
                      borderRight: isRtl ? "none" : undefined,
                      borderLeft: !isRtl ? "none" : undefined,
                      borderRadius: isRtl ? "8px 0 0 8px" : "0 8px 8px 0",
                      background: "#f1f5f9",
                      padding: "0 12px",
                      cursor: "pointer",
                      color: "#64748b",
                    }}
                  >
                    {showPassword ? (lang === "en" ? "Hide" : "إخفاء") : (lang === "en" ? "Show" : "عرض")}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{
                  background: "linear-gradient(135deg, #0f766e 0%, #0d9488 100%)",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  padding: "12px",
                  fontSize: "1rem",
                  fontWeight: "bold",
                  cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: "0 4px 12px rgba(15, 118, 110, 0.35)",
                  transition: "all 0.2s",
                  marginTop: "8px",
                }}
              >
                {loading
                  ? lang === "en"
                    ? "Logging in..."
                    : "جاري تسجيل الدخول..."
                  : lang === "en"
                  ? "Sign In"
                  : "تسجيل الدخول"}
              </button>
            </form>

            {/* Test Credentials Autofill */}
            <div style={{ marginTop: "20px", paddingTop: "16px", borderTop: "1px dashed #e2e8f0", textAlign: "center" }}>
              <button
                type="button"
                onClick={handleAutofillBlood}
                style={{
                  background: "#f1f5f9",
                  border: "1px solid #cbd5e1",
                  borderRadius: "6px",
                  padding: "6px 12px",
                  fontSize: "0.8rem",
                  color: "#475569",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <span>🔑</span>
                <span>{lang === "en" ? "Fill Demo Credentials (Specialist)" : "تعبئة بيانات التجربة (أخصائي)"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
