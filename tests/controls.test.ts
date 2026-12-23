import { expect, it } from 'vitest'
import { Battle } from '../src/core/battle'
import { STEP } from '../src/core/ballistics'
import { WEAPONS } from '../src/core/weapons'

function setup() {
  const b = new Battle({ name: '试飞员', gender: 'male', first: 0, seed: 123, fixedSpawns: true })
  b.update(2)
  return b
}

it('轻点转身，换向或间隔超过连点窗口后首击不移动、不扣体力', () => {
  const b = setup()
  const p = b.players[0]
  const { x, y } = p
  for (const dir of [-1, 1, 1, -1, -1] as const) {
    b.move(dir)
    expect(p.facing).toBe(dir)
    b.update(0.15)
    expect(p).toMatchObject({ x, y, stamina: 100, walking: false })
    b.move(0)
    b.update(0.33)
  }
  b.update(0.4)
  expect(p).toMatchObject({ x, y, stamina: 100, walking: false, facing: -1 })
})

function tap(b: Battle, dir: -1 | 1, pause = 0.16) {
  b.move(dir)
  b.update(0.04)
  b.move(0)
  b.update(pause)
}

it('快速同向点按从第二次开始每次走十个单位，换方向重新起步', () => {
  const b = setup(),
    p = b.players[0]
  const { x } = p
  tap(b, 1)
  expect(p.x).toBe(x)
  tap(b, 1)
  tap(b, 1)
  expect(p.x).toBeCloseTo(x + 20)
  expect(p.stamina).toBeCloseTo(96)
  tap(b, -1)
  expect(p.facing).toBe(-1)
  expect(p.x).toBeCloseTo(x + 20)
  tap(b, -1)
  expect(p.x).toBeCloseTo(x + 10)
  expect(p.stamina).toBeCloseTo(94)
  b.stopInput()
  tap(b, -1)
  expect(p.x).toBeCloseTo(x + 10)
})

it('同一帧的连点能移动，体力不足只走可支付的距离，开始蓄力会清空待走步数', () => {
  const b = setup(),
    p = b.players[0]
  const { x } = p
  p.stamina = 1
  for (let i = 0; i < 2; i++) {
    b.move(1)
    b.move(0)
  }
  b.update(0.2)
  expect(p.x).toBeCloseTo(x + 5)
  expect(p.stamina).toBeCloseTo(0)
  p.stamina = 100
  b.move(1)
  b.move(0)
  b.beginCharge()
  b.update(0.2)
  expect(p.x).toBeCloseTo(x + 5)
  expect(p.stamina).toBe(100)
})

it('满体力在平地最多走 500 个单位，耗尽后还能原地转身', () => {
  const b = setup(),
    p = b.players[0]
  const { x, y } = p
  const t = b.terrain
  t.data.fill(0)
  t.data.fill(1, y * t.width)
  b.move(1)
  b.update(7)
  expect(p.x).toBeCloseTo(x + 500)
  expect(p.stamina).toBeCloseTo(0)
  b.move(-1)
  b.update(0.25)
  expect(p.facing).toBe(-1)
  expect(p.x).toBeCloseTo(x + 500)
})

it.each(WEAPONS)('$name 连续直击两次后能向两侧攀出坑口，也能在坡上停住倒抛', (weapon) => {
  for (const dir of [-1, 1] as const) {
    const b = new Battle({
      name: '测试',
      gender: 'male',
      first: 0,
      seed: 9,
      fixedSpawns: true,
      weaponId: weapon.id,
    })
    const p = b.players[0]
    const { x, y } = p
    b.update(2)
    for (let i = 0; i < 2; i++) {
      b.terrain.carve(x, p.y, weapon.crater * 0.85)
      b.update(0.55)
    }
    expect(p.y).toBeGreaterThan(y + 30)
    b.rotate(1)
    b.update(1)
    b.rotate(0)
    let reversed = false
    for (let i = 0; i < 12; i++) {
      tap(b, dir, 0.23)
      if (b.aimAngle > 91 && !p.airborne) {
        const dots = b.preview()
        if (dots.length > 1 && dir * (dots[1].x - dots[0].x) < 0) reversed = true
      }
    }
    expect(reversed).toBe(true)
    expect((p.x - x) * dir).toBeCloseTo(110)
    expect(p.y).toBeLessThan(y + 10)
    expect(p.stamina).toBeCloseTo(78)
    expect(p.airborne).toBe(false)
  }
})

