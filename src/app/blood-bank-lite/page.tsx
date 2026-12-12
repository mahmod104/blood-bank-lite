import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getBloodBankLiteBundle } from "@/actions/bloodBankActions";
import { getAuthSession } from "@/actions/authActions";
import { BloodBankLanguageProvider } from "../blood-bank/context/BloodBankLanguageContext";
import BloodBankLiteClient from "./BloodBankLiteClient";

export const dynamic = "force-dynamic";

export default async function BloodBankLitePage() {
  const session = await getAuthSession().catch(() => null);
  if (!session?.authenticated) {
    redirect("/blood-bank-lite/login");
  }

  const bundleRes = await getBloodBankLiteBundle().catch(() => ({
    success: false,
    data: { units: [], issuances: [], donors: [], cases: [], disposalLogs: [], metrics: { totalAvailable: 0 } },
  }));

  const data = bundleRes?.data || {
    units: [],
    issuances: [],
    donors: [],
    cases: [],
    disposalLogs: [],
    metrics: { totalAvailable: 0 },
  };

  return (
    <BloodBankLanguageProvider>
      <Suspense
        fallback={
          <div style={{ minHeight: "60vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px" }}>
            <div className="spinner-border text-danger" role="status" style={{ width: "2.5rem", height: "2.5rem" }} />
            <span style={{ color: "#0f766e", fontWeight: "700", fontSize: "0.95rem" }}>جاري تحميل برنامج دم مصغر...</span>
          </div>
        }
      >
        <BloodBankLiteClient
          initialSession={session}
          initialMetrics={data.metrics}
          initialUnits={data.units}
          initialIssuances={data.issuances}
          initialDonors={data.donors}
          initialCases={data.cases}
          initialDisposalLogs={data.disposalLogs}
        />
      </Suspense>
    </BloodBankLanguageProvider>
  );
}
