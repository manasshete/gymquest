"""Actual browser regression for routine cards: prevent sideways title squeeze.
Start a guest-mode Vite server or serve dist; set GYMQUEST_TEST_URL.
"""
import os,json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),args=['--no-sandbox'])
 base=os.environ.get('GYMQUEST_TEST_URL','http://127.0.0.1:4185')
 for width in (320,350,390,768,1280):
  for theme in ('light','dark'):
   page=browser.new_page(viewport={'width':width,'height':844},color_scheme=theme,reduced_motion='reduce')
   page.goto(base+'/#workouts')
   page.locator('.routineOpen').first.wait_for()
   # Seed a disposable guest snapshot with the same names and realistic long lists.
   page.evaluate("""() => {const key='gymquest-v1', d=JSON.parse(localStorage.getItem(key)); d.workouts.unshift(
     {id:'layout-fixture-a',name:'Gym Strength Basics',minutes:35,moves:[{name:'Leg Press',sets:3,reps:10},{name:'Bench Press',sets:3,reps:10},{name:'Lat pulldown',sets:3,reps:10},{name:'Seated hamstring curl',sets:2,reps:10}]},
     {id:'layout-fixture-b',name:'Upper Body A',minutes:45,moves:[{name:'Incline press',sets:3,reps:10},{name:'Chest-supported row',sets:3,reps:10},{name:'Lat pulldown',sets:3,reps:10},{name:'Cable lateral raise',sets:2,reps:10},{name:'Overhead cable triceps extension',sets:2,reps:10},{name:'Bayesian cable curl',sets:2,reps:10}]});localStorage.setItem(key,JSON.stringify(d))}""")
   page.reload()
   for scale in (1,1.25):
    page.evaluate("(s)=>document.documentElement.style.fontSize=(16*s)+'px'",scale)
    for name in ('Gym Strength Basics','Upper Body A'):
     card=page.locator('.routineOpen').filter(has=page.get_by_role('heading',name=name,exact=True)).first
     card.wait_for()
     article=card.locator('..')
     assert article.get_by_role('button').count()==1
     assert article.locator('.routineTools,.moveFolder').count()==0
     result=card.evaluate(r"""el=>{const head=el.querySelector('h2'), title=el.querySelector('.routineTitle'), meta=el.querySelector('p'), desc=el.querySelector('.routineExercises');
          const h=head.getBoundingClientRect(), t=title.getBoundingClientRect(), m=meta.getBoundingClientRect(), d=desc.getBoundingClientRect(), b=el.getBoundingClientRect();
          const oneWord=Math.max(...title.textContent.split(/\s+/).map(word=>{let c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(title).font;return c.measureText(word).width}));
          return {stacked:h.bottom<=m.top+1&&m.bottom<=d.top+1,wide:m.width>=b.width-2&&d.width>=b.width-2,titleSpace:t.width>=Math.min(oneWord,b.width-60)-2,noClip:el.scrollWidth<=el.clientWidth+1,display:getComputedStyle(el).display}}""")
     assert all(result[k] for k in ('stacked','wide','titleSpace','noClip')), (width,theme,scale,name,result)
     assert result['display']=='grid',result
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
   if width==350 and theme=='light' and os.getenv('GYMQUEST_CARD_SCREENSHOT'):
    page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Gym Strength Basics',exact=True)).locator('..').screenshot(path=os.environ['GYMQUEST_CARD_SCREENSHOT'])
   print(f'PASS {width}px {theme}: stacked, readable, enlarged text')
   page.close()
 browser.close()
