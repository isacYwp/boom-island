import type { BattleState, Item } from './contracts'
import {
  clamp,
  DEFAULT_PLANE_ANGLE,
  impactCrater,
  HIT_RADIUS,
  launch,
  planeLanding,
  PLANE_LIMITS,
  trace,
} from './ballistics'
import { COST, salvoFor } from './ordnance'
import { CRATER_DEPTH_SCALE } from './terrain'
import { MAX_HP } from './weapons'

export interface Plan {
  facing: 1 | -1
  angle: number
  power: number
  items: Item[]
}

// Each side acts once per pair of turns. Both first and second player get
// the same learning curve. Tighten the spread again in a prolonged duel.
function powerSpread(exchange: number) {
  if (exchange <= 2) return 9
  if (exchange <= 8) return 7
  if (exchange <= 16) return 5
  return 2
}

export function chooseWalk(state: BattleState, roll: () => number) {
  const player = state.players[state.active]
  const ground = state.terrain
  let target = player.x
  const box = state.crates.find(
    (c) => Math.abs(c.x - player.x) < 100 && Math.abs(c.y - player.y) < 50 && player.meds === 0,
  )
  if (box && player.hp <= MAX_HP * 0.9) target = box.x
  else if (roll() < 0.35) target += (roll() < 0.5 ? 1 : -1) * (10 + roll() * 30)
  // Do not walk blindly off the edge or into a pit to reach a pickup.
  const side = Math.sign(target - player.x)
  let y = player.y
  if (side)
    for (let x = player.x; Math.abs(x - player.x) <= Math.abs(target - player.x) + 7; x += side) {
      const next = ground.surface(x, y - 4)
      if (Math.abs(next - y) > 4 || ground.solid(x, y - 5)) return player.x
      y = next
    }
  return target
}

/** Try actual shots against the read-only world, then refine the best one.
 * The deliberate execution error comes after scoring, so decisions remain legible.
 */
export function chooseShot(state: BattleState, roll: () => number): Plan {
  const player = state.players[state.active]
  const target = state.players[1 - state.active]
  const { weapon } = state
  const { minAngle, maxAngle } = state.debug
  const ultimate = player.rage >= 100
  const profile = salvoFor(ultimate ? ['ult'] : [], weapon)
  const facing = target.x >= player.x ? 1 : -1
  const aim = { ...player, facing, slope: player.slope * player.facing * facing } as const
  let angle = clamp(45, minAngle, maxAngle),
    power = 60,
    score = -Infinity
  let dig = false
  // A roof or a lower platform can save the opponent even if the first layer breaks.
  // Test the whole column against the same cut that will be used in combat.
  const floor = Math.floor(target.y)
  let bottom = floor
  while (state.terrain.solid(target.x, bottom)) bottom++
  const thin = bottom - floor < state.debug.crater * CRATER_DEPTH_SCALE
  const overVoid = bottom > floor && !Number.isFinite(state.terrain.surface(target.x, bottom))
  function test(degrees: number, energy: number) {
    const shot = launch({ ...aim, angle: degrees }, energy, state.debug.speed, ultimate ? 'ult' : 'shot')
    const hit = trace(state, shot)
    if (!hit || hit.kind === 'out') return
    const dx = Math.abs(hit.x - target.x)
    const direct = hit.kind === 'player' && hit.index !== state.active
    const miss = direct ? HIT_RADIUS : Math.hypot(dx, hit.y - target.y + HIT_RADIUS)
    const own = Math.hypot(hit.x - player.x, hit.y - player.y + HIT_RADIUS)
    const selfDanger = own < weapon.blast + HIT_RADIUS || (hit.kind === 'player' && !direct)
    const pit = impactCrater(state, hit, profile.pit)
    const pierce =
      overVoid &&
      !selfDanger &&
      state.terrain.wouldClearColumn(pit.x, pit.y, pit.radius, target.x, floor, bottom)
    const value = -miss - (selfDanger ? 300 : 0) + (direct ? 40 : 0) + (pierce ? 180 : 0)
    if (value > score) {
      score = value
      power = energy
      angle = degrees
      dig = pierce
    }
  }

  const angles = new Set([45, 35, 55, 25, 65, 75, minAngle, maxAngle])
  for (const a of angles) {
    if (a < minAngle || a > maxAngle) continue
    for (let p = 16; p <= 100; p += 4) test(a, p)
  }
  const center = power
  for (let p = center - 4; p <= Math.min(100, center + 4); p += 0.5) test(angle, p)
  const canUse = (...items: Item[]) => items.reduce((spent, item) => spent + COST[item], 0) <= player.stamina
  if (score < -125 && canUse('plane')) {
    // Transport ignores crates and actors. Try climbing out in either direction.
    let escape: Plan | undefined
    let best = -Infinity
    for (const direction of [facing, -facing] as const) {
      const face: 1 | -1 = direction === 1 ? 1 : -1
      for (const a of [
        DEFAULT_PLANE_ANGLE,
        75,
        83,
        PLANE_LIMITS.maxAngle,
        55,
        40,
        25,
        12,
        PLANE_LIMITS.minAngle,
      ])
        for (let p = 26; p <= 90; p += 6) {
          const pilot = { ...aim, facing: face, angle: a }
          const plane = launch(pilot, p, state.debug.speed, 'plane')
          const hit = trace(state, plane)
          const site = hit && planeLanding(state, plane, hit)
          if (!site) continue
          const delta = Math.abs(site.x - target.x)
          if (Math.abs(player.x - site.x) < 110 || delta < 160) continue
          const safety = -Math.abs(delta - 470) - 0.3 * site.y
          if (safety > best) {
            best = safety
            escape = { facing: face, angle: a, power: p, items: ['plane'] }
          }
        }
    }
    if (escape) return escape
  }

  const items: Item[] = []
  const exchange = Math.ceil(state.turn / 2)
  const heal = player.meds > 0 && player.hp <= MAX_HP * 0.65 && canUse('med')
  // Open with ordinary ranging shots. Save stacking for an occasional
  // finishing attempt, and keep healing, escape and fury available.
  if (ultimate) {
    if (heal) items.push('med')
    items.push('ult')
  } else if (heal) items.push('med')
  else if (dig && canUse('boost')) items.push('boost')
  else if (target.hp <= 2 * weapon.attack && canUse('boost', 'boost') && roll() < 0.55)
    items.push('boost', 'boost')
  else if (exchange > 16 && canUse('boost')) items.push('boost')
  else if (exchange >= 3 && roll() < 0.4) {
    const choice = roll()
    const item = thin || choice < 0.3 ? 'extra' : choice < 0.65 ? 'boost' : 'split'
    if (canUse(item)) items.push(item)
  }

  const spread = powerSpread(exchange)
  const angleError = Math.round((roll() * 2 - 1) * Math.ceil(spread / 2))
  return {
    facing,
    angle: clamp(angle + angleError, minAngle, maxAngle),
    power: clamp(power + (roll() * 2 - 1) * spread, 1, 100),
    items,
  }
}
