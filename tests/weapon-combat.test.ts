import { expect, it, vi } from 'vitest'
import { chooseShot } from '../src/core/aim-ai'
import { advance, HIT_RADIUS, launch, STEP, trace } from '../src/core/ballistics'
import { Battle } from '../src/core/battle'
import { DIRECT_PIT_SCALE } from '../src/core/terrain'
import { MAX_HP, WEAPONS, type WeaponId } from '../src/core/weapons'
import * as weapons from '../src/core/weapons'

function arena(weaponId: WeaponId, seed = 777, first: 0 | 1 = 0) {
  const b = new Battle({ weaponId, seed, first, name: '测试', gender: 'male', fixedSpawns: true })
  b.update(2)
  b.wind = 0
  return b
}

function fire(b: Battle, power: number, ultimate = false) {
  if (ultimate) {
    b.players[0].rage = 100
    expect(b.select('ult')).toBe(true)
  }
  b.beginCharge()
  b.update((b.debug.chargeTime * power) / 100)
  b.release()
}

function settle(b: Battle) {
  for (let n = 0; n < 1200 && b.phase === 'flight'; n++) b.update(STEP)
  expect(b.phase).toBe('settle')
  return b.effects.find((e) => e.kind === 'blast')!
}

it('配置范围不含 45° 时，双方出生角度使用最近的合法值', () => {
  const lookup = vi.spyOn(weapons, 'weaponById')
  try {
    lookup.mockReturnValueOnce({ ...weapons.MAIL, minAngle: 52 })
    expect(arena('mail').players.map((p) => p.angle)).toEqual([52, 52])
    lookup.mockReturnValueOnce({ ...weapons.MAIL, maxAngle: 32 })
    expect(arena('mail').players.map((p) => p.angle)).toEqual([32, 32])
  } finally {
    lookup.mockRestore()
  }
})

it('试调角度时两个端点至少相差 1°，不改图鉴和其他对局', () => {
  const b = arena('mail')
  const { minAngle, maxAngle } = b.weapon
  b.tuneWeaponAngle('maxAngle', -1)
  expect(b.aimLimits.maxAngle).toBe(minAngle + 1)
  b.tuneWeaponAngle('maxAngle', 120)
  b.tuneWeaponAngle('minAngle', 100)
  b.tuneWeaponAngle('minAngle', NaN)
  expect(b.aimLimits).toMatchObject({ minAngle: 89, maxAngle: 90 })
  b.rotate(1)
  b.update(0.2)
  expect(b.players[0].angle).toBe(90)
  expect(b.weapon).toMatchObject({ minAngle, maxAngle })
  expect(arena('mail').aimLimits).toMatchObject({ minAngle, maxAngle })
})

it('选中飞机时试调武器不影响起飞角度，撤销后使用新的武器范围', () => {
  const b = arena('mail')
  expect(b.select('plane')).toBe(true)
  b.tuneWeaponAngle('maxAngle', 30)
  expect(b.aimLimits).toMatchObject({ minAngle: 5, maxAngle: 89 })
  expect(b.aimAngle).toBe(65)
  b.undo(0)
  expect(b.aimLimits.maxAngle).toBe(30)
  expect(b.players[0].angle).toBe(30)
})

it('发射后试调只影响后续瞄准，已发射的弹道、上回合记录与重放保持原样', () => {
  const b = arena('mail')
  fire(b, 57)
  const shot = { ...b.projectiles[0] }
  const previous = { ...b.players[0].previousTurn }
  b.tuneWeaponAngle('minAngle', 55)
  expect(b.players[0].previousTurn).toEqual(previous)
  expect(b.projectiles[0]).toEqual(shot)
  expect(b.repeat()).toBe(true)
  expect(b.players[0].previousTurn).toEqual(previous)
  expect(b.projectiles[0]).toEqual(shot)
  expect(b.players[0].angle).toBe(55)
})

it('AI 已开始瞄准时试调范围，当前发射与后续选角均在新范围内', () => {
  const b = arena('mail', 777, 1)
  const p = b.players[1]
  b.update(1.15)
  expect(b.phase).toBe('aim')
  expect(b.selected).not.toContain('plane')
  b.tuneWeaponAngle('maxAngle', 26)
  b.tuneWeaponAngle('minAngle', 25)
  p.stamina = 0
  const plan = chooseShot(b, () => 0.5)
  expect(plan.angle).toBeGreaterThanOrEqual(25)
  expect(plan.angle).toBeLessThanOrEqual(26)
  for (let i = 0; i < 500 && !p.previousTurn; i++) b.update(STEP)
  expect(b.phase).toBe('flight')
  expect(p.lastAngle!).toBeGreaterThanOrEqual(25 + p.slope)
  expect(p.lastAngle!).toBeLessThanOrEqual(26 + p.slope)
})

it.each(WEAPONS)('$name 使用图鉴的角度、初速、重力和受风系数', (w) => {
  const b = arena(w.id)
  expect(b.weapon).toBe(w)
  const p = b.players[0]
  b.rotate(-1)
  b.update(2)
  expect(p.angle).toBe(w.minAngle)
  b.rotate(1)
  b.update(2)
  expect(p.angle).toBe(w.maxAngle)
  b.wind = 3.2
  fire(b, 50)
  const shot = b.projectiles[0]
  const { vx, vy } = shot
  expect(Math.hypot(vx, vy)).toBeCloseTo(w.speed / 2)
  b.update(STEP)
  expect(shot.vx - vx).toBeCloseTo(b.wind * w.windFactor * 16 * STEP)
  expect(shot.vy - vy).toBeCloseTo(w.gravity * STEP)
})

