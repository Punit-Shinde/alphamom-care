import type { EngineLike } from '../ai/model/modelManager';
import { devConsumeLoadFailure } from './aiDebug';
import { DEV_TOOLS_ALLOWED } from './flags';

/**
 * Wraps the model engine so the tester tools can make the next load throw ("Simulate model
 * failed to load"). Store builds get the engine back untouched.
 */
export function withDevLoadFault<E extends EngineLike>(engine: E | null): EngineLike | null {
  if (!engine || !DEV_TOOLS_ALLOWED) return engine;
  return {
    sha256File: (path) => engine.sha256File(path),
    initializeEngine: async (o) => {
      if (devConsumeLoadFailure()) throw new Error('Simulated load failure (dev tools)');
      return engine.initializeEngine(o);
    },
    isEngineReady: () => engine.isEngineReady(),
    releaseEngine: () => engine.releaseEngine(),
  };
}
