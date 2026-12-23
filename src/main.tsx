import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Gender, BattleOptions } from './core/contracts'
import { CRATER_DEPTH_SCALE, CRATER_WIDTH_SCALE } from './core/terrain'
import { WEAPONS, validity, weaponById, type Weapon } from './core/weapons'
import { Icon, Portrait, PostMark } from './ui/icons'
import { Breeze, FlightLogo, WingSeal } from './ui/Insignia'
import { readPreference, savePreference, unlockSound, playSound } from './ui/audio'
import { Rules, Overlay } from './ui/overlays'
import './ui/base.css'

const BattleScreen = lazy(() => import('./ui/BattleScreen'))
const url = import.meta.env.BASE_URL
function Catalogue({
  close,
  equipped: w,
  equip,
}: {
  close: () => void
  equipped: Weapon
  equip: (w: Weapon) => void
}) {
  return (
    <Overlay close={close} heading="武器图鉴" wide>
      <div className="catalog">
        <nav>
          {WEAPONS.map((weapon) => (
            <button
              key={weapon.id}
              aria-label={weapon.name}
              aria-pressed={w.id === weapon.id}
              className={w.id === weapon.id ? 'picked' : ''}
              onClick={() => equip(weapon)}
            >
              <span className={'weapon ' + weapon.id} />
              <span>
                {weapon.name}
                <small>{w.id === weapon.id ? '✓ 已装备' : '点击装备'}</small>
              </span>
            </button>
          ))}
        </nav>
        <article key={w.id}>
          <h3>
            {w.name}
            <small>{w.type}</small>
          </h3>
          <div className="ownership">
            <span>价格　{w.price === 0 ? '免费' : w.price}</span>
            <span>有效期　{validity(w, Date.now())}</span>
          </div>
          <div className="stats">
            {[
              ['攻击力', w.attack],
              ['爆炸范围', w.blast],
              ['武器角度', w.minAngle + '°～' + w.maxAngle + '°'],
              ['暴击率', w.crit + '%'],
              ['暴击上限', w.critCap + '%'],
              [
                '坑宽 × 深',
                Math.round(w.crater * 2 * CRATER_WIDTH_SCALE) +
                  ' × ' +
                  Math.round(w.crater * CRATER_DEPTH_SCALE),
              ],
            ].map(([label, value]) => (
              <div key={label}>
                {label}
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="special">
            <h4>
              <Icon name="bolt" size={17} />
              必杀技　{w.ultimate}
            </h4>
            <p>{w.description}</p>
          </div>
          <div className="equip-summary">
            <small>双方使用相同武器</small>
            <button className="gold" onClick={close}>
              完成
            </button>
          </div>
        </article>
      </div>
    </Overlay>
  )
}
function App() {
  const [name, setName] = useState(() => readPreference('name', ''))
  const [gender, setGender] = useState<Gender>(() =>
    readPreference('gender', 'female') === 'male' ? 'male' : 'female',
  )
  const [sound, setSound] = useState(() => readPreference('audio', 'on') === 'on')
  const [weapon, setWeapon] = useState(() => weaponById(readPreference('weapon', 'mail')))
  function equip(next: Weapon) {
    unlockSound()
    setWeapon(next)
    savePreference('weapon', next.id)
    if (sound) playSound('tap')
  }
  const [match, setMatch] = useState(0)
  const [screen, setScreen] = useState<BattleOptions | null>(null)
  const [show, setShow] = useState<'rules' | 'catalog' | null>(null)
  useEffect(() => {
    if (location.protocol !== 'file:') {
      const preload = new Image()
      preload.src = url + 'art/pasture.png'
    }
    const warm = window.setTimeout(() => {
      void import('./ui/BattleScreen')
    }, 1000)
    return () => clearTimeout(warm)
  }, [])
  function toggleSound() {
    unlockSound()
    if (!sound) playSound('pickup')
    setSound(!sound)
    savePreference('audio', sound ? 'off' : 'on')
  }
  function open(panel: 'catalog' | 'rules') {
    unlockSound()
    if (sound) playSound('tap')
    setShow(panel)
  }
  function start() {
    unlockSound()
    if (sound) playSound('turn')
    savePreference('name', name.trim())
    savePreference('gender', gender)
    setScreen({ name: name.trim() || '旅行者', gender, weaponId: weapon.id })
  }
  return (
    <div className="frame">
      {screen ? (
        <Suspense
          fallback={
            <div className="loading">
              <PostMark />
              正在抵达风车牧场…
            </div>
          }
        >
          <BattleScreen
            key={match}
            options={screen}
            replay={() => {
              if (sound) playSound('turn')
              setMatch((n) => n + 1)
            }}
            sound={sound}
            toggleSound={toggleSound}
            leave={() => setScreen(null)}
          />
        </Suspense>
      ) : (
        <div className="home">
          <Breeze />
          <div className="toolbar">
            <button
              className="round"
              title={sound ? '关闭音效' : '开启音效'}
              onClick={toggleSound}
              aria-label={sound ? '关闭音效' : '开启音效'}
            >
              <Icon name={sound ? 'sound' : 'mute'} />
            </button>
            <button className="round" title="操作说明" aria-label="操作说明" onClick={() => open('rules')}>
              <Icon name="help" />
            </button>
          </div>
          <FlightLogo />
          <form
            className="ticket"
            onSubmit={(e) => {
              e.preventDefault()
              start()
            }}
          >
            <div className="ticket-cap">
              <WingSeal name="compass" />
              <h1>对战准备</h1>
              <strong className="badge">1v1 人机</strong>
            </div>
            <div className="ticket-inner">
              <div className="location">
                <Icon name="mark" size={17} /> 风车牧场 <span />
                <Icon name="clock" size={17} />
                每回合 20 秒
              </div>
              <div className="crew">
                {(['female', 'male'] as const).map((g) => (
                  <button
                    aria-label={g === 'male' ? '男角色' : '女角色'}
                    aria-pressed={gender === g}
                    key={g}
                    type="button"
                    className="crew-choice"
                    onClick={() => {
                      unlockSound()
                      setGender(g)
                      if (sound) playSound('tap')
                    }}
                  >
                    <Portrait gender={g} />
                    {gender === g && (
                      <i>
                        <Icon name="check" size={14} />
                      </i>
                    )}
                  </button>
                ))}
                <label className="name">
                  <input
                    name="pilot"
                    aria-label="玩家昵称"
                    autoComplete="off"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={8}
                    placeholder="旅行者"
                  />
                  <Icon name="edit" size={17} />
                </label>
              </div>
              <button className="weapon-row" type="button" onClick={() => open('catalog')}>
                <span key={weapon.id} className={'weapon ' + weapon.id} />
                <span className="weapon-title">
                  <b>{weapon.name}</b>
                  <small>
                    {weapon.type}　·　{validity(weapon, Date.now())}
                  </small>
                </span>
                <span className="switch-weapon">更换</span>
                <Icon name="right" size={17} />
              </button>
              <div className="summary">
                <span>
                  <Icon name="target" />
                  攻击 <b>{weapon.attack}</b>
                </span>
                <span>
                  <Icon name="blast" />
                  范围 <b>{weapon.blast}</b>
                </span>
                <span>
                  <Icon name="bolt" />
                  暴击 <b>{weapon.crit}%</b>
                </span>
              </div>
              <button className="gold start" type="submit">
                <Icon name="fly" size={26} />
                开始对战 <Icon name="right" size={22} />
              </button>
              <button className="book" type="button" onClick={() => open('catalog')}>
                <Icon name="book" size={18} />
                武器图鉴
              </button>
            </div>
            <div className="stripe" />
          </form>
          {show === 'rules' && <Rules close={() => setShow(null)} ultimate={weapon.ultimate} />}
          {show === 'catalog' && <Catalogue close={() => setShow(null)} equipped={weapon} equip={equip} />}
        </div>
      )}
      <aside className="portrait-lock">
        <PostMark />
        <div className="tilt">
          <Icon name="undo" />
        </div>
        请将手机横过来，展开战场
      </aside>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
