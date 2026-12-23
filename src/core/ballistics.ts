import type { BattleState, Player, Projectile, Vec } from './contracts'
import { DIRECT_PIT_SCALE, type Terrain } from './terrain'

export const STEP = 1 / 120
export const HIT_RADIUS = 28
export const PLANE_LIMITS = { minAngle: 5, maxAngle: 89 } as const
export const DEFAULT_PLANE_ANGLE = 65
const DEG = Math.PI / 180
export type Aim = Pick<Player, 'x' | 'y' | 'angle' | 'slope' | 'facing'>
export type Contact = Vec & {
  part: number // fraction of the current time step at first contact
  kind: 'ground' | 'player' | 'crate' | 'out'
  index: number
  buried?: boolean
}
type MovingShot = Projectile & { boreTarget?: Contact; liftTo?: number | null }
const DRILL_DEPTH = 36
const DRILL_SPEED = 180
const LIFT_SPEED = 320
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** A grounded target transfers the impact to its foothold. A falling target
 * has no such support, so only the actual blast can reach a nearby island. */
function hitsSupportedPlayer(state: BattleState, hit: Contact) {
  if (hit.kind !== 'player') return false
  const p = state.players[hit.index]
  return !p.airborne && state.terrain.solid(p.x, p.y)
}

export function craterCenter(state: BattleState, hit: Contact): Vec {
  if (hit.buried || !hitsSupportedPlayer(state, hit)) return hit
  const p = state.players[hit.index]
  // Keep the contact column even on a glancing hit. At a cliff, limit the
  // projection to foot level so it cannot jump down to a different island.
  const ground = state.terrain.surface(hit.x, Math.max(hit.y, p.y - HIT_RADIUS))
  return { x: hit.x, y: ground <= p.y + HIT_RADIUS ? ground : p.y }
}

export function impactCrater(state: BattleState, hit: Contact, pit = 1) {
  const { x, y } = craterCenter(state, hit)
  const scale = hitsSupportedPlayer(state, hit) ? DIRECT_PIT_SCALE : 1
  return { x, y, radius: state.debug.crater * pit * scale }
}

export function slopeAt(terrain: Terrain, p: Pick<Aim, 'x' | 'y' | 'facing'>) {
  // Sample the footprint, ignoring open air just beyond a cliff.
  const start = Math.min(p.y - 13, terrain.originalSurface(p.x, p.y) - 3)
  const sample = (x: number) => {
    const y = terrain.surface(x, start)
    // Saturate a steep rising edge rather than treating it as flat.
    // A clear drop on the downhill side still contributes no slope.
    return y <= p.y + 12 ? Math.max(y, p.y - 12) : p.y
  }
  return (Math.atan2(sample(p.x - 7) - sample(p.x + 7), 14) * p.facing) / DEG
}

export function launchAngle(p: Pick<Aim, 'angle' | 'slope'>, plane: boolean) {
  return plane ? clamp(p.angle, PLANE_LIMITS.minAngle, PLANE_LIMITS.maxAngle) : p.angle + p.slope
}

export function launch(
  p: Aim,
  power: number,
  speed: number,
  kind: Projectile['kind'],
  offset = 0,
): Projectile {
  const barrel = launchAngle(p, kind === 'plane') * DEG
  const theta = barrel + offset * DEG
  const v = (speed * power) / 100
  return {
    x: kind === 'plane' ? p.x : p.x + Math.cos(barrel) * 44 * p.facing,
    y: kind === 'plane' ? p.y - 2 : p.y - 39 - Math.sin(barrel) * 44,
    vx: v * Math.cos(theta) * p.facing,
    vy: -v * Math.sin(theta),
    kind,
  }
}

// Grid traversal rather than point sampling, so even a 1-pixel bridge is solid.
function terrainContact(t: Terrain, x: number, y: number, dx: number, dy: number) {
  let ix = Math.floor(x),
    iy = Math.floor(y)
  const sx = Math.sign(dx),
    sy = Math.sign(dy)
  const strideX = dx === 0 ? Infinity : Math.abs(1 / dx)
  const strideY = dy === 0 ? Infinity : Math.abs(1 / dy)
  let tx = dx === 0 ? Infinity : (ix + Number(dx > 0) - x) / dx
  let ty = dy === 0 ? Infinity : (iy + Number(dy > 0) - y) / dy
  let u = 0
  while (u <= 1) {
    if (ix < 0 || ix >= t.width || iy >= t.height || (iy >= 0 && t.solid(ix, iy))) return u
    if (tx < ty) {
      ix += sx
      u = tx
      tx += strideX
    } else if (ty < tx) {
      iy += sy
      u = ty
      ty += strideY
    } else {
      ix += sx
      iy += sy
      u = tx
      tx += strideX
      ty += strideY
    }
  }
  return Infinity
}

