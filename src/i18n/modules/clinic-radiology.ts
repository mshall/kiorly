/** Electronic radiology referrals (keys under `clinic.radiology.*`). Digits stay Western 0-9 in Arabic. */
const en = {
  title: "Radiology referrals", open: "Radiology referrals", forPatient: "Referrals for {{name}}", needPatient: "Open this screen from a patient's page.", empty: "No radiology referrals for this patient", new: "New referral",
  status: { draft: "Draft", issued: "Issued", expired: "Expired", cancelled: "Cancelled" },
  priority: { label: "Priority", ROUTINE: "Routine", URGENT: "Urgent", STAT: "STAT" },
  modality: { label: "Modality", XR: "X-ray", US: "Ultrasound", CT: "CT", MR: "MRI", MG: "Mammography", DX: "Digital X-ray", NM: "Nuclear medicine", PT: "PET", FL: "Fluoroscopy", BMD: "Bone density", OPG: "Dental panoramic", CBCT: "Dental CBCT", CEPH: "Dental cephalometric", OTHER: "Other" },
  exams: "Examinations", addExam: "Add examination", examName: "Examination (for example Chest PA)", minOne: "Add at least one examination.", remove: "Remove", clinicalInfo: "Clinical question", clinicalInfoHint: "Up to 500 characters", centre: "Preferred centre (optional)",
  version: "Version {{n}}", validUntil: "Valid until {{d}}", expired: "The issued referral has expired", trust: "Attested by the platform; not a legal signature", integrityBad: "Integrity check failed. Do not rely on this version.",
  saveDraft: "Save and issue", issueDraft: "Issue", edit: "Edit draft", amend: "Amend referral", cancelReferral: "Cancel referral",
  issued: "Referral issued", amended: "Referral amended (new version)", cancelled: "Referral cancelled", draftSaved: "Draft saved. It has not been issued.",
  reason: { AMENDED: "Amended", MODALITY_CHANGED: "Modality changed", CORRECTED: "Corrected", OTHER: "Other", ISSUED_IN_ERROR: "Issued in error", CLINICAL_CHANGE: "Clinical change", PATIENT_REQUEST: "Patient request", DUPLICATE: "Duplicate" },
  cancelTitle: "Cancel this referral?", cancelBody: "The patient's reference stops working and the imaging centre is told. Say why (3 to 500 characters).", cancelWhy: "Reason", cancelKeep: "Keep referral", cancelConfirm: "Cancel referral",
  offline: { banner: "You are offline. Referrals are never saved for later: nothing can be created, changed or cancelled until you are back online.", blocked: "Offline: nothing was sent and nothing was saved." },
  err: {
    unknown: "No answer from the server. The referral may or may not have been sent. Refresh the list and check before trying again. Nothing was saved on this phone.",
    notVerified: "Your professional verification is not complete, so you cannot issue electronic radiology referrals. Finish verification in the web app, or ask your clinic manager.",
    duplicate: "This patient already has an open referral for some of these examinations.", duplicateIssue: "Issue anyway", noConsent: "The patient has not consented to share radiology referrals with an imaging centre. Record consent first.",
    featureOff: "Electronic radiology referrals are not switched on for your organisation.", notAllowed: "Your role cannot do this.", cancelled: "This referral was cancelled.", notOwner: "Only the referring doctor or a supervisor can change this referral.",
    notIssued: "This action is not available in the referral's current state. Refresh the list.", sample: "Sample patients cannot be referred electronically.", generic: "Could not complete this. {{message}}", clinic: "No clinic could be found for this referral. Open the patient from their clinic.",
  },
};
const ar = {
  title: "إحالات الأشعة", open: "إحالات الأشعة", forPatient: "إحالات {{name}}", needPatient: "افتح هذه الشاشة من صفحة المريض.", empty: "لا توجد إحالات أشعة لهذا المريض", new: "إحالة جديدة",
  status: { draft: "مسودة", issued: "صادرة", expired: "منتهية", cancelled: "ملغاة" },
  priority: { label: "الأولوية", ROUTINE: "عادي", URGENT: "عاجل", STAT: "فوري" },
  modality: { label: "نوع الأشعة", XR: "أشعة سينية", US: "سونار", CT: "مقطعية", MR: "رنين مغناطيسي", MG: "أشعة الثدي", DX: "أشعة سينية رقمية", NM: "طب نووي", PT: "PET", FL: "أشعة تلفزيونية", BMD: "كثافة العظام", OPG: "بانوراما أسنان", CBCT: "CBCT للأسنان", CEPH: "سيفالومتري للأسنان", OTHER: "أخرى" },
  exams: "الفحوصات", addExam: "إضافة فحص", examName: "الفحص (مثل أشعة الصدر)", minOne: "أضف فحصًا واحدًا على الأقل.", remove: "حذف", clinicalInfo: "السؤال السريري", clinicalInfoHint: "حتى 500 حرف", centre: "المركز المفضل (اختياري)",
  version: "الإصدار {{n}}", validUntil: "صالحة حتى {{d}}", expired: "انتهت صلاحية الإحالة الصادرة", trust: "موثّقة من المنصة، وليست توقيعًا قانونيًا", integrityBad: "فشل فحص السلامة. لا تعتمد على هذا الإصدار.",
  saveDraft: "حفظ وإصدار", issueDraft: "إصدار", edit: "تعديل المسودة", amend: "تعديل الإحالة", cancelReferral: "إلغاء الإحالة",
  issued: "تم إصدار الإحالة", amended: "تم تعديل الإحالة (إصدار جديد)", cancelled: "تم إلغاء الإحالة", draftSaved: "تم حفظ المسودة. لم تُصدر بعد.",
  reason: { AMENDED: "تعديل", MODALITY_CHANGED: "تغيير نوع الأشعة", CORRECTED: "تصحيح", OTHER: "أخرى", ISSUED_IN_ERROR: "صدرت بالخطأ", CLINICAL_CHANGE: "تغيّر الحالة", PATIENT_REQUEST: "طلب المريض", DUPLICATE: "مكررة" },
  cancelTitle: "إلغاء هذه الإحالة؟", cancelBody: "يتوقف الرقم المرجعي للمريض ويُبلَّغ مركز الأشعة. اذكر السبب (من 3 إلى 500 حرف).", cancelWhy: "السبب", cancelKeep: "إبقاء الإحالة", cancelConfirm: "إلغاء الإحالة",
  offline: { banner: "أنت غير متصل. الإحالات لا تُحفظ لوقت لاحق أبدًا: لا يمكن إنشاء أي إحالة أو تعديلها أو إلغاؤها حتى تعود للاتصال.", blocked: "غير متصل: لم يُرسل شيء ولم يُحفظ شيء." },
  err: {
    unknown: "لا يوجد رد من الخادم. قد تكون الإحالة أُرسلت وقد لا تكون. حدّث القائمة وتحقق قبل المحاولة مرة أخرى. لم يُحفظ شيء على هذا الهاتف.",
    notVerified: "التحقق من اعتمادك المهني غير مكتمل، لذلك لا يمكنك إصدار إحالات أشعة إلكترونية. أكمل التحقق من تطبيق الويب، أو اطلب من مدير عيادتك.",
    duplicate: "لدى المريض إحالة مفتوحة لبعض هذه الفحوصات.", duplicateIssue: "إصدار على أي حال", noConsent: "لم يوافق المريض على مشاركة إحالات الأشعة مع مركز أشعة. سجّل الموافقة أولًا.",
    featureOff: "إحالات الأشعة الإلكترونية غير مفعّلة لمؤسستك.", notAllowed: "دورك لا يسمح بهذا الإجراء.", cancelled: "تم إلغاء هذه الإحالة.", notOwner: "الطبيب المحيل أو المشرف فقط يمكنه تعديل هذه الإحالة.",
    notIssued: "هذا الإجراء غير متاح في حالة الإحالة الحالية. حدّث القائمة.", sample: "لا يمكن إحالة المرضى التجريبيين إلكترونيًا.", generic: "تعذّر إتمام ذلك. {{message}}", clinic: "تعذّر العثور على عيادة لهذه الإحالة. افتح المريض من عيادته.",
  },
};
export const clinicRadiologyStrings = { en: { clinic: { radiology: en } } as Record<string, unknown>, ar: { clinic: { radiology: ar } } as Record<string, unknown> };
