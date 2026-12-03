import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';

/** Radiology, Dental and Nurse flows of the staff app on the web build, every API answer mocked (verticals.config.ts). EN and AR screenshots per screen. */
const SHOTS = process.env.SHOTS_DIR ?? new URL('../Docs/screenshots/verticals/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const J = (body: unknown, status = 200) => ({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(body) });
const ENT = { key: 'mobile_staff_app', enabled: true, requiredPlan: 'PRO', reason: null };
const boot = (product: string, role: string, extra: Record<string, unknown> = {}) => ({ apiVersion: 1, product, serverTime: new Date().toISOString(), user: { id: 'u1', name: role === 'NURSE' ? 'Sara Adel' : 'Dr Omar Khaled', email: 'u@demo.test', role, roles: [role] }, org: { id: 'o1', name: 'Demo', plan: 'PRO' }, entitlement: ENT, safetyAlertsOnly: false, modules: [], upgrade: null, permissions: ['radiology.view', 'radiology.report', 'radiology.images.view', 'radiology.register', 'dental.billing.view', 'dental.billing.manage'], flags: { 'dental.staff_app': true, 'nurse.mar': true, 'dental.kiorly_pay': true }, device: { status: 'ACTIVE' }, ...extra });

type Calls = { method: string; url: string; body: unknown }[];
async function mockAll(page: Page, calls: Calls, over: Record<string, unknown> = {}) {
  await page.route(/\.mock\.test\//, async (r) => {
    const req = r.request(); const u = new URL(req.url()); const k = `${req.method()} ${u.host.split('.')[0]}${u.pathname.replace(/^\/(api\/)?v1/, '')}`;
    if (req.method() === 'OPTIONS') return r.fulfill(J({}));
    if (req.method() !== 'GET') calls.push({ method: req.method(), url: k, body: req.postDataJSON?.() ?? null });
    if (k in over) { const v = over[k] as { __status?: number; body?: unknown }; return v && typeof v === 'object' && '__status' in v ? r.fulfill(J(v.body, v.__status)) : r.fulfill(J(v)); }
    const R: Record<string, unknown> = {
      'POST radiology/auth/dev-login': { token: 'rt' }, 'GET radiology/mobile/bootstrap': boot('radiology', 'RADIOLOGIST'), 'GET radiology/auth/dev-orgs': { orgs: [] },
      'GET radiology/worklists/radiologist': [{ id: 'e1', accession: 'ACC-1001', modality: 'CT', state: 'IMAGES_RECEIVED', report_id: 'r1' }, { id: 'e2', accession: 'ACC-1002', modality: 'MR', state: 'IMAGES_RECEIVED', report_id: 'r2' }],
      'POST radiology/exams/e1/viewer-launch': { url: 'https://viewer.mock.test/viewer?study=1.2.3&token=t', expiresInSeconds: 300, notForDiagnosticUse: true },
      'POST radiology/exams/e2/viewer-launch': { __status: 409, body: { code: 'VIEWER_NOT_CONFIGURED', message: 'no viewer' } },
      'POST dental/auth/dev-login': { token: 'dt' }, 'GET dental/mobile/bootstrap': boot('dental', 'DENTIST'),
      'GET dental/patients/DP-1/summary': { patient: { patientRef: 'DP-1', age: 34, profile: { fullName: 'Mona Hassan' }, alerts: [{ kind: 'ALLERGY', text: 'Penicillin' }], rev: 1 }, latestExam: null, latestPerio: null, plans: [], upcoming: [], recalls: [], counts: { notes: 0, consents: 0, attachments: 0 }, balanceDueMinor: 100000 },
      'GET dental/patients/DP-1/exams': { exams: [] },
      'GET dental/invoices': { invoices: [{ id: 'i1', number: 'INV-2026-0012', state: 'PARTIALLY_PAID', totalMinor: 150000, paidMinor: 50000, balanceMinor: 100000, invoice: { currency: 'EGP', issuedAt: '2026-12-01T10:00:00Z' } }, { id: 'i2', number: 'INV-2026-0009', state: 'PAID', totalMinor: 40000, paidMinor: 40000, balanceMinor: 0, invoice: { currency: 'EGP', issuedAt: '2026-11-20T10:00:00Z' } }] },
      'POST clinic/auth/login': { accessToken: 'ct', refreshToken: 'cr' }, 'GET clinic/mobile/bootstrap': boot('clinic', 'NURSE'), 'POST clinic/mobile/devices': { id: 'd1', deviceToken: 'dvt' },
      'GET clinic/nurse/mar/patients/p1/orders': { items: [{ id: 'o1', patientId: 'p1', source: 'PHOTO', prescriberName: 'Dr Laila Hassan', orderedOn: '2026-12-01', expiresOn: '2099-12-31', controlled: false, status: 'ACTIVE', lines: [{ medicineName: 'Ceftriaxone 1 g', dose: '1 g', route: 'IV', frequency: 'once daily' }] }, { id: 'o2', patientId: 'p1', source: 'SHARED', prescriberName: 'Dr Laila Hassan', orderedOn: '2026-12-01', expiresOn: '2099-12-31', controlled: true, status: 'ACTIVE', lines: [{ medicineName: 'Morphine 10 mg', dose: '5 mg', route: 'SC' }] }] },
      'GET clinic/nurse/mar/patients/p1/administrations': { items: [{ id: 'g1', medicineName: 'Paracetamol 1 g', dose: '1 g', route: 'PO', administeredAt: '2026-12-02T08:00:00Z', doctorOrderId: 'o1' }] },
      'POST clinic/nurse/mar/administrations': { id: 'g2' },
      'GET radiology/me': { kiorlyPay: true },
      'GET radiology/bookings/b1/online-payments': [{ intentId: 'pi0', purpose: 'DEPOSIT', model: 'STANDALONE', amountMinor: 50000, currency: 'EGP', status: 'SUCCEEDED', capturedMinor: 50000, refundedMinor: 0, payUrl: null, refunds: [] }],
      'POST radiology/bookings/b1/online-payments': { intentId: 'pi1', purpose: 'FULL', model: 'STANDALONE', amountMinor: 150000, currency: 'EGP', status: 'REQUIRES_ACTION', payUrl: 'https://pay.mock.test/c/pi1', replayed: false },
      'GET dental/invoices/i1/online-payments': { payments: [] },
      'POST dental/invoices/i1/online-payments': { intentId: 'pd1', purpose: 'PARTIAL', model: 'STANDALONE', amountMinor: 50000, currency: 'EGP', status: 'REQUIRES_ACTION', payUrl: 'https://pay.mock.test/c/pd1' },
    };
    if (k in R) { const v = R[k] as { __status?: number; body?: unknown }; return v && typeof v === 'object' && '__status' in v ? r.fulfill(J(v.body, v.__status)) : r.fulfill(J(v)); }
    if (req.method() === 'GET') return r.fulfill(J([]));
    return r.fulfill(J({ ok: true }));
  });
}
/** Nurse: the real password sign-in screen. Radiology and Dental: a release build refuses their development sign-in (production is Kiorex Passport), so the test starts
 *  from the session a Passport sign-in leaves behind (token + bootstrap in storage); everything after that goes through the app and the mocked API. */
