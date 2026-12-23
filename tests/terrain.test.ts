import { describe, expect, it } from 'vitest'
import {
  Terrain,
  meadowLayout,
  CRATER_DEPTH_SCALE,
  CRATER_WIDTH_SCALE,
  ROCK_SCALE,
} from '../src/core/terrain'
import { Battle } from '../src/core/battle'
import { launch, trace } from '../src/core/ballistics'
import { MAIL } from '../src/core/weapons'

describe('meadow collision mask', () => {
  it('has level, walkable footing at both spawns, and real gaps between islands', () => {
    const t = new Terrain()
    for (const [x, y] of [
      [785, 415],
      [1519, 385],
    ]) {
      for (let i = -6; i <= 6; i++) {
        expect(t.surface(x + i)).toBe(y)
        expect(t.solid(x + i, y - 0.01)).toBe(false)
        expect(t.solid(x + i, y)).toBe(true)
      }
    }
    for (const gap of [-1, 1038, 1268, t.width]) expect(t.surface(gap)).toBe(Infinity)
    expect(t.surface(1140, 350)).toBeGreaterThan(480)
  })

  it('keeps the grass and underside of every tier aligned to the collision mask', () => {
    const t = new Terrain()
    expect(meadowLayout.islands).toHaveLength(13)
    expect(t.height).toBe(1050)
    for (const { start, top, bottom } of meadowLayout.islands) {
      for (let i = 0; i < top.length; i++) {
        const x = start + i
        if (
          !t.solid(x, top[i]) ||
          !t.solid(x, bottom[i]) ||
          t.solid(x, top[i] - 1) ||
          t.solid(x, bottom[i] + 1)
        ) {
          throw new Error('Invalid island edge at ' + x + ',' + top[i])
        }
      }
    }
    // The outer gaps lead to a rescue ledge. The centre gaps are still lethal.
    for (const x of [450, 1850]) expect(t.surface(x)).toBeGreaterThan(620)
    for (const x of [630, 1140, 1600]) expect(t.surface(x)).toBeLessThan(280)
  })

  it('lets the opening shot clear the high ledge, but catches a flatter approach', () => {
    const b = new Battle({ first: 0, seed: 42, gender: 'female', name: '测试', fixedSpawns: true })
    b.wind = 0
    const fire = (angle: number) => trace(b, launch({ ...b.players[0], angle }, 58, MAIL.speed, 'shot'))
    expect(fire(45)).toMatchObject({ kind: 'player', index: 1 })
    const low = fire(30)!
    expect(low.kind).toBe('ground')
    expect(low.y).toBeLessThan(300)
  })

  it('drops a player through a broken bridge and then onto the bottom island', () => {
    const b = new Battle({ first: 0, seed: 42, gender: 'female', name: '测试', fixedSpawns: true })
    b.update(2)
    const me = b.players[0]
    me.x = 1168
    const t = b.terrain
    me.y = t.surface(me.x)
    const upper = me.y
    const middle = t.surface(me.x, 350)
    const low = t.surface(me.x, 630)
    expect(me.y).toBeLessThan(280)
    expect(middle).toBeGreaterThan(480)
    expect(low).toBeGreaterThan(800)
    t.carve(me.x, me.y, MAIL.crater)
    b.update(0.5)
    expect(me.y).toBe(upper + Math.floor(MAIL.crater * CRATER_DEPTH_SCALE) + 1)
    expect(me.airborne).toBe(false)
    t.carve(me.x, me.y, MAIL.crater)
    b.update(1.1)
    expect(me.y).toBe(middle)
    expect(me.airborne).toBe(false)
    for (let i = 0; i < 5 && t.surface(me.x) < low; i++) t.carve(me.x, t.surface(me.x), MAIL.crater)
    b.update(1.3)
    expect(me.y).toBe(low)
    expect(me.airborne).toBe(false)
    expect(me.hp).toBeGreaterThan(0)
    t.carve(me.x, low, MAIL.crater)
    expect(t.surface(me.x)).toBeGreaterThan(low)
  })

  it('preserves the upper platform of a tunnel and isolates speculative shots', () => {
    const t = new Terrain(),
      t2 = t.clone()
    t2.carve(785, 480, 20)
    expect(t2.surface(785)).toBe(415)
    expect(t2.surface(785, 480)).toBe(480 + Math.floor(20 * CRATER_DEPTH_SCALE * ROCK_SCALE) + 1)
    expect(t2.solid(785, 480)).toBe(false)
    expect(t.solid(785, 480)).toBe(true)
    expect(t.revision).toBe(0)
    expect(t2.revision).toBe(1)
    expect(t2.changedAt[785]).toBe(1)
    expect(t2.changedAt[1519]).toBe(0)
  })

  it('allows progressive digging, and leaves the other island alone', () => {
    const t = new Terrain()
    for (let i = 0; i < 7; i++) {
      const y = t.surface(785)
      if (!Number.isFinite(y)) break
      t.carve(785, y, 52)
      expect(t.surface(785)).toBeGreaterThan(y + MAIL.crater * CRATER_DEPTH_SCALE * ROCK_SCALE)
    }
    expect(t.surface(785)).toBe(Infinity)
    expect(t.surface(1519)).toBe(385)
  })

  it('removes tiny fragments without eating thin bridges across chunk seams', () => {
    const t = new Terrain()
    t.data.fill(0)
    for (let x = 660; x < 880; x++) t.data[400 * t.width + x] = 1
    t.carve(756, 400, 6)
    t.carve(779, 400, 6)
    expect(t.solid(768, 400)).toBe(false)
    expect(t.solid(720, 400)).toBe(true)
    expect(t.solid(822, 400)).toBe(true)
    t.carve(768, 180, 50)
    expect(t.revision).toBe(2)
  })
})

