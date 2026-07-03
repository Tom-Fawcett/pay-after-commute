// 2025/26 UK tax rates
const PERSONAL_ALLOWANCE = 12570;
const BASIC_RATE_LIMIT = 50270;
const HIGHER_RATE_LIMIT = 125140;
const TAPER_START = 100000;

const NI_PRIMARY_THRESHOLD = 12570;
const NI_UPPER_EARNINGS_LIMIT = 50270;
const NI_LOWER_RATE = 0.08;
const NI_UPPER_RATE = 0.02;

function effectivePersonalAllowance(taxableGross) {
  if (taxableGross <= TAPER_START) return PERSONAL_ALLOWANCE;
  const reduction = Math.floor((taxableGross - TAPER_START) / 2);
  return Math.max(0, PERSONAL_ALLOWANCE - reduction);
}

function calculateIncomeTax(taxableGross) {
  const pa = effectivePersonalAllowance(taxableGross);
  const taxableIncome = Math.max(0, taxableGross - pa);

  let tax = 0;

  // Basic rate band: pa to BASIC_RATE_LIMIT
  const basicBand = Math.max(0, Math.min(taxableIncome, BASIC_RATE_LIMIT - pa));
  tax += basicBand * 0.20;

  // Higher rate band: BASIC_RATE_LIMIT to HIGHER_RATE_LIMIT
  if (taxableIncome > BASIC_RATE_LIMIT - pa) {
    const higherBand = Math.min(
      taxableIncome - (BASIC_RATE_LIMIT - pa),
      HIGHER_RATE_LIMIT - BASIC_RATE_LIMIT
    );
    tax += higherBand * 0.40;
  }

  // Additional rate: above HIGHER_RATE_LIMIT
  if (taxableIncome > HIGHER_RATE_LIMIT - pa) {
    const additionalBand = taxableIncome - (HIGHER_RATE_LIMIT - pa);
    tax += additionalBand * 0.45;
  }

  return tax;
}

function calculateNI(niableGross) {
  let ni = 0;

  if (niableGross > NI_PRIMARY_THRESHOLD) {
    const lowerBand = Math.min(niableGross, NI_UPPER_EARNINGS_LIMIT) - NI_PRIMARY_THRESHOLD;
    ni += lowerBand * NI_LOWER_RATE;
  }

  if (niableGross > NI_UPPER_EARNINGS_LIMIT) {
    ni += (niableGross - NI_UPPER_EARNINGS_LIMIT) * NI_UPPER_RATE;
  }

  return ni;
}

/**
 * @param {number} grossSalary  Annual gross salary in £
 * @param {number} pensionAmount  Annual pension contribution in £ (salary sacrifice)
 * @returns {{ incomeTax, nationalInsurance, pensionAmount, netPay }}
 */
export function calculateTax(grossSalary, pensionAmount) {
  const pension = Math.min(Math.max(0, pensionAmount), grossSalary);
  // Salary sacrifice: reduces both taxable income and NI-able earnings
  const taxableGross = grossSalary - pension;

  const incomeTax = calculateIncomeTax(taxableGross);
  const nationalInsurance = calculateNI(taxableGross);
  const netPay = grossSalary - pension - incomeTax - nationalInsurance;

  return {
    incomeTax,
    nationalInsurance,
    pensionAmount: pension,
    netPay,
  };
}

/**
 * Binary-search for the gross salary that yields targetNet take-home,
 * using the same pension setup as the job (so the comparison is like-for-like).
 * @param {number} targetNet
 * @param {'percent'|'fixed'} pensionType
 * @param {number} pensionValue  — percentage (0–100) or fixed £ amount
 * @returns {number} gross salary rounded to nearest £
 */
export function findRemoteEquivalentGross(targetNet, pensionAmount) {
  let lo = Math.max(0, targetNet);
  let hi = Math.max(targetNet * 4, 200000);

  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const { netPay } = calculateTax(mid, pensionAmount);
    if (netPay < targetNet) lo = mid;
    else hi = mid;
  }

  return Math.round((lo + hi) / 2);
}