async function signIn(page: Page, entry: 'radiology' | 'dental' | 'nurse', lang: 'en' | 'ar') {
  if (entry !== 'nurse') {
    const session = { product: entry, token: `${entry}-token`, auth: 'passport', userName: 'Dr Omar Khaled', email: 'u@demo.test', deviceId: 'e2e-device', signedInAt: new Date().toISOString() };
    await page.addInitScript(([k, v, l]) => { sessionStorage.setItem(k, v); localStorage.setItem('kw-lang', l); }, [`kw-session-${entry}`, JSON.stringify(session), lang] as const);
    return;
  }
  await page.goto('/sign-in');
  await page.getByTestId('language-menu').click(); await page.getByTestId(`language-menu-${lang}`).click();
  await page.getByTestId('product-nurse').click();
  const pw = page.getByTestId('signin-method-password'); if (await pw.count()) await pw.click();
  await page.getByTestId('signin-email').fill('nurse@demo.test'); await page.getByTestId('signin-password').fill('x-not-a-real-password');
  await page.getByTestId('signin-submit').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/sign-in'), { timeout: 20_000 });
}
/** Waits for the animated splash to finish (it unmounts) before taking the picture. */
const shot = async (page: Page, name: string) => { await expect(page.getByTestId('splash-by')).toHaveCount(0, { timeout: 10_000 }); await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage: false }); };

