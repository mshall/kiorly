/** Dental product screens in the staff app (own Dental API, not the Clinic): keys `tiles.dental.workorders` and `dental.workorders.*`. Digits stay Western 0-9 in Arabic. */
export const dentalProductStrings = {
  en: { tiles: { dental: { workorders: { title: "Lab work orders", desc: "Crowns, bridges and dentures at the lab" } } },
    dental: { workorders: { empty: "No lab work orders.", due: "Due", overdue: "Overdue", remakes: "Remakes", items: "Items", vendorIN_HOUSE: "In-house lab", vendorEXTERNAL: "External lab",
      note: "Creating and sending orders stays on the web workspace. This list is read only.",
      state: { DRAFT: "Draft", SENT: "Sent to lab", ACCEPTED_BY_VENDOR: "Accepted by lab", IN_PRODUCTION: "In production", SHIPPED: "Shipped", RECEIVED: "Received", TRY_IN: "Try-in", COMPLETED: "Completed", REMAKE_REQUESTED: "Remake requested", REJECTED_BY_VENDOR: "Rejected by lab", CANCELLED: "Cancelled", OTHER: "Other" } } } },
  ar: { tiles: { dental: { workorders: { title: "طلبات معمل الأسنان", desc: "التيجان والجسور والأطقم في المعمل" } } },
    dental: { workorders: { empty: "لا توجد طلبات معمل.", due: "الموعد", overdue: "متأخر", remakes: "إعادة تصنيع", items: "البنود", vendorIN_HOUSE: "معمل داخلي", vendorEXTERNAL: "معمل خارجي",
      note: "إنشاء الطلبات وإرسالها يتم على مساحة الويب. هذه القائمة للعرض فقط.",
      state: { DRAFT: "مسودة", SENT: "أُرسل للمعمل", ACCEPTED_BY_VENDOR: "قبله المعمل", IN_PRODUCTION: "قيد التصنيع", SHIPPED: "تم الشحن", RECEIVED: "تم الاستلام", TRY_IN: "تجربة", COMPLETED: "مكتمل", REMAKE_REQUESTED: "طلب إعادة تصنيع", REJECTED_BY_VENDOR: "رفضه المعمل", CANCELLED: "ملغى", OTHER: "أخرى" } } } },
} as const;
