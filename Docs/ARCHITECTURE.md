# Staff app: architecture, entitlements and app links

Architecture of the Expo staff app.

> Consolidated 1 Dec 2026 from 3 documents; the earlier files stay in git history. Status labels are unchanged.

## Contents

1. Kiorly: architecture
2. Entitlements: `mobile_staff_app`
3. Universal Links and App Links (staff app)

---

## Kiorly: architecture

_Former file: `Docs/ARCHITECTURE.md`_

One Expo (SDK 58, React Native 0.88, expo-router, TypeScript strict) staff app with three product modules: **Clinic** (clinics-management, branch `kiorex`), **Pharmacy** (kiorly-pharmacy) and **Lab** (kiorly-lab). It has its own lockfile and `.npmrc` (`legacy-peer-deps=true`), like `kiorex-platform/apps/mobile`, and reuses its kit: brand theme (`src/brand/theme.ts` from `_brand/theme.ts`), `KiorexLogo`, `Screen/Card/Sheet/Toast`, Jost + IBM Plex Sans Arabic, haptics, skeletons.

### Layers
```
app/                       expo-router routes
  sign-in, upgrade, search, scan, devices, sync
  (tabs)/ index work inbox me
  clinic/* pharmacy/* lab/*   module screens (one folder per product)
src/
  api/        client (headers, single-flight refresh, error mapping), auth (product login), products (ports, accents), types
  auth/       SessionProvider (one session per product, SecureStore), lock (biometric)
  offline/    queue (persisted write queue, conflicts), mutate, network, SyncDriver
  hooks/      useRead (offline-first reads), useAlerts/useMessages, NotificationDriver
  components/ ui (kit), kit (ListRow, StatTile, Sparkline, BarChart, QueryView, ActionSheet, SyncChip), scanner (expo-camera)
  modules/    registry (tiles, deep links), <product>/ (screens' helpers, HomeSummary)
  i18n/       core strings + one bundle per product (modules/<product>.ts), AR default, RTL
```

### One app, three products
* Each product has **its own API and auth**; the app keeps one `Session` per product (token, device id/token, cached bootstrap). A user can be signed in to any combination. Home aggregates; Work lists tiles from every connected product; Inbox merges safety alerts and messages.
* On sign-in the app calls `GET /mobile/bootstrap`: `user/org/plan`, `entitlement`, `modules[]` (per role), `safetyAlertsOnly`. **Modules shown = bootstrap `modules[].enabled`** (per role) **and** entitlement. The tile registry (`src/modules/registry.ts`) maps module keys to routes.
* Basic orgs: `entitlement.enabled=false` => `/upgrade` screen + Home upgrade card; **safety alerts keep working** (ADR-025) through `/mobile/alerts`.
* After entitlement: `POST /mobile/devices` (device-bound token, SecureStore), then every request carries `X-Kiorly-Client`, `X-Kiorly-Device`, `X-Kiorly-Device-Token`.

### Backends (added per product, tested there)
Contract identical in the three repos (`clinics-management/Docs/MOBILE.md`, `kiorly-pharmacy/Docs/MOBILE.md`, `kiorly-lab/Docs/MOBILE.md` hold the exact shapes and the per-feature "App API map"): `/mobile/bootstrap`, `/mobile/devices` (+ revoke, push-token), `/mobile/inbox`, `/mobile/push/test` (mock sender), `/mobile/alerts` (+ack), plus read models (`/mobile/summary`, `/mobile/schedule`, `/mobile/pharmacy/*`, `/mobile/scan`, ...). Everything else uses the products' existing REST endpoints.

### Ports (dev)
Expo web **8082**. APIs: clinic 3010, pharmacy 3100, lab 3200 (never 3000/5173/5175). Override with `EXPO_PUBLIC_{CLINIC,PHARMACY,LAB}_API` (`.env.example`). Lab and pharmacy APIs allow the 8082 origin for Expo web in dev (`CORS_ORIGINS`).

### Features by requirement
Light/dark + AR (default, RTL) / EN; haptics; skeletons; pull-to-refresh; bottom sheets; charts (Sparkline, BarChart, Progress); biometric lock; remote sign-out; offline queue + sync chip; push (mock) + inbox; global search; barcode/QR (expo-camera + manual entry); deep links (`kiorly://`, expo-router file routes + push `data` routing).

