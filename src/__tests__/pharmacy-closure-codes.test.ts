import { PH_ERR_CODES, errText, remainingQty } from "@/modules/pharmacy/lib";
import { pharmacyStrings } from "@/i18n/modules/pharmacy";
import { ApiError } from "@/api/errors";

/** 2 Dec 2026 Pharmacy API closure: every new dispensing error code has an English and an Arabic sentence, and the Rx screen asks only for what is left. */
describe("pharmacy closure error codes and remaining quantity", () => {
  const en = (pharmacyStrings.en.pharmacy as unknown as { err: Record<string, string> }).err;
  const ar = (pharmacyStrings.ar.pharmacy as unknown as { err: Record<string, string> }).err;
  it("every code has an English and an Arabic sentence", () => {
    for (const c of PH_ERR_CODES) {
      expect(en[c]?.trim()).toBeTruthy();
      expect(ar[c]).toMatch(/[؀-ۿ]/);
    }
  });
  it("errText maps a known code to its translation key and keeps other errors as before", () => {
    const t = (k: string) => `T:${k}`;
    expect(errText(new ApiError(409, "EXCEEDS_PRESCRIBED", "Only 2 remaining"), t)).toBe("T:pharmacy.err.EXCEEDS_PRESCRIBED");
    expect(errText(new Error("boom"), t)).toBe("boom");
  });
  it("remaining quantity never asks for more than is left and never goes negative", () => {
    expect(remainingQty({ quantity: 10, qtyDispensed: 4 })).toBe(6);
    expect(remainingQty({ quantity: 10 })).toBe(10);
    expect(remainingQty({ quantity: 3, qtyDispensed: 5 })).toBe(0);
  });
});
