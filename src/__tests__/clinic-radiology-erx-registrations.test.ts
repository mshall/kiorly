import { ApiError } from "@/api/errors";
import { addExam, amendRadBody, cancelRadBody, classifyRadError, createRadBody, emptyRadForm, radActions, radFormValid, radUiStatus, removeExam } from "@/modules/clinic/radiologyReferrals";
import { canCancelRx, classifyRxCancelError, rxCancelBody, rxCancelValid, rxHeadline, type RxState } from "@/modules/clinic/erx";
import { acceptCreateBody, acceptLinkBody, classifyRegError, createFormFrom, createFormValid, matchTone, splitName } from "@/modules/clinic/registrations";
import { resources } from "@/i18n";

const err = (status: number, errorCode: string, extra: Record<string, unknown> = {}) => new ApiError(status, `HTTP_${status}`, "m", { errorCode, ...extra });

describe("radiology referrals logic", () => {
  it("maps statuses and offered actions", () => {
    expect(radUiStatus({ status: "DRAFT" })).toBe("draft");
    expect(radUiStatus({ status: "ISSUED", snapshot: { version: 1, status: "ISSUED", validUntil: "x", expired: true } })).toBe("expired");
    expect(radUiStatus({ status: "ISSUED", snapshot: null })).toBe("issued");
    expect(radUiStatus({ status: "CANCELLED" })).toBe("cancelled");
    expect(radActions({ status: "DRAFT" }, true)).toEqual({ issue: true, edit: true, amend: false, cancel: false });
    expect(radActions({ status: "ISSUED" }, true)).toEqual({ issue: false, edit: false, amend: true, cancel: true });
    expect(radActions({ status: "CANCELLED" }, true)).toEqual({ issue: false, edit: false, amend: false, cancel: false });
    expect(radActions({ status: "ISSUED" }, false).cancel).toBe(false);
  });
  it("needs 1 to 20 named exams and builds only DTO fields", () => {
    let f = emptyRadForm(); expect(radFormValid(f)).toBe(false);
    f = { ...f, exams: addExam(f.exams, "Chest PA") }; expect(radFormValid(f)).toBe(true);
    expect(addExam(f.exams, " chest pa ")).toHaveLength(1); expect(addExam(f.exams, "x")).toHaveLength(1); expect(removeExam(f.exams, 0)).toHaveLength(0);
    expect(createRadBody(f, { clinicId: "c", patientId: "p" })).toMatchObject({ clinicId: "c", patientId: "p", modality: "XR", priority: "ROUTINE", exams: [{ nameEn: "Chest PA" }] });
    expect(amendRadBody(f, "MODALITY_CHANGED", true)).toMatchObject({ reasonCode: "MODALITY_CHANGED", acknowledgeDuplicates: true });
    expect(cancelRadBody("DUPLICATE", "  twice ")).toEqual({ reasonCode: "DUPLICATE", reason: "twice" });
  });
  it("classifies server refusals", () => {
    expect(classifyRadError(err(403, "PRACTITIONER_NOT_VERIFIED", { reason: "r" }))).toEqual({ kind: "notVerified", reason: "r" });
    expect(classifyRadError(err(409, "RADIOLOGY_REFERRAL_DUPLICATE")).kind).toBe("duplicate");
    expect(classifyRadError(err(409, "RADIOLOGY_REFERRAL_NO_CONSENT")).kind).toBe("noConsent");
    expect(classifyRadError(err(409, "RADIOLOGY_REFERRAL_CANCELLED")).kind).toBe("cancelled");
    expect(classifyRadError(err(403, "RADIOLOGY_REFERRAL_NOT_OWNER")).kind).toBe("notOwner");
    expect(classifyRadError(err(403, "X")).kind).toBe("notAllowed");
    expect(classifyRadError(new Error("boom")).kind).toBe("other");
  });
});

