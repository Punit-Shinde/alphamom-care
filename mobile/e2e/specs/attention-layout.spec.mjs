import { test, expect } from '@playwright/test';
import { register, loadDemoData, goTab } from '../lib/qa.mjs';

test('Needs attention cards keep their height and gutter across pages', async ({ page }) => {
  await register(page);
  await loadDemoData(page);
  await goTab(page, 'Home');
  const pages = page.getByTestId('attention-page');
  await expect(pages.nth(1)).toBeAttached();
  for (const width of [360, 412]) {
    await page.setViewportSize({ width, height: 915 });
    await expect.poll(() => pages.evaluateAll(nodes => {
      const cards = nodes.map(node => node.firstElementChild.getBoundingClientRect());
      return nodes[0].offsetWidth === nodes[0].parentElement.clientWidth && cards.length > 1 && cards.every((card, i) =>
        card.height > 0 && Math.abs(card.height - cards[0].height) < 1 &&
        (!i || Math.abs(card.left - cards[i - 1].right - 12) < 1));
    })).toBe(true);
  }
});
