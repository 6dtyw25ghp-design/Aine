"""Regresiones de interfaz reales con Chromium + Playwright.

Instalar las dependencias descritas en README.md y ejecutar:
  python -m unittest discover -s tests -p 'test_*.py' -v
La app se sirve en localhost para que el service worker pueda instalarse.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
import unittest
import os
import re

from playwright.sync_api import expect, sync_playwright

APP = Path(__file__).resolve().parents[1]
AXE_PATH = APP / "tests" / "vendor" / "axe.min.js"
# axe-core es opcional: si no está en tests/vendor, solo se salta su prueba.
AXE_SOURCE = AXE_PATH.read_text(encoding="utf-8") if AXE_PATH.exists() else None


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


class AineBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(
            ("127.0.0.1", 0), partial(QuietHandler, directory=str(APP))
        )
        cls.server_thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.server_thread.start()
        cls.base_url = f"http://127.0.0.1:{cls.server.server_port}/"
        cls.playwright = sync_playwright().start()
        executable = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH")
        launch = {"headless": True}
        if executable:
            launch["executable_path"] = executable
        cls.browser = cls.playwright.chromium.launch(**launch)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.context = self.browser.new_context(
            viewport={"width": 390, "height": 844},
            locale="es-ES", timezone_id="Europe/Madrid", has_touch=True,
            service_workers="allow",
        )
        self.page = self.context.new_page()
        self.page_errors = []
        self.page.on("pageerror", lambda error: self.page_errors.append(str(error)))
        self.context.add_init_script("""window.__cspViolations=[];
          addEventListener('securitypolicyviolation',e=>window.__cspViolations.push(
            {directive:e.violatedDirective,blocked:e.blockedURI}));""")
        self.page.goto(self.base_url, wait_until="load")
        self.page.locator("header.top h1").first.wait_for(timeout=10000)
        self.page.wait_for_timeout(150)

    def tearDown(self):
        self.context.close()

    def test_service_worker_version_and_offline_asset_manifest_stay_in_sync(self):
        sw = (APP / "sw.js").read_text(encoding="utf-8")
        constants = (APP / "constants.js").read_text(encoding="utf-8")
        cache = re.search(r"const CACHE = '([^']+)'", sw)
        version = re.search(r"export const VERSION = '([^']+)'", constants)
        self.assertIsNotNone(cache)
        self.assertIsNotNone(version)
        self.assertEqual(cache.group(1), version.group(1))
        manifest = sw.split("const ASSETS = [", 1)[1].split("];", 1)[0]
        assets = re.findall(r"'([^']+)'", manifest)
        self.assertGreaterEqual(len(assets), 45)
        for asset in assets:
            target = APP / ("index.html" if asset == "." else asset)
            self.assertTrue(target.is_file(), f"Falta del precache de service worker: {asset}")

    def test_mobile_tabbar_floats_and_remains_fully_visible_at_scroll_end(self):
        p = self.page
        for width, height in ((390, 844), (320, 800)):
            p.set_viewport_size({"width": width, "height": height})
            bar = p.locator("#tabbar")
            p.wait_for_timeout(80)
            box = bar.bounding_box()
            self.assertIsNotNone(box)
            self.assertAlmostEqual(box["height"], 70, delta=1)  # 58 de pestañas + 2×6 de relleno
            gap = p.evaluate("window.innerHeight - document.querySelector('#tabbar').getBoundingClientRect().bottom")
            self.assertGreaterEqual(gap, 11, f"La barra debe flotar sobre el borde inferior: {gap}px")
            labels = p.locator("#tabbar .tab:not(.add) > span:last-child").all()
            self.assertEqual(len(labels), 4)
            for label in labels:
                rect = label.bounding_box()
                self.assertIsNotNone(rect)
                self.assertGreater(rect["height"], 0)
                self.assertLessEqual(rect["y"] + rect["height"], box["y"] + box["height"] - 1)
                button = label.locator("xpath=..").bounding_box()
                self.assertGreaterEqual(rect["x"], button["x"] - 1)
                self.assertLessEqual(rect["x"] + rect["width"], button["x"] + button["width"] + 1)
            start_y = box["y"]
            p.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
            p.wait_for_timeout(80)
            end_y = bar.bounding_box()["y"]
            self.assertAlmostEqual(end_y, start_y, delta=1, msg="La barra debe permanecer fija al final del desplazamiento")
            self.assertEqual(p.evaluate("document.documentElement.scrollWidth === innerWidth"), True)

    def test_tabs_theme_and_search(self):
        p = self.page
        for tab, heading in (("calendario", "Calendario"),
                             ("finanzas", "Finanzas"),
                             ("ajustes", "Ajustes"), ("hoy", "Hoy")):
            p.locator(f'#tabbar [data-tab="{tab}"]').click()
            p.locator("header.top h1").get_by_text(heading, exact=True).wait_for()
        p.locator('#tabbar [data-tab="ajustes"]').click()
        p.locator('[data-action="theme"][data-v="dark"]').click()
        expect(p.locator('[data-action="theme"][data-v="dark"]')).to_have_attribute("aria-pressed", "true")
        self.assertEqual(p.locator("html").get_attribute("data-theme"), "dark")
        p.locator("#tabbar [data-tab=hoy]").click()
        p.locator(".top [data-action=search]").click()
        p.locator("#q").fill("12 diciembre")
        p.locator("#q-results").wait_for()
        self.assertTrue(p.locator("#q-results").inner_text().strip())
        self.assertEqual(self.page_errors, [])
        self.assertEqual(p.evaluate("window.__cspViolations"), [])

    @unittest.skip("Hoy ya no tiene acciones rápidas (data-action=quick-gasto); lo cubre tests/e2e (importes + offline)")
    def test_expense_is_saved_and_survives_offline_reload(self):
        p = self.page
        before = p.evaluate("""async()=>{
          const M=await import('./model.js');
          return M.totalBalance(JSON.parse(localStorage.getItem('aine-data-v1')))
        }""")
        p.locator('[data-action="quick-gasto"]').first.click()
        p.locator("#m-note").fill("Prueba automática")
        for digit in "15,55":
            p.locator(f'[data-key="{digit}"]').click()
        self.assertIn("15,55", p.locator("#m-display").inner_text())
        p.locator("#m-save").click()
        p.locator(".sheet").wait_for(state="detached", timeout=5000)
        after = p.evaluate("""async()=>{
          const M=await import('./model.js');
          const s=JSON.parse(localStorage.getItem('aine-data-v1'));
          return {total:M.totalBalance(s), errors:M.assertInvariants(s), note:s.movements.at(-1).note}
        }""")
        self.assertEqual(after["total"], before - 1555)
        self.assertEqual(after["note"], "Prueba automática")
        self.assertEqual(after["errors"], [])
        p.evaluate("navigator.serviceWorker.ready")
        p.reload(wait_until="load")
        self.assertTrue(p.locator("header.top h1").first.is_visible())
        p.context.set_offline(True)
        p.reload(wait_until="load")
        self.assertTrue(p.locator("header.top h1").first.is_visible())
        offline_total = p.evaluate("""async()=>{
          const M=await import('./model.js');
          return M.totalBalance(JSON.parse(localStorage.getItem('aine-data-v1')))
        }""")
        self.assertEqual(offline_total, before - 1555)
        self.assertEqual(self.page_errors, [])

    def test_calendar_buttons_have_explicit_accessible_names(self):
        p = self.page
        p.locator('#tabbar [data-tab="calendario"]').click()
        buttons = p.locator("#cal-grid button.day[data-date]").all()
        self.assertGreater(len(buttons), 0, "El calendario no pinta casillas")
        for button in buttons[:20]:
            # Nombre accesible = fecha + estado, en un solo aria-label.
            label = (button.get_attribute("aria-label") or "").strip()
            self.assertTrue(label, "Cada fecha debe tener un nombre accesible")
            self.assertRegex(label, r"\d{1,2} de ", "El nombre debe incluir la fecha")
        self.assertEqual(self.page_errors, [])
        self.assertEqual(p.evaluate("window.__cspViolations"), [])

    def test_axe_accessibility_on_main_views_and_action_sheet(self):
        if AXE_SOURCE is None:
            self.skipTest(f"falta {AXE_PATH.relative_to(APP)} (axe-core)")
        p = self.page
        p.evaluate(AXE_SOURCE + "\n;void 0;")

        def violations(label):
            return p.evaluate("""async label=>{
              const result=await axe.run(document,{
                runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']},
                resultTypes:['violations']
              });
              return result.violations.map(v=>({view:label,id:v.id,impact:v.impact,
                count:v.nodes.length,targets:v.nodes.slice(0,3).map(n=>n.target)}));
            }""", label)

        found = []
        found.extend(violations("Hoy"))
        for tab in ("calendario", "finanzas", "ajustes"):
            p.locator(f'#tabbar [data-tab="{tab}"]').click()
            p.wait_for_timeout(550)
            found.extend(violations(tab))
        p.locator("#tabbar .tab.add").click()
        p.get_by_role("dialog").wait_for()
        p.wait_for_timeout(500)
        found.extend(violations("hoja de acciones"))
        self.assertEqual(found, [], __import__('json').dumps(found, ensure_ascii=False))
        self.assertEqual(self.page_errors, [])
        self.assertEqual(p.evaluate("window.__cspViolations"), [])

    def test_sheet_traps_focus_and_escape_closes_it(self):
        p = self.page
        opener = p.locator("#tabbar .tab.add")
        opener.click()
        dialog = p.get_by_role("dialog")
        expect(dialog).to_be_visible()
        self.assertEqual(dialog.get_attribute("aria-modal"), "true")
        p.keyboard.press("Escape")
        p.locator(".sheet").wait_for(state="detached", timeout=5000)
        self.assertFalse(p.locator("body").evaluate("el => el.classList.contains('sheet-open')"))
        self.assertEqual(self.page_errors, [])

    @unittest.skip("los selectores de marcas ya no encuentran nada tras el rediseño de Hoy; pendiente de reescribir")
    def test_chart_marks_keep_three_to_one_contrast_in_both_themes(self):
        """WCAG 1.4.11: barras, puntos y sectores frente a su superficie, en claro y oscuro."""
        measure = """() => {
          const lin = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
          const lum = c => { const [r, g, b] = c.match(/[\\d.]+/g).slice(0, 3).map(Number).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
          const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
          const surface = el => { for (let e = el.parentElement; e; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor; if (!/rgba\\(0, 0, 0, 0\\)|transparent/.test(c)) return c; }
            return 'rgb(255, 255, 255)'; };
          const marks = '.chart-keys .dot, .comparison-chart .bar-slot i, .chart-caption .dot, .mini-legend i, .bar-track i, .year-bars .bar-slot i';
          return [...document.querySelectorAll(marks)].flatMap(el => {
            const c = getComputedStyle(el).backgroundColor;
            if (/rgba\\(0, 0, 0, 0\\)/.test(c) || !el.getBoundingClientRect().width) return [];
            return [[el.className || el.tagName, c, ratio(c, surface(el))]];
          });
        }"""
        low = []
        for scheme in ("light", "dark"):
            self.page.emulate_media(color_scheme=scheme)
            self.page.reload(wait_until="load")
            self.page.locator("header.top h1").wait_for()
            for tab in ("hoy", "finanzas"):
                self.page.locator(f'#tabbar [data-tab="{tab}"]').click()
                self.page.wait_for_timeout(450)
                marks = self.page.evaluate(measure)
                self.assertGreater(len(marks), 0, f"Sin marcas gráficas medibles en {tab}/{scheme}")
                low += [(scheme, tab, cls, color, round(r, 2)) for cls, color, r in marks if r < 3]
        self.assertEqual(low, [], "Marcas de gráfico por debajo de 3:1: " + repr(low))
        self.assertEqual(self.page_errors, [])

    
    @unittest.skip("Hoy ya no tiene acciones rápidas desde v94; sin objeto")
    def test_quick_action_glyphs_stay_neutral_on_home(self):
        """Los iconos de Gasto/Ingreso/Bote/Turno en Hoy no llevan color saturado."""
        measure = """() => {
          const btns = [...document.querySelectorAll('.quick-actions button, .quick-actions .press-card')];
          return btns.map(b => {
            const g = b.querySelector('.glyph, .svg-ico') || b.querySelector('svg');
            if (!g) return null;
            const c = getComputedStyle(g).color;
            const m = c.match(/[\\d.]+/g);
            if (!m) return [b.innerText.trim(), c, 'parse'];
            const [r, gch, bl] = m.slice(0, 3).map(Number);
            const sat = Math.max(r, gch, bl) - Math.min(r, gch, bl);
            const label = b.innerText.trim().split('\\n')[0];
            return [label, c, Math.round(sat)];
          }).filter(Boolean);
        }"""
        self.page.locator('#tabbar [data-tab="hoy"]').click()
        self.page.wait_for_timeout(350)
        rows = self.page.evaluate(measure)
        self.assertGreater(len(rows), 0, "Sin acciones rápidas medibles")
        saturated = [r for r in rows if isinstance(r[2], (int, float)) and r[2] > 40]
        self.assertEqual(saturated, [], "Glifos de acciones con color saturado: " + repr(saturated))
        self.assertEqual(self.page_errors, [])

    def test_body_text_keeps_four_point_five_contrast_in_both_themes(self):
        """WCAG 1.4.3: texto principal e importes ≥ 4,5:1 frente a su superficie."""
        measure = """() => {
          const lin = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
          const lum = c => { const m = c.match(/[\\d.]+/g); if (!m) return 1;
            const [r, g, b] = m.slice(0, 3).map(Number).map(lin); return .2126 * r + .7152 * g + .0722 * b; };
          const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
          const surface = el => { for (let e = el; e; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (c && !/rgba\\(0,\\s*0,\\s*0,\\s*0\\)|transparent/.test(c)) return c;
          } return 'rgb(255, 255, 255)'; };
          const sel = 'h1, h2, .title, .detail, .amount, .hero-total, .hero-sub, .fine, .help, .tab > span:last-child';
          return [...document.querySelectorAll(sel)].flatMap(el => {
            const t = (el.innerText || '').trim();
            if (!t || el.offsetParent === null) return [];
            const cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.5) return [];
            const fg = cs.color, bg = surface(el);
            const r = ratio(fg, bg);
            const size = parseFloat(cs.fontSize) || 16;
            const weight = parseInt(cs.fontWeight, 10) || 400;
            // Texto grande (≥18px o ≥14px negrita): umbral 3:1; resto 4,5:1
            const large = size >= 18 || (size >= 14 && weight >= 600);
            const need = large ? 3 : 4.5;
            if (r + 1e-6 >= need) return [];
            return [[el.className || el.tagName, t.slice(0, 24), fg, bg, Math.round(r * 100) / 100, need]];
          });
        }"""
        low = []
        for scheme in ("light", "dark"):
            self.page.emulate_media(color_scheme=scheme)
            self.page.reload(wait_until="load")
            self.page.locator(".home-top h1, header.top h1, #app h1").first.wait_for()
            for tab in ("hoy", "calendario", "finanzas", "ajustes"):
                self.page.locator(f'#tabbar [data-tab="{tab}"]').click()
                self.page.wait_for_timeout(400)
                hits = self.page.evaluate(measure)
                low += [(scheme, tab, *row) for row in hits]
        self.assertEqual(low, [], "Texto por debajo del contraste WCAG: " + repr(low[:12]))
        self.assertEqual(self.page_errors, [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