describe('material and renderer dirty bounds', () => {
  it('centres a wide, shallow crater with reproducible irregular slopes on level ground', () => {
    const t = new Terrain()
    t.data.fill(0)
    t.data.fill(1, 300 * t.width, 480 * t.width)
    const clone = t.clone()
    const profiles = new Set<string>()
    // At radius 52 the last cleared soil pixels are at ±65 and depth 31.
    expect(CRATER_WIDTH_SCALE).toBe(1.25)
    expect(CRATER_DEPTH_SCALE).toBe(0.6)
    for (const x of [600, 785, 1135, 1519]) {
      t.carve(x, 300, 52)
      clone.carve(x, 300, 52)
      const depths = Array.from({ length: 133 }, (_, i) => t.surface(x + i - 66, 300) - 300)
      profiles.add(depths.join(','))
      expect(depths.slice(0, 2)).toEqual([0, 1])
      expect(depths.slice(-2)).toEqual([1, 0])
      expect(depths[66]).toBe(32)
      expect(Math.max(...depths)).toBe(depths[66])
      expect(depths.some((v, i) => Math.abs(v - depths[132 - i]) >= 3)).toBe(true)
      for (let i = 1; i < depths.length; i++) {
        expect(Math.abs(depths[i] - depths[i - 1])).toBeLessThanOrEqual(4)
      }
    }
    expect(profiles.size).toBe(4)
    const revision = t.revision
    t.carve(785, 300, 52)
    expect(t.revision).toBe(revision)
    expect(t.data.every((v, i) => v === clone.data[i])).toBe(true)
  })

  it('cuts loose turf farther than dense stone at equal power', () => {
    const t = new Terrain()
    t.carve(785, 446, 22)
    t.carve(785, 526, 22)
    expect(ROCK_SCALE).toBe(0.84)
    expect(t.solid(810, 446)).toBe(false)
    expect(t.solid(810, 526)).toBe(true)
    expect(t.solid(800, 526)).toBe(false)
    const rev = t.revision
    t.carve(785, 446, 22)
    expect(t.revision).toBe(rev)
  })

  it('keeps the nominal width and centre at fractional landings in both materials', () => {
    const t = new Terrain()
    const x = 762.35,
      y = 300
    for (const [material, scale] of [
      [1, 1],
      [2, ROCK_SCALE],
    ]) {
      t.data.fill(material, y * t.width, (y + 100) * t.width)
      t.carve(x, y, MAIL.crater)
      const half = MAIL.crater * CRATER_WIDTH_SCALE * scale
      const row = t.data.subarray(y * t.width, (y + 1) * t.width)
      expect(row.indexOf(0)).toBe(Math.ceil(x - half))
      expect(row.lastIndexOf(0)).toBe(Math.floor(x + half))
      const floor = t.surface(x, y)
      expect(floor).toBe(y + Math.floor(MAIL.crater * CRATER_DEPTH_SCALE * scale) + 1)
      for (let col = Math.ceil(x - half); col <= Math.floor(x + half); col++) {
        expect(t.surface(col, y)).toBeLessThanOrEqual(floor)
      }
    }
  })

  it('predicts clearance against the exact column cut without mutating the map', () => {
    const t = new Terrain()
    t.data.fill(1, 300 * t.width, 313 * t.width)
    t.data.fill(2, 313 * t.width, 430 * t.width)
    const actual = t.clone()
    const args = [801.75, 304.5, 52] as const
    actual.carve(...args)
    for (let x = 730; x <= 870; x++) {
      const firstSolid = actual.surface(x, 300)
      // Half-open row interval. The fractional column resolves to the same
      // pixel sampled by solid() and surface().
      if (firstSolid > 300) expect(t.wouldClearColumn(...args, x + 0.85, 300, firstSolid)).toBe(true)
      expect(t.wouldClearColumn(...args, x + 0.85, 300, firstSolid + 1)).toBe(false)
      expect(t.surface(x, 300)).toBe(300)
    }
    expect(t.wouldClearColumn(...args, 802, 300, 300)).toBe(false)
    expect(t.wouldClearColumn(...args, 802, 290, 301)).toBe(false)
    expect(t.revision).toBe(0)
    expect(t.changedAt.some(Boolean)).toBe(false)
  })

  it('invalidates every changed slice, including attachments at seams', () => {
    const t = new Terrain()
    for (const x of [768, 1536, 1064, 1245, 1291]) {
      const before = t.data.slice()
      t.carve(x, t.surface(x), 46)
      let changes = 0
      for (let i = 0; i < t.data.length; i++) {
        if (t.data[i] === before[i]) continue
        changes++
        if (t.data[i] || t.changedAt[i % t.width] !== t.revision)
          throw new Error('Untracked deformation at ' + i)
      }
      expect(changes).toBeGreaterThan(0)
    }
  })
})
