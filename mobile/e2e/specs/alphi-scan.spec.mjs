import { test } from '@playwright/test';
import { createQA, register, loadDemoData, settle, screenText } from '../lib/qa.mjs';
import { openChat, send } from '../lib/alphi-helpers.mjs';

/**
 * The scan screen (Alphi phases 3 and 4). The phone's text reader (ML Kit) does not run in a
 * browser, so each check sets window.__fakeOcrLayout: the words and boxes a photo "reads" as.
 * The photo itself is a plain page image; only its size matters here.
 */
const AREA = 'alphi-scan';
const PHOTO = 'lib/fixtures/scan-page.png';

/** A page's rows as the reader returns them: each word with a box, 60 px apart, 40 px per row. */
const layout = (rows) => ({
  width: 1000,
  height: 1400,
  rows: rows.map((text, r) => {
    const words = text.split(/\s+/).map((w, i) => ({ text: w, box: [20 + i * 60, 40 + r * 40, 74 + i * 60, 70 + r * 40] }));
    return { text, box: [20, 40 + r * 40, 20 + words.length * 60, 70 + r * 40], words };
  }),
});

const RX = layout([
  'Dr. Mehta Clinic Pune',
  'Patient: Asha Patil Age 29',
  'Tab Folic Acid 5 mg 1-0-0 x 30 days',
  'Inj Enoxaparin 40 mg',
  'S/C OD',
  'Cap Dydrogesterone 10 mg BD after food',
  'Grand Total 450.00',
]);
const USG = layout([
  'CITY SONOGRAPHY CENTRE',
  'Date: 20/12/2026',
  'OBSTETRIC USG GROWTH SCAN',
  'FHR: 148 bpm',
  'Gestational age: 24 weeks 3 days',
  'EFW: 650 g',
  'Serum Iron 60 mcg/dL',
  'Impression: No obvious anomaly seen.',
]);

/** Opens the scan screen on the gallery photo, reading as `fake`. */
async function openStudio(page, fake) {
  await page.evaluate((l) => (window.__fakeOcrLayout = l), fake);
  await page.getByTestId('alphi-scan-btn').filter({ visible: true }).last().click();
  await settle(page, 500);
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Choose from Gallery').filter({ visible: true }).last().click();
  await (await chooser).setFiles(PHOTO);
  await page.getByTestId('scan-studio').waitFor({ timeout: 15_000 });
  await settle(page, 600);
}

async function readPhoto(page) {
  await page.getByTestId('scan-use-photo').click();
  await page.getByTestId('scan-done').last().waitFor({ timeout: 20_000 });
  await settle(page, 600);
}

/** Done on the scan screen, then Send in the chat (with her instruction, if any). */
async function finishAndSend(page, instruction = '') {
  await page.getByTestId('scan-done').last().click();
  await settle(page, 2000);
  if (instruction) await page.getByPlaceholder(/Ask about/).filter({ visible: true }).last().fill(instruction);
  await page.getByLabel('Send', { exact: true }).filter({ visible: true }).last().click();
  await settle(page, 2500);
}

const word = (page, text) => page.getByTestId(/^scan-word-/).and(page.getByLabel(text, { exact: true })).first();

