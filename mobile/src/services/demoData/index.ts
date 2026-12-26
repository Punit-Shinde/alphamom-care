import { apiRequest } from '../../api/client';
import { makeDemoCtx } from './ctx';
import { loadFullDemo } from './full';
import { loadScenarioDemo, type DemoScenario } from './scenarios';

export { DEMO_SCENARIOS, scenarioTakesChildren, type DemoScenario } from './scenarios';

/**
 * Fills the signed-in account with sample data, dated around today, through the normal API so it
 * works the same in offline and server mode. 'full' adds every kind of record and keeps her phase;
 * the others add one module's full story and switch her phase to it. Each call adds a new set.
 * Returns the account's user afterwards.
 */
export async function loadDemoData(
  onProgress?: (step: string) => void,
  scenario: DemoScenario = 'full',
  withChildren = false
): Promise<any> {
  const ctx = makeDemoCtx(onProgress);
  let user: any;
  if (scenario === 'full') await loadFullDemo(ctx);
  else user = await loadScenarioDemo(ctx, scenario, withChildren);
  // Builds the reminder notifications for everything above
  await apiRequest('/notifications/tick', { method: 'POST', body: {} });
  ctx.step('Done');
  if (!user) user = (await apiRequest<{ user: any }>('/account/profile')).user;
  return user;
}
