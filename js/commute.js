const LITRES_PER_GALLON = 4.54609;

function carCost({ milesPerDay, commuteDays, mpg, fuelPencePerLitre, parkingPerDay }) {
  const totalMiles = milesPerDay * 2 * commuteDays;
  const gallons = totalMiles / mpg;
  const litres = gallons * LITRES_PER_GALLON;
  const fuelCost = litres * (fuelPencePerLitre / 100);
  const parkingCost = (parkingPerDay || 0) * commuteDays;
  return fuelCost + parkingCost;
}

function ticketCost({ ticketType, cost, period, commuteDays, dailyCost }) {
  if (ticketType === 'daily') {
    return (commuteDays || 0) * (dailyCost || 0);
  }
  switch (period) {
    case 'weekly':  return cost * 52;
    case 'monthly': return cost * 12;
    case 'annual':
    default:        return cost;
  }
}

/**
 * @param {'car'|'train'|'bus'|'cycling'} mode
 * @param {object} inputs  Mode-specific inputs; always includes commuteDays
 * @returns {{ annualCost: number, monthlyCost: number }}
 */
export function calculateCommuteCost(mode, inputs) {
  let annualCost = 0;

  switch (mode) {
    case 'car':
      annualCost = carCost(inputs);
      break;
    case 'train':
    case 'bus':
      annualCost = ticketCost(inputs);
      break;
    case 'cycling':
      annualCost = inputs.maintenancePerYear || 0;
      break;
  }

  return {
    annualCost,
    monthlyCost: annualCost / 12,
  };
}
