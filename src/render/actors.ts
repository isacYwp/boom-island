import * as T from 'three'
import type { Gender, Player, Projectile } from '../core/contracts'
import type { WeaponId } from '../core/weapons'
import { Face } from './face'
import { drillBit, paperPlane, weaponPart, windWake } from './gear'
import {
  ActorMaterials,
  boot,
  glove,
  jacket,
  leg,
  looseCloth,
  lowerArm,
  ponytail,
  sculptFace,
  upperArm,
} from './actor-parts'

const { clamp, lerp, degToRad } = T.MathUtils

// Each bone points along its local +Y axis. Keep the endpoints constrained when
// rotating through a pose, so boots, elbows and gloves stay in contact.
function segment(
  joint: T.Group,
  length: number,
  x: number,
  y: number,
  endX: number,
  endY: number,
  z: number,
) {
  joint.position.set(x, y, z)
  joint.rotation.z = Math.atan2(y - endY, x - endX) + Math.PI / 2
  joint.scale.y = Math.max(0.24, Math.hypot(x - endX, y - endY) / length)
}

class Limbs {
  readonly thigh: T.Group
  readonly calf: T.Group
  readonly shoe: T.Group
  readonly sleeve: T.Group
  readonly arm: T.Group
  readonly hand: T.Group
  constructor(
    root: T.Group,
    materials: ActorMaterials,
    female: boolean,
    readonly side: number,
  ) {
    const group = new T.Group()
    group.name = side === -1 ? 'Near' : 'Far'
    root.add(group)
    this.thigh = leg(true).finish(group, materials, 'Hip')
    this.calf = leg(false).finish(group, materials, 'Knee')
    this.shoe = boot().finish(group, materials, 'Ankle')
    this.sleeve = upperArm(female).finish(group, materials, 'Shoulder')
    this.arm = lowerArm().finish(group, materials, 'Elbow')
    this.hand = glove().finish(group, materials, 'Grip')
    for (const limb of [this.thigh, this.calf, this.arm, this.sleeve]) limb.scale.x = 1.17
    this.hand.scale.setScalar(1.13)
    this.shoe.scale.set(1.14, 1.04, 1)
  }

  lower(hip: T.Vector3, prone: number, step: number, lift: number, slope: number, falling: number) {
    const i = this.side,
      z = -i * 3.1
    const topX = hip.x + i * (3.25 - 2.9 * prone)
    const ankleX = lerp(i * (9.5 + step - falling * 3.2), -41 + i * 4, prone)
    const ankleY = lerp(5.5 + ankleX * Math.tan(slope) + lift + falling * (3 - i * 2), 7.5, prone)
    const kneeX = (topX + ankleX) / 2 + (1 - prone) * (4.8 + 2.7 * falling + lift * 0.42)
    const kneeY = lerp((hip.y + ankleY) / 2, 5.35, prone)
    segment(this.thigh, 12, topX, hip.y, kneeX, kneeY, z)
    segment(this.calf, 11.8, kneeX, kneeY, ankleX, ankleY, z)
    this.shoe.position.set(ankleX, ankleY, z)
    this.shoe.rotation.z = lerp(slope - lift * 0.072 - falling * 0.32, -1.24, prone)
    this.shoe.rotation.y = -0.1 * i
  }

  upper(hip: T.Vector3, tilt: number, held: T.Group, prone: number, carrying: boolean) {
    const isNear = this.side < 0
    const z = isNear ? 4.9 : -5.3
    const x = hip.x - 15 * Math.sin(tilt) + this.side * (1 - prone) * 5.4
    const y = hip.y + 15 * Math.cos(tilt)
    const angle = held.rotation.z
    const ca = Math.cos(angle),
      sa = Math.sin(angle)
    // Cradle the folded wings on the palms, or grip the stock and fore-end.
    const reach = carrying ? (isNear ? -9 : 2) : isNear ? 4.2 : 18
    const drop = carrying ? (isNear ? 2.1 : 0.15) : isNear ? 6.8 : 8.1
    const handX = lerp(held.position.x + reach * ca + drop * sa, isNear ? -1 : 8, prone)
    const handY = lerp(held.position.y + reach * sa - drop * ca, isNear ? 5.2 : 6, prone)
    // Two-segment IK in the battle plane. Let the elbow bend down and tuck
    // alongside the chest. At rest the open hand props the chin on the turf.
    const dx = handX - x,
      dy = handY - y
    const dist = Math.max(0.01, Math.hypot(dx, dy))
    const bend = Math.sqrt(Math.max(0, 9.6 * 9.6 - (dist * dist) / 4))
    const elbowX = lerp(x + dx * 0.5 + (dy / dist) * bend, isNear ? -8.75 : -3.4, prone)
    const elbowY = lerp(y + dy * 0.5 - (dx / dist) * bend, 4.22, prone)
    segment(this.sleeve, 8.2, x, y, elbowX, elbowY, z)
    segment(this.arm, 8, elbowX, elbowY, handX, handY, z)
    this.hand.position.set(handX, handY, z)
    this.hand.rotation.z = lerp((isNear ? -0.55 : -0.17) + angle, -0.55, prone)
  }

