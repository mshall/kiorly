"use strict";
// Source of truth: kiorly-business-mobile/packages/mobile-foundation. Both apps vendor the packed tarball; never edit a vendored copy.

/** The two public apps (Mobile Super Apps programme). `id` is the production Android applicationId and iOS bundle identifier. */
const APPS = Object.freeze({
  patient: Object.freeze({ id: "com.kiorly.app", name: Object.freeze({ en: "Kiorly", ar: "كيورلي" }) }),
  business: Object.freeze({ id: "com.kiorly.business", name: Object.freeze({ en: "Kiorly for Business", ar: "كيورلي للأعمال" }) }),
});

const VARIANTS = Object.freeze({
  dev: Object.freeze({ idSuffix: ".dev", nameSuffix: " Dev" }),
  test: Object.freeze({ idSuffix: ".test", nameSuffix: " Test" }),
  pilot: Object.freeze({ idSuffix: ".pilot", nameSuffix: " Pilot" }),
  prod: Object.freeze({ idSuffix: "", nameSuffix: "" }),
});

/** APP_ENV (set per EAS profile and per config/env file) to variant. Unset is a developer's machine. An unknown value throws: a typo must not pick an identifier. */
const APP_ENVS = Object.freeze({ "": "dev", development: "dev", "development-simulator": "dev", preview: "test", test: "test", "kx-test": "test", "kx-test-simulator": "test", pilot: "pilot", production: "prod" });

function variantFor(appEnv) {
  const key = String(appEnv ?? "").trim();
  if (!Object.prototype.hasOwnProperty.call(APP_ENVS, key)) throw new Error(`Unknown APP_ENV "${key}": expected one of ${Object.keys(APP_ENVS).filter(Boolean).join(", ")}`);
  return APP_ENVS[key];
}

const app = (name) => { if (!Object.prototype.hasOwnProperty.call(APPS, name)) throw new Error(`Unknown app "${name}"`); return APPS[name]; };

const applicationId = (name, variant) => `${app(name).id}${VARIANTS[variant].idSuffix}`;
const displayName = (name, variant, lang = "en") => `${app(name).name[lang]}${VARIANTS[variant].nameSuffix}`;

const LOCAL_HOST = /^(localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1\]|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/;

/** Which environment a service address belongs to, from the host labels of ADR-059 (`<service>[.<env>].<domain>`). */
function environmentOf(url) {
  let host;
  try { host = new URL(url).hostname.toLowerCase(); } catch { throw new Error(`Not an absolute URL: "${url}"`); }
  if (LOCAL_HOST.test(host)) return "dev";
  const labels = host.split(".");
  for (const env of ["test", "pilot", "dev"]) if (labels.includes(env)) return env;
  return "prod";
}

/** Which service environments each build may talk to. Pilot signs in at the production issuer (ADR-059), so that one address is allowed there. */
const ALLOWED = Object.freeze({ dev: ["dev", "test"], test: ["test"], pilot: ["pilot"], prod: ["prod"] });
const ISSUER_KEY = /(ISSUER)$/;

/** @returns human-readable violations; empty when the build is isolated. `urls` maps the setting name to its value; empty values are ignored. */
function isolationViolations(variant, urls) {
  const out = [];
  for (const [key, value] of Object.entries(urls)) {
    if (!value) continue;
    const env = environmentOf(value);
    const allowed = ISSUER_KEY.test(key) && variant === "pilot" ? ["pilot", "prod"] : ALLOWED[variant];
    if (!allowed.includes(env)) out.push(`${key}=${value} is a ${env} address, not allowed in a ${variant} build`);
    else if (variant !== "dev" && !/^https:/i.test(value)) out.push(`${key}=${value} must use https in a ${variant} build`);
  }
  return out;
}

function assertEnvironmentIsolation(variant, urls) {
  const bad = isolationViolations(variant, urls);
  if (bad.length) throw new Error(`Environment isolation: ${bad.join("; ")}`);
}

const parts = (v) => { const m = /^\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(String(v ?? "")); return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3] ?? 0)] : null; };

/** True only when both versions parse and the running one is older: a missing or malformed server value never locks users out. */
function isUpdateRequired(current, minimum) {
  const a = parts(current), b = parts(minimum);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

module.exports = { APPS, VARIANTS, variantFor, applicationId, displayName, environmentOf, isolationViolations, assertEnvironmentIsolation, isUpdateRequired };
