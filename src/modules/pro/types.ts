/** Shapes of the platform responses these screens read (only the fields shown). */
export interface Named { nameEn: string | null; nameAr: string | null }
export interface Total { currency: string; outstandingMinor: number; settledMinor: number }
export interface Task { id: string; kind: string; severity: string; titleEn?: string; titleAr?: string; read?: boolean; orgNameEn: string | null; orgNameAr: string | null; dueAt: string | null }
export interface Entry { id: string; source: string; category: string; state: string; startsAt: string; endsAt: string; privateTitle?: string | null }
export interface Privilege { id: string; procedureId: string; status: string; nameEn?: string | null; nameAr?: string | null; usable?: boolean }
export interface Affiliation { id: string; status: string; validTo: string | null; facilityId: string; facilityNameEn: string | null; facilityNameAr: string | null; privileges: Privilege[] }
export interface ProHome { profile: { nameEn: string; nameAr: string; specialty: string; status: string; licenceNumber: string; licenceValidTo: string | null }; affiliations: Affiliation[]; upcoming: Entry[]; tasks: Task[]; finance: { totals: Total[] } }
export interface Surgeon {
  profile: { nameEn: string; nameAr: string; specialty: string; status: string; licenceValidTo: string | null };
  sites: Affiliation[]; surgeries: Entry[]; earnings: Total[];
  cases: Array<{ id: string; patientDisplayRef: string | null; procedureNameEn: string | null; procedureNameAr: string | null; facilityNameEn: string | null; facilityNameAr: string | null; journeyStatus: string; medicalReadiness: string; next: string | null }>;
  expiring: Array<{ id: string; kind: string; orgNameEn: string | null; orgNameAr: string | null; dueAt: string }>;
  quotations: Array<{ quotationId: string; status: string; validUntil: string | null; approvedByMe: boolean }>;
  disputes: Array<{ id: string; kind: string; state: string; reviewDueAt: string }>;
}
export interface Finance { totals: Total[]; entries: Array<{ id: string; kind: string; amountMinor: number; currency: string; status: string; occurredAt: string }> }
export interface CalendarData { entries: Entry[]; conflicts: unknown[] }
export interface LegalHome {
  organization: { legalName: string; legalNameAr: string; status: string };
  facilities: Array<Named & { id: string; status: string }>; branches: Array<Named & { id: string; status: string }>;
  subscriptions: Array<{ product: string; status: string; validTo: string | null }>; products: string[];
  integrations: Array<{ product: string; kind: string; status: string }>;
  members: Array<Named & { relationshipId: string; role: string; status: string }> | null;
  contracts: Array<{ kind: string; reference: string; status: string; validTo: string | null }> | null;
  credentials: Array<{ type: string; issuer: string; status: string; expiresAt: string | null }>;
  consolidated: Total[] | null;
  exceptions: Array<{ kind: string; ref: string; status: string; at: string | null }>;
}
export interface FacilityHome {
  facility: (Named & { status: string; licenceValidTo: string | null }) | null; branches: Array<Named & { id: string; status: string }>;
  practitioners: Array<Named & { affiliationId: string; status: string; specialty: string | null }>;
  upcoming: Array<{ category: string; state: string; startsAt: string; endsAt: string }>;
  exceptions: Array<{ kind: string; at: string | null }>;
}
export interface HospitalCases { cases: Array<{ id: string; journeyStatus: string; medicalReadiness: string; updatedAt: string }> }
export interface CommandCenter {
  leads: number; conversionBps: number | null; activeCases: number; operationalExceptions: number;
  money: Array<{ currency: string; agencyRevenueMinor: number | null; feeCollectionsMinor: number; outstandingReceivablesMinor: number; platformAndPartnerFeesPayableMinor: number; contributionMarginMinor: number | null; casesWithIncompleteCosts: number }>;
  packages: Array<{ templateId: string; currency: string; cases: number; completeCases: number; marginMinor: number | null }>;
}
export interface CoordinatorDay {
  today: Array<{ id: string; kind: string; title: string; status: string; startsAt: string; location: string | null }>;
  atRisk: Array<{ id: string; kind: string; title: string; status: string; startsAt: string; location: string | null }>;
  followUps: Array<{ id: string; note?: string | null; dueAt: string | null }>; openInquiries: number;
}
export interface Trip { id: string; reference: string; status: string; travellerName?: string | null }
export interface DriverTask { id: string; kind: string; pickup: string; dropoff: string; startsAt: string; passengers: number; flightRef: string | null; status: string; traveller: string }
export interface Action { id: string; ruleId: string; category: string; severity: string; evidence: string[]; recommendation: string; status: string; measuredOutcome: string | null }
export interface TwinRun { servedCases: number; unservedCases: number; revenueMinor: number; contributionMinor: number }
export interface Twin { currency: string; baseline: TwinRun; scenario: TwinRun; contributionDeltaMinor: number }
