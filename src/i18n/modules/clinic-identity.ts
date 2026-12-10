/** Health Passport scan (`clinic.passportScan.*`) and registration link sending (`clinic.invite.*`). Digits stay Western 0-9 in Arabic. */
const en = {
  passportScan: {
    title: "Scan Health ID", open: "Scan Health ID", hint: "Scan the code on the patient's phone. Nothing is created or linked until you confirm. Nothing is merged.",
    workflow: { registration: "Registration", check_in: "Check-in", lookup: "Look up" }, placeholder: "Scan or type the code", working: "Checking…",
    waiting: "Waiting for the patient to approve on their phone.", cancel: "Stop waiting", shared: "What the patient shared",
    alreadyLinked: "This Health ID is already linked to a patient here. Link to that patient; do not create a new one.", outOfScope: "This Health ID is linked to a patient in another branch you cannot see. Ask an administrator.",
    linked: "Health ID linked to the patient", created: "New patient created",
    ended: { CONFIRMED: "This scan was already used.", DECLINED: "The patient declined.", DENIED: "The patient declined.", EXPIRED: "The request expired. Ask for a fresh code.", REVOKED: "The patient cancelled. Ask for a fresh code.", FAILED: "The scan did not complete. Ask for a fresh code." },
    err: {
      offline: "You are offline. Health ID scans are never saved for later.", unknown: "No answer from the server. Check the patient list before trying again.", other: "Could not complete this.", notAllowed: "Your role cannot scan Health IDs.",
      PASSPORT_TOKEN_INVALID: "This is not a valid Health ID code.", PASSPORT_TOKEN_EXPIRED: "This code has expired. Ask for a fresh one.", PASSPORT_TOKEN_REPLAYED: "This code was already used. Ask for a fresh one.", PASSPORT_TOKEN_REVOKED: "The patient cancelled this code.",
      PASSPORT_WRONG_SCOPE: "This code was issued for a different provider.", PASSPORT_WRONG_PURPOSE: "This code was issued for a different purpose.", PASSPORT_SUBJECT_UNAVAILABLE: "This person's Health ID is no longer available.", PASSPORT_GRANT_REQUIRED: "The patient has not shared their details with this clinic yet.",
      PARTNER_RATE_LIMITED: "Too many scans. Wait a moment.", PASSPORT_UNAVAILABLE: "Health ID is not available right now.", PASSPORT_SCAN_ALREADY_CONFIRMED: "This scan was already confirmed.", PASSPORT_SCAN_NOT_RELEASED: "The patient's details are no longer available. Scan again.",
      PASSPORT_DRAFT_INCOMPLETE: "Some details are still missing.", PASSPORT_REF_ALREADY_LINKED: "This Health ID is already linked to another patient.", PATIENT_ALREADY_HAS_PASSPORT_LINK: "This patient is already linked to a different Health ID.",
    },
  },
  invite: {
    title: "Send registration link", open: "Send registration link", hint: "The patient fills in their own details. The message holds only the clinic name and a secure link that lasts 48 hours.",
    channel: "Send by", channels: { WHATSAPP: "WhatsApp", SMS: "SMS", EMAIL: "Email" }, language: "Message language", lang: { ar: "Arabic", en: "English" }, send: "Send link",
    result: { sent: "Link sent for delivery. Check the web for its delivery state.", offline: "You are offline. Nothing was sent.", unknown: "No answer from the server. Check on the web before sending again.", featureOff: "Sending registration links is not switched on for your organisation.", notAllowed: "Your role cannot send registration links.", other: "The link was not sent." },
  },
};
const ar = {
  passportScan: {
    title: "مسح الهوية الصحية", open: "مسح الهوية الصحية", hint: "امسح الرمز على هاتف المريض. لا يتم إنشاء أو ربط أي شيء قبل تأكيدك. لا يتم دمج أي شيء.",
    workflow: { registration: "تسجيل", check_in: "وصول", lookup: "بحث" }, placeholder: "امسح الرمز أو اكتبه", working: "جارٍ التحقق…",
    waiting: "بانتظار موافقة المريض على هاتفه.", cancel: "إيقاف الانتظار", shared: "ما شاركه المريض",
    alreadyLinked: "هذه الهوية الصحية مربوطة بمريض هنا بالفعل. اربط به ولا تنشئ مريضًا جديدًا.", outOfScope: "هذه الهوية الصحية مربوطة بمريض في فرع لا يمكنك رؤيته. تواصل مع المسؤول.",
    linked: "تم ربط الهوية الصحية بالمريض", created: "تم إنشاء مريض جديد",
    ended: { CONFIRMED: "تم استخدام هذا المسح من قبل.", DECLINED: "رفض المريض.", DENIED: "رفض المريض.", EXPIRED: "انتهت صلاحية الطلب. اطلب رمزًا جديدًا.", REVOKED: "ألغى المريض. اطلب رمزًا جديدًا.", FAILED: "لم يكتمل المسح. اطلب رمزًا جديدًا." },
    err: {
      offline: "أنت غير متصل. لا يُحفظ مسح الهوية الصحية لوقت لاحق أبدًا.", unknown: "لا يوجد رد من الخادم. تحقق من قائمة المرضى قبل المحاولة مرة أخرى.", other: "تعذّر إتمام ذلك.", notAllowed: "دورك لا يسمح بمسح الهوية الصحية.",
      PASSPORT_TOKEN_INVALID: "هذا ليس رمز هوية صحية صالحًا.", PASSPORT_TOKEN_EXPIRED: "انتهت صلاحية الرمز. اطلب رمزًا جديدًا.", PASSPORT_TOKEN_REPLAYED: "استُخدم هذا الرمز من قبل. اطلب رمزًا جديدًا.", PASSPORT_TOKEN_REVOKED: "ألغى المريض هذا الرمز.",
      PASSPORT_WRONG_SCOPE: "صدر هذا الرمز لمقدم خدمة آخر.", PASSPORT_WRONG_PURPOSE: "صدر هذا الرمز لغرض آخر.", PASSPORT_SUBJECT_UNAVAILABLE: "الهوية الصحية لهذا الشخص لم تعد متاحة.", PASSPORT_GRANT_REQUIRED: "لم يشارك المريض بياناته مع هذه العيادة بعد.",
      PARTNER_RATE_LIMITED: "عمليات مسح كثيرة. انتظر قليلًا.", PASSPORT_UNAVAILABLE: "الهوية الصحية غير متاحة الآن.", PASSPORT_SCAN_ALREADY_CONFIRMED: "تم تأكيد هذا المسح من قبل.", PASSPORT_SCAN_NOT_RELEASED: "بيانات المريض لم تعد متاحة. امسح مرة أخرى.",
      PASSPORT_DRAFT_INCOMPLETE: "لا تزال بعض البيانات ناقصة.", PASSPORT_REF_ALREADY_LINKED: "هذه الهوية الصحية مربوطة بمريض آخر.", PATIENT_ALREADY_HAS_PASSPORT_LINK: "هذا المريض مربوط بهوية صحية أخرى.",
    },
  },
  invite: {
    title: "إرسال رابط التسجيل", open: "إرسال رابط التسجيل", hint: "يملأ المريض بياناته بنفسه. تحتوي الرسالة على اسم العيادة ورابط آمن صالح لمدة 48 ساعة فقط.",
    channel: "الإرسال عبر", channels: { WHATSAPP: "واتساب", SMS: "رسالة نصية", EMAIL: "البريد الإلكتروني" }, language: "لغة الرسالة", lang: { ar: "العربية", en: "الإنجليزية" }, send: "إرسال الرابط",
    result: { sent: "تم تسليم الرابط للإرسال. تابع حالة التسليم من الويب.", offline: "أنت غير متصل. لم يُرسل شيء.", unknown: "لا يوجد رد من الخادم. تحقق من الويب قبل الإرسال مرة أخرى.", featureOff: "إرسال روابط التسجيل غير مفعّل لمؤسستك.", notAllowed: "دورك لا يسمح بإرسال روابط التسجيل.", other: "لم يُرسل الرابط." },
  },
};
export const clinicIdentityStrings = { en: { clinic: en } as Record<string, unknown>, ar: { clinic: ar } as Record<string, unknown> };
