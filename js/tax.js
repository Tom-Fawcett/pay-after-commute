// 2025/26 UK tax rates
const PERSONAL_ALLOWANCE = 12570;
const BASIC_RATE_LIMIT = 50270;
const HIGHER_RATE_LIMIT = 125140;
const TAPER_START = 100000;

// 2025/26 Scottish Income Tax bands (devolved). Personal allowance and its £100k
// taper are reserved/UK-wide and apply unchanged — only these band thresholds differ.
const SCOTTISH_STARTER_LIMIT = 15397;
const SCOTTISH_BASIC_LIMIT = 27491;
const SCOTTISH_INTERMEDIATE_LIMIT = 43662;
const SCOTTISH_HIGHER_LIMIT = 75000;
const SCOTTISH_ADVANCED_LIMIT = 125140;

const NI_PRIMARY_THRESHOLD = 12570;
const NI_UPPER_EARNINGS_LIMIT = 50270;
const NI_LOWER_RATE = 0.08;
const NI_UPPER_RATE = 0.02;

// UK student loan / postgraduate loan repayment thresholds (2025/26, Plan 5 effective April 2026)
const STUDENT_LOAN_PLANS = {
  plan1: { threshold: 26065, rate: 0.09 },
  plan2: { threshold: 28470, rate: 0.09 },
  plan4: { threshold: 32745, rate: 0.09 }, // Scotland-domiciled loan; independent of tax jurisdiction
  plan5: { threshold: 25000, rate: 0.09 },
};
const POSTGRAD_LOAN_THRESHOLD = 21000;
const POSTGRAD_LOAN_RATE = 0.06;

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

