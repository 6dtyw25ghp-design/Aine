#!/usr/bin/env python3
"""Capturas de regresión visual (390×844 @2x, claro y oscuro, reduced-motion).

Uso (desde la raíz de Aine):
  python3 tests/capturas_regresion.py [directorio_salida]

Por defecto escribe en tests/capturas/. Comparar a mano o con un diff de
píxeles entre carpetas de versiones consecutivas.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import threading

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else APP / "tests" / "capturas"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(APP))
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"

    screens = [
        ("hoy", None),
        ("calendario", None),
        ("finanzas", None),
        ("ajustes", None),
        ("hoy", "anadir"),
    ]

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        for theme in ("light", "dark"):
            ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=2,
                locale="es-ES",
                timezone_id="Europe/Madrid",
                has_touch=True,
                color_scheme=theme,
                reduced_motion="reduce",
            )
            page = ctx.new_page()
            page.goto(base, wait_until="load")
            page.locator(".home-top h1, #app h1").first.wait_for()
            page.evaluate(
                f"document.documentElement.setAttribute('data-theme','{theme}')"
            )
            page.wait_for_timeout(250)
            for tab, sheet in screens:
                page.locator(f'#tabbar [data-tab="{tab}"]').click()
                page.wait_for_timeout(300)
                if sheet == "anadir":
                    page.locator("#tabbar .tab.add").click()
                    page.wait_for_timeout(350)
                    page.screenshot(path=str(OUT / f"anadir-{theme}.png"))
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(150)
                else:
                    page.screenshot(path=str(OUT / f"{tab}-{theme}.png"))
            ctx.close()
        browser.close()
    server.shutdown()
    print(f"Capturas en {OUT}")


if __name__ == "__main__":
    main()
