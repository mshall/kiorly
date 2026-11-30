/** eRx lifecycle on the Clinic prescriptions screen (keys under `clinic.erx.*`). Digits stay Western 0-9 in Arabic. */
const en = {
  title: "Electronic prescription", headline: { none: "Not issued electronically", active: "Active", cancelled: "Cancelled", awaitingResign: "Amended, sign again to reissue" },
  sent: "Sent to a pharmacy or the patient's records", notSent: "Not sent outside the clinic", versions: "Versions", version: "Version {{n}}", status: { ISSUED: "Issued", SUPERSEDED: "Replaced", CANCELLED: "Cancelled" },
  issuedOn: "Issued {{d}}", cancelledOn: "Cancelled {{d}}", cancel: "Cancel prescription", cancelTitle: "Cancel this prescription?", cancelBody: "Its QR and PDF stop verifying, and a pharmacy or the patient's record that already has it is told. Say why (3 to 500 characters).",
  cancelWhy: "Reason", cancelKeep: "Keep prescription", cancelConfirm: "Cancel prescription", cancelled: "Prescription cancelled",
  reason: { ISSUED_IN_ERROR: "Issued in error", CLINICAL_CHANGE: "Clinical change", PATIENT_REQUEST: "Patient request", SAFETY: "Safety concern", OTHER: "Other" },
  err: { offline: "You are offline. A cancellation is never saved for later: nothing was sent.", reasonRequired: "A reason of at least 3 characters is required.", notAllowed: "Your role cannot cancel prescriptions.", notOwner: "Only the prescribing doctor or a supervisor can cancel this prescription.", alreadyCancelled: "This prescription is already cancelled or was replaced. Refresh.", unknown: "No answer from the server. It may or may not have been cancelled. Refresh and check before trying again.", other: "Could not cancel the prescription." },
};
const ar = {
  title: "الوصفة الإلكترونية", headline: { none: "لم تصدر إلكترونيًا", active: "سارية", cancelled: "ملغاة", awaitingResign: "تم تعديلها، وقّع مرة أخرى لإعادة الإصدار" },
  sent: "أُرسلت إلى صيدلية أو إلى سجلات المريض", notSent: "لم تُرسل خارج العيادة", versions: "الإصدارات", version: "الإصدار {{n}}", status: { ISSUED: "صادر", SUPERSEDED: "تم استبداله", CANCELLED: "ملغى" },
  issuedOn: "صدر {{d}}", cancelledOn: "أُلغي {{d}}", cancel: "إلغاء الوصفة", cancelTitle: "إلغاء هذه الوصفة؟", cancelBody: "يتوقف التحقق من رمز QR وملف PDF، ويُبلَّغ أي صيدلية أو سجل مريض لديه نسخة. اذكر السبب (من 3 إلى 500 حرف).",
  cancelWhy: "السبب", cancelKeep: "إبقاء الوصفة", cancelConfirm: "إلغاء الوصفة", cancelled: "تم إلغاء الوصفة",
  reason: { ISSUED_IN_ERROR: "صدرت بالخطأ", CLINICAL_CHANGE: "تغيّر الحالة", PATIENT_REQUEST: "طلب المريض", SAFETY: "مخاوف تتعلق بالسلامة", OTHER: "أخرى" },
  err: { offline: "أنت غير متصل. الإلغاء لا يُحفظ لوقت لاحق أبدًا: لم يُرسل شيء.", reasonRequired: "مطلوب سبب لا يقل عن 3 أحرف.", notAllowed: "دورك لا يسمح بإلغاء الوصفات.", notOwner: "الطبيب كاتب الوصفة أو المشرف فقط يمكنه إلغاؤها.", alreadyCancelled: "الوصفة ملغاة بالفعل أو تم استبدالها. حدّث الصفحة.", unknown: "لا يوجد رد من الخادم. قد تكون أُلغيت وقد لا تكون. حدّث وتحقق قبل المحاولة مرة أخرى.", other: "تعذّر إلغاء الوصفة." },
};
export const clinicErxStrings = { en: { clinic: { erx: en } } as Record<string, unknown>, ar: { clinic: { erx: ar } } as Record<string, unknown> };
