import { describe, expect, it } from 'vitest'
import { Battle } from '../src/core/battle'
import { advance, craterCenter, HIT_RADIUS, impactCrater, launch, STEP, trace } from '../src/core/ballistics'
import { chooseShot } from '../src/core/aim-ai'
import { COST, salvoFor } from '../src/core/ordnance'
import type { Item, Projectile } from '../src/core/contracts'
import { MAIL } from '../src/core/weapons'
import { CRATER_DEPTH_SCALE, DIRECT_PIT_SCALE } from '../src/core/terrain'

function arena(first: 0 | 1 = 0, seed = 777) {
  const b = new Battle({ name: '阿风', gender: 'female', seed, first, fixedSpawns: true })
  b.debug.windLock = true
  b.wind = 0
  b.update(2)
  return b
}

function shoot(b: Battle, power: number) {
  b.beginCharge()
  b.players[0].power = power
  b.release()
}

function finishFlight(b: Battle) {
  let ticks = 0
  while (b.phase === 'flight' && ticks++ < 1500) b.update(STEP)
  expect(b.phase).toBe('settle')
}

describe('回合、时限与输入', () => {
  it('自动猜拳结果与先手相符', () => {
    for (const side of [0, 1] as const) {
      const b = arena(side)
      expect((b.rps[side] + 1) % 3).toBe(b.rps[1 - side])
      expect(b.active).toBe(side)
      expect(b.seconds).toBe(20)
    }
  })

  it('最后一瞬蓄力，过时限仍能在回退段放炮', () => {
    const b = arena()
    b.update(19.99)
    b.beginCharge()
    b.update(1.5)
    expect(b.players[0].power).toBeCloseTo(50)
    b.update(1.5)
    expect(b.seconds).toBe(0)
    expect(b.phase).toBe('charge')
    expect(b.players[0].power).toBeCloseTo(100)
    b.update(1.5)
    expect(b.returning).toBe(true)
    expect(b.players[0].power).toBeCloseTo(50)
    b.release()
    b.release()
    expect(b.phase).toBe('flight')
    expect(b.projectiles).toHaveLength(1)
    expect(b.players[0].lastPower).toBeCloseTo(50)
  })

  it('回退到零只取消预选强化，医疗已生效且不退包或体力', () => {
    const b = arena(),
      me = b.players[0]
    me.meds = 1
    me.hp = 800
    b.select('med')
    b.select('boost')
    expect(me.stamina).toBe(0)
    b.update(19)
    b.beginCharge()
    b.update(6)
    expect(b.phase).toBe('settle')
    expect(me).toMatchObject({ meds: 0, stamina: 50, hp: 900, power: 0 })
    b.release()
    b.update(0.91)
    expect(b.active).toBe(1)
    expect(b.projectiles).toHaveLength(0)
    expect(b.terrain.revision).toBe(0)
  })

  it('未蓄力则超时直接跳过；失焦取消不触发释放', () => {
    const b = arena()
    b.update(20)
    b.beginCharge()
    expect(b.phase).toBe('settle')
    const c = arena()
    c.beginCharge()
    c.update(0.25)
    c.interruptCharge()
    c.release()
    expect(c.phase).toBe('settle')
    expect(c.projectiles).toHaveLength(0)
  })
})

