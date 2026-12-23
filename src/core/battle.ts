import type {
  BattleOptions,
  BattleState,
  Commands,
  Crate,
  Effect,
  Gender,
  Item,
  Phase,
  Player,
  Projectile,
  Vec,
} from './contracts'
import { Terrain } from './terrain'
import { spawnPair } from './spawns'
import { MAX_HP, weaponById, type Weapon } from './weapons'
import { COST, INVENTORY_SIZE, MED_HEAL, salvoFor } from './ordnance'
import {
  advance,
  clamp,
  DEFAULT_PLANE_ANGLE,
  impactCrater,
  HIT_RADIUS,
  launch,
  launchAngle,
  planeLanding,
  PLANE_LIMITS,
  slopeAt,
  STEP,
  trace,
  type Contact,
} from './ballistics'
import { chooseShot, chooseWalk, type Plan } from './aim-ai'

const ACTION_SECONDS = 20
export const CHARGE_SECONDS = 3
const AI_CHARGE_SECONDS = 1.7
const TRAVEL_COST = 1 / 5
const WAVES_GAP = 0.3
const MOVE_SPEED = 88
export const WALK_HOLD_SECONDS = 0.15
const TAP_GAP = 0.32
const TAP_DISTANCE = 10
const MAX_PULL_UP = 74
const EPS = 1e-8
const SPAWN_X = [785, 1519] as const

type Side = 0 | 1
type Direction = -1 | 0 | 1
type SavedShot = Pick<
  BattleState,
  'players' | 'active' | 'turn' | 'seconds' | 'wind' | 'selected' | 'terrain' | 'crates'
> & {
  seeds: number[]
  weaponAngle: number | null
}

function copyPlayers(players: [Player, Player]): [Player, Player] {
  return [{ ...players[0] }, { ...players[1] }]
}

/** Fixed step combat simulation. Input, AI and replay all use the same action rules. */
export class Battle implements BattleState, Commands {
  terrain = new Terrain()
  players: [Player, Player]
  active: Side
  phase: Phase = 'rps'
  turn = 1
  seconds = ACTION_SECONDS
  wind = 0
  selected: Item[] = []
  projectiles: Projectile[] = []
  crates: Crate[] = []
  effects: Effect[] = []
  message = ''
  winner: BattleState['winner'] = null
  returning = false
  rps: [number, number]
  readonly weapon: Weapon
  debug: BattleState['debug']

  private seeds: number[]
  readonly spawns: readonly [number, number]
  private route: Vec[] = []
  private returningHome = false
  private remaining = 0
  private phaseTime = 0
  private messageTime = 0
  private effectId = 0
  private walk: Direction = 0
  private walkTime = 0
  private lastTap?: { dir: -1 | 1; until: number }
  private nudge = 0
  private climb?: Vec
  private tilt: Direction = 0
  private weaponAngle: number | null = null
  private fallSpeed = [0, 0]
  private reservedCosts: number[] = []
  private saved?: SavedShot
  private volley: Projectile[] = []
  private pending = 0
  private nextWave = 0
  private critical = false
  private botTarget?: number
  private botPlan?: Plan

  constructor(options: BattleOptions) {
    this.weapon = weaponById(options.weaponId)
    this.debug = {
      gravity: this.weapon.gravity,
      speed: this.weapon.speed,
      crater: this.weapon.crater,
      minAngle: this.weapon.minAngle,
      maxAngle: this.weapon.maxAngle,
      chargeTime: CHARGE_SECONDS,
      windLock: false,
      infinite: false,
      pauseAI: false,
    }
    const seed = options.seed ?? Math.floor(Math.random() * 4294967296)
    this.seeds = [1, 2, 3, 4].map((n) => seed ^ Math.imul(n, 0x9e3779b9) || n)
    this.active = options.first ?? (this.rand(0) < 0.5 ? 0 : 1)
    const hand = Math.floor(this.rand(0) * 3)
    const losingHand = (hand + 1) % 3
    this.rps = this.active === 0 ? [hand, losingHand] : [losingHand, hand]
    this.wind = Math.round((this.rand(0) - 0.5) * 36) / 10
    this.spawns = options.fixedSpawns ? SPAWN_X : spawnPair(seed, options.previousSpawns)
    const onLeft = this.spawns[0] < this.spawns[1]
    this.players = [
      this.actor(this.spawns[0], onLeft ? 1 : -1, options.name.trim() || '旅行者', options.gender),
      this.actor(this.spawns[1], onLeft ? -1 : 1, '风铃', options.gender === 'female' ? 'male' : 'female'),
    ]
  }