function circleContact(x: number, y: number, dx: number, dy: number, radius: number) {
  const c = x * x + y * y - radius * radius
  if (c <= 0) return 0
  const b = x * dx + y * dy
  if (b >= 0) return Infinity
  const a = dx * dx + dy * dy
  const determinant = b * b - a * c
  if (determinant < 0) return Infinity
  const fraction = (-b - Math.sqrt(determinant)) / a
  return fraction <= 1 ? fraction : Infinity
}

// Underground motion starts at first contact and ends inside this same layer.
// A body hit drives the bit down from its foothold. Terrain hits keep the
// incoming direction, including when fired up into an overhang.
function beginBore(state: BattleState, shot: MovingShot, hit: Contact) {
  const direct = hitsSupportedPlayer(state, hit)
  if (!direct && hit.kind !== 'ground') return false
  const entry = craterCenter(state, hit)
  const speed = Math.hypot(shot.vx, shot.vy)
  const dx = direct || !speed ? 0 : shot.vx / speed
  const dy = direct || !speed ? 1 : shot.vy / speed
  let depth = 0
  for (let d = 0.5; d <= DRILL_DEPTH; d += 0.5) {
    if (!state.terrain.solid(entry.x + dx * d, entry.y + dy * d)) break
    depth = d
  }
  if (!depth) return false
  shot.x = entry.x
  shot.y = entry.y
  shot.vx = dx * DRILL_SPEED
  shot.vy = dy * DRILL_SPEED
  shot.boreTarget = { ...hit, x: entry.x + dx * depth, y: entry.y + dy * depth, buried: true }
  return true
}

// A broken wall can contain gaps and rock splinters after successive blasts.
// Start with the uncut top of this island, then check the local lip. The
// vertical sweep in advance() still collides with every intervening pixel.
function takeoffHeight(terrain: Terrain, shot: Projectile): number | null {
  const direction = Math.sign(shot.vx)
  const floor = Math.round(shot.y + 2)
  if (!direction || !terrain.solid(shot.x, floor)) return null
  let y = floor
  const original = terrain.originalSurface(shot.x, floor)
  let blocked = floor - original >= 9
  let rim = blocked ? original : floor
  let nearLip = false
  for (let d = 1; d <= 96; d++) {
    const x = shot.x + direction * d
    const previous = y
    while (y <= previous + 5 && !terrain.solid(x, y)) y++
    if (y > previous + 5) break
    while (y > floor - 144 && terrain.solid(x, y - 1)) y--
    // A distant obstacle across flat ground is not an exit lip. Only look
    // farther when the ground has started rising or surrounds the pilot.
    if (d <= 36 && floor - y >= 5) nearLip = true
    if (d > 36 && !nearLip && !terrain.solid(shot.x - direction * d, floor - 5)) continue
    rim = Math.min(rim, y)
    // The rider must clear even a climbable step. Also catch steep runs
    // of smaller steps that would block the selected launch angle.
    if (previous - y >= 5 || (floor - y > 8 && y <= shot.y + (d * shot.vy) / Math.abs(shot.vx)))
      blocked = true
    if (y <= floor - 144) break
  }
  return blocked && floor - rim >= 5 ? rim - 6 : null
}

