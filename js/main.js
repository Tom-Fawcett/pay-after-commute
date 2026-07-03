import { calculateTax, findRemoteEquivalentGross } from './tax.js';
import { calculateCommuteCost } from './commute.js';

const STORAGE_KEY = 'commute-calc-state';

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const gbpDecimal = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 });

function fmt(n) { return gbp.format(n); }
function fmtMo(n) { return gbpDecimal.format(n / 12) + '/mo'; }

let compareMode = false;

// ── Helpers ───────────────────────────────────────────────────────────────────

function elFor(id, slot) {
  return document.getElementById(slot === 'a' ? id : `b-${id}`);
}

function colFor(slot) {
  return document.querySelector(`.job-col[data-slot="${slot}"]`);
}

// ── State ─────────────────────────────────────────────────────────────────────

function readStateForSlot(slot) {
  const col = colFor(slot);
  const gross = parseFloat(elFor('gross', slot).value) || 0;

  const pensionTypeName = slot === 'a' ? 'pensionType' : 'b-pensionType';
  const pensionType = col.querySelector(`input[name="${pensionTypeName}"]:checked`)?.value || 'percent';
  const pensionValue = parseFloat(elFor('pension', slot).value) || 0;
  const pensionAmount = pensionType === 'percent' ? gross * (pensionValue / 100) : pensionValue;

  const officeDays = parseFloat(elFor('office-days', slot).value) || 5;
  const daysOff = parseFloat(elFor('days-off', slot).value) || 0;
  const commuteDays = Math.max(0, Math.floor(officeDays * (260 - daysOff) / 5));

  const mode = col.querySelector('.tab-btn.active')?.dataset.mode || 'car';

  const commuteInputs = { commuteDays };
  col.querySelectorAll(`.commute-panel[data-mode="${mode}"] input, .commute-panel[data-mode="${mode}"] select`).forEach(el => {
    const val = el.tagName === 'SELECT' ? el.value : (parseFloat(el.value) || 0);
    commuteInputs[el.dataset.key] = val;
  });

  return { gross, pensionAmount, pensionType, pensionValue, mode, commuteInputs, commuteDays };
}

// ── Render (single mode) ──────────────────────────────────────────────────────

function setRow(id, annual, showMo = true) {
  const el = document.getElementById(id);
  if (!el) return;
  el.querySelector('.amount').textContent = fmt(annual);
  const mo = el.querySelector('.monthly');
  if (mo) mo.textContent = showMo ? fmtMo(annual) : '';
}

function updateSingleMode() {
  const { gross, pensionAmount, pensionType, pensionValue, mode, commuteInputs, commuteDays } = readStateForSlot('a');

  document.getElementById('commute-days-display').textContent = commuteDays;

  const tax = calculateTax(gross, pensionAmount);
  const commute = calculateCommuteCost(mode, commuteInputs);
  const effectiveNet = tax.netPay - commute.annualCost;
  const remoteEquiv = findRemoteEquivalentGross(effectiveNet, tax.pensionAmount);

  setRow('row-gross',        gross,                true);
  setRow('row-tax',          tax.incomeTax,        true);
  setRow('row-ni',           tax.nationalInsurance, true);
  setRow('row-pension',      tax.pensionAmount,    true);
  setRow('row-takehome',     tax.netPay,           true);
  setRow('row-commute',      commute.annualCost,   true);
  setRow('row-effective',    effectiveNet,         true);
  setRow('row-remote-equiv', remoteEquiv,          true);

  document.getElementById('row-pension').style.display = tax.pensionAmount > 0 ? '' : 'none';
  document.getElementById('row-effective').classList.toggle('negative', effectiveNet < 0);
}

// ── Render (compare mode) ─────────────────────────────────────────────────────

function setCmpCell(rowId, colClass, annual, isDeduction) {
  const row = document.getElementById(rowId);
  if (!row) return;
  const cell = row.querySelector(colClass);
  cell.querySelector('.amount').textContent = (isDeduction ? '−' : '') + fmt(annual);
  cell.querySelector('.monthly').textContent = fmtMo(annual);
}

