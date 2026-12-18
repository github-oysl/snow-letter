// Distances are percentages of the camera frame width, speed is % / s.
export const defaults = Object.freeze({ distance: 6.5, speed: 21, guard: 1.6 })
export const ranges = {
  distance: [3, 20, 0.5],
  speed: [5, 80, 1],
  guard: [0.2, 3, 0.1],
}
const key = 'snow-letter.gestures.v1'

export function loadSettings() {
  const result = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    for (const [name, [min, max, step]] of Object.entries(ranges)) {
      const n = saved?.[name]
      if (Number.isFinite(n) && n >= min && n <= max) {
        result[name] = Number((Math.round(n / step) * step).toFixed(1))
      }
    }
  } catch {
    // Private browsing and a damaged storage entry must not block startup.
  }
  return result
}

export function saveSettings({ distance, speed, guard }) {
  try {
    localStorage.setItem(key, JSON.stringify({ distance, speed, guard }))
    return true
  } catch {
    return false
  }
}