  private actor(x: number, facing: 1 | -1, name: string, gender: Gender): Player {
    const p = {
      x,
      y: this.terrain.surface(x),
      facing,
      name,
      gender,
      hp: MAX_HP,
      stamina: 100,
      rage: 0,
      power: 0,
      lastPower: 0,
      lastAngle: null,
      previousTurn: null,
      flying: false,
      angle: clamp(45, this.weapon.minAngle, this.weapon.maxAngle),
      slope: 0,
      walking: false,
      airborne: false,
      recoil: 0,
      hurt: 0,
      meds: 0,
    }
    p.slope = slopeAt(this.terrain, p)
    return p
  }

  // Wind / crit / supply / AI are independent so a new AI heuristic never changes the weather.
  private rand(channel: number) {
    let x = this.seeds[channel]
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    this.seeds[channel] = x
    return (x >>> 0) / 4294967296
  }

  private get actorNow() {
    return this.players[this.active]
  }
  get aimAngle() {
    return launchAngle(this.actorNow, this.selected.includes('plane'))
  }
  get rpsTime() {
    return this.phase === 'rps' ? this.phaseTime : 0
  }
  get aimLimits(): Pick<Weapon, 'minAngle' | 'maxAngle'> {
    return this.selected.includes('plane') ? PLANE_LIMITS : this.debug
  }

  tuneWeaponAngle(bound: 'minAngle' | 'maxAngle', value: number) {
    if (!Number.isFinite(value)) return
    const d = this.debug
    d[bound] =
      bound === 'minAngle'
        ? clamp(Math.round(value), 0, d.maxAngle - 1)
        : clamp(Math.round(value), d.minAngle + 1, 90)
    this.syncWeaponAngles()
  }

  private syncWeaponAngles() {
    const limit = (angle: number) => clamp(angle, this.debug.minAngle, this.debug.maxAngle)
    for (const p of this.players) {
      // The pilot's live angle belongs to the plane until it lands or is deselected.
      if (p === this.actorNow && this.weaponAngle !== null) this.weaponAngle = limit(this.weaponAngle)
      else p.angle = limit(p.angle)
    }
    if (this.botPlan && !this.botPlan.items.includes('plane')) this.botPlan.angle = limit(this.botPlan.angle)
  }

  private get humanAim() {
    return this.active === 0 && this.phase === 'aim'
  }
  private get humanItems() {
    return this.active === 0 && (this.phase === 'aim' || this.phase === 'charge')
  }
  private messageFor(text: string) {
    this.message = text
    this.messageTime = 1.6
  }

  private effect(kind: Effect['kind'], point: Vec, value = 0, target?: number) {
    this.effects.push({ id: ++this.effectId, kind, x: point.x, y: point.y, value, age: 0, target })
  }

  private enter(phase: Phase) {
    this.phase = phase
    this.phaseTime = 0
    this.stopInput()
    this.actorNow.walking = false
  }

  move(dir: Direction, secondsBeforePress = 0) {
    if (!this.humanAim || this.walk === dir) return
    // The first tap turns. A quick repeat commits one short stride even
    // if both events arrive between simulation ticks.
    const offset = Math.max(0, secondsBeforePress + this.remaining)
    const now = this.phaseTime + offset
    if (!dir && this.walk) {
      this.lastTap =
        this.walkTime + offset <= WALK_HOLD_SECONDS + EPS
          ? { dir: this.walk, until: now + TAP_GAP }
          : undefined
    } else if (dir) {
      if (dir === this.lastTap?.dir && now <= this.lastTap.until + EPS) {
        this.nudge = dir * Math.min(2 * TAP_DISTANCE, Math.abs(this.nudge) + TAP_DISTANCE)
      } else this.nudge = 0
      this.lastTap = undefined
      this.face(dir)
    }
    this.walkTime = dir ? -offset : 0
    this.walk = dir
    this.actorNow.walking = false
  }

  stopInput() {
    this.walkTime = 0
    this.lastTap = undefined
    this.nudge = 0
    this.climb = undefined
    this.walk = this.tilt = 0
    if (this.humanAim) this.actorNow.walking = false
  }

  private face(dir: 1 | -1) {
    this.actorNow.facing = dir
    this.actorNow.slope = slopeAt(this.terrain, this.actorNow)
  }

