import { describe, it, expect } from 'vitest'
import { Battle } from '../src/core/battle'
import { chooseShot } from '../src/core/aim-ai'
import { DEFAULT_PLANE_ANGLE, launch, planeLanding, STEP, trace } from '../src/core/ballistics'
import { WEAPONS } from '../src/core/weapons'

function setup(weaponId = WEAPONS[0].id) {
  const b = new Battle({ name: '纸飞机', gender: 'male', seed: 123, first: 0, fixedSpawns: true, weaponId })
  b.wind = 0
  b.update(2)
  return b
}

function takeOff(b: Battle, power: number) {
  const stamina = b.players[0].stamina
  expect(b.select('plane')).toBe(true)
  expect(b.aimAngle).toBe(65)
  b.beginCharge()
  b.update((b.debug.chargeTime * power) / 100)
  b.release()
  expect(b.players[0]).toMatchObject({ flying: true, airborne: true })
  expect(b.players[0].stamina).toBeCloseTo(stamina - 60)
}
function follow(b: Battle) {
  const actor = b.players[0]
  const revision = b.terrain.revision
  let steps = 0
  while (b.phase === 'flight' && steps++ < 1500) {
    b.update(STEP)
    if (actor.flying) {
      expect(b.projectiles).toHaveLength(1)
      expect(b.projectiles[0].x).toBe(actor.x)
      expect(b.projectiles[0].y).toBe(actor.y)
    }
  }
  expect(b.phase).toBe('settle')
  expect(actor).toMatchObject({ airborne: false, flying: false, hp: 1000 })
  expect(b.terrain.solid(actor.x, actor.y)).toBe(true)
  expect(b.terrain.revision).toBe(revision)
}
function trap(b: Battle, depth = 72) {
  const p = b.players[b.active]
  const { x, y } = p
  const t = b.terrain
  for (let row = y - 1; row < y + depth; row++) {
    t.data.fill(0, row * t.width + x - 12, row * t.width + x + 13)
  }
  b.update(0.6)
  expect(p.y).toBe(y + depth)
  expect(p.airborne).toBe(false)
  return { x, y }
}