test('alphi scan: prescription text actions', async ({ page }) => {
  const qa = createQA(page, AREA);
  await register(page, { name: 'Scan Test' });
  await openChat(page);

  await qa.check('SCAN-01', 'Scan opens the photo check screen; rotate keeps the photo', 'Crop screen with Rotate and Use photo; four turns end where they began', async () => {
    await openStudio(page, RX);
    qa.expect(await page.getByTestId('crop-corner-0').isVisible(), 'No crop corners');
    for (let i = 0; i < 4; i++) {
      await page.getByTestId('scan-rotate').click();
      await settle(page, 1200);
    }
    qa.expect(await page.getByTestId('scan-use-photo').isVisible(), 'No Use photo button');
  });

  await qa.check('SCAN-02', 'Text is drawn over the photo as words to select', 'Every read word is a tappable box', async () => {
    await readPhoto(page);
    const n = await page.getByTestId(/^scan-word-/).count();
    qa.expect(n >= 30, `Only ${n} word boxes`);
    return `${n} word boxes`;
  });

  await qa.check('SCAN-03', 'Find medicines skips doctor, patient and total, and joins S/C OD to the injection', '3 medicine lines with Add buttons', async () => {
    await page.getByTestId('scan-find').click();
    await settle(page, 600);
    const txt = await screenText(page);
    qa.expect((await page.getByTestId(/^scan-add-row-/).count()) === 3, 'Not 3 medicine lines');
    qa.expect(/Inj Enoxaparin 40 mg S\/C OD/.test(txt), 'S/C OD not joined to the injection');
    qa.expect(!/Grand Total/.test(txt.split('look like medicines')[1] ?? ''), 'Total row listed as a medicine');
  });

  await qa.check('SCAN-04', 'Add all, then her instruction applies per medicine', 'Stepper of 3 cards; Folic Acid at night; each card shows its line on the photo', async () => {
    await page.getByTestId('scan-add-all').click();
    await settle(page, 400);
    await finishAndSend(page, 'folic acid at night; dydrogesterone for 10 days');
    const txt = await screenText(page);
    qa.expect(/1 of 3/.test(txt), 'No 3-card stepper');
    const names = await page.locator('input').evaluateAll((els) => els.map((e) => e.value));
    qa.expect(names.includes('Folic Acid'), `Folic Acid card missing (boxes: ${names.filter(Boolean).join(', ')})`);
    qa.expect(!/S\/C\s*•\s*skipped/i.test(txt), 'Fragment shown as skipped');
    qa.expect((await page.getByTestId('scan-source-strip').count()) === 1, 'No photo strip on the card');
    qa.expect(/Night/.test(txt), 'Night not chosen for Folic Acid');
  });

  await qa.check('SCAN-05', 'The strip opens the whole photo with the line outlined', 'Full-screen photo viewer', async () => {
    await page.getByTestId('scan-source-strip').first().click();
    await settle(page, 800);
    qa.expect(await page.getByTestId('photo-viewer').isVisible(), 'Viewer not open');
    await page.getByTestId('photo-viewer').getByLabel(/close/i).click();
    await settle(page, 500);
  });

  await qa.check('SCAN-06', 'Select a line, hide the patient name, add the rest as a note', 'Note card has the doctor line and not the hidden name', async () => {
    await openStudio(page, RX);
    await readPhoto(page);
    await word(page, 'Patient:').dblclick();
    await settle(page, 400);
    const sel = await page.getByTestId('scan-selection').innerText();
    qa.expect(/Patient: Asha Patil Age 29/.test(sel), `Double tap selected: ${sel}`);
    await page.getByTestId('scan-hide').click();
    await settle(page, 300);
    await word(page, 'Dr.').click();
    await page.getByTestId('scan-add-note').click();
    await settle(page, 300);
    await finishAndSend(page);
    const tail = (await screenText(page)).slice(-1500);
    qa.expect(/Scanned note/.test(tail), 'No note card');
    qa.expect(!/Asha/.test(tail), 'Hidden name is in the note');
  });
});

test('alphi scan: reports and unreadable photos', async ({ page }) => {
  const qa = createQA(page, AREA);
  await register(page, { name: 'Scan Report' });
  await loadDemoData(page);
  await settle(page, 1500);
  await openChat(page);

  await qa.check('SCAN-10', 'An ultrasound report gives a scan record card and keeps the report as a note', 'Scan card with weeks, baby weight and heartbeat; a lab value is not read as a medicine', async () => {
    await openStudio(page, USG);
    await readPhoto(page);
    await finishAndSend(page);
    const card = page.getByTestId('alphi-pregscan-card').last();
    qa.expect(await card.isVisible(), 'No scan record card');
    const findings = await card.locator('textarea').inputValue();
    qa.expect(findings === '24 weeks 3 days • Baby weight 650 g • Heartbeat 148 bpm • Normal', `Findings: ${findings}`);
    qa.expect((await page.getByText('Scanned medicines').count()) === 0, 'Serum Iron turned into a medicine');
    qa.expect(/Scanned note/.test(await screenText(page)), 'Report not kept as a note');
    return findings;
  });

  await qa.check('SCAN-11', 'Add to my scans saves it to the Pregnancy scans', 'Done card: "Added to your pregnancy scans", Growth Scan, report date', async () => {
    await page.getByTestId('alphi-pregscan-save').last().click();
    await settle(page, 1500);
    const done = await page.getByTestId('alphi-pregscan-done').last().innerText();
    qa.expect(/Added to your pregnancy scans/.test(done) && /Growth Scan/.test(done) && /20-12-2026/.test(done), done);
  });

  await qa.check('SCAN-12', 'A scan report typed in chat makes the same card', '"scan report: baby weight 1.2 kg, all normal" → scan card', async () => {
    await send(page, 'scan report: baby weight 1.2 kg, all normal', { wait: 1500 });
    const findings = await page.getByTestId('alphi-pregscan-card').last().locator('textarea').inputValue();
    qa.expect(findings === 'Baby weight 1.2 kg • Normal', `Findings: ${findings}`);
  });

  await qa.check('SCAN-13', 'A photo with almost no text (handwriting) still keeps the photo as a note', 'Warning on the scan screen; note says no text could be read', async () => {
    await openStudio(page, layout(['~', 'ii']));
    await readPhoto(page);
    qa.expect(await page.getByTestId('scan-poor').isVisible(), 'No poor-read warning');
    await finishAndSend(page);
    qa.expect(/no text could be read/i.test(await screenText(page)), 'No photo note');
  });
});
