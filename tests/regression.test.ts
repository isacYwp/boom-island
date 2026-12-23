import ts from 'typescript'
import { expect, it } from 'vitest'
import { Battle } from '../src/core/battle'
import { MAIL } from '../src/core/weapons'

it('M0 · 规则层可仅用 ECMAScript 标准库独立编译，不依赖浏览器、UI 或渲染模块', () => {
  // Resolve actual imports (including type-only imports and re-exports) rather
  // than matching source text. Do not inherit Vite, Node or DOM ambient types.
  const core = ts.sys.resolvePath('src/core')
  const files = ts.sys.readDirectory(core, ['.ts', '.tsx', '.mts', '.cts'])
  expect(files.length).toBeGreaterThan(0)
  const program = ts.createProgram(files, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    noUncheckedSideEffectImports: true,
    strict: true,
    noEmit: true,
    types: [],
    lib: ['lib.es2022.d.ts'],
  })
  const external = program
    .getSourceFiles()
    .filter((file) => !program.isSourceFileDefaultLibrary(file))
    .map((file) => ts.sys.resolvePath(file.fileName))
    .filter((path) => !path.startsWith(core + '/'))
  expect(external).toEqual([])
  expect(
    ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')),
  ).toEqual([])
})

function arena(seed: number) {
  const b = new Battle({ first: 0, seed, gender: 'male', name: '测试', fixedSpawns: true })
  b.update(2)
  return b
}

function playShot(sample: number, fps: number) {
  const b = arena(379 * sample)
  if (sample % 2) b.select('extra')
  if (sample % 3) b.select('split')
  b.beginCharge()
  const frames = (30 + (sample % 44)) * (fps / 30)
  for (let n = 0; n < frames; n++) b.update(1 / fps)
  b.release()

  // Capture each impact once, excluding frame-dependent animation ages.
  let lastId = 0
  const events = []
  for (let n = 0; b.phase === 'flight' && n < fps * 8; n++) {
    b.update(1 / fps)
    for (const e of b.effects) {
      if (e.id <= lastId) continue
      lastId = e.id
      events.push([e.kind, e.x, e.y, e.value])
    }
  }
  expect(b.phase).toBe('settle')
  b.update(0.5)
  const players = b.players.map((p) => [p.hp, p.rage, p.x, p.y, p.lastPower])
  return { events, players, terrain: b.terrain.data }
}

it('M0 · 100 组固定输入在 30、60、120 FPS 下的撞点、伤害及每个地形像素都相同', () => {
  for (let sample = 1; sample <= 100; sample++) {
    const expected = playShot(sample, 120)
    for (const fps of [30, 60]) {
      const actual = playShot(sample, fps)
      const label = '样本 ' + sample + '，' + fps + ' FPS'
      expect(actual.events, label).toEqual(expected.events)
      expect(actual.players, label).toEqual(expected.players)
      // Check the entire mask and report only the first difference on failure.
      expect(actual.terrain.length).toBe(expected.terrain.length)
      for (let i = 0; i < expected.terrain.length; i++) {
        if (actual.terrain[i] !== expected.terrain[i]) throw new Error(label + ' 地形像素不同 ' + i)
      }
    }
  }
})

it('M1 · 从快照重放暴击不重复结算医疗，库存、伤害、下一回合的风力与空投均一致', () => {
  const b = arena(10240) // First attack crits, the next roll would not.
  b.wind = 0
  b.players[0].hp = 850
  b.players[0].meds = 1
  b.select('med')
  expect(b.players[0]).toMatchObject({ hp: 950, meds: 0 })
  b.beginCharge()
  b.update(1.725)
  b.release()
  const result = () => {
    b.update(3.5)
    expect(b.turn).toBe(2)
    expect(b.crates).toHaveLength(1)
    expect(b.players[0]).toMatchObject({ hp: 950, meds: 0 })
    expect(b.players[1].hp).toBe(1000 - MAIL.attack * MAIL.critMultiplier)
    return structuredClone({ players: b.players, wind: b.wind, crates: b.crates })
  }
  const first = result()
  expect(b.repeat()).toBe(true)
  expect(b.effects.some((e) => e.kind === 'heal')).toBe(false)
  expect(result()).toEqual(first)
})

it('M1 · 坑缘斜坡允许逆风反抛，短虚线从实际炮口开始并指向身后', () => {
  const b = arena(103)
  const me = b.players[0]
  b.terrain.carve(me.x - 13, me.y, 12)
  b.wind = -2
  b.move(1)
  b.move(0)
  b.rotate(1)
  b.update(1)
  b.rotate(0)
  expect(me.angle).toBe(MAIL.maxAngle)
  expect(me.angle + me.slope).toBeGreaterThan(90)
  b.beginCharge()
  b.update(0.7)
  const dots = b.preview()
  b.release()
  const shot = b.projectiles[0]
  expect(dots[0]).toEqual({ x: shot.x, y: shot.y })
  expect(dots[1].x).toBeLessThan(dots[0].x)
  expect(shot.vx).toBeLessThan(0)
  b.update(0.1)
  expect(shot.x).toBeLessThan(dots[1].x)
})
