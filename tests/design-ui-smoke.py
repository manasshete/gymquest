"""Optional real-browser visual smoke of the locally built guest UI.

Build with no Supabase configuration, install Python Playwright separately,
then run CHROMIUM_EXECUTABLE=/path/to/chromium python tests/design-ui-smoke.py.
Screenshots are saved outside the repository. No production accounts are used.
"""
import os
import sys
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
OUT = Path(os.environ.get("GYMQUEST_VISUAL_OUTPUT", tempfile.mkdtemp(prefix="gymquest-ui-")))
OUT.mkdir(parents=True, exist_ok=True)
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(DIST)))
Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as playwright:
        executable = os.environ.get("CHROMIUM_EXECUTABLE")
        launch = {"args": ["--no-sandbox", "--disable-dev-shm-usage"]}
        if executable:
            launch["executable_path"] = executable
        browser = playwright.chromium.launch(**launch)
        for mode in ("dark", "light"):
            for width, height in ((320, 640), (390, 844), (768, 1024), (1280, 900)):
                page = browser.new_page(
                    viewport={"width": width, "height": height},
                    color_scheme=mode, reduced_motion="reduce")
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(base, wait_until="networkidle")
                page.get_by_role("heading", name="Today’s stats").wait_for()
                expected = "rgb(17, 22, 20)" if mode == "dark" else "rgb(241, 244, 239)"
                assert page.locator("body").evaluate("(e)=>getComputedStyle(e).backgroundColor") == expected
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                assert page.locator("nav a").count() == 5
                assert page.locator("nav a span").evaluate_all("(els)=>els.every(e=>getComputedStyle(e).display!=='none')")
                assert page.locator(".overview").evaluate("(e)=>parseFloat(getComputedStyle(e).animationDuration) < 0.1")
                page.screenshot(path=str(OUT/f"{mode}-{width}-dashboard.png"), full_page=True)
                for route in ("Workouts", "Progress", "Profile"):
                    page.get_by_role("link", name=route, exact=True).click()
                    expect(page.get_by_role("link", name=route, exact=True)).to_have_attribute("aria-current", "page")
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"{route}, {mode}, {width}"
                    page.screenshot(path=str(OUT/f"{mode}-{width}-{route.lower()}.png"), full_page=True)
                # Routine preview and exercise logging on phone-size viewports.
                if width in (320, 390):
                    page.get_by_role("link", name="Workouts", exact=True).click()
                    page.locator(".routineOpen").first.click()
                    dialog = page.locator("dialog[open]")
                    expect(dialog).to_be_visible()
                    dialog.get_by_role("button", name="Begin Workout", exact=True).click()
                    first = dialog.locator(".setRow").first
                    expect(first).to_be_visible()
                    control = first.locator("button[aria-pressed]")
                    control.click()
                    expect(control).to_have_attribute("aria-pressed", "true")
                    assert dialog.evaluate("(e)=>e.scrollWidth <= e.clientWidth + 1"), f"modal overflow {mode} {width}"
                    page.screenshot(path=str(OUT/f"{mode}-{width}-active-workout.png"), full_page=False)
                    page.reload()
                    page.get_by_role("link", name="Home", exact=True).click()
                    expect(page.get_by_role("button", name="Resume Workout")).to_be_visible()
                assert not errors, errors
                print(f"PASS {mode} {width} px", flush=True)
                page.close()
        browser.close()
    print("Screenshots:", OUT)
finally:
    server.shutdown()
