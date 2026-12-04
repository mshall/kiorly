/**
 * Dental front desk on the phone (gap D07): register a patient, draft and issue invoices from a treatment plan, approve consent forms.
 * The Dental API checks every rule (permissions, prices, plan ownership, form approval by a legal reviewer); the app only prepares the request.
 * Writes are never queued offline (money and consent).
 */
import { ApiError } from "@/api/errors";
import type { PlanItem, PlanView } from "@/modules/dental/work";

export const FRONT_DESK_PERMS = ["dental.front_desk", "dental.chart", "dental.plan", "dental.admin"] as const;
export const canRegister = (perms: readonly string[]) => FRONT_DESK_PERMS.some((p) => perms.includes(p));
export const canBill = (perms: readonly string[]) => perms.includes("dental.billing.manage");
export const canApproveForms = (perms: readonly string[]) => perms.includes("dental.consent.manage");

const rnd = () => Math.random().toString(36).slice(2, 6);
/** A new patient number (the practice may also type its own). Letters, digits and dashes only, as the API's identifier rule. */
export const newPatientRef = (now = Date.now()) => `p-${now.toString(36)}${rnd()}`;
export const newId = (kind: string, now = Date.now()) => `${kind}-${now.toString(36)}${rnd()}`;

export interface RegistrationForm { patientRef: string; fullName: string; dob: string; phone: string; locale: "ar" | "en"; allergies: string; anticoagulant: boolean; messagingOptIn: boolean }
export type RegistrationError = "ref" | "name" | "dob" | "dobFuture" | "phone";

export function validateRegistration(f: RegistrationForm, today = new Date().toISOString().slice(0, 10)): RegistrationError[] {
  const out: RegistrationError[] = [];
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/.test(f.patientRef.trim())) out.push("ref");
  if (f.fullName.trim().length < 2) out.push("name");
  const d = f.dob.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) out.push("dob");
  else if (d > today) out.push("dobFuture");
  if (f.phone.trim() && !/^\+?[0-9 ]{8,16}$/.test(f.phone.trim())) out.push("phone");
  return out;
}

/** The API body for `POST /v1/patients`. Allergies are a comma list typed by the receptionist; empty pieces dropped. */
export function registrationBody(f: RegistrationForm) {
  const allergies = f.allergies.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
  return {
    patientRef: f.patientRef.trim(), dob: f.dob.trim(),
    profile: { fullName: f.fullName.trim(), ...(f.phone.trim() ? { phone: f.phone.replace(/\s+/g, "") } : {}), locale: f.locale, messagingOptIn: f.messagingOptIn, allergies, conditions: [], medications: [], anticoagulant: f.anticoagulant },
  };
}

/** Plan items that can still be invoiced: not cancelled and not yet billed. */
export const billableItems = (p: PlanView | undefined): PlanItem[] => (p?.plan.items ?? []).filter((i) => i.status !== "CANCELLED" && (i.payment?.state ?? "UNBILLED") === "UNBILLED");
export const draftInvoiceBody = (patientRef: string, planId: string, itemIds: string[], invoiceId = newId("inv")) => ({ invoiceId, patientRef, planId, itemIds });

export interface FormTemplate { id: string; rev: number; template: { kind: string; titleEn: string; titleAr: string; status: string; version: number } }
/** Drafts first (they wait for approval), then approved, then retired; newest version first inside each group. */
export function sortForms(rows: FormTemplate[]): FormTemplate[] {
  const rank = (s: string) => (s === "DRAFT" ? 0 : s === "APPROVED" ? 1 : 2);
  return [...rows].sort((a, b) => rank(a.template.status) - rank(b.template.status) || a.template.kind.localeCompare(b.template.kind) || b.template.version - a.template.version);
}
export const legalRefOk = (s: string) => s.trim().length >= 3 && s.trim().length <= 120;

/** Known Dental refusals shown in the person's language; anything else shows the server's sentence. */
export const DESK_ERRORS = ["PRICE_MISSING", "ITEM_CANCELLED", "VERSION_CONFLICT", "SIGNED_IMMUTABLE", "FORBIDDEN", "DUPLICATE", "ALREADY_EXISTS", "NOT_FOUND"] as const;
export function deskErrorKey(e: unknown): string | null {
  if (!(e instanceof ApiError)) return null;
  if (e.isNetwork) return "dental.w.offline";
  if (e.status === 403 && !e.isFeatureDisabled) return "common.notAllowed";
  if (e.status === 409 && /duplicate|unique|exists/i.test(e.message)) return "wcStaff.dental.err.DUPLICATE";
  return (DESK_ERRORS as readonly string[]).includes(e.code) ? `wcStaff.dental.err.${e.code}` : null;
}
