/**
 * Christmas / holiday offer (page: /holiday-sale, coupon applied automatically at checkout).
 * One place for the code, the discount and the dates so the page and checkout always agree.
 *
 * Terms (as on the page): 40% off the monthly charge for the first 3 billing months on selected
 * personal SIM-only plans (any term). One promotion per new line. No stacking.
 */
export const HOLIDAY_OFFER = {
  code: "HOLIDAY-OFFER",
  percent: 40,
  discountedMonths: 3,
  /** Starts (UK time) and ends 10 Jan 2027 at 23:59 UK time (GMT in January = UTC). */
  startsAt: "2026-12-12T00:00:00Z",
  endsAt: "2027-01-10T23:59:00Z",
  endsLabel: "10 January 2027 at 23:59 (UK time)",
  endsShort: "10 January 2027, 23:59 UK time",
} as const;

/**
 * The backend limits HOLIDAY-OFFER to specific plans (set on the coupon in admin). Until the plans API
 * says which, list the eligible plan names here exactly as they appear in the backend. The page then only
 * shows the offer on those plans. Empty list = not restricted on the page (checkout still enforces it).
 */
export const HOLIDAY_ELIGIBLE_PLAN_NAMES: string[] = [];

export function isHolidayEligiblePlan(planName: string): boolean {
  if (HOLIDAY_ELIGIBLE_PLAN_NAMES.length === 0) return true;
  const n = planName.trim().toLowerCase();
  return HOLIDAY_ELIGIBLE_PLAN_NAMES.some((x) => x.trim().toLowerCase() === n);
}

export function isHolidayOfferOpen(now: number = Date.now()): boolean {
  return now <= new Date(HOLIDAY_OFFER.endsAt).getTime();
}

/** Price for the first discounted months, rounded to the penny. */
export function holidayPrice(standard: number): number {
  return Math.round(standard * (100 - HOLIDAY_OFFER.percent)) / 100;
}