for (const lang of ['en', 'ar'] as const) {
  test.describe(`staff verticals (${lang})`, () => {
    test(`radiology: worklist, viewer launch (https only, audited server side), refusal worded`, async ({ page, context }) => {
      const calls: Calls = []; await mockAll(page, calls); await context.route(/viewer\.mock\.test/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><h1>Viewer</h1></body></html>' }));
      await signIn(page, 'radiology', lang);
      await page.goto('/radiology/reporting');
      await expect(page.getByTestId('exam-ACC-1001')).toBeVisible();
      await shot(page, `staff-radiology-worklist-${lang}`);
      const popup = page.waitForEvent('popup');
      await page.getByTestId('viewer-ACC-1001').click();
      const viewer = await popup; await viewer.waitForURL(/https:\/\/viewer\.mock\.test\/viewer/); await viewer.close();
      expect(calls.filter((c) => c.url.endsWith('viewer-launch')).map((c) => c.url)).toEqual(['POST radiology/exams/e1/viewer-launch']);
      await page.getByTestId('viewer-ACC-1002').click();
      await expect(page.getByTestId('viewer-ACC-1002-error')).toContainText(lang === 'en' ? 'No image viewer is set up for your organisation yet.' : 'لم يُعدّ عارض صور لمؤسستك بعد.');
      await shot(page, `staff-radiology-viewer-refusal-${lang}`);
    });
    test(`dental: patient billing summary`, async ({ page }) => {
      await mockAll(page, []); await signIn(page, 'dental', lang);
      await page.goto('/dental/patient?ref=DP-1');
      await expect(page.getByTestId('dental-patient')).toBeVisible();
      await page.getByTestId('patient-tabs-billing').click();
      await expect(page.getByTestId('dental-billing-balance')).toHaveText(/1,000(\.00)? EGP/);
      await expect(page.getByTestId('invoice-i1')).toBeVisible();
      await shot(page, `staff-dental-billing-${lang}`);
    });
    test(`nurse: medications, controlled dose needs a witness, dose recorded`, async ({ page }) => {
      const calls: Calls = []; await mockAll(page, calls); await signIn(page, 'nurse', lang);
      await page.goto('/clinic/medications?patientId=p1&appointmentId=a1');
      await expect(page.getByTestId('mar-order-o1')).toBeVisible();
      await shot(page, `staff-nurse-medications-${lang}`);
      await page.getByTestId('mar-record-o2-0').click();
      await expect(page.getByTestId('mar-confirm')).toBeDisabled();
      await page.getByTestId('mar-witness').fill('Nurse Hana');
      await shot(page, `staff-nurse-record-dose-${lang}`);
      await page.getByTestId('mar-confirm').click();
      await expect.poll(() => calls.filter((c) => c.url === 'POST clinic/nurse/mar/administrations').map((c) => c.body)).toEqual([{ patientId: 'p1', doctorOrderId: 'o2', visitAppointmentId: 'a1', medicineName: 'Morphine 10 mg', dose: '5 mg', route: 'SC', witnessName: 'Nurse Hana' }]);
    });
  });
}

for (const lang of ['en', 'ar'] as const) {
  test.describe(`staff front-desk pay (${lang})`, () => {
    test('radiology: create a payment link, QR shown, status paid only from the signed status', async ({ page }) => {
      const calls: Calls = []; let created = false;
      await mockAll(page, calls, {});
      await page.route(/radiology\.mock\.test\/v1\/bookings\/b1\/online-payments/, async (r) => {
        if (r.request().method() === 'OPTIONS') return r.fulfill(J({}));
        if (r.request().method() === 'POST') { created = true; calls.push({ method: 'POST', url: 'POST radiology/bookings/b1/online-payments', body: r.request().postDataJSON() }); return r.fulfill(J({ intentId: 'pi1', purpose: 'FULL', amountMinor: 150000, currency: 'EGP', status: 'REQUIRES_ACTION', payUrl: 'https://pay.mock.test/c/pi1' }, 201)); }
        return r.fulfill(J([...(created ? [{ intentId: 'pi1', purpose: 'FULL', amountMinor: 150000, currency: 'EGP', status: 'REQUIRES_ACTION', payUrl: 'https://pay.mock.test/c/pi1' }] : []), { intentId: 'pi0', purpose: 'DEPOSIT', amountMinor: 50000, currency: 'EGP', status: 'SUCCEEDED', payUrl: null, refunds: [] }]));
      });
      await signIn(page, 'radiology', lang);
      await page.goto('/pay/collect?product=radiology&id=b1&title=Mona%20Hassan');
      await expect(page.getByTestId('pay-create-link')).toBeVisible();
      await shot(page, `staff-pay-radiology-start-${lang}`);
      await page.getByTestId('pay-create-link').click();
      await expect(page.getByTestId('pay-qr')).toBeVisible();
      await expect(page.getByTestId('pay-state-pi1')).toHaveText(lang === 'en' ? 'Waiting for the patient' : 'بانتظار المريض');
      await expect(page.getByTestId('pay-state-pi0')).toHaveText(lang === 'en' ? 'Paid' : 'مدفوع');
      expect(calls.filter((c) => c.url === 'POST radiology/bookings/b1/online-payments').map((c) => c.body)).toEqual([{ purpose: 'FULL', channel: 'pos' }]);
      await page.waitForTimeout(4000); // let the confirmation toast fade before the picture
      await shot(page, `staff-pay-radiology-qr-${lang}`);
    });
    test('dental: part payment link and cash on the invoice', async ({ page }) => {
      const calls: Calls = []; await mockAll(page, calls); await signIn(page, 'dental', lang);
      await page.goto('/pay/collect?product=dental&id=i1&title=INV-2026-0012&balanceMinor=100000&currency=EGP&rev=4');
      await expect(page.getByTestId('pay-amount')).toBeVisible();
      await page.getByTestId('pay-cash-amount').fill('200'); await page.getByTestId('pay-record-cash').click();
      await expect.poll(() => calls.filter((c) => c.url === 'POST dental/invoices/i1/payments').map((c) => c.body)).toEqual([{ amountMinor: 20000, method: 'CASH', expectedRev: 4 }]);
      await page.getByTestId('pay-amount').fill('500');
      await shot(page, `staff-pay-dental-${lang}`);
    });
  });
}
