// v302 · capturas raíz 23 (texto grande) en Chromium: Hoy, Calendario
// y Ajustes a 320/375/390, con bote de 3 cifras y previsto con
// minutos/partido para ver importe/horario partidos en líneas a
// >=12px sin cortar. Chromium no certifica iPhone.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { startServer, newPage, seedState, waitForObserved } from './helpers.mjs';

const out = '/home/hatch/workspace/aine-v302-capturas';
mkdirSync(out, { recursive: true });
const { baseURL, close } = await startServer();
const browser = await chromium.launch({
  executablePath: process.env.AINE_E2E_EXECUTABLE || undefined,
  args: ['--no-sandbox'],
});

const seed = seedState();
// Bote largo y previstos con minutos/partido en el mes visible.
seed.bote = seed.bote.filter(b => b.date !== '2026-12-27');
seed.movements = seed.movements.filter(m => m.link?.type !== 'bote');
seed.bote.push({ id: 'cap-bote', date: '2026-12-27', amountCents: 12755,
  status: 'cobrado', note: '', method: 'efectivo', cashCents: 12755,
  cardCents: 0, historical: false, incomeOff: false,
  movementIds: ['cap-leg'], movementId: 'cap-leg' });
seed.movements.push({ id: 'cap-leg', date: '2026-12-27', kind: 'ingreso',
  amountCents: 12755, accountId: 'efectivo', category: 'Bote',
  note: 'Bote', link: { type: 'bote', id: 'cap-bote' } });
seed.shifts = seed.shifts.filter(s =>
  !['2026-12-28', '2026-12-29'].includes(s.date));
seed.shifts.push(
  { id: 'cap-prev-1', date: '2026-12-28', type: 'previsto',
    start: '10:30', end: '18:45', shiftMode: 'seguido', start2: null,
    end2: null, breakMinutes: 0, note: '', auto: false },
  { id: 'cap-prev-2', date: '2026-12-29', type: 'previsto',
    start: '09:30', end: '13:45', shiftMode: 'partido',
    start2: '19:30', end2: '23:45', breakMinutes: 0, note: '',
    auto: false });

let failures = 0;
for (const width of [320, 375, 390]) {
  const { page, errors } = await newPage(browser, baseURL,
    { seed, width, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '23px';
  });
  for (const tab of ['hoy', 'calendario', 'ajustes']) {
    await page.evaluate(t =>
      document.querySelector(`#tab-${t}`)?.click(), tab);
    await waitForObserved(page, t =>
      document.querySelector(`#tab-${t}`)?.classList.contains('active'),
      tab, { description: `pestaña ${tab} a ${width}px` });
    await page.waitForTimeout(450); // asentamiento de animación
    await page.screenshot({ path: `${out}/${tab}-${width}-r23.png` });
    const check = await page.evaluate(() => {
      const metas = [...document.querySelectorAll('.day .meta')];
      const small = metas.filter(el =>
        parseFloat(getComputedStyle(el).fontSize) < 12)
        .map(el => el.textContent);
      const cut = metas.filter(el =>
        el.closest('.day').scrollHeight >
          el.closest('.day').clientHeight + 1 ||
        el.scrollWidth > el.clientWidth + 1 ||
        [...el.children].some(c => c.scrollWidth > c.clientWidth + 1))
        .map(el => el.textContent);
      return { small, cut, metas: metas.length };
    });
    console.log(`${tab} ${width} r23`, JSON.stringify(check),
      'errores:', errors.length);
    if (check.small.length || check.cut.length || errors.length)
      failures++;
  }
  await page.context().close();
}
await browser.close(); close();
if (failures) process.exit(1);
console.log('capturas v302 raíz23 OK en', out);
