import type { Item } from './contracts'
import { MAIL, MAX_HP, type Weapon, type WeaponId } from './weapons'

export const COST: Readonly<Record<Item, number>> = {
  boost: 50,
  extra: 45,
  split: 35,
  plane: 60,
  med: 50,
  ult: 0,
}
export const INVENTORY_SIZE = 3
export const MED_HEAL = MAX_HP * 0.1

export type Salvo = {
  waves: number
  pellets: number
  damage: number
  pit: number
  spacing: number
  directDamage?: number
}

// damage and pit are independent *per projectile* multipliers.
// Key = 100 × boosts + 10 × additional rounds + splits, independent of selection order.
const loadouts: Record<number, Salvo> = {
  0: { waves: 1, pellets: 1, damage: 1, pit: 1, spacing: 0 },
  100: { waves: 1, pellets: 1, damage: 1.5, pit: 1, spacing: 0 },
  10: { waves: 2, pellets: 1, damage: 0.6, pit: 0.8, spacing: 0 },
  1: { waves: 1, pellets: 3, damage: 0.35, pit: 0.75, spacing: 5 },
  200: { waves: 1, pellets: 1, damage: 2, pit: 1, spacing: 0 },
  110: { waves: 2, pellets: 1, damage: 0.9, pit: 0.8, spacing: 0 },
  101: { waves: 1, pellets: 3, damage: 0.525, pit: 0.75, spacing: 5 },
  20: { waves: 3, pellets: 1, damage: 0.45, pit: 0.7, spacing: 0 },
  11: { waves: 2, pellets: 3, damage: 0.21, pit: 0.55, spacing: 5 },
  2: { waves: 1, pellets: 5, damage: 0.22, pit: 0.65, spacing: 5 },
}
const ultimate: Record<WeaponId, Omit<Salvo, 'pellets'>> = {
  mail: { waves: 1, damage: 0.4, pit: 0.6, spacing: 2 },
  drill: { waves: 1, damage: 1.8, pit: 1.2, spacing: 0 },
  chili: { waves: 1, damage: 1.5, directDamage: 2.3, pit: 1, spacing: 0 },
}

export function salvoFor(items: readonly Item[], weapon: Weapon = MAIL): Salvo {
  if (items.includes('ult')) return { ...ultimate[weapon.id], pellets: weapon.pellets }
  let key = 0
  for (const item of items) {
    if (item === 'boost') key += 100
    if (item === 'extra') key += 10
    if (item === 'split') key++
  }
  return loadouts[key] ?? loadouts[0]
}
