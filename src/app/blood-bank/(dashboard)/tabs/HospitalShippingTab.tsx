"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { useBloodBankLanguage } from "../../context/BloodBankLanguageContext";

interface HospitalShippingTabProps {
  units: any[];
  onRefresh?: () => void;
  onUnitsUpdated?: () => void;
}

interface OrderComponentItem {
  component: string;
  labelAr: string;
  labelEn: string;
  quantity: number;
}

const HOSPITAL_ORDER_COMPONENTS: Omit<OrderComponentItem, "quantity">[] = [
  { component: "Packed Rbcs sagM", labelAr: "كرات دم حمراء مكدسة (Packed RBCs)", labelEn: "Packed RBCs (SAGM)" },
  { component: "FFP", labelAr: "بلازما طازجة مجمدة (FFP)", labelEn: "Fresh Frozen Plasma (FFP)" },
  { component: "FP", labelAr: "بلازما مجمدة (FP)", labelEn: "Frozen Plasma (FP)" },
  { component: "Platelets", labelAr: "صفائح دموية مركزة (Platelets)", labelEn: "Platelets Concentrate (PLT)" },
  { component: "CRYO", labelAr: "كرايو راسب بارد (CRYO)", labelEn: "Cryoprecipitate (CRYO)" },
  { component: "Whole Blood", labelAr: "دم كامل (Whole Blood)", labelEn: "Whole Blood" },
];

interface HospitalOrder {
  id: string;
  orderNumber: string;
  facilityName: string;
  orderDate: string;
  priority: "URGENT" | "24_HOURS";
  componentNeeded: string;
  componentItems?: OrderComponentItem[];
  bloodGroupNeeded: string[]; // يدعم فصائل متعددة أو ["ALL"] لجميع الفصائل
  unitsCount: number;
  status: "PENDING" | "SHIPPED";
  shippedBagNumbers?: string[];
  deliveryNoteNumber?: string;
  shippedAt?: string;
}