function calculateScottishIncomeTax(taxableGross) {
  const pa = effectivePersonalAllowance(taxableGross);
  const taxableIncome = Math.max(0, taxableGross - pa);

  let tax = 0;

  // Starter rate band: pa to SCOTTISH_STARTER_LIMIT
  const starterBand = Math.max(0, Math.min(taxableIncome, SCOTTISH_STARTER_LIMIT - pa));
  tax += starterBand * 0.19;

  // Basic rate band: SCOTTISH_STARTER_LIMIT to SCOTTISH_BASIC_LIMIT
  if (taxableIncome > SCOTTISH_STARTER_LIMIT - pa) {
    const basicBand = Math.min(
      taxableIncome - (SCOTTISH_STARTER_LIMIT - pa),
      SCOTTISH_BASIC_LIMIT - SCOTTISH_STARTER_LIMIT
    );
    tax += basicBand * 0.20;
  }

  // Intermediate rate band: SCOTTISH_BASIC_LIMIT to SCOTTISH_INTERMEDIATE_LIMIT
  if (taxableIncome > SCOTTISH_BASIC_LIMIT - pa) {
    const intermediateBand = Math.min(
      taxableIncome - (SCOTTISH_BASIC_LIMIT - pa),
      SCOTTISH_INTERMEDIATE_LIMIT - SCOTTISH_BASIC_LIMIT
    );
    tax += intermediateBand * 0.21;
  }

  // Higher rate band: SCOTTISH_INTERMEDIATE_LIMIT to SCOTTISH_HIGHER_LIMIT
  if (taxableIncome > SCOTTISH_INTERMEDIATE_LIMIT - pa) {
    const higherBand = Math.min(
      taxableIncome - (SCOTTISH_INTERMEDIATE_LIMIT - pa),
      SCOTTISH_HIGHER_LIMIT - SCOTTISH_INTERMEDIATE_LIMIT
    );
    tax += higherBand * 0.42;
  }

  // Advanced rate band: SCOTTISH_HIGHER_LIMIT to SCOTTISH_ADVANCED_LIMIT
  if (taxableIncome > SCOTTISH_HIGHER_LIMIT - pa) {
    const advancedBand = Math.min(
      taxableIncome - (SCOTTISH_HIGHER_LIMIT - pa),
      SCOTTISH_ADVANCED_LIMIT - SCOTTISH_HIGHER_LIMIT
    );
    tax += advancedBand * 0.45;
  }

  // Top rate: above SCOTTISH_ADVANCED_LIMIT
  if (taxableIncome > SCOTTISH_ADVANCED_LIMIT - pa) {
    const topBand = taxableIncome - (SCOTTISH_ADVANCED_LIMIT - pa);
    tax += topBand * 0.48;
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

function calculateStudentLoan(niableGross, plan, hasPostgradLoan) {
  const planConfig = STUDENT_LOAN_PLANS[plan];
  const planRepayment = planConfig ? Math.max(0, niableGross - planConfig.threshold) * planConfig.rate : 0;
  const postgradRepayment = hasPostgradLoan ? Math.max(0, niableGross - POSTGRAD_LOAN_THRESHOLD) * POSTGRAD_LOAN_RATE : 0;
  return planRepayment + postgradRepayment;
}

/**
 * @param {number} grossSalary  Annual gross salary in £
 * @param {number} pensionAmount  Annual pension contribution in £, always subtracted from net pay
 * @param {'none'|'plan1'|'plan2'|'plan4'|'plan5'} [studentLoanPlan]  Student loan repayment plan
 * @param {boolean} [hasPostgradLoan]  Whether a postgraduate loan repayment also applies
 * @param {number} [bonusAmount]  Annual one-off bonus in £, taxed as ordinary income; not reduced by pension
 * @param {'salary-sacrifice'|'net-pay'|'relief-at-source'} [pensionScheme]  How the pension is collected — determines which of the income-tax/NI bases it reduces
 * @param {boolean} [isScottish]  Whether Scottish Income Tax bands apply (residency-based; NI/student loan/personal allowance are reserved and unaffected)
 * @returns {{ incomeTax, nationalInsurance, pensionAmount, studentLoan, bonusAmount, netPay }}
 */
export function calculateTax(grossSalary, pensionAmount, studentLoanPlan = 'none', hasPostgradLoan = false, bonusAmount = 0, pensionScheme = 'salary-sacrifice', isScottish = false) {
  const pension = Math.min(Math.max(0, pensionAmount), grossSalary);
  const bonus = Math.max(0, bonusAmount);

  // Which bases the pension reduces depends on how it's collected:
  // - salary-sacrifice: reduces both the income-tax base and the NI base
  // - net-pay: reduces the income-tax base only; NI (and student loan, which reuses the NI base) is on full gross
  // - relief-at-source: reduces neither; contribution leaves net pay after tax/NI/student loan are calculated on full gross
  // An unrecognized pensionScheme string falls through to the net-pay-shaped branch in both ternaries below.
  const incomeTaxBase = pensionScheme === 'relief-at-source'
    ? grossSalary + bonus
    : grossSalary - pension + bonus;

  const niBase = pensionScheme === 'salary-sacrifice'
    ? grossSalary - pension + bonus
    : grossSalary + bonus;

  const incomeTax = isScottish ? calculateScottishIncomeTax(incomeTaxBase) : calculateIncomeTax(incomeTaxBase);
  const nationalInsurance = calculateNI(niBase);
  const studentLoan = calculateStudentLoan(niBase, studentLoanPlan, hasPostgradLoan);
  const netPay = grossSalary - pension - incomeTax - nationalInsurance - studentLoan + bonus;

  return {
    incomeTax,
    nationalInsurance,
    pensionAmount: pension,
    studentLoan,
    bonusAmount: bonus,
    netPay,
  };
}

/**
 * Binary-search for the gross salary that yields targetNet take-home,
 * using the same pension/student-loan/pension-scheme setup as the job (so the comparison is like-for-like).
 * @param {number} targetNet
 * @param {number} pensionAmount  Annual pension contribution in £, always subtracted from net pay
 * @param {'none'|'plan1'|'plan2'|'plan4'|'plan5'} [studentLoanPlan]  Student loan repayment plan
 * @param {boolean} [hasPostgradLoan]  Whether a postgraduate loan repayment also applies
 * @param {'salary-sacrifice'|'net-pay'|'relief-at-source'} [pensionScheme]  How the pension is collected — determines which of the income-tax/NI bases it reduces
 * @param {boolean} [isScottish]  Whether Scottish Income Tax bands apply — residency follows the person, not the job, so this must match the job being modeled
 * @returns {number} gross salary rounded to nearest £
 */
export function findRemoteEquivalentGross(targetNet, pensionAmount, studentLoanPlan = 'none', hasPostgradLoan = false, pensionScheme = 'salary-sacrifice', isScottish = false) {
  let lo = Math.max(0, targetNet);
  let hi = Math.max(targetNet * 4, 200000);

  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    const { netPay } = calculateTax(mid, pensionAmount, studentLoanPlan, hasPostgradLoan, 0, pensionScheme, isScottish);
    if (netPay < targetNet) lo = mid;
    else hi = mid;
  }

  return Math.round((lo + hi) / 2);
}
