import { describe, test, expect } from 'vitest'
import { WEAPONS, MAIL, validity, weaponById } from '../src/core/weapons'
describe('武器配置', () => {
  test('标识、属性范围与永久有效期', () => {
    expect(new Set(WEAPONS.map((w) => w.id)).size).toBe(3)
    for (const w of WEAPONS) {
      expect(w.price).toBe(0)
      expect(w.playable).toBe(true)
      expect(weaponById(w.id)).toBe(w)
      expect(validity(w, 0)).toBe('永久有效')
      expect(validity(w, Date.UTC(2100, 0, 1))).toBe('永久有效')
      expect(w.minAngle).toBeLessThan(w.maxAngle)
      expect(w.crit).toBeLessThanOrEqual(w.critCap)
      expect(Math.min(w.attack, w.blast, w.crater, w.speed, w.gravity)).toBeGreaterThan(0)
    }
    expect(MAIL.pellets).toBe(6)
    expect(weaponById()).toBe(MAIL)
    expect(weaponById('unknown')).toBe(MAIL)
  })
  test('有效期左闭右开，与开发阶段独立', () => {
    const w = { startsAt: 10, expiresAt: 20 }
    expect([9, 10, 19, 20].map((t) => validity(w, t))).toEqual(['未生效', '有效', '有效', '已过期'])
  })
})