function setCmpDiff(rowId, diff, sign) {
  const row = document.getElementById(rowId);
  if (!row) return;
  const el = row.querySelector('.diff');
  el.textContent = (diff >= 0 ? '+' : '−') + fmt(Math.abs(diff));
  el.className = 'diff';
  if (sign !== 0) {
    const improvement = sign * diff;
    if (improvement > 0) el.classList.add('positive');
    else if (improvement < 0) el.classList.add('negative');
  }
}

function updateCompareMode() {
  const stateA = readStateForSlot('a');
  const stateB = readStateForSlot('b');

  document.getElementById('commute-days-display').textContent = stateA.commuteDays;
  document.getElementById('b-commute-days-display').textContent = stateB.commuteDays;

  const taxA = calculateTax(stateA.gross, stateA.pensionAmount);
  const taxB = calculateTax(stateB.gross, stateB.pensionAmount);
  const commuteA = calculateCommuteCost(stateA.mode, stateA.commuteInputs);
  const commuteB = calculateCommuteCost(stateB.mode, stateB.commuteInputs);
  const effectiveA = taxA.netPay - commuteA.annualCost;
  const effectiveB = taxB.netPay - commuteB.annualCost;
  const remoteEquivA = findRemoteEquivalentGross(effectiveA, taxA.pensionAmount);
  const remoteEquivB = findRemoteEquivalentGross(effectiveB, taxB.pensionAmount);

  // sign: 1 = positive diff is better for user; -1 = positive diff is worse; 0 = neutral
  const rows = [
    { id: 'cmp-gross',        aVal: stateA.gross,           bVal: stateB.gross,           ded: false, sign: 1  },
    { id: 'cmp-tax',          aVal: taxA.incomeTax,         bVal: taxB.incomeTax,         ded: true,  sign: -1 },
    { id: 'cmp-ni',           aVal: taxA.nationalInsurance, bVal: taxB.nationalInsurance, ded: true,  sign: -1 },
    { id: 'cmp-pension',      aVal: taxA.pensionAmount,     bVal: taxB.pensionAmount,     ded: true,  sign: 0  },
    { id: 'cmp-takehome',     aVal: taxA.netPay,            bVal: taxB.netPay,            ded: false, sign: 1  },
    { id: 'cmp-commute',      aVal: commuteA.annualCost,    bVal: commuteB.annualCost,    ded: true,  sign: -1 },
    { id: 'cmp-effective',    aVal: effectiveA,             bVal: effectiveB,             ded: false, sign: 1  },
    { id: 'cmp-remote-equiv', aVal: remoteEquivA,           bVal: remoteEquivB,           ded: false, sign: 0  },
  ];

  rows.forEach(({ id, aVal, bVal, ded, sign }) => {
    setCmpCell(id, '.col-a', aVal, ded);
    setCmpCell(id, '.col-b', bVal, ded);
    setCmpDiff(id, bVal - aVal, sign);
  });

  const showPension = taxA.pensionAmount > 0 || taxB.pensionAmount > 0;
  document.getElementById('cmp-pension').style.display = showPension ? '' : 'none';
}

// ── Update dispatcher ─────────────────────────────────────────────────────────

function update() {
  if (compareMode) {
    updateCompareMode();
  } else {
    updateSingleMode();
  }
  persistState();
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

function activateTab(mode, slot = 'a') {
  const col = colFor(slot);
  col.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
    btn.setAttribute('aria-selected', String(btn.dataset.mode === mode));
  });
  col.querySelectorAll('.commute-panel').forEach(panel => {
    panel.hidden = panel.dataset.mode !== mode;
  });
  update();
}

// ── Train sub-sections ────────────────────────────────────────────────────────

function updateTrainSections(slot = 'a') {
  const type = elFor('train-type', slot)?.value || 'season';
  const prefix = slot === 'a' ? '' : 'b-';
  const season = document.getElementById(`${prefix}train-season-section`);
  const daily  = document.getElementById(`${prefix}train-daily-section`);
  if (season) season.hidden = type !== 'season';
  if (daily)  daily.hidden  = type !== 'daily';
}

// ── Compare toggle ────────────────────────────────────────────────────────────

function setCompareMode(active) {
  compareMode = active;
  document.querySelector('main').classList.toggle('compare-active', active);
  colFor('b').hidden = !active;
  document.querySelector('.compare-results').hidden = !active;
  document.querySelector('.results').hidden = active;

  const btn = document.getElementById('compare-toggle');
  btn.textContent = active ? 'Single job' : 'Compare two jobs';
  btn.classList.toggle('active', active);
}