  rotate(dir: Direction) {
    if (this.humanAim) this.tilt = dir
  }

  blockReason(item: Item): string | null {
    return this.humanItems ? this.itemRestriction(item) : '请在自己的瞄准或蓄力阶段使用'
  }

  private itemRestriction(item: Item): string | null {
    const p = this.actorNow
    if (item === 'plane' && this.phase !== 'aim') return '飞机需在蓄力前选择'
    if (this.selected.includes('plane') || (item === 'plane' && this.selected.length)) return '飞机需单独使用'
    if (item === 'med') {
      if (p.meds <= 0) return '先拾取空投医疗包'
      if (p.hp >= MAX_HP) return '生命值已满'
    } else {
      if (item === 'ult' && p.rage < 100) return '怒气尚未蓄满'
      if (item === 'ult' && this.selected.includes('ult')) return '已选择必杀技'
      if (this.selected.includes('ult') || (item === 'ult' && this.selected.length))
        return '必杀技不能叠加强化'
      if (this.selected.length >= 2) return '最多组合两件道具'
    }
    if (!this.debug.infinite && p.stamina + EPS < COST[item]) return '体力不足'
    return null
  }

  select(item: Item) {
    return this.humanItems && this.useItem(item)
  }

  private useItem(item: Item): boolean {
    const reason = this.itemRestriction(item)
    if (reason) {
      if (this.active === 0) this.messageFor(reason)
      return false
    }
    const p = this.actorNow
    const spent = this.debug.infinite ? 0 : COST[item]
    p.stamina = Math.max(0, p.stamina - spent)
    // Inventory effects are final immediately. Only shot modifiers enter the
    // undo and cancellation journal, which also keeps shot replays idempotent.
    if (item === 'med') {
      const restored = Math.round(Math.min(MAX_HP - p.hp, MED_HEAL) * 100) / 100
      p.hp = Math.round((p.hp + restored) * 100) / 100
      p.meds--
      this.effect('heal', p, restored)
      this.messageFor((this.active === 0 ? '' : '对手使用') + '医疗包　+' + restored + ' 生命')
      return true
    }
    if (item === 'plane') {
      this.weaponAngle = p.angle
      p.angle = DEFAULT_PLANE_ANGLE
    }
    this.reservedCosts.push(spent)
    this.selected.push(item)
    return true
  }

  undo(index: number) {
    if (!this.humanItems || !Number.isInteger(index) || index < 0 || index >= this.selected.length) return
    if (this.phase === 'charge' && this.selected[index] === 'plane') return
    if (this.selected[index] === 'plane') this.restoreWeaponAngle()
    this.selected.splice(index, 1)
    const [spent] = this.reservedCosts.splice(index, 1)
    this.actorNow.stamina = Math.min(100, this.actorNow.stamina + spent)
  }

  private restoreWeaponAngle() {
    if (this.weaponAngle === null) return
    this.actorNow.angle = this.weaponAngle
    this.weaponAngle = null
  }

  beginCharge() {
    if (this.humanAim) this.charge()
  }

  private charge() {
    if (this.actorNow.airborne || this.seconds <= 0) return
    this.enter('charge')
    this.returning = false
    this.actorNow.power = 0
  }

  release() {
    if (this.active === 0 && this.phase === 'charge') this.fire()
  }

  interruptCharge() {
    if (this.active === 0 && this.phase === 'charge') this.pass('蓄力中断，回合结束')
  }

  skip() {
    if (this.humanAim) this.pass('已跳过本回合')
  }

  private pass(text: string) {
    this.restoreWeaponAngle()
    const p = this.actorNow
    p.previousTurn = { wind: this.wind, angle: null, power: null }
    p.power = 0
    this.returning = false
    for (const spent of this.reservedCosts) p.stamina = Math.min(100, p.stamina + spent)
    this.reservedCosts = []
    this.selected = []
    this.messageFor(text)
    this.enter('settle')
  }

  private save() {
    this.saved = {
      players: copyPlayers(this.players),
      active: this.active,
      terrain: this.terrain.clone(),
      crates: this.crates.map((c) => ({ ...c })),
      selected: [...this.selected],
      seeds: [...this.seeds],
      weaponAngle: this.weaponAngle,
      turn: this.turn,
      wind: this.wind,
      seconds: this.seconds,
    }
  }

