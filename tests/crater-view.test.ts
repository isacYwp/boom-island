import { expect, it } from 'vitest'
import { CRATER_OPEN_TIME, openingStrips, Strips } from '../src/render/terrain-view'
import type { Effect } from '../src/core/contracts'

function cut(x: number, age = 0): Effect {
  return { x, y: 300, id: 1, age, value: 40, kind: 'crater' }
}

function opening(...hits: Effect[]) {
  const strips = new Strips(300, 600)
  for (const x of [25, 50, 75, 100, 125, 150, 175]) {
    strips.add(x, 300, 330, -14, -14)
    strips.add(x, 500, 540, -14, -14)
  }
  const g = strips.build()
  const show = openingStrips(g, hits)
  // Return the columns still covered by the original surface.
  return (elapsed: number) => {
    const visible = show(elapsed)
    const { start, count } = g.drawRange
    expect(visible).toBe(count > 0)
    const columns: number[] = []
    for (let i = start; i < start + count; i += 6) {
      const vertex = g.getIndex()!.getX(i + 2)
      expect(g.getAttribute('position').getY(vertex)).toBe(-300)
      columns.push(g.getAttribute('position').getX(vertex))
    }
    return columns.sort((a, b) => a - b)
  }
}

it('坑口从命中列向两侧展开，较低的浮岛不被覆盖', () => {
  const covered = opening(cut(100.5))
  expect(covered(0)).toEqual([50, 75, 125, 150])
  expect(covered(CRATER_OPEN_TIME / 2)).toEqual([50, 150])
  expect(covered(CRATER_OPEN_TIME)).toEqual([])
})

it('同帧多枚弹以最先抵达的冲击波为准，低帧率不重复播放已完成的部分', () => {
  const a = cut(100.5, CRATER_OPEN_TIME / 2)
  const b = cut(150.5)
  expect(opening(a, b)(0)).toEqual([50, 175])
  expect(opening(b, a)(0)).toEqual([50, 175])
  expect(opening(cut(100.5, CRATER_OPEN_TIME))(0)).toEqual([])
})
