import { calculateTax, findRemoteEquivalentGross } from './tax.js';
import { calculateCommuteCost } from './commute.js';

const STORAGE_KEY = 'commute-calc-state';
const THEME_KEY = 'commute-calc-theme';

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const gbpDecimal = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', minimumFractionDigits: 2, maximumFractionDigits: 2 });

function fmt(n) { return gbp.format(n); }
function fmtMo(n) { return gbpDecimal.format(n / 12) + '/mo'; }

// ── Helpers ───────────────────────────────────────────────────────────────────

function elFor(id, slot) {
  return document.getElementById(slot === 'a' ? id : `${slot}-${id}`);
}

function colFor(slot) {
  return document.querySelector(`.job-col[data-slot="${slot}"]`);
}

function chipFor(slot) {
  return document.querySelector(`.job-chip[data-slot="${slot}"]`);
}

const SLOT_DEFAULTS = { a: 'Job A', b: 'Job B', c: 'Job C' };

function getJobLabel(slot) {
  return elFor('job-label', slot)?.value.trim() || SLOT_DEFAULTS[slot];
}

function syncJobLabels() {
  ['a', 'b', 'c'].forEach(slot => {
    const label = getJobLabel(slot);
    const badge = colFor(slot)?.querySelector('.job-label');
    if (badge) badge.textContent = label;
    const th = document.querySelector(`.compare-table th.col-${slot}`);
    if (th) th.textContent = label;
    const chipLabel = chipFor(slot)?.querySelector('.job-chip-label');
    if (chipLabel) chipLabel.textContent = label;
  });
}

// ── Job visibility ────────────────────────────────────────────────────────────

function visibleSlots() {
  return ['a', 'b', 'c'].filter(s => !colFor(s).hidden);
}

// ── State ─────────────────────────────────────────────────────────────────────

function readStateForSlot(slot) {
  const col = colFor(slot);
  const gross = parseFloat(elFor('gross', slot).value) || 0;

  const pensionTypeName = slot === 'a' ? 'pensionType' : `${slot}-pensionType`;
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

  const studentLoanPlan = elFor('student-loan-plan', slot)?.value || 'none';
  const hasPostgradLoan = elFor('postgrad-loan', slot)?.checked || false;
  const bonus = parseFloat(elFor('bonus', slot).value) || 0;
  const pensionScheme = elFor('pension-scheme', slot)?.value || 'salary-sacrifice';
  const isScottish = elFor('scottish-taxpayer', slot)?.checked || false;

  return { gross, pensionAmount, pensionType, pensionValue, mode, commuteInputs, commuteDays, studentLoanPlan, hasPostgradLoan, bonus, pensionScheme, isScottish };
}

// ── Render (single mode) ──────────────────────────────────────────────────────

function setRow(id, annual, showMo = true) {
  const el = document.getElementById(id);
  if (!el) return;
  el.querySelector('.amount').textContent = fmt(annual);
  const mo = el.querySelector('.monthly');
  if (mo) mo.textContent = showMo ? fmtMo(annual) : '';
}

function updateSingleMode(slot) {
  const { gross, pensionAmount, mode, commuteInputs, commuteDays, studentLoanPlan, hasPostgradLoan, bonus, pensionScheme, isScottish } = readStateForSlot(slot);

  elFor('commute-days-display', slot).textContent = commuteDays;

  const tax = calculateTax(gross, pensionAmount, studentLoanPlan, hasPostgradLoan, bonus, pensionScheme, isScottish);
  const commute = calculateCommuteCost(mode, commuteInputs);
  const effectiveNet = tax.netPay - commute.annualCost;
  const remoteEquiv = findRemoteEquivalentGross(effectiveNet, tax.pensionAmount, studentLoanPlan, hasPostgradLoan, pensionScheme, isScottish);

  setRow('row-gross',        gross,                 true);
  setRow('row-bonus',        tax.bonusAmount,       true);
  setRow('row-tax',          tax.incomeTax,         true);
  setRow('row-ni',           tax.nationalInsurance, true);
  setRow('row-pension',      tax.pensionAmount,     true);
  setRow('row-student-loan', tax.studentLoan,       true);
  setRow('row-takehome',     tax.netPay,            true);
  setRow('row-commute',      commute.annualCost,    true);
  setRow('row-effective',    effectiveNet,          true);
  setRow('row-remote-equiv', remoteEquiv,           true);

  document.getElementById('row-bonus').style.display = tax.bonusAmount > 0 ? '' : 'none';
  document.getElementById('row-pension').style.display = tax.pensionAmount > 0 ? '' : 'none';
  document.getElementById('row-student-loan').style.display = tax.studentLoan > 0 ? '' : 'none';
  document.getElementById('row-effective').classList.toggle('negative', effectiveNet < 0);
}

