// Imported first by index.ts: the fake clock must be in place before any module reads the date.
import { installClockShim } from './clock';

installClockShim();
