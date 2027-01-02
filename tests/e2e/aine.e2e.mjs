// Escenarios E2E de Áine (Fase 4 v9): flujos reales en Chromium con el
// seed del modelo. Cada escenario parte de un contexto limpio sembrado.
// Cubren: arranque, barrido anti-undefined, tipos de turno, importes con
// teclado, cerrar día, pagar vencido, persistencia tras recarga, offline
// con service worker y la decisión de sincronización sin base común.
import assert from 'node:assert/strict';
import { measureContrast } from './contrast.mjs';
import { encryptState } from '../../crypto.js';
import { M, seedState, newPage, appText, sheetText, storedState,
  waitText, sweepUndefined } from './helpers.mjs';

const today = M.todayStr();
const keypad = async (page, keys) => {
  for (const k of keys)
    await page.click(`#sheet-root [data-key="${k}"]`);
};
// CDP solo existe en Chromium: con otro motor (WebKit) el escenario se salta.
const needCDP = page => {
  if (page.context().browser()?.browserType().name() !== 'chromium')
    throw Object.assign(new Error('arrastre táctil por CDP: solo Chromium'), { name: 'Skip' });
};
// Arrastre táctil real vía CDP (Playwright solo trae tap): pasos
// intermedios con pausa para que la velocidad no sea un flick.
const dragTouch = async (page, x, y, dy, { steps = 12, pause = 16 } = {}) => {
  needCDP(page);
  const cdp = await page.context().newCDPSession(page);
  const pt = yy => [{ x, y: yy, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(y) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent',
      { type: 'touchMove', touchPoints: pt(y + dy * i / steps) });
    await page.waitForTimeout(pause);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
const dragTouchXY = async (page, x, y, dx, dy, { steps = 12, pause = 16, hold = 0 } = {}) => {
  needCDP(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',
    { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove',
      touchPoints: [{ x: x + dx * i / steps, y: y + dy * i / steps, id: 1 }] });
    await page.waitForTimeout(pause);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
};
const centerOf = async (page, selector) => page.evaluate(sel => {
  const r = document.querySelector(sel)?.getBoundingClientRect();
  return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
}, selector);
const sheetOpen = page => page.evaluate(() =>
  !!document.querySelector('#sheet-root .sheet'));

export const scenarios = [
  ['arranque sembrado y barrido sin undefined/NaN en todas las pestañas',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await waitText(page, 'Hoy');
    assert.match(await appText(page), /Mi dinero/); // v220
    // v249 (P1-8): un solo nombre «Puedes gastar», también bajo Banco
    // en Hoy (v220 lo puso como «Puedo gastar»); el banner sigue en Finanzas.
    assert.match(await appText(page), /Puedes gastar/);
    assert.doesNotMatch(await appText(page), /Puedo gastar/);
    await sweepUndefined(page, errors);
    // Fase 4: una página por pestaña, sin selectores de sub-vista.
    await page.click('#tab-calendario'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() =>
      document.querySelectorAll('[data-action="calview"],#week-track').length), 0);
    assert.match(await appText(page), /Resumen del año/);
    await page.locator('.cal-year-fold > summary').click(); await page.waitForTimeout(450); // v260: plegable en la página
    assert.match(await appText(page), /El año en cifras/);
    await page.locator('.cal-year-fold > summary').click(); await page.waitForTimeout(450); // v260: se pliega
    assert.doesNotMatch(await appText(page), /\bundefined\b|\bNaN\b/);
    await page.click('#tab-finanzas'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() =>
      document.querySelectorAll('[data-action="fin-view"]').length), 0);
    for (const t of ['Vencidos', 'Por categoría', 'Movimientos', 'Puedes gastar'])
      assert.match(await appText(page), new RegExp(t), t);
    assert.doesNotMatch(await appText(page), /\bundefined\b|\bNaN\b/);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['tipos de turno: selector completo con etiquetas, sin huecos',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.locator('#sheet-root [data-menu="shift"]').click();
    await page.waitForSelector('#s-types [data-type]');
    const labels = await page.evaluate(() =>
      [...document.querySelectorAll('#s-types [data-type]')]
        .map(b => [b.dataset.type, b.innerText.trim()]));
    assert.deepEqual(Object.fromEntries(labels), {
      trabajado: 'Trabajado', libre: 'Libre', vacaciones: 'Vacaciones',
      baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto' });
    await page.click('#s-types [data-type="libre"]');
    await page.click('#s-save');
    await page.waitForTimeout(500);
    const st = await storedState(page);
    assert.equal(st.shifts.find(s => s.date === today)?.type, 'libre');
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['importes: gasto de 12,50 € con el teclado se guarda en céntimos',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.locator('#sheet-root [data-menu="gasto"]').click();
    await page.waitForSelector('#sheet-root [data-key="1"]');
    await keypad(page, ['1', '2', ',', '5', '0']);
    assert.match(await sheetText(page), /12,50/);
    await page.click('#m-save');
    await page.waitForTimeout(500);
    const st = await storedState(page);
    const mv = st.movements.find(m => m.date === today && m.kind === 'gasto');
    assert.equal(mv?.amountCents, 1250);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['cerrar día: turno trabajado y bote de 45 € en un paso',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await page.click('[data-action="close-day"]');
    await page.waitForSelector('#c-save');
    await keypad(page, ['4', '5']);
    await page.click('#c-save');
    await page.waitForTimeout(600);
    const st = await storedState(page);
    const bote = st.bote.find(b => b.date === today);
    assert.equal(bote?.amountCents, 4500);
    assert.equal(bote?.status, 'cobrado');
    assert.equal(st.shifts.find(s => s.date === today)?.type, 'trabajado');
    assert.deepEqual(M.assertInvariants(M.normalizeState(st)), []);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['pagar vencido y persistencia tras recarga',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const before = M.totalBalance(await storedState(page));
    await page.click('#tab-finanzas'); await page.waitForTimeout(300);
    await waitText(page, 'Vencidos');
    await page.locator('.overdue-fold summary').click(); await page.waitForTimeout(300); // v217 S3: vencidos plegables
    // El primer «Apuntar» es la acción oculta del swipe (aria-hidden); el
    // visible de la fila es el que toca una persona.
    await page.locator('[data-action="pay"][data-id="seed-vencido"]:not([aria-hidden="true"])').first().click();
    await page.waitForSelector('#pay-confirm'); // importe real, precargado
    await page.click('#pay-confirm');
    await page.waitForTimeout(600);
    let st = await storedState(page);
    assert.ok(st.scheduled.find(p => p.id === 'seed-vencido').paidMovementId,
      'el vencido queda apuntado');
    assert.equal(M.totalBalance(st), before - 12113);
    await page.reload();
    await page.waitForFunction(() =>
      document.querySelector('#app')?.innerText.trim().length > 0);
    st = await storedState(page);
    assert.ok(st.scheduled.find(p => p.id === 'seed-vencido').paidMovementId,
      'sigue apuntado tras recargar');
    assert.equal(M.totalBalance(st), before - 12113);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['offline: tras instalar, la app abre sin conexión (service worker)',
  async (browser, baseURL) => {
    let ctx, page, errors;
    try {
  ({ ctx, page, errors } = await newPage(browser, baseURL,
        { blockSW: false }));
      await Promise.race([page.evaluate(() => navigator.serviceWorker.ready.then(() => true)), new Promise(r => setTimeout(r, 8000))]);
      await page.reload({ timeout: 15000 }); // segunda carga: ya manda el service worker
      await page.waitForFunction(() =>
        document.querySelector('#app')?.innerText.includes('Hoy'));
            await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return;
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) {
          await new Promise((resolve) => {
            const onChange = () => {
              if (navigator.serviceWorker.controller) {
                navigator.serviceWorker.removeEventListener('controllerchange', onChange);
                resolve();
              }
            };
            navigator.serviceWorker.addEventListener('controllerchange', onChange);
            setTimeout(resolve, 6000);
          });
        }
      });
      const keys = await page.evaluate(() => caches.keys());
      if (!keys.length) throw new Error('No SW cache found before going offline');
      await ctx.setOffline(true);
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await page.reload({ timeout: 15000, waitUntil: "domcontentloaded" });
        } catch {
          await page.evaluate(() => {
            try { window.location.reload(); } catch {}
          }).catch(() => {});
        }
        await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
        const curHref = await page.evaluate(() => window.location.href).catch(() => '');
        if (!curHref.startsWith('chrome-error://')) break;
        await page.waitForTimeout(300);
      }
      try {
          await page.waitForFunction(
            () => document.querySelector('#app')?.innerText.includes('Mi dinero'),
            null,
            { timeout: 20000 }
          );
        } catch (err) {
          const diag = await page.evaluate(async () => {
            const hasCaches = typeof caches !== 'undefined';
            const keys = hasCaches ? await caches.keys() : [];
            return {
              href: location.href,
              origin: location.origin,
              isSecureContext: window.isSecureContext,
              hasCaches,
              hasSW: !!navigator.serviceWorker,
              controller: !!navigator.serviceWorker?.controller,
              keys,
              appText: (document.querySelector('#app')?.innerText || '').slice(0, 200)
            };
          }).catch(e => ({ diagError: String(e) }));
          console.error('OFFLINE_DIAG:', JSON.stringify(diag));
          throw err;
        }
        assert.deepEqual(errors, []);
      } finally {
        await ctx?.setOffline(false).catch(() => {});
        await ctx?.close().catch(() => {});
      }
    }],

  ['decisión sync: datos en ambos lados sin base común preguntan y Cancelar no pisa nada',
  async (browser, baseURL) => {
    const seed = seedState();
    // La prueba exige datos independientes en ambos lados: el seed base
    // representa un aparato nuevo y hasData() lo considera vacío.
    seed.movements.push({ id: 'device-1', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 500,
      note: 'Solo en este aparato', link: null });
    const cloud = seedState();
    cloud.movements.push({ id: 'cloud-1', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 999,
      note: 'Solo en la nube', link: null });
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000,
      user: { id: 'e2e-user', email: 'e2e@example.com' } };
    const { ctx, page, errors, supabaseCalls, supabaseRequests, failedRequests } = await newPage(browser, baseURL,
      { seed, session, cloud });
    // app.js ejecuta runSync('start') al arrancar si ya hay sesión.
    // La decisión puede abrirse antes de que Ajustes sea interactivo:
    // esperar el flujo real de inicio en vez de intentar navegar detrás
    // de la hoja modal (que correctamente vuelve inerte el fondo).
    try {
      await waitText(page, '¿Qué datos mandan?', '#sheet-root');
      // Evidencia explícita: la petición salió del navegador, pasó CSP y
      // alcanzó el mock de PostgREST; no basta con que aparezca la hoja.
      assert.ok(supabaseRequests.some(url => url.includes('/rest/v1/aine_data')),
        `el navegador no emitió GET a Supabase: ${JSON.stringify(supabaseRequests)}`);
      assert.ok(supabaseCalls.some(call => call.startsWith('GET /rest/v1/aine_data')),
        `el GET no llegó al mock: ${JSON.stringify(supabaseCalls)}`);
      assert.deepEqual(failedRequests, [], `peticiones fallidas: ${JSON.stringify(failedRequests)}`);
    } catch (err) {
      const diag = await page.evaluate(() => ({
        app: (document.querySelector('#app')?.innerText || '').slice(0, 1200),
        sheet: (document.querySelector('#sheet-root')?.innerText || '').slice(0, 1200),
        local: localStorage.getItem('aine-data-v1'),
        session: localStorage.getItem('aine-supabase-session-v1'),
        meta: localStorage.getItem('aine-sync-meta-v1'),
        body: (document.body?.innerText || '').slice(-1800),
      })).catch(e => ({ diagError: String(e) }));
      throw new Error(`No apareció la decisión de sync.\nSupabase interceptado: ${JSON.stringify(supabaseCalls)}\nPeticiones Supabase del navegador: ${JSON.stringify(supabaseRequests)}\nPeticiones fallidas: ${JSON.stringify(failedRequests)}\nErrores: ${JSON.stringify(errors)}\nDiagnóstico: ${JSON.stringify(diag)}\nOriginal: ${err.message}`);
    }
    const choiceText = await sheetText(page);
    assert.match(choiceText, /Usar la nube/);
    assert.match(choiceText, /Reemplaza los datos de este aparato por los de tu cuenta/);
    assert.match(choiceText, /Usar este aparato/);
    assert.match(choiceText, /Sube estos datos y reemplaza la copia de tu cuenta/);
    assert.match(choiceText, /copia automática de lo que se reemplace/);
    await page.click('#sync-choose-cancel');
    await page.waitForTimeout(500);
    const st = await storedState(page);
    assert.ok(!st.movements.some(m => m.id === 'cloud-1'),
      'cancelar no baja la nube encima');
    assert.ok(!supabaseCalls.some(c => c.startsWith('PATCH') || c.startsWith('POST')),
      `cancelar no sube nada (${supabaseCalls.join(', ')})`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['decisión sync: elegir la nube sustituye el estado local tras conservarlo',
  async (browser, baseURL) => {
    const seed = seedState();
    seed.movements.push({ id: 'device-choice', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 500,
      note: 'Solo en este aparato', link: null });
    const cloud = seedState();
    cloud.movements.push({ id: 'cloud-choice', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 999,
      note: 'Solo en la nube', link: null });
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000,
      user: { id: 'e2e-user', email: 'e2e@example.com' } };
    const { ctx, page, errors, supabaseCalls } = await newPage(browser, baseURL,
      { seed, session, cloud });
    try {
      await waitText(page, '¿Qué datos mandan?', '#sheet-root');
      await page.click('#sync-choose-cloud');
      await page.waitForFunction(() => {
        const raw = localStorage.getItem('aine-data-v1');
        if (!raw) return false;
        const state = JSON.parse(raw);
        return state.movements?.some(m => m.id === 'cloud-choice') &&
          !state.movements?.some(m => m.id === 'device-choice');
      });
      const state = await storedState(page);
      assert.ok(state.movements.some(m => m.id === 'cloud-choice'),
        'la elección de nube incorpora los datos de la cuenta');
      assert.ok(!state.movements.some(m => m.id === 'device-choice'),
        'la elección de nube sustituye el estado local anterior');
      assert.ok(!supabaseCalls.some(c => c.startsWith('PATCH') || c.startsWith('POST')),
        'usar la nube no escribe en Supabase');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],

  ['decisión sync: elegir este aparato sube el estado local tras guardar la nube',
  async (browser, baseURL) => {
    const seed = seedState();
    seed.movements.push({ id: 'device-local-choice', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 500,
      note: 'Solo en este aparato', link: null });
    const cloud = seedState();
    cloud.movements.push({ id: 'cloud-local-choice', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 999,
      note: 'Solo en la nube', link: null });
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000,
      user: { id: 'e2e-user', email: 'e2e@example.com' } };
    const { ctx, page, errors, supabaseCalls } = await newPage(browser, baseURL,
      { seed, session, cloud });
    try {
      await waitText(page, '¿Qué datos mandan?', '#sheet-root');
      await page.click('#sync-choose-device');
      await page.waitForFunction(() =>
        JSON.parse(localStorage.getItem('aine-sync-meta-v1') || '{}').dirty === false);
      const state = await storedState(page);
      assert.ok(state.movements.some(m => m.id === 'device-local-choice'),
        'la elección de este aparato conserva los datos locales');
      assert.ok(!state.movements.some(m => m.id === 'cloud-local-choice'),
        'la elección de este aparato no incorpora el estado remoto');
      assert.ok(supabaseCalls.some(c => c.startsWith('PATCH /rest/v1/aine_data')),
        'la elección de este aparato sube el estado local a la nube');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],

  ['v10 punto 1: marcar Ahorro fuera de «puedes gastar» actualiza Hoy', async (browser, baseURL) => {
    const seed = seedState();
    seed.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
      openingDate: today, openingBaselineCents: 0, confirmed: true });
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed });
    // v214 (Adri): Patrimonio manda en Hoy; excluir Ahorro mueve el
    // «Puedes gastar» de Finanzas, no el patrimonio de Hoy.
    const patrimonioBefore = await page.locator('.home-total-line').innerText(); // v261: total secundario
    await page.locator('.active-page [data-scroll="fin-cuentas"]').click();
    await page.waitForTimeout(600);
    const puedesBefore = await page.locator('.active-page #fin-cuentas .big').innerText();
    await page.locator('.active-page .account-row[data-id="ahorro"]').click();
    await page.waitForSelector('#a-exclude');
    await page.click('#a-exclude');
    await page.click('#a-save');
    await page.waitForTimeout(600);
    const st = await storedState(page);
    assert.equal(st.accounts.find(a => a.id === 'ahorro').excludeFromSpendable, true);
    assert.notEqual(await page.locator('.active-page #fin-cuentas .big').innerText(), puedesBefore);
    await page.click('#tab-hoy'); await page.waitForTimeout(400);
    const after = await appText(page);
    assert.match(after, /Ahorro[\s\S]*?fuera del margen/); // v220: en el desglose, sin «Cómo se calcula»
    assert.match(after, /Puedes gastar/); // v220: bajo Banco
    assert.equal(await page.locator('.home-total-line').innerText(), patrimonioBefore);
    assert.deepEqual(errors, []); await ctx.close();
  }],

  ['v10 puntos 2-4 y barridos a 320/375/390/430', async (browser, baseURL) => {
    for (const width of [320, 375, 390, 430]) {
      const seed = seedState();
      const vacDate = today.slice(0, 8) + '15'; // v286: dentro del mes visible cualquier día
      // v328: a principios de mes, -2/-5 caían en el mes anterior y
      // las marcas no salían en el calendario visible.
      // Libre pasado dentro del mes y no festivo (el festivo manda
      // en la marca): hoy, ayer o anteayer, lo primero que encaje.
      // Sin libre pasado válido (p. ej. 2 ene: ayer festivo), libre
      // mañana: marca «libre previsto», también en la leyenda. Libre
      // hoy no vale: la hoja de turno oculta «Repetir esta semana».
      const libDate = [M.addDays(today, -1), M.addDays(today, -2), M.addDays(today, -3)]
        .find(d => d >= today.slice(0, 8) + '01' && !M.holidayName(d, seed.settings))
        || M.addDays(today, 1);
      const bajaDate = today.slice(0, 8) + '12';
      seed.shifts = seed.shifts.filter(sh => ![vacDate, libDate, bajaDate].includes(sh.date));
      seed.shifts.push(
        { id: 'v10-lib', date: libDate, type: 'libre' },
        { id: 'v10-vac', date: vacDate, type: 'vacaciones' },
        { id: 'v10-baja', date: bajaDate, type: 'baja' });
      seed.hora.push({ id: 'v10-hora', date: today, minutes: 36 * 60 + 30, note: 'extremo' });
      const { ctx, page, errors } = await newPage(browser, baseURL, { seed, width });
      // Barrido textos filtrados + recortes con ellipsis en Hoy.
      const sweep = await page.evaluate(() => {
        const bad = [];
        if (/undefined|NaN|\[object|Infinity/.test(document.body.innerText)) bad.push('texto filtrado');
        for (const el of document.querySelectorAll('#app .active-page *')) {
          const cs = getComputedStyle(el);
          if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1
              && el.children.length === 0 && el.innerText?.trim())
            bad.push(`recorte: ${el.className} ${el.innerText.trim().slice(0, 30)}`);
        }
        return bad;
      });
      assert.deepEqual(sweep, [], `ancho ${width}`);
      // KPI sin truncar.
      const kpi = await page.evaluate(() =>
        [...document.querySelectorAll('.today-metrics strong')]
          .map(el => [el.innerText, el.scrollWidth, el.clientWidth]));
      for (const [t, sw2, cw] of kpi) assert.ok(sw2 <= cw + 1, `${width} KPI ${t} ${sw2}>${cw}`);
      // Calendario Mes: etiquetas visibles y celda.
      await page.click('#tab-calendario'); await page.waitForTimeout(400);
      const cal = await page.evaluate(() => {
        // v260: sin etiquetas por celda; marca por forma + leyenda una vez.
        const marks = [...document.querySelectorAll('.cal .day:not([data-side-day]) .day-mark')]
          .map(el => el.className);
        const legend = document.querySelector('.legend')?.innerText || '';
        const cell = document.querySelector('.cal .day:not([data-side-day])');
        return { marks, legend, cellW: cell?.getBoundingClientRect().width };
      });
      for (const [mark, lab] of [['mark-libre', 'Libre'], ['mark-vacaciones', 'Vacaciones'], ['mark-baja', 'Baja']])
        if (mark === 'mark-libre' && !cal.marks.some(c => c.includes(mark)))
          assert.ok(cal.marks.some(c => c.includes('mark-libre-prev')) && cal.legend.includes('Libre'),
            `${width} falta Libre: ${JSON.stringify(cal)}`);
        else
        assert.ok(cal.marks.some(c => c.includes(mark)) && cal.legend.includes(lab),
          `${width} falta ${lab}: ${JSON.stringify(cal)}`);
      if (width === 390) assert.ok(cal.cellW >= 44, `celda 390: ${cal.cellW}`);
      if (width === 375) assert.ok(cal.cellW >= 41, `celda 375: ${cal.cellW}`);
      // Editor de turno: 7 chips ≥44px (v274: a 320 envuelven en 2 filas).
      await page.click('#tab-anadir'); await waitText(page, '¿Qué apuntas?', '#sheet-root');
      await page.locator('#sheet-root [data-menu="shift"]').click();
      await page.waitForSelector('#s-repeat-days .chip'); await page.waitForTimeout(450); // container transform asentado
      const chips = await page.evaluate(() =>
        [...document.querySelectorAll('#s-repeat-days .chip')]
          .map(el => { const r = el.getBoundingClientRect();
            return { top: Math.round(r.top), w: r.width, h: r.height }; }));
      assert.equal(chips.length, 7, `${width} chips ${JSON.stringify(chips)}`);
      assert.ok(chips.every(c => c.w >= 44 && c.h >= 44),
        `${width} chips <44: ${JSON.stringify(chips)}`);
      if (width >= 390) assert.equal(new Set(chips.map(c => c.top)).size, 1,
        `${width} chips tops ${chips.map(c => c.top)}`);
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],

  ['v328 ghost: Datos y copia no pulsa solo CSV bote al soltar', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    try {
      await page.click('#tab-ajustes'); await page.waitForTimeout(450);
      const c = await centerOf(page, '.active-page [data-action="push-view"][data-v="datos"]');
      assert.ok(c, 'fila Datos y copia visible');
      let download = false;
      page.on('download', () => { download = true; });
      await page.touchscreen.tap(c.x, c.y);
      await page.waitForTimeout(700);
      const text = await appText(page);
      assert.match(text, /Datos y copia/);
      assert.match(text, /CSV bote/);
      assert.equal(download, false, 'el click al soltar no exporta CSV bote');
      assert.equal(await sheetOpen(page), false, 'sin hoja encadenada por ghost click');
      // Atrás con botón: vuelve al índice sin activar nada al soltar.
      const back = await centerOf(page, '.active-page .back-btn');
      if (back) {
        await page.touchscreen.tap(back.x, back.y);
        await page.waitForTimeout(700);
        assert.match(await appText(page), /Cuenta y sincronización/);
        assert.equal(await sheetOpen(page), false);
      }
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],

  ['hojas: cerrar tirando hacia abajo desde el cuerpo (+, encadenada y día)',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    // 1) Menú del +: arrastrar desde una fila del cuerpo cierra, sin
    // encadenar la hoja de esa fila al soltar (escudo anti-ghost-tap).
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.waitForTimeout(450); // entrada terminada
    let c = await centerOf(page, '#sheet-root .menu-item');
    await dragTouch(page, c.x, c.y, 190);
    await page.waitForTimeout(500);
    assert.equal(await sheetOpen(page), false, 'menú + cierra desde el cuerpo');
    // 2) Arrastre corto: cancela y la hoja vuelve, sigue abierta.
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.waitForTimeout(450);
    c = await centerOf(page, '#sheet-root .menu-item');
    await dragTouch(page, c.x, c.y, 42, { steps: 10, pause: 30 });
    await page.waitForTimeout(500);
    assert.equal(await sheetOpen(page), true, 'arrastre corto no cierra');
    // 3) Toque en fila sigue encadenando; la hoja encadenada (Bote)
    // también cierra tirando desde el cuerpo (importe), no solo con ✕.
    await page.locator('#sheet-root [data-menu="bote"]').click();
    await page.waitForSelector('#sheet-root [data-key="1"]');
    await page.waitForTimeout(450);
    c = await centerOf(page, '#sheet-root .amount-display');
    await dragTouch(page, c.x, c.y, 190);
    await page.waitForTimeout(500);
    assert.equal(await sheetOpen(page), false, 'hoja encadenada cierra desde el cuerpo');
    // 4) Calendario: hoja del día cierra tirando desde el bloque del día.
    await page.click('#tab-calendario'); await page.waitForTimeout(400);
    await page.click(`.cal .day[data-date="${today}"]`);
    await page.waitForSelector('#sheet-root .day-block');
    await page.waitForTimeout(450);
    c = await centerOf(page, '#sheet-root .day-block');
    await dragTouch(page, c.x, c.y, 190);
    await page.waitForTimeout(500);
    assert.equal(await sheetOpen(page), false, 'hoja del día cierra desde el cuerpo');
    // 5) Scroll interno intacto: en una hoja alta, tirar hacia arriba
    // desplaza el cuerpo y no cierra; con el cuerpo desplazado, tirar
    // hacia abajo desplaza de vuelta, tampoco cierra de golpe.
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.locator('#sheet-root [data-menu="shift"]').click();
    await page.waitForSelector('#s-repeat-days .chip'); await page.waitForTimeout(450); // container transform asentado
    await page.waitForTimeout(450);
    const tall = await page.evaluate(() => {
      const s = document.querySelector('#sheet-root .sheet-scroll');
      return s && { scrollH: s.scrollHeight, clientH: s.clientHeight };
    });
    if (tall && tall.scrollH > tall.clientH + 40) {
      c = await centerOf(page, '#sheet-root .sheet-scroll');
      await dragTouch(page, c.x, Math.min(c.y + 120, 760), -220);
      await page.waitForTimeout(400);
      const st1 = await page.evaluate(() =>
        document.querySelector('#sheet-root .sheet-scroll')?.scrollTop);
      assert.ok(st1 > 20, `scroll interno desplaza (${st1})`);
      assert.equal(await sheetOpen(page), true, 'scrollar no cierra');
      c = await centerOf(page, '#sheet-root .sheet-scroll');
      await dragTouch(page, c.x, Math.max(c.y - 120, 180), 160);
      await page.waitForTimeout(400);
      assert.equal(await sheetOpen(page), true,
        'con scroll desplazado, tirar abajo no cierra de golpe');
    }
    // 6) La ✕ sigue cerrando.
    await page.click('#sheet-root [data-sheet-close]');
    await page.waitForTimeout(500);
    assert.equal(await sheetOpen(page), false, 'la ✕ sigue cerrando');
    assert.deepEqual(errors, []); await ctx.close();
  }],

  ['gestos: inventario completo (barra, calendario, swipe, larga, segmentado, toast, teclado)',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await waitText(page, 'Hoy');
    // Barra: arrastrar la cápsula de Hoy a Finanzas y soltar cambia de
    // pestaña con animación direccional; arrastrar hasta + abre el menú.
    let a = await centerOf(page, '#tab-hoy');
    let b = await centerOf(page, '#tab-finanzas');
    await dragTouchXY(page, a.x, a.y, b.x - a.x, 0, { steps: 16, pause: 42 });
    await page.waitForTimeout(600);
    assert.match(await appText(page), /Finanzas/);
    assert.equal(await page.evaluate(() =>
      document.querySelector('#tab-finanzas')?.classList.contains('active')), true,
      'barra: arrastre selecciona Finanzas');
    a = await centerOf(page, '#tab-finanzas');
    b = await centerOf(page, '#tab-anadir');
    await dragTouchXY(page, a.x, a.y, b.x - a.x, 0, { steps: 16, pause: 42 });
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.waitForTimeout(450);
    // Teclado: encadenar a Bote, teclear y mantener borrar repite.
    await page.locator('#sheet-root [data-menu="bote"]').click();
    await page.waitForSelector('#sheet-root [data-key="1"]');
    await keypad(page, ['1', '2', '3']);
    assert.match(await sheetText(page), /123/);
    const del = await centerOf(page, '#sheet-root [data-key="del"]');
    await dragTouchXY(page, del.x, del.y, 0, 0, { steps: 1, hold: 900 });
    await page.waitForTimeout(300);
    assert.doesNotMatch(await sheetText(page), /123/, 'mantener borrar repite');
    // Guardar -> toast con Deshacer; deshacer revierte.
    await keypad(page, ['7']);
    await page.click('#b-save, #sheet-root .sheet-foot .btn');
    await page.waitForTimeout(700);
    assert.match(await page.evaluate(() =>
      document.querySelector('#toast-root')?.innerText || ''), /Deshacer/,
      'toast con Deshacer al guardar');
    const bote7 = (await storedState(page)).bote
      .find(x => x.date === today && x.amountCents === 700);
    assert.ok(bote7, 'bote de 7 guardado');
    await page.click('#toast-undo');
    await page.waitForTimeout(700);
    assert.ok(!(await storedState(page)).bote
      .some(x => x.date === today && x.amountCents === 700), 'Deshacer revierte');
    // Calendario: swipe horizontal pagina de mes; swipe corto vuelve.
    await page.click('#tab-calendario'); await page.waitForTimeout(500);
    const monthTitle = () => page.evaluate(() =>
      document.querySelector('.month-nav .title')?.innerText.trim());
    const m0 = await monthTitle();
    let c = await centerOf(page, '.cal-panel.current');
    await dragTouchXY(page, c.x + 90, c.y, -180, 0);
    await page.waitForTimeout(700);
    assert.notEqual(await monthTitle(), m0, 'swipe calendario pagina de mes');
    c = await centerOf(page, '.cal-panel.current');
    const m1 = await monthTitle();
    await dragTouchXY(page, c.x, c.y, -36, 0, { steps: 8, pause: 34 });
    await page.waitForTimeout(600);
    assert.equal(await monthTitle(), m1, 'swipe corto de calendario vuelve');
    // Sin segmentado Mes/Semana: el resumen vive bajo la rejilla.
    assert.equal(await page.evaluate(() =>
      document.querySelectorAll('[data-action="calview"],#week-track').length), 0);
    await page.locator('.cal-top .today-btn').first().click(); // v260: Hoy en la cabecera
    await page.waitForTimeout(600);
    // Pulsación larga en un día: menú contextual; y ese menú también
    // cierra tirando hacia abajo desde su cuerpo.
    const day = await centerOf(page, `.cal .day[data-date="${today}"]`);
    await dragTouchXY(page, day.x, day.y, 0, 0, { steps: 1, hold: 700 });
    await page.waitForTimeout(600);
    assert.match(await sheetText(page), /Ver el día/, 'pulsación larga abre contexto');
    c = await centerOf(page, '#sheet-root .context-menu');
    await dragTouchXY(page, c.x, c.y, 0, 190);
    await page.waitForTimeout(600);
    assert.equal(await sheetOpen(page), false, 'contexto cierra tirando abajo');
    // Swipe de fila en Finanzas: abre acciones y tocar fuera cierra.
    await page.click('#tab-finanzas'); await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelector('#fin-movimientos')?.scrollIntoView());
    await page.waitForTimeout(500);
    const row = await centerOf(page, '.swipe:has(.movement-row) .content');
    assert.ok(row, 'hay fila deslizable');
    await dragTouchXY(page, row.x + 80, row.y, -150, 0);
    await page.waitForTimeout(600);
    const opened = await page.evaluate(() => {
      const el = document.querySelector('.swipe:has(.movement-row) .content');
      return el && new DOMMatrixReadOnly(getComputedStyle(el).transform).e;
    });
    assert.ok(opened < -60, `swipe fila abre acciones (${opened}) fila=${JSON.stringify(row)}`);
    await page.touchscreen.tap(195, 180);
    await page.waitForTimeout(600);
    const closed = await page.evaluate(() => {
      const el = document.querySelector('.swipe:has(.movement-row) .content');
      return el && new DOMMatrixReadOnly(getComputedStyle(el).transform).e;
    });
    assert.ok(Math.abs(closed) < 4, `tocar fuera cierra la fila (${closed})`);
    // Segmentado de hoja + chips: selección y aria-pressed al tocar.
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.locator('#sheet-root [data-menu="bote"]').click();
    await page.waitForSelector('#sheet-root [data-method="tarjeta"]');
    await page.click('#sheet-root [data-method="tarjeta"]');
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() =>
      document.querySelector('[data-method="tarjeta"]')?.getAttribute('aria-pressed')),
      'true', 'segmentado de método selecciona');
    c = await centerOf(page, '#sheet-root .sheet-head');
    await dragTouchXY(page, c.x, c.y, 0, 190);
    await page.waitForTimeout(500);
    assert.equal(await sheetOpen(page), false, 'cabecera también cierra tirando');
    // Interruptor en Ajustes: alterna aria-checked.
    await page.click('#tab-ajustes'); await page.waitForTimeout(500);
    await page.locator('.set-link[data-action="push-view"][data-v="dinero"]').click(); await page.waitForTimeout(450);
    const sw = page.locator('.active-page [data-action="bote-income"]');
    const swBefore = await sw.getAttribute('aria-checked');
    await sw.click(); await page.waitForTimeout(500);
    await page.locator('#sheet-root button', { hasText: 'Solo desde ahora' }).click();
    await page.waitForTimeout(600);
    assert.notEqual(await page.locator('.active-page [data-action="bote-income"]')
      .getAttribute('aria-checked'), swBefore, 'interruptor alterna');
    await page.locator('.active-page [data-action="bote-income"]').click();
    await page.waitForTimeout(500);
    await page.locator('#sheet-root button', { hasText: 'Solo desde ahora' }).click();
    await page.waitForTimeout(600);
    // Barra compacta: aparece al desplazar y su título vuelve arriba.
    // v195: la subpantalla Dinero es corta; se prueba en Hoy.
    await page.click('#tab-hoy'); await page.waitForTimeout(500);
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate(() =>
      document.body.classList.contains('scrolled')), true, 'barra compacta al scroll');
    await page.click('#compact-bar .cb-title');
    await page.waitForTimeout(800);
    assert.ok(await page.evaluate(() => window.scrollY) < 40,
      'título compacto vuelve arriba');
    // Botones: transición de presión declarada (transform/opacity).
    const btnTransition = await page.evaluate(() =>
      getComputedStyle(document.querySelector('#tabbar .tab')).transitionProperty);
    // v234: sin transición de color en pestañas (pintura por frame);
    // el movimiento va en transform/opacity de iconos y cápsula.
    assert.doesNotMatch(btnTransition, /color/);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v13 Hoy: pagar vencido desde Lo que viene actualiza el hero', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await waitText(page, 'Lo que viene');
    // v214 (Adri): el hero de Hoy es Patrimonio; el «Puedes gastar»
    // que ya descontaba el vencido vive en Finanzas.
    await page.click('#tab-finanzas'); await page.waitForTimeout(400);
    const puedesBefore = await page.locator('.active-page #fin-cuentas .big').innerText();
    await page.click('#tab-hoy'); await page.waitForTimeout(400);
    const heroBefore = await page.locator('.home-total-line').innerText(); // v261
    await page.locator('.home-coming [data-action="pay"][data-id="seed-vencido"]').first().click();
    await page.waitForSelector('#pay-confirm'); await page.click('#pay-confirm');
    await page.waitForTimeout(600);
    const st = await storedState(page);
    assert.ok(st.scheduled.find(p => p.id === 'seed-vencido').paidMovementId);
    assert.notEqual(await page.locator('.home-total-line').innerText(), heroBefore); // el pago sale del total
    await page.click('#tab-finanzas'); await page.waitForTimeout(400);
    assert.equal(await page.locator('.active-page #fin-cuentas .big').innerText(), puedesBefore); // el vencido ya estaba descontado
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v13 Hoy: primer uso sin saldo fijado no pinta ceros engañosos', async (browser, baseURL) => {
    const seed = seedState(); seed.onboarded = false; seed.movements = [];
    seed.accounts = seed.accounts.map(a => ({ ...a, openingDate: null, openingCents: 0 }));
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed });
    await waitText(page, 'Bienvenido a Áine');
    assert.doesNotMatch(await appText(page), /Puedes gastar/);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v13 Hoy: franja elevada tras el turno y cerrar el día desde ella', async (browser, baseURL) => {
    const seed = seedState();
    seed.shifts = seed.shifts.filter(s => s.date !== today);
    seed.shifts.push({ id: 'e2e-turno', date: today, type: 'previsto', start: '23:00', end: '23:01' });
    seed.bote = seed.bote.filter(b => b.date !== today);
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed });
    // El caso debe ser independiente de la hora real de ejecución de CI.
    await page.addInitScript(iso => {
      const NativeDate = Date, fixed = new NativeDate(iso).getTime();
      globalThis.Date = class extends NativeDate {
        constructor(...args) { super(...(args.length ? args : [fixed])); }
        static now() { return fixed; }
      };
    }, `${today}T23:59:00`);
    await page.reload();
    await waitText(page, 'Cerrar el día');
    const order = await page.evaluate(() => [...document.querySelectorAll('[data-home-section]')]
      .map(el => el.dataset.homeSection));
    assert.ok(order.indexOf('work') < order.indexOf('coming'), `elevada: ${order}`);
    await page.locator('.work-strip [data-action="close-day"]').click();
    await page.waitForSelector('#c-save'); await keypad(page, ['4', '5']);
    await page.click('#c-save'); await page.waitForTimeout(600);
    const st = await storedState(page);
    assert.equal(st.bote.find(b => b.date === today)?.amountCents, 4500);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v74 contraste AA de lo pintado: 4 pestañas y hoja Añadir, oscuro y claro', async (browser, baseURL) => {
    const fallos = [];
    for (const theme of ['dark', 'light']) {
      const seed = seedState(); seed.settings = { ...(seed.settings || {}), theme };
      const { ctx, page, errors } = await newPage(browser, baseURL, { seed, width: 390 });
      const medir = async nombre => {
        for (const r of await page.evaluate(measureContrast))
          if (!r.grad) fallos.push(`${theme}/${nombre}: ${r.ratio}:${r.need} ${r.el} ${r.fg} sobre ${r.bg} «${r.text}»`);
      };
      for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
        await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
        await page.waitForTimeout(450); await medir(tab);
      }
      await page.evaluate(() => document.querySelector('#tab-hoy')?.click()); await page.waitForTimeout(300);
      await page.click('#tab-anadir'); await page.waitForTimeout(450); await medir('anadir');
      assert.deepEqual(errors, []); await ctx.close();
    }
    assert.deepEqual(fallos, [], 'texto por debajo de AA:\n' + fallos.join('\n'));
  }],
  ['v74 Hoy: la fila vencida no repite el estado y lo dice con palabras', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await waitText(page, 'Lo que viene');
    const detalles = await page.locator('.home-coming-row .detail').allInnerTexts();
    assert.ok(detalles.some(d => /^Venció/.test(d)), `vencidos con «Venció…»: ${detalles}`);
    assert.ok(!detalles.some(d => /Venció.*Vencido/.test(d)), `sin repetir: ${detalles}`);
    assert.ok(!detalles.some(d => /Hoy · Vence hoy/.test(d)), `sin repetir: ${detalles}`);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v76 cuenta: valida correo, contraseña y recuperación antes de enviar', async (browser, baseURL) => {
    let { ctx, page, errors } = await newPage(browser, baseURL);
    await page.locator('#tab-ajustes').click();
    await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
    await page.locator('.active-page [data-action="sync-login"]').waitFor({ state: 'visible' });
    await page.locator('.active-page [data-action="sync-login"]').click();
    await page.waitForSelector('#auth-go');
    await page.locator('#auth-email').fill('persona@example.com');
    assert.equal(await page.locator('#auth-email').inputValue(), 'persona@example.com');
    await page.locator('#auth-go').click();
    // La validación es síncrona y local: comprobar el resultado directamente.
    assert.match(await page.locator('#auth-error').innerText(), /Pon tu contraseña/,
      'el acceso sin contraseña debe rechazarse antes de llamar a Supabase');

    // Cada validación parte de una hoja nueva: evita que estado de foco,
    // controles nativos o una petición anterior contaminen el siguiente caso.
    await ctx.close();
    ({ ctx, page, errors } = await newPage(browser, baseURL));
    await page.locator('#tab-ajustes').click();
    await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
    await page.locator('.active-page [data-action="sync-login"]').waitFor({ state: 'visible' });
    await page.locator('.active-page [data-action="sync-login"]').click();
    await page.waitForSelector('#auth-go');
    // Aislamos la validación propia de Áine de la validación nativa type=email.
    await page.locator('#auth-email').evaluate(el => { el.type = 'text'; });
    await page.locator('#auth-pass').fill('12345678');
    assert.equal(await page.locator('#auth-pass').inputValue(), '12345678',
      'la contraseña válida debe quedar en el control antes de validar el correo');
    await page.locator('#auth-email').fill('correo-no-valido');
    await page.locator('#auth-go').click();
    const invalidEmail = await page.locator('#auth-email').inputValue();
    const invalidEmailError = await page.locator('#auth-error').innerText();
    assert.match(invalidEmailError, /Pon un correo válido/,
      `el correo inválido debe rechazarse antes de Supabase (valor=${JSON.stringify(invalidEmail)}, error=${JSON.stringify(invalidEmailError)})`);
    await page.locator('#auth-toggle').click();
    await page.waitForSelector('#auth-e2e');
    assert.equal(await page.locator('#auth-e2e').isChecked(), true, 'el cifrado se ofrece activado por defecto');
    await page.locator('#auth-email').fill('persona@example.com');
    await page.locator('#auth-pass').fill('1234567');
    await page.locator('#auth-go').click();
    assert.match(await page.locator('#auth-error').innerText(), /al menos 8 caracteres/);
    await page.locator('#auth-toggle').click();
    await page.waitForSelector('#auth-recover');
    await page.locator('#auth-recover').click();
    assert.match(await page.locator('#auth-error').innerText(), /Pon tu correo/);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],
  ['auth: inicio de sesión renueva el token caducado antes de sincronizar', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const authRequests = [], dataRequests = [];
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'apikey, authorization, content-type, prefer',
      'Access-Control-Expose-Headers': 'content-range, x-total-count',
    };
    await ctx.route(/^https:\/\/[^/]+\.supabase\.co\/auth\/v1\//, async route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      authRequests.push({ method: req.method(), path: url.pathname,
        query: url.search, body: req.method() === 'GET' ? null : req.postDataJSON() });
      if (req.method() === 'POST' && url.pathname === '/auth/v1/token' &&
          url.searchParams.get('grant_type') === 'password')
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify({ access_token: 'login-expired',
            refresh_token: 'login-refresh',
            expires_at: Math.floor(Date.now() / 1000) - 60, token_type: 'bearer',
            user: { id: 'login-user', email: 'persona@example.com' } }) });
      if (req.method() === 'POST' && url.pathname === '/auth/v1/token' &&
          url.searchParams.get('grant_type') === 'refresh_token') {
        assert.equal(req.postDataJSON().refresh_token, 'login-refresh',
          'la renovación usa el refresh token entregado al iniciar sesión');
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify({ access_token: 'refreshed-access',
            refresh_token: 'rotated-refresh', expires_in: 3600, token_type: 'bearer',
            user: { id: 'login-user', email: 'persona@example.com' } }) });
      }
      return route.fulfill({ status: 404, headers: cors,
        contentType: 'application/json', body: JSON.stringify({ message: 'Unexpected auth request' }) });
    });
    await ctx.route(/^https:\/\/[^/]+\.supabase\.co\/rest\/v1\//, async route => {
      const req = route.request(), url = new URL(req.url());
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      dataRequests.push({ method: req.method(), path: url.pathname,
        authorization: req.headers().authorization || '',
        body: req.method() === 'GET' ? null : req.postDataJSON() });
      if (req.method() === 'GET' && url.pathname === '/rest/v1/aine_data')
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json', body: '[]' });
      if (req.method() === 'POST' && url.pathname === '/rest/v1/aine_data')
        return route.fulfill({ status: 201, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify([{ updated_at: new Date().toISOString() }]) });
      return route.fulfill({ status: 404, headers: cors,
        contentType: 'application/json', body: JSON.stringify({ message: 'Unexpected data request' }) });
    });
    try {
      await page.locator('#tab-ajustes').click();
      await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
    await page.locator('.active-page [data-action="sync-login"]').waitFor({ state: 'visible' });
      await page.locator('.active-page [data-action="sync-login"]').click();
      await page.locator('#auth-go').waitFor({ state: 'visible' });
      await page.locator('#auth-email').fill('persona@example.com');
      await page.locator('#auth-pass').fill('contraseña-correcta-123');
      await page.locator('#auth-go').click();
      await page.waitForFunction(() => {
        const session = JSON.parse(localStorage.getItem('aine-supabase-session-v1') || 'null');
        const meta = JSON.parse(localStorage.getItem('aine-sync-meta-v1') || '{}');
        return session?.access_token === 'refreshed-access' &&
          session?.refresh_token === 'rotated-refresh' &&
          session?.user?.id === 'login-user' && meta.userId === 'login-user' &&
          Number(meta.lastSyncedAt) > 0;
      }, undefined, { timeout: 8000 });
      assert.deepEqual(authRequests.map(x => [x.method, x.path, x.query]), [
        ['POST', '/auth/v1/token', '?grant_type=password'],
        ['POST', '/auth/v1/token', '?grant_type=refresh_token'],
      ], 'el token caducado se renueva una sola vez antes de sincronizar');
      assert.equal(authRequests[0].body.email, 'persona@example.com');
      assert.equal(authRequests[0].body.password, 'contraseña-correcta-123');
      assert.ok(dataRequests.some(x => x.method === 'GET' &&
        x.path === '/rest/v1/aine_data' && x.authorization === 'Bearer refreshed-access'),
        'la lectura de la nube usa el token renovado');
      assert.ok(dataRequests.some(x => x.method === 'POST' &&
        x.path === '/rest/v1/aine_data' && x.authorization === 'Bearer refreshed-access' &&
        x.body.user_id === 'login-user'),
        'la primera subida queda asociada al usuario autenticado');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],
  ['auth: cerrar sesión elimina la sesión y conserva los datos locales', async (browser, baseURL) => {
    const seed = seedState();
    const session = { access_token: 'logout-access', refresh_token: 'logout-refresh',
      expires_at: Date.now() + 3600_000,
      user: { id: 'logout-user', email: 'persona@example.com' } };
    const { ctx, page, errors, supabaseCalls } =
      await newPage(browser, baseURL, { seed, session, cloud: seed });
    try {
      await page.locator('#tab-ajustes').click();
      await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').waitFor({ state: 'visible', timeout: 8000 });
      await page.evaluate(() => document.querySelector('.set-link[data-action="push-view"][data-v="cuenta"]')?.click());
      await page.waitForTimeout(450);
      await page.locator('.active-page [data-action="sync-logout"]').waitFor({ state: 'visible' });
      const localBefore = await page.evaluate(() =>
        localStorage.getItem('aine-data-v1'));
      const logoutResponsePromise = page.waitForResponse(res =>
        res.url().includes('/auth/v1/logout') && res.request().method() === 'POST');
      await page.locator('.active-page [data-action="sync-logout"]').click();
      const logoutResponse = await logoutResponsePromise;
      assert.equal(logoutResponse.request().headers().authorization, 'Bearer logout-access',
        'el cierre remoto usa el token de la sesión que se está cerrando');
      await page.waitForFunction(() =>
        localStorage.getItem('aine-supabase-session-v1') === null,
        undefined, { timeout: 8000 });
      assert.ok(supabaseCalls.includes('POST /auth/v1/logout'),
        'se envía la petición de cierre de sesión a Supabase');
      assert.equal(await page.evaluate(() =>
        localStorage.getItem('aine-data-v1')), localBefore,
        'cerrar sesión no borra ni modifica los datos de este aparato');
    await page.locator('.active-page [data-action="sync-login"]').waitFor({ state: 'visible' });
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],
  ['auth: registro con confirmación conserva la oferta de cifrado E2E', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const authRequests = [];
    await ctx.route(/^https:\/\/[^/]+\.supabase\.co\/auth\/v1\/signup(?:\?.*)?$/, async route => {
      const req = route.request();
      authRequests.push({ method: req.method(), body: req.postDataJSON() });
      const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
      };
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      return route.fulfill({ status: 200, headers: cors,
        contentType: 'application/json',
        body: JSON.stringify({ id: 'signup-user', email: 'alta@example.com',
          user: { id: 'signup-user', email: 'alta@example.com' } }) });
    });
    try {
      await page.locator('#tab-ajustes').click();
      await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
    await page.locator('.active-page [data-action="sync-login"]').waitFor({ state: 'visible' });
      await page.locator('.active-page [data-action="sync-login"]').click();
      await page.locator('#auth-toggle').click();
      await page.locator('#auth-e2e').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#auth-e2e').isChecked(), true);
      await page.locator('#auth-email').fill('alta@example.com');
      await page.locator('#auth-pass').fill('contraseña-segura-123');
      await page.locator('#auth-go').click();
      await waitText(page, 'Cuenta creada: confirma el correo', '#toast-root');
      assert.equal(authRequests.length, 1, 'se envía una sola solicitud de registro');
      assert.equal(authRequests[0].method, 'POST');
      assert.equal(authRequests[0].body.email, 'alta@example.com');
      assert.equal(authRequests[0].body.password, 'contraseña-segura-123');
      const meta = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('aine-sync-meta-v1') || '{}'));
      assert.equal(meta.e2eOfferPending, true,
        'la preferencia E2E queda pendiente hasta que confirme el correo');
      assert.equal(await page.evaluate(() =>
        localStorage.getItem('aine-supabase-session-v1')), null,
        'no se inventa una sesión antes de confirmar el correo');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],
  ['auth: recuperación completa desde solicitud hasta contraseña nueva', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const authRequests = [];
    await ctx.route(/^https:\/\/[^/]+\.supabase\.co\/auth\/v1\//, async route => {
      const req = route.request();
      const url = new URL(req.url());
      const cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
      };
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      authRequests.push({ method: req.method(), path: url.pathname,
        body: req.method() === 'GET' ? null : req.postDataJSON() });
      if (url.pathname === '/auth/v1/user' && req.method() === 'GET')
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'recovery-user', email: 'persona@example.com' }) });
      if (url.pathname === '/auth/v1/user' && req.method() === 'PUT')
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'recovery-user', email: 'persona@example.com' }) });
      if (url.pathname === '/auth/v1/recover' && req.method() === 'POST')
        return route.fulfill({ status: 200, headers: cors,
          contentType: 'application/json', body: '{}' });
      return route.fulfill({ status: 404, headers: cors,
        contentType: 'application/json', body: JSON.stringify({ message: 'Unexpected auth request' }) });
    });
    try {
      await page.locator('#tab-ajustes').click();
      await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
    await page.locator('.active-page [data-action="sync-login"]').waitFor({ state: 'visible' });
      await page.locator('.active-page [data-action="sync-login"]').click();
      await page.locator('#auth-email').fill('persona@example.com');
      await page.locator('#auth-recover').click();
      await waitText(page, 'Te hemos enviado un correo', '#toast-root');
      assert.ok(authRequests.some(x => x.method === 'POST' &&
        x.path === '/auth/v1/recover' && x.body.email === 'persona@example.com'),
        'la solicitud de recuperación debe enviar el correo a Supabase');

      // Simula el enlace recibido por correo. El token solo se usa para
      // adoptar la sesión temporal y la URL debe limpiarse inmediatamente.
      await page.goto(baseURL + '?recovery-e2e=1#access_token=recovery-access&refresh_token=recovery-refresh&expires_in=3600&type=recovery');
      await page.locator('#np-pass').waitFor({ state: 'visible' });
      const recoveryUrl = page.url();
      assert.ok(!new URL(recoveryUrl).hash.includes('access_token='),
        `el token debe retirarse de la URL antes de mostrar el formulario: ${recoveryUrl}`);
      await page.locator('#np-pass').fill('contraseña-nueva-segura');
      await page.locator('#np-pass2').fill('no-coincide');
      await page.locator('#np-go').click();
      assert.match(await page.locator('#np-error').innerText(), /no coinciden/,
        'no debe aceptar contraseñas distintas');
      await page.locator('#np-pass2').fill('contraseña-nueva-segura');
      const recoveryPasswords = await page.evaluate(() => ({
        first: document.querySelector('#np-pass')?.value,
        second: document.querySelector('#np-pass2')?.value,
      }));
      assert.equal(recoveryPasswords.first, recoveryPasswords.second,
        `los dos campos deben coincidir antes de guardar: ${JSON.stringify(recoveryPasswords)}`);
      assert.equal(await page.locator('#np-error').innerText(), '',
        'al corregir los campos debe desaparecer el error anterior');
      assert.equal(await page.locator('#np-go').getAttribute('data-busy'), null,
        'editar la contraseña debe permitir reintentar sin esperar el bloqueo anti doble toque');
      await page.locator('#np-go').click();
      // El toast de éxito puede ser sustituido enseguida por el estado
      // de sincronización; la señal estable es que se cierre la hoja tras
      // completar el PUT autenticado.
      await page.locator('#np-pass').waitFor({ state: 'detached', timeout: 8000 });
      assert.ok(authRequests.some(x => x.method === 'PUT' &&
        x.path === '/auth/v1/user' &&
        x.body.password === 'contraseña-nueva-segura'),
        `la contraseña nueva debe enviarse autenticada: ${JSON.stringify(authRequests)}`);
      assert.ok(authRequests.some(x => x.method === 'GET' &&
        x.path === '/auth/v1/user'),
        'el token de recuperación debe validarse consultando el usuario');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],
  ['auth: enlace de recuperación caducado no crea sesión ni abre el formulario', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const authRequests = [];
    await ctx.route(/^https:\/\/[^/]+\.supabase\.co\/auth\/v1\/user(?:\?.*)?$/, async route => {
      const req = route.request();
      authRequests.push({ method: req.method(), authorization: req.headers().authorization || '' });
      return route.fulfill({ status: 401,
        headers: { 'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'apikey, authorization, content-type' },
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Invalid JWT', code: 'bad_jwt' }) });
    });
    try {
      await page.goto(baseURL + '?recovery-expired-e2e=1#access_token=expired-access&refresh_token=expired-refresh&expires_in=3600&type=recovery');
      await waitText(page, 'Tu sesión ha caducado', '#toast-root');
      assert.ok(!new URL(page.url()).hash.includes('access_token='),
        'el token caducado debe retirarse de la URL');
      assert.equal(await page.locator('#np-pass').count(), 0,
        'un token inválido no debe abrir el formulario de contraseña');
      assert.equal(await page.evaluate(() =>
        localStorage.getItem('aine-supabase-session-v1')), null,
        'un token inválido no debe persistirse como sesión');
      assert.deepEqual(authRequests.map(x => x.method), ['GET'],
        'solo se valida el token; no se intenta cambiar la contraseña');
      assert.equal(authRequests[0].authorization, 'Bearer expired-access');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],
  ['v74 Ajustes con cuenta: borrar nube y cuenta plegados, visibles al abrir', async (browser, baseURL) => {
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000, user: { id: 'e2e-user', email: 'e2e@example.com' } };
    // Este escenario comprueba la presentación de Ajustes, no la sincronización remota.
    const { ctx, page } = await newPage(browser, baseURL, { session });
    // La sesión se carga al arrancar, pero el bloque de cuenta solo se
    // renderiza al entrar en Ajustes (la pestaña inicial puede ser Hoy).
    await page.locator('#tab-ajustes').click();
    await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
    await page.locator('.active-page').getByText('Sesión iniciada', { exact: true }).waitFor({ state: 'visible', timeout: 8000 });
    for (let i = 0; i < 3; i++) { const c = page.locator('[data-sheet-close]').first();
      if (!(await c.count())) break; await c.click().catch(() => {}); await page.waitForTimeout(200); }
    // v195: ya estamos en la subpantalla Cuenta; re-tocar Ajustes volvería al índice.
    await page.locator('.active-page details.adv-fold').waitFor({ state: 'attached', timeout: 8000 });
    const fold = page.locator('.active-page details.adv-fold');
    assert.equal(await fold.count(), 1);
    assert.equal(await fold.evaluate(d => d.open), false,
      'las opciones avanzadas empiezan plegadas');
    assert.equal(await fold.locator('[data-action="sync-delete-account"]').count(), 1,
      'la acción de borrar cuenta está dentro del bloque avanzado');
    assert.match(await page.locator('.active-page .enc-line').innerText(), /cifrado de extremo a extremo/i);
    const accountCopy = await page.locator('.active-page .set-group').filter({ has: page.locator('.enc-line') }).innerText();
    assert.match(accountCopy, /Se sincroniza sola cuando hay conexión/i); // v195: ayuda de una línea, resto tras ⓘ
    // v195: el detalle largo vive tras ⓘ (textContent lo incluye).
    const accountInfo = await page.locator('.active-page .set-group').filter({ has: page.locator('.enc-line') }).textContent();
    assert.match(accountInfo, /pendientes|sin conexión/i);
    assert.match(accountInfo, /Sincronizado/i);
    assert.match(accountInfo, /datos locales se conservan aunque cierres sesión/i);
    await fold.locator('summary').click();
    await page.waitForFunction(() => document.querySelector('.active-page details.adv-fold')?.open === true,
      undefined, { timeout: 8000 });
    assert.equal(await fold.locator('[data-action="sync-delete-cloud"]').isVisible(), true,
      'al abrir el bloque aparece la acción de borrar los datos de la nube');
    assert.equal(await fold.locator('[data-action="sync-delete-account"]').isVisible(), true,
      'al abrir el bloque aparece la acción de borrar la cuenta');
    await ctx.close();
  }],
  ['v75 Finanzas: filas de pago con acciones alineadas y sin recorte (320/390)', async (browser, baseURL) => {
    // v262: segundo vencido sembrado; antes el escenario dependía de
    // que el coche (día 5, creado hace 20 días) estuviera vencido hoy.
    const seed = seedState();
    seed.scheduled.push({ id: 'seed-v75-vencido', name: 'Préstamo', date: M.addDays(today, -2),
      amountCents: 3913, kind: 'gasto', accountId: 'banco', category: 'Casa', paidMovementId: null });
    for (const width of [320, 390]) {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width, seed });
      await page.evaluate(() => document.querySelector('#tab-finanzas')?.click()); await page.waitForTimeout(450);
      const filas = await page.evaluate(() => [...document.querySelectorAll('.pay-row:not(.home-coming-row)')].filter(row => row.querySelector('.pay-main') && row.querySelector('.pay-btn') && row.querySelector('.more-btn')).map(row => {
        const q = s => row.querySelector(s)?.getBoundingClientRect();
        const t = q('.pay-main .title'), b = q('.pay-btn'), m = q('.more-btn'), r = row.getBoundingClientRect();
        return { dx: Math.abs(b.left - t.left), dy: Math.abs((b.top + b.height / 2) - (m.top + m.height / 2)),
          right: Math.round(m.right), cabe: m.right <= r.right + 1 && b.right <= r.right + 1 && row.scrollWidth <= row.clientWidth + 1 }; // v195: a 320 Apuntar va bajo el menú
      }));
      const calm = await page.evaluate(() => [...document.querySelectorAll('.pay-row:not(.home-coming-row)')]
        .filter(row => row.classList.contains('pay-calm'))
        .map(row => ({ sinBoton: !row.querySelector('.pay-btn'), chev: !!row.querySelector('.more-btn svg') })));
      for (const f of calm) assert.ok(f.sinBoton && f.chev, 'la fila tranquila no lleva «Apuntar» y el menú es icono (v195)');
      assert.ok(filas.length >= 2, `filas de pago accionables a ${width}`);
      for (const f of filas) {
        assert.ok(f.cabe, `botón dentro de la fila a ${width}`); // v195: fila unificada, Apuntar a la derecha
        if (width > 360) assert.ok(f.dy <= 3, `menú en la misma línea que el botón a ${width}: ${f.dy}px`); // a 320 la fila unificada apila importe/Apuntar
        assert.ok(f.cabe, `sin recorte ni desborde a ${width}`);
      }
      assert.equal(new Set(filas.map(f => f.right)).size, 1, '«⋯» alineado en todas las filas');
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],
  ['v75 Hoy: «Lo que viene» en dos niveles con jerarquía tipográfica', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
    await waitText(page, 'Lo que viene');
    const filas = await page.evaluate(() => [...document.querySelectorAll('.home-coming-row')].map(r => {
      const t = r.querySelector('.title'), d = r.querySelector('.detail'), ct = getComputedStyle(t), cd = getComputedStyle(d);
      return { w: +ct.fontWeight, distinto: ct.color !== cd.color, h: r.getBoundingClientRect().height,
        apilado: d.getBoundingClientRect().top > t.getBoundingClientRect().top };
    }));
    assert.ok(filas.length >= 2);
    for (const f of filas) { assert.ok(f.w >= 600 && f.distinto && f.apilado, JSON.stringify(f)); assert.ok(f.h <= 100, `alto ${f.h}`); }
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v75 Calendario: gráfico anual de 12 meses sin recorte (375/390/430)', async (browser, baseURL) => {
    for (const width of [375, 390, 430]) {
      const { ctx, page } = await newPage(browser, baseURL, { width });
      await page.evaluate(() => document.querySelector('#tab-calendario')?.click()); await page.waitForTimeout(450);
      await page.locator('.cal-year-fold > summary').click(); await page.waitForTimeout(450); // v260: plegable en la página
      const o = await page.evaluate(() => { const b = document.querySelector('.bars:not(.weeks)');
        return { sobra: b.scrollWidth - b.clientWidth, cortada: [...b.querySelectorAll('.lab')].some(l => l.scrollWidth > l.clientWidth),
          min: Math.min(...[...b.querySelectorAll('.bar-col')].map(c => c.getBoundingClientRect().width)) }; });
      assert.ok(o.sobra <= 1, `sin scroll horizontal a ${width}: sobran ${o.sobra}px`);
      assert.equal(o.cortada, false, `etiquetas completas a ${width}`);
      assert.ok(o.min >= 24 - .5, `objetivo táctil ≥24px a ${width}: ${o.min}`);
      await ctx.close();
    }
  }],
  ['v75/v242 barra YouTube: sin nombres, iconos enteros de 320 a 430', async (browser, baseURL) => {
    for (const width of [320, 375, 390, 430]) {
      const { ctx, page } = await newPage(browser, baseURL, { width });
      const barra = await page.evaluate(() => [...document.querySelectorAll('#tabbar .tab')]
        .map(b => ({ nombre: b.getAttribute('aria-label'), texto: b.textContent.trim(),
          ico: b.querySelector('.svg-ico')?.getBoundingClientRect().width,
          alto: b.getBoundingClientRect().height })));
      assert.deepEqual(barra.map(b => b.nombre),
        ['Hoy', 'Calendario', 'Añadir. Pulsación larga: bote de hoy', 'Finanzas', 'Ajustes'], `nombres accesibles a ${width}`);
      assert.deepEqual(barra.map(b => b.texto), ['','','','',''], `sin nombres visibles v242 a ${width}`);
      assert.ok(barra.every(b => b.ico >= 18 && b.ico <= 27), `iconos 26px (trisquel 18 en círculo) a ${width}: ${JSON.stringify(barra)}`);
      assert.ok(barra.every(b => b.alto >= 44), `objetivo táctil ≥44 a ${width}`);
      await ctx.close();
    }
  }],
  ['v75 hoja Añadir y Ajustes: sin descripción en Cerrar el día y ayudas atenuadas', async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL, { width: 390 });
    await page.click('#tab-anadir'); await page.waitForTimeout(450);
    assert.equal(await page.locator('.add-hero .menu-detail').count(), 0);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('#tab-ajustes')?.click()); await page.waitForTimeout(450);
    await page.locator('.set-link[data-action="push-view"][data-v="dinero"]').click(); await page.waitForTimeout(450);
    const h = await page.evaluate(() => { const dim = getComputedStyle(document.querySelector('.set-foot')).color;
      return [...document.querySelectorAll('.set-hint')].map(e => ({ ok: getComputedStyle(e).color === dim && parseFloat(getComputedStyle(e).fontSize) <= 14 })); });
    assert.ok(h.length >= 2 && h.every(x => x.ok), 'ayudas sueltas en tono secundario y tamaño pequeño');
    await ctx.close();
  }],
  ['v261 pulsación larga en Añadir abre Bote de hoy sin hoja', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
    const box = await page.locator('#tab-anadir').boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(450);
    assert.ok(await page.locator('.add-grid').count(), 'toque normal abre la hoja con rejilla');
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    await page.evaluate(() => {
      const el = document.querySelector('#tab-anadir');
      const r = el.getBoundingClientRect();
      const opts = { pointerId: 7, isPrimary: true, pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true };
      el.dispatchEvent(new PointerEvent('pointerdown', opts));
      setTimeout(() => el.dispatchEvent(new PointerEvent('pointerup', opts)), 650);
    });
    await page.waitForTimeout(1100);
    const sheet = await page.evaluate(() => document.querySelector('.sheet')?.textContent || '');
    assert.match(sheet, /Bote/, 'la pulsación larga abre Bote de hoy');
    assert.equal(await page.locator('.add-grid').count(), 0, 'sin pasar por la hoja Añadir');
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v93 importar CSV del banco: revisar, importar sin repetir, mantener el saldo y deshacer', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const before = await storedState(page);
    const banco = before.accounts.find(a => a.id === 'banco');
    const existing = before.movements.find(m => m.kind === 'gasto' && m.accountId === 'banco');
    const dmy = d => d.split('-').reverse().join('/');
    const eur = c => (c / 100).toFixed(2).replace('.', ',');
    const csv = ['Cuenta ES00 0000;;;;',
      'Fecha;Concepto;Importe;Divisa;Saldo',
      `${dmy(today)};COMPRA TARJ. 5489 MERCADONA VALENCIA;-23,45;EUR;1.000,00`,
      `${dmy(today)};COMPRA TARJ. 5489 MERCADONA VALENCIA;-23,45;EUR;1.023,45`,
      `${dmy(existing.date)};${existing.note || 'ya apuntado'};-${eur(existing.amountCents)};EUR;900,00`,
      `${dmy(banco.openingDate)};ANTES DEL SALDO;-10,00;EUR;900,00`,
      `${dmy(today)};NOMINA EMPRESA SL;1.850,00;EUR;2.000,00`,
      `${dmy(today)};PAGO EN USD;-5,00;USD;2.000,00`,
      'Total;;;;'].join('\r\n');
    await page.evaluate(() => document.querySelector('#tab-ajustes')?.click()); await page.waitForTimeout(450);
    await page.setInputFiles('#import-csv-file', { name: 'movimientos.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
    await page.waitForSelector('#csv-list .csv-row', { timeout: 5000 });
    const sheet = await sheetText(page);
    assert.match(sheet, /4 para importar/);
    assert.match(sheet, /1 ya los tienes/);
    assert.match(sheet, /1 en otra divisa/);
    assert.match(sheet, /1 fila omitida/);
    assert.equal(await page.locator('#csv-list .csv-tag.dup').count(), 1, 'el ya apuntado se marca y queda sin elegir');
    assert.equal(await page.locator('#csv-keep').isVisible(), true, 'hay una fila anterior al saldo fijado');
    // Elegir categoría en un comercio la propaga al mismo comercio sin tocar.
    const first = page.locator('select[data-csv-cat]').first();
    const idx = await first.getAttribute('data-csv-cat');
    await first.selectOption('Comida');
    const other = await page.locator('.csv-row', { hasText: 'MERCADONA' }).locator('select').evaluateAll(els => els.map(e => e.value));
    assert.deepEqual(other, ['Comida', 'Comida'], `propagada desde la fila ${idx}`);
    const bal0 = M.accountBalance(before, before.accounts.find(a => a.id === 'banco'));
    await page.click('#csv-go');
    await page.waitForTimeout(600);
    const after = await storedState(page);
    assert.equal(after.movements.length, before.movements.length + 4);
    const added = after.movements.filter(m => !before.movements.some(b => b.id === m.id));
    assert.ok(added.every(m => m.accountId === 'banco' && m.origin === 'manual' && m.link === null));
    assert.deepEqual(added.map(m => m.amountCents).sort((a, b) => a - b), [1000, 2345, 2345, 185000]);
    assert.equal(added.filter(m => m.category === 'Comida').length, 2);
    assert.equal(after.movements.filter(m => m.date === existing.date && m.amountCents === existing.amountCents).length, 1, 'no repite lo ya apuntado');
    // La fila anterior al saldo fijado no mueve el saldo (se mantiene); el resto sí.
    const bal1 = M.accountBalance(after, after.accounts.find(a => a.id === 'banco'));
    assert.equal(bal1, bal0 - 2345 - 2345 + 185000);
    // Un solo «Deshacer» lo quita todo.
    await page.click('#toast-undo'); await page.waitForTimeout(500);
    const undone = await storedState(page);
    assert.equal(undone.movements.length, before.movements.length);
    assert.equal(M.accountBalance(undone, undone.accounts.find(a => a.id === 'banco')), bal0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],
  ['ledger: cola IndexedDB durable, idempotente y recuperable tras recarga', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    const setup = await page.evaluate(async () => {
      const dbName = 'aine-ledger-queue-e2e';
      await new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase(dbName);
        req.onsuccess = resolve; req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('DB E2E bloqueada'));
      });
      const { createLedgerQueue } = await import('/experimental/ledger-queue.js');
      const queue = createLedgerQueue({ dbName });
      const operation = {
        kind: 'commit',
        id: '73000000-0000-4000-8000-000000000001',
        userId: '71000000-0000-4000-8000-000000000001', accountEpoch: 3, createdAt: 1797500000000,
        expectedSnapshotVersion: 8,
        snapshot: { v: 1, purpose: 'snapshot', ct: 'opaque-snapshot-ciphertext' },
        batches: [{
          batch_id: '74000000-0000-4000-8000-000000000001',
          payload: { v: 1, purpose: 'aine-ledger-batch-v1', ct: 'opaque-batch-ciphertext', iv: 'fixed-iv' },
        }],
      };
      const invalid = [];
      for (const bad of [
        { ...operation, snapshot: 'not-an-object' },
        { ...operation, batches: [{ batch_id: '74000000-0000-4000-8000-000000000002', payload: null }] },
        { ...operation, snapshot: { blob: 'x'.repeat(5 * 1024 * 1024 + 1) } },
        { ...operation, batches: Array.from({ length: 9 }, (_, i) => ({
          batch_id: '74000000-0000-4000-8000-' + String(i + 10).padStart(12, '0'),
          payload: { blob: 'x'.repeat(250 * 1024) },
        })) },
        { ...operation, batches: [{ batch_id: '74000000-0000-4000-8000-000000000004',
          payload: { blob: 'x'.repeat(256 * 1024 + 1) } }] },
        { ...operation, snapshot: { value: Number.NaN } },
      ]) {
        try { await queue.enqueue(bad); invalid.push('accepted'); }
        catch (e) { invalid.push(e.message); }
      }
      const first = await queue.enqueue(operation);
      const replay = await queue.enqueue(operation);
      let collision = '';
      try { await queue.enqueue({ ...operation, snapshot: { ct: 'different' } }); }
      catch (e) { collision = e.message; }
      return { first, replay, collision, invalid, original: operation,
        beforeReload: await queue.list('71000000-0000-4000-8000-000000000001'), count: await queue.count('71000000-0000-4000-8000-000000000001') };
    });
    assert.equal(setup.invalid.length, 6);
    assert.ok(setup.invalid.every(x => x !== 'accepted'));
    assert.equal(setup.first.replay, false);
    assert.equal(setup.replay.replay, true);
    assert.match(setup.collision, /AINE_QUEUE_ID_REUSED/);
    assert.equal(setup.count, 1);
    assert.deepEqual(setup.beforeReload, [setup.original]);

    await page.reload();
    const afterReload = await page.evaluate(async () => {
      const { createLedgerQueue } = await import('/experimental/ledger-queue.js');
      const queue = createLedgerQueue({ dbName: 'aine-ledger-queue-e2e' });
      const userId = '71000000-0000-4000-8000-000000000001';
      const rows = await queue.list(userId);
      const exact = await queue.get('73000000-0000-4000-8000-000000000001', userId);
      const wrongAccount = await queue.get('73000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000002');
      const wrongAck = await queue.acknowledge('73000000-0000-4000-8000-000000000001', '72000000-0000-4000-8000-000000000002');
      const acknowledged = await queue.acknowledge('73000000-0000-4000-8000-000000000001', userId);
      return { rows, exact, wrongAccount, wrongAck, acknowledged, count: await queue.count(userId),
        missingAfterAck: await queue.get('73000000-0000-4000-8000-000000000001', userId) };
    });
    assert.deepEqual(afterReload.rows, [setup.original], 'la petición exacta sobrevive a recarga');
    assert.deepEqual(afterReload.exact, setup.original);
    assert.equal(afterReload.wrongAccount, null);
    assert.equal(afterReload.wrongAck, false);
    assert.equal(afterReload.acknowledged, true);
    assert.equal(afterReload.count, 0);
    assert.deepEqual(afterReload.missingAfterAck, setup.original,
      'el acknowledge conserva el cuerpo confirmado para auditoría durable');

    const reset = await page.evaluate(async () => {
      const { createLedgerQueue } = await import('/experimental/ledger-queue.js');
      const queue = createLedgerQueue({ dbName: 'aine-ledger-queue-e2e' });
      const op = { kind: 'reset', id: '75000000-0000-4000-8000-000000000001',
        userId: '71000000-0000-4000-8000-000000000001', accountEpoch: 3, createdAt: 1797500000001 };
      await queue.enqueue(op);
      return queue.list('71000000-0000-4000-8000-000000000001');
    });
    assert.deepEqual(reset, [{ kind: 'reset',
      id: '75000000-0000-4000-8000-000000000001',
      userId: '71000000-0000-4000-8000-000000000001', accountEpoch: 3, createdAt: 1797500000001 }]);

    const races = await page.evaluate(async () => {
      const dbName = 'aine-ledger-queue-race-e2e';
      await new Promise((resolve, reject) => {
        const req = indexedDB.deleteDatabase(dbName);
        req.onsuccess = resolve; req.onerror = () => reject(req.error);
        req.onblocked = () => reject(new Error('DB race E2E bloqueada'));
      });
      const { createLedgerQueue } = await import('/experimental/ledger-queue.js');
      const a = createLedgerQueue({ dbName }), b = createLedgerQueue({ dbName });
      const same = { kind: 'reset', id: '76000000-0000-4000-8000-000000000001',
        userId: '71000000-0000-4000-8000-000000000001', accountEpoch: 3, createdAt: 1797500000002 };
      const sameResults = await Promise.all([a.enqueue(same), b.enqueue(same)]);
      const conflictId = '77000000-0000-4000-8000-000000000001';
      const left = { ...same, id: conflictId, createdAt: 1797500000003 };
      const right = { ...left, accountEpoch: 4 };
      const conflictResults = await Promise.allSettled([a.enqueue(left), b.enqueue(right)]);
      let unavailable = '';
      try { createLedgerQueue({ indexedDBImpl: null }); }
      catch (e) { unavailable = e.message; }
      return { sameResults, conflictResults: conflictResults.map(x =>
        x.status === 'fulfilled' ? { status: x.status, value: x.value }
          : { status: x.status, message: x.reason.message }),
        count: await a.count('71000000-0000-4000-8000-000000000001'), rows: await a.list('71000000-0000-4000-8000-000000000001'), unavailable };
    });
    assert.deepEqual(races.sameResults.map(x => x.replay).sort(), [false, true]);
    assert.equal(races.conflictResults.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(races.conflictResults.filter(x => x.status === 'rejected' &&
      /AINE_QUEUE_ID_REUSED/.test(x.message)).length, 1);
    assert.equal(races.count, 2, 'una carrera con ID colisionado no debe crear una segunda operación');
    assert.match(races.unavailable, /IndexedDB no está disponible/);
    assert.deepEqual(races.rows.map(x => x.id).sort(), [
      '76000000-0000-4000-8000-000000000001',
      '77000000-0000-4000-8000-000000000001',
    ]);

    // Ciclo real de preparación E2E -> cifrado -> IndexedDB -> recarga.
    const prepared = await page.evaluate(async () => {
      const { createE2ESession, encryptWithSession, decryptLedgerBatch } = await import('/crypto.js');
      const { createLedgerQueue } = await import('/experimental/ledger-queue.js');
      const { enqueueLedgerCommit } = await import('/experimental/ledger-commit.js');
      const userId = '71000000-0000-4000-8000-000000000001';
      const session = await createE2ESession('browser durable commit integration passphrase');
      const snapshot = await encryptWithSession(session, { v: 1, movements: [], tombstones: [] });
      const queue = createLedgerQueue({ dbName: 'aine-ledger-commit-e2e' });
      const result = await enqueueLedgerCommit({
        queue, session, userId, activeUserId: userId, accountEpoch: 6,
        expectedSnapshotVersion: 14, snapshot,
        remoteTombstones: [{ c: 'movements', id: 'already-remote', at: 10 }],
        mergedTombstones: [
          { c: 'movements', id: 'already-remote', at: 10 },
          { c: 'accounts', id: 'deleted-account', at: 20 },
        ],
        createId: () => crypto.randomUUID(), createdAt: 1797500000004,
      });
      const operation = await queue.get(result.id, userId);
      const decoded = await Promise.all(operation.batches.map(batch =>
        decryptLedgerBatch(session, batch.payload, {
          userId, accountEpoch: 6, batchId: batch.batch_id,
        })));
      return { result, operation, decoded };
    });
    assert.equal(prepared.result.stored, true);
    assert.equal(prepared.result.batchCount, 1);
    assert.equal(prepared.result.tombstoneCount, 1);
    assert.equal(prepared.operation.kind, 'commit');
    assert.equal(prepared.operation.expectedSnapshotVersion, 14);
    assert.deepEqual(prepared.decoded, [[{ c: 'accounts', id: 'deleted-account', at: 20 }]]);
    await page.reload();
    const durableCommit = await page.evaluate(async id => {
      const { createLedgerQueue } = await import('/experimental/ledger-queue.js');
      const queue = createLedgerQueue({ dbName: 'aine-ledger-commit-e2e' });
      return queue.get(id, '71000000-0000-4000-8000-000000000001');
    }, prepared.result.id);
    assert.deepEqual(durableCommit, prepared.operation, 'el commit cifrado completo sobrevive a recarga');
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['ledger retirado del runtime: sin fila de diagnóstico ni RPC, flag huérfano intacto',
  async (browser, baseURL) => {
    const session = { access_token: 'e2e-access-token',
      expires_at: Date.now() + 3600_000,
      user: { id: 'a1000000-0000-4000-8000-000000000001',
        email: 'piloto@example.com' } };
    const { ctx, page, errors, supabaseCalls } = await newPage(browser,
      baseURL, { session, cloud: seedState() });
    const ajustes = async pg => {
      await pg.waitForSelector('#sync-choose-cancel', { timeout: 3000 })
        .catch(() => {});
      const cancel = pg.locator('#sync-choose-cancel');
      if (await cancel.count()) {
        await cancel.click().catch(() => {}); await pg.waitForTimeout(400);
      }
      for (let i = 0; i < 3; i++) {
        const c = pg.locator('[data-sheet-close]').first();
        if (!(await c.count())) break;
        await c.click().catch(() => {}); await pg.waitForTimeout(350);
      }
      await pg.evaluate(() =>
        document.querySelector('#tab-ajustes')?.click());
      await pg.waitForTimeout(450);
      await pg.locator('.set-link[data-action="push-view"][data-v="avanzado"]').click();
      await pg.waitForTimeout(450);
      // v250 P2-20: la jerga vive tras «Modo diagnóstico» plegado.
      await pg.evaluate(() => { const d = [...document.querySelectorAll('details')]
        .find(x => x.textContent.includes('Modo diagnóstico')); if (d) d.open = true; });
      await pg.waitForTimeout(200);
    };
    const esperaDiag = async (pg, texto, fase) => {
      // v314: la fila ya no existe; texto es lo que NO debe aparecer.
      const app = await pg.evaluate(() =>
        document.querySelector('#app')?.innerText || '');
      if (!app.includes(texto)) return;
      try { throw new Error('sigue presente'); }
      catch (e) {
        const diag = await pg.evaluate(() => ({
          app: (document.querySelector('#app')?.innerText || '').slice(-1500),
          sheet: (document.querySelector('#sheet-root')?.innerText || '').slice(0, 800),
        })).catch(() => ({}));
        throw new Error(`sin «${texto}» en ${fase}: ${JSON.stringify(diag)} ` +
          `calls=${supabaseCalls.join(',')} errors=${errors.join('|')}`);
      }
    };
    await page.waitForTimeout(800);
    await ajustes(page);
    await esperaDiag(page, 'Sincronización ledger', 'inicial');
    assert.ok(!supabaseCalls.some(c => c.includes('/rpc/')),
      `observación sin RPC ledger: ${supabaseCalls.join(', ')}`);
    // Rollback por flag: tras recargar, observación desactivada.
    await page.evaluate(() =>
      localStorage.setItem('aine-ledger-observe-v1', 'off'));
    await page.reload();
    await page.waitForFunction(() =>
      document.querySelector('#app')?.innerText.trim().length > 0);
    await page.waitForTimeout(500);
    await ajustes(page);
    await esperaDiag(page, 'Sincronización ledger', 'rollback');
    assert.equal(await page.evaluate(() => localStorage.getItem('aine-ledger-observe-v1')), 'off', 'flag huérfano no se borra');
    // Quitar el flag y cerrar/reabrir pestaña: vuelve a observar legacy.
    await page.evaluate(() =>
      localStorage.removeItem('aine-ledger-observe-v1'));
    await page.close();
    const page2 = await ctx.newPage();
    page2.setDefaultTimeout(10000);
    page2.on('pageerror', e => errors.push(e.message));
    await page2.goto(baseURL);
    await page2.waitForFunction(() =>
      document.querySelector('#app')?.innerText.trim().length > 0);
    await page2.waitForTimeout(800);
    await ajustes(page2);
    await esperaDiag(page2, 'Sincronización ledger', 'reapertura');
    assert.ok(!supabaseCalls.some(c => c.includes('/rpc/')),
      `sin RPC ledger tras reapertura: ${supabaseCalls.join(', ')}`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }],

  ['auth/E2E UI: frase errónea sigue bloqueada, la correcta desbloquea y logout olvida',
  async (browser, baseURL) => {
    const seed = seedState();
    const envelope = await encryptState(seed, 'frase correcta de prueba');
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000,
      user: { id: 'a1000000-0000-4000-8000-000000000002',
        email: 'e2e@example.com' } };
    const { ctx, page, errors, supabaseCalls } = await newPage(browser,
      baseURL, { seed, session, cloud: envelope });
    try {
      await page.evaluate(() => localStorage.setItem('aine-sync-meta-v1',
        JSON.stringify({ userId: 'a1000000-0000-4000-8000-000000000002',
          e2e: true, dirty: false })));
      await page.reload();
      await page.waitForFunction(() =>
        document.querySelector('#app')?.innerText.trim().length > 0);
      await page.waitForTimeout(600);
      await page.locator('#tab-ajustes').click();
      await page.locator('.set-link[data-action="push-view"][data-v="cuenta"]').click(); await page.waitForTimeout(450);
      const e2eBtn = page.locator('.active-page [data-action="sync-e2e"]');
      await e2eBtn.waitFor({ state: 'visible' });
      assert.match(await e2eBtn.innerText(), /Desbloquear el cifrado/);
      await e2eBtn.click();
      await page.locator('#e2e-unlock').click();
      await page.locator('#e2e-secret').fill('frase equivocada de prueba');
      await page.waitForTimeout(450);
      await page.locator('#e2e-unlock-go').click();
      // La frase errónea no debe contar como desbloqueo: Ajustes
      // sigue ofreciendo desbloquear, no «Cifrado activado».
      await waitText(page, 'no abre tus datos', '#toast-root');
      await page.waitForTimeout(600);
      assert.match(await page.locator('.active-page [data-action="sync-e2e"]').innerText(),
        /Desbloquear el cifrado/, 'frase errónea no desbloquea');
      await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('#app')?.inert);
      await page.locator('.active-page [data-action="sync-e2e"]').click();
      await page.locator('#e2e-unlock').click();
      await page.waitForTimeout(600);
      await page.locator('#e2e-secret').fill('frase correcta de prueba');
      await page.waitForTimeout(450);
      await page.locator('#e2e-unlock-go').click();
      await page.waitForFunction(() =>
        document.querySelector('.active-page [data-action="sync-e2e"]')
          ?.textContent.includes('Cifrado activado'), undefined,
        { timeout: 8000 });
      assert.ok(!supabaseCalls.some(c => c.includes('/rpc/')),
        `sin RPC ledger: ${supabaseCalls.join(', ')}`);
      const localBefore = await page.evaluate(() =>
        localStorage.getItem('aine-data-v1'));
      const cancel = page.locator('#sync-choose-cancel');
      if (await cancel.count()) { await cancel.click(); await page.waitForTimeout(450); }
      await page.locator('.active-page [data-action="sync-logout"]').click();
      await page.waitForFunction(() =>
        localStorage.getItem('aine-supabase-session-v1') === null,
        undefined, { timeout: 8000 });
      assert.equal(await page.evaluate(() =>
        localStorage.getItem('aine-data-v1')), localBefore,
        'logout conserva los datos locales');
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],
  ['backup/rollback UI: exportar, importar la copia y restaurar la automática',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    try {
      await page.locator('#tab-ajustes').click();
      await page.locator('.set-link[data-action="push-view"][data-v="datos"]').click(); await page.waitForTimeout(450);
      const downloadPromise = page.waitForEvent('download');
      await page.locator('.active-page [data-action="export"]').click();
      const download = await downloadPromise;
      const path = await download.path();
      const { readFile } = await import('node:fs/promises');
      const exported = await readFile(path, 'utf8');
      const parsed = JSON.parse(exported);
      assert.ok(parsed.data?.movements?.length > 0,
        'la copia exportada trae los movimientos');
      // Mutar lo local y recargar: importar la copia debe revertirlo y
      // dejar lo mutado en la copia automática (rollback).
      await page.evaluate(() => {
        const st = JSON.parse(localStorage.getItem('aine-data-v1'));
        st.movements[0].note = 'MARCA-ROLLBACK';
        localStorage.setItem('aine-data-v1', JSON.stringify(st));
      });
      await page.reload();
      await page.waitForFunction(() =>
        document.querySelector('#app')?.innerText.trim().length > 0);
      await page.locator('#tab-ajustes').click();
      await page.setInputFiles('#import-file',
        { name: 'aine-copia.json', mimeType: 'application/json',
          buffer: Buffer.from(exported, 'utf8') });
      await page.locator('#imp-yes').waitFor({ state: 'visible' });
      await page.locator('#imp-yes').click();
      await page.waitForFunction(() =>
        !localStorage.getItem('aine-data-v1').includes('MARCA-ROLLBACK'),
        undefined, { timeout: 8000 });
      // Rollback: la copia automática previa trae lo mutado de vuelta.
      await page.locator('.set-link[data-action="push-view"][data-v="datos"]').click(); await page.waitForTimeout(450);
      await page.locator('[data-action="restore-auto"]').first()
        .waitFor({ state: 'visible', timeout: 8000 });
      await page.locator('[data-action="restore-auto"]').first().click();
      await page.locator('#imp-yes').waitFor({ state: 'visible' });
      await page.locator('#imp-yes').click();
      await page.waitForFunction(() =>
        localStorage.getItem('aine-data-v1').includes('MARCA-ROLLBACK'),
        undefined, { timeout: 8000 });
      assert.deepEqual(errors, []);
    } finally { await ctx.close(); }
  }],

  // v194 · Fase 2 auditoría v192, punto 6: ningún botón/enlace/campo
  // visible sin nombre accesible, en las 4 pestañas y la hoja Añadir.
  // Visible = checkVisibility + rectángulo; fuera aria-hidden (acciones
  // del swipe), inert (fondo tras la hoja) y visually-hidden. El nombre
  // sale de aria-label/labelledby, etiqueta asociada o texto; el
  // placeholder no cuenta como nombre.
  ['v194 nombres accesibles: sin botón/enlace/campo visible sin nombre',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
    const unnamed = () => page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('button,a[href],input,select,textarea')) {
        if (el.closest('[aria-hidden="true"],[inert],.visually-hidden')) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        const labelledby = (el.getAttribute('aria-labelledby') || '').split(/\s+/)
          .map(id => document.getElementById(id)?.innerText.trim() || '').join(' ').trim();
        const name = (el.getAttribute('aria-label') || '').trim() || labelledby
          || (el.id && document.querySelector(`label[for="${el.id}"]`)?.innerText.trim())
          || el.closest('label')?.innerText.trim()
          || (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(el.type) ? el.value.trim() : '')
          || (el.tagName === 'BUTTON' || el.tagName === 'A' ? el.innerText.trim() : '');
        if (!name) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}#${el.id}[data-action="${el.dataset.action || ''}"]`);
      }
      return out;
    });
    const fallos = [];
    for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
      await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
      await page.waitForTimeout(400);
      for (const u of await unnamed()) fallos.push(`${tab}: ${u}`);
    }
    await page.evaluate(() => document.querySelector('#tab-hoy')?.click());
    await page.waitForTimeout(300);
    await page.click('#tab-anadir'); await page.waitForTimeout(450);
    for (const u of await unnamed()) fallos.push(`anadir: ${u}`);
    assert.deepEqual(fallos, [], 'elementos visibles sin nombre accesible:\n' + fallos.join('\n'));
    assert.deepEqual(errors, []); await ctx.close();
  }],

  // v194 · puntos 1-2 a 320px: texto del contenido ≥12px (la etiqueta de
  // la barra inferior queda acotada por ancho para no elipsar
  // «Calendario»: la barra no se toca salvo objetivo táctil, y a ≥353px
  // ya mide 12px), segmentados ≥44 de alto, celdas de día y tira semanal
  // ≥44×44 reales y zona táctil de las barras anuales ≥44 con pseudo.
  ['v194 a 320: mínimo 12px y objetivos táctiles ≥44',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 320 });
    const smallText = () => page.evaluate(() => {
      const out = new Map();
      const walker = document.createTreeWalker(document.querySelector('#app'), NodeFilter.SHOW_TEXT);
      for (let n; (n = walker.nextNode());) {
        const t = n.textContent.trim(); if (!t) continue;
        const el = n.parentElement;
        if (!el || el.closest('script,style,svg,[aria-hidden="true"],[inert],.visually-hidden')) continue;
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        // v219 A5: suelo 12px sin excepción, también el importe.
        if (fs < 12)
          out.set(`${el.className}|${fs}`, `${el.className} ${fs}px «${t.slice(0, 24)}»`);
      }
      return [...out.values()];
    });
    // Hoy + tira semanal abierta.
    await page.locator('.week-fold summary').click(); await page.waitForTimeout(300);
    const strip = await page.evaluate(() => {
      const r = document.querySelector('.week-strip .day').getBoundingClientRect();
      return [r.width, r.height];
    });
    assert.ok(strip[0] >= 44 && strip[1] >= 44, `tira semanal a 320: ${strip}`);
    assert.deepEqual(await smallText(), [], 'Hoy: texto <12px');
    // Calendario: celda, barras y clic por centro más cercano.
    await page.click('#tab-calendario'); await page.waitForTimeout(400);
    const dayRect = await page.evaluate(() => {
      const day = document.querySelector('.cal .day:not([data-side-day])').getBoundingClientRect();
      return [day.width, day.height];
    });
    await page.locator('.cal-year-fold > summary').click(); await page.waitForTimeout(450); // v260: plegable en la página
    const cal = await page.evaluate(() => {
      const bar = document.querySelector('.bars:not(.weeks) .bar-col');
      const pseudoW = parseFloat(getComputedStyle(bar, '::after').width);
      const lab = document.querySelector('.bars:not(.weeks) .lab');
      return { pseudoW,
        labFs: parseFloat(getComputedStyle(lab).fontSize),
        labClip: lab.scrollWidth - lab.clientWidth };
    });
    cal.day = dayRect;
    assert.ok(cal.day[0] >= 44 && cal.day[1] >= 44, `celda a 320: ${cal.day}`);
    assert.ok(cal.pseudoW >= 44, `zona táctil barra anual: ${cal.pseudoW}`);
    assert.ok(cal.labFs >= 12 && cal.labClip <= 1, `etiqueta gráfico: ${JSON.stringify(cal)}`);
    assert.deepEqual(await smallText(), [], 'Calendario: texto <12px');
    const mar = page.locator('.active-page .bars:not(.weeks) .bar-col').nth(2);
    await mar.evaluate(el => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(400);
    const box = await mar.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() =>
      document.querySelector('.active-page .bars:not(.weeks) .bar-col.selected .lab')?.innerText), 'Mar',
      'tocar el centro de Mar selecciona Mar, no la vecina del pseudo');
    await page.locator('.cal-year-fold > summary').click(); await page.waitForTimeout(450); // v260: se pliega
    // Texto grande (raíz 23, como Adri): suelo 12 y € sin recortar.
    await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
    await page.waitForTimeout(200);
    const grande = await page.evaluate(() =>
      [...document.querySelectorAll('.cal .day:not([data-side-day]) .meta')].map(el => ({
        t: el.innerText.trim(), fs: parseFloat(getComputedStyle(el).fontSize),
        clip: el.scrollWidth - el.clientWidth })));
    for (const m of grande) {
      assert.ok(m.fs >= 12, `raíz 23: «${m.t}» a ${m.fs}px`);
      assert.ok(m.clip <= 1, `raíz 23: «${m.t}» recortado ${m.clip}px`);
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    // Finanzas y Ajustes: segmentados ≥44 y texto ≥12; un solo Dinero.
    for (const tab of ['finanzas', 'ajustes']) {
      await page.click('#tab-' + tab); await page.waitForTimeout(400);
      if (tab === 'finanzas') { // v261: segmentado dentro de Por categoría plegado
        await page.locator('.fin-cat-fold > summary').click(); await page.waitForTimeout(450);
      }
      if (tab === 'ajustes') { // v195: segmentados en la subpantalla Dinero
        await page.locator('.set-link[data-action="push-view"][data-v="dinero"]').click(); await page.waitForTimeout(450);
      }
      const segs = await page.evaluate(() =>
        [...document.querySelectorAll('.segmented button')]
          .filter(b => b.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
          .map(b => b.getBoundingClientRect().height));
      assert.ok(segs.length && segs.every(h => h >= 44),
        `${tab}: segmentados ${JSON.stringify(segs)}`);
      assert.deepEqual(await smallText(), [], `${tab}: texto <12px`);
    }
    assert.equal(await page.evaluate(() =>
      [...document.querySelectorAll('#app h2')].filter(h => h.textContent.trim() === 'Dinero').length), 1, // v195: h2 bajo el H1 de la subpantalla, no pintado
      'un único grupo Dinero en Ajustes');
    assert.deepEqual(errors, []); await ctx.close();
  }],
  // v196 (fase 4): geometría real en Chromium que sustituye los tests
  // [texto] de CSS de v180-v183, v185-v192 y las medidas de v194/v195.
  // Mismo comportamiento cubierto, medido en el DOM en vez de regex.
  ['geometría v180-v195: barra, calendario, texto grande y lente (sustituye regex CSS)',
  async (browser, baseURL) => {
    const cs = (page, sel, props) => page.evaluate(([s, ps]) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { ...Object.fromEntries(ps.map(p => [p, style[p]])),
        rect: { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height },
        scrollW: el.scrollWidth, clientW: el.clientWidth,
        scrollH: el.scrollHeight, clientH: el.clientHeight };
    }, [sel, props]);
    const px = v => parseFloat(v);

    // --- 390 oscuro: barra V3+S1 (v218), hero/tiles/sobre (v195),
    // barra de estado (v177) y lente sin propiedades individuales (v192).
    {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
      await waitText(page, 'Hoy'); await page.waitForTimeout(350);
      const bar = await cs(page, '#tabbar', ['backgroundColor', 'overflowX', 'overflowY']);
      assert.equal(bar.backgroundColor, 'rgba(15, 15, 15, 0.48)',
        'barra Material opaca v235: surface-container sólido sin cristal');
      // v234 (Adri: v233 seguía transparentándose): un solo material
      // opaco sin backdrop en todo estado; .moving ya ni existe como
      // cambio de material, el fondo no cambia al viajar.
      const moving = await page.evaluate(() => {
        const b = document.querySelector('#tabbar');
        b.classList.add('moving');
        const s = getComputedStyle(b);
        const out = { bg: s.backgroundColor, bf: s.backdropFilter };
        b.classList.remove('moving');
        return out;
      });
      assert.equal(moving.bg, 'rgba(15, 15, 15, 0.48)', 'cristal YouTube en movimiento v245, mismo material');
      assert.match(moving.bf, /blur\(18px\)/, 'cristal único siempre (v243)');
      // v199 (H21, captura de Adri): sin recorte en X — en Safari podía
      // cortar iconos/etiquetas por abajo con texto grande; la lente
      // sigue dentro por clampPillX y se verifica en el escenario v199.
      assert.equal(bar.overflowX, 'hidden'); assert.equal(bar.overflowY, 'hidden'); // v235: ripple recortado, todo dentro de 80px
      const tab = await cs(page, '#tab-hoy', ['color']);
      assert.equal(tab.color, 'rgb(255, 255, 255)', 'icono activo blanco YouTube v243');
      const pill = await cs(page, '#tabbar .pill-bg',
        ['backgroundColor', 'backgroundImage', 'borderTopLeftRadius', 'translate', 'scale', 'transform']);
      assert.equal(pill.backgroundColor, 'rgba(255, 255, 255, 0.2)', 'pastilla gris YouTube v245');
      assert.equal(pill.borderTopLeftRadius, '20px'); // pastilla 40 de alto v245
      assert.equal(pill.translate, 'none', 'sin translate individual (v192)');
      assert.equal(pill.scale, 'none', 'sin scale individual (v192)');
      assert.match(pill.transform, /matrix/, 'un solo transform');
      assert.equal(await page.evaluate(() => document.querySelector(
        'meta[name="apple-mobile-web-app-status-bar-style"]').content),
        'default', 'barra de estado default también en oscuro v286');
      const hero = await cs(page, '.spend-hero', ['paddingTop', 'paddingBottom']);
      // v219 B: Patrimonio compacto, aire 10/2.
      assert.equal(hero.paddingTop, '10px'); assert.equal(hero.paddingBottom, '2px');
      const tiles = await page.evaluate(() => document.querySelectorAll('.home-tile').length);
      assert.equal(tiles, 0, 'sin tarjeta bajo Mi dinero (v220)');
      const track = await cs(page, '.envelope-track', ['height', 'backgroundColor']);
      if (track) assert.equal(track.height, '8px', 'pista de presupuesto visible');
      // v209: el vencido ya no va en nowrap (con texto grande se metía
      // bajo «Apuntar»); envuelve en su columna y no solapa el botón.
      const overdue = await page.evaluate(() => {
        const d = document.querySelector('.detail-overdue');
        const b = d?.closest('.pay-unified')?.querySelector('.pay-btn');
        if (!d || !b) return null;
        const dr = d.getBoundingClientRect(), br = b.getBoundingClientRect();
        return { ws: getComputedStyle(d).whiteSpace,
          overlap: dr.right > br.left + 1 && dr.bottom > br.top && dr.top < br.bottom };
      });
      if (overdue) {
        assert.equal(overdue.ws, 'normal', 'vencido envuelve en su columna');
        assert.equal(overdue.overlap, false, 'vencido no solapa Apuntar');
      }

      // Calendario: importe legible (v180/v194) y relleno sin doble anillo.
      await page.click('#tab-calendario'); await page.waitForTimeout(400);
      const amt = await cs(page, '.cal .day .meta.amt', ['fontSize', 'letterSpacing']);
      if (amt) {
        // v219 A5: suelo 12px también para el importe de celda.
        assert.ok(px(amt.fontSize) >= 12, `importe calendario ${amt.fontSize}`);
        assert.ok(px(amt.letterSpacing) <= -0.2, `tracking ${amt.letterSpacing}`);
      }
      const card = await cs(page, '.cal-card', ['paddingLeft']);
      assert.equal(card.paddingLeft, '4px'); // v201: la tarjeta cede aire lateral (8px 4px)
      const day = await cs(page, '.cal .day', ['paddingLeft', 'paddingRight']);
      assert.equal(day.paddingLeft, '2px'); assert.equal(day.paddingRight, '2px'); // v260 celdas con aire
      // v309: relleno fijo, sin selector Puntos/Relleno en Ajustes.
      assert.equal(await page.evaluate(() => document.documentElement.dataset.cal), 'relleno');
      await page.click('#tab-ajustes'); await page.waitForTimeout(350);
      await page.locator('.set-link[data-action="push-view"][data-v="apariencia"]').click();
      await page.waitForTimeout(450);
      assert.equal(await page.locator('[data-action="cal-style"]').count(), 0);
      await page.evaluate(() => document.querySelector('#tab-calendario')?.click());
      await page.waitForTimeout(400);
      const todayNum = await cs(page, '.cal .day.today .num', ['backgroundColor', 'boxShadow']);
      assert.equal(todayNum.backgroundColor, 'rgb(0, 102, 214)', 'hoy: círculo azul iOS');
      assert.equal(todayNum.boxShadow, 'none', 'sin doble anillo');
      const todayDay = await cs(page, '.cal .day.today', ['boxShadow']);
      assert.equal(todayDay.boxShadow, 'none');
      const rellenoAmt = await cs(page, '.cal .day .meta.amt', ['opacity']);
      if (rellenoAmt) assert.equal(rellenoAmt.opacity, '1');

      // Finanzas: gráfico con forma (v195) y tabla oculta contenida (v185/v188).
      await page.click('#tab-finanzas'); await page.waitForTimeout(400);
      await page.locator('.informes-link').scrollIntoViewIfNeeded();
      await page.locator('.informes-link').click(); await page.waitForTimeout(500);
      assert.match(await page.locator('.active-page h1').innerText(), /Informes/);
      const outBar = await cs(page, '.fin-chart-bar.out', ['clipPath', 'backgroundImage']);
      if (outBar) {
        assert.notEqual(outBar.clipPath, 'none', 'gastos con punta (forma)');
        assert.doesNotMatch(outBar.backgroundImage, /repeating-linear-gradient/);
      }
      const hiddenTable = await page.evaluate(() => {
        const t = document.querySelector('table.visually-hidden');
        if (!t) return null;
        const s = getComputedStyle(t);
        return { pos: s.position, clip: s.clip, overflow: s.overflow,
          bodyW: document.body.scrollWidth, iw: innerWidth };
      });
      if (hiddenTable) {
        // Contenida: fuera de flujo, recortada y sin ensanchar el body
        // (el rect de una tabla con max-width:1px puede medir más).
        assert.equal(hiddenTable.pos, 'absolute');
        assert.notEqual(hiddenTable.clip, 'auto', 'tabla oculta recortada');
        assert.ok(hiddenTable.bodyW <= hiddenTable.iw + 1, 'body sin ensanchar');
      }
      assert.deepEqual(errors, []); await ctx.close();
    }

    // --- 320 con raíz 23 (texto grande de Adri): v183/v185/v187/v188/v190.
    {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width: 320 });
      await waitText(page, 'Hoy');
      await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
      await page.waitForTimeout(350);
      for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
        await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
        await page.waitForTimeout(350);
        const w = await page.evaluate(() => ({
          body: document.body.scrollWidth, iw: innerWidth }));
        assert.ok(w.body <= w.iw + 1, `${tab} a 320/raíz23: body ${w.body} > ${w.iw}`);
      }
      await page.evaluate(() => document.querySelector('#tab-hoy')?.click());
      await page.waitForTimeout(350);
      // v211 (Adri): sin nombre visible; «Calendario» queda como
      // nombre accesible y el icono crece a 30px entero a 320.
      const label = await page.evaluate(() => {
        const btn = document.querySelector('#tab-calendario');
        const ico = btn.querySelector('.svg-ico').getBoundingClientRect();
        const bar = document.querySelector('#tabbar').getBoundingClientRect();
        return { nombre: btn.getAttribute('aria-label'), texto: btn.textContent.trim(),
          icoW: ico.width, icoH: ico.height, dentro: ico.left >= bar.left && ico.right <= bar.right };
      });
      assert.equal(label.nombre, 'Calendario');
      assert.equal(label.texto, '', 'sin nombres visibles v242 YouTube');
      assert.ok(Math.abs(label.icoW - 26) <= 0.5 && Math.abs(label.icoH - 26) <= 0.5,
        `icono Calendario a 28px v242: ${JSON.stringify(label)}`);
      assert.ok(label.dentro, 'icono entero dentro de la barra a 320');
      const tileStrong = await cs(page, '.home-account-tiles .fin-tile-value', ['fontSize']); // v261: tile de cuenta
      assert.ok(px(tileStrong.fontSize) <= 16.1, // v222: rol importe lista 16px
        `importe desglose acotado por ancho: ${tileStrong.fontSize}`);
      assert.ok(tileStrong.scrollW <= tileStrong.clientW + 1, '€ del desglose sin cortar');
      const monthStrong = await cs(page, '.home-month-tiles .fin-tile-value', ['fontSize']); // v261
      if (monthStrong) assert.ok(px(monthStrong.fontSize) <= 16.1,
        `«Este mes» acotado: ${monthStrong.fontSize}`);
      const rowTitle = await cs(page, '.home-coming-row .title', ['fontSize', 'lineHeight']);
      if (rowTitle) assert.ok(px(rowTitle.lineHeight) >= px(rowTitle.fontSize),
        'título de fila sin líneas pegadas');
      await page.evaluate(() => document.querySelector('#tab-calendario')?.click());
      await page.waitForTimeout(400);
      const metas = await page.evaluate(() =>
        [...document.querySelectorAll('.cal .day .meta')].map(el => ({
          amt: el.classList.contains('amt'),
          fs: parseFloat(getComputedStyle(el).fontSize),
          lh: parseFloat(getComputedStyle(el).lineHeight),
          clip: el.scrollWidth - el.clientWidth })));
      for (const m of metas) {
        // v219 A5: mínimo 12px para toda meta, importe incluido.
        assert.ok(m.fs >= 12 && m.clip <= 1 && m.lh >= m.fs,
          `meta calendario raíz23: ${JSON.stringify(m)}`);
      }
      assert.deepEqual(errors, []); await ctx.close();
    }

    // --- Hoja con título que envuelve (v186) y tema claro (v177).
    {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
      await waitText(page, 'Hoy');
      await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
      await page.click('#tab-anadir'); await page.waitForTimeout(450);
      await page.click('[data-menu="gasto"]'); await page.waitForTimeout(600);
      const h2 = await cs(page, '.sheet-nav h2', ['whiteSpace', 'textOverflow']);
      // v219: título acotado por vw, cabe en una línea sin partir.
      assert.equal(h2.whiteSpace, 'nowrap', 'título de hoja en una línea');
      assert.notEqual(h2.textOverflow, 'ellipsis');
      assert.ok(h2.scrollW <= h2.clientW + 1, '«Nuevo gasto» entero');
      await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
      await page.locator('[data-sheet-close]').first().click().catch(() => {});
      await page.waitForTimeout(400);
      await page.evaluate(() => document.querySelector('#tab-ajustes')?.click());
      await page.waitForTimeout(350);
      await page.locator('.set-link[data-action="push-view"][data-v="apariencia"]').click();
      await page.waitForTimeout(450);
      await page.click('[data-action="theme"][data-v="light"]');
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'light');
      assert.equal(await page.evaluate(() => document.querySelector(
        'meta[name="apple-mobile-web-app-status-bar-style"]').content),
        'default', 'barra de estado en claro');
      assert.deepEqual(errors, []); await ctx.close();
    }

    // --- Horizontal 844x390: hoja de día dentro y líneas que crecen (v189).
    {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width: 844 });
      await page.setViewportSize({ width: 844, height: 390 });
      await waitText(page, 'Hoy'); await page.waitForTimeout(350);
      const amount = await cs(page, '.spend-amount', ['fontSize', 'lineHeight']);
      assert.ok(px(amount.lineHeight) >= px(amount.fontSize),
        `importe Hoy sin recorte: ${amount.fontSize}/${amount.lineHeight}`);
      const h1 = await cs(page, 'header.top h1', ['fontSize', 'lineHeight']);
      assert.ok(px(h1.lineHeight) >= px(h1.fontSize), 'título sin recorte');
      await page.evaluate(() => document.querySelector('#tab-calendario')?.click());
      await page.waitForTimeout(400);
      await page.locator('.cal .day.today').click(); await page.waitForTimeout(600);
      const sheet = await cs(page, '.sheet.detent-day', ['minHeight']);
      assert.ok(sheet.rect.top >= 0, `hoja de día dentro: top ${sheet.rect.top}`);
      assert.ok(sheet.rect.height <= 390, `hoja de día cabe: ${sheet.rect.height}`);
      assert.deepEqual(errors, []); await ctx.close();
    }

    // --- Arrastre de la lente Hoy->Ajustes manteniendo: dentro de la
    // barra y a tamaño real (v184/v191/v192), solo Chromium/CDP.
    {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
      needCDP(page);
      await waitText(page, 'Hoy'); await page.waitForTimeout(400);
      const from = await centerOf(page, '#tab-hoy');
      const to = await centerOf(page, '#tab-ajustes');
      const cdp = await ctx.newCDPSession(page);
      const pt = x => [{ x, y: from.y, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from.x) });
      for (let i = 1; i <= 14; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove',
          touchPoints: pt(from.x + (to.x - from.x) * i / 14) });
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(250); // manteniendo en Ajustes, lente formada
      const lens = await page.evaluate(() => {
        const bar = document.querySelector('#tabbar').getBoundingClientRect();
        const pill = document.querySelector('#tabbar .pill-bg');
        const r = pill.getBoundingClientRect();
        const s = getComputedStyle(pill);
        return { barL: bar.left, barR: bar.right, l: r.left, r: r.right,
          h: r.height, translate: s.translate, scale: s.scale };
      });
      assert.ok(lens.l >= lens.barL - 0.5 && lens.r <= lens.barR + 0.5,
        `lente dentro de la barra: ${JSON.stringify(lens)}`);
      assert.ok(Math.abs(lens.h - 40) <= 1.5, `pastilla YouTube 40 de alto (v245): ${lens.h}`);
      assert.equal(lens.translate, 'none'); assert.equal(lens.scale, 'none');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach(); await page.waitForTimeout(500);
      const settled = await page.evaluate(() => {
        const bar = document.querySelector('#tabbar').getBoundingClientRect();
        const r = document.querySelector('#tabbar .pill-bg').getBoundingClientRect();
        return { barL: bar.left, barR: bar.right, l: r.left, r: r.right };
      });
      assert.ok(settled.l >= settled.barL - 0.5 && settled.r <= settled.barR + 0.5,
        `al asentarse sigue dentro: ${JSON.stringify(settled)}`);
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],
  ['v199 geometría: gráfico y Transferencia sin pegarse a 320 con raíz 23',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 320 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
    await page.click('#tab-finanzas'); await page.waitForTimeout(400);
    await page.locator('.informes-link').scrollIntoViewIfNeeded();
    await page.locator('.informes-link').click(); await page.waitForTimeout(500);
    const geo = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('.fin-chart-col button')]
        .map(b => { const r = document.createRange(); r.selectNodeContents(b);
          return [b.textContent.trim(), Math.ceil(r.getBoundingClientRect().width), b.clientWidth]; });
      const transfer = [...document.querySelectorAll('.quick-actions button')]
        .find(b => b.textContent.includes('Transferencia'));
      return { labels,
        transfer: transfer && [transfer.scrollWidth, transfer.clientWidth] };
    });
    for (const [label, sw, cw] of geo.labels)
      assert.ok(sw <= cw + 1, `etiqueta ${label} desborda: ${sw}>${cw}`);
    assert.ok(geo.transfer && geo.transfer[0] <= geo.transfer[1] + 1,
      `Transferencia desborda: ${JSON.stringify(geo.transfer)}`);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v199/v236 barra flotante Material: separada del borde e iconos enteros a 402 raíz 23 tras scroll',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 402 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
    for (const tab of ['ajustes', 'hoy', 'calendario', 'finanzas']) {
      await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
      await page.waitForTimeout(350);
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(350);
      const g = await page.evaluate(() => {
        const bar = document.querySelector('#tabbar');
        const br = bar.getBoundingClientRect();
        const pill = bar.querySelector('.pill-bg').getBoundingClientRect();
        const parts = [...bar.querySelectorAll('.tab')]
          .map(b => b.querySelector('.ico').getBoundingClientRect());
        return { vh: innerHeight, barTop: br.top, barBottom: br.bottom,
          barH: br.height, pillL: pill.left, pillR: pill.right,
          barL: br.left, barR: br.right,
          worstBottom: Math.max(...parts.map(r => r.bottom)),
          worstTop: Math.min(...parts.map(r => r.top)) };
      });
      assert.ok(Math.abs((g.vh - g.barBottom) - 32) <= 1, // v244: flotante YouTube, hueco 32px
        `${tab}: barra flotante (bottom=${g.barBottom}, vh=${g.vh})`);
      assert.ok(g.worstBottom <= g.barBottom - 2 && g.worstTop >= g.barTop + 2,
        `${tab}: iconos/etiquetas enteros dentro de la barra ${JSON.stringify(g)}`);
      assert.ok(g.pillL >= g.barL - 0.5 && g.pillR <= g.barR + 0.5,
        `${tab}: lente dentro ${JSON.stringify(g)}`);
    }
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v217 V1 estrecho 195/260: sin desborde horizontal ni solape título-importe',
  async (browser, baseURL) => {
    for (const width of [195, 260]) {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width });
      for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
        await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
        await page.waitForTimeout(350);
        const g = await page.evaluate(() => ({
          doc: document.documentElement.scrollWidth - innerWidth,
          body: document.body.scrollWidth - innerWidth }));
        assert.ok(g.doc <= 1 && g.body <= 1, `${width} ${tab}: desborde ${JSON.stringify(g)}`);
      }
      await page.evaluate(() => document.querySelector('#tab-hoy')?.click());
      await page.waitForTimeout(350);
      const overlap = await page.evaluate(() => {
        let bad = 0;
        for (const row of document.querySelectorAll('.home-coming-row,.pay-row')) {
          const t = row.querySelector('.title')?.getBoundingClientRect();
          const a = row.querySelector('.amount')?.getBoundingClientRect();
          if (t && a && t.left < a.right && a.left < t.right && t.top < a.bottom && a.top < t.bottom) bad++;
        }
        return bad;
      });
      assert.equal(overlap, 0, `${width}: filas con título e importe solapados`);
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],
  // CI Linux no tiene SF Pro: sans-serif cae a DejaVu Sans, más ancha que
  // la Noto local, y a 195 el chev de «Vencidos» empujaba el body 8px.
  // Se fuerza esa fuente (donde no exista, sans-serif) y también raíz 19
  // (texto grande): el summary debe envolver, no desbordar ni partir el €.
  // Ajustes, mismo escenario: la fila de estado «Última copia exportada»
  // empujaba el body 17px a raíz 19 (y su chev ya salía de la fila a
  // raíz 16): el texto debe envolver dentro de su fila, chev dentro.
  // Hoy, al quitar content-visibility del aviso de copia (v307) salió
  // el mismo defecto tapado: «Exportar» + «En 7 días» (flex:none,
  // nowrap) dejaban el texto a 0 y el segundo botón empujaba el body
  // 2px a raíz 16 (17px a raíz 19) en Chromium y WebKit de CI. Los
  // botones deben envolver dentro de su fila y el texto seguir visible.
  ['estrecho 195 fuente ancha: Hoy, Finanzas y Ajustes sin desborde, chev dentro',
  async (browser, baseURL) => {
    for (const root of [16, 19]) {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width: 195 });
      await page.evaluate(r => {
        document.documentElement.style.setProperty('--font', '"DejaVu Sans",sans-serif');
        document.documentElement.style.fontSize = r + 'px';
      }, root);
      await page.evaluate(() => document.querySelector('#tab-hoy')?.click());
      await page.waitForTimeout(400);
      const h = await page.evaluate(() => {
        const row = document.querySelector('.active-page .backup-row');
        const rr = row?.getBoundingClientRect();
        const tr = row?.querySelector('.backup-text')?.getBoundingClientRect();
        const btns = [...(row?.querySelectorAll('button') || [])].map(b => {
          const r = b.getBoundingClientRect();
          return { text: b.textContent.trim(), left: r.left, right: r.right,
            clipped: b.scrollWidth > b.clientWidth + 1 };
        });
        return { doc: document.documentElement.scrollWidth - innerWidth,
          body: document.body.scrollWidth - innerWidth,
          hayAviso: !!row, rowLeft: rr?.left, rowRight: rr?.right,
          textWidth: tr?.width, btns };
      });
      assert.ok(h.hayAviso, `raíz ${root}: hay aviso de copia en Hoy`);
      assert.ok(h.doc <= 1 && h.body <= 1,
        `raíz ${root}: Hoy desborda ${JSON.stringify(h)}`);
      assert.equal(h.btns.length, 2, `raíz ${root}: botones del aviso`);
      for (const b of h.btns) {
        assert.ok(b.left >= h.rowLeft - 1 && b.right <= h.rowRight + 1,
          `raíz ${root}: «${b.text}» fuera de su fila ${JSON.stringify(h)}`);
        assert.ok(!b.clipped,
          `raíz ${root}: «${b.text}» recortado ${JSON.stringify(h)}`);
      }
      assert.ok(h.textWidth > 40,
        `raíz ${root}: texto del aviso aplastado ${JSON.stringify(h)}`);
      await page.evaluate(() => document.querySelector('#tab-finanzas')?.click());
      await page.waitForTimeout(400);
      const g = await page.evaluate(() => {
        const s = document.querySelector('.overdue-fold summary');
        const chev = s?.querySelector('.chev')?.getBoundingClientRect();
        const sr = s?.getBoundingClientRect();
        const cr = s?.querySelector('.fold-count')?.getBoundingClientRect();
        return { doc: document.documentElement.scrollWidth - innerWidth,
          body: document.body.scrollWidth - innerWidth,
          hayFold: !!s, chevRight: chev?.right, summaryRight: sr?.right,
          chevTop: chev?.top, countTop: cr?.top, countBottom: cr?.bottom,
          count: s?.querySelector('.fold-count')?.textContent };
      });
      assert.ok(g.hayFold, `raíz ${root}: hay plegable de vencidos`);
      assert.ok(g.doc <= 1 && g.body <= 1,
        `raíz ${root}: desborde ${JSON.stringify(g)}`);
      assert.ok(g.chevRight <= g.summaryRight + 1,
        `raíz ${root}: chev fuera del summary ${JSON.stringify(g)}`);
      assert.ok(g.chevTop >= g.countTop - 1 && g.chevTop < g.countBottom,
        `raíz ${root}: chev no comparte línea con el recuento ${JSON.stringify(g)}`);
      assert.match(g.count, /€/, `raíz ${root}: recuento con importe entero`);
      await page.evaluate(() => document.querySelector('#tab-ajustes')?.click());
      await page.waitForTimeout(400);
      const a = await page.evaluate(() => {
        const rows = [...document.querySelectorAll(
          '.active-page .settings-status-row')].map(row => {
          const rr = row.getBoundingClientRect();
          const gr = row.querySelector('.grow').getBoundingClientRect();
          const cr = row.querySelector('.chev').getBoundingClientRect();
          return { title: row.querySelector('.set-title').textContent,
            rowRight: rr.right, growRight: gr.right,
            chevLeft: cr.left, chevRight: cr.right };
        });
        return { doc: document.documentElement.scrollWidth - innerWidth,
          body: document.body.scrollWidth - innerWidth, rows };
      });
      assert.equal(a.rows.length, 2, `raíz ${root}: filas de estado de Ajustes`);
      assert.ok(a.doc <= 1 && a.body <= 1,
        `raíz ${root}: Ajustes desborda ${JSON.stringify(a)}`);
      for (const r of a.rows) {
        assert.ok(r.chevRight <= r.rowRight + 1,
          `raíz ${root}: chev de «${r.title}» fuera de su fila ${JSON.stringify(r)}`);
        assert.ok(r.growRight <= r.chevLeft + 1,
          `raíz ${root}: texto de «${r.title}» solapa el chev ${JSON.stringify(r)}`);
      }
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],
  ['v217 V2 teclado: la coma se ve entera y cambia el importe',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
    await page.click('#tab-anadir');
    await waitText(page, '¿Qué apuntas?', '#sheet-root');
    await page.locator('#sheet-root [data-menu="gasto"]').click();
    await page.waitForSelector('#sheet-root [data-key=","]');
    const geo = await page.evaluate(() => {
      const k = document.querySelector('#sheet-root [data-key=","]').getBoundingClientRect();
      const save = document.querySelector('#m-save').getBoundingClientRect();
      return { kBottom: k.bottom, saveTop: save.top, vh: innerHeight };
    });
    assert.ok(geo.kBottom <= geo.saveTop + 1, `coma tapada por Guardar: ${JSON.stringify(geo)}`);
    await keypad(page, ['7', ',', '5']);
    assert.match(await sheetText(page), /7,50|7,5/);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v217 S4 Semana: cambiar, navegar, abrir día y volver a Mes',
  async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 390 });
    await page.click('#tab-calendario'); await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() =>
      document.querySelector('[data-action="cal-view"][data-v="mes"]')?.getAttribute('aria-pressed')), 'true');
    await page.locator('[data-action="cal-view"][data-v="semana"]').click();
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() =>
      document.querySelectorAll('.week-day-row').length), 7);
    const first = await page.evaluate(() =>
      document.querySelector('.week-day-row')?.dataset.date);
    await page.locator('[data-action="cal-week"][data-d="7"]').click();
    await page.waitForTimeout(400);
    const next = await page.evaluate(() =>
      document.querySelector('.week-day-row')?.dataset.date);
    assert.notEqual(next, first);
    await page.locator('[data-action="cal-week-today"]').click();
    await page.waitForTimeout(400);
    await page.locator('.week-day-row').first().click();
    await page.waitForTimeout(500);
    assert.ok(await sheetOpen(page), 'la fila de Semana abre la hoja del día');
    await page.mouse.click(195, 36); // la hoja del día se cierra tocando fuera
    await page.waitForFunction(() => !document.querySelector('#sheet-root .sheet'));
    await page.locator('[data-action="cal-view"][data-v="mes"]').click();
    await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => !!document.querySelector('#cal-track')),
      'vuelve a Mes');
    assert.deepEqual(errors, []); await ctx.close();
  }],
  // v219 A1: la hoja de dinero entra entera a 375×667 (también con la
  // raíz 23 del texto grande de Adri): teclado completo visible sin
  // scroll y separación entre bloques/teclas de al menos 8px.
  ['v219 A1 teclado completo sin scroll a 375x667 (gasto/ingreso/transferencia)',
  async (browser, baseURL) => {
    for (const root of [null, 23]) {
      const { ctx, page, errors } = await newPage(browser, baseURL,
        { width: 375, height: 667 });
      if (root) await page.evaluate(r => {
        document.documentElement.style.fontSize = r + 'px';
      }, root);
      for (const menu of ['gasto', 'ingreso', 'transfer']) {
        await page.click('#tab-anadir');
        await waitText(page, '¿Qué apuntas?', '#sheet-root');
        await page.locator(`#sheet-root [data-menu="${menu}"]`).click();
        await page.waitForSelector('#sheet-root .keypad [data-key=","]');
        await page.waitForTimeout(450);
        const g = await page.evaluate(() => {
          const sc = document.querySelector('#sheet-root .sheet-scroll');
          const keys = [...document.querySelectorAll('#sheet-root .keypad button')];
          const blocks = ['.segmented', '.amount-display', '.movement-fields', '.keypad']
            .map(s => document.querySelector('#sheet-root ' + s)?.getBoundingClientRect());
          const save = document.querySelector('#sheet-root .sheet-foot .btn')
            ?.getBoundingClientRect();
          return { scrollH: sc.scrollHeight, clientH: sc.clientHeight,
            keys: keys.length,
            keyBottom: Math.max(...keys.map(k => k.getBoundingClientRect().bottom)),
            keyRowGap: keys[3].getBoundingClientRect().top
              - keys[0].getBoundingClientRect().bottom,
            gaps: blocks.slice(1).map((b, i) => b.top - blocks[i].bottom),
            saveTop: save?.top, vh: innerHeight,
            title: document.querySelector('#sheet-root .sheet-head h2')?.textContent };
        });
        assert.equal(g.keys, 12, `${menu} raíz ${root}: teclado completo`);
        assert.ok(g.scrollH <= g.clientH + 1,
          `${menu} raíz ${root}: sin scroll (${g.scrollH} > ${g.clientH})`);
        assert.ok(g.keyBottom <= g.saveTop - 7 && g.keyBottom <= g.vh,
          `${menu} raíz ${root}: última fila visible ${JSON.stringify(g)}`);
        assert.ok(g.keyRowGap >= 7.5, `${menu}: hueco entre teclas ${g.keyRowGap}`);
        for (const gap of g.gaps)
          assert.ok(gap >= 7.5, `${menu} raíz ${root}: separación ${gap} < 8`);
        await page.locator('#sheet-root [data-sheet-close]').first().click();
        await page.waitForFunction(() => !document.querySelector('#sheet-root .sheet'));
        await page.waitForTimeout(200);
      }
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],
  // v219 A2/A3/A5: barrido de etiquetas a 320-430 — «Transferencia»
  // en una línea (segmentado y acciones de Finanzas), leyenda en 2
  // filas sin huérfano y ninguna letra visible bajo 12px.
  ['v219 barrido 320-430: Transferencia, leyenda sin huérfano y fuente ≥12',
  async (browser, baseURL) => {
    for (const width of [320, 360, 375, 390, 430]) {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width });
      for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes']) {
        await page.evaluate(t => document.querySelector('#tab-' + t)?.click(), tab);
        await page.waitForTimeout(350);
        const small = await page.evaluate(() => {
          const out = [];
          for (const el of document.querySelectorAll('#app .active-page *')) {
            if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
              continue;
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            const fs = parseFloat(getComputedStyle(el).fontSize);
            if (fs < 11.99) out.push([el.className || el.tagName,
              el.textContent.trim().slice(0, 24), fs]);
          }
          return out;
        });
        assert.deepEqual(small, [], `${width} ${tab}: letra bajo 12px`);
        if (tab === 'calendario') {
          const rows = await page.evaluate(() => {
            const tops = [...document.querySelectorAll('.legend > *')]
              .map(el => Math.round(el.getBoundingClientRect().top));
            const byRow = {};
            for (const t of tops) byRow[t] = (byRow[t] || 0) + 1;
            return Object.values(byRow);
          });
          assert.ok(rows.length <= 2 && rows.every(n => n > 1),
            `${width}: leyenda con huérfano ${JSON.stringify(rows)}`);
        }
        if (tab === 'finanzas') {
          const t = await page.evaluate(() => {
            const b = document.querySelector('.quick-actions [data-action="transfer"]');
            const r = document.createRange();
            r.selectNode([...b.childNodes].find(n => n.nodeType === 3
              && n.textContent.trim()));
            const rect = r.getBoundingClientRect();
            return { textW: rect.width, textH: rect.height, cw: b.clientWidth,
              fs: parseFloat(getComputedStyle(b).fontSize) };
          });
          assert.ok(t.textW <= t.cw + 1 && t.textH <= t.fs * 2.6,
            `${width}: Transferencia parte en Finanzas ${JSON.stringify(t)}`);
        }
      }
      await page.evaluate(() => document.querySelector('#tab-anadir')?.click());
      await page.waitForTimeout(400);
      await page.locator('#sheet-root [data-menu="gasto"]').click();
      await page.waitForSelector('#sheet-root .movement-kind');
      await page.waitForTimeout(450);
      const seg = await page.evaluate(() => {
        const b = [...document.querySelectorAll('#sheet-root .movement-kind button')]
          .find(x => x.textContent.trim() === 'Transferencia');
        const r = document.createRange(); r.selectNodeContents(b);
        const rect = r.getBoundingClientRect();
        return { textW: rect.width, textH: rect.height, cw: b.clientWidth,
          fs: parseFloat(getComputedStyle(b).fontSize) };
      });
      assert.ok(seg.textW <= seg.cw + 1 && seg.textH <= seg.fs * 1.5,
        `${width}: Transferencia parte en el segmentado ${JSON.stringify(seg)}`);
      assert.deepEqual(errors, []); await ctx.close();
    }
  }],
  ['v222 vencidos, roles 195-320, barra e importe hoja', async (browser, baseURL) => {
    for (const [width,height] of [[390,844],[375,667]]) {
      const {ctx,page,errors}=await newPage(browser,baseURL,{width,height});
      const g=await page.evaluate(()=>{const pill=document.querySelector('.overdue-pill');const bar=document.querySelector('#tabbar');if(!pill)return null;const r=pill.getBoundingClientRect(),b=bar.getBoundingClientRect();return{top:r.top,bottom:r.bottom,h:r.height,barTop:b.top,vh:innerHeight,label:pill.getAttribute('aria-label')}});
      assert.ok(g&&g.h>=44&&g.bottom<=g.barTop&&g.bottom<=g.vh,`${width}: pastilla ${JSON.stringify(g)}`); assert.match(g.label,/vencidos?.*euros/);
      const bad=(await page.evaluate(measureContrast)).filter(x=>x.el.includes('overdue-pill')); assert.deepEqual(bad,[]);
      await page.click('#tab-anadir');await page.waitForTimeout(300);await page.locator('#sheet-root [data-menu="gasto"]').click();await page.waitForTimeout(450);
      const sh=await page.evaluate(()=>{const sc=document.querySelector('#sheet-root .sheet-scroll');const amt=document.querySelector('#sheet-root .amount-display .amt');const keys=[...document.querySelectorAll('#sheet-root .keypad button')];const save=document.querySelector('#m-save').getBoundingClientRect();return{fs:parseFloat(getComputedStyle(amt).fontSize),scrollH:sc.scrollHeight,clientH:sc.clientHeight,keyBottom:Math.max(...keys.map(k=>k.getBoundingClientRect().bottom)),saveTop:save.top,vh:innerHeight}});
      assert.ok(sh.fs>=(height===667?40:56)&&sh.scrollH<=sh.clientH+1&&sh.keyBottom<=sh.saveTop&&sh.saveTop<sh.vh,`${width}x${height}: hoja ${JSON.stringify(sh)}`);
      assert.deepEqual(errors,[]);await ctx.close();
    }
    for(let width=195;width<=430;width+=5){
      const {ctx,page,errors}=await newPage(browser,baseURL,{width});
      const g=await page.evaluate(()=>{const icons=[...document.querySelectorAll('#tabbar .tab .ico')].map(e=>e.getBoundingClientRect());let overlap=0;for(let i=0;i<icons.length;i++)for(let j=i+1;j<icons.length;j++){const a=icons[i],b=icons[j];if(a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)overlap++;}
        const budgets=[...document.querySelectorAll('.active-page .home-budget')].map(e=>{const t=e.querySelector('small');const r=t.getBoundingClientRect();return{lines:Math.round(r.height/parseFloat(getComputedStyle(t).lineHeight)),trackW:e.querySelector('.envelope-track').getBoundingClientRect().width,rowW:e.getBoundingClientRect().width}});
        const pairs=[...document.querySelectorAll('.active-page .home-account-tiles .fin-tile')].map(e=>[parseFloat(getComputedStyle(e.querySelector('.fin-tile-label')).fontSize),parseFloat(getComputedStyle(e.querySelector('.fin-tile-value')).fontSize)]); // v261
        const small=[];for(const el of document.querySelectorAll('#app .active-page *')){if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const r=el.getBoundingClientRect();if(r.width&&r.height&&parseFloat(getComputedStyle(el).fontSize)<11.99)small.push(el.textContent.trim().slice(0,20));}
        return{overlap,budgets,pairs,small};});
      assert.equal(g.overlap,0,`${width}: iconos barra`);assert.deepEqual(g.small,[],`${width}: <12`);
      if(width<=300)for(const b of g.budgets)assert.ok(b.lines<=2&&b.trackW>=b.rowW-2,`${width}: presupuesto ${JSON.stringify(b)}`);
      for(const [name,amount] of g.pairs)assert.ok(amount>=name,`${width}: importe>=nombre`);
      assert.deepEqual(errors,[]);await ctx.close();
    }
  }],
  // v223 (Adri): bote de 100 € cortado en el calendario/horario.
  // Celda Mes y tira de Hoy con 100 € y 127,55 € a 402 raíz 23:
  // el importe entero dentro de su celda, sin corte.
  ['v223 bote 100 y 127,55 enteros en celda calendario y tira Hoy', async (browser, baseURL) => {
    const seed = seedState();
    const month = today.slice(0, 7);
    const other = `${month}-${today.endsWith('-15') ? '16' : '15'}`;
    M.upsertBote(seed, { date: today, amountCents: 10000, status: 'cobrado', method: 'efectivo' });
    M.upsertBote(seed, { date: other, amountCents: 12755, status: 'cobrado', method: 'efectivo' });
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed, width: 402, height: 874 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '23px'; });
    const measure = () => page.evaluate(() => [...document.querySelectorAll('.day .meta.amt')]
      .filter(e => /100|127/.test(e.textContent)).map(e => {
        const cell = e.closest('.day').getBoundingClientRect();
        const r = document.createRange(); r.selectNodeContents(e);
        const t = r.getBoundingClientRect();
        return { text: e.textContent, left: t.left - cell.left, right: cell.right - t.right,
          fs: parseFloat(getComputedStyle(e).fontSize) };
      }));
    await page.waitForTimeout(400);
    let g = await measure(); // tira Tu semana en Hoy (100 € de hoy)
    assert.ok(g.length >= 1 && g.every(x => x.left >= -0.5 && x.right >= -0.5),
      `Hoy tira: importe cortado ${JSON.stringify(g)}`);
    await page.click('#tab-calendario'); await page.waitForTimeout(500);
    g = await measure(); // Mes: 100 € y 127,55 €
    assert.ok(g.length >= 2 && g.every(x => x.left >= -0.5 && x.right >= -0.5),
      `Calendario Mes: importe cortado ${JSON.stringify(g)}`);
    assert.ok(g.some(x => x.text.includes('100')), `falta 100: ${JSON.stringify(g)}`);
    // Semana (horario): detalle con bote completo sin corte horizontal.
    await page.locator('[data-action="cal-view"][data-v="semana"]').click();
    await page.waitForTimeout(500);
    const week = await page.evaluate(() => [...document.querySelectorAll('.week-day-row .detail')]
      .map(e => ({ text: e.textContent, clip: e.scrollWidth - e.clientWidth })));
    assert.ok(week.every(x => x.clip <= 1), `Semana detalle cortado ${JSON.stringify(week)}`);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  // v225: Tu semana cierra/abre fluido (altura intermedia, no salto),
  // interrumpible a mitad, sin backdrop-filter durante el movimiento;
  // cambiar de día sigue instantáneo, scrim fijo.
  ['v225 animaciones fluidas Tu semana y cambiar día', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL, { width: 402, height: 874 });
    await page.waitForTimeout(400);
    const heights = await page.evaluate(async () => {
      const det = document.querySelector('#week-details');
      const sum = det.querySelector('summary');
      const openH = det.getBoundingClientRect().height;
      sum.click();
      await new Promise(r => setTimeout(r, 90));
      const mid = { h: det.getBoundingClientRect().height, clip: getComputedStyle(det.querySelector('.fold-anim')).clipPath,
        blur: getComputedStyle(document.querySelector('#tabbar')).backdropFilter,
        expanded: sum.getAttribute('aria-expanded') };
      sum.click(); // interrumpir el cierre: reabre desde la altura visual
      await new Promise(r => setTimeout(r, 90));
      const mid2 = det.getBoundingClientRect().height;
      await new Promise(r => setTimeout(r, 500));
      return { openH, mid, mid2, endH: det.getBoundingClientRect().height, open: det.open };
    });
    assert.ok(/inset\(0px 0px (?!0%)/.test(heights.mid.clip), `cierre clip compositable sin height: ${JSON.stringify(heights)}`);
    assert.equal(heights.mid.blur, 'none'); // v292: sin backdrop-filter mientras el plegable se mueve
    assert.equal(heights.mid.expanded, 'false');
    assert.ok(heights.mid2 >= heights.mid.h - 1, `reapertura interrumpida: ${JSON.stringify(heights)}`);
    assert.equal(heights.open, true);
    assert.ok(Math.abs(heights.endH - heights.openH) <= 1, JSON.stringify(heights));
    // Cambiar de día: título cambia al instante, scrim estático, sin slide.
    await page.locator('.week-strip .day.today, .week-strip .day').first().click();
    await page.waitForTimeout(500);
    const before = await page.evaluate(() =>
      document.querySelector('#sheet-root .sheet-head h2')?.textContent);
    await page.locator('[data-sheet-next]').click();
    const mid = await page.evaluate(() => ({
      title: document.querySelector('#sheet-root .sheet-head h2')?.textContent,
      cls: document.querySelector('#sheet-root .sheet')?.className,
      scrim: document.querySelector('#sheet-root .scrim')?.className,
      anim: getComputedStyle(document.querySelector('#sheet-root .sheet')).animationName,
      opacity: getComputedStyle(document.querySelector('#sheet-root .scrim')).opacity }));
    assert.notEqual(mid.title, before, JSON.stringify(mid));
    assert.match(mid.cls, /day-swap/);
    assert.equal(mid.anim, 'none');
    assert.match(mid.scrim, /static/);
    assert.equal(mid.opacity, '1');
    await page.locator('[data-sheet-prev]').click();
    const back = await page.evaluate(() => ({
      title: document.querySelector('#sheet-root .sheet-head h2')?.textContent,
      cls: document.querySelector('#sheet-root .sheet')?.className }));
    assert.equal(back.title, before);
    assert.match(back.cls, /day-swap/);
    assert.deepEqual(errors, []); await ctx.close();
  }],
]