// ── Render (compare mode) ─────────────────────────────────────────────────────

function setCmpCell(rowId, colClass, annual, isDeduction) {
  const row = document.getElementById(rowId);
  if (!row) return;
  const cell = row.querySelector(colClass);
  if (!cell) return;
  cell.querySelector('.amount').textContent = (isDeduction ? '−' : '') + fmt(annual);
  cell.querySelector('.monthly').textContent = (isDeduction ? '−' : '') + fmtMo(annual);
}

function setCmpDiff(rowId, diff, sign) {
  const row = document.getElementById(rowId);
  if (!row) return;
  const el = row.querySelector('.diff');
  if (!el) return;
  el.textContent = (diff >= 0 ? '+' : '−') + fmt(Math.abs(diff));
  el.className = 'diff';
  if (sign !== 0) {
    const improvement = sign * diff;
    if (improvement > 0) el.classList.add('positive');
    else if (improvement < 0) el.classList.add('negative');
  }
}

function updateCompareMode(slots) {
  const states  = slots.map(s => readStateForSlot(s));
  const taxes   = states.map(s => calculateTax(s.gross, s.pensionAmount, s.studentLoanPlan, s.hasPostgradLoan, s.bonus, s.pensionScheme, s.isScottish));
  const commutes = states.map((s, i) => calculateCommuteCost(s.mode, s.commuteInputs));
  const effectives = taxes.map((t, i) => t.netPay - commutes[i].annualCost);
  const remoteEquivs = taxes.map((t, i) => findRemoteEquivalentGross(effectives[i], t.pensionAmount, states[i].studentLoanPlan, states[i].hasPostgradLoan, states[i].pensionScheme, states[i].isScottish));

  slots.forEach((s, i) => {
    elFor('commute-days-display', s).textContent = states[i].commuteDays;
  });

  // sign: 1 = positive diff is better; -1 = worse; 0 = neutral (diff column only shown when exactly 2 jobs are visible)
  const rowDefs = [
    { id: 'cmp-gross',        vals: states.map(s => s.gross),            ded: false, sign: 1  },
    { id: 'cmp-bonus',        vals: taxes.map(t => t.bonusAmount),       ded: false, sign: 1  },
    { id: 'cmp-tax',          vals: taxes.map(t => t.incomeTax),         ded: true,  sign: -1 },
    { id: 'cmp-ni',           vals: taxes.map(t => t.nationalInsurance), ded: true,  sign: -1 },
    { id: 'cmp-pension',      vals: taxes.map(t => t.pensionAmount),     ded: true,  sign: 0  },
    { id: 'cmp-student-loan', vals: taxes.map(t => t.studentLoan),       ded: true,  sign: -1 },
    { id: 'cmp-takehome',     vals: taxes.map(t => t.netPay),            ded: false, sign: 1  },
    { id: 'cmp-commute',      vals: commutes.map(c => c.annualCost),     ded: true,  sign: -1 },
    { id: 'cmp-effective',    vals: effectives,                          ded: false, sign: 1  },
    { id: 'cmp-remote-equiv', vals: remoteEquivs,                        ded: false, sign: 0  },
  ];

  rowDefs.forEach(({ id, vals, ded, sign }) => {
    slots.forEach((s, i) => setCmpCell(id, `.col-${s}`, vals[i], ded));
    if (slots.length === 2) setCmpDiff(id, vals[1] - vals[0], sign);
  });

  const showBonus = taxes.some(t => t.bonusAmount > 0);
  document.getElementById('cmp-bonus').style.display = showBonus ? '' : 'none';

  const showPension = taxes.some(t => t.pensionAmount > 0);
  document.getElementById('cmp-pension').style.display = showPension ? '' : 'none';

  const showStudentLoan = taxes.some(t => t.studentLoan > 0);
  document.getElementById('cmp-student-loan').style.display = showStudentLoan ? '' : 'none';
}

// ── Update dispatcher ─────────────────────────────────────────────────────────

function update() {
  syncJobLabels();
  const slots = visibleSlots();
  if (slots.length === 1) {
    updateSingleMode(slots[0]);
  } else {
    updateCompareMode(slots);
  }
  persistState(slots);
  syncCommuteCardHeights(slots);
}

// ── Commute card height sync (compare mode) ─────────────────────────────────────

function commuteCardFor(slot) {
  const cards = colFor(slot)?.querySelectorAll(':scope > .card');
  return cards?.[cards.length - 1];
}

