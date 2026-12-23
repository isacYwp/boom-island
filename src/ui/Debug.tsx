import './debug.css'
import type { Battle } from '../core/battle'
import type { Playfield } from './playfield'
import { Icon } from './icons'

export default function Debug({ game, view, close }: { game: Battle; view: Playfield; close: () => void }) {
  const d = game.debug
  const sliders = [
    ['minAngle', '最小角度', 0, d.maxAngle - 1, 1],
    ['maxAngle', '最大角度', d.minAngle + 1, 90, 1],
    ['gravity', '重力', 200, 620, 5],
    ['speed', '初速', 600, 1200, 5],
    ['crater', '弹坑基数', 18, 125, 1],
    ['chargeTime', '蓄满秒数', 0.5, 5, 0.1],
  ] as const
  function exportConfig() {
    const blob = new Blob(
      [JSON.stringify({ version: 1, weaponId: game.weapon.id, ...d, wind: game.wind }, null, 2)],
      {
        type: 'application/json',
      },
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'boom-island-test.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <aside className="debug">
      <button onClick={close} aria-label="关闭调试">
        <Icon name="close" size={16} />
      </button>
      <b>调试台 · F2　{game.weapon.name}</b>
      {sliders.map(([k, label, min, max, step]) => (
        <label key={k}>
          {label}
          <input
            type="range"
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={d[k]}
            onChange={(e) => {
              const value = e.target.valueAsNumber
              if (k === 'minAngle' || k === 'maxAngle') game.tuneWeaponAngle(k, value)
              else d[k] = value
            }}
          />
          {d[k]}
          {k === 'minAngle' || k === 'maxAngle' ? '°' : ''}
        </label>
      ))}
      <label>
        风力
        <input
          type="range"
          min={-5.5}
          max={5.5}
          step={0.1}
          value={game.wind}
          onChange={(e) => (game.wind = Number(e.target.value))}
        />
        {game.wind}
      </label>
      <div>
        {(
          [
            ['windLock', '锁风'],
            ['infinite', '无限体力'],
            ['pauseAI', '暂停 AI'],
          ] as const
        ).map(([k, l]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={d[k]}
              onChange={() => {
                d[k] = !d[k]
              }}
            />
            {l}
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={view.trajectory}
            onChange={() => (view.trajectory = !view.trajectory)}
          />
          完整轨迹
        </label>
        <label>
          <input
            type="checkbox"
            checked={view.collision}
            onChange={() => (view.collision = !view.collision)}
          />
          碰撞区域
        </label>
      </div>
      <div>
        <button onClick={() => game.resetTerrain()}>重置地形</button>
        <button onClick={() => game.repeat()}>重复上一炮</button>
        <button
          onClick={() => {
            game.players[0].rage = 100
          }}
        >
          满怒
        </button>
        <button
          onClick={() => {
            game.players[0].meds = 3
          }}
        >
          补给
        </button>
        <button onClick={exportConfig}>导出配置</button>
      </div>
    </aside>
  )
}
