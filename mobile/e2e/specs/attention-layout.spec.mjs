import { test, expect } from '@playwright/test';
import { register, loadDemoData, goTab } from '../lib/qa.mjs';

test('Hero shares one track for journey and attention slides and opens the attention list', async ({ page }) => {
  await register(page);
  const journey = page.getByTestId('journey-page');
  await expect(journey).toContainText('Fertility Estimate');
  await expect(journey.getByTestId('hero-owner')).toHaveText('Asha Test');
  await expect(journey.getByTestId('hero-link')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.getByTestId('journey-page').getByText('View Details', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your Cycle Overview' })).toBeVisible();
  await goTab(page, 'Home');
  await loadDemoData(page);
  await goTab(page, 'Home');
  const pages = page.getByTestId('journey-page').or(page.getByTestId('attention-page'));
  await expect(pages.first()).toHaveAttribute('data-testid', 'journey-page');
  await expect(pages.first().getByRole('button', { name: /View Details/ })).toBeVisible();
  await expect(pages.nth(1)).toBeAttached();
  for (const slide of await pages.all()) {
    const header = slide.getByTestId('hero-header');
    await expect(header).not.toContainText('See all');
    await expect(header.getByTestId('hero-owner').first()).toHaveText(/\S/);
    await expect(header).not.toContainText(/\((Mother|Child)\)/);
  }
  for (const width of [360, 412]) {
    await page.setViewportSize({ width, height: 915 });
    await expect.poll(() => pages.evaluateAll(nodes => {
      const cards = nodes.map(node => node.firstElementChild.getBoundingClientRect());
      const links = nodes.flatMap(node => [...node.querySelectorAll('[data-testid="hero-link"]')]);
      const aligned = links.every(link => {
        const rect = link.getBoundingClientRect();
        return rect.height >= 46 && Math.abs(rect.bottom - cards[0].bottom + 17) < 2 &&
          getComputedStyle(link).backgroundColor === 'rgb(255, 255, 255)';
      });
      const namesOnRight = nodes.every(node => {
        const header = node.querySelector('[data-testid="hero-header"]');
        const right = header.getBoundingClientRect().right;
        return [...header.querySelectorAll('[data-testid="hero-owner"]')].every(owner =>
          Math.abs(right - owner.getBoundingClientRect().right) < 2);
      });
      return namesOnRight && aligned && nodes[0].offsetWidth === nodes[0].parentElement.clientWidth && cards.length > 1 && cards.every((card, i) =>
        nodes[i].scrollWidth <= nodes[i].clientWidth + 1 &&
        card.height > 0 && Math.abs(card.height - cards[0].height) < 1 &&
        (!i || Math.abs(card.left - cards[i - 1].right - 12) < 1));
    })).toBe(true);
  }
  await page.getByRole('button', { name: /^2 \/ \d+$/ }).click();
  const first = page.getByTestId('attention-page').first();
  await expect(first).toBeInViewport({ ratio: 0.9 });
  await first.getByTestId('attention-see-all').click();
  await expect(page.getByText('Open Meds & Care tab \u203a', { exact: true }).first()).toBeVisible();
});
