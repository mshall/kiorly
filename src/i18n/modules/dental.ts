/** Dental module (ADR-095, keys under `dental.*` and `tiles.dental.*`). Digits stay Western 0-9 in Arabic. Tooth names follow the dental engine's Arabic naming. */
const en = {
  tiles: { dental: {
    chairs: { title: "Today's chairs", desc: "Chairs and booked patients" },
    odontogram: { title: "Odontogram", desc: "Tooth chart, read only" },
    sterilization: { title: "Pack check", desc: "Is this instrument pack safe to use?" },
  } },
  dental: {
    unavailable: "Dental is not switched on for your account.",
    chairs: { empty: "No chairs have bookings today", chair: "Chair", free: "No bookings", open: "Open odontogram for {{name}}", a11y: "{{chair}}, {{count}} bookings" },
    odontogram: {
      numbering: "Tooth numbering", FDI: "FDI", UNIVERSAL: "Universal", PALMER: "Palmer", needPatient: "Open this screen from a chair booking or a patient's page.", readOnly: "Read only. Charting is done on the web app.",
      version: "Chart version {{n}}", signed: "Signed", unsigned: "Not signed", empty: "No findings charted", select: "Select a tooth to see its findings", noFindings: "No findings on this tooth",
      upper: "Upper", lower: "Lower", permanentTeeth: "Permanent teeth", primaryTeeth: "Primary teeth", tooth: "Tooth {{code}}, {{name}}", findings: "Findings", surfaces: "Surfaces", otherFinding: "Other finding",
    },
    toothName: { permanent: "{{arch}} {{side}} {{name}}", primary: "{{arch}} {{side}} {{name}}", arch: { UPPER: "Upper", LOWER: "Lower" }, side: { RIGHT: "right", LEFT: "left" } },
    pos: { permanent: { 1: "central incisor", 2: "lateral incisor", 3: "canine", 4: "first premolar", 5: "second premolar", 6: "first molar", 7: "second molar", 8: "third molar" }, primary: { 1: "primary central incisor", 2: "primary lateral incisor", 3: "primary canine", 4: "primary first molar", 5: "primary second molar" } },
    condition: {
      CARIES: "Caries", RESTORATION: "Restoration", SEALANT: "Sealant", FRACTURE: "Fracture", WEAR: "Wear", CROWN: "Crown", VENEER: "Veneer", ROOT_CANAL_TREATED: "Root canal treated", IMPLANT: "Implant", PONTIC: "Bridge pontic",
      MISSING: "Missing", UNERUPTED: "Unerupted", PARTIALLY_ERUPTED: "Partially erupted", IMPACTED: "Impacted", RETAINED_ROOT: "Retained root", PERIAPICAL_LESION: "Periapical lesion", DISCOLORATION: "Discoloration",
    },
    surface: { M: "Mesial", D: "Distal", B: "Buccal / labial", L: "Lingual", P: "Palatal", O: "Occlusal", I: "Incisal" },
    pack: {
      title: "Instrument pack check", hint: "Enter or scan the pack id. The answer comes from the sterilization record; this screen cannot change it.", placeholder: "Pack id", checking: "Checking the pack", result: "Pack {{id}}",
      status: { RELEASED: "Released", QUARANTINED: "Quarantined", FAILED: "Failed", EXPIRED: "Expired", ALREADY_USED: "Already used", UNKNOWN: "Not confirmed" },
      verdict: { RELEASED: "Released: may be used", QUARANTINED: "Quarantined: do not use", FAILED: "Failed: do not use", EXPIRED: "Expired: do not use, reprocess the pack", ALREADY_USED: "Already used: do not use, reprocess the pack", UNKNOWN: "Status not confirmed: do not use" },
      noOverride: "There is no override. A pack that is not released cannot be used: set it aside and tell the sterilization lead.",
      reasons: "Reasons", expires: "Expires {{d}}", usedAt: "Used {{d}}", notFound: "This pack id was not found. Do not use the pack.", offline: "You are offline, so the pack could not be checked. Do not use the pack until it is checked.",
      error: "The pack could not be checked. Do not use the pack until it is checked. {{message}}", again: "Check another pack",
    },
  },
};
const ar = {
  tiles: { dental: {
    chairs: { title: "كراسي اليوم", desc: "الكراسي والمرضى المحجوزون" },
    odontogram: { title: "مخطط الأسنان", desc: "مخطط الأسنان، للعرض فقط" },
    sterilization: { title: "فحص العبوة", desc: "هل عبوة الأدوات آمنة للاستخدام؟" },
  } },
  dental: {
    unavailable: "خدمة الأسنان غير مفعّلة لحسابك.",
    chairs: { empty: "لا توجد حجوزات على الكراسي اليوم", chair: "كرسي", free: "لا توجد حجوزات", open: "فتح مخطط أسنان {{name}}", a11y: "{{chair}}، {{count}} حجوزات" },
    odontogram: {
      numbering: "نظام ترقيم الأسنان", FDI: "FDI", UNIVERSAL: "العالمي", PALMER: "بالمر", needPatient: "افتح هذه الشاشة من حجز على كرسي أو من صفحة المريض.", readOnly: "للعرض فقط. التسجيل يتم من تطبيق الويب.",
      version: "إصدار المخطط {{n}}", signed: "موقّع", unsigned: "غير موقّع", empty: "لا توجد حالات مسجلة", select: "اختر سنًا لعرض حالاته", noFindings: "لا توجد حالات على هذا السن",
      upper: "العلوي", lower: "السفلي", permanentTeeth: "الأسنان الدائمة", primaryTeeth: "الأسنان اللبنية", tooth: "السن {{code}}، {{name}}", findings: "الحالات", surfaces: "الأسطح", otherFinding: "حالة أخرى",
    },
    toothName: { permanent: "{{name}} ({{arch}}، {{side}})", primary: "{{name}} ({{arch}}، {{side}})", arch: { UPPER: "الفك العلوي", LOWER: "الفك السفلي" }, side: { RIGHT: "الجهة اليمنى", LEFT: "الجهة اليسرى" } },
    pos: { permanent: { 1: "القاطعة المركزية", 2: "القاطعة الجانبية", 3: "الناب", 4: "الضاحك الأول", 5: "الضاحك الثاني", 6: "الضرس الأول", 7: "الضرس الثاني", 8: "ضرس العقل" }, primary: { 1: "القاطعة المركزية اللبنية", 2: "القاطعة الجانبية اللبنية", 3: "الناب اللبني", 4: "الضرس الأول اللبني", 5: "الضرس الثاني اللبني" } },
    condition: {
      CARIES: "تسوس", RESTORATION: "حشو", SEALANT: "حشو وقائي", FRACTURE: "كسر", WEAR: "تآكل", CROWN: "تاج", VENEER: "قشرة", ROOT_CANAL_TREATED: "معالج عصبيًا", IMPLANT: "زرعة", PONTIC: "سن جسر",
      MISSING: "مفقود", UNERUPTED: "لم يبزغ", PARTIALLY_ERUPTED: "بازغ جزئيًا", IMPACTED: "منطمر", RETAINED_ROOT: "جذر متبقٍ", PERIAPICAL_LESION: "آفة حول الذروة", DISCOLORATION: "تغير اللون",
    },
    surface: { M: "إنسي", D: "وحشي", B: "دهليزي", L: "لساني", P: "حنكي", O: "إطباقي", I: "قاطع" },
    pack: {
      title: "فحص عبوة الأدوات", hint: "أدخل رقم العبوة أو امسحه. الإجابة من سجل التعقيم، وهذه الشاشة لا تغيّرها.", placeholder: "رقم العبوة", checking: "جارٍ فحص العبوة", result: "العبوة {{id}}",
      status: { RELEASED: "مُفرج عنها", QUARANTINED: "في الحجر", FAILED: "فاشلة", EXPIRED: "منتهية الصلاحية", ALREADY_USED: "سبق استخدامها", UNKNOWN: "غير مؤكدة" },
      verdict: { RELEASED: "مُفرج عنها: يمكن استخدامها", QUARANTINED: "في الحجر: لا تستخدمها", FAILED: "فاشلة: لا تستخدمها", EXPIRED: "منتهية الصلاحية: لا تستخدمها، أعد معالجة العبوة", ALREADY_USED: "سبق استخدامها: لا تستخدمها، أعد معالجة العبوة", UNKNOWN: "الحالة غير مؤكدة: لا تستخدمها" },
      noOverride: "لا يوجد تجاوز. العبوة غير المُفرج عنها لا تُستخدم: ضعها جانبًا وأبلغ مسؤول التعقيم.",
      reasons: "الأسباب", expires: "تنتهي {{d}}", usedAt: "استُخدمت {{d}}", notFound: "رقم العبوة غير موجود. لا تستخدم العبوة.", offline: "أنت غير متصل فلم يتم فحص العبوة. لا تستخدمها حتى يتم فحصها.",
      error: "تعذّر فحص العبوة. لا تستخدمها حتى يتم فحصها. {{message}}", again: "فحص عبوة أخرى",
    },
  },
};
export const dentalStrings = { en, ar };