// Check the rider's footprint at the contacted lip. AI trials and actual
// flights must agree on whether an attempted landing needs to turn back.
export function planeLanding(state: BattleState, plane: Projectile, hit: Contact): Vec | null {
  if (hit.kind !== 'ground' || plane.vy < 0) return null
  const other = state.players[1 - state.active]
  for (let d = 0; d <= 12; d++) {
    for (const x of d ? [hit.x - d, hit.x + d] : [hit.x]) {
      const y = state.terrain.surface(x, hit.y - 12)
      if (Math.abs(y - hit.y) > 12) continue
      if (Math.hypot(x - other.x, y - other.y) < HIT_RADIUS * 2) continue
      // A rider may settle beside a lip, but never hop through a thin wall.
      if (d && terrainContact(state.terrain, hit.x, Math.min(y, hit.y) - 10, x - hit.x, 0) <= 1) continue
      if ([-9, 0, 9].some((dx) => state.terrain.surface(x + dx, y - 65) < y - 9)) continue
      return { x, y }
    }
  }
  return null
}

/** Advance only the supplied projectile. Used by rendering previews, AI trials and combat. */
export function advance(state: BattleState, shot: MovingShot): Contact | null {
  if (shot.kind === 'plane') {
    if (shot.liftTo === undefined) shot.liftTo = takeoffHeight(state.terrain, shot)
    if (shot.liftTo !== null) {
      // Keep the chosen launch velocity in reserve during vertical takeoff.
      // Sweep every pixel on the way up, including single-pixel overhangs.
      const dy = Math.max(-LIFT_SPEED * STEP, shot.liftTo - shot.y)
      const part = terrainContact(state.terrain, shot.x, shot.y, 0, dy)
      shot.y += dy * Math.min(1, part)
      if (part !== Infinity) {
        shot.vy = -LIFT_SPEED
        return { x: shot.x, y: shot.y, part, kind: 'ground', index: -1 }
      }
      if (shot.y <= shot.liftTo) shot.liftTo = null
      return null
    }
  }
  const end = shot.boreTarget
  if (end) {
    const part = Math.hypot(end.x - shot.x, end.y - shot.y) / (DRILL_SPEED * STEP)
    if (part <= 1 + 1e-8) {
      shot.x = end.x
      shot.y = end.y
      return { ...end, part: Math.min(1, part) }
    }
    shot.x += shot.vx * STEP
    shot.y += shot.vy * STEP
    return null
  }
  const ax = state.wind * state.weapon.windFactor * 16
  const ay = state.debug.gravity
  const { x, y } = shot
  const dx = (shot.vx + (ax * STEP) / 2) * STEP
  const dy = (shot.vy + (ay * STEP) / 2) * STEP
  let part = terrainContact(state.terrain, x, y, dx, dy)
  let kind: Contact['kind'] = 'ground'
  let index = -1
  if (shot.kind !== 'plane') {
    for (let i = 0; i < state.players.length; ++i) {
      const p = state.players[i]
      if (p.hp <= 0) continue
      const u = circleContact(x - p.x, y - p.y + HIT_RADIUS, dx, dy, HIT_RADIUS)
      if (u < part) {
        part = u
        kind = 'player'
        index = i
      }
    }
    for (let i = 0; i < state.crates.length; ++i) {
      const c = state.crates[i]
      const u = circleContact(x - c.x, y - c.y, dx, dy, 15)
      if (u < part) {
        part = u
        kind = 'crate'
        index = i
      }
    }
  }
  const travel = Math.min(1, part)
  shot.x = x + dx * travel
  shot.y = y + dy * travel
  shot.vx += ax * STEP * travel
  shot.vy += ay * STEP * travel
  if (part === Infinity) return null
  const t = state.terrain
  if (shot.x <= 0 || shot.x >= t.width || shot.y >= t.height) kind = 'out'
  const hit = { x: shot.x, y: shot.y, kind, index, part }
  if (shot.kind === 'ult' && state.weapon.id === 'drill' && beginBore(state, shot, hit)) return null
  return hit
}

export function trace(state: BattleState, shot: Projectile, line?: Vec[], maxLength = Infinity) {
  let travelled = 0
  let next = 0
  for (let i = 0; i < 12 / STEP; ++i) {
    const x = shot.x,
      y = shot.y
    const hit = advance(state, shot)
    if (line) {
      const d = Math.hypot(shot.x - x, shot.y - y)
      while (next <= travelled + d && next <= maxLength) {
        const t = d ? (next - travelled) / d : 0
        line.push({ x: x + (shot.x - x) * t, y: y + (shot.y - y) * t })
        next += 15
      }
      travelled += d
      if (travelled >= maxLength) break
    }
    if (hit) return hit
  }
  return null
}