  resetTerrain() {
    this.stopInput()
    this.terrain = new Terrain()
    // Keep legal positions. Restoring during a fall must not leave an actor at
    // Infinity, or stack them on an opponent now occupying their spawn point.
    for (const [i, p] of this.players.entries()) {
      if (p.flying) continue
      const other = this.players[1 - i]
      if (!Number.isFinite(this.terrain.surface(p.x)) || Math.abs(p.x - other.x) < HIT_RADIUS) {
        p.x = Math.abs(this.spawns[i] - other.x) < HIT_RADIUS ? this.spawns[1 - i] : this.spawns[i]
      }
      p.y = this.terrain.surface(p.x)
      p.airborne = false
      p.walking = false
      p.slope = slopeAt(this.terrain, p)
      this.fallSpeed[i] = 0
    }
    this.crates = []
  }

  repeat() {
    const snapshot = this.saved
    if (!snapshot) return false
    this.active = snapshot.active
    this.players = copyPlayers(snapshot.players)
    this.turn = snapshot.turn
    this.seconds = snapshot.seconds
    this.selected = [...snapshot.selected]
    this.weaponAngle = snapshot.weaponAngle
    this.terrain = snapshot.terrain.clone()
    this.crates = snapshot.crates.map((c) => ({ ...c }))
    this.seeds = [...snapshot.seeds]
    this.wind = snapshot.wind
    this.fallSpeed = [0, 0]
    this.effects = []
    this.winner = null
    this.message = ''
    this.remaining = 0
    this.fire()
    // Replay the actual shot first, then constrain future aiming to the trial range.
    this.syncWeaponAngles()
    return true
  }

  preview(full = false): Vec[] {
    if (this.phase !== 'aim' && this.phase !== 'charge') return []
    const p = this.actorNow
    const power = this.phase === 'charge' ? p.power : p.lastPower || 65
    const kind = this.selected.includes('plane') ? 'plane' : this.selected.includes('ult') ? 'ult' : 'shot'
    const shot = launch(p, power, this.debug.speed, kind)
    const points: Vec[] = []
    // The plane starts at the rider's feet. Reserve room for the takeoff
    // before drawing the same short section of visible flight as a shot.
    const rise = kind === 'plane' ? Math.max(75, p.y - this.terrain.originalSurface(p.x, p.y)) : 0
    trace(this, shot, points, full ? Infinity : 90 + rise)
    return points
  }

  private fire() {
    this.save()
    const p = this.actorNow
    const kind = this.selected.includes('ult') ? 'ult' : this.selected.includes('plane') ? 'plane' : 'shot'
    const profile = salvoFor(this.selected, this.weapon)
    this.enter('flight')
    this.returning = false
    p.lastPower = p.power
    p.lastAngle = this.aimAngle
    p.previousTurn = { wind: this.wind, angle: p.lastAngle, power: p.lastPower }
    this.route = []
    this.returningHome = false
    if (kind === 'plane') {
      this.route.push({ x: p.x, y: p.y })
      p.flying = true
      p.airborne = true
      this.effect('fly', p)
    }
    if (kind === 'ult') p.rage = 0
    this.critical = kind !== 'plane' && this.rand(1) < Math.min(this.weapon.crit, this.weapon.critCap) / 100
    this.projectiles = []
    this.volley = Array.from({ length: profile.pellets }, (_, i) =>
      launch(p, p.power, this.debug.speed, kind, (i - (profile.pellets - 1) / 2) * profile.spacing),
    )
    this.pending = profile.waves
    this.nextWave = 0
    this.emitWave()
    if (kind === 'ult') this.messageFor(this.weapon.ultimate)
    else if (this.critical) this.messageFor('暴击！')
  }

  private emitWave() {
    this.actorNow.recoil = 1
    this.pending--
    this.nextWave += WAVES_GAP
    this.projectiles.push(...this.volley.map((shot) => ({ ...shot })))
    this.effect('shot', this.volley[0], this.volley.length)
  }

  private land(site: Vec) {
    const p = this.actorNow
    p.x = site.x
    p.y = site.y
    p.airborne = p.flying = false
    p.slope = slopeAt(this.terrain, p)
    this.fallSpeed[this.active] = 0
    this.effect('fly', p)
    this.messageFor(this.returningHome ? '已返回起飞点' : '安全着陆')
    this.route = []
    this.returningHome = false
    this.projectiles = []
    this.enter('settle')
  }

