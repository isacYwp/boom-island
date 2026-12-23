// Separate the permanent definition, gameplay availability and the time window.
// UTC epoch milliseconds. A null bound means there is no restriction on that side.
export type WeaponId = 'mail' | 'drill' | 'chili'
export interface Weapon {
  id: WeaponId
  name: string
  type: string
  price: number
  startsAt: number | null
  expiresAt: number | null
  playable: boolean
  attack: number
  blast: number
  crater: number
  minAngle: number
  maxAngle: number
  crit: number
  critCap: number
  critMultiplier: number
  speed: number
  gravity: number
  windFactor: number
  ultimate: string
  pellets: number
  description: string
}
export const MAX_HP = 1000
const permanent = { price: 0, startsAt: null, expiresAt: null, critCap: 20, critMultiplier: 1.5 }
export const MAIL: Weapon = {
  ...permanent,
  id: 'mail',
  name: '空邮重炮',
  type: '重炮类',
  playable: true,
  attack: 100,
  blast: 70,
  crater: 67,
  minAngle: 20,
  maxAngle: 70,
  crit: 5,
  speed: 900,
  gravity: 380,
  windFactor: 1,
  ultimate: '六枚霰弹',
  pellets: 6,
  description: '六枚炮弹以小角度扇形齐射，覆盖落点附近的敌人。',
}
export const WEAPONS: readonly Weapon[] = [
  MAIL,
  {
    ...permanent,
    id: 'drill',
    name: '地心钻头',
    type: '钻地类',
    playable: true,
    attack: 80,
    blast: 60,
    crater: 88,
    minAngle: 15,
    maxAngle: 65,
    crit: 3,
    speed: 850,
    gravity: 395,
    windFactor: 0.85,
    ultimate: '深层钻爆',
    pellets: 1,
    description: '钻入地层最多 36 单位后引爆，直击时从命中点下方钻入。伤害 180%，弹坑宽度和深度均为 120%。',
  },
  {
    ...permanent,
    id: 'chili',
    name: '暴躁辣椒',
    type: '爆破类',
    playable: true,
    attack: 120,
    blast: 55,
    crater: 53,
    minAngle: 30,
    maxAngle: 80,
    crit: 8,
    speed: 915,
    gravity: 390,
    windFactor: 1.12,
    ultimate: '炽心爆破',
    pellets: 1,
    description: '单发爆破，直击造成 230% 伤害。溅射从 150% 起，随距离衰减。',
  },
]
export function weaponById(id?: string): Weapon {
  return WEAPONS.find((weapon) => weapon.id === id && weapon.playable) ?? MAIL
}

export function validity(w: Pick<Weapon, 'startsAt' | 'expiresAt'>, now: number) {
  if (w.startsAt !== null && now < w.startsAt) return '未生效'
  if (w.expiresAt !== null && now >= w.expiresAt) return '已过期'
  return w.expiresAt === null ? '永久有效' : '有效'
}
