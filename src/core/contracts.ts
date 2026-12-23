import type { Terrain } from './terrain'
import type { Weapon, WeaponId } from './weapons'
export type Gender = 'female' | 'male'
export type Item = 'boost' | 'extra' | 'split' | 'plane' | 'med' | 'ult'
export type Phase = 'rps' | 'aim' | 'charge' | 'flight' | 'settle' | 'end'
export type Vec = { x: number; y: number }
export type Player = Vec & {
  gender: Gender
  name: string
  facing: 1 | -1
  hp: number
  rage: number
  stamina: number
  angle: number
  power: number
  lastPower: number
  lastAngle: number | null
  // The last action can be a pass. Unlike lastAngle / lastPower, it
  // never falls back to an older shot. Snapshots can safely share it.
  previousTurn: Readonly<{ wind: number; angle: number | null; power: number | null }> | null
  flying: boolean
  slope: number
  walking: boolean
  airborne: boolean
  recoil: number
  hurt: number
  // Each pickup takes one slot. Cap inventory at three.
  meds: number
}
export type Projectile = Vec & { vx: number; vy: number; kind: 'shot' | 'plane' | 'ult' }
export type Crate = Vec
export type Effect = Vec & {
  id: number
  target?: number
  kind: 'blast' | 'crater' | 'heal' | 'damage' | 'fly' | 'pickup' | 'shot' | 'fall'
  value: number
  age: number
}
export type BattleOptions = {
  name: string
  gender: Gender
  weaponId?: WeaponId
  seed?: number
  first?: 0 | 1
  fixedSpawns?: boolean
  previousSpawns?: readonly [number, number]
}
export interface BattleState {
  readonly weapon: Weapon
  terrain: Terrain
  players: [Player, Player]
  active: 0 | 1
  phase: Phase
  turn: number
  seconds: number
  wind: number
  selected: Item[]
  projectiles: Projectile[]
  crates: Crate[]
  effects: Effect[]
  message: string
  winner: 0 | 1 | 'draw' | null
  returning: boolean
  rps: [number, number] // 0 rock, 1 scissors, 2 paper
  // Development controls. Time is in seconds, wind positive toward the right.
  debug: {
    gravity: number
    speed: number
    crater: number
    minAngle: number
    maxAngle: number
    chargeTime: number
    windLock: boolean
    infinite: boolean
    pauseAI: boolean
  }
}
export interface Commands {
  update(dt: number): void
  move(dir: -1 | 0 | 1): void
  stopInput(): void
  rotate(dir: -1 | 0 | 1): void // +1 elevates
  blockReason(item: Item): string | null
  select(item: Item): boolean
  undo(index: number): void
  beginCharge(): void
  release(): void
  skip(): void
  preview(full?: boolean): Vec[] // short trajectory starts at muzzle
}
