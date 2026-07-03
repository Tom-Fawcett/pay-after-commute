# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running locally

No build step. Open `index.html` directly in a browser, or serve it with:

```
python3 -m http.server 4321
```

## Running tests

Requires Node.js ≥ 18 (no npm packages to install).

```
npm test
```

Tests cover `js/tax.js` and `js/commute.js`. Exit code is non-zero on any failure.

## Architecture

Vanilla HTML/CSS/ES-module JS. Three JS files imported via `<script type="module">`:

- `js/tax.js` — UK income tax + NI calculation engine. All 2025/26 rates are hardcoded as constants at the top. Export: `calculateTax(grossSalary, pensionAmount)`.
- `js/commute.js` — Commute cost logic for car, train, bus, cycling modes. Export: `calculateCommuteCost(mode, inputs)`.
- `js/main.js` — DOM wiring, live updates on every `input` event, `localStorage` persistence.

All state is read directly from the DOM on each update — there is no separate in-memory state object.

## Tax rates (2025/26)

- Personal allowance: £12,570 (tapered above £100k)
- Basic rate 20%: up to £50,270
- Higher rate 40%: £50,271–£125,140
- Additional rate 45%: above £125,140
- NI: 8% on £12,570–£50,270, 2% above
- Pension treated as salary sacrifice (reduces both taxable income and NI-able earnings)

## Verification numbers

- £50,000 gross, no pension → income tax ≈ £7,486, NI ≈ £2,994, take-home ≈ £39,520
- Car: 10 miles/day, 40 MPG, 155p/litre, 232 days → annual fuel ≈ £817
