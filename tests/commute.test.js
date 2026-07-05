import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateCommuteCost } from '../js/commute.js';

function closeTo(actual, expected, tol = 0.01) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `Expected ≈${expected} (±${tol}), got ${actual}`
  );
}

// ── Car ───────────────────────────────────────────────────────────────────────

describe('calculateCommuteCost — car', () => {
  it('fuel cost: 10mi each way, 227 days, 40MPG, 155p/litre', () => {
    // totalMiles = 10×2×227 = 4540; gallons = 113.5; litres = 113.5×4.54609 = 515.981...
    // fuelCost = 515.981 × 1.55 = 799.77...
    const { annualCost } = calculateCommuteCost('car', {
      milesPerDay: 10, commuteDays: 227, mpg: 40,
      fuelPencePerLitre: 155, parkingPerDay: 0,
    });
    closeTo(annualCost, 799.77, 0.01);
  });

  it('fuel + parking: adds £5/day × 227 days', () => {
    const { annualCost } = calculateCommuteCost('car', {
      milesPerDay: 10, commuteDays: 227, mpg: 40,
      fuelPencePerLitre: 155, parkingPerDay: 5,
    });
    closeTo(annualCost, 799.77 + 227 * 5, 0.01);
  });

  it('zero miles: annualCost is zero', () => {
    const { annualCost } = calculateCommuteCost('car', {
      milesPerDay: 0, commuteDays: 227, mpg: 40,
      fuelPencePerLitre: 155, parkingPerDay: 0,
    });
    assert.equal(annualCost, 0);
  });

  it('zero commute days: annualCost is zero', () => {
    const { annualCost } = calculateCommuteCost('car', {
      milesPerDay: 10, commuteDays: 0, mpg: 40,
      fuelPencePerLitre: 155, parkingPerDay: 5,
    });
    assert.equal(annualCost, 0);
  });

  it('monthlyCost is annualCost / 12', () => {
    const { annualCost, monthlyCost } = calculateCommuteCost('car', {
      milesPerDay: 10, commuteDays: 227, mpg: 40,
      fuelPencePerLitre: 155, parkingPerDay: 0,
    });
    closeTo(monthlyCost, annualCost / 12);
  });
});

// ── Train — season ticket ─────────────────────────────────────────────────────

describe('calculateCommuteCost — train (season ticket)', () => {
  it('annual period: cost returned as-is', () => {
    const { annualCost } = calculateCommuteCost('train', {
      ticketType: 'season', cost: 2400, period: 'annual', commuteDays: 227,
    });
    assert.equal(annualCost, 2400);
  });

  it('monthly period: cost × 12', () => {
    const { annualCost } = calculateCommuteCost('train', {
      ticketType: 'season', cost: 200, period: 'monthly', commuteDays: 227,
    });
    assert.equal(annualCost, 2400);
  });

  it('weekly period: cost × 52', () => {
    const { annualCost } = calculateCommuteCost('train', {
      ticketType: 'season', cost: 50, period: 'weekly', commuteDays: 227,
    });
    assert.equal(annualCost, 2600);
  });
});

// ── Train — daily ticket ──────────────────────────────────────────────────────

describe('calculateCommuteCost — train (daily ticket)', () => {
  it('dailyCost × commuteDays', () => {
    // 136 days × £15 = £2,040
    const { annualCost } = calculateCommuteCost('train', {
      ticketType: 'daily', dailyCost: 15, commuteDays: 136,
    });
    assert.equal(annualCost, 2040);
  });

  it('zero daily cost: annualCost is zero', () => {
    const { annualCost } = calculateCommuteCost('train', {
      ticketType: 'daily', dailyCost: 0, commuteDays: 136,
    });
    assert.equal(annualCost, 0);
  });
});

// ── Bus ───────────────────────────────────────────────────────────────────────

describe('calculateCommuteCost — bus', () => {
  it('monthly pass: cost × 12', () => {
    const { annualCost } = calculateCommuteCost('bus', {
      cost: 80, period: 'monthly', commuteDays: 227,
    });
    assert.equal(annualCost, 960);
  });

  it('annual pass: cost returned as-is', () => {
    const { annualCost } = calculateCommuteCost('bus', {
      cost: 900, period: 'annual', commuteDays: 227,
    });
    assert.equal(annualCost, 900);
  });
});

describe('calculateCommuteCost — bus (daily ticket)', () => {
  it('dailyCost × commuteDays', () => {
    // 136 days × £6 = £816
    const { annualCost } = calculateCommuteCost('bus', {
      ticketType: 'daily', dailyCost: 6, commuteDays: 136,
    });
    assert.equal(annualCost, 816);
  });

  it('zero daily cost: annualCost is zero', () => {
    const { annualCost } = calculateCommuteCost('bus', {
      ticketType: 'daily', dailyCost: 0, commuteDays: 136,
    });
    assert.equal(annualCost, 0);
  });
});

// ── Cycling ───────────────────────────────────────────────────────────────────

describe('calculateCommuteCost — cycling', () => {
  it('zero maintenance: annualCost is zero', () => {
    const { annualCost } = calculateCommuteCost('cycling', { maintenancePerYear: 0 });
    assert.equal(annualCost, 0);
  });

  it('with maintenance budget: returns that amount', () => {
    const { annualCost } = calculateCommuteCost('cycling', { maintenancePerYear: 150 });
    assert.equal(annualCost, 150);
  });

  it('missing maintenancePerYear defaults to zero', () => {
    const { annualCost } = calculateCommuteCost('cycling', {});
    assert.equal(annualCost, 0);
  });

  it('monthlyCost is annualCost / 12', () => {
    const { annualCost, monthlyCost } = calculateCommuteCost('cycling', { maintenancePerYear: 120 });
    assert.equal(monthlyCost, 10);
    assert.equal(annualCost, 120);
  });
});
