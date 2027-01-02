"""Check the actual launch document (guest mode), including reduced motion."""
import os,time
from playwright.sync_api import sync_playwright
base=os.getenv('GYMQUEST_TEST_URL','http://127.0.0.1:4187')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'),args=['--no-sandbox'])
 for theme in ('light','dark'):
  page=browser.new_page(viewport={'width':350,'height':780},color_scheme=theme)
  page.goto(base,wait_until='domcontentloaded')
  splash=page.locator('#gq-launch-splash')
  brand=splash.locator('.gq-launch-brand')
  # Seek CSS animation rather than racing the browser's first paint.
  positions=brand.evaluate("""el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=0;const start=el.getBoundingClientRect().x;a.currentTime=840;const end=el.getBoundingClientRect();a.play();return {start,endX:end.x,center:end.x+end.width/2,width:innerWidth}}""")
  assert positions['start']<0 and abs(positions['center']-positions['width']/2)<2,positions
  assert splash.get_attribute('aria-hidden')=='true'
  splash.wait_for(state='hidden',timeout=3500)
  page.get_by_role('link',name='Workouts',exact=True).click()
  assert not splash.is_visible(), 'Navigation should not replay splash'
  page.get_by_label('Search my routines').focus()
  page.get_by_label('Search my routines').blur()
  assert not splash.is_visible(), 'Typing and blurring must not replay splash'
  page.reload(wait_until='domcontentloaded')
  assert splash.count()==1
  splash.wait_for(state='hidden',timeout=3500)
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  page.close()
  reduced=browser.new_page(viewport={'width':350,'height':780},color_scheme=theme,reduced_motion='reduce')
  reduced.goto(base)
  assert not reduced.locator('#gq-launch-splash').is_visible()
  reduced.get_by_role('link',name='Workouts',exact=True).click()
  reduced.close()
  print(f'PASS {theme}: left-to-center, automatic reveal, no replay on navigation, reduced motion')
 browser.close()
