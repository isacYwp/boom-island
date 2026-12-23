import { expect, it } from 'vitest'
import { chooseShot } from '../src/core/aim-ai'
import { Battle } from '../src/core/battle'
import { MAX_HP, WEAPONS, type WeaponId } from '../src/core/weapons'

function match(weaponId: WeaponId, seed: number, first: 0 | 1) {
  return new Battle({ name: '测试', gender: 'female', weaponId, seed, first })
}

it('开局普通试射有命中也有偏差，先手和后手都不会开局连招', () => {
  let hits = 0
  let shots = 0
  for (const weapon of WEAPONS) {
    for (let i = 0; i < 20; ++i) {
      // Mix the high bits too, since nearby seeds have similar opening wind.
      const first = i % 2 === 0 ? 0 : 1
      const b = match(weapon.id, Math.imul(i + 87, 0x9e3779b9) >>> 0, first)
      const botTurn = first === 1 ? 1 : 2
      for (let step = 0; step < 100 && b.turn <= botTurn; ++step) {
        if (b.active === 0 && b.phase === 'aim') b.skip()
        if (b.active === 1 && b.phase === 'charge') expect(b.selected).toEqual([])
        b.update(0.2)
      }
      expect(b.turn).toBe(botTurn + 1)
      expect(b.players[1].lastPower).toBeGreaterThan(0)
      expect(b.players[1].hp).toBe(MAX_HP)
      shots++
      if (b.players[0].hp < MAX_HP) hits++
    }
  }
  expect(hits / shots).toBeGreaterThan(0.2)
  expect(hits / shots).toBeLessThan(0.6)
})

it('普通对攻偶尔使用单件强化，使用医疗包时不再附加连招', () => {
  const b = match('mail', 23, 1)
  b.turn = 7
  expect(chooseShot(b, () => 0.1).items).toEqual(['extra'])
  expect(chooseShot(b, () => 0.9).items).toEqual([])
  Object.assign(b.players[1], { hp: 500, meds: 1 })
  expect(chooseShot(b, () => 0.1).items).toEqual(['med'])
})

it.each(WEAPONS)('$name 持续跳过时仍能正常决出胜负', (weapon) => {
  const b = match(weapon.id, 3689922172, 1)
  for (let step = 0; step < 2000 && b.phase !== 'end' && b.turn < 80; ++step) {
    if (b.active === 0 && b.phase === 'aim') b.skip()
    b.update(0.25)
  }
  expect(b.winner).toBe(1)
})
