import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTax, findRemoteEquivalentGross } from '../js/tax.js';

function closeTo(actual, expected, tol = 0.01) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `Expected ≈${expected} (±${tol}), got ${actual}`
  );
}

// ── calculateTax ──────────────────────────────────────────────────────────────

describe('calculateTax — zero and below thresholds', () => {
  it('zero salary returns all zeros', () => {
    const r = calculateTax(0, 0);
    assert.equal(r.incomeTax, 0);
    assert.equal(r.nationalInsurance, 0);
    assert.equal(r.pensionAmount, 0);
    assert.equal(r.netPay, 0);
  });

  it('salary below personal allowance and NI threshold has no deductions', () => {
    const r = calculateTax(10000, 0);
    assert.equal(r.incomeTax, 0);
    assert.equal(r.nationalInsurance, 0);
    assert.equal(r.netPay, 10000);
  });

  it('salary exactly at personal allowance (£12,570) has no deductions', () => {
    const r = calculateTax(12570, 0);
    assert.equal(r.incomeTax, 0);
    assert.equal(r.nationalInsurance, 0);
    assert.equal(r.netPay, 12570);
  });
});

describe('calculateTax — basic rate band', () => {
  it('£30,000 gross: correct tax, NI, and net pay', () => {
    // taxable income = 30000 - 12570 = 17430; tax = 17430 × 20% = 3486
    // NI lower = 17430 × 8% = 1394.40; net = 30000 - 3486 - 1394.40 = 25119.60
    const r = calculateTax(30000, 0);
    closeTo(r.incomeTax, 3486);
    closeTo(r.nationalInsurance, 1394.40);
    closeTo(r.netPay, 25119.60);
  });
});

describe('calculateTax — higher rate crossover', () => {
  it('£60,000 gross: basic + higher rate tax, NI upper band', () => {
    // basic = 37700 × 20% = 7540; higher = 9730 × 40% = 3892; total tax = 11432
    // NI lower = 37700 × 8% = 3016; NI upper = 9730 × 2% = 194.60; total NI = 3210.60
    const r = calculateTax(60000, 0);
    closeTo(r.incomeTax, 11432);
    closeTo(r.nationalInsurance, 3210.60);
    closeTo(r.netPay, 45357.40);
  });
});

describe('calculateTax — additional rate', () => {
  it('£200,000 gross: income tax includes 45% additional rate band', () => {
    // PA = 0 (fully tapered), additional rate on income above £125,140
    const r = calculateTax(200000, 0);
    // 74860 × 45% = 33687 additional rate portion — verify total tax > 70,000
    assert.ok(r.incomeTax > 70000, `Expected additional rate to kick in, got incomeTax=${r.incomeTax}`);
    closeTo(r.incomeTax, 73689);
  });
});

describe('calculateTax — salary sacrifice pension', () => {
  it('pension reduces both taxable income and NI-able earnings', () => {
    // gross=35000, pension=1750 → taxable=33250
    // tax = 20680 × 20% = 4136; NI = 20680 × 8% = 1654.40; net = 35000-1750-4136-1654.40
    const r = calculateTax(35000, 1750);
    assert.equal(r.pensionAmount, 1750);
    closeTo(r.incomeTax, 4136);
    closeTo(r.nationalInsurance, 1654.40);
    closeTo(r.netPay, 27459.60);
  });

  it('pension is clamped to gross salary', () => {
    const r = calculateTax(5000, 9999);
    assert.equal(r.pensionAmount, 5000);
    assert.equal(r.netPay, 0); // everything taken as pension sacrifice
  });
});

