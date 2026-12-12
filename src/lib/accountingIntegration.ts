import { prisma } from "@/lib/prisma";

/**
 * دالة مساعدة للحصول على معرف حساب بناءً على الكود (أو بديل افتراضي)
 */
async function getAccountIdByCode(code: string, fallbackCode?: string): Promise<number | null> {
  const account = await prisma.account.findUnique({ where: { code } });
  if (account) return account.id;

  if (fallbackCode) {
    const fallback = await prisma.account.findUnique({ where: { code: fallbackCode } });
    if (fallback) return fallback.id;
  }

  // البحث عن أول حساب من نفس النوع إذا لم يوجد الكود
  const anyMatch = await prisma.account.findFirst({
    where: { code: { startsWith: code.slice(0, 2) }, isParent: false }
  });
  return anyMatch ? anyMatch.id : null;
}

/**
 * توليد رقم قيد يومية متسلسل
 */
async function generateNextEntryNumber(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const count = await prisma.journalEntry.count();
  const nextSeq = (count + 1).toString().padStart(5, "0");
  return `JV-${currentYear}-${nextSeq}`;
}

/**
 * 1. التوجيه المحاسبي الآلي لفواتير المبيعات ونقاط البيع (Sales Invoices & POS)
 * يقوم بإنشاء قيد يومية متوازن:
 * من مذكورين:
 *   - حـ/ النقدية بالصندوق (أو الكاشير) [مدين بالمبلغ المدفوع كاش]
 *   - حـ/ البنك أو الدفع الإلكتروني [مدين بالمبلغ المدفوع بالبطاقة]
 *   - حـ/ العملاء التجاريين [مدين بالمبلغ الآجل المتبقي]
 * إلى مذكورين:
 *   - حـ/ مبيعات المنتجات والسلع [دائن بقيمة المبيعات قبل الضريبة]
 *   - حـ/ ضريبة القيمة المضافة [دائن بقيمة الضريبة]
 * بالإضافة لقيد التكلفة إن وجدت تكلفة بضاعة مباعة:
 *   - من حـ/ تكلفة المبيعات (COGS)
 *   - إلى حـ/ المخزون السلعي
 */
