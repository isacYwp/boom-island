import { expect, it } from 'vitest'
import { launch, slopeAt, trace } from '../src/core/ballistics'
import { Battle } from '../src/core/battle'
import { spawnPair } from '../src/core/spawns'
import { meadowLayout, Terrain } from '../src/core/terrain'
import { WEAPONS } from '../src/core/weapons'
import { frameBattle, visibleField, VIEW_WIDTH } from '../src/ui/camera'

const terrain = new Terrain()
const options = { name: '测试', gender: 'female' as const }

function islands(pair: readonly [number, number]) {
  // Identify actual supporting islands, independently of spawn intervals.
  return pair
    .map((x) => {
      const y = terrain.surface(x)
      return meadowLayout.islands.findIndex((island) => island.top[x - island.start] === y)
    })
    .sort()
    .join('/')
}

it('同种子复现对向站位，固定出生和重开均不改变猜拳、先手或风力', () => {
  for (let seed = 0; seed < 8; seed++) {
    const b = new Battle({ ...options, seed })
    const fixed = new Battle({ ...options, seed, fixedSpawns: true })
    const next = new Battle({ ...options, seed, previousSpawns: b.spawns })
    expect(b.players.map((p) => p.x)).toEqual(spawnPair(seed))
    expect(fixed.players.map((p) => p.x)).toEqual([785, 1519])
    expect(islands(next.spawns)).not.toBe(islands(b.spawns))
    for (const game of [b, fixed, next]) {
      const dir = Math.sign(game.players[1].x - game.players[0].x)
      expect(game.players.map((p) => p.facing)).toEqual([dir, -dir])
      expect(game.rps).toEqual(b.rps)
      expect([game.active, game.wind]).toEqual([b.active, b.wind])
    }
  }
})

it('近战、远射、俯射和仰射都有机会，重新开局不重复上一对岛屿', () => {
  const pairs = new Set<string>()
  const layouts = new Set<string>()
  let right = 0,
    high = 0,
    low = 0,
    near = 0,
    far = 0
  for (let seed = 0; seed < 1024; seed++) {
    const [me, bot] = spawnPair(seed)
    const layout = islands([me, bot])
    pairs.add(me + '/' + bot)
    layouts.add(layout)
    if (me > bot) right++
    const dy = terrain.surface(me) - terrain.surface(bot)
    if (dy < -120) high++
    if (dy > 120) low++
    if (Math.abs(me - bot) < 400) near++
    if (Math.abs(me - bot) > 950) far++
    expect(spawnPair(seed)).toEqual([me, bot])
    const reversed = spawnPair(seed, [bot, me])
    expect(islands(reversed)).not.toBe(layout)
    expect(reversed).toEqual(spawnPair(seed, [me, bot]))
  }
  expect(layouts.size).toBe(15)
  expect(pairs.size).toBeGreaterThan(950)
  expect(right).toBeGreaterThan(425)
  expect(right).toBeLessThan(600)
  expect(Math.min(high, low)).toBeGreaterThan(200)
  expect(Math.min(near, far)).toBeGreaterThan(100)
})

it('两人均有足够支撑和起步空间，横屏镜头同时容纳双方', () => {
  const positions = new Set<number>()
  const field = visibleField(844, 390, 87)
  for (let seed = 0; seed < 1024; seed++) {
    const pair = spawnPair(seed)
    const actors = pair.map((x) => ({ x, y: terrain.surface(x) }))
    expect(Math.abs(pair[0] - pair[1])).toBeGreaterThanOrEqual(320)
    for (const [i, actor] of actors.entries()) {
      const cam = frameBattle(actor, actors[1 - i], undefined, terrain, field)
      for (const p of actors) {
        positions.add(p.x)
        const x = p.x - cam.x,
          y = p.y - cam.y
        if (x < 110 || x > VIEW_WIDTH - 110 || y < field.top + 200 || y > field.bottom - 75)
          throw new Error('出生点靠近屏幕边缘 ' + pair)
      }
    }
  }
  for (const x of positions) {
    const y = terrain.surface(x)
    expect(Math.abs(slopeAt(terrain, { x, y, facing: 1 }))).toBeLessThan(10)
    for (let dx = -36; dx <= 36; dx++) {
      const floor = terrain.surface(x + dx)
      if (Math.abs(floor - y) > 16) throw new Error('出生点过窄或有遮挡 ' + x)
      if (Math.abs(dx) <= 12 && (Math.abs(floor - y) > 5 || !terrain.solid(x + dx, floor + 50))) {
        throw new Error('出生点支撑不足 ' + x)
      }
    }
  }
})

it('各类开局三把武器都有双向直击路线，含 320 距离的高低台和最大开局风', () => {
  const samples = new Map<string, number>()
  for (let seed = 0; seed < 128; seed++) {
    const layout = islands(spawnPair(seed))
    if (!samples.has(layout)) samples.set(layout, seed)
  }
  expect(samples.size).toBe(15)
  expect(spawnPair(1202)).toEqual([1142, 1462])
  samples.set('近距离高低台', 1202)
  for (const weapon of WEAPONS) {
    for (const seed of samples.values()) {
      const b = new Battle({ ...options, seed, weaponId: weapon.id })
      for (const wind of [-1.8, 0, 1.8]) {
        b.wind = wind
        for (const [i, p] of b.players.entries()) {
          const reachable = [45, 55].some((angle) => {
            for (let power = 24; power <= 85; power++) {
              const hit = trace(b, launch({ ...p, angle }, power, weapon.speed, 'shot'))
              if (hit?.kind === 'player' && hit.index !== i) return true
            }
            return false
          })
          expect(reachable, [weapon.id, seed, i, wind].join('/')).toBe(true)
        }
      }
    }
  }
})