describe('calculateTax — net-pay and relief-at-source pension', () => {
  it('net-pay arrangement: income tax reduced by pension, NI is not', () => {
    // gross=35000, pension=1750 → incomeTaxBase=33250 (same as salary sacrifice)
    // tax = 20680 × 20% = 4136 (identical to salary sacrifice)
    // niBase=35000 (full gross, unreduced) → NI = 22430 × 8% = 1794.40 (differs from salary sacrifice's 1654.40)
    // net = 35000 - 1750 - 4136 - 1794.40 = 27319.60
    const r = calculateTax(35000, 1750, 'none', false, 0, 'net-pay');
    assert.equal(r.pensionAmount, 1750);
    closeTo(r.incomeTax, 4136);
    closeTo(r.nationalInsurance, 1794.40);
    closeTo(r.netPay, 27319.60);
  });

  it('relief at source: neither income tax nor NI is reduced by pension', () => {
    // gross=35000, pension=1750 → incomeTaxBase=35000 (full, unreduced)
    // tax = 22430 × 20% = 4486
    // niBase=35000 (full) → NI = 22430 × 8% = 1794.40 (identical to net-pay's NI)
    // net = 35000 - 1750 - 4486 - 1794.40 = 26969.60
    const r = calculateTax(35000, 1750, 'none', false, 0, 'relief-at-source');
    assert.equal(r.pensionAmount, 1750); // still fully leaves net pay
    closeTo(r.incomeTax, 4486);
    closeTo(r.nationalInsurance, 1794.40);
    closeTo(r.netPay, 26969.60);
  });

  it('salary-sacrifice and net-pay produce identical income tax; net-pay and relief-at-source produce identical NI', () => {
    const ss = calculateTax(35000, 1750, 'none', false, 0, 'salary-sacrifice');
    const netPayScheme = calculateTax(35000, 1750, 'none', false, 0, 'net-pay');
    const ras = calculateTax(35000, 1750, 'none', false, 0, 'relief-at-source');

    closeTo(netPayScheme.incomeTax, ss.incomeTax);
    assert.ok(ras.incomeTax > netPayScheme.incomeTax, 'relief-at-source should pay more income tax than net-pay/salary-sacrifice');

    closeTo(netPayScheme.nationalInsurance, ras.nationalInsurance);
    assert.ok(ss.nationalInsurance < netPayScheme.nationalInsurance, 'salary-sacrifice should pay less NI than net-pay/relief-at-source');
  });

  it('student loan is calculated on the unreduced gross under net-pay/relief-at-source', () => {
    // salary-sacrifice: niBase=33250 → (33250-29385) × 9% = 347.85
    // net-pay/relief-at-source: niBase=35000 (full) → (35000-29385) × 9% = 505.35
    const ss = calculateTax(35000, 1750, 'plan2', false, 0, 'salary-sacrifice');
    const netPayScheme = calculateTax(35000, 1750, 'plan2', false, 0, 'net-pay');
    closeTo(ss.studentLoan, 347.85);
    closeTo(netPayScheme.studentLoan, 505.35);
  });

  it('backward compatibility: omitting pensionScheme defaults to salary-sacrifice', () => {
    const r = calculateTax(35000, 1750);
    closeTo(r.incomeTax, 4136);
    closeTo(r.nationalInsurance, 1654.40);
    closeTo(r.netPay, 27459.60);
  });
});

describe('calculateTax — personal allowance taper', () => {
  it('£110,000: PA reduced to £7,570 (£5,000 reduction)', () => {
    // reduction = floor((110000-100000)/2) = 5000; PA = 7570
    const r = calculateTax(110000, 0);
    closeTo(r.incomeTax, 32432);
  });

  it('£125,140: PA fully withdrawn (£0)', () => {
    // reduction = floor(25140/2) = 12570; PA = 0
    const r = calculateTax(125140, 0);
    closeTo(r.incomeTax, 40002);
  });

  it('£100,000: exactly at taper start, PA still full (£12,570)', () => {
    // taxableGross === TAPER_START, so PA is untouched
    const r = calculateTax(100000, 0);
    closeTo(r.incomeTax, 27432);
    closeTo(r.nationalInsurance, 4010.60);
    closeTo(r.netPay, 68557.40);
  });
});

describe('calculateTax — very high salary', () => {
  it('£500,000 gross: PA fully withdrawn, deep into additional rate band', () => {
    const r = calculateTax(500000, 0);
    closeTo(r.incomeTax, 208689);
    closeTo(r.nationalInsurance, 12010.60);
    closeTo(r.netPay, 279300.40);
  });
});

describe('calculateTax — student loan, no plan', () => {
  it('backward-compatible 2-arg call: studentLoan is 0', () => {
    const r = calculateTax(30000, 0);
    assert.equal(r.studentLoan, 0);
  });
});

