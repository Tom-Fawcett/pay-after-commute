# Pay After Commute

**[Try it live](https://tom-fawcett.github.io/pay-after-commute/)**

A small browser tool for UK employees to see what a job's commute actually
costs against take-home pay. Enter a gross salary, pension contribution and
commute details (car, train, bus or walking/cycling) to get a 2026/27 UK income
tax + National Insurance breakdown alongside the annual commute cost. Supports
comparing up to three jobs side by side.

## Running locally

No build step. Open `index.html` directly in a browser, or serve it with:

```
python3 -m http.server 4321
```

## Tests

Requires Node.js ≥ 18.

```
npm test
```

Covers the tax and commute calculation logic (`js/tax.js`, `js/commute.js`)
using Node's built-in test runner.

## Architecture

Vanilla HTML/CSS/ES-module JavaScript, no framework, no build tooling, no
backend. All inputs are read directly from the DOM and persisted to
`localStorage` — nothing is sent to a server.

- `js/tax.js` — UK income tax + NI calculation
- `js/commute.js` — commute cost calculation (car, train, bus, cycling)
- `js/main.js` — DOM wiring and live updates

See `CLAUDE.md` for the current tax/student loan rates and verification
figures used in testing.

## Disclaimer

This is a personal side project, not professional financial or tax advice.
It's provided as-is with no warranty of accuracy — use it as a rough guide
and verify anything important (e.g. with HMRC or a qualified adviser) before
relying on it.

## Licence

AGPL-3.0 — see `LICENSE`.