it.each(WEAPONS)('$name 普通攻击按自身暴击率、攻击力及脚下弹坑系数结算', (w) => {
  // The first crit roll is 6.0023%, above the cannon and drill but below the chili.
  const b = arena(w.id, 10752)
  fire(b, w.id === 'drill' ? 62 : 57)
  const blast = settle(b)
  expect(b.players[1].hp).toBe(MAX_HP - w.attack * (w.id === 'chili' ? w.critMultiplier : 1))
  expect(blast.value).toBeCloseTo(w.crater * DIRECT_PIT_SCALE)
  expect(b.players[1].airborne).toBe(true)
})

it.each(WEAPONS)('$name AI 满怒候选弹道使用本局武器并可命中对手', (w) => {
  const b = arena(w.id, 777, 1)
  const p = b.players[1]
  p.rage = 100
  const plan = chooseShot(b, () => 0.5)
  expect(plan.items).toEqual(['ult'])
  expect(plan.angle).toBeGreaterThanOrEqual(w.minAngle)
  expect(plan.angle).toBeLessThanOrEqual(w.maxAngle)
  const shot = launch({ ...p, ...plan }, plan.power, w.speed, 'ult')
  expect(trace(b, shot)).toMatchObject({ kind: 'player', index: 0 })
  expect(b.terrain.revision).toBe(0)
  expect(b.players[0].hp).toBe(MAX_HP)
})

it('钻头必杀命中角色后向脚底钻入，延迟起爆，快照重放一致', () => {
  const b = arena('drill')
  const { x, y } = b.players[1]
  fire(b, 62, true)
  const contact = trace(b, { ...b.projectiles[0], kind: 'shot' })!
  expect(contact.kind).toBe('player')
  expect(contact.x).toBeLessThan(x - 10)
  const surface = b.terrain.surface(contact.x)
  expect(b.projectiles).toHaveLength(1)
  expect(b.message).toBe('深层钻爆')
  for (let n = 0; n < 600 && b.projectiles[0]?.y <= y; n++) b.update(STEP)
  expect(b.projectiles[0].y).toBeLessThan(y + 36)
  expect(b.terrain.revision).toBe(0)
  const result = () => {
    const blast = settle(b)
    expect(blast.x).toBeCloseTo(contact.x)
    expect(blast.y).toBe(surface + 36)
    expect(blast.value).toBeCloseTo(b.weapon.crater * 1.2 * DIRECT_PIT_SCALE)
    expect(b.players[1].hp).toBe(MAX_HP - b.weapon.attack * 1.8)
    expect(b.terrain.surface(x)).toBeGreaterThan(y + 60)
    expect(b.terrain.surface(x)).toBeLessThanOrEqual(y + 78)
    return [blast.x, blast.y, b.players[1].hp, b.terrain.surface(x)]
  }
  const original = result()
  expect(b.repeat()).toBe(true)
  expect(result()).toEqual(original)
})

it('钻头必杀在薄层内起爆，不越过空气间隙钻入第二层', () => {
  const b = arena('drill')
  const t = b.terrain
  const x = 420
  t.data.fill(0)
  for (let y = 200; y < 280; y++) if (y !== 214) t.data[y * t.width + x] = 1
  const shot = { x, y: 199, vx: 0, vy: 240, kind: 'ult' as const }
  expect(advance(b, shot)).toBeNull()
  const hit = trace(b, shot)!
  expect(hit.buried).toBe(true)
  expect(hit.y).toBeGreaterThanOrEqual(213)
  expect(hit.y).toBeLessThan(214)
})

it('辣椒必杀直击伤害与溅射衰减分开结算', () => {
  const b = arena('chili')
  fire(b, 57, true)
  expect(b.projectiles).toHaveLength(1)
  expect(b.message).toBe('炽心爆破')
  settle(b)
  expect(b.players[1].hp).toBe(MAX_HP - 276)
  const c = arena('chili')
  fire(c, 57, true)
  const p = c.players[1]
  const x = p.x - 35
  const y = c.terrain.surface(x)
  c.projectiles = [{ kind: 'ult', x, y: y - 1, vx: 0, vy: 200 }]
  const gap = Math.hypot(35, y - p.y + HIT_RADIUS) - HIT_RADIUS
  const blast = settle(c)
  expect(MAX_HP - p.hp).toBeCloseTo(180 * (1 - gap / c.weapon.blast), 2)
  expect(blast.value).toBe(c.weapon.crater)
})

it('飞机始发点在脚底，预览与发射重合', () => {
  const b = arena('drill')
  const p = b.players[0]
  b.select('plane')
  const first = b.preview()[0]
  expect(first).toEqual({ x: p.x, y: p.y - 2 })
  fire(b, 55)
  expect(b.projectiles[0]).toMatchObject({ ...first, kind: 'plane' })
})