export async function postSaleInvoiceToAccounting(invoiceId: number) {
  try {
    const invoice = await prisma.saleInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        customer: true,
        items: true,
      },
    });

    if (!invoice) return { success: false, error: "الفاتورة غير موجودة" };

    // التأكد من عدم تكرار القيد لنفس الفاتورة
    const existing = await prisma.journalEntry.findFirst({
      where: { refType: "SALES", refNumber: invoice.invoiceNumber },
    });
    if (existing) {
      return { success: true, message: "تم ترحيل الفاتورة محاسبياً من قبل", entryId: existing.id };
    }

    // الحسابات المحاسبية المطلوبة
    const accCash = await getAccountIdByCode("110102", "110101"); // خزينة الكاشير أو الخزينة الرئيسية
    const accBank = await getAccountIdByCode("110103", "110101"); // البنك
    const accReceivable = await getAccountIdByCode("110201");     // العملاء التجاريين
    const accSales = await getAccountIdByCode("4101");           // مبيعات المنتجات والسلع
    const accVat = await getAccountIdByCode("2103");             // ضريبة القيمة المضافة
    const accCogs = await getAccountIdByCode("51");              // تكلفة البضاعة المباعة
    const accInventory = await getAccountIdByCode("110301");     // المخزون السلعي

    if (!accSales || !accCash) {
      console.warn("تنبيه: لم يتم العثور على حساب المبيعات أو النقدية في شجرة الحسابات.");
      return { success: false, error: "شجرة الحسابات لا تحتوي على حسابات المبيعات أو النقدية اللازمة للتوجيه الآلي." };
    }

    const items: Array<{ accountId: number; debit: number; credit: number; description: string }> = [];

    const paid = Number(invoice.paidAmount) || 0;
    const remaining = Number(invoice.remainingAmount) || 0;
    const tax = Number(invoice.taxTotal) || 0;
    const netSales = Number(invoice.grandTotal) - tax;

    // الجانب المدين (طرق الدفع أو العملاء)
    if (paid > 0) {
      if (invoice.paymentMethod === "CARD" && accBank) {
        items.push({
          accountId: accBank,
          debit: paid,
          credit: 0,
          description: `سداد بنكي/شبكة - فاتورة ${invoice.invoiceNumber}`,
        });
      } else {
        items.push({
          accountId: accCash,
          debit: paid,
          credit: 0,
          description: `سداد نقدي - فاتورة ${invoice.invoiceNumber}`,
        });
      }
    }

    if (remaining > 0 && accReceivable) {
      items.push({
        accountId: accReceivable,
        debit: remaining,
        credit: 0,
        description: `مستحق آجل على العميل: ${invoice.customerName || invoice.customer?.name || "عميل"} - فاتورة ${invoice.invoiceNumber}`,
      });
    }

    // الجانب الدائن (المبيعات والضرائب)
    items.push({
      accountId: accSales,
      debit: 0,
      credit: Math.max(0, netSales),
      description: `إيراد مبيعات فاتورة رقم ${invoice.invoiceNumber}`,
    });

    if (tax > 0 && accVat) {
      items.push({
        accountId: accVat,
        debit: 0,
        credit: tax,
        description: `ضريبة القيمة المضافة المستحقة - فاتورة ${invoice.invoiceNumber}`,
      });
    }

    // حساب قيد التكلفة والمخزون إن وجد
    let totalCost = 0;
    for (const it of invoice.items) {
      if (it.productId) {
        const prod = await prisma.product.findUnique({ where: { id: it.productId }, select: { costPrice: true } });
        if (prod && prod.costPrice && prod.costPrice > 0) {
          totalCost += prod.costPrice * it.quantity;
        }
      }
    }

    if (totalCost > 0 && accCogs && accInventory) {
      items.push({
        accountId: accCogs,
        debit: totalCost,
        credit: 0,
        description: `تكلفة البضاعة المباعة - فاتورة ${invoice.invoiceNumber}`,
      });
      items.push({
        accountId: accInventory,
        debit: 0,
        credit: totalCost,
        description: `صرف مخزون مباع - فاتورة ${invoice.invoiceNumber}`,
      });
    }

    const totalDebit = items.reduce((s, i) => s + i.debit, 0);
    const totalCredit = items.reduce((s, i) => s + i.credit, 0);

    const entryNumber = await generateNextEntryNumber();

    const entry = await prisma.journalEntry.create({
      data: {
        entryNumber,
        date: invoice.date || new Date(),
        status: "POSTED",
        refType: "SALES",
        refNumber: invoice.invoiceNumber,
        description: `إثبات مبيعات فاتورة ${invoice.invoiceNumber} - العميل: ${invoice.customerName || invoice.customer?.name || "عميل نقدي"}`,
        totalDebit,
        totalCredit,
        createdBy: invoice.cashierName || "نظام المبيعات الآلي",
        items: {
          create: items,
        },
      },
    });

    return { success: true, entryId: entry.id, entryNumber };
  } catch (error: any) {
    console.error("Error posting sale invoice to accounting:", error);
    return { success: false, error: error.message };
  }
}

/**
 * 2. التوجيه المحاسبي لسندات قبض العملاء وتحصيل الديون الآجلة
 * من حـ/ الخزينة أو البنك (مدين)
 * إلى حـ/ العملاء التجاريين (دائن)
 */
export async function postCustomerPaymentToAccounting(paymentId: number) {
  try {
    const payment = await prisma.customerPayment.findUnique({
      where: { id: paymentId },
      include: { customer: true },
    });

    if (!payment) return { success: false, error: "سند التحصيل غير موجود" };

    const existing = await prisma.journalEntry.findFirst({
      where: { refType: "RECEIPT", refNumber: payment.paymentNumber },
    });
    if (existing) {
      return { success: true, message: "تم ترحيل السند محاسبياً مسبقاً", entryId: existing.id };
    }

    const accCash = await getAccountIdByCode("110101");
    const accBank = await getAccountIdByCode("110103", "110101");
    const accReceivable = await getAccountIdByCode("110201");

    if (!accReceivable || !accCash) {
      return { success: false, error: "حسابات الخزينة أو العملاء غير متوفرة في الدليل." };
    }

    const targetTreasury = payment.paymentMethod === "BANK_TRANSFER" || payment.paymentMethod === "CARD" ? (accBank || accCash) : accCash;
    const amount = Number(payment.amount);

    const entryNumber = await generateNextEntryNumber();

    const entry = await prisma.journalEntry.create({
      data: {
        entryNumber,
        date: payment.paymentDate || new Date(),
        status: "POSTED",
        refType: "RECEIPT",
        refNumber: payment.paymentNumber,
        description: `تحصيل دفعة نقدية من العميل: ${payment.customer.name} - سند رقم ${payment.paymentNumber}`,
        totalDebit: amount,
        totalCredit: amount,
        createdBy: payment.cashierName || "محصل المبيعات",
        items: {
          create: [
            {
              accountId: targetTreasury,
              debit: amount,
              credit: 0,
              description: `قبض نقدي من العميل ${payment.customer.name}`,
            },
            {
              accountId: accReceivable,
              debit: 0,
              credit: amount,
              description: `تخفيض مديونية العميل ${payment.customer.name}`,
            },
          ],
        },
      },
    });

    return { success: true, entryId: entry.id, entryNumber };
  } catch (error: any) {
    console.error("Error posting customer payment to accounting:", error);
    return { success: false, error: error.message };
  }
}

