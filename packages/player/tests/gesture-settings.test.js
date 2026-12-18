import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, loadSettings, saveSettings } from '../src/gesture-settings.js'

test('save only the selected numeric gesture settings and handle invalid data', () => {
  let data
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => data,
      setItem: (_, v) => {
        data = v
      },
    },
  })
  try {
    assert.deepEqual(loadSettings(), defaults)
    const values = { distance: 8.5, speed: 35, guard: 2.3 }
    assert.equal(saveSettings({ ...values, other: 'not stored' }), true)
    assert.deepEqual(JSON.parse(data), values)
    assert.deepEqual(loadSettings(), values)
    data = 'invalid'
    assert.deepEqual(loadSettings(), defaults)
    data = '{"guard":-1,"distance":500,"speed":45}'
    assert.deepEqual(loadSettings(), { ...defaults, speed: 45 })
  } finally {
    delete globalThis.localStorage
  }
})
test('denied storage leaves the controls usable for the session', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw Error('denied')
    },
  })
  try {
    assert.equal(saveSettings(defaults), false)
    const trial = loadSettings()
    trial.speed = 36
    assert.equal(loadSettings().speed, 21)
  } finally {
    delete globalThis.localStorage
  }
})
