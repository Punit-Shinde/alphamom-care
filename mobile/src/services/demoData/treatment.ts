import { apiRequest } from '../../api/client';
import type { DemoCtx } from './ctx';

const CLINIC = 'Nova IVF Fertility, Pune';
const DOCTOR = 'Dr. Kavita Deshmukh';

/**
 * A finished fresh IVF cycle with a negative result, for her treatment history. `result` is free
 * text only in the full set, which keeps its older data as the browser tests expect it.
 */
export async function addIvfFailedCycle(ctx: DemoCtx, result = 'Negative'): Promise<void> {
  const { d } = ctx;
  await apiRequest('/ivf', {
    method: 'POST',
    body: {
      startDate: d(-160),
      clinicName: CLINIC,
      doctorName: DOCTOR,
      stimulationStartDate: d(-158),
      stimulationPhaseNotes: 'Gonal-F 225 IU daily',
      follicleRecords: [
        { date: d(-152), summary: '8 follicles, lead 14 mm', count: '8' },
        { date: d(-149), summary: '10 follicles, lead 18 mm', count: '10' },
      ],
      ultrasoundBloodRecords: [{ date: d(-149), type: 'E2', result: '1850 pg/ml' }],
      eggRetrievalDate: d(-146),
      eggsRetrieved: 11,
      fertilizationUpdates: '8 fertilised normally (2PN)',
      embryoDevelopment: [
        { day: 'Day 3', count: '6', grade: '8-cell A' },
        { day: 'Day 5', count: '4', grade: '4AA, 4AB', notes: '3 frozen' },
      ],
      embryosFrozen: 3,
      freezingDetails: 'Vitrified on day 5, straw IDs NV-221 to NV-223',
      transferType: 'fresh',
      embryoAge: 'day5',
      embryoTransferDate: d(-141),
      embryoTransferDetails: 'Single 4AA blastocyst transferred',
      betaHcgDate: d(-130),
      betaHcgResult: result,
      status: 'completed',
    },
  });
}

/**
 * A frozen transfer 80 days ago with a positive Beta-hCG: the app starts an IVF pregnancy from it.
 * Only an exact 'Positive' does that: the full set passes free text, so its cycle stays open.
 */
export async function addIvfPositiveCycle(ctx: DemoCtx, result = 'Positive'): Promise<void> {
  const { d } = ctx;
  await apiRequest('/ivf', {
    method: 'POST',
    body: {
      startDate: d(-95),
      clinicName: CLINIC,
      doctorName: DOCTOR,
      stimulationPhaseNotes: 'Frozen embryo cycle with estradiol priming',
      follicleRecords: [],
      ultrasoundBloodRecords: [{ date: d(-84), type: 'Endometrium', result: '9.2 mm trilaminar' }],
      embryoDevelopment: [],
      transferType: 'frozen',
      embryoAge: 'day5',
      embryoTransferDate: d(-80),
      embryoTransferDetails: 'Thawed 4AB blastocyst, 100% survival. Beta-hCG 412 mIU/ml',
      betaHcgDate: d(-69),
      betaHcgResult: result,
      status: 'active',
    },
  });
}

/** A fresh IVF cycle in its two-week wait: stimulation, retrieval and transfer done, Beta-hCG due. */
export async function addIvfCycleInProgress(ctx: DemoCtx): Promise<void> {
  const { d } = ctx;
  await apiRequest('/ivf', {
    method: 'POST',
    body: {
      startDate: d(-16),
      clinicName: CLINIC,
      doctorName: DOCTOR,
      stimulationStartDate: d(-15),
      stimulationPhaseNotes: 'Antagonist protocol, Gonal-F 200 IU and Cetrotide from day 6',
      follicleRecords: [
        { date: d(-11), summary: '9 follicles, lead 13 mm', count: '9' },
        { date: d(-8), summary: '11 follicles, lead 17 mm', count: '11' },
        { date: d(-6), summary: '12 follicles, lead 19 mm', count: '12' },
      ],
      ultrasoundBloodRecords: [
        { date: d(-8), type: 'E2', result: '1620 pg/ml' },
        { date: d(-6), type: 'Endometrium', result: '10.1 mm trilaminar' },
      ],
      eggRetrievalDate: d(-4),
      eggsRetrieved: 12,
      fertilizationUpdates: '9 fertilised normally (2PN)',
      embryoDevelopment: [
        { day: 'Day 3', count: '7', grade: '8-cell A' },
        { day: 'Day 5', count: '4', grade: '4AA, 4AB, 3BB', notes: '3 frozen' },
      ],
      embryosFrozen: 3,
      freezingDetails: 'Vitrified on day 5',
      transferType: 'fresh',
      embryoAge: 'day5',
      embryoTransferDate: d(1),
      embryoTransferDetails: 'Single 4AA blastocyst planned',
      status: 'active',
    },
  });
}

/** A finished IUI cycle with a negative test, for her treatment history. */
export async function addIuiFailedCycle(ctx: DemoCtx): Promise<void> {
  const { d } = ctx;
  await apiRequest('/iui', {
    method: 'POST',
    body: {
      startDate: d(-210),
      clinicName: CLINIC,
      doctorName: DOCTOR,
      follicleMonitoring: [{ date: d(-200), details: 'Right ovary 19 mm' }],
      ovulationMonitoring: [{ date: d(-198), details: 'LH surge detected' }],
      triggerInjectionDate: d(-198),
      triggerInjectionTime: '22:00',
      iuiProcedureDate: d(-196),
      pregnancyTestResult: 'Negative',
      status: 'completed',
    },
  });
}

/** An IUI cycle under way: follicle scan done, trigger in 2 days and the IUI in 4. */
export async function addIuiCycleInProgress(ctx: DemoCtx): Promise<void> {
  const { d } = ctx;
  await apiRequest('/iui', {
    method: 'POST',
    body: {
      startDate: d(-6),
      clinicName: CLINIC,
      doctorName: DOCTOR,
      follicleMonitoring: [
        { date: d(-3), details: 'Left ovary 12 mm' },
        { date: d(-1), details: 'Left ovary 15 mm, endometrium 8 mm' },
      ],
      ovulationMonitoring: [],
      triggerInjectionDate: d(2),
      triggerInjectionTime: '21:30',
      iuiProcedureDate: d(4),
      pregnancyTestResult: '',
      status: 'active',
    },
  });
}

/** An IUI 60 days ago with a positive test: the app starts an IUI pregnancy from it. */
export async function addIuiPositiveCycle(ctx: DemoCtx): Promise<void> {
  const { d } = ctx;
  await apiRequest('/iui', {
    method: 'POST',
    body: {
      startDate: d(-72),
      clinicName: CLINIC,
      doctorName: DOCTOR,
      follicleMonitoring: [{ date: d(-64), details: 'Right ovary 18 mm' }],
      ovulationMonitoring: [{ date: d(-62), details: 'LH surge detected' }],
      triggerInjectionDate: d(-62),
      triggerInjectionTime: '22:00',
      iuiProcedureDate: d(-60),
      pregnancyTestDate: d(-46),
      pregnancyTestResult: 'Positive',
      status: 'active',
    },
  });
}