describe('飞行器载人移动', () => {
  it.each(WEAPONS)('$name 的飞行器独立使用 5°～89°，忽略坡度，撤销后恢复武器角度', (weapon) => {
    const b = setup(weapon.id)
    const p = b.players[0]
    p.slope = -24
    p.angle = 41
    expect(b.aimAngle).toBe(17)
    b.select('plane')
    expect(b.aimAngle).toBe(65)
    expect(b.aimLimits).toMatchObject({ minAngle: 5, maxAngle: 89 })
    b.rotate(-1)
    b.update(2)
    expect(b.aimAngle).toBe(5)
    b.rotate(1)
    b.update(3)
    b.rotate(0)
    expect(b.aimAngle).toBe(89)
    b.undo(0)
    expect(p.angle).toBe(41)
    expect(b.aimAngle).toBe(17)
    expect(b.aimLimits).toMatchObject({ minAngle: weapon.minAngle, maxAngle: weapon.maxAngle })
  })
  it('陡坡上以接近竖直的角度起飞，预览与发射角一致，下一回合和重放均保留原武器角度', () => {
    const b = setup('drill'),
      p = b.players[0]
    p.slope = 31
    p.angle = 49
    b.select('plane')
    b.rotate(1)
    b.update(1)
    b.rotate(0)
    b.beginCharge()
    b.update(1.5)
    const [first, second] = b.preview()
    expect((Math.atan2(first.y - second.y, second.x - first.x) * 180) / Math.PI).toBeCloseTo(89, 1)
    b.release()
    const shot = b.projectiles[0]
    expect((Math.atan2(-shot.vy, shot.vx) * 180) / Math.PI).toBeCloseTo(89)
    expect(p.lastAngle).toBe(89)
    follow(b)
    b.update(0.95)
    expect(b.players[0]).toMatchObject({ angle: 49, lastAngle: 89 })
    expect(b.repeat()).toBe(true)
    follow(b)
    b.update(0.95)
    expect(b.players[0]).toMatchObject({ angle: 49, lastAngle: 89 })
  })
  it('蓄力取消不覆盖之前的发射角，也不改变原武器的瞄准角度', () => {
    const b = setup(),
      p = b.players[0]
    p.lastAngle = 31
    p.angle = 38
    b.select('plane')
    b.beginCharge()
    b.update(6)
    expect(b.phase).toBe('settle')
    expect(p).toMatchObject({ angle: 38, lastAngle: 31, stamina: 100 })
  })
  it.each(WEAPONS)('$name 四次真实弹坑叠加后可原地升出坑口并落地', (weapon) => {
    const b = setup(weapon.id)
    const p = b.players[0]
    const { x, y } = p
    for (let n = 0; n < 4; n++) {
      b.terrain.carve(p.x, p.y, weapon.crater)
      b.update(0.55)
      expect(p.airborne).toBe(false)
    }
    expect(p.y - y).toBeGreaterThan(80)
    const revision = b.terrain.revision
    takeOff(b, 35)
    follow(b)
    expect(p.x - x).toBeGreaterThan(140)
    expect(p.y).toBeLessThan(y + 5)
    expect(b.terrain.revision).toBe(revision)
    expect(p.lastAngle).toBe(65)
  })
  it('先移动再起飞，预留 60 体力且不能叠加其他道具', () => {
    const b = setup()
    const p = b.players[0]
    const x = p.x
    b.move(1)
    b.update(0.45)
    b.move(0)
    expect(p.x).toBeGreaterThan(x + 20)
    expect(b.select('plane')).toBe(true)
    expect(b.select('split')).toBe(false)
    b.undo(0)
    takeOff(b, 40)
    follow(b)
    expect(p.x).toBeGreaterThan(x + 260)
    const c = setup()
    c.players[0].stamina = 59.99
    expect(c.select('plane')).toBe(false)
    c.players[0].stamina = 60
    expect(c.select('plane')).toBe(true)
    expect(c.players[0].stamina).toBe(0)
  })
  it.each(WEAPONS)('$name 从走不出的窄坑垂直抬升，接着按选定力度飞行，预览和实战落点一致', (weapon) => {
    const b = setup(weapon.id)
    const p = b.players[0]
    const { x, y } = trap(b)
    b.move(1)
    b.update(0.3)
    b.move(0)
    expect(p.x).toBeLessThan(x + 13)
    expect(p.y).toBe(y + 72)
    const start = { x: p.x, y: p.y }
    expect(b.select('plane')).toBe(true)
    const flight = launch(p, 40, b.debug.speed, 'plane')
    const path = trace(b, flight)!
    const site = planeLanding(b, flight, path)
    expect(site).not.toBeNull()
    const points = b.preview()
    expect(points[2].x).toBe(start.x)
    expect(points[2].y).toBeCloseTo(start.y - 32)
    b.undo(0)
    takeOff(b, 40)
    b.update(0.1)
    expect(p.x).toBe(start.x)
    expect(p.y).toBeCloseTo(start.y - 34)
    follow(b)
    expect(p.x).toBeGreaterThan(x + 190)
    expect(p.x).toBeCloseTo(site!.x, 8)
    expect(p.y).toBe(site!.y)
    expect(b.repeat()).toBe(true)
    follow(b)
    expect(b.players[0]).toEqual(p)
  })
  it('坑道上方仅一像素厚的独立顶棚也会阻断抬升并触发原路返航', () => {
    const b = setup()
    const p = b.players[0]
    const { x, y } = trap(b)
    const roof = y + 19
    b.terrain.data.fill(1, roof * b.terrain.width + x - 5, roof * b.terrain.width + x + 6)
    const plane = launch({ ...p, angle: DEFAULT_PLANE_ANGLE }, 50, b.debug.speed, 'plane')
    const hit = trace(b, plane)!
    expect(hit.y).toBeCloseTo(roof + 1)
    expect(planeLanding(b, plane, hit)).toBeNull()
    const home = { x: p.x, y: p.y }
    takeOff(b, 50)
    b.update(0.1)
    expect(p.y).toBeLessThan(home.y)
    follow(b)
    expect(p).toMatchObject(home)
    expect(b.message).toBe('已返回起飞点')
  })
  it('平地前方的障碍不会让飞机自动升到墙顶', () => {
    const b = setup()
    const p = b.players[0]
    const { x, y } = p
    for (let row = y - 175; row < y + 5; row++) b.terrain.data[row * b.terrain.width + x + 72] = 1
    const shot = launch({ ...p, angle: DEFAULT_PLANE_ANGLE }, 60, b.debug.speed, 'plane')
    const hit = trace(b, shot)!
    expect(hit.x).toBeCloseTo(x + 72)
    expect(hit.y).toBeGreaterThan(y - 170)
    takeOff(b, 60)
    b.update(0.08)
    expect(p.x).toBeGreaterThan(x + 15)
    follow(b)
    expect(p).toMatchObject({ x, y })
  })
  it('离坑后恢复普通碰撞，不能穿过距离起点 135 像素的薄墙', () => {
    const b = setup()
    const p = b.players[0]
    const { x } = trap(b)
    for (let y = 0; y < 500; y++) b.terrain.data[y * b.terrain.width + x + 135] = 1
    const home = { x: p.x, y: p.y }
    takeOff(b, 60)
    let furthest = x
    for (let i = 0; i < 1500 && b.phase === 'flight'; i++) {
      b.update(STEP)
      furthest = Math.max(furthest, p.x)
    }
    expect(furthest).toBeCloseTo(x + 135)
    expect(p).toMatchObject(home)
    expect(b.message).toBe('已返回起飞点')
  })
  it('AI 能找到从卡脚坑出发的合法航线，不受已经消耗的少量移动体力限制', () => {
    const b = setup()
    const p = b.players[0]
    const { x } = trap(b, 100)
    p.stamina = 75
    const plan = chooseShot(b, () => 0.5)
    expect(plan.items).toEqual(['plane'])
    const plane = launch({ ...p, ...plan }, plan.power, b.debug.speed, 'plane')
    const hit = trace(b, plane)!
    const site = planeLanding(b, plane, hit)
    expect(site).not.toBeNull()
    expect(Math.abs(site!.x - x)).toBeGreaterThan(110)
  })
  it.each(WEAPONS)('$name 能带着角色离开起点，沿预览轨迹飞行并重放', (weapon) => {
    const b = setup(weapon.id),
      p = b.players[0]
    const start = { x: p.x, y: p.y }
    const flight = launch({ ...p, angle: DEFAULT_PLANE_ANGLE }, 35, b.debug.speed, 'plane')
    const destination = trace(b, flight)!
    expect(destination.kind).toBe('ground')
    takeOff(b, 35)
    b.update(0.6)
    expect(p.x).toBeGreaterThan(start.x + 70)
    expect(p.y).toBeLessThan(start.y - 35)
    expect(p.flying).toBe(true)
    follow(b)
    expect(Math.abs(p.x - destination.x)).toBeLessThanOrEqual(12)
    expect(Math.abs(p.y - destination.y)).toBeLessThanOrEqual(12)
    expect(b.repeat()).toBe(true)
    expect(b.players[0]).toMatchObject({ ...start, flying: true })
    follow(b)
    expect(b.players[0]).toEqual(p)
  })
  it('越界后飞回起点，不能瞬移、掉血、挖坑或捡取途中的空投', () => {
    const b = setup()
    const p = b.players[0],
      start = { x: p.x, y: p.y }
    takeOff(b, 100)
    let prev = { ...start },
      reversed = false
    for (let i = 0; i < 1400 && b.phase === 'flight'; i++) {
      if (i === 16) b.crates.push({ x: p.x + 4, y: p.y - 26 })
      b.update(STEP)
      if (p.x < prev.x) reversed = true
      expect(Math.hypot(prev.x - p.x, prev.y - p.y)).toBeLessThan(35)
      prev = { x: p.x, y: p.y }
    }
    expect(reversed).toBe(true)
    expect(b.phase).toBe('settle')
    expect(p).toMatchObject({ ...start, airborne: false, flying: false, hp: 1000, meds: 0 })
    expect(b.terrain.revision).toBe(0)
  })
})
it('发射时记录坡度修正后的角度，调角和取消不会覆盖上次发射', () => {
  const b = setup()
  const p = b.players[0]
  b.terrain.carve(p.x - 15, p.y, 14)
  b.move(1)
  b.move(0)
  const angle = p.angle + p.slope
  expect(angle).not.toBe(p.angle)
  expect(p.lastAngle).toBeNull()
  b.beginCharge()
  b.update(1.5)
  b.release()
  expect(p.lastAngle).toBe(angle)
  for (let i = 0; i < 2400 && !(b.phase === 'aim' && b.active === 0); i++) b.update(STEP)
  expect(b.phase).toBe('aim')
  b.rotate(1)
  b.update(0.4)
  b.rotate(0)
  b.beginCharge()
  b.update(6)
  expect(b.phase).toBe('settle')
  expect(p.lastAngle).toBe(angle)
})