describe("eRx lifecycle logic", () => {
  const st = (status: string, awaiting = false): RxState => ({ awaitingResign: awaiting, sentToPharmacy: true, versions: [{ version: 1, status, issuedAt: "", supersededAt: null, cancelledAt: null, cancelReason: null }] });
  it("reads the newest version and offers cancel only while active", () => {
    expect(rxHeadline(undefined)).toBe("none"); expect(rxHeadline(st("ISSUED"))).toBe("active"); expect(rxHeadline(st("CANCELLED"))).toBe("cancelled"); expect(rxHeadline(st("ISSUED", true))).toBe("awaitingResign");
    expect(canCancelRx(st("ISSUED"), true)).toBe(true); expect(canCancelRx(st("ISSUED"), false)).toBe(false); expect(canCancelRx(st("CANCELLED"), true)).toBe(false); expect(canCancelRx(st("ISSUED", true), true)).toBe(false);
  });
  it("validates the reason and classifies errors", () => {
    expect(rxCancelValid("ab")).toBe(false); expect(rxCancelValid(" abc ")).toBe(true); expect(rxCancelBody("SAFETY", " x y ")).toEqual({ reasonCode: "SAFETY", reason: "x y" });
    expect(classifyRxCancelError(err(400, "RX_CANCEL_REASON_REQUIRED"))).toBe("reasonRequired");
    expect(classifyRxCancelError(new ApiError(403, "HTTP_403", "Only the prescribing doctor or a supervisor can cancel a prescription"))).toBe("notOwner");
    expect(classifyRxCancelError(new ApiError(403, "HTTP_403", "nope"))).toBe("notAllowed");
  });
});

describe("registration inbox logic", () => {
  it("splits names and prefills the create form from either script", () => {
    expect(splitName("Mona Hassan Ali")).toEqual({ first: "Mona", last: "Hassan Ali" }); expect(splitName("Mona")).toEqual({ first: "Mona", last: "" });
    const c = createFormFrom({ nameAr: "منى حسن", phone: "01000000000", sex: "female" });
    expect(c).toMatchObject({ firstNameAr: "منى", lastNameAr: "حسن", firstNameEn: "منى", gender: "F" }); expect(createFormValid(c)).toBe(true);
    expect(createFormValid({ ...c, lastNameEn: "" })).toBe(false);
  });
  it("builds only the reviewed fields for accept, never a merge", () => {
    const c = createFormFrom({ nameEn: "Mona Hassan", nameAr: "منى حسن" });
    const b = acceptCreateBody(c, { phone: "01000000000", dob: "1990-01-31", nationalId: "29001310100000" });
    expect(b.mode).toBe("create"); expect(b.patient).toMatchObject({ acquisitionChannel: "OTHER", phone: "01000000000", dob: "1990-01-31", nationalId: "29001310100000" });
    expect(acceptLinkBody("p1")).toEqual({ mode: "link", patientId: "p1" });
  });
  it("classifies refusals and match tones", () => {
    expect(classifyRegError(err(409, "SUBMISSION_NOT_PENDING")).kind).toBe("reviewed");
    expect(classifyRegError(err(400, "NATIONAL_ID_INVALID")).kind).toBe("nationalId");
    expect(classifyRegError(err(403, "X")).kind).toBe("notAllowed");
    expect(matchTone("STRONG")).toBe("danger"); expect(matchTone("POSSIBLE")).toBe("warning"); expect(matchTone("WEAK")).toBe("muted");
  });
});

describe("new staff strings", () => {
  const keys = (o: unknown, p = ""): string[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => keys(v, p ? `${p}.${k}` : k)) : [p]);
  it("have the same keys in English and Arabic, with Western digits only", () => {
    for (const ns of ["radiology", "erx", "registrations"]) {
      const en = (resources.en.translation as never as { clinic: Record<string, unknown> }).clinic[ns]; const ar = (resources.ar.translation as never as { clinic: Record<string, unknown> }).clinic[ns];
      expect(keys(ar).sort()).toEqual(keys(en).sort());
      expect(JSON.stringify(ar)).not.toMatch(/[٠-٩]/);
    }
  });
});
