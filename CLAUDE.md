# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running locally

No build step. Open `index.html` directly in a browser, or serve it with:

```
python3 -m http.server 4321
```

## Running tests

Requires Node.js ≥ 18.

```
npm test
```

Tests cover `js/tax.js` and `js/commute.js` via Node's built-in test runner. Exit code is non-zero on any failure. No install needed for this — it doesn't use any devDependencies.

## Browser / manual E2E checks

Playwright (`@playwright/test`) is a devDependency for driving the app in a real browser — UI/layout/mobile-viewport checks, not part of `npm test`. One-time setup:

```
npm install
npx playwright install chromium
```

The Chromium binary installs to `~/.cache/ms-playwright` (outside the repo), so it's never a commit candidate. Serve the app first (`python3 -m http.server 4321`), then drive it with a short Playwright script against `http://localhost:4321`.

There's also an automated Playwright spec, `tests/persist.spec.js`, covering `js/main.js`'s `localStorage` persist/restore logic (round-tripping fields across a reload for all three job slots, legacy-data backward-compat, and default-state fallback) — this is the one part of `main.js` that's otherwise untested, since `npm test` only covers `tax.js`/`commute.js`. Run it with:

```
npm run test:browser
```

`playwright.config.js` starts/reuses a server on port 4321 automatically, so no manual `http.server` step is needed for this command. Kept as a separate script (not part of `npm test`) since it requires the one-time Playwright install above.

## Architecture

Vanilla HTML/CSS/ES-module JS. Three JS files imported via `<script type="module">`:

- `js/tax.js` — UK income tax + NI calculation engine. All 2026/27 rates are hardcoded as constants at the top. Export: `calculateTax(grossSalary, pensionAmount, studentLoanPlan = 'none', hasPostgradLoan = false, bonusAmount = 0, pensionScheme = 'salary-sacrifice', isScottish = false)`.
- `js/commute.js` — Commute cost logic for car, train, bus, cycling modes. Export: `calculateCommuteCost(mode, inputs)`.
- `js/main.js` — DOM wiring, live updates on every `input` event, `localStorage` persistence.

All state is read directly from the DOM on each update — there is no separate in-memory state object.

## Tax rates (2026/27)

- Personal allowance: £12,570 (tapered above £100k)
- Basic rate 20%: up to £50,270
- Higher rate 40%: £50,271–£125,140
- Additional rate 45%: above £125,140
- NI: 8% on £12,570–£50,270, 2% above
- Pension contribution is employee-only — employer contributions are out of scope and not modelled
- Pension contribution type is user-selectable per job (`pensionScheme`): salary sacrifice (default), net pay arrangement, or relief at source
  - Salary sacrifice: reduces both taxable income and NI-able earnings
  - Net pay arrangement: reduces taxable income only; NI (and student loan) calculated on full gross
  - Relief at source: reduces neither; pension is deducted from net pay after tax/NI/student loan are calculated on full gross (does not model the extra higher/additional-rate relief reclaimable via Self Assessment — out of scope)
- Annual bonus is optional and taxed as ordinary income (adds to taxable/NI-able/student-loan-able earnings) but is not reduced by pension contributions

## Scottish Income Tax (2026/27)

Selectable per job (`isScottish`) — residency-based, so it's independent of the Plan 4 student loan option (loan domicile) and independent of commute/job location. Personal allowance, its £100k taper, NI, and student loan thresholds are all reserved to Westminster and apply unchanged; only the income tax bands below differ:

- Starter rate 19%: £12,571–£16,537
- Basic rate 20%: £16,538–£29,526
- Intermediate rate 21%: £29,527–£43,662
- Higher rate 42%: £43,663–£75,000
- Advanced rate 45%: £75,001–£125,140
- Top rate 48%: above £125,140

Below roughly £30k a Scottish taxpayer pays slightly less than under rUK rates (19% starter vs 20% basic); above it, more (42%/45%/48% vs 40%/45%).

## Student loan repayment

- Plan 1: £26,900 threshold, 9%
- Plan 2: £29,385 threshold, 9%
- Plan 4 (Scotland-domiciled loan): £33,795 threshold, 9%
- Plan 5: £25,000 threshold, 9% — frozen by design, no automatic inflation link until at least 2027
- Postgraduate Loan: £21,000 threshold, 6% — stackable with any plan above (calculated independently, then summed)
- Deduction base: same earnings figure used for NI (which depends on pension scheme — see Tax rates section above)

## Verification numbers

- £50,000 gross, no pension → income tax ≈ £7,486, NI ≈ £2,994, take-home ≈ £39,520
- Car: 10 miles/day, 40 MPG, 155p/litre, 232 days → annual fuel ≈ £817
- £35,000 gross, Plan 2 + postgraduate loan → student loan deduction ≈ £1,345.35
- £30,000 gross + £5,000 bonus, no pension → income tax ≈ £4,486, NI ≈ £1,794.40, take-home ≈ £28,719.60
- £35,000 gross, £1,750 pension (net pay arrangement) → income tax ≈ £4,136 (same as salary sacrifice), NI ≈ £1,794.40 (full gross, unlike salary sacrifice's £1,654.40), take-home ≈ £27,319.60
- £45,000 gross, Scottish taxpayer, no pension → income tax ≈ £6,882.05 (vs £6,486 under rUK rates for the same salary)