/**
 * 3. التوجيه المحاسبي لمسير الرواتب والأجور الشهرية (HR Payroll Posting)
 * من حـ/ مصروف مرتبات وأجور العاملين (مدين بكامل الرواتب والبدلات)
 * إلى مذكورين:
 *   - حـ/ رواتب ومستحقات العاملين المستحقة (دائن بصافي الرواتب)
 *   - حـ/ سلف وقروض الموظفين أو إيرادات الجزاءات (دائن بالخصومات)
 */
export async function postPayrollToAccounting(month: number, year: number) {
  try {
    const payrolls = await prisma.payroll.findMany({
      where: { month, year },
      include: { employee: true },
    });

    if (!payrolls || payrolls.length === 0) {
      return { success: false, error: "لا يوجد كشف رواتب معتمد لهذا الشهر." };
    }

    const refNumber = `PAYROLL-${year}-${month.toString().padStart(2, "0")}`;
    const existing = await prisma.journalEntry.findFirst({
      where: { refType: "PAYROLL", refNumber },
    });
    if (existing) {
      return { success: true, message: "تم ترحيل قيد الرواتب لهذا الشهر مسبقاً", entryId: existing.id };
    }

    const accSalariesExpense = await getAccountIdByCode("5201"); // مرتبات وأجور العاملين
    const accAccruedPayroll = await getAccountIdByCode("2104");  // رواتب ومستحقات العاملين المستحقة
    const accAdvances = await getAccountIdByCode("110401");      // سلف وقروض الموظفين

    if (!accSalariesExpense || !accAccruedPayroll) {
      return { success: false, error: "حسابات مصروفات الرواتب أو الرواتب المستحقة غير متوفرة في الدليل." };
    }

    let totalGross = 0;
    let totalNet = 0;
    let totalDeductions = 0;

    for (const p of payrolls) {
      const gross = (p.basicSalary || 0) + (p.allowances || 0);
      totalGross += gross;
      totalNet += p.netSalary || 0;
      totalDeductions += p.deductions || 0;
    }

    const entryNumber = await generateNextEntryNumber();

    const items = [
      {
        accountId: accSalariesExpense,
        debit: totalGross,
        credit: 0,
        description: `استحقاق مسير رواتب وأجور الموظفين لشهر ${month}/${year}`,
      },
      {
        accountId: accAccruedPayroll,
        debit: 0,
        credit: totalNet,
        description: `صافي الرواتب المستحقة للصرف للعاملين لشهر ${month}/${year}`,
      },
    ];

    if (totalDeductions > 0 && accAdvances) {
      items.push({
        accountId: accAdvances,
        debit: 0,
        credit: totalDeductions,
        description: `تسوية خصومات وسلف وغيابات الموظفين لشهر ${month}/${year}`,
      });
    }

    const totalDebit = items.reduce((s, i) => s + i.debit, 0);
    const totalCredit = items.reduce((s, i) => s + i.credit, 0);

    const entry = await prisma.journalEntry.create({
      data: {
        entryNumber,
        date: new Date(year, month - 1, 28),
        status: "POSTED",
        refType: "PAYROLL",
        refNumber,
        description: `قيد استحقاق رواتب شهر ${month}/${year} لعدد ${payrolls.length} موظف`,
        totalDebit,
        totalCredit,
        createdBy: "مدير الموارد البشرية",
        items: {
          create: items,
        },
      },
    });

    return { success: true, entryId: entry.id, entryNumber };
  } catch (error: any) {
    console.error("Error posting payroll to accounting:", error);
    return { success: false, error: error.message };
  }
}
