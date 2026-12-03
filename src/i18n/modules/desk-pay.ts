/** Kiorly Pay at the front desk (keys under `deskPay.*`, WS5). No provider names. Western digits in Arabic. */
const en = {
  title: "Collect payment", open: "Payment", noSubject: "Open this screen from a booking or an invoice.", due: "Balance due", online: "Pay online", cash: "Cash at the desk", history: "Payments",
  full: "Full amount", deposit: "Deposit", amountOptional: "Amount (leave empty for the whole balance)", createLink: "Create payment link and QR", linkReady: "Payment link ready. Show the QR to the patient.",
  scan: "Ask the patient to scan this code to pay {{amount}}.", qrA11y: "Payment link QR code", shareLink: "Send link", check: "Check status", signedNote: "Marked paid only when the payment gateway confirms it. Opening the link is not payment.",
  cashRadiology: "Records the booking as paid in cash.", cashAmount: "Amount received in cash", recordCash: "Record cash", cashRecorded: "Cash recorded", none: "No online payments yet",
  state: { paid: "Paid", refunded: "Refunded", pending: "Waiting for the patient", failed: "Not paid" }, purpose: { DEPOSIT: "Deposit", FULL: "Full payment", PARTIAL: "Part payment" },
  refunded: "{{amount}} refunded", refundLine: "Refund {{amount}}: {{status}}", refundState: { PENDING: "in progress", SUCCEEDED: "done", FAILED: "failed" },
  offline: "You are offline. Payment actions are never saved for later: nothing will be sent.",
  err: { offline: "You are offline. Nothing was sent.", unknown: "No answer from the server. Check the payment status before trying again.", forbidden: "Your role cannot take payments.", generic: "That did not work. Nothing was charged.",
    FEATURE_DISABLED: "Online payment is not switched on for your organisation. Record cash instead.", ONLINE_PAY_NOT_CONFIGURED: "Online payment is not set up for your organisation yet.", PAY_NOT_CONFIGURED: "Online payment is not set up yet. Nothing was charged.", PAY_UNAVAILABLE: "The payment service is busy. Nothing was charged; try again shortly.",
    NOTHING_DUE: "Nothing is due on this.", OVERPAYMENT: "That is more than the balance due.", REFUND_EXCEEDS_PAID: "The refund is more than what was paid.", REFUND_TOO_LARGE: "The refund is more than what was paid.", USE_KIORLY_PAY: "Online payments go through the payment link.", VERSION_CONFLICT: "The invoice changed. Refresh and try again.", MARKETPLACE_PAYMENT_NOT_ENABLED: "This booking came through Kiorex. Take the payment at the centre (cash or the centre's card machine)." },
};
const ar = {
  title: "تحصيل الدفع", open: "الدفع", noSubject: "افتح هذه الشاشة من حجز أو فاتورة.", due: "الرصيد المستحق", online: "الدفع الإلكتروني", cash: "نقدًا في الاستقبال", history: "المدفوعات",
  full: "المبلغ كاملًا", deposit: "عربون", amountOptional: "المبلغ (اتركه فارغًا للرصيد كاملًا)", createLink: "إنشاء رابط ورمز الدفع", linkReady: "رابط الدفع جاهز. اعرض الرمز على المريض.",
  scan: "اطلب من المريض مسح هذا الرمز لدفع {{amount}}.", qrA11y: "رمز QR لرابط الدفع", shareLink: "إرسال الرابط", check: "تحقق من الحالة", signedNote: "يُعتبر مدفوعًا فقط عندما تؤكده بوابة الدفع. فتح الرابط ليس دفعًا.",
  cashRadiology: "يسجّل الحجز مدفوعًا نقدًا.", cashAmount: "المبلغ المستلم نقدًا", recordCash: "تسجيل النقد", cashRecorded: "تم تسجيل النقد", none: "لا توجد مدفوعات إلكترونية بعد",
  state: { paid: "مدفوع", refunded: "مُسترد", pending: "بانتظار المريض", failed: "غير مدفوع" }, purpose: { DEPOSIT: "عربون", FULL: "دفع كامل", PARTIAL: "دفع جزئي" },
  refunded: "تم استرداد {{amount}}", refundLine: "استرداد {{amount}}: {{status}}", refundState: { PENDING: "قيد التنفيذ", SUCCEEDED: "تم", FAILED: "فشل" },
  offline: "أنت غير متصل. إجراءات الدفع لا تُحفظ لوقت لاحق أبدًا: لن يُرسل شيء.",
  err: { offline: "أنت غير متصل. لم يُرسل شيء.", unknown: "لا يوجد رد من الخادم. تحقق من حالة الدفع قبل المحاولة مرة أخرى.", forbidden: "دورك لا يسمح بتحصيل المدفوعات.", generic: "لم ينجح ذلك. لم يُخصم أي مبلغ.",
    FEATURE_DISABLED: "الدفع الإلكتروني غير مفعّل لمؤسستك. سجّل الدفع النقدي بدلًا منه.", ONLINE_PAY_NOT_CONFIGURED: "الدفع الإلكتروني غير مُعدّ لمؤسستك بعد.", PAY_NOT_CONFIGURED: "الدفع الإلكتروني غير مُعدّ بعد. لم يُخصم شيء.", PAY_UNAVAILABLE: "خدمة الدفع مشغولة. لم يُخصم شيء؛ حاول بعد قليل.",
    NOTHING_DUE: "لا يوجد مبلغ مستحق.", OVERPAYMENT: "المبلغ أكبر من الرصيد المستحق.", REFUND_EXCEEDS_PAID: "الاسترداد أكبر من المدفوع.", REFUND_TOO_LARGE: "الاسترداد أكبر من المدفوع.", USE_KIORLY_PAY: "المدفوعات الإلكترونية تتم عبر رابط الدفع.", VERSION_CONFLICT: "تغيّرت الفاتورة. حدّث وحاول مرة أخرى.", MARKETPLACE_PAYMENT_NOT_ENABLED: "جاء هذا الحجز عبر كيوريكس. حصّل الدفع في المركز (نقدًا أو بجهاز البطاقات في المركز)." },
};
export const deskPayStrings = { en: { deskPay: en } as Record<string, unknown>, ar: { deskPay: ar } as Record<string, unknown> };