describe('体力、物品与必杀', () => {
  const rows: [Item, Item, number, number, number, number, number][] = [
    ['boost', 'boost', 100, 1, 1, 2, 1],
    ['boost', 'extra', 95, 2, 1, 1.8, 0.8],
    ['boost', 'split', 85, 1, 3, 1.575, 0.75],
    ['extra', 'extra', 90, 3, 1, 1.35, 0.7],
    ['extra', 'split', 80, 2, 3, 1.26, 0.55],
    ['split', 'split', 70, 1, 5, 1.1, 0.65],
  ]
  it.each(rows)('正反组合 %s + %s', (a, b, cost, waves, count, total, pit) => {
    const c = arena()
    expect(c.select(a) && c.select(b)).toBe(true)
    expect(c.players[0].stamina).toBe(100 - cost)
    expect(c.select('split')).toBe(false)
    const profile = salvoFor(c.selected)
    expect(profile).toEqual(salvoFor([b, a]))
    expect(profile).toMatchObject({ waves, pellets: count, pit })
    expect(profile.damage * waves * count).toBeCloseTo(total)
    shoot(c, 60)
    expect(c.projectiles).toHaveLength(count)
    c.update((waves - 1) * 0.3)
    expect(c.projectiles).toHaveLength(waves * count)
  })

  it('体力连续扣减，移动后仍可花 60 体力起飞，撤销只退道具部分', () => {
    const b = arena(),
      me = b.players[0]
    const x = me.x
    expect(b.select('extra')).toBe(true)
    b.move(1)
    b.update(0.3)
    b.move(0)
    b.undo(0)
    expect(me.stamina).toBeCloseTo(100 - (me.x - x) / 5)
    expect(b.select('plane')).toBe(true)
    expect(me.stamina).toBeCloseTo(40 - (me.x - x) / 5)
    b.undo(0)
    b.debug.infinite = true
    b.select('boost')
    b.debug.infinite = false
    b.undo(0)
    expect(me.stamina).toBeCloseTo(100 - (me.x - x) / 5)
  })

  it('空投最多三格，满血不扣包，点击立即治疗并按实际回血量提示', () => {
    const b = arena(),
      me = b.players[0]
    expect(me.meds).toBe(0)
    b.crates = Array.from({ length: 4 }, () => ({ x: me.x, y: me.y - 15 }))
    b.update(0.01)
    expect(me.meds).toBe(3)
    expect(b.crates).toHaveLength(1)
    b.crates = []
    expect(b.select('med')).toBe(false)
    expect(b.message).toBe('生命值已满')
    expect(me).toMatchObject({ meds: 3, stamina: 100, hp: 1000 })
    me.hp = 960
    expect(b.select('med')).toBe(true)
    expect(b.message).toContain('+40 生命')
    expect(b.effects.filter((e) => e.kind === 'heal').map((e) => e.value)).toEqual([40])
    expect(me).toMatchObject({ meds: 2, stamina: 50, hp: 1000 })
    expect(b.selected).toEqual([])
    expect(b.select('med')).toBe(false)
    b.undo(0)
    expect(me.stamina).toBe(50)
    b.select('boost')
    shoot(b, 55)
    expect(me.hp).toBe(1000)
    expect(me.stamina).toBe(0)
    expect(me.meds).toBe(2)
  })

  it('两格连续治疗可以在同一回合使用', () => {
    const b = arena(),
      me = b.players[0]
    me.hp = 670
    me.meds = 2
    b.select('med')
    b.select('med')
    expect(me.stamina).toBe(0)
    shoot(b, 60)
    expect(me).toMatchObject({ hp: 870, meds: 0 })
  })

  it('六枚霰弹齐射，不允许与固定道具叠加', () => {
    const b = arena(),
      me = b.players[0]
    expect(b.select('ult')).toBe(false)
    me.rage = 100
    b.select('extra')
    expect(b.select('ult')).toBe(false)
    b.undo(0)
    expect(b.select('ult')).toBe(true)
    expect(b.select('boost')).toBe(false)
    expect(me.stamina).toBe(100)
    shoot(b, 60)
    expect(b.projectiles).toHaveLength(6)
    expect(new Set(b.projectiles.map((p) => p.vy)).size).toBe(6)
    expect(me.rage).toBe(0)
    expect(COST.ult).toBe(0)
  })

  it.each([
    ['med', 'ult'],
    ['ult', 'med'],
  ] as const)('蓄力中 %s 和 %s 可按任意顺序使用', (a, c) => {
    const b = arena(),
      p = b.players[0]
    p.meds = 1
    p.hp = 782
    p.rage = 100
    b.beginCharge()
    b.update(1.5)
    expect(b.blockReason(a)).toBeNull()
    expect(b.select(a)).toBe(true)
    expect(b.blockReason(c)).toBeNull()
    expect(b.select(c)).toBe(true)
    expect(b.selected).toEqual(['ult'])
    expect(p).toMatchObject({ meds: 0, hp: 882, stamina: 50, rage: 100 })
    expect(p.power).toBeCloseTo(50)
    b.release()
    expect(b.projectiles).toHaveLength(6)
    expect(p).toMatchObject({ meds: 0, hp: 882, stamina: 50, rage: 0 })
    expect(p.lastPower).toBeCloseTo(50)
    expect(b.select('med')).toBe(false)
  })

  it('蓄力超过行动时限仍可预选、撤销和替换强化，力度与方向不受干扰', () => {
    const b = arena(),
      p = b.players[0]
    b.update(19.5)
    b.beginCharge()
    b.update(1)
    expect(b.seconds).toBe(0)
    const { x, angle } = p
    b.move(1)
    b.rotate(-1)
    b.skip()
    expect(b.select('plane')).toBe(false)
    expect(b.select('boost')).toBe(true)
    expect(b.select('extra')).toBe(true)
    expect(b.select('split')).toBe(false)
    b.update(3.5)
    expect(b.returning).toBe(true)
    b.undo(0)
    expect(p.stamina).toBe(55)
    expect(b.select('split')).toBe(true)
    expect(p).toMatchObject({ x, angle, stamina: 20 })
    b.release()
    expect(p.lastPower).toBeCloseTo(50)
    expect(b.projectiles).toHaveLength(3)
    b.update(0.3)
    expect(b.projectiles).toHaveLength(6)
  })

  it('体力不足或背包空时使用医疗包不会扣减资源，蓄力中可撤销强化后再治疗', () => {
    const b = arena(),
      p = b.players[0]
    p.hp = 600
    expect(b.select('med')).toBe(false)
    expect(p).toMatchObject({ meds: 0, hp: 600, stamina: 100 })
    p.meds = 1
    b.select('extra')
    b.select('split')
    b.beginCharge()
    expect(b.blockReason('med')).toBe('体力不足')
    expect(b.select('med')).toBe(false)
    expect(p).toMatchObject({ meds: 1, hp: 600, stamina: 20 })
    b.undo(1)
    expect(b.select('med')).toBe(true)
    expect(b.selected).toEqual(['extra'])
    b.interruptCharge()
    expect(p).toMatchObject({ meds: 0, hp: 700, stamina: 50 })
  })

  it('飞机发射模式在蓄力中锁定', () => {
    const b = arena()
    expect(b.select('plane')).toBe(true)
    b.beginCharge()
    b.undo(0)
    expect(b.selected).toEqual(['plane'])
    expect(b.select('boost')).toBe(false)
    b.release()
    expect(b.projectiles[0].kind).toBe('plane')
  })

  it('AI 受伤且满怒时也能先治疗再释放必杀', () => {
    const b = arena(1),
      p = b.players[1]
    p.meds = 1
    p.hp = 500
    p.rage = 100
    b.update(1.2)
    expect(p).toMatchObject({ meds: 0, hp: 600, rage: 100 })
    expect(b.selected).toEqual(['ult'])
    expect(b.message).toContain('对手使用医疗包')
    expect(b.blockReason('med')).not.toBeNull()
    expect(b.select('extra')).toBe(false)
  })
})