### Limits
Verified on Expo web (Playwright, per role, against the live local APIs), jest-expo and `tsc`, plus an Android 15 emulator and an iPhone 18 Pro simulator (Expo Go, 20-21 Nov 2026; see `_docs/mobile/DEVICE_TEST_REPORT_2026-11-20.md` in the workspace). Native-only paths still unverified on a device: biometrics, camera scanning, push tokens, expo-location accuracy.

### Notification permission, direction restart, pills (21 Nov 2026)
* **Push permission in context.** `registerPush` never prompts; it only reads the permission. `PushPrimer` (`src/components/PushPrimer.tsx`) shows a short bottom sheet once, 2.5 s after the tabs first appear, explaining critical alerts and Rx/lab events; "Not now" (or swipe away) is remembered for 14 days (`kw-push-prompt-v1`, rule `shouldShowPrimer` in `src/lib/pushPermission.ts`). Me > Notifications has a switch (asks the OS, or opens system settings when blocked). Never blocks the app; absent on web and when already allowed.
* **Direction restart.** `bootstrapI18n().needsRestart` -> `handleRestart()` (`src/i18n/restart.ts`): real build reloads with `reloadAppAsync` from the `expo` core package (lazy `require` in try/catch, once per 60 s to avoid loops; no `expo-updates` needed); Expo Go shows a one-time dismissible "close and reopen" banner (`DirectionBanner`). Expo Go is detected by `isRunningInExpoGo()` as well as `Constants.executionEnvironment`, because Expo Go 58 on Android reports "bare". The automatic reload needs a development build to verify.
* **Android pill clipping.** Shrink-wrapped Arabic labels ("في الانتظار") were measured on one line but laid out on two, the second clipped. `Badge`, `Chip` and `Button` labels now use `numberOfLines={1}`.
* `Sheet` wraps its content in `KeyboardAvoidingView` (the upgrade note field).

---

## Entitlements: `mobile_staff_app`

_Former file: `Docs/ARCHITECTURE.md`_

Kiorly is a **commercial entitlement**, ON for **PRO and ENTERPRISE**, OFF for Basic/Starter. It is *not* a safety control (ADR-025).

| Product | Plan source | BASIC (off) | PRO / ENTERPRISE (on) |
|---|---|---|---|
| Clinic | `PlanEntitlement` key in `src/entitlements/plans-matrix.ts` (+ per-tenant override, Kiorly flag snapshot) | `LITE`, `NURSE_LITE` | `PRO`, `CLINIC`, `ENTERPRISE`, `NURSE_PRO`, `NURSE_AGENCY` |
| Pharmacy | `Tenant.edition` + `FeatureFlagsService.evaluate("mobile_staff_app")` | `LITE` | `PRO`, `CHAIN`, `ENTERPRISE` (not when subscription SUSPENDED) |
| Lab | `Tenant.edition` + `evaluateEntitlement` | `LITE` | `PRO`, `CHAIN` |

The app sees a normalised plan (`BASIC|PRO|ENTERPRISE`, with `rawPlan`).