// ── Persist ───────────────────────────────────────────────────────────────────

function persistState() {
  const data = {
    gross:       document.getElementById('gross').value,
    pensionType: document.querySelector('input[name="pensionType"]:checked')?.value,
    pension:     document.getElementById('pension').value,
    officeDays:  document.getElementById('office-days').value,
    daysOff:     document.getElementById('days-off').value,
    mode:        colFor('a').querySelector('.tab-btn.active')?.dataset.mode,
    compareMode,
    bGross:       document.getElementById('b-gross').value,
    bPensionType: document.querySelector('input[name="b-pensionType"]:checked')?.value,
    bPension:     document.getElementById('b-pension').value,
    bOfficeDays:  document.getElementById('b-office-days').value,
    bDaysOff:     document.getElementById('b-days-off').value,
    bMode:        colFor('b').querySelector('.tab-btn.active')?.dataset.mode,
    panels: {},
  };
  // Collect all commute panel inputs (both slots share the panels object; IDs are unique)
  document.querySelectorAll('.commute-panel').forEach(panel => {
    const m = panel.dataset.mode;
    if (!data.panels[m]) data.panels[m] = {};
    panel.querySelectorAll('input, select').forEach(el => {
      data.panels[m][el.id] = el.value;
    });
  });
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
}

function restoreState() {
  let data;
  try { data = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch (_) {}
  if (!data) return;

  // Slot A
  if (data.gross)  document.getElementById('gross').value = data.gross;
  if (data.pensionType) {
    const r = document.querySelector(`input[name="pensionType"][value="${data.pensionType}"]`);
    if (r) r.checked = true;
    updatePensionLabel(data.pensionType, 'a');
  }
  if (data.pension)    document.getElementById('pension').value = data.pension;
  if (data.officeDays) document.getElementById('office-days').value = data.officeDays;
  if (data.daysOff)    document.getElementById('days-off').value = data.daysOff;

  // Slot B
  if (data.bGross)  document.getElementById('b-gross').value = data.bGross;
  if (data.bPensionType) {
    const r = document.querySelector(`input[name="b-pensionType"][value="${data.bPensionType}"]`);
    if (r) r.checked = true;
    updatePensionLabel(data.bPensionType, 'b');
  }
  if (data.bPension)    document.getElementById('b-pension').value = data.bPension;
  if (data.bOfficeDays) document.getElementById('b-office-days').value = data.bOfficeDays;
  if (data.bDaysOff)    document.getElementById('b-days-off').value = data.bDaysOff;

  // Panel inputs (both slots)
  if (data.panels) {
    Object.values(data.panels).forEach(fields => {
      Object.entries(fields).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
      });
    });
  }

  updateTrainSections('a');
  updateTrainSections('b');

  if (data.compareMode) setCompareMode(true);
  if (data.bMode) activateTab(data.bMode, 'b');
  if (data.mode)  activateTab(data.mode,  'a');
}

function updatePensionLabel(type, slot = 'a') {
  const el = elFor('pension-label-unit', slot);
  if (el) el.textContent = type === 'percent' ? '%' : '£';
}

// ── Init ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  // Tab clicks (slot determined from nearest .job-col)
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const slot = btn.closest('.job-col')?.dataset.slot || 'a';
      activateTab(btn.dataset.mode, slot);
    });
  });

  // Pension type toggles
  document.querySelectorAll('input[name="pensionType"], input[name="b-pensionType"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const slot = radio.name === 'pensionType' ? 'a' : 'b';
      updatePensionLabel(radio.value, slot);
      update();
    });
  });

  // Compare toggle
  document.getElementById('compare-toggle').addEventListener('click', () => {
    setCompareMode(!compareMode);
    update();
  });

  // All other inputs (delegated)
  document.addEventListener('input', e => {
    const inA = e.target.closest('#salary-section, #working-pattern, .job-col[data-slot="a"] .commute-panel');
    const inB = e.target.closest('#b-salary-section, #b-working-pattern, .job-col[data-slot="b"] .commute-panel');
    if (inA || inB) {
      if (e.target.id === 'train-type')   updateTrainSections('a');
      if (e.target.id === 'b-train-type') updateTrainSections('b');
      update();
    }
  });

  restoreState();
  update();
});