function syncCommuteCardHeights(slots = visibleSlots()) {
  const allCards = ['a', 'b', 'c'].map(commuteCardFor).filter(Boolean);
  allCards.forEach(c => { c.style.minHeight = ''; });

  if (slots.length < 2 || !window.matchMedia('(min-width: 680px)').matches) return;

  const activeCards = slots.map(commuteCardFor).filter(Boolean);
  const tallest = Math.max(...activeCards.map(c => c.offsetHeight));
  activeCards.forEach(c => { c.style.minHeight = `${tallest}px`; });
}

// ── Tabs ──────────────────────────────────────────────────────────────────────

function setActiveTab(slot, mode) {
  const col = colFor(slot);
  col.querySelectorAll('.tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
    btn.setAttribute('aria-selected', String(btn.dataset.mode === mode));
  });
  col.querySelectorAll('.commute-panel').forEach(panel => {
    panel.hidden = panel.dataset.mode !== mode;
  });
}

function activateTab(mode, slot = 'a') {
  setActiveTab(slot, mode);
  update();
}

// ── Train / bus ticket sub-sections ──────────────────────────────────────────

function updateTicketSections(kind, slot = 'a') {
  const type = elFor(`${kind}-type`, slot)?.value || 'season';
  const prefix = slot === 'a' ? '' : `${slot}-`;
  const season = document.getElementById(`${prefix}${kind}-season-section`);
  const daily  = document.getElementById(`${prefix}${kind}-daily-section`);
  if (season) season.hidden = type !== 'season';
  if (daily)  daily.hidden  = type !== 'daily';
}

// ── Job visibility control ────────────────────────────────────────────────────

function refreshJobVisibility() {
  const slots = visibleSlots();
  const main = document.querySelector('main');
  main.classList.toggle('compare-active', slots.length >= 2);
  main.classList.toggle('compare-3', slots.length === 3);

  document.querySelector('.compare-results').hidden = slots.length < 2;
  document.querySelector('.results').hidden = slots.length >= 2;

  document.querySelectorAll('.col-diff').forEach(el => {
    el.style.display = slots.length === 2 ? '' : 'none';
  });

  ['a', 'b', 'c'].forEach(s => {
    const isHidden = !slots.includes(s);
    document.querySelectorAll(`.col-${s}`).forEach(el => {
      el.style.display = isHidden ? 'none' : '';
    });

    const chip = chipFor(s);
    if (!chip) return;
    chip.classList.toggle('is-hidden', isHidden);
    const toggleBtn = chip.querySelector('[data-action="toggle"]');
    if (toggleBtn) {
      toggleBtn.textContent = isHidden ? 'Show' : 'Hide';
      toggleBtn.disabled = !isHidden && slots.length <= 1;
    }
  });
}

// The single place that ever flips a slot's visibility, so the "never hide the
// last visible job" rule and the chip UI can't drift out of sync with it.
function setSlotHidden(slot, hidden) {
  const col = colFor(slot);
  if (hidden && !col.hidden && visibleSlots().length <= 1) return false;
  col.hidden = hidden;
  refreshJobVisibility();
  return true;
}

function toggleJob(slot) {
  if (setSlotHidden(slot, !colFor(slot).hidden)) update();
}

function resetSlotFields(slot) {
  const col = colFor(slot);
  col.querySelectorAll('input, select').forEach(el => {
    if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
    else el.value = el.defaultValue;
  });

  setActiveTab(slot, 'car');
  updateTicketSections('train', slot);
  updateTicketSections('bus', slot);
  updatePensionLabel('percent', slot);
}

function deleteJob(slot) {
  if (!confirm(`Clear all entered data for ${getJobLabel(slot)}? This can't be undone.`)) return;

  resetSlotFields(slot);
  setSlotHidden(slot, true); // no-op if this is the only visible job — stays visible but blank

  update();
}

// ── Persist ───────────────────────────────────────────────────────────────────

