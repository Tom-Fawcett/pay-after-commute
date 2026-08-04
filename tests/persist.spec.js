import { test, expect } from '@playwright/test';

// Custom-styled radio inputs aren't "visible" to Playwright's actionability
// checks, so drive them with a raw click event (still triggers the browser's
// native check + change behaviour) instead of .check()/.click().
async function setPensionType(page, slot, value) {
  const name = slot === 'a' ? 'pensionType' : `${slot}-pensionType`;
  await page.locator(`input[name="${name}"][value="${value}"]`).dispatchEvent('click');
}

async function toggleJob(page, slot) {
  await page.locator(`.job-chip[data-slot="${slot}"] [data-action="toggle"]`).click();
}

async function deleteJob(page, slot) {
  page.once('dialog', dialog => dialog.accept());
  await page.locator(`.job-chip[data-slot="${slot}"] [data-action="delete"]`).click();
}

test.describe('localStorage persistence', () => {
  test('round-trips job A/B/C fields, commute mode, and which jobs are visible across a reload', async ({ page }) => {
    await page.goto('/');

    // Job A — car mode
    await page.fill('#job-label', 'Acme Corp');
    await page.fill('#gross', '42000');
    await page.fill('#bonus', '3000');
    await page.check('#scottish-taxpayer');
    await setPensionType(page, 'a', 'fixed');
    await page.fill('#pension', '250');
    await page.selectOption('#pension-scheme', 'net-pay');
    await page.selectOption('#student-loan-plan', 'plan2');
    await page.check('#postgrad-loan');
    await page.fill('#office-days', '4');
    await page.fill('#days-off', '40');
    await page.fill('#car-miles', '15');
    await page.fill('#car-mpg', '45');
    await page.fill('#car-fuel', '145');
    await page.fill('#car-parking', '2.5');

    // Show Job B and Job C
    await toggleJob(page, 'b');
    await toggleJob(page, 'c');

    // Job B — train mode, daily ticket
    await page.fill('#b-job-label', 'Beta Ltd');
    await page.fill('#b-gross', '55000');
    await page.fill('#b-office-days', '3');
    await page.fill('#b-days-off', '25');
    await page.selectOption('#b-student-loan-plan', 'plan1');
    await page.locator('.job-col[data-slot="b"] .tab-btn[data-mode="train"]').click();
    await page.selectOption('#b-train-type', 'daily');
    await page.fill('#b-train-daily-cost', '9.5');

    // Job C — bus mode, season ticket
    await page.fill('#c-job-label', 'Gamma Inc');
    await page.fill('#c-gross', '30000');
    await page.fill('#c-bonus', '1000');
    await page.check('#c-scottish-taxpayer');
    await setPensionType(page, 'c', 'fixed');
    await page.fill('#c-pension', '100');
    await page.selectOption('#c-pension-scheme', 'relief-at-source');
    await page.selectOption('#c-student-loan-plan', 'plan4');
    await page.check('#c-postgrad-loan');
    await page.fill('#c-office-days', '5');
    await page.fill('#c-days-off', '20');
    await page.locator('.job-col[data-slot="c"] .tab-btn[data-mode="bus"]').click();
    await page.selectOption('#c-bus-type', 'season');
    await page.fill('#c-bus-cost', '800');
    await page.selectOption('#c-bus-period', 'annual');

    await page.reload();

    // Visibility restored
    await expect(page.locator('.job-col[data-slot="b"]')).not.toBeHidden();
    await expect(page.locator('.job-col[data-slot="c"]')).not.toBeHidden();
    await expect(page.locator('.job-chip[data-slot="a"] [data-action="toggle"]')).toHaveText('Hide');
    await expect(page.locator('.job-chip[data-slot="b"] [data-action="toggle"]')).toHaveText('Hide');
    await expect(page.locator('.job-chip[data-slot="c"] [data-action="toggle"]')).toHaveText('Hide');

    // Job A
    await expect(page.locator('#job-label')).toHaveValue('Acme Corp');
    await expect(page.locator('#gross')).toHaveValue('42000');
    await expect(page.locator('#bonus')).toHaveValue('3000');
    await expect(page.locator('#scottish-taxpayer')).toBeChecked();
    await expect(page.locator('input[name="pensionType"][value="fixed"]')).toBeChecked();
    await expect(page.locator('#pension')).toHaveValue('250');
    await expect(page.locator('#pension-scheme')).toHaveValue('net-pay');
    await expect(page.locator('#student-loan-plan')).toHaveValue('plan2');
    await expect(page.locator('#postgrad-loan')).toBeChecked();
    await expect(page.locator('#office-days')).toHaveValue('4');
    await expect(page.locator('#days-off')).toHaveValue('40');
    await expect(page.locator('.job-col[data-slot="a"] .tab-btn.active')).toHaveAttribute('data-mode', 'car');
    await expect(page.locator('#car-miles')).toHaveValue('15');
    await expect(page.locator('#car-mpg')).toHaveValue('45');
    await expect(page.locator('#car-fuel')).toHaveValue('145');
    await expect(page.locator('#car-parking')).toHaveValue('2.5');

    // Job B
    await expect(page.locator('#b-job-label')).toHaveValue('Beta Ltd');
    await expect(page.locator('#b-gross')).toHaveValue('55000');
    await expect(page.locator('#b-office-days')).toHaveValue('3');
    await expect(page.locator('#b-days-off')).toHaveValue('25');
    await expect(page.locator('#b-student-loan-plan')).toHaveValue('plan1');
    await expect(page.locator('.job-col[data-slot="b"] .tab-btn.active')).toHaveAttribute('data-mode', 'train');
    await expect(page.locator('#b-train-type')).toHaveValue('daily');
    await expect(page.locator('#b-train-daily-cost')).toHaveValue('9.5');

    // Job C
    await expect(page.locator('#c-job-label')).toHaveValue('Gamma Inc');
    await expect(page.locator('#c-gross')).toHaveValue('30000');
    await expect(page.locator('#c-bonus')).toHaveValue('1000');
    await expect(page.locator('#c-scottish-taxpayer')).toBeChecked();
    await expect(page.locator('input[name="c-pensionType"][value="fixed"]')).toBeChecked();
    await expect(page.locator('#c-pension')).toHaveValue('100');
    await expect(page.locator('#c-pension-scheme')).toHaveValue('relief-at-source');
    await expect(page.locator('#c-student-loan-plan')).toHaveValue('plan4');
    await expect(page.locator('#c-postgrad-loan')).toBeChecked();
    await expect(page.locator('#c-office-days')).toHaveValue('5');
    await expect(page.locator('#c-days-off')).toHaveValue('20');
    await expect(page.locator('.job-col[data-slot="c"] .tab-btn.active')).toHaveAttribute('data-mode', 'bus');
    await expect(page.locator('#c-bus-type')).toHaveValue('season');
    await expect(page.locator('#c-bus-cost')).toHaveValue('800');
    await expect(page.locator('#c-bus-period')).toHaveValue('annual');
  });

  test('falls back to A+B visible for legacy data using compareMode instead of jobCount', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('commute-calc-state', JSON.stringify({
        gross: '40000',
        mode: 'car',
        compareMode: true,
      }));
    });
    await page.reload();

    await expect(page.locator('.job-col[data-slot="b"]')).not.toBeHidden();
    await expect(page.locator('.job-col[data-slot="c"]')).toBeHidden();
    await expect(page.locator('#gross')).toHaveValue('40000');
  });

  test('legacy saved data with jobCount but no hiddenSlots restores all jobs visible', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('commute-calc-state', JSON.stringify({
        gross: '40000',
        mode: 'car',
        jobCount: 3,
      }));
    });
    await page.reload();

    await expect(page.locator('.job-col[data-slot="a"]')).not.toBeHidden();
    await expect(page.locator('.job-col[data-slot="b"]')).not.toBeHidden();
    await expect(page.locator('.job-col[data-slot="c"]')).not.toBeHidden();
    await expect(page.locator('.compare-table th.col-a')).not.toBeHidden();
    await expect(page.locator('.compare-table th.col-b')).not.toBeHidden();
    await expect(page.locator('.compare-table th.col-c')).not.toBeHidden();
  });

  test('defaults sensibly with no saved state', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    await expect(page.locator('.job-col[data-slot="b"]')).toBeHidden();
    await expect(page.locator('.job-col[data-slot="c"]')).toBeHidden();
    await expect(page.locator('.job-chip[data-slot="a"]')).not.toHaveClass(/is-hidden/);
    await expect(page.locator('.job-chip[data-slot="b"]')).toHaveClass(/is-hidden/);
    await expect(page.locator('.job-chip[data-slot="b"] [data-action="toggle"]')).toHaveText('Show');
    await expect(page.locator('#office-days')).toHaveValue('5');
    await expect(page.locator('#days-off')).toHaveValue('33');
    await expect(page.locator('input[name="pensionType"][value="percent"]')).toBeChecked();
    await expect(page.locator('#pension-scheme')).toHaveValue('salary-sacrifice');
    await expect(page.locator('#student-loan-plan')).toHaveValue('none');
    await expect(page.locator('#postgrad-loan')).not.toBeChecked();
    await expect(page.locator('#scottish-taxpayer')).not.toBeChecked();
  });

  test('the only visible job cannot be hidden', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.job-chip[data-slot="a"] [data-action="toggle"]')).toBeDisabled();
  });

  test('hiding a job removes it from inputs and comparison, and persists across a reload; its chip stays visible and toggles back', async ({ page }) => {
    await page.goto('/');
    await toggleJob(page, 'b');
    await toggleJob(page, 'c');

    await toggleJob(page, 'a');

    await expect(page.locator('.job-chip[data-slot="a"]')).not.toBeHidden();
    await expect(page.locator('.job-chip[data-slot="a"]')).toHaveClass(/is-hidden/);
    await expect(page.locator('.job-chip[data-slot="a"] [data-action="toggle"]')).toHaveText('Show');
    await expect(page.locator('.job-col[data-slot="a"]')).toBeHidden();
    await expect(page.locator('.compare-table th.col-a')).toBeHidden();
    await expect(page.locator('.compare-table th.col-b')).not.toBeHidden();
    await expect(page.locator('.compare-table th.col-c')).not.toBeHidden();
    await expect(page.locator('.compare-table th.col-diff')).not.toBeHidden();

    await page.reload();

    await expect(page.locator('.job-chip[data-slot="a"]')).not.toBeHidden();
    await expect(page.locator('.job-chip[data-slot="a"] [data-action="toggle"]')).toHaveText('Show');
    await expect(page.locator('.job-col[data-slot="a"]')).toBeHidden();
    await expect(page.locator('.compare-table th.col-a')).toBeHidden();

    // Bring it straight back from its own chip — no "Add job" button involved
    await toggleJob(page, 'a');
    await expect(page.locator('.job-chip[data-slot="a"] [data-action="toggle"]')).toHaveText('Hide');
    await expect(page.locator('.job-col[data-slot="a"]')).not.toBeHidden();
    await expect(page.locator('.compare-table th.col-a')).not.toBeHidden();
  });

  test('showing a specific hidden job does not depend on slot order', async ({ page }) => {
    await page.goto('/');
    // Both B and C are hidden by default; show C directly without touching B first.
    await toggleJob(page, 'c');

    await expect(page.locator('.job-col[data-slot="c"]')).not.toBeHidden();
    await expect(page.locator('.job-col[data-slot="b"]')).toBeHidden();
    await expect(page.locator('.job-chip[data-slot="b"] [data-action="toggle"]')).toHaveText('Show');
    await expect(page.locator('.job-chip[data-slot="c"] [data-action="toggle"]')).toHaveText('Hide');
  });

  test('deleting a job resets its fields and hides it, persisting across a reload', async ({ page }) => {
    await page.goto('/');
    await toggleJob(page, 'b');

    await page.fill('#b-job-label', 'Beta Ltd');
    await page.fill('#b-gross', '55000');
    await page.fill('#b-office-days', '3');
    await page.fill('#b-days-off', '25');
    await page.locator('.job-col[data-slot="b"] .tab-btn[data-mode="train"]').click();

    await deleteJob(page, 'b');

    await expect(page.locator('.job-chip[data-slot="b"]')).not.toBeHidden();
    await expect(page.locator('.job-chip[data-slot="b"] [data-action="toggle"]')).toHaveText('Show');
    await expect(page.locator('.job-col[data-slot="b"]')).toBeHidden();
    await expect(page.locator('#b-job-label')).toHaveValue('');
    await expect(page.locator('#b-gross')).toHaveValue('35000');
    await expect(page.locator('#b-office-days')).toHaveValue('5');
    await expect(page.locator('#b-days-off')).toHaveValue('33');
    await expect(page.locator('.job-col[data-slot="b"] .tab-btn.active')).toHaveAttribute('data-mode', 'car');

    await page.reload();

    await expect(page.locator('.job-chip[data-slot="b"] [data-action="toggle"]')).toHaveText('Show');
    await expect(page.locator('.job-col[data-slot="b"]')).toBeHidden();
    await expect(page.locator('#b-job-label')).toHaveValue('');
    await expect(page.locator('#b-gross')).toHaveValue('35000');
  });

  test('deleting the only visible job clears its fields but keeps it visible', async ({ page }) => {
    await page.goto('/');
    await page.fill('#gross', '99000');

    await deleteJob(page, 'a');

    await expect(page.locator('.job-chip[data-slot="a"]')).not.toHaveClass(/is-hidden/);
    await expect(page.locator('.job-col[data-slot="a"]')).not.toBeHidden();
    await expect(page.locator('#gross')).toHaveValue('35000');
  });
});
