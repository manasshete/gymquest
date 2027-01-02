import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/design-system.css', import.meta.url), 'utf8')
const style = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
const darkBlock = css.match(/^:root\s*\{([^}]*)\}/m)?.[1]
const lightBlock = css.match(/:root\[data-theme='light'\]\s*\{([^}]*)\}/)?.[1]
function tokens(block) {
  assert.ok(block)
  return Object.fromEntries([...block.matchAll(/--gq-([\w-]+):\s*(#[\da-f]{6})\s*;/gi)]
    .map((match) => [match[1], match[2]]))
}
function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map((channel) => parseInt(channel,16)/255)
    .map((x) => x<=0.04045 ? x/12.92 : ((x+0.055)/1.055)**2.4)
  return channels.reduce((sum, x, i) => sum + x*[0.2126,0.7152,0.0722][i],0)
}
function contrast(a,b) {
  const values=[luminance(a),luminance(b)].sort((x,y)=>y-x)
  return (values[0]+0.05)/(values[1]+0.05)
}
const pairs = [
  ['text','canvas'],['text','surface'],['text','raised'],['text','field'],
  ['secondary','canvas'],['secondary','surface'],['secondary','raised'],
  ['muted','field'],['link','surface'],['accent-ink','accent'],
  ['success','success-soft'],['warning','surface'],
  ['danger','surface'],['danger-text','danger-fill']
]
for (const [theme, palette] of [['dark', tokens(darkBlock)],['light',tokens(lightBlock)]]) {
  test(theme+' semantic text pairs meet AA 4.5:1',()=>{
    for (const [fg,bg] of pairs) {
      assert.ok(palette[fg]&&palette[bg],fg+' or '+bg+' missing')
      const value=contrast(palette[fg],palette[bg])
      assert.ok(value>=4.5,fg+' / '+bg+' = '+value.toFixed(2))
    }
  })
}
test('design system is imported and honors reduced motion',()=>{
  assert.match(style,/import ['"]\.\/design-system\.css/)
  assert.match(css,/prefers-color-scheme: light/)
  assert.match(css,/prefers-reduced-motion: reduce[\s\S]*animation-duration: \.01ms !important/)
  assert.match(css,/prefers-reduced-motion: reduce[\s\S]*transition-duration: \.01ms !important/)
})

test('automatic and explicit light palettes stay aligned',()=>{
  const autoBlock=css.match(/:root:not\(\[data-theme='dark'\]\)\s*\{([^}]*)\}/)?.[1]
  assert.deepEqual(tokens(autoBlock),tokens(lightBlock))
})

test('midnight canvas and its neutral surfaces are applied without changing light mode',()=>{
  const dark=tokens(darkBlock),light=tokens(lightBlock)
  assert.equal(dark.canvas,'#101114')
  assert.equal(dark.surface,'#1b1d23')
  assert.equal(dark.raised,'#252830')
  assert.equal(dark.accent,'#b5f276')
  assert.equal(light.canvas,'#f1f4ef')
  assert.equal(light.surface,'#ffffff')
  assert.equal(light.accent,'#285c39')
  for(const key of ['canvas','surface','raised','field']) {
    const rgb=dark[key].slice(1).match(/../g).map(h=>parseInt(h,16))
    assert.ok(Math.max(...rgb)-Math.min(...rgb)<=12,'neutral '+key)
  }
})
