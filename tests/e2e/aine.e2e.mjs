// Escenarios E2E de Áine (Fase 4 v9): flujos reales en Chromium con el
// seed del modelo. Cada escenario parte de un contexto limpio sembrado.
// Cubren: arranque, barrido anti-undefined, tipos de turno, importes con
// teclado, cerrar día, pagar vencido, persistencia tras recarga, offline
// con service worker y la decisión de sincronización sin base común.
import assert from 'node:assert/strict';
import { measureContrast } from './contrast.mjs';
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
    assert.match(await appText(page), /Saldo total/);
    await sweepUndefined(page, errors);
    // Fase 4: una página por pestaña, sin selectores de sub-vista.
    await page.click('#tab-calendario'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() =>
      document.querySelectorAll('[data-action="calview"],#week-track').length), 0);
    assert.match(await appText(page), /El año en cifras/);
    assert.doesNotMatch(await appText(page), /\bundefined\b|\bNaN\b/);
    await page.click('#tab-finanzas'); await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() =>
      document.querySelectorAll('[data-action="fin-view"]').length), 0);
    for (const t of ['Pagos del mes', 'Por categoría', 'Movimientos', 'Entre todas tus cuentas'])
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
    await page.locator('#sheet-root button', { hasText: 'Trabajado, libre' }).click();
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
    await page.locator('#sheet-root button', { hasText: 'Sale de una cuenta' }).click();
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
      const keys = await caches.keys();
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
            () => document.querySelector('#app')?.innerText.includes('Saldo total'),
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
    const cloud = seedState();
    cloud.movements.push({ id: 'cloud-1', date: today, kind: 'gasto',
      category: 'Ocio', accountId: 'banco', amountCents: 999,
      note: 'Solo en la nube', link: null });
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000,
      user: { id: 'e2e-user', email: 'e2e@example.com' } };
    const { ctx, page, errors, supabaseCalls } = await newPage(browser, baseURL,
      { session, cloud });
    await waitText(page, '¿Qué datos mandan?', '#sheet-root');
    assert.match(await sheetText(page), /Usar la nube/);
    assert.match(await sheetText(page), /Usar este aparato/);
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

  ['v10 punto 1: marcar Ahorro fuera de «puedes gastar» actualiza Hoy', async (browser, baseURL) => {
    const seed = seedState();
    seed.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
      openingDate: today, openingBaselineCents: 0, confirmed: true });
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed });
    const before = await appText(page);
    await page.locator('[data-scroll="fin-cuentas"]').click();
    await page.waitForTimeout(600);
    await page.locator('.account-row[data-id="ahorro"]').click();
    await page.waitForSelector('#a-exclude');
    await page.click('#a-exclude');
    await page.click('#a-rename');
    await page.waitForTimeout(600);
    const st = await storedState(page);
    assert.equal(st.accounts.find(a => a.id === 'ahorro').excludeFromSpendable, true);
    await page.click('#tab-hoy'); await page.waitForTimeout(400);
    await page.locator('#calc-details summary').click(); await page.waitForTimeout(300);
    const after = await appText(page);
    assert.match(after, /Fuera de «puedes gastar»: Ahorro/);
    assert.notEqual(after.match(/Puedes gastar\s*([^\n]+)/)?.[1], before.match(/Puedes gastar\s*([^\n]+)/)?.[1]);
    assert.deepEqual(errors, []); await ctx.close();
  }],

  ['v10 puntos 2-4 y barridos a 320/375/390/430', async (browser, baseURL) => {
    for (const width of [320, 375, 390, 430]) {
      const seed = seedState();
      seed.shifts.push(
        { id: 'v10-lib', date: M.addDays(today, -2), type: 'libre' },
        { id: 'v10-vac', date: M.addDays(today, 5), type: 'vacaciones' },
        { id: 'v10-baja', date: M.addDays(today, -5), type: 'baja' });
      seed.hora.push({ id: 'v10-hora', date: today, minutes: 36 * 60 + 30, note: 'extremo' });
      const { ctx, page, errors } = await newPage(browser, baseURL, { seed, width });
      // Barrido textos filtrados + recortes con ellipsis en Hoy.
      const sweep = await page.evaluate(() => {
        const bad = [];
        if (/undefined|NaN|\[object|Infinity/.test(document.body.innerText)) bad.push('texto filtrado');
        for (const el of document.querySelectorAll('#app *')) {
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
        const labels = [...document.querySelectorAll('.cal .day:not([data-side-day]) .meta.word')]
          .map(el => [el.innerText.trim(), parseFloat(getComputedStyle(el).fontSize),
            el.scrollWidth, el.clientWidth]);
        const cell = document.querySelector('.cal .day:not([data-side-day])');
        return { labels, cellW: cell?.getBoundingClientRect().width };
      });
      for (const lab of ['Lib.', 'Vac.', 'Baja'])
        assert.ok(cal.labels.some(([t]) => t === lab), `${width} falta ${lab}: ${JSON.stringify(cal.labels)}`);
      for (const [t, fs, sw2, cw] of cal.labels) {
        assert.ok(fs >= 12, `${width} ${t} ${fs}px`);
        assert.ok(sw2 <= cw + 1, `${width} ${t} desborda`);
      }
      if (width === 390) assert.ok(cal.cellW >= 44, `celda 390: ${cal.cellW}`);
      if (width === 375) assert.ok(cal.cellW >= 41, `celda 375: ${cal.cellW}`);
      // Editor de turno: 7 chips misma fila.
      await page.click('#tab-anadir'); await waitText(page, '¿Qué apuntas?', '#sheet-root');
      await page.locator('#sheet-root button', { hasText: 'Trabajado, libre' }).click();
      await page.waitForSelector('#s-repeat-days .chip');
      const tops = await page.evaluate(() =>
        [...document.querySelectorAll('#s-repeat-days .chip')]
          .map(el => Math.round(el.getBoundingClientRect().top)));
      assert.equal(new Set(tops).size, 1, `${width} chips tops ${tops}`);
      assert.deepEqual(errors, []); await ctx.close();
    }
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
    await page.locator('#sheet-root button', { hasText: 'Entra en Efectivo' }).click();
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
    await page.locator('#sheet-root button', { hasText: 'Trabajado, libre' }).click();
    await page.waitForSelector('#s-repeat-days .chip');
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
    await page.locator('#sheet-root button', { hasText: 'Entra en Efectivo' }).click();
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
    await page.locator('.month-nav button', { hasText: 'Hoy' }).first().click();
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
    await page.locator('#sheet-root button', { hasText: 'Entra en Efectivo' }).click();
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
    const sw = page.locator('[data-action="bote-income"]');
    const swBefore = await sw.getAttribute('aria-checked');
    await sw.click(); await page.waitForTimeout(500);
    await page.locator('#sheet-root button', { hasText: 'Solo desde ahora' }).click();
    await page.waitForTimeout(600);
    assert.notEqual(await page.locator('[data-action="bote-income"]')
      .getAttribute('aria-checked'), swBefore, 'interruptor alterna');
    await page.locator('[data-action="bote-income"]').click();
    await page.waitForTimeout(500);
    await page.locator('#sheet-root button', { hasText: 'Solo desde ahora' }).click();
    await page.waitForTimeout(600);
    // Barra compacta: aparece al desplazar y su título vuelve arriba.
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
    assert.match(btnTransition, /transform|color|opacity/);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v13 Hoy: pagar vencido desde Lo que viene actualiza el hero', async (browser, baseURL) => {
    const { ctx, page, errors } = await newPage(browser, baseURL);
    await waitText(page, 'Lo que viene');
    const heroBefore = await page.locator('.spend-amount').innerText();
    await page.locator('.home-coming [data-action="pay"][data-id="seed-vencido"]').first().click();
    await page.waitForSelector('#pay-confirm'); await page.click('#pay-confirm');
    await page.waitForTimeout(600);
    const st = await storedState(page);
    assert.ok(st.scheduled.find(p => p.id === 'seed-vencido').paidMovementId);
    assert.equal(await page.locator('.spend-amount').innerText(), heroBefore); // el vencido ya estaba descontado
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v13 Hoy: primer uso sin saldo fijado no pinta ceros engañosos', async (browser, baseURL) => {
    const seed = seedState(); seed.onboarded = false; seed.movements = [];
    seed.accounts = seed.accounts.map(a => ({ ...a, openingDate: null, openingCents: 0 }));
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed });
    await waitText(page, 'Hoy');
    assert.doesNotMatch(await appText(page), /Puedes gastar/);
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v13 Hoy: franja elevada tras el turno y cerrar el día desde ella', async (browser, baseURL) => {
    const seed = seedState();
    seed.shifts = seed.shifts.filter(s => s.date !== today);
    seed.shifts.push({ id: 'e2e-turno', date: today, type: 'previsto', start: '00:00', end: '00:01' });
    seed.bote = seed.bote.filter(b => b.date !== today);
    const { ctx, page, errors } = await newPage(browser, baseURL, { seed });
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
  ['v74 Ajustes con cuenta: borrar nube y cuenta plegados, visibles al abrir', async (browser, baseURL) => {
    const session = { access_token: 'e2e-token', refresh_token: 'e2e-refresh',
      expires_at: Date.now() + 3600_000, user: { id: 'e2e-user', email: 'e2e@example.com' } };
    const cloud = seedState(); // mismo contenido: sin decisión de sincronización
    const { ctx, page } = await newPage(browser, baseURL, { session, cloud });
    await page.waitForTimeout(800);
    for (let i = 0; i < 3; i++) { const c = page.locator('[data-sheet-close]').first();
      if (!(await c.count())) break; await c.click().catch(() => {}); await page.waitForTimeout(350); }
    await page.evaluate(() => document.querySelector('#tab-ajustes')?.click());
    await page.waitForTimeout(450);
    const fold = page.locator('details.adv-fold');
    assert.equal(await fold.count(), 1);
    assert.equal(await fold.evaluate(d => d.open), false);
    assert.equal(await page.locator('[data-action="sync-delete-account"]').isVisible(), false);
    assert.match(await page.locator('.enc-line').innerText(), /cifrado de extremo a extremo/i);
    await fold.locator('summary').click(); await page.waitForTimeout(250);
    assert.equal(await page.locator('[data-action="sync-delete-cloud"]').isVisible(), true);
    assert.equal(await page.locator('[data-action="sync-delete-account"]').isVisible(), true);
    await ctx.close();
  }],
  ['v75 Finanzas: filas de pago con acciones alineadas y sin recorte (320/390)', async (browser, baseURL) => {
    for (const width of [320, 390]) {
      const { ctx, page, errors } = await newPage(browser, baseURL, { width });
      await page.evaluate(() => document.querySelector('#tab-finanzas')?.click()); await page.waitForTimeout(450);
      const filas = await page.evaluate(() => [...document.querySelectorAll('.pay-row:not(.home-coming-row)')].filter(row => row.querySelector('.pay-main')).map(row => {
        const q = s => row.querySelector(s)?.getBoundingClientRect();
        const t = q('.pay-main .title'), b = q('.pay-btn'), m = q('.more-btn'), r = row.getBoundingClientRect();
        return { dx: Math.abs(b.left - t.left), dy: Math.abs((b.top + b.height / 2) - (m.top + m.height / 2)),
          right: Math.round(m.right), cabe: m.right <= r.right + 1 && b.right <= m.left + 1 && row.scrollWidth <= row.clientWidth + 1 };
      }));
      assert.ok(filas.length >= 3, `filas de pago a ${width}`);
      for (const f of filas) {
        assert.ok(f.dx <= 3, `botón alineado con el título a ${width}: ${f.dx}px`);
        assert.ok(f.dy <= 3, `«⋯» en la misma línea que el botón a ${width}: ${f.dy}px`);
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
        apilado: d.getBoundingClientRect().top >= t.getBoundingClientRect().bottom - 1 };
    }));
    assert.ok(filas.length >= 2);
    for (const f of filas) { assert.ok(f.w >= 600 && f.distinto && f.apilado, JSON.stringify(f)); assert.ok(f.h <= 100, `alto ${f.h}`); }
    assert.deepEqual(errors, []); await ctx.close();
  }],
  ['v75 Calendario: gráfico anual de 12 meses sin recorte (375/390/430)', async (browser, baseURL) => {
    for (const width of [375, 390, 430]) {
      const { ctx, page } = await newPage(browser, baseURL, { width });
      await page.evaluate(() => document.querySelector('#tab-calendario')?.click()); await page.waitForTimeout(450);
      const o = await page.evaluate(() => { const b = document.querySelector('.bars:not(.weeks)');
        return { sobra: b.scrollWidth - b.clientWidth, cortada: [...b.querySelectorAll('.lab')].some(l => l.scrollWidth > l.clientWidth),
          min: Math.min(...[...b.querySelectorAll('.bar-col')].map(c => c.getBoundingClientRect().width)) }; });
      assert.ok(o.sobra <= 1, `sin scroll horizontal a ${width}: sobran ${o.sobra}px`);
      assert.equal(o.cortada, false, `etiquetas completas a ${width}`);
      assert.ok(o.min >= 24 - .5, `objetivo táctil ≥24px a ${width}: ${o.min}`);
      await ctx.close();
    }
  }],
  ['v75 barra inferior: etiquetas completas de 320 a 430', async (browser, baseURL) => {
    for (const width of [320, 375, 390, 430]) {
      const { ctx, page } = await newPage(browser, baseURL, { width });
      const cortadas = await page.evaluate(() => [...document.querySelectorAll('#tabbar .tab>span:last-child')]
        .filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent.trim()));
      assert.deepEqual(cortadas, [], `etiquetas recortadas a ${width}`);
      await ctx.close();
    }
  }],
  ['v75 hoja Añadir y Ajustes: descripción en línea propia y ayudas atenuadas', async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL, { width: 390 });
    await page.click('#tab-anadir'); await page.waitForTimeout(450);
    assert.equal(await page.locator('.add-hero .menu-detail').evaluate(e => getComputedStyle(e).display), 'block');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await page.evaluate(() => document.querySelector('#tab-ajustes')?.click()); await page.waitForTimeout(450);
    const h = await page.evaluate(() => { const dim = getComputedStyle(document.querySelector('.set-foot')).color;
      return [...document.querySelectorAll('.set-hint')].map(e => ({ ok: getComputedStyle(e).color === dim && parseFloat(getComputedStyle(e).fontSize) <= 14 })); });
    assert.ok(h.length >= 2 && h.every(x => x.ok), 'ayudas sueltas en tono secundario y tamaño pequeño');
    await ctx.close();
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
]
[1mdiff --git a/ios.css b/ios.css[m
[1mindex 27fa383..1aae5f9 100644[m
[1m--- a/ios.css[m
[1m+++ b/ios.css[m
[36m@@ -129,7 +129,7 @@[m [mhtml[data-theme="light"] #app .day.previsto.today{box-shadow:inset 0 0 0 2px var[m
   .home-coming-row .detail{grid-column:2/4}[m
   .home-coming-row .pay-btn{grid-column:2;grid-row:3;justify-self:start}[m
   .home-coming-row .more-btn{grid-column:3;grid-row:3;justify-self:end}[m
[31m-  .row .title.lg{white-space:normal}[m
[32m+[m[32m  .row .title.lg{white-space:normal;text-overflow:clip;overflow-wrap:anywhere;line-height:1.35}[m
   /* Celdas del mes: «Fes.» / «Lib.» a 12 px sin desbordar. */[m
   .cal{gap:2px}[m
   .day{padding-left:1px;padding-right:1px}[m
[36m@@ -323,3 +323,5 @@[m [mhtml:not([data-cal="relleno"]) .legend .dot.today-dot{background:var(--ios-fill)[m
   .home-coming-row.calm .tile-ico{grid-row:1/3}[m
   .home-coming-row.calm .detail{grid-column:2}[m
 }[m
[32m+[m
[32m+[m[32m.title.lg,.row .title.lg{white-space:normal !important;text-overflow:clip !important;overflow:visible;overflow-wrap:anywhere;min-width:0;max-width:100%;}[m
[1mdiff --git a/run.mjs b/run.mjs[m
[1mindex bdb07f3..2f76947 100644[m
[1m--- a/run.mjs[m
[1m+++ b/run.mjs[m
[36m@@ -8,8 +8,8 @@[m
 //   (arrastres táctiles) solo existen en Chromium y se saltan con aviso.[m
 // (o AINE_E2E_EXECUTABLE=/ruta/a/chromium npm test con un Chromium ya[m
 // presente; AINE_E2E_ROUTE=1 sirve por interceptación sin red local.)[m
[31m-import { scenarios } from './aine.e2e.mjs';[m
[31m-import { startServer } from './helpers.mjs';[m
[32m+[m[32mimport { scenarios } from './tests/e2e/aine.e2e.mjs';[m
[32m+[m[32mimport { startServer } from './tests/e2e/helpers.mjs';[m
 [m
 const engineName = process.env.AINE_E2E_BROWSER || 'chromium';[m
 let engine = null;[m
[1mdiff --git a/tests/e2e/aine.e2e.mjs b/tests/e2e/aine.e2e.mjs[m
[1mindex 828a97c..aa3d3ee 100644[m
[1m--- a/tests/e2e/aine.e2e.mjs[m
[1m+++ b/tests/e2e/aine.e2e.mjs[m
[36m@@ -172,12 +172,62 @@[m [mexport const scenarios = [[m
       await page.reload({ timeout: 15000 }); // segunda carga: ya manda el service worker[m
       await page.waitForFunction(() =>[m
         document.querySelector('#app')?.innerText.includes('Hoy'));[m
[32m+[m[32m            await page.evaluate(async () => {[m
[32m+[m[32m        if (!('serviceWorker' in navigator)) return;[m
[32m+[m[32m        await navigator.serviceWorker.ready;[m
[32m+[m[32m        if (!navigator.serviceWorker.controller) {[m
[32m+[m[32m          await new Promise((resolve) => {[m
[32m+[m[32m            const onChange = () => {[m
[32m+[m[32m              if (navigator.serviceWorker.controller) {[m
[32m+[m[32m                navigator.serviceWorker.removeEventListener('controllerchange', onChange);[m
[32m+[m[32m                resolve();[m
[32m+[m[32m              }[m
[32m+[m[32m            };[m
[32m+[m[32m            navigator.serviceWorker.addEventListener('controllerchange', onChange);[m
[32m+[m[32m            setTimeout(resolve, 6000);[m
[32m+[m[32m          });[m
[32m+[m[32m        }[m
[32m+[m[32m      });[m
[32m+[m[32m      const keys = await caches.keys();[m
[32m+[m[32m      if (!keys.length) throw new Error('No SW cache found before going offline');[m
       await ctx.setOffline(true);[m
[31m-      try { await page.reload({ timeout: 15000, waitUntil: "domcontentloaded" }); } catch { await page.evaluate(() => { try { window.location.reload(); } catch {} }).catch(() => {}); }[m
[31m-      await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});[m
[31m-      await page.waitForFunction(() =>[m
[31m-        document.querySelector('#app')?.innerText.includes('Saldo total'),[m
[31m-        null, { timeout: 20000 });[m
[32m+[m[32m      for (let attempt = 0; attempt < 2; attempt++) {[m
[32m+[m[32m        try {[m
[32m+[m[32m          await page.reload({ timeout: 15000, waitUntil: "domcontentloaded" });[m
[32m+[m[32m        } catch {[m
[32m+[m[32m          await page.evaluate(() => {[m
[32m+[m[32m            try { window.location.reload(); } catch {}[m
[32m+[m[32m          }).catch(() => {});[m
[32m+[m[32m        }[m
[32m+[m[32m        await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});[m
[32m+[m[32m        const curHref = await page.evaluate(() => window.location.href).catch(() => '');[m
[32m+[m[32m        if (!curHref.startsWith('chrome-error://')) break;[m
[32m+[m[32m        await page.waitForTimeout(300);[m
[32m+[m[32m      }[m
[32m+[m[32m      try {[m
[32m+[m[32m          await page.waitForFunction([m
[32m+[m[32m            () => document.querySelector('#app')?.innerText.includes('Saldo total'),[m
[32m+[m[32m            null,[m
[32m+[m[32m            { timeout: 20000 }[m
[32m+[m[32m          );[m
[32m+[m[32m        } catch (err) {[m
[32m+[m[32m          const diag = await page.evaluate(async () => {[m
[32m+[m[32m            const hasCaches = typeof caches !== 'undefined';[m
[32m+[m[32m            const keys = hasCaches ? await caches.keys() : [];[m
[32m+[m[32m            return {[m
[32m+[m[32m              href: location.href,[m
[32m+[m[32m              origin: location.origin,[m
[32m+[m[32m              isSecureContext: window.isSecureContext,[m
[32m+[m[32m              hasCaches,[m
[32m+[m[32m              hasSW: !!navigator.serviceWorker,[m
[32m+[m[32m              controller: !!navigator.serviceWorker?.controller,[m
[32m+[m[32m              keys,[m
[32m+[m[32m              appText: (document.querySelector('#app')?.innerText || '').slice(0, 200)[m
[32m+[m[32m            };[m
[32m+[m[32m          }).catch(e => ({ diagError: String(e) }));[m
[32m+[m[32m          console.error('OFFLINE_DIAG:', JSON.stringify(diag));[m
[32m+[m[32m          throw err;[m
[32m+[m[32m        }[m
         assert.deepEqual(errors, []);[m
       } finally {[m
         await ctx?.setOffline(false).catch(() => {});[m
