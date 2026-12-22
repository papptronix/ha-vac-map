"""One browser and the demo's pretend Home Assistant for all tests. Run: npm run build && pytest test_browser"""
import subprocess

import pytest
from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:8099/demo/"


@pytest.fixture(scope="session")
def browser():
    server = subprocess.Popen(["node", "demo/serve.mjs"], stdout=subprocess.PIPE)
    server.stdout.readline()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        yield b
        b.close()
    server.kill()


@pytest.fixture
def page(browser):
    pages = []

    def make(query="", width=440, height=900):
        pg = browser.new_page(viewport={"width": width, "height": height})
        pg.problems = []
        pg.on("pageerror", lambda e: pg.problems.append(str(e)))
        pg.on("console", lambda m: pg.problems.append(m.text) if m.type == "error" and "favicon" not in m.text and "404" not in m.text else None)
        pg.goto(URL + "?" + query)
        pg.wait_for_function("window.demo && (demo.el._built || demo.el.shadowRoot?.querySelector('.msg, .e'))")
        pg.wait_for_timeout(500)
        pages.append(pg)
        return pg

    yield make
    for pg in pages:
        assert pg.problems == []
        pg.close()