function persistState(slots = visibleSlots()) {
  const data = {
    jobLabelA:   document.getElementById('job-label').value,
    gross:       document.getElementById('gross').value,
    bonus:       document.getElementById('bonus').value,
    pensionType: document.querySelector('input[name="pensionType"]:checked')?.value,
    pension:     document.getElementById('pension').value,
    pensionScheme: document.getElementById('pension-scheme').value,
    officeDays:  document.getElementById('office-days').value,
    daysOff:     document.getElementById('days-off').value,
    mode:        colFor('a').querySelector('.tab-btn.active')?.dataset.mode,
    studentLoanPlan: document.getElementById('student-loan-plan').value,
    postgradLoan:    document.getElementById('postgrad-loan').checked,
    isScottish:      document.getElementById('scottish-taxpayer').checked,
    hiddenSlots: ['a', 'b', 'c'].filter(s => !slots.includes(s)),
    jobLabelB:    document.getElementById('b-job-label').value,
    bGross:       document.getElementById('b-gross').value,
    bBonus:       document.getElementById('b-bonus').value,
    bPensionType: document.querySelector('input[name="b-pensionType"]:checked')?.value,
    bPension:     document.getElementById('b-pension').value,
    bPensionScheme: document.getElementById('b-pension-scheme').value,
    bOfficeDays:  document.getElementById('b-office-days').value,
    bDaysOff:     document.getElementById('b-days-off').value,
    bMode:        colFor('b').querySelector('.tab-btn.active')?.dataset.mode,
    bStudentLoanPlan: document.getElementById('b-student-loan-plan').value,
    bPostgradLoan:    document.getElementById('b-postgrad-loan').checked,
    bIsScottish:      document.getElementById('b-scottish-taxpayer').checked,
    jobLabelC:    document.getElementById('c-job-label').value,
    cGross:       document.getElementById('c-gross').value,
    cBonus:       document.getElementById('c-bonus').value,
    cPensionType: document.querySelector('input[name="c-pensionType"]:checked')?.value,
    cPension:     document.getElementById('c-pension').value,
    cPensionScheme: document.getElementById('c-pension-scheme').value,
    cOfficeDays:  document.getElementById('c-office-days').value,
    cDaysOff:     document.getElementById('c-days-off').value,
    cMode:        colFor('c').querySelector('.tab-btn.active')?.dataset.mode,
    cStudentLoanPlan: document.getElementById('c-student-loan-plan').value,
    cPostgradLoan:    document.getElementById('c-postgrad-loan').checked,
    cIsScottish:      document.getElementById('c-scottish-taxpayer').checked,
    panels: {},
  };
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
  if (data.jobLabelA) document.getElementById('job-label').value = data.jobLabelA;
  if (data.gross)  document.getElementById('gross').value = data.gross;
  if (data.bonus)  document.getElementById('bonus').value = data.bonus;
  if (data.pensionType) {
    const r = document.querySelector(`input[name="pensionType"][value="${data.pensionType}"]`);
    if (r) r.checked = true;
    updatePensionLabel(data.pensionType, 'a');
  }
  if (data.pension)    document.getElementById('pension').value = data.pension;
  if (data.pensionScheme) document.getElementById('pension-scheme').value = data.pensionScheme;
  if (data.officeDays) document.getElementById('office-days').value = data.officeDays;
  if (data.daysOff)    document.getElementById('days-off').value = data.daysOff;
  if (data.studentLoanPlan) document.getElementById('student-loan-plan').value = data.studentLoanPlan;
  if (data.postgradLoan)    document.getElementById('postgrad-loan').checked = true;
  if (data.isScottish)      document.getElementById('scottish-taxpayer').checked = true;

  // Slot B
  if (data.jobLabelB) document.getElementById('b-job-label').value = data.jobLabelB;
  if (data.bGross)  document.getElementById('b-gross').value = data.bGross;
  if (data.bBonus)  document.getElementById('b-bonus').value = data.bBonus;
  if (data.bPensionType) {
    const r = document.querySelector(`input[name="b-pensionType"][value="${data.bPensionType}"]`);
    if (r) r.checked = true;
    updatePensionLabel(data.bPensionType, 'b');
  }
  if (data.bPension)    document.getElementById('b-pension').value = data.bPension;
  if (data.bPensionScheme) document.getElementById('b-pension-scheme').value = data.bPensionScheme;
  if (data.bOfficeDays) document.getElementById('b-office-days').value = data.bOfficeDays;
  if (data.bDaysOff)    document.getElementById('b-days-off').value = data.bDaysOff;
  if (data.bStudentLoanPlan) document.getElementById('b-student-loan-plan').value = data.bStudentLoanPlan;
  if (data.bPostgradLoan)    document.getElementById('b-postgrad-loan').checked = true;
  if (data.bIsScottish)      document.getElementById('b-scottish-taxpayer').checked = true;

  // Slot C
  if (data.jobLabelC) document.getElementById('c-job-label').value = data.jobLabelC;
  if (data.cGross)  document.getElementById('c-gross').value = data.cGross;
  if (data.cBonus)  document.getElementById('c-bonus').value = data.cBonus;
  if (data.cPensionType) {
    const r = document.querySelector(`input[name="c-pensionType"][value="${data.cPensionType}"]`);
    if (r) r.checked = true;
    updatePensionLabel(data.cPensionType, 'c');
  }
  if (data.cPension)    document.getElementById('c-pension').value = data.cPension;
  if (data.cPensionScheme) document.getElementById('c-pension-scheme').value = data.cPensionScheme;
  if (data.cOfficeDays) document.getElementById('c-office-days').value = data.cOfficeDays;
  if (data.cDaysOff)    document.getElementById('c-days-off').value = data.cDaysOff;
  if (data.cStudentLoanPlan) document.getElementById('c-student-loan-plan').value = data.cStudentLoanPlan;
  if (data.cPostgradLoan)    document.getElementById('c-postgrad-loan').checked = true;
  if (data.cIsScottish)      document.getElementById('c-scottish-taxpayer').checked = true;

  // Panel inputs (all slots — IDs are unique across slots)
  if (data.panels) {
    Object.values(data.panels).forEach(fields => {
      Object.entries(fields).forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
      });
    });
  }

  updateTicketSections('train', 'a');
  updateTicketSections('train', 'b');
  updateTicketSections('train', 'c');
  updateTicketSections('bus', 'a');
  updateTicketSections('bus', 'b');
  updateTicketSections('bus', 'c');

  // Restore which jobs are hidden (backward-compat: derive from legacy jobCount/compareMode,
  // which always made the leading N slots visible)
  if (Array.isArray(data.hiddenSlots)) {
    ['a', 'b', 'c'].forEach(s => { colFor(s).hidden = data.hiddenSlots.includes(s); });
  } else {
    const legacyCount = data.jobCount ?? (data.compareMode ? 2 : 1);
    colFor('a').hidden = false;
    colFor('b').hidden = legacyCount < 2;
    colFor('c').hidden = legacyCount < 3;
  }

  if (data.cMode) activateTab(data.cMode, 'c');
  if (data.bMode) activateTab(data.bMode, 'b');
  if (data.mode)  activateTab(data.mode,  'a');
}