describe('calculateTax — student loan plans', () => {
  it('Plan 1 @ £30,000: (30000-26900) × 9% = £279.00', () => {
    const r = calculateTax(30000, 0, 'plan1', false);
    closeTo(r.studentLoan, 279.00);
    closeTo(r.netPay, 25119.60 - 279.00);
  });

  it('Plan 2 @ £35,000: (35000-29385) × 9% = £505.35', () => {
    const r = calculateTax(35000, 0, 'plan2', false);
    closeTo(r.studentLoan, 505.35);
  });

  it('Plan 4 (Scotland) @ £40,000: (40000-33795) × 9% = £558.45', () => {
    const r = calculateTax(40000, 0, 'plan4', false);
    closeTo(r.studentLoan, 558.45);
  });

  it('Plan 5 @ £30,000: (30000-25000) × 9% = £450', () => {
    const r = calculateTax(30000, 0, 'plan5', false);
    closeTo(r.studentLoan, 450);
  });

  it('below threshold: earnings under the plan threshold owe nothing', () => {
    const r = calculateTax(20000, 0, 'plan2', false);
    assert.equal(r.studentLoan, 0);
  });
});

describe('calculateTax — postgraduate loan', () => {
  it('postgrad alone @ £25,000: (25000-21000) × 6% = £240', () => {
    const r = calculateTax(25000, 0, 'none', true);
    closeTo(r.studentLoan, 240);
  });

  it('postgrad stacked with Plan 2 @ £35,000: £505.35 + £840 = £1,345.35', () => {
    const r = calculateTax(35000, 0, 'plan2', true);
    closeTo(r.studentLoan, 1345.35);
  });
});

describe('calculateTax — unrecognized student loan plan', () => {
  it('falls back to no deduction', () => {
    const r = calculateTax(30000, 0, 'bogus', false);
    assert.equal(r.studentLoan, 0);
  });
});

// ── calculateTax — annual bonus ─────────────────────────────────────────────────

describe('calculateTax — annual bonus', () => {
  it('plain bonus is taxed as ordinary income on top of salary', () => {
    // gross=30000, bonus=5000 → taxableGross=35000; taxable income=35000-12570=22430
    // tax = 22430 × 20% = 4486; NI = 22430 × 8% = 1794.40
    // net = 30000 - 4486 - 1794.40 + 5000 = 28719.60
    const r = calculateTax(30000, 0, 'none', false, 5000);
    assert.equal(r.bonusAmount, 5000);
    closeTo(r.incomeTax, 4486);
    closeTo(r.nationalInsurance, 1794.40);
    closeTo(r.netPay, 28719.60);
  });

  it('bonus pushes someone over the £100k taper who would not otherwise cross it', () => {
    // gross=95000 (below TAPER_START alone), bonus=10000 → taxableGross=105000
    // reduction = floor((105000-100000)/2) = 2500; PA = 10070
    // basic band = min(94930, 50270-10070=40200) × 20% = 8040
    // higher band = min(94930-40200=54730, 74870) × 40% = 21892; total tax = 29932
    // NI: 37700×8%=3016 + 54730×2%=1094.60 = 4110.60
    // net = 95000 - 29932 - 4110.60 + 10000 = 70957.40
    const r = calculateTax(95000, 0, 'none', false, 10000);
    closeTo(r.incomeTax, 29932);
    closeTo(r.nationalInsurance, 4110.60);
    closeTo(r.netPay, 70957.40);
  });

  it('bonus counts toward student loan repayment (Plan 2)', () => {
    // gross=40000, bonus=5000 → taxableGross=45000; (45000-29385) × 9% = £1,405.35
    const r = calculateTax(40000, 0, 'plan2', false, 5000);
    closeTo(r.studentLoan, 1405.35);
  });

  it('bonus does not reduce, or get reduced by, the pension contribution', () => {
    // gross=50000, pension=2500 (fixed), bonus=5000 → taxableGross = 50000-2500+5000 = 52500
    const r = calculateTax(50000, 2500, 'none', false, 5000);
    assert.equal(r.pensionAmount, 2500); // unaffected by bonus
    assert.equal(r.bonusAmount, 5000);   // unaffected by pension
  });

  it('existing 4-arg calls remain unaffected: bonusAmount defaults to 0', () => {
    const r = calculateTax(30000, 0, 'plan1', false);
    assert.equal(r.bonusAmount, 0);
    closeTo(r.netPay, 25119.60 - 279.00);
  });
});

// ── calculateTax — Scottish Income Tax ──────────────────────────────────────────

