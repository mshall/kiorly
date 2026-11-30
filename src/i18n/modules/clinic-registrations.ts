/** Self-registration inbox (keys under `clinic.registrations.*`). Digits stay Western 0-9 in Arabic. */
const en = {
  title: "Registration requests", open: "Registration requests", empty: "No requests waiting", pending: "{{count}} waiting", hint: "Patients who registered by QR code. Check each request against existing charts before you accept it. Nothing is merged automatically.",
  receivedAt: "Received {{d}}", branch: "Branch", phone: "Phone", nationalId: "National ID", dob: "Date of birth", sexLabel: "Sex", sex: { male: "Male", female: "Female" }, locality: "Area", email: "Email",
  check: "Check for an existing patient", checking: "Checking…", noMatch: "No similar patient found.", insufficient: "Not enough information to check.", candidates: "Possible existing patients", birthYear: "Born {{y}}", link: "This is the same person: link", createNew: "Create a new patient", reject: "Reject request",
  linked: "Linked to the existing patient", created: "New patient created", rejected: "Request rejected",
  outcome: { label: "Match", EXACT: "Same person (certain)", STRONG: "Very likely the same", PROBABLE: "Probably the same", POSSIBLE: "Possibly the same", REVIEW: "Needs a look", WEAK: "Weak" },
  createTitle: "Create a new patient", firstEn: "First name (English)", lastEn: "Last name (English)", firstAr: "First name (Arabic)", lastAr: "Last name (Arabic)", gender: { M: "Male", F: "Female", UNKNOWN: "Not stated" }, createConfirm: "Create patient",
  rejectTitle: "Reject this request?", rejectBody: "The details the patient entered are deleted. This cannot be undone.", rejectKeep: "Keep", rejectConfirm: "Reject",
  offline: "You are offline. Registration decisions are never saved for later: nothing was changed.",
  err: { unknown: "No answer from the server. Refresh the list and check before trying again.", reviewed: "Someone already reviewed this request. Refresh the list.", nationalId: "The National ID does not match the date of birth or sex. Correct it on the web, then accept.", sharedPhone: "This phone number already belongs to another chart. Confirm on the web that it is a different person.", featureOff: "Self-registration is not switched on for your organisation.", notAllowed: "Your role cannot review registrations.", other: "Could not complete this. {{message}}" },
};
const ar = {
  title: "طلبات التسجيل", open: "طلبات التسجيل", empty: "لا توجد طلبات منتظرة", pending: "{{count}} بالانتظار", hint: "مرضى سجّلوا برمز QR. قارن كل طلب بالملفات الموجودة قبل قبوله. لا يتم دمج أي شيء تلقائيًا.",
  receivedAt: "وصل {{d}}", branch: "الفرع", phone: "الهاتف", nationalId: "الرقم القومي", dob: "تاريخ الميلاد", sexLabel: "النوع", sex: { male: "ذكر", female: "أنثى" }, locality: "المنطقة", email: "البريد الإلكتروني",
  check: "ابحث عن مريض موجود", checking: "جارٍ البحث…", noMatch: "لا يوجد مريض مشابه.", insufficient: "لا توجد معلومات كافية للبحث.", candidates: "مرضى موجودون محتملون", birthYear: "مواليد {{y}}", link: "نفس الشخص: اربط", createNew: "إنشاء مريض جديد", reject: "رفض الطلب",
  linked: "تم الربط بالمريض الموجود", created: "تم إنشاء مريض جديد", rejected: "تم رفض الطلب",
  outcome: { label: "التطابق", EXACT: "نفس الشخص (مؤكد)", STRONG: "على الأرجح نفس الشخص", PROBABLE: "غالبًا نفس الشخص", POSSIBLE: "ربما نفس الشخص", REVIEW: "يحتاج مراجعة", WEAK: "ضعيف" },
  createTitle: "إنشاء مريض جديد", firstEn: "الاسم الأول (إنجليزي)", lastEn: "اسم العائلة (إنجليزي)", firstAr: "الاسم الأول (عربي)", lastAr: "اسم العائلة (عربي)", gender: { M: "ذكر", F: "أنثى", UNKNOWN: "غير محدد" }, createConfirm: "إنشاء المريض",
  rejectTitle: "رفض هذا الطلب؟", rejectBody: "تُحذف البيانات التي أدخلها المريض. لا يمكن التراجع.", rejectKeep: "إبقاء", rejectConfirm: "رفض",
  offline: "أنت غير متصل. قرارات التسجيل لا تُحفظ لوقت لاحق أبدًا: لم يتغير شيء.",
  err: { unknown: "لا يوجد رد من الخادم. حدّث القائمة وتحقق قبل المحاولة مرة أخرى.", reviewed: "قام شخص آخر بمراجعة هذا الطلب. حدّث القائمة.", nationalId: "الرقم القومي لا يطابق تاريخ الميلاد أو النوع. صحّحه من الويب ثم اقبل الطلب.", sharedPhone: "رقم الهاتف هذا مسجّل على ملف آخر. أكّد من الويب أنه شخص مختلف.", featureOff: "التسجيل الذاتي غير مفعّل لمؤسستك.", notAllowed: "دورك لا يسمح بمراجعة التسجيل.", other: "تعذّر إتمام ذلك. {{message}}" },
};
export const clinicRegistrationStrings = { en: { clinic: { registrations: en } } as Record<string, unknown>, ar: { clinic: { registrations: ar } } as Record<string, unknown> };