function updatePensionLabel(type, slot = 'a') {
  const el = elFor('pension-label-unit', slot);
  if (el) el.textContent = type === 'percent' ? '%' : '£';
}

// ── Theme ─────────────────────────────────────────────────────────────────────

function getPreferredTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch (_) {}
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.getElementById('theme-toggle')?.setAttribute('aria-pressed', String(theme === 'dark'));
}

function initTheme() {
  applyTheme(getPreferredTheme());
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
  });
}

// ── Init ──────────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  initTheme();

  // Tab clicks
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const slot = btn.closest('.job-col')?.dataset.slot || 'a';
      activateTab(btn.dataset.mode, slot);
    });
  });

  // Pension type toggles (matches pensionType, b-pensionType, c-pensionType)
  document.querySelectorAll('[name$="pensionType"]').forEach(radio => {
    radio.addEventListener('change', () => {
      const slot = radio.name === 'pensionType' ? 'a' : radio.name.slice(0, 1);
      updatePensionLabel(radio.value, slot);
      update();
    });
  });

  // Job management bar (show/hide / delete)
  document.querySelector('.job-bar').addEventListener('click', e => {
    const btn = e.target.closest('.job-chip-action');
    if (!btn) return;
    if (btn.dataset.action === 'toggle') toggleJob(btn.dataset.slot);
    else if (btn.dataset.action === 'delete') deleteJob(btn.dataset.slot);
  });

  // All other inputs (delegated)
  document.addEventListener('input', e => {
    const inA = e.target.closest('#salary-section, #working-pattern, .job-col[data-slot="a"] .commute-panel') || e.target.id === 'job-label';
    const inB = e.target.closest('#b-salary-section, #b-working-pattern, .job-col[data-slot="b"] .commute-panel') || e.target.id === 'b-job-label';
    const inC = e.target.closest('#c-salary-section, #c-working-pattern, .job-col[data-slot="c"] .commute-panel') || e.target.id === 'c-job-label';
    if (inA || inB || inC) {
      if (e.target.id === 'train-type')   updateTicketSections('train', 'a');
      if (e.target.id === 'b-train-type') updateTicketSections('train', 'b');
      if (e.target.id === 'c-train-type') updateTicketSections('train', 'c');
      if (e.target.id === 'bus-type')     updateTicketSections('bus', 'a');
      if (e.target.id === 'b-bus-type')   updateTicketSections('bus', 'b');
      if (e.target.id === 'c-bus-type')   updateTicketSections('bus', 'c');
      update();
    }
  });

  window.addEventListener('resize', syncCommuteCardHeights);

  restoreState();
  refreshJobVisibility();
  update();
});