  ride(hip: T.Vector3, tilt: number, flutter: number) {
    const side = this.side
    const shoulderX = hip.x - 15 * Math.sin(tilt) + side * 4.6
    const shoulderY = hip.y + 15 * Math.cos(tilt)
    const elbowX = shoulderX + 3.2,
      elbowY = shoulderY - 8
    const z = -5.1 * side
    segment(this.sleeve, 8.2, shoulderX, shoulderY, elbowX, elbowY, z)
    segment(this.arm, 8, elbowX, elbowY, 11, 24, z)
    this.hand.position.set(11, 24, z)
    this.hand.rotation.z = -0.3
    // Knees clear the belly of the plane. The nearer boot hangs over the fold.
    const kneeX = hip.x + 10 + 1.8 * side,
      kneeY = hip.y - 3.6
    const ankleX = kneeX - 5 + flutter,
      ankleY = kneeY - 10
    const legZ = side === -1 ? 14 : -6
    segment(this.thigh, 12, hip.x, hip.y, kneeX, kneeY, legZ)
    segment(this.calf, 11.8, kneeX, kneeY, ankleX, ankleY, legZ)
    this.shoe.position.set(ankleX, ankleY, legZ)
    this.shoe.rotation.set(0, -0.1 * side, -0.55 + 0.06 * flutter)
  }
}

/**
 * Replaceable procedural avatar for the first playable build.
 * Logical feet and muzzle coordinates come from the simulation. Secondary
 * motion, blink, flinch and actual screen size never feed back into aiming.
 */
export class FighterModel {
  readonly root = new T.Group()
  private readonly mats = new ActorMaterials()
  private readonly chest: T.Group
  private readonly head: T.Group
  private readonly face: Face
  private readonly cloth: { target: T.BufferAttribute; original: Float32Array }[] = []
  private readonly pony: T.Group | null
  private readonly hem: T.Group
  private readonly cannon: T.Group
  private readonly bit?: T.Group
  private readonly aircraft: T.Group
  private readonly wake: T.Group
  private readonly limbs: Limbs[]
  private readonly female: boolean
  private rest: number | null = null
  private gait = 0
  private stride = 0
  private air = 0
  private pitch = 0
  private landing = 0
  private launched = false

  constructor(gender: Gender, weapon: WeaponId) {
    const female = (this.female = gender === 'female')
    this.root.name = female ? 'Aviator' : 'Navigator'
    this.chest = jacket(female).finish(this.root, this.mats, 'Coat')
    this.hem = looseCloth(female).finish(this.chest, this.mats, female ? 'Scarf' : 'Coattails')
    this.head = sculptFace(female).finish(this.root, this.mats, 'Head')
    this.face = new Face(this.head, female)
    this.head.scale.setScalar(1.43)
    this.hem.traverse((node) => {
      if (node instanceof T.Mesh) {
        const target = node.geometry.attributes.position
        target.setUsage(T.DynamicDrawUsage)
        this.cloth.push({ target, original: target.array.slice() })
      }
    })
    this.pony = female ? ponytail().finish(this.head, this.mats, 'Ponytail') : null
    if (this.pony) this.pony.position.set(-9, 8, -5)
    this.cannon = weaponPart(weapon).finish(this.root, this.mats, weapon)
    if (weapon === 'drill') this.bit = drillBit().finish(this.cannon, this.mats, 'DrillBit')
    this.cannon.scale.y = 1.12
    this.chest.scale.set(1.19, 1, 1.06)
    this.aircraft = paperPlane().finish(this.root, this.mats, 'PaperPlane')
    this.aircraft.visible = false
    this.wake = windWake().finish(this.aircraft, this.mats, 'Wake')
    this.wake.position.set(-36, 6, 1)
    this.limbs = [-1, 1].map((side) => new Limbs(this.root, this.mats, female, side))
  }