describe('物理与地形', () => {
  it('地形重置清理空投并修复落点，避开已被占用的出生位置', () => {
    const b = arena()
    const [me, enemy] = b.players
    const home = me.x,
      away = enemy.x
    b.terrain.carve(home, me.y, 55)
    enemy.x = home
    enemy.y = b.terrain.surface(home)
    me.x = 1040 // 两座岛之间
    me.meds = 2
    b.crates.push({ x: 1130, y: 42 })
    b.update(0.1)
    expect(me.airborne).toBe(true)
    b.resetTerrain()
    expect(b.terrain.revision).toBe(0)
    expect(b.crates).toHaveLength(0)
    expect(me).toMatchObject({ x: away, y: 385, airborne: false, meds: 2 })
    expect(enemy).toMatchObject({ x: home, y: 415, airborne: false })
    b.update(0.1)
    expect(me.y).toBe(385)
    expect(b.active).toBe(0)
  })

  it('单像素薄层与低帧率无关，不会被穿过', () => {
    const b = arena()
    b.terrain.data.fill(0)
    b.terrain.data[200 * b.terrain.width + 731] = 1
    const fast: Projectile = { x: 720, y: 200, vx: 3000, vy: 0, kind: 'shot' }
    const hit = advance(b, fast)
    expect(hit?.kind).toBe('ground')
    expect(hit?.x).toBeCloseTo(731)
  })

  it('同一炮在不同帧率与快照回放下结果不变', () => {
    const results = [30, 60, 120].map((fps) => {
      const b = arena()
      b.select('extra')
      b.select('split')
      b.beginCharge()
      for (let i = 0; i < fps; i++) b.update(1 / fps)
      const expectedPower = b.players[0].power
      b.release()
      for (let i = 0; i < 3 * fps; i++) b.update(1 / fps)
      const read = () => [
        b.players.map((p) => [p.hp, p.x, p.y]),
        b.terrain.revision,
        b.terrain.data.reduce((a, v, i) => a + i * v, 0),
      ]
      const result = read()
      expect(b.repeat()).toBe(true)
      expect(b.players[0].lastPower).toBeCloseTo(expectedPower)
      b.update(3)
      expect(read()).toEqual(result)
      return result
    })
    expect(results[1]).toEqual(results[0])
    expect(results[2]).toEqual(results[0])
  })

  it('飞机落在有效地表，越界则结束回合并留在原处', () => {
    const b = arena(),
      p = b.players[0]
    const origin = p.x
    b.select('plane')
    expect(b.select('split')).toBe(false)
    shoot(b, 40)
    finishFlight(b)
    expect(p.x).toBeGreaterThan(origin + 260)
    expect(b.terrain.solid(p.x, p.y)).toBe(true)
    expect(b.terrain.revision).toBe(0)

    const c = arena()
    expect(c.select('plane')).toBe(true)
    shoot(c, 100)
    finishFlight(c)
    expect(c.players[0].x).toBe(origin)
    expect(c.players[0].hp).toBe(1000)
  })

  it('实际弹道经过空投时，发射者拾取医疗包', () => {
    const b = arena(),
      me = b.players[0]
    b.crates = [{ x: me.x + 65, y: me.y - 100 }]
    shoot(b, 61)
    finishFlight(b)
    expect(me.meds).toBe(1)
  })

  it('弹道预览与试射不改变角色、地形或背包', () => {
    const b = arena()
    const before = JSON.stringify(b.players)
    expect(b.preview()).toHaveLength(7)
    expect(b.preview(true).length).toBeGreaterThan(20)
    const shot = launch(b.players[0], 57, MAIL.speed, 'shot')
    expect(trace(b, shot)?.kind).toBe('player')
    chooseShot(b, () => 0.5)
    expect(b.terrain.revision).toBe(0)
    expect(JSON.stringify(b.players)).toBe(before)
  })

  it('先手 AI 可以正常出手并交还回合', () => {
    const b = arena(1)
    b.update(8)
    expect(b.turn).toBe(2)
    expect(b.players[1].lastPower).toBeGreaterThan(10)
    expect(b.active).toBe(0)
    expect(b.phase).toBe('aim')
    expect(b.crates.length).toBe(1)
  })

  it('跌出地图即使满血也死亡，同亡判平', () => {
    const b = arena()
    b.terrain.data.fill(0)
    b.update(3)
    expect(b.phase).toBe('end')
    expect(b.winner).toBe('draw')
  })
})