export default function HospitalShippingTab({
  units = [],
  onRefresh,
}: HospitalShippingTabProps) {
  const { isEn, tx, formatComponent, formatBloodGroup, formatStatus, formatDate, formatDateTime, translateText } = useBloodBankLanguage();
  // طلبيات افتراضية واقعية للمستشفيات (الشيخ زايد، الصفا، القاهرة الفاطمية...)
  const [orders, setOrders] = useState<HospitalOrder[]>([
    {
      id: "ord-1",
      orderNumber: "000420",
      facilityName: isEn ? "Sheikh Zayed Al Nahyan Hospital" : "مستشفى الشيخ زايد آل نهيان",
      orderDate: new Date().toISOString(),
      priority: "24_HOURS",
      componentNeeded: "Packed Rbcs sagM",
      bloodGroupNeeded: ["A+"],
      unitsCount: 2,
      status: "PENDING",
    },
    {
      id: "ord-2",
      orderNumber: "000557",
      facilityName: isEn ? "Al Safa Specialized Hospital" : "مستشفى الصفا التخصصي",
      orderDate: new Date(Date.now() - 3600000).toISOString(),
      priority: "URGENT",
      componentNeeded: "FFP",
      bloodGroupNeeded: ["B+"],
      unitsCount: 1,
      status: "PENDING",
    },
    {
      id: "ord-3",
      orderNumber: "000554",
      facilityName: isEn ? "Cairo Fatimid Hospital" : "مستشفى القاهرة الفاطمية",
      orderDate: new Date(Date.now() - 7200000).toISOString(),
      priority: "URGENT",
      componentNeeded: "Packed Rbcs sagM",
      bloodGroupNeeded: ["O+"],
      unitsCount: 2,
      status: "SHIPPED",
      deliveryNoteNumber: "191905411",
      shippedBagNumbers: ["4545", "111"],
      shippedAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedOrderForShipment, setSelectedOrderForShipment] = useState<HospitalOrder | null>(null);
  const [selectedBagsForOrder, setSelectedBagsForOrder] = useState<string[]>([]);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeMsg, setBarcodeMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const barcodeRef = useRef<HTMLInputElement>(null);
  const [activeDeliveryNoteToPrint, setActiveDeliveryNoteToPrint] = useState<{ order: HospitalOrder; units: any[] } | null>(null);
  const [orderPriorityFilter, setOrderPriorityFilter] = useState<"ALL" | "PENDING" | "URGENT" | "SHIPPED">("ALL");

  const defaultHospitals = [
    "مستشفى الشيخ زايد آل نهيان",
    "مستشفى الصفا التخصصي",
    "مستشفى القاهرة الفاطمية",
    "مستشفى مصر للطيران",
    "مستشفى 15 مايو النموذجي",
    "مستشفى مصر الدولي",
    "مستشفى المروة التخصصي",
    "الهيئة العامة للتأمين الصحي",
    "المعهد القومي للأورام",
  ];
  const [customHospitals, setCustomHospitals] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("bb_custom_hospitals");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [addingHospital, setAddingHospital] = useState(false);
  const [newHospitalName, setNewHospitalName] = useState("");
  const allHospitals = useMemo(
    () => Array.from(new Set([...defaultHospitals, ...customHospitals])),
    [customHospitals]
  );

  const handleAddCustomHospital = () => {
    const trimmed = newHospitalName.trim();
    if (!trimmed) return;
    if (!allHospitals.includes(trimmed)) {
      const updated = [...customHospitals, trimmed];
      setCustomHospitals(updated);
      try {
        localStorage.setItem("bb_custom_hospitals", JSON.stringify(updated));
      } catch {}
    }
    setNewOrderForm((prev) => ({ ...prev, facilityName: trimmed }));
    setNewHospitalName("");
    setAddingHospital(false);
  };

  // فورم الطلبية الجديدة
  const [newOrderForm, setNewOrderForm] = useState({
    facilityName: "مستشفى الشيخ زايد آل نهيان",
    priority: "24_HOURS" as "URGENT" | "24_HOURS",
    bloodGroupNeeded: ["A+"] as string[],
    componentQuantities: {
      "Packed Rbcs sagM": 1,
      "FFP": 0,
      "FP": 0,
      "Platelets": 0,
      "CRYO": 0,
      "Whole Blood": 0,
    } as Record<string, number>,
  });

  const availableStockUnits = useMemo(() => {
    return (Array.isArray(units) ? units : []).filter((u) => u && u.status === "AVAILABLE");
  }, [units]);

  const pendingOrders = useMemo(() => orders.filter((o) => o.status === "PENDING"), [orders]);
  const displayedPendingOrders = useMemo(
    () => (orderPriorityFilter === "URGENT" ? pendingOrders.filter((o) => o.priority === "URGENT") : pendingOrders),
    [pendingOrders, orderPriorityFilter]
  );
  const shippedOrders = useMemo(() => orders.filter((o) => o.status === "SHIPPED"), [orders]);

  const totalRequestedBags = useMemo(
    () => Object.values(newOrderForm.componentQuantities).reduce((sum, q) => sum + (Number(q) || 0), 0),
    [newOrderForm.componentQuantities]
  );

  // ========== منطق الباركود ==========
  // عند فتح modal الشحن: أعد ضبط الباركود وركّز على الحقل
  useEffect(() => {
    if (selectedOrderForShipment) {
      setBarcodeInput("");
      setBarcodeMsg(null);
      setTimeout(() => barcodeRef.current?.focus(), 150);
    }
  }, [selectedOrderForShipment]);

  const handleBarcodeScan = (raw: string) => {
    const scanned = raw.trim();
    if (!scanned) return;

    // ابحث عن الكيس بـ bagNumber أو lineNo
    const found = availableStockUnits.find(
      (u) => u.bagNumber === scanned || u.lineNo === scanned || u.id === scanned
    );

    if (!found) {
      setBarcodeMsg({ text: tx(`❌ لم يُعثر على كيس بالرقم: ${scanned}`, `❌ No unit found with barcode: ${scanned}`), ok: false });
      setBarcodeInput("");
      return;
    }

    const alreadySelected = selectedBagsForOrder.includes(found.bagNumber);
    if (alreadySelected) {
      // إلغاء التحديد إذا تم مسحه مرة ثانية
      setSelectedBagsForOrder(selectedBagsForOrder.filter((b) => b !== found.bagNumber));
      setBarcodeMsg({ text: tx(`↩️ تم إلغاء تحديد الكيس #${found.bagNumber}`, `↩️ Deselected bag #${found.bagNumber}`), ok: false });
    } else {
      setSelectedBagsForOrder([...selectedBagsForOrder, found.bagNumber]);
      setBarcodeMsg({ text: tx(`✅ تم إضافة الكيس #${found.bagNumber} — ${found.bloodGroup} — ${found.component}`, `✅ Added bag #${found.bagNumber} — ${found.bloodGroup} — ${found.component}`), ok: true });
    }

    setBarcodeInput("");
    // امسح الرسالة بعد 3 ثوانٍ
    setTimeout(() => setBarcodeMsg(null), 3000);
    barcodeRef.current?.focus();
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedItems: OrderComponentItem[] = HOSPITAL_ORDER_COMPONENTS
      .map((c) => ({
        ...c,
        quantity: Number(newOrderForm.componentQuantities[c.component]) || 0,
      }))
      .filter((item) => item.quantity > 0);

    if (selectedItems.length === 0) {
      alert(tx("يرجى تحديد كمية لكيس واحد على الأقل من الدم أو المشتقات.", "Please specify a quantity of at least 1 bag for blood or a component."));
      return;
    }

    if (newOrderForm.bloodGroupNeeded.length === 0) {
      alert(tx("يرجى اختيار فصيلة دم واحدة على الأقل أو تحديد \"جميع الفصائل\".", "Please select at least one blood group or choose \"All Blood Groups\"."));
      return;
    }

    const totalCount = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
    const summaryLabel = selectedItems.map((item) => `${item.component} (${item.quantity})`).join(" + ");

    const newOrd: HospitalOrder = {
      id: "ord-" + Date.now(),
      orderNumber: "000" + Math.floor(100 + Math.random() * 900),
      facilityName: newOrderForm.facilityName,
      orderDate: new Date().toISOString(),
      priority: newOrderForm.priority,
      componentNeeded: summaryLabel,
      componentItems: selectedItems,
      bloodGroupNeeded: newOrderForm.bloodGroupNeeded,
      unitsCount: totalCount,
      status: "PENDING",
    };
    setOrders([newOrd, ...orders]);
    setShowAddModal(false);
  };

  const handleOpenShippingModal = (order: HospitalOrder) => {
    setSelectedOrderForShipment(order);
    // تصفية أكياس مقترحة متطابقة
    const candidates = availableStockUnits
      .filter(
        (u) =>
          order.bloodGroupNeeded.includes("ALL") ||
          order.bloodGroupNeeded.includes(u.bloodGroup)
      )
      .slice(0, order.unitsCount);
    setSelectedBagsForOrder(candidates.map((c) => c.bagNumber));
  };

  const handleConfirmShipment = () => {
    if (!selectedOrderForShipment) return;
    if (selectedBagsForOrder.length === 0) {
      alert(tx("يرجى اختيار كيس دم واحد على الأقل لصرفه للمستشفى.", "Please select at least one blood unit to ship to the hospital."));
      return;
    }

    const delivNoteNum = "19190" + Math.floor(100 + Math.random() * 900);
    const updatedOrder: HospitalOrder = {
      ...selectedOrderForShipment,
      status: "SHIPPED",
      deliveryNoteNumber: delivNoteNum,
      shippedBagNumbers: selectedBagsForOrder,
      shippedAt: new Date().toISOString(),
    };

    setOrders(orders.map((o) => (o.id === selectedOrderForShipment.id ? updatedOrder : o)));

    // تجهيز لطباعة إذن التسليم فوراً
    const shippedUnitObjects = units.filter((u) => selectedBagsForOrder.includes(u.bagNumber));
    setActiveDeliveryNoteToPrint({ order: updatedOrder, units: shippedUnitObjects });
    setSelectedOrderForShipment(null);
  };

  const handlePrintDeliveryNote = (order: HospitalOrder) => {
    const bagObjs = units.filter((u) => (order.shippedBagNumbers || []).includes(u.bagNumber));
    const printWin = window.open("", "_blank");
    if (!printWin) return;

    const html = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8" />
          <title>${isEn ? "Official Delivery Note" : "إذن تسليم رسمي"} - ${order.deliveryNoteNumber || "DELIVERY NOTE"}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 28px; direction: rtl; color: #0f172a; }
            .header { border-bottom: 2px solid #be123c; padding-bottom: 14px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: center; }
            .logo-title { font-size: 18px; font-weight: 900; color: #881337; margin: 0; }
            .meta { font-size: 13px; color: #334155; line-height: 1.8; margin-bottom: 18px; background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0; }
            table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 12px; }
            th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: right; }
            th { background: #f1f5f9; font-weight: 800; color: #1e293b; }
            .badge { padding: 2px 6px; border-radius: 4px; font-weight: 800; }
            .signatures { margin-top: 48px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 20px; font-size: 12px; text-align: center; }
            .sig-box { border-top: 1px dashed #64748b; padding-top: 8px; }
          </style>
        </head>
        <body>
          <div class="header">
            <div>
              <div class="logo-title">${isEn ? "National Blood Transfusion Services — Central Blood Bank" : "خدمات نقل الدم القومية — بنك الدم المركزي"}</div>
              <div style="font-size: 12px; color: #64748b; margin-top: 2px;">National Blood Transfusion Services — Distribution Dept.</div>
            </div>
            <div style="text-align: left;">
              <div style="font-size: 16px; font-weight: 900; color: #be123c;">${isEn ? "OFFICIAL DELIVERY & SHIPPING NOTE" : "إذن تسليم وشحن (DELIVERY NOTE)"}</div>
              <div style="font-size: 14px; font-weight: 800; font-family: monospace;">#${order.deliveryNoteNumber || "191905411"}</div>
            </div>
          </div>

          <div class="meta">
            <div style="display: flex; justify-content: space-between;">
              <div><strong>${isEn ? "Requesting Hospital / Facility:" : "المستشفى / الجهة الطالبة:"}</strong> ${translateText(order.facilityName)}</div>
              <div><strong>${isEn ? "Order Number:" : "رقم الطلبية:"}</strong> #${order.orderNumber}</div>
            </div>
            <div style="display: flex; justify-content: space-between; margin-top: 6px;">
              <div><strong>${isEn ? "Shipment Date & Time:" : "تاريخ ووقت الشحن:"}</strong> ${formatDateTime(order.shippedAt || order.orderDate)}</div>
              <div><strong>${isEn ? "Priority Level:" : "درجة الأولوية:"}</strong> ${order.priority === "URGENT" ? (isEn ? "🚨 Emergency / Urgent" : "🚨 طوارئ عاجلة") : (isEn ? "⏳ Routine / 24 Hours" : "⏳ 24 ساعة")}</div>
            </div>
          </div>

          <h3 style="font-size: 14px; margin: 16px 0 8px; color: #0f172a;">${isEn ? "Shipped Blood Units & Clinical Components:" : "بيانات أكياس الدم والمشتقات المسلمة:"}</h3>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>${isEn ? "Component" : "نوع المشتق الطبي (Component)"}</th>
                <th>${isEn ? "Group" : "الفصيلة (Group)"}</th>
                <th>${isEn ? "Unit # / Barcode" : "رقم الكيس / الباركود (Unit Number)"}</th>
                <th>${isEn ? "Collected" : "تاريخ السحب (Collected)"}</th>
                <th>${isEn ? "Expiry" : "تاريخ الصلاحية (Expiry)"}</th>
                <th>${isEn ? "Volume" : "الحجم"}</th>
              </tr>
            </thead>
            <tbody>
              ${bagObjs
                .map(
                  (b, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${b.component || order.componentNeeded}</strong></td>
                  <td style="font-weight: 900; color: #be123c;">${b.bloodGroup || order.bloodGroupNeeded}</td>
                  <td style="font-family: monospace; font-weight: 800;">#${b.bagNumber}</td>
                  <td>${new Date(b.receivedDate || b.createdAt).toLocaleDateString("ar-EG")}</td>
                  <td>${new Date(b.expiryDate).toLocaleDateString("ar-EG")}</td>
                  <td>${b.volumeMl || 300} ${isEn ? "mL" : "مل"}</td>
                </tr>
              `
                )
                .join("")}
            </tbody>
          </table>

          <div style="margin-top: 14px; font-size: 11px; color: #64748b; background: #fff1f2; padding: 8px 12px; border-radius: 6px; border: 1px solid #fecdd3;">
            ${isEn ? "⚠️ <strong>Transfusion Safety Declaration:</strong> All blood units listed above have undergone mandatory serological screening and are verified 100% negative for viral markers. Units are transported under certified cold-chain protocol." : "⚠️ <strong>إقرار أمان نقل الدم:</strong> تم فحص كافة الأكياس الموضحة أعلاه سيرولوجياً والتأكد من خلوها تماماً من الفيروسات وصلاحيتها للنقل البشري، ونُقلت تحت درجات حرارة قياسية وسلسلة تبريد معتمدة."}
          </div>

          <div class="signatures">
            <div class="sig-box">
              ${isEn ? "<strong>Blood Bank Dispatcher</strong><br/><br/>Name: .................................<br/>Signature: ................................." : "<strong>مسؤول صرف وتوزيع بنك الدم</strong><br/><br/>الاسم: .................................<br/>التوقيع: ................................."}
            </div>
            <div class="sig-box">
              ${isEn ? "<strong>Receiving Hospital Delegate</strong><br/><br/>Name: .................................<br/>ID Number: .........................." : "<strong>مندوب المستشفى المستلم</strong><br/><br/>الاسم: .................................<br/>رقم البطاقة: .........................."}
            </div>
            <div class="sig-box">
              ${isEn ? "<strong>Authorized Blood Bank Stamp</strong><br/><br/>(Official Seal / Center Stamp)" : "<strong>خاتم بنك الدم المعتمد</strong><br/><br/>(خاتم شعار الجمهورية / المركز)"}
            </div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `;
    printWin.document.write(html);
    printWin.document.close();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {/* Top Banner */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          padding: "10px 14px",
          border: "1px solid #e2e8f0",
          boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.2rem",
              boxShadow: "0 4px 10px rgba(217, 119, 6, 0.25)",
            }}
          >
            🚚
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: "1.05rem", fontWeight: "800", color: "#0f172a" }}>
              {tx("شحن وتوزيع المستشفيات الخارجية (UNIT SHIPPING & DELIVERY)", "Hospital Shipping & Distribution Logistics")}
            </h2>
            <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: "0.74rem", fontWeight: "600" }}>
              {tx("إدارة طلبيات المستشفيات والمراكز الإقليمية، وتوليد أذون التسليم الرسمية المعتمدة (Delivery Notes)", "Manage external hospital blood requisitions and generate official authorized delivery notes")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          style={{
            background: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
            color: "#ffffff",
            border: "none",
            padding: "6px 14px",
            borderRadius: "8px",
            fontWeight: "800",
            fontSize: "0.78rem",
            cursor: "pointer",
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            boxShadow: "0 2px 8px rgba(217, 119, 6, 0.25)",
          }}
        >
          <span>➕</span>
          <span>{tx("تسجيل طلبية مستشفى جديدة", "New Hospital Requisition")}</span>
        </button>
      </div>

      {/* 4 Stats Cards (clickable to filter pending/shipped tables) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "8px" }}>
        <button
          type="button"
          onClick={() => setOrderPriorityFilter((prev) => (prev === "PENDING" ? "ALL" : "PENDING"))}
          style={{
            background: orderPriorityFilter === "PENDING" ? "#fffbeb" : "#ffffff",
            borderRadius: "10px",
            padding: "8px 12px",
            border: orderPriorityFilter === "PENDING" ? "2px solid #d97706" : "1px solid #e2e8f0",
            cursor: "pointer",
            textAlign: isEn ? "left" : "right",
            outline: "none",
            boxShadow: orderPriorityFilter === "PENDING" ? "0 0 0 3px rgba(217,119,6,0.12)" : "none",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ color: "#64748b", fontSize: "0.72rem", fontWeight: "700" }}>{tx("طلبيات معلقة بانتظار الشحن", "Pending Requisitions")}</div>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#d97706", marginTop: "2px" }}>
            {pendingOrders.length} {tx("طلبية", "Orders")}
          </div>
          <small style={{ color: "#b45309", fontSize: "0.68rem", fontWeight: "700" }}>{tx("قيد التجهيز والصرف", "Awaiting Dispatch")}</small>
        </button>

        <button
          type="button"
          onClick={() => setOrderPriorityFilter((prev) => (prev === "URGENT" ? "ALL" : "URGENT"))}
          style={{
            background: orderPriorityFilter === "URGENT" ? "#fff1f2" : "#ffffff",
            borderRadius: "10px",
            padding: "8px 12px",
            border: orderPriorityFilter === "URGENT" ? "2px solid #be123c" : "1px solid #e2e8f0",
            cursor: "pointer",
            textAlign: isEn ? "left" : "right",
            outline: "none",
            boxShadow: orderPriorityFilter === "URGENT" ? "0 0 0 3px rgba(190,18,60,0.14)" : "none",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ color: "#64748b", fontSize: "0.72rem", fontWeight: "700" }}>{tx("طلبيات طوارئ عاجلة (Urgent)", "Emergency Urgent Orders")}</div>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#be123c", marginTop: "2px" }}>
            {pendingOrders.filter((o) => o.priority === "URGENT").length} {tx("طلبية", "Orders")}
          </div>
          <small style={{ color: "#be123c", fontSize: "0.68rem", fontWeight: "700" }}>{tx("تتطلب صرف فوري", "Requires Immediate Issue")}</small>
        </button>

        <button
          type="button"
          onClick={() => setOrderPriorityFilter((prev) => (prev === "SHIPPED" ? "ALL" : "SHIPPED"))}
          style={{
            background: orderPriorityFilter === "SHIPPED" ? "#eff6ff" : "#ffffff",
            borderRadius: "10px",
            padding: "8px 12px",
            border: orderPriorityFilter === "SHIPPED" ? "2px solid #2563eb" : "1px solid #e2e8f0",
            cursor: "pointer",
            textAlign: isEn ? "left" : "right",
            outline: "none",
            boxShadow: orderPriorityFilter === "SHIPPED" ? "0 0 0 3px rgba(37,99,235,0.14)" : "none",
            transition: "all 0.15s ease",
          }}
        >
          <div style={{ color: "#64748b", fontSize: "0.72rem", fontWeight: "700" }}>{tx("أذون التسليم الصادرة", "Issued Delivery Notes")}</div>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#2563eb", marginTop: "2px" }}>
            {shippedOrders.length} {tx("إذن", "Notes")}
          </div>
          <small style={{ color: "#2563eb", fontSize: "0.68rem", fontWeight: "700" }}>{tx("أذون شحن معتمدة", "Approved Delivery Notes")}</small>
        </button>

        <div style={{ background: "#ffffff", borderRadius: "10px", padding: "8px 12px", border: "1px solid #e2e8f0" }}>
          <div style={{ color: "#64748b", fontSize: "0.72rem", fontWeight: "700" }}>{tx("رصيد الأكياس المتاح للشحن", "Available Stock for Shipping")}</div>
          <div style={{ fontSize: "1.25rem", fontWeight: "900", color: "#059669", marginTop: "2px" }}>
            {availableStockUnits.length} {tx("كيس", "Bags")}
          </div>
          <small style={{ color: "#059669", fontSize: "0.68rem", fontWeight: "700" }}>{tx("جاهز للصرف الطبي", "Ready for Clinical Dispatch")}</small>
        </div>
      </div>

      {/* SECTION 1: الطلبيات المعلقة بانتظار الشحن (PENDING ORDERS RECEIVED) */}
      {orderPriorityFilter !== "SHIPPED" && (
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #fde68a",
          padding: "10px 14px",
          boxShadow: "0 1px 4px rgba(0, 0, 0, 0.02)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
          <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: "800", color: "#92400e", display: "flex", alignItems: "center", gap: "6px" }}>
            <span>📋</span>
            <span>{tx("طلبيات المستشفيات الواردة بانتظار الشحن والتسليم", "Incoming Hospital Orders Awaiting Dispatch")} ({pendingOrders.length})</span>
          </h3>
        </div>

        {pendingOrders.length === 0 ? (
          <div style={{ padding: "16px", textAlign: "center", color: "#059669", background: "#f0fdf4", borderRadius: "8px", border: "1px dashed #86efac" }}>
            <span style={{ fontSize: "1.3rem" }}>✅</span>
            <div style={{ fontWeight: "800", marginTop: "2px", fontSize: "0.85rem" }}>
              {tx("تم صرف وشحن كافة طلبيات المستشفيات المسجلة بنجاح.", "All registered hospital orders have been dispatched successfully.")}
            </div>
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.74rem" }}>
              <thead>
                <tr style={{ background: "#fffbeb", color: "#92400e", fontSize: "0.73rem", borderBottom: "1px solid #fde68a" }}>
                  <th style={{ padding: "4px 8px" }}>{tx("رقم الطلبية (Order)", "Order #")}</th>
                  <th style={{ padding: "4px 8px" }}>{tx("التاريخ والوقت", "Date & Time")}</th>
                  <th style={{ padding: "4px 8px" }}>{tx("المستشفى / الجهة الطالبة", "Requesting Hospital")}</th>
                  <th style={{ padding: "4px 8px" }}>{tx("المشتق والفصيلة", "Component & Group")}</th>
                  <th style={{ padding: "4px 8px" }}>{tx("الكمية المطلوبة", "Quantity Needed")}</th>
                  <th style={{ padding: "4px 8px" }}>{tx("الأولوية (Priority)", "Priority")}</th>
                  <th style={{ padding: "4px 8px", textAlign: "center" }}>{tx("إجراء الشحن", "Dispatch Action")}</th>
                </tr>
              </thead>
              <tbody>
                {displayedPendingOrders.map((ord) => (
                  <tr key={ord.id} style={{ borderBottom: "1px solid #fef3c7", fontSize: "0.75rem" }}>
                    <td style={{ padding: "4px 8px", fontWeight: "900", fontFamily: "monospace", color: "#0f172a" }}>
                      #{ord.orderNumber}
                    </td>
                    <td style={{ padding: "4px 8px", color: "#64748b", fontSize: "0.72rem" }}>
                      {new Date(ord.orderDate).toLocaleString("ar-EG")}
                    </td>
                    <td style={{ padding: "4px 8px", fontWeight: "800", color: "#0f172a" }}>
                      {ord.facilityName}
                    </td>
                    <td style={{ padding: "4px 8px" }}>
                      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px" }}>
                        <span style={{ fontWeight: "800", color: "#be123c", marginLeft: "4px" }}>
                          {Array.isArray(ord.bloodGroupNeeded)
                            ? ord.bloodGroupNeeded.includes("ALL")
                              ? tx("جميع الفصائل", "All Groups")
                              : ord.bloodGroupNeeded.join(" / ")
                            : ord.bloodGroupNeeded}
                        </span>
                        {ord.componentItems && ord.componentItems.length > 0 ? (
                          ord.componentItems.map((ci) => (
                            <span
                              key={ci.component}
                              style={{
                                background: "#fff1f2",
                                color: "#9f1239",
                                border: "1px solid #fecdd3",
                                borderRadius: "6px",
                                padding: "1px 6px",
                                fontSize: "0.70rem",
                                fontWeight: "700",
                              }}
                            >
                              {isEn ? ci.labelEn : ci.component} × {ci.quantity}
                            </span>
                          ))
                        ) : (
                          <span style={{ color: "#475569" }}>{ord.componentNeeded}</span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: "4px 8px", fontWeight: "800" }}>
                      {ord.unitsCount} {tx("كيس", "Bags")}
                    </td>
                    <td style={{ padding: "4px 8px" }}>
                      <span
                        style={{
                          padding: "2px 6px",
                          borderRadius: "4px",
                          fontWeight: "800",
                          fontSize: "0.70rem",
                          background: ord.priority === "URGENT" ? "#fee2e2" : "#f1f5f9",
                          color: ord.priority === "URGENT" ? "#b91c1c" : "#475569",
                        }}
                      >
                        {ord.priority === "URGENT" ? tx("🚨 طوارئ (Urgent)", "🚨 Urgent") : tx("⏳ 24 ساعة (Routine)", "⏳ Routine (24h)")}
                      </span>
                    </td>
                    <td style={{ padding: "4px 8px", textAlign: "center" }}>
                      <button
                        type="button"
                        onClick={() => handleOpenShippingModal(ord)}
                        style={{
                          background: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
                          color: "#ffffff",
                          border: "none",
                          padding: "4px 10px",
                          borderRadius: "6px",
                          fontWeight: "800",
                          fontSize: "0.72rem",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        <span>🚚</span>
                        <span>{tx("صرف وشحن", "Dispatch")}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      )}

      {/* SECTION 2: سجل أذون التسليم الصادرة (DELIVERY NOTES ARCHIVE) */}
      {orderPriorityFilter !== "PENDING" && orderPriorityFilter !== "URGENT" && (
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          border: "1px solid #e2e8f0",
          padding: "10px 14px",
          boxShadow: "0 1px 4px rgba(0, 0, 0, 0.02)",
        }}
      >
        <h3 style={{ margin: "0 0 8px", fontSize: "0.95rem", fontWeight: "800", color: "#0f172a", display: "flex", alignItems: "center", gap: "6px" }}>
          <span>📦</span>
          <span>{tx("أرشيف أذون التسليم والشحن المعتمدة (DELIVERY NOTES ARCHIVE)", "Approved Delivery Notes Archive")}</span>
        </h3>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "right", fontSize: "0.74rem" }}>
            <thead>
              <tr style={{ background: "#f8fafc", color: "#475569", fontSize: "0.73rem", borderBottom: "1px solid #e2e8f0" }}>
                <th style={{ padding: "4px 8px" }}>{tx("رقم إذن التسليم (Delivery Note)", "Delivery Note #")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("التاريخ والوقت", "Date & Time")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("المستشفى الطالبة", "Hospital")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("الأكياس المشحونة", "Shipped Units")}</th>
                <th style={{ padding: "4px 8px" }}>{tx("الحالة", "Status")}</th>
                <th style={{ padding: "4px 8px", textAlign: "center" }}>{tx("طباعة الإذن", "Print Note")}</th>
              </tr>
            </thead>
            <tbody>
              {shippedOrders.map((ord) => (
                <tr key={ord.id} style={{ borderBottom: "1px solid #f1f5f9", fontSize: "0.75rem" }}>
                  <td style={{ padding: "4px 8px", fontWeight: "900", fontFamily: "monospace", color: "#be123c" }}>
                    #{ord.deliveryNoteNumber || "191905411"}
                  </td>
                  <td style={{ padding: "4px 8px", color: "#64748b", fontSize: "0.72rem" }}>
                    {new Date(ord.shippedAt || ord.orderDate).toLocaleString("ar-EG")}
                  </td>
                  <td style={{ padding: "4px 8px", fontWeight: "800", color: "#0f172a" }}>
                    {ord.facilityName}
                  </td>
                  <td style={{ padding: "4px 8px" }}>
                    <div style={{ display: "flex", gap: "3px", flexWrap: "wrap" }}>
                      {(ord.shippedBagNumbers || []).map((bag) => (
                        <span
                          key={bag}
                          style={{
                            background: "#f1f5f9",
                            padding: "1px 5px",
                            borderRadius: "4px",
                            fontSize: "0.70rem",
                            fontFamily: "monospace",
                            fontWeight: "700",
                          }}
                        >
                          #{bag}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td style={{ padding: "4px 8px" }}>
                    <span style={{ background: "#ecfdf5", color: "#047857", padding: "2px 6px", borderRadius: "4px", fontWeight: "800", fontSize: "0.70rem" }}>
                      {tx("تم التسليم ✅", "Delivered ✅")}
                    </span>
                  </td>
                  <td style={{ padding: "4px 8px", textAlign: "center" }}>
                    <button
                      type="button"
                      onClick={() => handlePrintDeliveryNote(ord)}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #cbd5e1",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        fontWeight: "700",
                        fontSize: "0.72rem",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "3px",
                      }}
                    >
                      <span>🖨️</span>
                      <span>{tx("طباعة إذن", "Print Note")}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* MODAL 1: تسجيل طلبية مستشفى جديدة */}
      {showAddModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.7)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px",
          }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "16px",
              padding: "20px",
              maxWidth: "580px",
              width: "100%",
              maxHeight: "92vh",
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              direction: isEn ? "ltr" : "rtl",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "1.4rem" }}>🏥</span>
                <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "#0f172a" }}>
                  {tx("تسجيل طلبية مستشفى جديدة (ORDER DATA)", "New Hospital Blood Requisition (Order Data)")}
                </h3>
              </div>
              <button type="button" onClick={() => setShowAddModal(false)} style={{ background: "#f1f5f9", border: "none", borderRadius: "50%", width: "32px", height: "32px", cursor: "pointer", fontWeight: "bold" }}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateOrder} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px", gap: "8px" }}>
                  <label style={{ fontSize: "0.82rem", fontWeight: "700", color: "#334155" }}>
                    {tx("المستشفى أو الجهة الطالبة (Ordering Facility):", "Ordering Hospital / Health Facility:")}
                  </label>
                  <button
                    type="button"
                    onClick={() => setAddingHospital(!addingHospital)}
                    style={{
                      background: addingHospital ? "#fee2e2" : "#eff6ff",
                      border: `1px solid ${addingHospital ? "#fecaca" : "#bfdbfe"}`,
                      color: addingHospital ? "#b91c1c" : "#1d4ed8",
                      padding: "2px 8px",
                      borderRadius: "6px",
                      fontSize: "0.72rem",
                      fontWeight: "800",
                      cursor: "pointer",
                    }}
                  >
                    {addingHospital ? tx("✕ إلغاء", "✕ Cancel") : tx("➕ إضافة مستشفى جديدة", "➕ Add New Hospital")}
                  </button>
                </div>

                {addingHospital && (
                  <div style={{ display: "flex", gap: "6px", marginBottom: "8px" }}>
                    <input
                      type="text"
                      value={newHospitalName}
                      onChange={(e) => setNewHospitalName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCustomHospital();
                        }
                      }}
                      placeholder={tx("اكتب اسم المستشفى الجديدة...", "Enter new hospital name...")}
                      style={{ flex: 1, padding: "7px 10px", borderRadius: "8px", border: "1.5px solid #2563eb", fontSize: "0.85rem", fontWeight: "700" }}
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomHospital}
                      style={{ background: "#2563eb", color: "#ffffff", border: "none", padding: "7px 12px", borderRadius: "8px", fontWeight: "800", fontSize: "0.80rem", cursor: "pointer" }}
                    >
                      ✓ {tx("إضافة", "Add")}
                    </button>
                  </div>
                )}

                <select
                  value={newOrderForm.facilityName}
                  onChange={(e) => setNewOrderForm({ ...newOrderForm, facilityName: e.target.value })}
                  style={{ width: "100%", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.88rem" }}
                >
                  {allHospitals.map((h) => (
                    <option key={h} value={h}>
                      {translateText(h)}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "4px" }}>
                    {tx("درجة الأولوية (Priority):", "Priority Level:")}
                  </label>
                  <select
                    value={newOrderForm.priority}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, priority: e.target.value as any })}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "0.88rem" }}
                  >
                    <option value="URGENT">{tx("🚨 طوارئ عاجلة (Urgent)", "🚨 Urgent / Emergency")}</option>
                    <option value="24_HOURS">{tx("⏳ خلال 24 ساعة (Routine)", "⏳ Routine (24 Hours)")}</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: "700", color: "#334155", marginBottom: "6px" }}>
                    {tx("فصيلة الدم المطلوبة:", "Required Blood Group:")}
                  </label>

                  {/* زر جميع الفصائل */}
                  <button
                    type="button"
                    onClick={() => {
                      const isAll = newOrderForm.bloodGroupNeeded.includes("ALL");
                      setNewOrderForm({ ...newOrderForm, bloodGroupNeeded: isAll ? [] : ["ALL"] });
                    }}
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      marginBottom: "8px",
                      borderRadius: "8px",
                      border: newOrderForm.bloodGroupNeeded.includes("ALL") ? "2px solid #dc2626" : "1.5px solid #cbd5e1",
                      background: newOrderForm.bloodGroupNeeded.includes("ALL") ? "#fee2e2" : "#f8fafc",
                      color: newOrderForm.bloodGroupNeeded.includes("ALL") ? "#b91c1c" : "#475569",
                      fontWeight: "800",
                      fontSize: "0.82rem",
                      cursor: "pointer",
                      textAlign: "center",
                    }}
                  >
                    🩸 {tx("جميع الفصائل", "All Blood Groups")}
                    {newOrderForm.bloodGroupNeeded.includes("ALL") && " ✓"}
                  </button>

                  {/* checkboxes الفصائل */}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px" }}>
                    {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => {
                      const isChecked = newOrderForm.bloodGroupNeeded.includes("ALL") || newOrderForm.bloodGroupNeeded.includes(bg);
                      const isDisabled = newOrderForm.bloodGroupNeeded.includes("ALL");
                      return (
                        <label
                          key={bg}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "5px 8px",
                            borderRadius: "7px",
                            border: isChecked ? "1.5px solid #dc2626" : "1px solid #e2e8f0",
                            background: isChecked ? "#fff1f2" : "#fff",
                            cursor: isDisabled ? "default" : "pointer",
                            fontSize: "0.82rem",
                            fontWeight: isChecked ? "800" : "600",
                            color: isChecked ? "#b91c1c" : "#475569",
                            opacity: isDisabled ? 0.6 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={isDisabled}
                            checked={isChecked}
                            onChange={(e) => {
                              const groups = newOrderForm.bloodGroupNeeded.filter(g => g !== "ALL");
                              if (e.target.checked) {
                                setNewOrderForm({ ...newOrderForm, bloodGroupNeeded: [...groups, bg] });
                              } else {
                                setNewOrderForm({ ...newOrderForm, bloodGroupNeeded: groups.filter(g => g !== bg) });
                              }
                            }}
                            style={{ accentColor: "#dc2626", width: "14px", height: "14px" }}
                          />
                          {bg}
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div style={{ background: "#f8fafc", border: "1.5px solid #e2e8f0", borderRadius: "12px", padding: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
                  <label style={{ fontSize: "0.85rem", fontWeight: "800", color: "#0f172a", margin: 0 }}>
                    🩸 {tx("الدم ومشتقاته والكمية المطلوبة لكل نوع:", "Blood & Components — Set Quantity per Type:")}
                  </label>
                  <span style={{
                    background: totalRequestedBags > 0 ? "#fef3c7" : "#fee2e2",
                    color: totalRequestedBags > 0 ? "#92400e" : "#b91c1c",
                    padding: "2px 10px",
                    borderRadius: "999px",
                    fontSize: "0.75rem",
                    fontWeight: "800",
                  }}>
                    {tx("الإجمالي:", "Total:")} {totalRequestedBags} {tx("كيس", "Bags")}
                  </span>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {HOSPITAL_ORDER_COMPONENTS.map((comp) => {
                    const qty = newOrderForm.componentQuantities[comp.component] || 0;
                    const isSelected = qty > 0;
                    const updateQty = (nextVal: number) => {
                      const clamped = Math.max(0, Math.min(50, nextVal));
                      setNewOrderForm((prev) => ({
                        ...prev,
                        componentQuantities: {
                          ...prev.componentQuantities,
                          [comp.component]: clamped,
                        },
                      }));
                    };
                    return (
                      <div
                        key={comp.component}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "10px",
                          padding: "8px 12px",
                          borderRadius: "10px",
                          backgroundColor: isSelected ? "#fffbeb" : "#ffffff",
                          border: isSelected ? "1.5px solid #f59e0b" : "1px solid #e2e8f0",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1 }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => updateQty(e.target.checked ? 1 : 0)}
                            style={{ width: "16px", height: "16px", accentColor: "#d97706", cursor: "pointer" }}
                          />
                          <span style={{ fontSize: "0.84rem", fontWeight: isSelected ? "800" : "600", color: isSelected ? "#92400e" : "#334155" }}>
                            {isEn ? comp.labelEn : comp.labelAr}
                          </span>
                        </div>

                        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                          <button
                            type="button"
                            onClick={() => updateQty(qty - 1)}
                            style={{
                              width: "28px",
                              height: "28px",
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              fontWeight: "900",
                              cursor: "pointer",
                              color: "#334155",
                            }}
                          >
                            −
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={qty}
                            onChange={(e) => updateQty(parseInt(e.target.value, 10) || 0)}
                            style={{
                              width: "54px",
                              textAlign: "center",
                              padding: "4px 6px",
                              borderRadius: "6px",
                              border: isSelected ? "1.5px solid #d97706" : "1px solid #cbd5e1",
                              fontSize: "0.88rem",
                              fontWeight: "800",
                              color: isSelected ? "#92400e" : "#64748b",
                              backgroundColor: "#ffffff",
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => updateQty(qty + 1)}
                            style={{
                              width: "28px",
                              height: "28px",
                              borderRadius: "6px",
                              border: "1px solid #cbd5e1",
                              background: "#f8fafc",
                              fontWeight: "900",
                              cursor: "pointer",
                              color: "#334155",
                            }}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ position: "sticky", bottom: 0, background: "#ffffff", paddingTop: "10px", borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "4px" }}>
                <button type="button" onClick={() => setShowAddModal(false)} style={{ background: "#f1f5f9", border: "none", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: "700" }}>
                  {tx("إلغاء", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={totalRequestedBags === 0}
                  style={{
                    background: totalRequestedBags === 0 ? "#cbd5e1" : "#d97706",
                    color: "white",
                    border: "none",
                    padding: "8px 20px",
                    borderRadius: "8px",
                    cursor: totalRequestedBags === 0 ? "not-allowed" : "pointer",
                    fontWeight: "800",
                  }}
                >
                  {tx(`حفظ الطلبية وإدراجها للشحن (${totalRequestedBags} كيس)`, `Save Requisition & Queue (${totalRequestedBags} Bags)`)}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: تجهيز وصرف الشحنة واختيار الأكياس */}
      {selectedOrderForShipment && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.7)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "16px",
          }}
          onClick={() => setSelectedOrderForShipment(null)}
        >
          <div
            style={{
              backgroundColor: "#ffffff",
              borderRadius: "16px",
              padding: "24px",
              maxWidth: "560px",
              width: "100%",
              direction: "rtl",
              boxShadow: "0 20px 25px -5px rgba(0,0,0,0.1)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", borderBottom: "1px solid #f1f5f9", paddingBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span style={{ fontSize: "1.4rem" }}>🚚</span>
                <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: "800", color: "#0f172a" }}>
                  {tx("تجهيز شحنة مستشفى: ", "Prepare Shipment for: ")}{translateText(selectedOrderForShipment.facilityName)}
                </h3>
              </div>
              <button type="button" onClick={() => setSelectedOrderForShipment(null)} style={{ background: "#f1f5f9", border: "none", borderRadius: "50%", width: "32px", height: "32px", cursor: "pointer", fontWeight: "bold" }}>
                ✕
              </button>
            </div>

            <p style={{ fontSize: "0.84rem", color: "#64748b", margin: "0 0 14px" }}>
              {tx("حدد الأكياس المراد صرفها من الثلاجة (المطلوب: ", "Select units to dispense from inventory (Required: ")}{selectedOrderForShipment.unitsCount} {tx("كيس فصيلة", "units of group")} {
                Array.isArray(selectedOrderForShipment.bloodGroupNeeded)
                  ? selectedOrderForShipment.bloodGroupNeeded.includes("ALL")
                    ? tx("جميع الفصائل", "All Groups")
                    : selectedOrderForShipment.bloodGroupNeeded.join(" / ")
                  : selectedOrderForShipment.bloodGroupNeeded
              }):
            </p>

            {/* ===== حقل مسح الباركود ===== */}
            <div style={{ marginBottom: "14px" }}>
              <label style={{ display: "block", fontSize: "0.80rem", fontWeight: "700", color: "#334155", marginBottom: "6px" }}>
                📷 {tx("امسح باركود الكيس أو أدخل رقمه يدوياً:", "Scan bag barcode or enter number manually:")}
              </label>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <input
                  ref={barcodeRef}
                  type="text"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleBarcodeScan(barcodeInput);
                    }
                  }}
                  placeholder={tx("رقم الكيس / الباركود...", "Bag number / barcode...")}
                  style={{
                    flex: 1,
                    padding: "9px 14px",
                    borderRadius: "10px",
                    border: "2px solid #3b82f6",
                    fontSize: "0.95rem",
                    fontFamily: "monospace",
                    letterSpacing: "0.05em",
                    outline: "none",
                    background: "#f0f9ff",
                    direction: "ltr",
                    textAlign: "left",
                  }}
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => handleBarcodeScan(barcodeInput)}
                  style={{
                    padding: "9px 16px",
                    borderRadius: "10px",
                    border: "none",
                    background: "linear-gradient(135deg, #3b82f6, #1d4ed8)",
                    color: "white",
                    fontWeight: "800",
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  {tx("إضافة ✓", "Add ✓")}
                </button>
              </div>

              {/* رسالة نتيجة المسح */}
              {barcodeMsg && (
                <div style={{
                  marginTop: "6px",
                  padding: "6px 12px",
                  borderRadius: "8px",
                  fontSize: "0.80rem",
                  fontWeight: "700",
                  background: barcodeMsg.ok ? "#dcfce7" : "#fee2e2",
                  color: barcodeMsg.ok ? "#15803d" : "#b91c1c",
                  border: `1px solid ${barcodeMsg.ok ? "#86efac" : "#fca5a5"}`,
                }}>
                  {barcodeMsg.text}
                </div>
              )}
            </div>
            {/* ========================= */}

            <div style={{ maxHeight: "240px", overflowY: "auto", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "8px", marginBottom: "16px" }}>
              {availableStockUnits.length === 0 ? (
                <div style={{ padding: "20px", textAlign: "center", color: "#94a3b8" }}>{tx("لا توجد أكياس متاحة بالرصيد حالياً", "No matching units currently available in stock")}</div>
              ) : (
                availableStockUnits.map((u) => {
                  const isChecked = selectedBagsForOrder.includes(u.bagNumber);
                  return (
                    <label
                      key={u.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "8px 12px",
                        borderBottom: "1px solid #f1f5f9",
                        cursor: "pointer",
                        background: isChecked ? "#fffbeb" : "#ffffff",
                        borderRadius: "6px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBagsForOrder([...selectedBagsForOrder, u.bagNumber]);
                            } else {
                              setSelectedBagsForOrder(selectedBagsForOrder.filter((b) => b !== u.bagNumber));
                            }
                          }}
                        />
                        <div>
                          <strong>#{u.bagNumber}</strong> — {u.component}
                          {u.lineNo && <small style={{ color: "#94a3b8", display: "block" }}>{tx("تيوب: ", "Tube: ")}{u.lineNo}</small>}
                        </div>
                      </div>
                      <span style={{ fontWeight: "900", color: "#be123c", fontSize: "0.95rem" }}>
                        {u.bloodGroup}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "0.82rem", color: "#475569" }}>
                {tx("الأكياس المحددة: ", "Selected Units: ")}<strong>{selectedBagsForOrder.length}</strong> {tx("كيس", "Bags")}
              </span>

              <div style={{ display: "flex", gap: "10px" }}>
                <button type="button" onClick={() => setSelectedOrderForShipment(null)} style={{ background: "#f1f5f9", border: "none", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: "700" }}>
                  {tx("إلغاء", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmShipment}
                  style={{
                    background: "linear-gradient(135deg, #059669 0%, #047857 100%)",
                    color: "white",
                    border: "none",
                    padding: "8px 20px",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontWeight: "800",
                  }}
                >
                  {tx("اعتماد الشحن وإصدار إذن التسليم 📄", "Confirm Shipment & Generate Delivery Note 📄")}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

