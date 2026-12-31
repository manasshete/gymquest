"""Select the six-day focus split through the mobile workout schedule."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':390,'height':844},reduced_motion='reduce')
    page.goto(os.getenv('GYMQUEST_TEST_URL','http://127.0.0.1:4185')+'/#workouts')
    names=['Chest + Triceps','Back + Biceps','Legs (Focus Split)','Shoulders','Core + Abs','Back + Shoulders','Rest day']
    page.get_by_role('button',name='Choose workout split').click()
    dialog=page.get_by_role('dialog')
    dialog.get_by_label('Workout split').select_option(label='Back & Shoulder Focus · 6 days')
    assert dialog.locator('label.row select').count()==7
    for selector,name in zip(dialog.locator('label.row select').all(),names):
        assert selector.locator('option:checked').inner_text()==name
    dialog.get_by_role('button',name='Save Plan').click()
    expect(page.get_by_role('dialog')).not_to_be_visible()
    library=page.locator('.routineManager')
    for name in names[:-1]:
        expect(library.get_by_role('heading',name=name,exact=True)).to_be_visible()
    expect(library.get_by_role('heading',name='Upper Body A',exact=True)).to_be_visible()
    count=library.locator('.routineManaged').count()
    page.reload()
    page.get_by_role('button',name='Choose workout split').click()
    for selector,name in zip(page.get_by_role('dialog').locator('label.row select').all(),names):
        assert selector.locator('option:checked').inner_text()==name
    page.get_by_role('dialog').get_by_label('Workout split').select_option(label='Back & Shoulder Focus · 6 days')
    page.get_by_role('dialog').get_by_role('button',name='Save Plan').click()
    assert library.locator('.routineManaged').count()==count
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('PASS mobile focus split selection, save, reload, no duplicate routines, existing workouts preserved')
    browser.close()