describe('局面判定', () => {
  function fallingRound(x: number, contactY: number): Projectile {
    return { x, y: contactY - 2, vx: 0, vy: 360, kind: 'shot' }
  }

  it.each([
    { name: '普通弹', item: null },
    { name: '三叉弹', item: 'split' },
    { name: '六枚霰弹', item: 'ult' },
  ] as const)('$name 从头顶命中，撞击点保持原位，脚下挖坑并下落', ({ item }) => {
    const b = arena()
    b.players[0].rage = 100
    if (item) expect(b.select(item)).toBe(true)
    const profile = salvoFor(b.selected)
    const p = b.players[1]
    const ground = p.y
    const contact = ground - 2 * HIT_RADIUS
    shoot(b, 60)
    // Isolate just one pellet from each volley. Its blast on the head is
    // farther from the surface than any of the configured crater radii.
    b.projectiles = [fallingRound(p.x, contact)]
    b.update(STEP)
    expect(p.hp).toBe(1000 - MAIL.attack * profile.damage)
    expect(b.effects.find((e) => e.kind === 'blast')?.y).toBeCloseTo(contact)
    expect(b.terrain.solid(p.x, ground)).toBe(false)
    expect(p.airborne).toBe(true)
    b.update(0.5)
    expect(p.airborne).toBe(false)
    const depth = p.y - ground
    const directPit = MAIL.crater * profile.pit * DIRECT_PIT_SCALE
    expect(depth).toBe(Math.floor(directPit * CRATER_DEPTH_SCALE) + 1)
  })

  it.each([-1, 1])('从侧面直击（方向 %i），碎土和最深处都对准撞点下方的坡面', (dir) => {
    const b = arena()
    const p = b.players[1]
    const x = p.x - dir * HIT_RADIUS
    const y = p.y - HIT_RADIUS
    const t = b.terrain
    // Cut a six-pixel step under the contact column, away from the feet.
    for (let row = p.y; row < p.y + 6; row++) t.data.fill(0, row * t.width + x - 5, row * t.width + x + 6)
    const surface = t.surface(x)
    expect(surface).toBe(p.y + 6)
    shoot(b, 60)
    b.projectiles = [{ kind: 'shot', x: x - dir * 2, y, vx: dir * 360, vy: 0 }]
    b.update(STEP)
    const hit = b.effects.find((e) => e.kind === 'blast')!
    const pit = b.effects.find((e) => e.kind === 'crater')!
    expect(hit.x).toBeCloseTo(x)
    expect(hit.y).toBeCloseTo(y, 1)
    expect(pit.x).toBe(hit.x)
    expect(pit.y).toBe(surface)
    expect(t.surface(x)).toBe(surface + 27)
    expect(t.surface(x)).toBeGreaterThan(t.surface(p.x))
    expect(p.hp).toBe(900)
  })

  it('站在悬崖边被擦中，落点不吸附到人物中心或下层岛屿', () => {
    const b = arena()
    const p = b.players[1]
    const t = b.terrain
    const x = p.x + HIT_RADIUS
    for (let row = p.y - HIT_RADIUS; row < p.y + 100; row++) t.data[row * t.width + x] = 0
    const hit = { x, y: p.y - HIT_RADIUS, index: 1, kind: 'player', part: 0 } as const
    expect(craterCenter(b, hit)).toEqual({ x, y: p.y })
  })

  it('空中命中只按实际爆点破坏，不能隔空在脚下或下一层挖坑', () => {
    const b = arena()
    const p = b.players[1]
    p.y -= 20
    p.airborne = true
    shoot(b, 60)
    b.projectiles = [fallingRound(p.x, p.y - 2 * HIT_RADIUS)]
    b.update(STEP)
    expect(p.hp).toBe(900)
    expect(b.terrain.revision).toBe(0)
    expect(b.effects.some((e) => e.kind === 'crater')).toBe(false)
    expect(p.airborne).toBe(true)
  })

  it('打穿上层薄土，角色落到下一层，下面的平台保持完整', () => {
    const b = arena()
    const p = b.players[1]
    p.x = 1140
    p.y = b.terrain.surface(p.x)
    const lower = b.terrain.surface(p.x, p.y + 130)
    expect(Number.isFinite(lower)).toBe(true)
    // Leave 12 pixels of the upper island above the next platform.
    for (let y = p.y + 12; y < p.y + 130; y++) {
      b.terrain.data.fill(0, y * b.terrain.width + p.x - 15, y * b.terrain.width + p.x + 16)
    }
    shoot(b, 60)
    b.projectiles = [fallingRound(p.x, p.y - 2 * HIT_RADIUS)]
    b.update(1)
    expect(b.terrain.surface(p.x)).toBe(lower)
    expect(p).toMatchObject({ hp: 900, y: lower, airborne: false })
  })

  it('同时命中头部和脚边时，先打中的弹不能改变另一枚的挖坑位置', () => {
    const impact = (reverse: boolean) => {
      const b = arena()
      const p = b.players[1]
      const x = p.x + 39
      const ground = p.y
      shoot(b, 60)
      b.projectiles = [fallingRound(p.x, ground - 2 * HIT_RADIUS), fallingRound(x, b.terrain.surface(x))]
      if (reverse) b.projectiles.reverse()
      b.update(STEP)
      expect(b.projectiles).toHaveLength(0)
      const floor = b.terrain.surface(p.x)
      expect(floor).toBe(ground + Math.floor(MAIL.crater * DIRECT_PIT_SCALE * CRATER_DEPTH_SCALE) + 1)
      return [floor, p.hp, b.terrain.data.reduce((s, v, i) => s + i * v, 0)]
    }
    expect(impact(true)).toEqual(impact(false))
  })

  it('真实弹道直击并重放，伤害、站位和脚下地形一致', () => {
    const b = arena()
    const before = b.players[1].y
    shoot(b, 57)
    const result = () => {
      finishFlight(b)
      b.update(0.5)
      const p = b.players[1]
      expect(p.hp).toBe(900)
      const depth = MAIL.crater * DIRECT_PIT_SCALE * CRATER_DEPTH_SCALE
      expect(p.y - before).toBeGreaterThan(depth * 0.75)
      expect(p.y - before).toBeLessThanOrEqual(Math.ceil(depth))
      return [p.y, p.hp, b.terrain.surface(p.x), b.terrain.revision]
    }
    const first = result()
    expect(b.repeat()).toBe(true)
    expect(result()).toEqual(first)
  })

  it('第一炮在敌脚下破土，第二炮击中下落中的目标', () => {
    const b = arena()
    const enemy = b.players[1]
    const originalHeight = enemy.y
    b.select('extra')
    shoot(b, 55)
    while (b.phase === 'flight' && !b.terrain.revision) b.update(STEP)
    expect(b.projectiles).toHaveLength(1)
    expect(enemy.airborne).toBe(true)
    const healthAfterFirst = enemy.hp
    finishFlight(b)
    expect(b.terrain.revision).toBeGreaterThan(1)
    expect(enemy.y).toBeGreaterThan(originalHeight)
    expect(enemy.hp).toBeLessThan(healthAfterFirst)
  })

  it('同刻撞地的两枚弹共用碰撞前状态，遍历顺序不影响破坏', () => {
    const impact = (reverse: boolean) => {
      const b = arena()
      shoot(b, 60)
      b.projectiles = [753, 770].map((x) => ({ kind: 'shot', x, y: 414, vx: 0, vy: 250 }))
      if (reverse) b.projectiles.reverse()
      b.update(STEP)
      expect(b.effects.filter((e) => e.kind === 'blast')).toHaveLength(2)
      expect(b.projectiles).toHaveLength(0)
      return [b.players[0].hp, b.terrain.data.reduce((s, v, i) => s + i * v, 0)]
    }
    expect(impact(true)).toEqual(impact(false))
  })

  it('自伤不减免，两人最后同亡时平局', () => {
    const b = arena()
    const [p, q] = b.players
    p.hp = q.hp = 30
    q.x = p.x + 80
    q.y = p.y
    shoot(b, 60)
    b.projectiles = [{ x: p.x + 40, y: p.y - 2, vx: 0, vy: 700, kind: 'shot' }]
    b.update(1)
    expect(b.winner).toBe('draw')
  })

  it('AI 可选择击杀、击穿或传送，试算不污染真实战场', () => {
    const b = arena(1)
    const target = b.players[0]
    target.hp = 110
    const direct = chooseShot(b, () => 0.5)
    expect(direct.items).toEqual(['boost', 'boost'])

    target.hp = 1000
    // Isolate the thin player shelf while leaving the bot on its original platform.
    const t = b.terrain
    for (let row = target.y + 20; row < t.height; row++)
      t.data.fill(0, row * t.width + 470, row * t.width + 1015)
    const breach = chooseShot(b, () => 0.5)
    const path = launch({ ...b.players[1], ...breach }, breach.power, MAIL.speed, 'shot')
    const hit = trace(b, path)!
    expect(breach.items).toEqual(['boost'])
    const trial = t.clone()
    const pit = impactCrater(b, hit)
    trial.carve(pit.x, pit.y, pit.radius)
    expect(trial.surface(target.x)).toBe(Infinity)
    expect(t.surface(target.x)).toBe(target.y)

    // The intended target is blocked and every straightforward flight hits a cliff.
    for (let y = 0; y < 500; y++) t.data[y * t.width + 1380] = 1
    const escape = chooseShot(b, () => 0.5)
    expect(escape.items).toEqual(['plane'])
    expect(b.players[1].stamina).toBe(100)
  })
})
