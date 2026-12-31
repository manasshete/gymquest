import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = name => readFileSync(new URL('../'+name, import.meta.url),'utf8')

test('Questline launcher and web icon have the same 37 dots within adaptive safe bounds', () => {
  const foreground = read('android/res/drawable/launcher_foreground.xml')
  const normal = read('android/res/drawable/launcher.xml')
  const adaptive = read('android/res/drawable-v26/launcher.xml')
  const web = read('public/barbell.svg')
  const centers = [...foreground.matchAll(/M(\d+),(\d+) a3,3 0 1,0 6,0/g)].map(m=>[Number(m[1])+3, Number(m[2])])
  const svgCenters = [...web.matchAll(/<circle cx="(\d+)" cy="(\d+)" r="3"\/>/g)].map(m=>[Number(m[1]), Number(m[2])])
  assert.equal(centers.length,37)
  assert.deepEqual(centers,svgCenters)
  for(const [x,y] of centers)assert.ok(Math.hypot(x-54,y-54)+3<=33)
  assert.match(foreground, /#B5F276/)
  assert.match(normal, /#111614/)
  assert.match(adaptive, /@drawable\/launcher_foreground/)
  assert.match(adaptive, /@color\/questline_launcher_background/)
  const manifest=read('android/AndroidManifest.xml')
  assert.match(manifest,/android:icon="@drawable\/launcher"/)
  assert.match(manifest,/android:roundIcon="@drawable\/launcher"/)
})