  private advancePlane() {
    const plane = this.projectiles[0]
    const p = this.actorNow
    if (this.returningHome) {
      // Retrace the real flight path at triple speed, including under overhangs.
      if (this.route.length <= 3) return this.land(this.route[0])
      this.route.length -= 3
      const waypoint = this.route[this.route.length - 1]
      plane.vx = (waypoint.x - plane.x) / STEP
      plane.vy = (waypoint.y - plane.y) / STEP
      p.x = plane.x = waypoint.x
      p.y = plane.y = waypoint.y
      return
    }
    const hit = advance(this, plane)
    p.x = plane.x
    p.y = plane.y
    this.route.push({ x: p.x, y: p.y })
    if (!hit && this.phaseTime < 12) return
    const site = hit && planeLanding(this, plane, hit)
    if (site) return this.land(site)
    this.returningHome = true
    this.messageFor('无法着陆，正在返航')
  }

  private pickup(p: Player, box: Crate) {
    const index = this.crates.indexOf(box)
    if (index < 0 || p.meds >= INVENTORY_SIZE) return
    this.crates.splice(index, 1)
    p.meds++
    this.effect('pickup', box)
    this.messageFor(p.name + ' 拾取了医疗包')
  }

  // All impacts sharing a timestamp are measured against the same actors and terrain.
  private resolve(hits: Contact[]) {
    const profile = salvoFor(this.selected, this.weapon)
    const base = this.weapon.attack * (this.critical ? this.weapon.critMultiplier : 1)
    const damage = [0, 0]
    const pickups = new Set<Crate>()
    const craters: ReturnType<typeof impactCrater>[] = []
    for (const hit of hits) {
      if (hit.kind === 'out') continue
      const pit = impactCrater(this, hit, profile.pit)
      craters.push(pit)
      if (hit.kind === 'crate') pickups.add(this.crates[hit.index])
      for (const [i, p] of this.players.entries()) {
        if (p.hp <= 0) continue
        const distance = Math.max(0, Math.hypot(p.x - hit.x, p.y - HIT_RADIUS - hit.y) - HIT_RADIUS)
        const direct = hit.kind === 'player' && hit.index === i
        const multiplier = direct
          ? (profile.directDamage ?? profile.damage)
          : profile.damage * Math.max(0, 1 - distance / this.weapon.blast)
        damage[i] += base * multiplier
      }
      this.effect('blast', hit, pit.radius)
    }
    for (const box of pickups) this.pickup(this.actorNow, box)
    for (const pit of craters) {
      const before = this.terrain.revision
      this.terrain.carve(pit.x, pit.y, pit.radius)
      if (this.terrain.revision !== before) this.effect('crater', pit, pit.radius)
    }
    for (const [i, p] of this.players.entries()) {
      const loss = Math.min(p.hp, Math.round(damage[i] * 100) / 100)
      if (loss <= 0) continue
      p.hp = Math.round((p.hp - loss) * 100) / 100
      p.rage = Math.min(100, Math.round((p.rage + loss / 5) * 1000) / 1000)
      p.hurt = 1
      this.effect('damage', p, loss, i)
    }
  }

  private advanceShots() {
    if (this.actorNow.flying) return this.advancePlane()
    if (this.pending && this.phaseTime + EPS >= this.nextWave) this.emitWave()
    // If one shot opens a hole, a later contact in the same step must be probed again.
    let unresolved = this.projectiles
    while (unresolved.length) {
      const impacts: { bullet: Projectile; hit: Contact }[] = []
      for (const bullet of unresolved) {
        const trial = { ...bullet }
        const hit = advance(this, trial)
        if (hit) impacts.push({ bullet, hit })
        else Object.assign(bullet, trial)
      }
      if (!impacts.length) break
      impacts.sort((a, b) => a.hit.part - b.hit.part)
      const now = impacts.filter((i) => i.hit.part - impacts[0].hit.part < EPS)
      this.resolve(now.map((i) => i.hit))
      this.projectiles = this.projectiles.filter((b) => !now.some((i) => i.bullet === b))
      unresolved = impacts.slice(now.length).map((i) => i.bullet)
    }
    if (this.phaseTime > 12) this.projectiles = []
    if (!this.pending && !this.projectiles.length) this.enter('settle')
  }

