import { Matrix4, Vector3, Euler } from 'three'
import { flight, drop, progress, surface, plate, kneesY, anklesY } from './delivery.js'

// All pivots are specified on the sleigh reference, then unprojected to match
// the corresponding points of the cloud. A child inherits its parent's pose.
function anchor(x, y) {
  const z = surface(x, y)
  const s = (1 - z / 1150) * plate.unit
  return new Vector3((x - plate.cx) * s, (plate.cy - y) * s, z)
}
const waist = anchor(493, 432)
const chin = anchor(406, 228)
const shoulder = anchor(351, 296)
const palm = anchor(235, 436)
const collar = anchor(1326, 599)
const harness = anchor(1136, 630)
const knees = [931, 1068, 1289, 1445].map((x, i) => anchor(x, kneesY[i]))
const ankles = [865, 990, 1249, 1382].map((x, i) => anchor(x, anklesY[i]))
const toes = [anchor(793, 959), anchor(933, 890), anchor(1188, 891), anchor(1309, 928)]
const spread = [-0.42, 0.28, -0.27, 0.39]

export function createRider() {
  const bones = Array.from({ length: 13 }, () => new Matrix4())
  const root = new Matrix4()
  const euler = new Euler()
  const shift = new Matrix4()
  const hand = new Vector3()
  const hooves = toes.map(() => new Vector3())
  function project(out, point, bone, ride) {
    out.copy(point).applyMatrix4(bone).applyMatrix4(root)
    const scale = (ride[2] * 1150) / (1150 - ride[2] * out.z)
    out.x = ride[0] + scale * out.x
    out.y = ride[1] + scale * out.y
  }
  function pivot(out, parent, point, x, y, z) {
    out.makeRotationFromEuler(euler.set(x, y, z))
    out.setPosition(point)
    out.multiply(shift.makeTranslation(-point.x, -point.y, -point.z))
    if (parent) out.premultiply(parent)
  }
  function pose(phase, seconds, halfWidth, halfHeight) {
    const moving = seconds !== null
    const t = seconds ?? 0
    const ride = flight(phase, halfWidth, halfHeight, seconds)
    const reach = progress(phase, 4.6, 4.726) * (1 - progress(phase, 4.767, 4.846))
    const fly = moving ? 1 - progress(t, 3, 7.5) + progress(phase, 4.81, 4.99) : 0
    // Slow down gradually as the deer approaches. Ease the gallop into
    // a gentle hover before Santa leans forward, even on a manual visit.
    const stride = moving ? 2.1 * t + 5.4 * (1 - Math.exp(-t * 0.36)) : 0
    const calm = 1 - 0.72 * reach
    const beat = Math.sin(stride) * calm
    const sway = Math.sin(t * 0.83) * calm
    const lift = moving ? Math.sin(stride - 0.65) * calm : 0
    const nod = moving ? Math.sin(t * 1.25) * calm : 0
    const offer = moving ? progress(t, 4.1, 8.2) * (1 - progress(phase, 4.6, 4.72)) : 0
    ride[0] += 7 * sway * ride[2]
    ride[1] += ((4 + 3 * fly) * lift + 4 * sway) * ride[2]
    root.makeRotationFromEuler(euler.set(0.014 * lift, 0.024 * sway, -0.036 * fly + 0.011 * beat))

    // Santa leans over the rim while the runners stay level.
    pivot(
      bones[0],
      null,
      waist,
      0.115 * reach + 0.019 * beat + 0.03 * offer,
      0.025 * sway,
      0.027 * sway + 0.038 * reach,
    )
    pivot(bones[1], bones[0], chin, 0.07 * nod + 0.09 * reach, 0.042 * sway, 0.041 * nod)
    pivot(
      bones[2],
      bones[0],
      shoulder,
      -0.135 * offer - 0.034 * lift,
      0.025 * sway,
      0.018 * nod - 0.07 * offer + 0.04 * reach,
    )
    const deer = bones[12]
    pivot(deer, null, harness, 0.015 * beat, 0, 0.026 * beat)
    deer.elements[13] += (6 + 5 * fly) * beat
    pivot(bones[3], deer, collar, 0.047 * lift + 0.054 * reach, 0.022 * sway, -0.023 * beat)
    // The two diagonal pairs alternate. Flexion is mainly in depth, with the
    // hoof folding back about the ankle instead of sliding into the next leg.
    for (let i = 0; i < 4; i++) {
      const side = spread[i]
      const front = i >= 2
      const cycle = stride + (front ? 0 : 2.56) + (i % 2) * Math.PI
      const pace = moving ? Math.sin(cycle) : 0
      const fold = moving ? 0.5 + 0.5 * Math.cos(cycle - 0.55) : 0
      const swing = moving ? (-0.27 + (0.32 + 0.15 * fly) * pace * calm) * (front ? 1 : 0.62) : 0
      pivot(
        bones[4 + i],
        deer,
        knees[i],
        swing,
        0,
        side * fold * (front ? 0.2 : 0.16) + pace * 0.074 * calm,
      )
      pivot(bones[8 + i], bones[4 + i], ankles[i], -0.32 * fold * calm, 0, side * 0.079 * fold)
      project(hooves[i], toes[i], bones[8 + i], ride)
      hooves[i].z = moving ? 0.5 - 0.5 * pace : 0
    }
    project(hand, palm, bones[2], ride)
    const center = [hand.x, hand.y]
    return { ride, palm: center, gift: drop(phase, ride, center) }
  }
  return { root, bones, hooves, pose }
}