### Control plane
Kiorly super admin can switch it OFF at global/market/org scope (snapshot value `OFF` => `reason: "FLAG_OFF"`); a plan below PRO can never be switched ON by the flag layer. **TODO (cross-repo, NEEDS_HUMAN review):** add `mobile_staff_app` (class Module, scopes global/market/org, no dependencies, not launch-locked) to `kiorex-contracts` `flags/catalogue.json` and the `kiorex-platform` flag catalogue; until then the Clinic/Lab/Pharmacy snapshot path never fires and plan-based gating is the only control. (Those repos' catalogues are pinned by tests, so the change belongs in a contracts release.)

### Enforcement
* Bootstrap tells the app (`entitlement`, `safetyAlertsOnly`, `modules`).
* Server enforcement: a request with `X-Kiorly-Client: kiorly/*` (and every `/mobile/*` route) from an org without the entitlement gets `403 {code:"FEATURE_DISABLED", key:"mobile_staff_app", scope:"org"}`. **Exempt on every plan:** `/auth/*`, `GET /mobile/bootstrap`, `/mobile/alerts*`, `POST /mobile/upgrade-request`, `DELETE /mobile/devices/:id`. Web traffic (no client header) is untouched.
* App: a 403 FEATURE_DISABLED for this key refreshes bootstrap, shows the notice and the upgrade screen.

### Safety alerts on every plan
Clinic (`HOME_VISIT_SOS`, `HOME_VISIT_MISSED_CHECKIN`, `NURSE_SAFETY`, `CRITICAL_VITALS`, `CRITICAL_LAB_RESULT`), Pharmacy (`CONTROLLED_DRUG_DISCREPANCY`, `CONTROLLED_WITNESS_PENDING`, `RECALLED_LOT_IN_STOCK`, `COLD_CHAIN_EXCURSION`, `EXPIRED_STOCK`), Lab (`CRITICAL_VALUE`, `TAT_BREACH_CRITICAL`, `QC_FAILURE`, `HOME_COLLECTION_SAFETY`). Read-only inbox + acknowledge (idempotent, audited). Each backend has a unit test forbidding entitlement/flag references in its alert module. Non-safety push messages are only stored for entitled orgs.

### The Lite experience (Basic / Starter orgs)
Lite is a real slice, not a dead end: safety alerts keep working and the person can see, per role, what Pro would add and ask for it.

**What the slice includes:** the safety-alert inbox (read, open, acknowledge), remote sign-out by an admin, language/theme, and the upgrade request. All product modules (schedule, Rx, worklists...) are Pro.

**Locked tiles per role.** Bootstrap on a non-entitled org carries `upgrade: { lockedModules, myRequest, openRequests, canApprove }` (null on Pro). `lockedModules` is computed by each backend with the *same role rules as the Pro bootstrap* (`modulesFor`), so a nurse, a doctor and an owner each see only the tools they would get. The app (`src/lite/logic.ts::lockedTilesFor`) maps those keys onto the shared registry (`src/modules/registry.ts`), product-scoped, in registry order. Shown only when the reason is the plan (`PLAN_BELOW_PRO`); a `FLAG_OFF` switch-off shows the admin notice instead (an upgrade would not fix it). An older server without the block falls back to the product's registry tiles. Tapping a tile opens a bottom sheet (or `/upgrade?product=&feature=`): what it does for *your role* (`lite.benefit.<tile>.<roleGroup>`, falling back to `.default`; AR + EN), the plan needed, the safety note and one action. Never a blocking modal.

**Upgrade request.** `POST /mobile/upgrade-request {featureKey?, note?}` (see each product's MOBILE.md): idempotent per (user, feature) for 24h, records requester/role/org/feature/note/time, notifies the owner(s) through the existing mock push inbox (OPS), audited. Only the server value `bootstrap.upgrade.canApprove` decides (clinic GROUP_ADMIN/CLINIC_ADMIN or tenant owner, pharmacy OWNER, lab OWNER only: a LAB_DIRECTOR gets `canApprove:false` and sees "Ask your admin"); the app makes no client-side role guess and a server that omits the flag means "ask your admin". Approvers see **Upgrade plan**; everyone else sees **Ask your admin to upgrade** (the request still goes to the owner). Button states (`src/lite/machine.ts`, pure and unit-tested): idle, sending, requested (with date), queued (offline, via the existing offline queue, turns into requested once the op leaves the queue), error (retry). The requested state persists locally (`kw-lite-v1`) and is also restored from `bootstrap.upgrade.myRequest` on a new device; it expires with the 24h window.

**Highlights.** Home shows a calm upgrade card (what you tapped last + request status) with up to four locked tiles; Work shows an "Included on Lite" card (safety alerts entry, prominent) then every locked tool for the role; Me shows a **Lite** badge and a "See what Pro adds" button; Inbox notes that alerts are included. Light/dark, AR/EN (RTL), 44px targets and accessibility labels throughout; no timers, no pop-ups.

**Owner view of requests (Home card).** The in-app inbox stays Pro-only, so owners/admins (`canApprove`) learn about staff requests from Home. The bootstrap `upgrade` block also carries `openRequestItems`: up to 10 newest open requests from *other* people `{id, featureKey, requesterRole, requesterName (display name only), requestedAt, note?}` (`[]` for non-approvers; `openRequests` stays the total). Home shows an **Upgrade requests** section under the upgrade card (`UpgradeRequestsSection`, `src/components/lite.tsx`): count badge, up to 3 rows ("Nadia asked for Quick vitals", role and date, optional note), "N more" line; a row opens `/upgrade?product=&feature=` (the plan page, which lists up to 10). The same count shows on the Me account card's Lite badge and as the Me tab badge (`useOpenRequestTotal`, summed over Lite products). A server that sends only the count gets one count row; staff roles keep the "ask your admin" state and see none of this. Pure rules: `openRequestsFor` / `openRequestCount` / `requestFeature` in `src/lite/logic.ts`. Strings: `lite.req.*` (AR + EN).

**Known limits.** On a Basic org the owner cannot read the OPS push in the app inbox (`/mobile/inbox` is Pro-only); the owner sees the requests on Home (above) and in the audit trail. Nothing changes the plan: that stays a Billing action on the web.

**Optional note.** The request button shows a note box (max 500 characters, counter, AR + EN) above the action; the trimmed note is sent as `note` with the request and is stored in the offline queue body when sent offline (`normalizeNote` in `src/lite/machine.ts`).

---

## Universal Links and App Links (staff app)

_Former file: `Docs/ARCHITECTURE.md`_

The host the app claims is **build configuration**, never a literal in code (ADR-059, `_docs/environments/ENVIRONMENTS.md` rule 1). It is the Kiorly Home host of the environment: registry service `kiorly.app` (`_docs/registry/service-url-registry.yaml`, `app_links.staff_app_host_service`).

### Build variable

| Variable | Where | Meaning |
|---|---|---|
| `STAFF_LINK_HOST` | EAS profile `env` in `eas.json` (or the shell for a local build) | bare host name, lower case, no scheme, path or port. **Compile time**: it becomes the iOS associated domain (`applinks:<host>`) and the Android verified intent filter (`https://<host>/open/*`). An OTA update cannot change it; a native rebuild per environment does. |
| `EXPO_PUBLIC_LINK_HOSTS` | derived | `app.config.ts` copies `STAFF_LINK_HOST` into it when unset, so the in-app resolver (`src/lib/deepLink.ts`) accepts https links for the same host. Comma list; default is empty. |

Per environment (values equal the registry, asserted by `src/__tests__/link-host-config.test.ts` whenever the workspace `_docs/registry` is next to this repository):

| Environment | EAS profile | `STAFF_LINK_HOST` |
|---|---|---|
| local development | `development`, `development-simulator` | unset: the build claims **no** host; deep links work through `kiorly://` only |
| kx-test | `preview` | `app.test.kiorly.com` |
| kx-pilot | `pilot` (extends `production`) | `app.pilot.kiorly.com` |
| kx-pro | `production` | `app.kiorly.com` |
| dev, staging (reserved names) | none yet | `app.dev.kiorly.com`, `app.staging.kiorly.com` when a profile exists |

A malformed value fails the build (a typo never claims a different host). A `production` or `pilot` profile without it fails with a clear message (`SKIP_LINK_HOST_CHECK=1` bypasses, for CI type checks only).

### Association files (served by Kiorly Home)

Kiorly Home (`kiorex-account/apps/kiorly-home`) serves, on the same host, `/.well-known/apple-app-site-association` (no extension) and `/.well-known/assetlinks.json`. They are rendered at Home build time from `kiorex-account/config/app-links/*` by `apps/kiorly-home/app-links.ts` with these build variables:

* `APPLE_TEAM_ID` (founder item D9; unset keeps a `TODO_NEEDS_HUMAN` placeholder: valid JSON, iOS just does not verify),
* `ANDROID_SHA256_CERT_FINGERPRINTS` (comma list; Play app-signing key, plus the upload key for internal builds),
* `KX_STAFF_APP_ID_SUFFIX` (the variant suffix of the build that runs against that environment, `.test` or `.pilot`; empty in production, so the app id is `com.kiorly.business`).

The static host must answer both paths with `Content-Type: application/json` and **no redirect** (CloudFront response headers policy or S3 object metadata). Only `/open/*` is claimed. Nothing here touches DNS or AWS: the host appears when the founder creates the `app.<env>` record and certificate.

### Native rebuild checklist when the host changes

1. Set or change `STAFF_LINK_HOST` in the profile. 2. Build natively (`eas build -p ios|android --profile <profile>`). 3. Publish the association files on the new host. 4. Verify on a device (iOS: Settings, Developer, Universal Links diagnostics; Android: `adb shell pm get-app-links com.kiorly.business`).

The previous literal `www.kiorly.com` is superseded by `app.kiorly.com` (registry `superseded_hosts`).