  private walkStep(direction: 1 | -1, limit = Infinity) {
    const p = this.actorNow
    if (p.airborne || p.stamina < EPS) return false
    const distance = Math.min(limit, MOVE_SPEED * STEP, p.stamina / TRAVEL_COST)
    const x = p.x + direction * distance
    const ground = this.terrain
    const original = ground.originalSurface(p.x, p.y)
    // Look up to the original turf so deep hits cannot leave a thin
    // ledge just above the head and let us walk under it by mistake.
    const top = ground.surface(x, Math.min(p.y - HIT_RADIUS * 2, original - 3))
    const other = this.players[1 - this.active]
    if (
      Math.abs(x - other.x) < HIT_RADIUS &&
      other.y >= Math.min(p.y, top) - HIT_RADIUS &&
      other.y <= p.y + HIT_RADIUS
    )
      return false
    if (top < p.y - 5) {
      // Two overlapping blasts leave a projecting lip with open space
      // underneath. Pull up in the open column, then step onto the lip.
      const head = top - HIT_RADIUS * 2
      if (
        p.y - top > MAX_PULL_UP ||
        Math.abs(ground.originalSurface(x, top) - original) > 3 ||
        ground.surface(p.x, head) < p.y ||
        ground.surface(x, head) < top
      )
        return false
      // A projecting lip gives the climber a handhold. Keep vertical
      // shafts without a ledge as obstacles for the plane to clear.
      let base = top
      while (base < p.y && ground.solid(x, base)) base++
      if (base >= p.y && p.y - top > 12) return false
      this.climb = { x, y: top }
      p.airborne = true
    } else {
      if (top <= p.y + 5) p.y = top
      p.x = x
      p.slope = slopeAt(this.terrain, p)
    }
    if (!this.debug.infinite) p.stamina = Math.max(0, p.stamina - TRAVEL_COST * distance)
    p.walking = true
    return true
  }

  private gravityStep() {
    for (const [i, p] of this.players.entries()) {
      if (p.hp <= 0 || p.flying) continue
      if (i === this.active && this.climb) {
        p.y = Math.max(this.climb.y, p.y - 300 * STEP)
        if (p.y > this.climb.y) continue
        p.x = this.climb.x
        p.airborne = false
        this.climb = undefined
        p.slope = slopeAt(this.terrain, p)
      }
      const floor = this.terrain.surface(p.x, p.y)
      if (floor > p.y) {
        this.fallSpeed[i] += 650 * STEP
        p.y = Math.min(floor, p.y + this.fallSpeed[i] * STEP)
        p.airborne = p.y < floor
        if (!p.airborne) p.slope = slopeAt(this.terrain, p)
        p.walking = false
        if (p.y >= this.terrain.height) {
          p.hp = 0
          p.airborne = false
          this.effect('fall', p)
          this.messageFor(p.name + ' 跌出了地图')
        }
      }
      if (!p.airborne) {
        this.fallSpeed[i] = 0
        if (this.phase === 'flight' || this.phase === 'settle') p.slope = slopeAt(this.terrain, p)
      }
    }
    for (const crate of [...this.crates]) {
      const floor = this.terrain.surface(crate.x, crate.y) - 15
      crate.y = Math.min(floor, crate.y + 200 * STEP)
      if (crate.y > this.terrain.height) {
        this.crates.splice(this.crates.indexOf(crate), 1)
      } else {
        for (const p of this.players) {
          if (
            !p.flying &&
            p.hp > 0 &&
            Math.hypot(p.x - crate.x, p.y - HIT_RADIUS - crate.y) <= HIT_RADIUS + 15
          ) {
            this.pickup(p, crate)
          }
        }
      }
    }
  }

  private supply() {
    if (this.crates.length >= 2) return
    for (let attempt = 0; attempt < 10; attempt++) {
      const x = this.rand(2) * 800 + 752
      const y = this.terrain.surface(x)
      if (!Number.isFinite(y) || this.crates.some((c) => Math.abs(c.x - x) < 80)) continue
      if (this.players.some((p) => Math.abs(p.x - x) < 48)) continue
      this.crates.push({ x, y: -16 })
      break
    }
  }

  private nextTurn() {
    this.restoreWeaponAngle()
    if (this.players.some((p) => p.hp <= 0)) {
      const [a, b] = this.players
      this.winner = a.hp > 0 ? 0 : b.hp > 0 ? 1 : 'draw'
      this.enter('end')
      return
    }
    this.turn++
    this.active = this.active === 0 ? 1 : 0
    if (!this.debug.windLock) {
      const normal = this.rand(0) >= 0.1
      const speed = normal ? this.wind + (this.rand(0) - 0.5) * 2.2 : (this.rand(0) - 0.5) * 11
      this.wind = Math.round(clamp(speed, -5.5, 5.5) * 10) / 10
    }
    if (this.turn % 3 === 2) this.supply()
    this.ready()
  }

