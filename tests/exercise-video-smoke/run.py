"""Play actual bundled video guides without external network or accounts."""
import os
from playwright.sync_api import sync_playwright,expect
url=os.getenv('GYMQUEST_TEST_URL','http://127.0.0.1:4185')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),args=['--no-sandbox'])
    for width,theme in [(320,'dark'),(430,'light')]:
        page=browser.new_page(viewport={'width':width,'height':844},reduced_motion='reduce',color_scheme=theme)
        errors=[]
        external=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:external.append(r.url) if r.url.startswith('https://') else None)
        page.goto(url+'#workouts')
        routine=page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Gym Strength Basics',exact=True))
        # Use one of the preloaded routines with a known strength movement.
        if routine.count()==0: routine=page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Upper Body',exact=True))
        routine.first.click()
        dialog=page.get_by_role('dialog')
        guide=dialog.locator('details.exerciseGuide').filter(has_text='Bench Press').first
        guide.locator('summary').click()
        player=guide.locator('video')
        expect(player).to_be_visible(timeout=15000)
        page.wait_for_function("!!document.querySelector('dialog video') && document.querySelector('dialog video').readyState >= 1",timeout=15000)
        assert player.evaluate("el=>el.currentSrc.startsWith('blob:') && el.duration>2 && el.videoWidth>0")
        player.evaluate("el=>el.play()")
        page.wait_for_function("document.querySelector('dialog video').currentTime>0.15",timeout=7000)
        player.evaluate("el=>el.pause()")
        player.evaluate("el=>el.dispatchEvent(new Event('error'))")
        expect(guide.locator('.exerciseImages')).to_be_visible()
        expect(guide.get_by_text('Video could not play on this device.',exact=False)).to_be_visible()
        guide.locator('summary').click()
        expect(guide.locator('video')).to_have_count(0)
        dialog.get_by_role('button',name='Close',exact=True).click()
        # Library path and direct calisthenics stage also expose the player.
        page.get_by_role('link',name='Workout tools',exact=True).click()
        page.get_by_role('link',name='Browse exercises',exact=True).click()
        picker=page.locator('.exercisePicker')
        picker.get_by_label('Search exercises').fill('Pull-up')
        library_guide=picker.locator('details.exerciseGuide').filter(has_text='Pull-up').first
        library_guide.locator('summary').click()
        expect(library_guide.locator('video')).to_be_visible(timeout=15000)
        library_guide.locator('summary').click()
        expect(library_guide.locator('video')).to_have_count(0)
        picker.get_by_role('button',name='Close',exact=True).click()
        page.goto(url+'#workouts/calisthenics')
        page.get_by_role('link',name='Bar muscle-up',exact=False).first.click()
        skill=page.locator('.skillCurrent')
        guide=skill.locator('details.exerciseGuide')
        guide.locator('summary').click()
        expect(guide.locator('video')).to_be_visible(timeout=15000)
        page.wait_for_function("document.querySelector('.skillCurrent video')?.readyState >= 1",timeout=15000)
        guide.locator('video').evaluate("el=>el.play()")
        page.wait_for_function("document.querySelector('.skillCurrent video').currentTime>0.15",timeout=7000)
        guide.locator('summary').click()
        page.get_by_text('Choose a level to practise',exact=True).click()
        page.get_by_role('button',name='Active hang',exact=False).click()
        guide=skill.locator('details.exerciseGuide')
        guide.locator('summary').click()
        expect(guide.locator('video')).to_be_visible(timeout=15000)
        expect(guide.get_by_text('Illustrated position and movement guide',exact=True)).to_be_visible()
        page.wait_for_function("document.querySelector('.skillCurrent video')?.readyState >= 1",timeout=15000)
        guide.locator('video').evaluate("el=>el.play()")
        page.wait_for_function("document.querySelector('.skillCurrent video').currentTime>0.15",timeout=7000)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not errors,errors
        assert not external,external
        if os.getenv('GYMQUEST_VIDEO_SCREENSHOT') and width==430:
            guide.scroll_into_view_if_needed()
            page.screenshot(path=os.environ['GYMQUEST_VIDEO_SCREENSHOT'])
        print('PASS',width,theme,'routine video playback, close/release, library and calisthenics, no external requests')
        page.close()
    browser.close()