  update(
    player: Player,
    active: boolean,
    dt: number,
    time: number,
    flight?: Projectile,
    planeSelected = false,
    charging = false,
  ) {
    const t = time + (this.female ? 0 : 1.32)
    const dead = player.hp <= 0
    const flying = player.flying && !dead
    const target = (!active || dead) && !player.airborne && !flying ? 1 : 0
    const smooth = 1 - Math.exp(-dt * 16)
    const turn = flying && flight?.vx ? Math.sign(flight.vx) : player.facing
    // The selection survives the landing until the turn actually ends.
    // Avoid drawing a second takeoff pose while the pilot settles.
    if (!planeSelected || charging) this.launched = false
    if (flying) this.launched = true
    const carrying = active && planeSelected && !this.launched && !dead
    const wasFlying = this.aircraft.visible && this.wake.visible
    if (wasFlying && !flying) this.landing = 1
    else this.landing = Math.max(0, this.landing - dt * 3)
    if (flying) {
      const pitch = flight ? clamp(Math.atan2(-flight.vy, Math.abs(flight.vx)) * 0.45, -0.55, 0.55) : 0
      // An aborted flight retraces its route in reverse. Flip the nose and
      // rider together immediately, smoothing only within the same heading.
      this.pitch = wasFlying && this.root.scale.x === turn ? lerp(this.pitch, pitch, smooth) : pitch
      this.wake.scale.x = 1 + 0.19 * Math.sin(t * 29)
      this.wake.scale.y = 1 + 0.12 * Math.cos(t * 21)
    }
    this.aircraft.visible = flying || carrying
    this.wake.visible = flying
    this.cannon.visible = !this.aircraft.visible
    const p = (this.rest = lerp(this.rest ?? target, target, smooth))
    this.stride = lerp(this.stride, Number(player.walking && !player.airborne), smooth)
    this.air = lerp(this.air, Number(player.airborne || flying), smooth)
    this.gait += dt * 12 * this.stride
    const charge = charging ? player.power * 0.01 : 0
    const breath = dead ? 0 : Math.sin(3.1 * t) * 0.6
    const slope = clamp(degToRad(player.slope), -0.6, 0.6)
    const angle = degToRad(player.angle + (planeSelected ? 0 : player.slope))
    if (carrying) {
      this.aircraft.scale.setScalar(0.49)
      this.aircraft.rotation.z = angle
      this.aircraft.position.set(16.4 + 2.4 * Math.sin(angle), 34 + 2.8 * charge + breath, -1)
    } else if (flying) {
      this.aircraft.scale.setScalar(1)
      this.aircraft.rotation.z = 0
      this.aircraft.position.set(0, 0, 0)
    }
    const kick = clamp(player.recoil, 0, 1)
    const hurt = clamp(player.hurt, 0, 1)
    // Spring from the low seated pose into a short landing crouch.
    const crouch = this.landing * (7 - 3 * Math.sin(this.landing * Math.PI * 2))
    const bend = 1.08 * (1 + Math.cos(this.gait * 2)) * this.stride - charge * 2.08 - hurt * 2.9 - crouch
    const lean = clamp((angle - 0.65) * 1.8, 0, 1)
    // As the barrel passes overhead, duck under it and brace on the
    // other shoulder. Keep the muzzle aligned with the simulated shot.
    const cross = carrying || flying ? 0 : clamp((angle - degToRad(84)) / degToRad(14), 0, 1)
    const reverse = cross * cross * (3 - 2 * cross)
    const duck = Math.sin(Math.PI * reverse)
    const tilt = flying
      ? -0.19 + 0.03 * Math.cos(t * 9)
      : lerp(
          -0.08 +
            0.23 * lean -
            0.49 * reverse -
            0.056 * charge +
            kick * 0.2 +
            hurt * 0.33 -
            0.12 * this.stride,
          -1.4,
          p,
        )
    // Lean away from the barrel on steep shots without changing its origin.
    const headX = flying
      ? 1.1
      : lerp(
          -2.55 - 4.6 * Math.sin(angle) - lean * 7.1 + 28 * reverse - kick * 3.95 - hurt * 3.6 + this.stride,
          -0.54,
          p,
        )
    const headY = flying
      ? 49 + 0.69 * Math.sin(t * 9)
      : lerp(54.45 + breath + bend - 6 * duck - 2 * reverse, 19.16 + breath * 0.61 - hurt * 1.5, p)
    this.root.position.set(player.x, -player.y, flying ? 32 : 12)
    this.root.rotation.z = turn * (flying ? this.pitch : slope * p)
    this.root.scale.x = turn
    this.chest.position.set(lerp(-1.3, -21, p), lerp(22.8 + breath * 0.38 + bend, 8, p), 0)
    if (flying) this.chest.position.set(-3, 15.4, 0)
    this.chest.rotation.z = tilt
    const flutter = Math.sin(4.7 * t) * 0.105 + Math.cos(t * 8) * 0.06
    if (this.female) {
      this.hem.position.set(-7, 18.27, -0.15)
      this.hem.rotation.z = lerp(0.12 + flutter - this.air * 0.38, 1.59, p)
      this.hem.scale.x = lerp(0.9 + 0.06 * Math.sin(t * 3.6), 0.58, p)
    } else {
      this.hem.position.set(-4.7, 6.46, -1.8)
      this.hem.rotation.z = -0.11 + flutter - this.stride * 0.35
    }
    // Propagate a ripple from the collar to the loose edge, preserving
    // matching vertices of the separate colour and ink silhouettes.
    const amplitude = 1.66 + 1.6 * this.stride + 1.82 * this.air + 0.93 * charge
    for (const { original, target } of this.cloth) {
      for (let i = 0; i < original.length; i += 3) {
        const d = this.female ? -original[i] / 30 : -original[i + 1] / 18
        if (d <= 0) continue
        const ripple = amplitude * d * Math.sin(t * (7.2 + this.air * 3) - d * 5.6)
        const j = i + (this.female ? 1 : 0)
        target.array[j] = original[j] + ripple
      }
      target.needsUpdate = true
    }
    this.head.position.set(headX, headY, 5.5)
    this.head.rotation.y = lerp(0.42 + charge * 0.1 - 0.72 * reverse, 0.32, p)
    this.head.rotation.z = flying
      ? -this.pitch * 0.42
      : lerp(0.13 * angle - 0.44 * reverse + 0.18 * hurt + kick * 0.14, -0.035 + breath * 0.04, p)
    this.head.rotation.x = 0.01 - Math.sin(angle) * 0.072
    const blink = Math.abs(((t + 0.4) % 3.7) - 1.62) < 0.067
    this.face.set(
      dead || hurt > 0.49
        ? 'flinch'
        : kick > 0.58 || blink
          ? 'blink'
          : flying
            ? 'joy'
            : player.airborne
              ? 'gasp'
              : charging
                ? 'focus'
                : 'smile',
    )
    if (this.pony)
      this.pony.rotation.z =
        flutter + 0.23 * Math.sin(this.gait) * this.stride - this.air * 0.47 + kick * 0.21
    const gunAngle = lerp(angle + kick * 0.16, -0.025, p)
    // In the aimed pose the bore is exactly (0,39) + 44 * direction.
    this.cannon.position.set(
      lerp(-8 * kick * Math.cos(angle), 15.6, p),
      lerp(39 - crouch - 8 * kick * Math.sin(angle), 10.12, p),
      -3.2 + 13 * reverse * (1 - p),
    )
    this.cannon.rotation.z = gunAngle
    if (this.bit && active && this.cannon.visible) this.bit.rotation.x += dt * (2 + charge * 19 + kick * 23)
    for (const b of this.limbs) {
      if (flying) {
        b.ride(this.chest.position, tilt, Math.sin(t * 10) * b.side)
        continue
      }
      const lift = Math.max(0, b.side * Math.sin(this.gait)) * 4.6 * this.stride
      b.lower(this.chest.position, p, this.stride * (8 * Math.cos(this.gait) - 6), lift, slope, this.air)
      b.upper(this.chest.position, tilt, carrying ? this.aircraft : this.cannon, p, carrying)
    }
    this.mats.pulse.set(hurt, charge)
  }

  dispose() {
    this.root.removeFromParent()
    this.root.traverse((node) => {
      if (node instanceof T.Mesh) node.geometry.dispose()
    })
    this.face.dispose()
    this.mats.dispose()
  }
}
