import { test, expect } from '@playwright/test';
import { register, goTab, tap, fill, acceptTerms, completeOnboarding } from '../lib/qa.mjs';

test('tab navigation, logout and account switching', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await register(page, { name: 'First Tester', mobile: '9123456780' });
  await tap(page, 'My Notes');
  await tap(page, '+ Add Note');
  await tap(page, 'Save');
  await expect(page.getByText('Please enter note details.')).toBeVisible();
  await fill(page, 'Note Details *', 'Private test note');
  await tap(page, 'Save');
  await expect(page.getByText('Private test note', { exact: true })).toBeVisible();
  await page.getByLabel('Back', { exact: true }).last().click();
  for (const tab of ['Periods', 'Children', 'Meds & Care', 'Home', 'Account']) {
    await goTab(page, tab);
    await expect(page.getByText('Retry', { exact: true })).toHaveCount(0);
  }
  await expect(page.getByText('First Tester', { exact: true }).first()).toBeVisible();
  await tap(page, 'Logout');
  await expect(page.getByText('Get Started', { exact: true })).toBeVisible();
  // Stay in the same JS runtime so a stale in-memory store would be visible.
  await tap(page, 'Get Started');
  await fill(page, 'Full Name *', 'Second Tester');
  await fill(page, 'Mobile Number (India +91) *', '9123456781');
  await tap(page, 'Continue');
  await acceptTerms(page);
  await completeOnboarding(page);
  await tap(page, 'My Notes');
  await expect(page.getByText('No records added yet.')).toBeVisible();
  await expect(page.getByText('Private test note', { exact: true })).toHaveCount(0);
  await page.getByLabel('Back', { exact: true }).last().click();
  await goTab(page, 'Account');
  await expect(page.getByText('Second Tester', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('First Tester', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('failed notes read offers retry before showing the empty state', async ({ page }) => {
  await register(page);
  await page.evaluate(() => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'alphamom_offline_db_v1' && window.failReads) throw new Error('Simulated read failure');
      return read.call(this, key);
    };
    window.failReads = true;
  });
  await tap(page, 'My Notes');
  await expect(page.getByText('Retry', { exact: true })).toBeVisible();
  await expect(page.getByText('No records added yet.')).toHaveCount(0);
  await page.evaluate(() => { window.failReads = false; });
  await tap(page, 'Retry');
  await expect(page.getByText('No records added yet.')).toBeVisible();
});
