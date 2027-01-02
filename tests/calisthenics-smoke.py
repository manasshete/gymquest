"""Run against a guest Vite server with both VITE_SUPABASE variables empty."""
import os
import tempfile
from datetime import date, timedelta
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("GYMQUEST_URL", "http://127.0.0.1:5186/")
out = Path(tempfile.mkdtemp(prefix="gymquest-practice-"))
print(out, flush=True)


def exercise(page, width, mode, scale):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(7000)
    page.goto(base + "#workouts")

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def state():
        return page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")

    def capture(label):
        page.evaluate("document.fonts.ready")
        page.screenshot(path=str(out / f"{mode}-{width}-{label}.png"), full_page=True)
        overflow = page.evaluate("""() => [...document.querySelectorAll('main, .skillPage, .skillPage *, dialog[open], dialog[open] .modal')]
            .filter(el => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 &&
             !el.matches('input, select, textarea, svg, .skillBar'))
            .map(el => [el.className, el.clientWidth, el.scrollWidth])""")
        assert not overflow, (mode, width, label, overflow[:8])
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

    entry = page.locator(".practiceEntry")
    expect(entry).to_be_visible()
    page.evaluate("(scale) => document.documentElement.style.fontSize = scale + '%'", scale)
    page.wait_for_function("localStorage.getItem('gymquest-v1') !== null")
    original = state()
    entry.tap()
    expect(page.get_by_role("heading", name="Calisthenics")).to_be_visible()
    expect(page.locator(".skillTile")).to_have_count(6)
    assert page.locator(".skillTile").first.evaluate("el => getComputedStyle(el).display") == "block"
    capture("directory")
    equipment = page.get_by_label("Filter by equipment")
    equipment.select_option(label="Resistance bands")
    expect(page.locator(".skillTile")).to_have_count(1)
    expect(page.locator(".skillTile")).to_contain_text("Band-assisted pull-up")
    equipment.select_option(label="No equipment")
    expect(page.locator(".skillTile")).to_have_count(4)
    equipment.select_option(label="All equipment")
    page.locator(".skillTile").filter(has_text="Handstand").tap()
    button("Set as skill goal").tap()
    page.get_by_label("Practice date").fill(str(date.today() + timedelta(days=1)))
    page.locator(".skillCheck input").first.check()
    page.get_by_text("Choose a level to practise").tap()
    page.locator(".skillRow").filter(has_text="Pike support").tap()
    expect(page.locator(".skillCurrent")).to_contain_text("Level 2 of 5")
    capture("skill")
    button("Open practice").tap()
    button("Begin Workout").tap()
    page.get_by_label("Pike support set 1 Actual seconds").fill("9")
    button("Pike support set 1").tap()
    expect(page.get_by_role("timer")).to_be_visible()
    capture("hold")
    page.reload()
    page.evaluate("(scale) => document.documentElement.style.fontSize = scale + '%'", scale)
    button("Resume Handstand · Pike support").tap()
    expect(page.get_by_label("Pike support set 1 Actual seconds")).to_have_value("9")
    expect(button("Pike support set 1")).to_have_attribute("aria-pressed", "true")
    page.context.set_offline(True)
    page.get_by_label("Pike support set 2 Actual seconds").fill("11")
    button("Pike support set 2").tap()
    button("Finish Workout").tap()
    button("Done").tap()
    expect(page.locator(".skillHistory")).to_contain_text("Pike support · 11 sec")
    expect(page.locator(".skillCurrent")).to_contain_text("Level 2 of 5")
    expect(page.get_by_label("I’ve unlocked this skill")).not_to_be_checked()
    page.context.set_offline(False)
    page.reload()
    page.evaluate("(scale) => document.documentElement.style.fontSize = scale + '%'", scale)
    page.get_by_text("Reps and hold trends").tap()
    capture("history")
    page.locator(".skillHistory button").tap()
    expect(page.get_by_role("dialog")).to_contain_text("Set 1 · 9 sec")
    button("Done").tap()
    page.locator(".skillBack").tap()
    expect(page.locator(".skillContinue")).to_contain_text("Pike support")
    expect(page.locator(".skillSchedule")).to_have_count(0)
    expect(page.get_by_text("Planned practice")).to_be_visible()
    page.get_by_role("link", name="Pull-up Level 1").tap()
    button("Open practice").tap()
    button("Begin Workout").tap()
    page.get_by_text("Assistance / exercise note",exact=True).click()
    page.get_by_label("Assistance, resistance or exercise note").fill("Feet supported")
    page.get_by_label("Foot-assisted pull-up set 1 Reps").fill("3")
    button("Foot-assisted pull-up set 1").tap()
    capture("reps")
    button("Finish Workout").tap()
    button("Save Workout").tap()
    button("Done").tap()
    expect(page.locator(".skillHistory")).to_contain_text("Foot-assisted pull-up · 3 reps")
    button("Open practice").tap()
    button("Begin Workout").tap()
    expect(page.locator(".previousCell").first).to_contain_text("3 reps")
    button("Close").tap()
    page.locator(".skillBack").tap()
    page.get_by_role("button", name="Full body basics", exact=False).tap()
    expect(page.get_by_role("dialog")).to_contain_text("Bodyweight squat")
    page.get_by_role("dialog").get_by_role("button", name="Resume Pull-up · Foot-assisted pull-up").tap()
    expect(page.locator(".previousCell").first).to_contain_text("3 reps")
    button("Close").tap()
    saved = state()
    assert len(saved["logs"]) == 2
    assert saved["logs"][0]["notes"]["0"] == "Feet supported"
    for key in ("workouts", "plan", "swaps", "goal"):
        assert saved[key] == original[key]
    assert not errors, errors
    print(f"PASS {width} {mode} {scale}%", flush=True)


with sync_playwright() as playwright:
    executable = os.getenv("CHROMIUM_EXECUTABLE")
    browser = playwright.chromium.launch(executable_path=executable)
    for mode in ("dark", "light"):
        for width, scale in ((320, 125), (430, 100)):
            page = browser.new_page(viewport={"width": width, "height": 820}, is_mobile=True,
                                    has_touch=True, color_scheme=mode, reduced_motion="reduce")
            exercise(page, width, mode, scale)
            page.close()
    browser.close()