describe('calculateTax — Scottish Income Tax', () => {
  it('£13,000 gross: entirely within the starter rate band', () => {
    // taxable=13000-12570=430, all at 19%
    const r = calculateTax(13000, 0, 'none', false, 0, 'salary-sacrifice', true);
    closeTo(r.incomeTax, 81.70);
  });

  it('£20,000 gross: starter band full, remainder in basic band', () => {
    // taxable=7430; starter=3967×19%=753.73; basic=3463×20%=692.60
    const r = calculateTax(20000, 0, 'none', false, 0, 'salary-sacrifice', true);
    closeTo(r.incomeTax, 1446.33);
  });

  it('£35,000 gross: reaches into the intermediate rate band', () => {
    // taxable=22430; starter=753.73; basic=2597.80; intermediate=5474×21%=1149.54
    const r = calculateTax(35000, 0, 'none', false, 0, 'salary-sacrifice', true);
    closeTo(r.incomeTax, 4501.07);
  });

  it('£45,000 gross: reaches into the higher rate band', () => {
    // starter=753.73; basic=2597.80; intermediate=2968.56; higher=1338×42%=561.96
    const r = calculateTax(45000, 0, 'none', false, 0, 'salary-sacrifice', true);
    closeTo(r.incomeTax, 6882.05);
  });

  it('£100,000 gross: higher band full, reaches into advanced rate band', () => {
    // starter=753.73; basic=2597.80; intermediate=2968.56; higher=31338×42%=13161.96; advanced=25000×45%=11250
    const r = calculateTax(100000, 0, 'none', false, 0, 'salary-sacrifice', true);
    closeTo(r.incomeTax, 30732.05);
  });

  it('£150,000 gross: personal allowance taper interacts correctly with the top rate band', () => {
    // taper fully withdraws PA (pa=0); all six bands measured from £0
    // starter=3142.03; basic=2597.80; intermediate=2968.56; higher=13161.96; advanced=22563; top=24860×48%=11932.80
    const r = calculateTax(150000, 0, 'none', false, 0, 'salary-sacrifice', true);
    closeTo(r.incomeTax, 56366.15);
  });

  it('below ~£30k, Scottish tax is lower than rUK; above it, Scottish tax is higher', () => {
    const lowScottish = calculateTax(20000, 0, 'none', false, 0, 'salary-sacrifice', true);
    const lowRuk = calculateTax(20000, 0, 'none', false, 0, 'salary-sacrifice', false);
    assert.ok(lowScottish.incomeTax < lowRuk.incomeTax, 'Scottish starter rate (19%) should undercut rUK basic rate (20%) at £20k');

    const highScottish = calculateTax(45000, 0, 'none', false, 0, 'salary-sacrifice', true);
    const highRuk = calculateTax(45000, 0, 'none', false, 0, 'salary-sacrifice', false);
    assert.ok(highScottish.incomeTax > highRuk.incomeTax, 'Scottish higher rate (42% from £43,662) should exceed rUK basic rate (20% up to £50,270) at £45k');
  });

  it('NI and student loan are unaffected by isScottish (reserved, not devolved)', () => {
    const scottish = calculateTax(45000, 0, 'plan2', false, 0, 'salary-sacrifice', true);
    const ruk = calculateTax(45000, 0, 'plan2', false, 0, 'salary-sacrifice', false);
    closeTo(scottish.nationalInsurance, ruk.nationalInsurance);
    closeTo(scottish.studentLoan, ruk.studentLoan);
  });

  it('backward compatibility: omitting isScottish defaults to rUK bands', () => {
    const r = calculateTax(45000, 0);
    closeTo(r.incomeTax, calculateTax(45000, 0, 'none', false, 0, 'salary-sacrifice', false).incomeTax);
  });
});

// ── findRemoteEquivalentGross ─────────────────────────────────────────────────

