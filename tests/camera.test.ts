import { describe, expect, it } from 'vitest'
import { frameBattle, panBounds, visibleField, VIEW_WIDTH } from '../src/ui/camera'
import { Terrain } from '../src/core/terrain'

const terrain = new Terrain()
const high = { x: 1168, y: terrain.surface(1168) }
const low = { x: 1168, y: terrain.surface(1168, 650) }

describe.each([
  [1366, 768, 122],
  [844, 390, 87],
  [1024, 768, 90],
])('镜头 %i × %i', (w, h, d) => {
  const field = visibleField(w, h, d)
  it('上下拖动与小地图定位可到达可视区域的四边', () => {
    const start = panBounds({ x: -500, y: -500 }, terrain, field)
    const end = panBounds({ x: 4000, y: 3000 }, terrain, field)
    expect(start.x).toBe(0)
    expect(start.y + field.top).toBeCloseTo(0)
    expect(end.x + VIEW_WIDTH).toBe(terrain.width)
    expect(end.y + field.bottom).toBeCloseTo(terrain.height)
  })
  it('上下层高度差过大时，当前角色及脚下地形都在操作栏上方', () => {
    for (const [actor, other] of [
      [low, high],
      [high, low],
    ]) {
      const cam = frameBattle(actor, other, undefined, terrain, field)
      expect(actor.y - cam.y).toBeGreaterThan(field.top + 150)
      expect(actor.y - cam.y).toBeLessThan(field.bottom - 40)
    }
  })
  it('高抛时跟随越过上边界的炮弹，下落时追踪下层落点', () => {
    for (const point of [{ x: 385, y: -230 }, low]) {
      const cam = frameBattle(high, low, point, terrain, field)
      expect(point.y - cam.y).toBeGreaterThan(field.top + 100)
      expect(point.y - cam.y).toBeLessThan(field.bottom - 60)
      expect(point.x - cam.x).toBeGreaterThanOrEqual(0)
      expect(point.x - cam.x).toBeLessThanOrEqual(VIEW_WIDTH)
    }
  })
})