it('偏心连击后可攀上高于头顶的薄坑沿，不钻进薄壳下方', () => {
  const b = setup(),
    p = b.players[0]
  p.x = 860
  p.y = b.terrain.surface(p.x)
  for (const y of [410, 445]) {
    b.terrain.carve(880, y, 57.8)
    b.update(0.55)
  }
  expect(p.y).toBeGreaterThan(465)
  b.move(1)
  for (let i = 0; i < 204; i++) {
    b.update(STEP)
    if (b.terrain.surface(p.x) < p.y - 1) throw new Error('角色进入了坑壁')
  }
  expect(p.x).toBeGreaterThan(953)
  expect(p.y).toBeLessThan(415)
})

it('帧间隔过长时不把按键之前的时间算作长按', () => {
  const b = setup(),
    p = b.players[0]
  const { x } = p
  b.move(-1, 0.12)
  b.update(0.18)
  b.update(0.09)
  expect(p).toMatchObject({ x, facing: -1, stamina: 100, walking: false })
  b.update(STEP * 2)
  expect(p.x).toBeLessThan(x)
})

it('按住超过 150 毫秒才开始连续走，松开立即停，按实际行程扣费', () => {
  const b = setup()
  const p = b.players[0]
  const origin = p.x
  b.move(1)
  b.update(0.15)
  expect(p.x).toBe(origin)
  b.update(STEP)
  expect(p.walking).toBe(true)
  expect(p.x).toBeCloseTo(origin + 88 * STEP)
  b.move(1)
  b.update(0.4 - STEP)
  expect(p.x).toBeCloseTo(origin + 88 * 0.4)
  const { x, stamina } = p
  b.move(0)
  expect(p.walking).toBe(false)
  b.update(0.3)
  expect(p).toMatchObject({ x, stamina, walking: false })
  expect(p.stamina).toBeCloseTo(100 - (x - origin) / 5)
})

it('走路中换向先转身，反向也要重新按住', () => {
  const b = setup(),
    p = b.players[0]
  b.move(1)
  b.update(0.4)
  const { x, stamina } = p
  b.move(-1)
  b.update(0.15)
  expect(p).toMatchObject({ x, stamina, walking: false, facing: -1 })
  b.update(0.2)
  expect(p.x).toBeCloseTo(x - 88 * 0.2)
  expect(p.stamina).toBeCloseTo(stamina - (88 * 0.2) / 5)
})

it.each([0.1, 0.5])('按住 %s 秒时暂停或失焦，可清除待行走和待调角的输入', (elapsed) => {
  const b = setup(),
    p = b.players[0]
  b.move(-1)
  b.rotate(-1)
  b.update(elapsed)
  const { x, stamina, angle } = p
  b.stopInput()
  b.update(0.5)
  expect(p).toMatchObject({ x, stamina, angle, walking: false })
  b.move(-1)
  b.update(0.12)
  expect(p.x).toBe(x)
})

it('连续移动不能穿过一像素厚的墙，卡住不再扣费', () => {
  const b = setup(),
    p = b.players[0]
  const origin = p.x
  const wall = origin + 15
  // Thin vertical barrier above a gap at ankle height.
  for (let y = p.y - 80; y < p.y - 10; y++) b.terrain.data[y * b.terrain.width + wall] = 1
  b.move(1)
  b.update(0.7)
  const { x, stamina } = p
  expect(x).toBeLessThan(wall)
  expect(x).toBeGreaterThan(wall - 1)
  expect(stamina).toBeCloseTo(100 - (x - origin) / 5)
  b.update(0.5)
  expect(p).toMatchObject({ x, stamina, walking: false })
})

it('跳过回合只生效一次，停下行走、退飞机体力并恢复武器角度', () => {
  const b = setup(),
    p = b.players[0]
  const origin = p.x,
    angle = p.angle
  b.select('plane')
  b.move(1)
  b.update(0.25)
  const x = p.x
  expect(x).toBeGreaterThan(origin)
  b.skip()
  b.skip()
  expect(b.phase).toBe('settle')
  expect(p).toMatchObject({ x, angle, walking: false, lastAngle: null })
  expect(p.stamina).toBeCloseTo(100 - (x - origin) / 5)
  expect(b.selected).toEqual([])
  b.update(0.95)
  b.skip()
  expect(b.turn).toBe(2)
  expect(b.active).toBe(1)
  expect(b.phase).toBe('aim')
  expect(b.projectiles).toEqual([])
})
