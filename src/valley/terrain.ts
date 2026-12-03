/**
 * The valley's shape: a winding ring-shaped valley, so the camera path is a
 * closed loop and the flight never ends. Everything here is deterministic.
 */

/** Valley centre-line radius at angle theta. */
export const RING = 120
export function ringRadius(theta: number) {
  return RING + 9 * Math.sin(3 * theta) + 4.5 * Math.sin(5 * theta + 1.3)
}

// Small value-noise implementation (no dependencies)
function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return s - Math.floor(s)
}
function smooth(t: number) {
  return t * t * (3 - 2 * t)
}
export function noise2(x: number, y: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = smooth(x - xi)
  const yf = smooth(y - yi)
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return (a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf) * 2 - 1
}
export function fbm(x: number, y: number, octaves = 4) {
  let sum = 0
  let amp = 0.5
  let freq = 1
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x * freq, y * freq)
    freq *= 2.03
    amp *= 0.5
  }
  return sum
}

/** Signed distance from the valley centre-line (negative = inside the ring). */
export function offsetFromCentre(x: number, z: number) {
  const theta = Math.atan2(z, x)
  return Math.hypot(x, z) - ringRadius(theta)
}

/** Ground height at (x, z). */
export function heightAt(x: number, z: number) {
  const d = offsetFromCentre(x, z)
  const ad = Math.abs(d)
  const floor = fbm(x * 0.035, z * 0.035) * 1.6
  const wall = Math.pow(Math.min(ad, 70) / 26, 2) * 9
  const ridges = fbm(x * 0.018 + 7, z * 0.018 - 3, 5) * 9 * Math.min(1, Math.max(0, (ad - 12) / 30))
  return floor + wall + ridges
}