  private ready() {
    this.seconds = ACTION_SECONDS
    this.actorNow.stamina = 100
    this.actorNow.power = 0
    this.selected = []
    this.reservedCosts = []
    this.returning = false
    this.botTarget = undefined
    this.botPlan = undefined
    this.enter('aim')
  }

  private think() {
    const p = this.actorNow
    if (this.phaseTime < 0.55 || p.airborne) return
    const rand = () => this.rand(3)
    if (this.botTarget === undefined) this.botTarget = chooseWalk(this, rand)
    const dx = this.botTarget - p.x
    if (Math.abs(dx) > EPS) {
      const dir = dx > 0 ? 1 : -1
      this.face(dir)
      if (this.walkStep(dir, Math.abs(dx))) return
      this.botTarget = p.x
    }
    if (!this.botPlan) {
      this.botPlan = chooseShot(this, rand)
      this.face(this.botPlan.facing)
      for (const item of this.botPlan.items) this.useItem(item)
    }
    const diff = this.botPlan.angle - p.angle
    p.angle += clamp(diff, -50 * STEP, 50 * STEP)
    if (Math.abs(diff) < 0.1 && this.phaseTime >= 1.25) this.charge()
  }

  private tick() {
    this.effects = this.effects.filter((e) => (e.age += STEP) < 1.15)
    for (const p of this.players) {
      p.recoil = Math.max(0, p.recoil - STEP * 4)
      p.hurt = Math.max(0, p.hurt - STEP * 2)
      p.walking = false
    }
    if ((this.messageTime -= STEP) <= 0) this.message = ''
    if (this.phase === 'end') return
    if (this.active === 1 && this.debug.pauseAI && (this.phase === 'aim' || this.phase === 'charge')) return

    this.phaseTime += STEP
    if (this.phase === 'rps') {
      if (this.phaseTime + EPS >= 2) this.ready()
      return
    }
    const p = this.actorNow
    if (this.phase === 'aim' || this.phase === 'charge') {
      this.seconds = this.seconds <= STEP + EPS ? 0 : this.seconds - STEP
    }
    if (this.phase === 'aim') {
      if (this.seconds < EPS) this.pass('本回合超时')
      else if (this.active === 1) this.think()
      else {
        if (this.walk) this.walkTime += STEP
        if (!p.airborne && Math.abs(this.nudge) > EPS) {
          const distance = Math.min(Math.abs(this.nudge), MOVE_SPEED * STEP)
          const dir = this.nudge > 0 ? 1 : -1
          this.nudge = this.walkStep(dir, distance) ? this.nudge - dir * distance : 0
        } else if (this.walk && this.walkTime > WALK_HOLD_SECONDS + EPS) this.walkStep(this.walk)
        if (this.tilt) {
          const { minAngle, maxAngle } = this.aimLimits
          p.angle = clamp(p.angle + this.tilt * 36 * STEP, minAngle, maxAngle)
        }
      }
    } else if (this.phase === 'charge') {
      // One triangular sweep. A charge started before timeout always owns the rest of its sweep.
      const duration = this.active === 0 ? this.debug.chargeTime : AI_CHARGE_SECONDS
      const t = this.phaseTime / Math.max(0.1, duration)
      this.returning = t >= 1 - EPS
      p.power = Math.max(0, 100 * (1 - Math.abs(1 - t)))
      if (this.active === 1 && this.botPlan && t * 100 + EPS >= this.botPlan.power) {
        p.power = this.botPlan.power
        this.fire()
      } else if (t >= 2 - EPS) this.pass('蓄力取消，回合结束')
    } else if (this.phase === 'flight') this.advanceShots()

    this.gravityStep()
    if (p.hp <= 0 && (this.phase === 'aim' || this.phase === 'charge')) this.pass('跌出地图')
    if (
      this.phase === 'settle' &&
      this.phaseTime + EPS >= 0.9 &&
      this.players.every((player) => player.hp <= 0 || !player.airborne)
    )
      this.nextTurn()
  }

  update(dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    this.remaining += dt
    while (this.remaining + EPS >= STEP) {
      this.remaining -= STEP
      this.tick()
    }
  }
}
