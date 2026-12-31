import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PREFERENCES, normalizePreferences, kgToDisplay, displayToKg,
  kmToDisplay, displayToKm, metresToDisplay, displayToMetres, roundedDisplay, formatWeight, formatDistance,
} from '../src/preferences.ts'
import { initial } from '../src/model.ts'
import { combineProgress, recordChanges } from '../src/progress.ts'

test('legacy, malformed and partial preferences retain compatible defaults', () => {
  assert.deepEqual(normalizePreferences(undefined), DEFAULT_PREFERENCES)
  assert.deepEqual(normalizePreferences(null), DEFAULT_PREFERENCES)
  assert.deepEqual(normalizePreferences({appearance:'sepia', weightUnit:'oz', distanceUnit:'ft', restSeconds:1}), DEFAULT_PREFERENCES)
  const local = { weightUnit: 'lb', restSeconds: 0 }
  assert.deepEqual(normalizePreferences(local), {...DEFAULT_PREFERENCES, ...local})
  assert.deepEqual(local, {weightUnit:'lb', restSeconds:0})
})
test('canonical weight values and distance round-trip without conversion drift', () => {
  assert.equal(kgToDisplay(100,'kg'),100)
  assert.equal(displayToKg(100,'kg'),100)
  assert.equal(displayToKg(100,'lb'),45.359237)
  assert.equal(roundedDisplay(kgToDisplay(45.359237,'lb')),100)
  assert.equal(displayToKm(1,'mi'),1.609344)
  assert.equal(kmToDisplay(1.609344,'mi'),1)
  assert.equal(displayToMetres(1,'mi'),1609.344)
  assert.equal(metresToDisplay(1609.344,'mi'),1)
  assert.equal(displayToMetres(4.5,'km'),4500)
  for (const kg of [0, 0.5, 22.75, 130, 999]) {
    assert.ok(Math.abs(displayToKg(kgToDisplay(kg,'lb'),'lb')-kg) < 1e-10)
  }
  for (const metres of [0, 100, 1000, 42195]) {
    assert.ok(Math.abs(displayToMetres(metresToDisplay(metres,'mi'),'mi')-metres) < 1e-10)
  }
  assert.equal(formatWeight(45.359237,'lb'),'100 lb')
  assert.equal(formatDistance(1,'km'),'1 km')
})
test('account-local display preferences survive progress sync without changing workout logs', () => {
  const data = initial('2026-12-31')
  const preferences = { appearance:'dark', weightUnit:'lb', distanceUnit:'mi', restSeconds:60 }
  const log = {id:'prefs-test',day:'2026-12-31',workout:{id:'a',name:'Routine',minutes:30,moves:[{name:'Bench',sets:1,reps:5}]},seconds:1800,done:['0-0'],sets:{'0-0':{kg:45.359237,reps:5}}}
  const next = {...data, preferences}
  assert.deepEqual(recordChanges(data,next,{}),{})
  const synced = combineProgress(next,[{entry_key:'log:prefs-test',payload:log}],{})
  assert.deepEqual(synced.preferences,preferences)
  assert.deepEqual(synced.logs,[log])
  const switched = {...synced,preferences:{...preferences,weightUnit:'kg'}}
  assert.deepEqual(switched.logs,[log])
  assert.deepEqual(recordChanges(synced,switched,{}),{})
})

test('preferences persist encrypted per account, and sign-out cannot transfer them', async () => {
  const { randomBytes } = await import('node:crypto')
  const { storeKey } = await import('../src/model.ts')
  const { lockOtherAccounts, openCache } = await import('../src/privateCache.ts')
  const storage = new Map()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key,value) => storage.set(key,value),
    removeItem: key => storage.delete(key),
  }})
  const key = randomBytes(32).toString('base64')
  const open = (id) => openCache(id,id+'@example.invalid',async () => key,new AbortController().signal)
  try {
    const account = await open('athlete-a')
    const preferences = {appearance:'light',weightUnit:'lb',distanceUnit:'mi',restSeconds:30}
    await account.save({...account.snapshot,data:{...account.snapshot.data,preferences}})
    assert.doesNotMatch(storage.get(storeKey+':athlete-a'), /weightUnit|light/)
    assert.deepEqual((await open('athlete-a')).snapshot.data.preferences, preferences)
    lockOtherAccounts('athlete-b')
    const next = await open('athlete-b')
    assert.deepEqual(normalizePreferences(next.snapshot.data.preferences),DEFAULT_PREFERENCES)
    lockOtherAccounts('athlete-a')
    assert.deepEqual((await open('athlete-a')).snapshot.data.preferences,preferences)
  } finally {
    delete globalThis.localStorage
  }
})
