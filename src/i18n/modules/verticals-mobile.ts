/** Strings for the 3 Dec 2026 vertical pass: Radiology image viewer (`radiology.viewer.*`), Dental billing (`dental.billing.*`), Nurse medications (`clinic.mar.*`). Western digits in Arabic. */
const en = {
  radiology: { viewer: {
    open: "Open images", openA11y: "Open the images of this examination in the viewer", note: "For review. The link lasts 5 minutes and every viewing is recorded.",
    err: { offline: "You are offline. Images open only with a connection.", featureOff: "The image viewer is not switched on for your organisation.", notConfigured: "No image viewer is set up for your organisation yet.", noStudy: "The images for this examination are not linked yet.", forbidden: "Your role cannot view images.", insecure: "The viewer link was not secure, so it was not opened.", generic: "The viewer could not be opened. Try again." },
  } },
  dental: { billing: {
    none: "No invoices for this patient", invoiced: "Invoiced", paid: "Paid", balance: "Balance due", due: "Due: {{amount}}", drafts_one: "{{count}} draft invoice not issued yet", drafts_other: "{{count}} draft invoices not issued yet",
    state: { DRAFT: "Draft", UNPAID: "Unpaid", PARTIALLY_PAID: "Part paid", PAID: "Paid", OVERPAID: "Overpaid", VOID: "Void" }, webOnly: "Issuing invoices, payments and refunds are done on the web.",
  } },
  clinic: { mar: {
    title: "Medications", open: "Medications", needPatient: "Open this screen from a home visit.", orders: "Doctor's orders", given: "Given recently", noOrders: "No doctor's orders for this patient", noGiven: "Nothing recorded yet",
    by: "By {{name}} · until {{date}}", expired: "Expired", revoked: "Revoked", controlled: "Controlled", record: "Record as given", recordTitle: "Record this dose?", recordBody: "{{name}}, {{dose}}, {{route}}. The server checks the order, allergies, timing and the witness before saving.",
    witness: "Witness name (controlled medicine)", confirm: "Record dose", recorded: "Dose recorded", missingDoseRoute: "This line has no dose or route; record it in the visit note.",
    offline: "You are offline. Medication records are never saved for later: nothing was sent.",
    err: { unknown: "No answer from the server. Refresh and check before recording again.", featureOff: "Structured medication records are not switched on. Use the visit note.", notAllowed: "Your role cannot record medications.", generic: "Could not record the dose.",
      DOCTOR_ORDER_REQUIRED: "A doctor's order is required.", ORDER_PATIENT_MISMATCH: "This order belongs to another patient.", ORDER_REVOKED: "The order is no longer active.", ORDER_EXPIRED: "The order has expired.", MEDICINE_NOT_IN_ORDER: "This medicine is not on the order.", CONTROLLED_REQUIRES_WITNESS: "A witness is required for a controlled medicine.", ALLERGY_CONFLICT: "Stop: this matches a recorded allergy.", DUPLICATE_ADMINISTRATION: "Already given within the minimum interval.", VISIT_RECORD_LOCKED: "The visit record is signed and locked." },
  } },
};
const ar = {
  radiology: { viewer: {
    open: "فتح الصور", openA11y: "فتح صور هذا الفحص في العارض", note: "للمراجعة. الرابط صالح 5 دقائق وتُسجَّل كل مشاهدة.",
    err: { offline: "أنت غير متصل. تُفتح الصور مع الاتصال فقط.", featureOff: "عارض الصور غير مفعّل لمؤسستك.", notConfigured: "لم يُعدّ عارض صور لمؤسستك بعد.", noStudy: "صور هذا الفحص غير مرتبطة بعد.", forbidden: "دورك لا يسمح بعرض الصور.", insecure: "رابط العارض غير آمن، لذلك لم يُفتح.", generic: "تعذّر فتح العارض. حاول مرة أخرى." },
  } },
  dental: { billing: {
    none: "لا توجد فواتير لهذا المريض", invoiced: "المفوتر", paid: "المدفوع", balance: "الرصيد المستحق", due: "المستحق: {{amount}}", drafts_one: "مسودة فاتورة واحدة لم تصدر", drafts_other: "مسودات فواتير لم تصدر: {{count}}",
    state: { DRAFT: "مسودة", UNPAID: "غير مدفوعة", PARTIALLY_PAID: "مدفوعة جزئيًا", PAID: "مدفوعة", OVERPAID: "مدفوعة بالزيادة", VOID: "ملغاة" }, webOnly: "إصدار الفواتير والمدفوعات والاسترداد يتم من الويب.",
  } },
  clinic: { mar: {
    title: "الأدوية", open: "الأدوية", needPatient: "افتح هذه الشاشة من زيارة منزلية.", orders: "أوامر الطبيب", given: "أُعطيت مؤخرًا", noOrders: "لا توجد أوامر طبيب لهذا المريض", noGiven: "لم يُسجَّل شيء بعد",
    by: "من {{name}} · حتى {{date}}", expired: "منتهي", revoked: "ملغى", controlled: "خاضع للرقابة", record: "تسجيل كجرعة مُعطاة", recordTitle: "تسجيل هذه الجرعة؟", recordBody: "{{name}}، {{dose}}، {{route}}. يتحقق الخادم من الأمر والحساسية والتوقيت والشاهد قبل الحفظ.",
    witness: "اسم الشاهد (دواء خاضع للرقابة)", confirm: "تسجيل الجرعة", recorded: "تم تسجيل الجرعة", missingDoseRoute: "هذا السطر بلا جرعة أو طريقة إعطاء؛ سجّله في ملاحظة الزيارة.",
    offline: "أنت غير متصل. سجلات الأدوية لا تُحفظ لوقت لاحق أبدًا: لم يُرسل شيء.",
    err: { unknown: "لا يوجد رد من الخادم. حدّث وتحقق قبل التسجيل مرة أخرى.", featureOff: "سجل الأدوية المنظَّم غير مفعّل. استخدم ملاحظة الزيارة.", notAllowed: "دورك لا يسمح بتسجيل الأدوية.", generic: "تعذّر تسجيل الجرعة.",
      DOCTOR_ORDER_REQUIRED: "مطلوب أمر من الطبيب.", ORDER_PATIENT_MISMATCH: "هذا الأمر لمريض آخر.", ORDER_REVOKED: "الأمر لم يعد ساريًا.", ORDER_EXPIRED: "انتهت صلاحية الأمر.", MEDICINE_NOT_IN_ORDER: "هذا الدواء ليس في الأمر.", CONTROLLED_REQUIRES_WITNESS: "مطلوب شاهد لدواء خاضع للرقابة.", ALLERGY_CONFLICT: "توقف: هذا يطابق حساسية مسجلة.", DUPLICATE_ADMINISTRATION: "أُعطي بالفعل خلال الفاصل الأدنى.", VISIT_RECORD_LOCKED: "سجل الزيارة موقّع ومقفل." },
  } },
};
export const verticalsMobileStrings = { en: en as Record<string, unknown>, ar: ar as Record<string, unknown> };