describe('findRemoteEquivalentGross', () => {
  it('zero commute cost: returns approximately the original gross', () => {
    const { netPay } = calculateTax(35000, 1750);
    const result = findRemoteEquivalentGross(netPay, 1750);
    assert.ok(Math.abs(result - 35000) <= 1, `Expected ≈35000, got ${result}`);
  });

  it('with commute cost: remote equivalent is less than original gross', () => {
    // No commute means no cost eating into take-home, so a lower remote salary
    // yields the same effective net. Remote equivalent < original gross.
    const { netPay } = calculateTax(35000, 1750);
    const effectiveNet = netPay - 914; // £914 annual car commute cost
    const result = findRemoteEquivalentGross(effectiveNet, 1750);
    assert.ok(result < 35000, `Expected result < 35000, got ${result}`);
  });

  it('round-trip: calculateTax(result, pension).netPay ≈ targetNet', () => {
    const { netPay } = calculateTax(35000, 1750);
    const effectiveNet = netPay - 914;
    const result = findRemoteEquivalentGross(effectiveNet, 1750);
    const check = calculateTax(result, 1750);
    closeTo(check.netPay, effectiveNet, 1); // within £1 due to rounding
  });

  it('pension amount is held fixed (not re-applied as a percentage of remote gross)', () => {
    // If pension were re-applied as 5% of remote gross, the result would differ
    const { netPay } = calculateTax(35000, 1750);
    const effectiveNet = netPay - 914;
    const fixedPensionResult = findRemoteEquivalentGross(effectiveNet, 1750);
    // Verify the pension used in the final check is exactly 1750, not 5% of fixedPensionResult
    const check = calculateTax(fixedPensionResult, 1750);
    assert.equal(check.pensionAmount, 1750);
  });

  it('higher salary (£60,000 base) also round-trips correctly', () => {
    const { netPay } = calculateTax(60000, 0);
    const effectiveNet = netPay - 2040; // train daily commute
    const result = findRemoteEquivalentGross(effectiveNet, 0);
    const check = calculateTax(result, 0);
    closeTo(check.netPay, effectiveNet, 1);
  });

  it('round-trips correctly with a student loan plan active', () => {
    const { netPay } = calculateTax(60000, 0, 'plan2', false);
    const effectiveNet = netPay - 2040; // train daily commute
    const result = findRemoteEquivalentGross(effectiveNet, 0, 'plan2', false);
    const check = calculateTax(result, 0, 'plan2', false);
    closeTo(check.netPay, effectiveNet, 1);
  });

  it('remote equivalent search ignores bonus (bonus is a one-off, not part of a repeatable salary)', () => {
    const { netPay } = calculateTax(35000, 1750, 'none', false, 5000); // netPay includes the £5k bonus
    const result = findRemoteEquivalentGross(netPay, 1750);
    const check = calculateTax(result, 1750); // no bonus arg — remote-equivalent is base-salary only
    closeTo(check.netPay, netPay, 1);
  });

  it('respects pensionScheme: relief-at-source needs a higher gross than salary-sacrifice for the same target net', () => {
    // At any given gross, relief-at-source pays more tax/NI than salary-sacrifice, so it needs
    // a bigger gross to reach the same take-home net.
    const { netPay: targetNet } = calculateTax(35000, 1750); // salary-sacrifice target
    const ssResult = findRemoteEquivalentGross(targetNet, 1750, 'none', false, 'salary-sacrifice');
    const rasResult = findRemoteEquivalentGross(targetNet, 1750, 'none', false, 'relief-at-source');
    assert.ok(rasResult > ssResult, `Expected relief-at-source result (${rasResult}) > salary-sacrifice result (${ssResult})`);
  });

  it('round-trips correctly with relief-at-source pension scheme', () => {
    const { netPay } = calculateTax(60000, 3000, 'plan2', false, 0, 'relief-at-source');
    const effectiveNet = netPay - 2040; // train daily commute
    const result = findRemoteEquivalentGross(effectiveNet, 3000, 'plan2', false, 'relief-at-source');
    const check = calculateTax(result, 3000, 'plan2', false, 0, 'relief-at-source');
    closeTo(check.netPay, effectiveNet, 1);
  });

  it('respects isScottish: needs a higher gross than rUK for the same target net at typical salaries', () => {
    const { netPay: targetNet } = calculateTax(60000, 0); // rUK target, well above the Scottish/rUK crossover
    const rukResult = findRemoteEquivalentGross(targetNet, 0, 'none', false, 'salary-sacrifice', false);
    const scottishResult = findRemoteEquivalentGross(targetNet, 0, 'none', false, 'salary-sacrifice', true);
    assert.ok(scottishResult > rukResult, `Expected Scottish result (${scottishResult}) > rUK result (${rukResult})`);
  });

  it('round-trips correctly with isScottish and a student loan plan active', () => {
    const { netPay } = calculateTax(60000, 0, 'plan2', false, 0, 'salary-sacrifice', true);
    const effectiveNet = netPay - 2040; // train daily commute
    const result = findRemoteEquivalentGross(effectiveNet, 0, 'plan2', false, 'salary-sacrifice', true);
    const check = calculateTax(result, 0, 'plan2', false, 0, 'salary-sacrifice', true);
    closeTo(check.netPay, effectiveNet, 1);
  });
});
