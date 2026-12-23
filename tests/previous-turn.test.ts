import { expect, it } from 'vitest'
import { Battle } from '../src/core/battle'
import { STEP } from '../src/core/ballistics'

function arena() {
  const b = new Battle({ first: 0, seed: 103, fixedSpawns: true, name: '试射', gender: 'female' })
  b.update(2)
  return b
}

function nextAim(b: Battle) {
  const turn = b.turn
  for (let i = 0; i < 2400 && b.turn === turn; i++) b.update(STEP)
  expect(b.turn).toBe(turn + 1)
  expect(b.phase).toBe('aim')
}

it('记录松手当时的风、实际仰角和回退力度，敌方出手和新对局各自独立', () => {
  const b = arena()
  const [me, ai] = b.players
  expect(me.previousTurn).toBeNull()
  b.wind = 1.1
  me.slope = 12.5
  b.beginCharge()
  b.update(4.2)
  expect(b.returning).toBe(true)
  expect(me.previousTurn).toBeNull()
  b.wind = -2.3
  b.release()
  const shot = { wind: -2.3, angle: 57.5, power: me.power }
  expect(shot.power).toBeCloseTo(60)
  expect(me.previousTurn).toEqual(shot)
  nextAim(b)
  expect(ai.previousTurn).toBeNull()
  b.wind = 1.6
  nextAim(b)
  expect(ai.previousTurn).toEqual({ wind: 1.6, angle: ai.lastAngle, power: ai.lastPower })
  expect(me.previousTurn).toEqual(shot)
  expect(arena().players.map((p) => p.previousTurn)).toEqual([null, null])
})

it('飞机保留无风时的实际起飞角与力度，恢复武器和重放不改变记录', () => {
  const b = arena()
  b.wind = 0
  expect(b.select('plane')).toBe(true)
  b.beginCharge()
  b.update(1.05)
  b.release()
  const takeoff = b.players[0].previousTurn
  expect(takeoff).toEqual({ wind: 0, angle: 65, power: expect.closeTo(35) })
  nextAim(b)
  expect(b.players[0].angle).toBe(45)
  expect(b.players[0].previousTurn).toEqual(takeoff)
  b.wind = 3.1
  expect(b.repeat()).toBe(true)
  expect(b.players[0].previousTurn).toEqual(takeoff)
})

it.each(['跳过', '超时', '回退归零', '中断'])('%s 后只显示本次风力，不借用更早的角度和力度', (action) => {
  const b = arena()
  const p = b.players[0]
  b.beginCharge()
  b.update(1.5)
  b.release()
  nextAim(b)
  nextAim(b)
  const { lastAngle, lastPower } = p
  b.wind = -1.7
  if (action === '跳过') b.skip()
  else if (action === '超时') b.update(20)
  else {
    b.beginCharge()
    if (action === '回退归零') b.update(6)
    else b.interruptCharge()
  }
  expect(p.previousTurn).toEqual({ wind: -1.7, angle: null, power: null })
  expect(p).toMatchObject({ lastAngle, lastPower })
})
