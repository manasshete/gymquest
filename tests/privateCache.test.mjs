import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, storeKey } from '../src/model.ts'
import { lockOtherAccounts, openCache, privateName } from '../src/privateCache.ts'
import { randomBytes } from 'node:crypto'

const saved = new Map()
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: k => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: k => saved.delete(k),
}})
const key = randomBytes(32).toString('base64')
const open = (id, fetch = async () => key, signal = new AbortController().signal) =>
  openCache(id, 'private@example.invalid', fetch, signal)
const offline = async () => { throw Error('Offline') }
test.beforeEach(() => saved.clear())

test('neither account imports the unowned guest slot', async () => {
  saved.set(storeKey, JSON.stringify({ ...initial('2026-12-01'), name: 'Guest', logs: [{ id: 'old' }] }))
  for (const id of ['a', 'b']) {
    const { snapshot } = await open(id)
    assert.equal(snapshot.data.name, 'Athlete')
    assert.equal(snapshot.data.logs.length, 0)
    assert.ok(!snapshot.pending['log:old'])
  }
  assert.ok(saved.has(storeKey))
})
test('skill choices and planned practice stay in the owner’s offline cache', async () => {
  const a = await open('a')
  const practice = { goal: 'handstand', skills: { handstand: { stage: 'pike', date: '2027-01-01', unlocked: true } } }
  await a.save({ ...a.snapshot, data: { ...a.snapshot.data, practice } })
  assert.doesNotMatch(saved.get(storeKey + ':a'), /handstand|pike/)
  assert.deepEqual((await open('a', offline)).snapshot.data.practice, practice)
  lockOtherAccounts('b')
  assert.equal((await open('b')).snapshot.data.practice, undefined)
  assert.equal((await open(undefined)).snapshot.data.practice, undefined)
  assert.deepEqual((await open('a')).snapshot.data.practice, practice)
})
test('encrypts an existing account, locks on logout, and recovers pending workouts after login', async () => {
  const account = { ...initial('2026-12-01'), name: 'private', logs: [{ id: 'pending-workout' }] }
  saved.set(storeKey + ':a', JSON.stringify(account))
  const cache = await open('a')
  assert.equal(cache.snapshot.data.name, 'Athlete')
  assert.ok(cache.snapshot.pending['log:pending-workout'])
  assert.doesNotMatch(saved.get(storeKey + ':a'), /pending-workout|private/)
  assert.deepEqual((await open('a', offline)).snapshot, cache.snapshot)
  lockOtherAccounts()
  assert.ok(![...saved.values()].includes('a:' + key))
  await assert.rejects(open('a', offline))
  await cache.save({ ...cache.snapshot, data: initial('2026-12-01') })
  assert.deepEqual((await open('a')).snapshot, cache.snapshot)
})
test('changing account locks the prior key and copied caches fail authentication', async () => {
  const a = await open('a')
  await a.save(a.snapshot)
  lockOtherAccounts('b')
  await assert.rejects(open('a', offline))
  saved.set(storeKey + ':b', saved.get(storeKey + ':a'))
  await assert.rejects(open('b'))
})
test('an interrupted unlock cannot restore a key after sign out', async () => {
  const controller = new AbortController()
  const result = open('a', async () => { controller.abort(); return key }, controller.signal)
  await assert.rejects(result)
  assert.equal(saved.size, 0)
})
test('legacy name defaults are removed without changing custom names', () => {
  assert.equal(privateName('Jane', 'jane@example.invalid'), 'Athlete')
  assert.equal(privateName('abcdefghijklmnopqrst', 'abcdefghijklmnopqrstuvwxyz@example.invalid'), 'Athlete')
  assert.equal(privateName('Coach', 'jane@example.invalid'), 'Coach')
})

test('library upgrade preserves legacy pending progress, saves seed once inside the encrypted cache, and does not leak across accounts', async () => {
  const data=initial('2026-12-31')
  const routine={id:'private-routine',name:'Private routine',minutes:30,moves:[{name:'Pull-up',sets:3,reps:5}]}
  data.workouts.unshift(routine)
  const oldPending={'check:2026-12-31:water':{entry:{entry_key:'check:2026-12-31:water',payload:true},importOnly:false}}
  saved.set(storeKey+':a',JSON.stringify({...data,pending:oldPending}))
  const first=await open('a')
  assert.equal(first.snapshot.data.librarySyncVersion,1)
  assert.deepEqual(first.snapshot.pending['check:2026-12-31:water'],oldPending['check:2026-12-31:water'])
  assert.deepEqual(first.snapshot.pending['libroutine:private-routine'],{entry:{entry_key:'libroutine:private-routine',payload:routine},importOnly:true})
  await first.save({...first.snapshot,pending:{}})
  assert.doesNotMatch(saved.get(storeKey+':a'),/Private routine/)
  assert.deepEqual((await open('a',offline)).snapshot.pending,{})
  lockOtherAccounts('b')
  const other=await open('b')
  assert.ok(!other.snapshot.data.workouts.some(w=>w.id===routine.id))
  assert.ok(!Object.keys(other.snapshot.pending).some(k=>k.startsWith('lib')))
})
