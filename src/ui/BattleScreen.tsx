import { useState, useReducer, useRef, useEffect, useCallback, lazy, Suspense } from 'react'
import type { PointerEvent as ReactPointer, MouseEvent as ReactMouse } from 'react'
import { Battle } from '../core/battle'
import type { BattleOptions, Item, Player } from '../core/contracts'
import { MAX_HP } from '../core/weapons'
import { COST, INVENTORY_SIZE } from '../core/ordnance'
import { DrawLots, Report } from './MatchCards'
import { Windsock } from './Insignia'
import { Playfield } from './playfield'
import { PowerMeter } from './PowerMeter'
import { Icon, ItemIcon, Portrait, UltimateFlames, itemName, desc } from './icons'
import { Rules, Overlay } from './overlays'
import { playSound, readPreference, savePreference } from './audio'
import './battle.css'

const DebugPanel = import.meta.env.DEV ? lazy(() => import('./Debug')) : null

const fixed: Item[] = ['boost', 'extra', 'split', 'plane']
type Props = {
  options: BattleOptions
  sound: boolean
  toggleSound: () => void
  leave: () => void
  replay: () => void
}
type Mode = 'pause' | 'rules' | 'pause-rules' | null
function Identity({ p, ai }: { p: Player; ai?: boolean }) {
  return (
    <div className={'identity' + (ai ? ' ai' : '')}>
      <Portrait gender={p.gender} />
      <div className="hp">
        <div>
          <strong>{p.name}</strong>
          <i>{ai ? 'AI' : '我'}</i>
        </div>
        <div className="life">
          <div className="delayed" style={{ width: (p.hp / MAX_HP) * 100 + '%' }} />
          <span style={{ width: (p.hp / MAX_HP) * 100 + '%' }} />
          <b>
            {Math.ceil(p.hp)} / {MAX_HP}
          </b>
        </div>
        <div className="rage">
          <span style={{ width: p.rage + '%' }} />
        </div>
      </div>
    </div>
  )
}
function AimDial({
  degrees,
  direction,
  previous,
  min,
  max,
  plane,
}: {
  degrees: number
  direction: number
  previous: number | null
  min: number
  max: number
  plane: boolean
}) {
  const arc = (a: number) =>
    [56 + Math.cos((a * Math.PI) / 180) * 34, 63 - Math.sin((a * Math.PI) / 180) * 34].join(' ')
  return (
    <div className={'dial' + (plane ? ' pilot' : '')}>
      <svg viewBox="0 0 112 92" strokeLinecap="round">
        <g transform={direction === -1 ? 'translate(112,0) scale(-1,1)' : undefined}>
          <path d="M8 63a48 48 0 0 1 96 0Z" fill="#643018" stroke="#4a271d" strokeWidth="4" />
          <path d="M9 63a47 47 0 0 1 94 0Z" fill="#19394b" stroke="#ffcf77" strokeWidth="3" />
          <path d="M14 62a42 42 0 0 1 84 0Z" fill="#092637" stroke="#588495" strokeWidth="1" />
          <path
            d={'M56 63L' + arc(min) + 'A34 34 0 0 0 ' + arc(max) + 'Z'}
            fill={plane ? '#4ebad6' : '#f49036'}
            opacity=".3"
          />
          <path
            d={'M' + arc(min) + 'A34 34 0 0 0 ' + arc(max)}
            fill="none"
            stroke={plane ? '#5af2ff' : '#ffc856'}
            strokeWidth="3"
          />
          {Array.from({ length: 19 }, (_, i) => (
            <path
              stroke="#fdd99b"
              strokeWidth={i % 3 ? 1.25 : 2}
              key={i}
              d={'M96 63h' + (i % 3 ? -3 : -7)}
              transform={'rotate(' + -i * 10 + ' 56 63)'}
            />
          ))}
          {previous !== null && (
            <path
              d="M61 63H98"
              stroke="#87faff"
              strokeWidth="2"
              strokeDasharray="3 4"
              transform={'rotate(' + -previous + ' 56 63)'}
            />
          )}
          <path
            d="M56 66L97 63 56 60Z"
            fill="#ff8f32"
            stroke="#fff2b6"
            transform={'rotate(' + -degrees + ' 56 63)'}
          />
          <circle cx="56" cy="63" r="5" fill="#e87931" stroke="#ffdb80" strokeWidth={2} />
        </g>
        <rect x="30" y="68" width="52" height="24" rx="10" fill="#0a2231" stroke="#d29543" />
        <text fontWeight={900} fill="#ffedba" y={86.5} x={56} fontSize={18} textAnchor="middle">
          {Math.round(degrees)}°
        </text>
      </svg>
    </div>
  )
}
const moves = {
  ArrowLeft: ['move', -1],
  ArrowRight: ['move', 1],
  ArrowUp: ['rotate', 1],
  ArrowDown: ['rotate', -1],
  KeyW: ['rotate', 1],
  KeyS: ['rotate', -1],
  KeyA: ['move', -1],
  KeyD: ['move', 1],
} as const
type Direction = keyof typeof moves
const MAX_FRAME_SECONDS = 0.18
const pressLabel = ['左移', '右移', '抬高角度', '降低角度']

// A second finger may never generate "click" while the first holds the fire button.
// Commit at press time and only use click for keyboard or assistive activation.
function activation(action: () => void) {
  return {
    onPointerDown(e: ReactPointer<HTMLButtonElement>) {
      if (e.button !== 0) return
      e.preventDefault()
      action()
    },
    onClick(e: ReactMouse<HTMLButtonElement>) {
      if (e.detail === 0) action()
    },
  }
}

export default function BattleScreen({ options, sound, toggleSound, leave, replay }: Props) {
  const [b] = useState(() => {
    const [a, b] = readPreference('lastSpawns', '').split(',').map(Number)
    const remembered = options.seed == null && Number.isFinite(a + b)
    return new Battle({
      ...options,
      previousSpawns: options.previousSpawns ?? (remembered ? [a, b] : undefined),
    })
  })
  useEffect(() => savePreference('lastSpawns', b.spawns.join(',')), [b])
  const [, redraw] = useReducer((s: number) => s + 1, 0)
  const [mode, setMode] = useState<Mode>(null)
  const [debug, setDebug] = useState(false)
  const [problem, setProblem] = useState(false)
  const gl = useRef<HTMLCanvasElement>(null),
    deck = useRef<HTMLDivElement>(null),
    marks = useRef<HTMLCanvasElement>(null),
    mini = useRef<HTMLCanvasElement>(null)
  const view = useRef<Playfield | null>(null)
  const lastTick = useRef(0)
  const setDirection = useCallback(
    (dir: Direction, pressed: boolean) => {
      const [action, sign] = moves[dir]
      if (action === 'rotate') return b.rotate(pressed ? sign : 0)
      if (!pressed && b.players[0].facing !== sign) return
      const elapsed = Math.max(0, (performance.now() - lastTick.current) / 1000)
      b.move(pressed ? sign : 0, Math.min(elapsed, MAX_FRAME_SECONDS))
      if (pressed) view.current?.recenter()
    },
    [b],
  )
  const paused = useRef(false),
    lastSound = useRef(sound)
  lastSound.current = sound
  const input = useRef<number | 'space' | null>(null)
  const pan = useRef<{ id: number; x: number; y: number; startX: number; startY: number } | null>(null)
  const changeMode = useCallback(
    (next: Mode) => {
      paused.current = next !== null
      if (next) {
        b.stopInput()
        if (input.current !== null) b.interruptCharge()
        input.current = null
      }
      setMode(next)
    },
    [b],
  )
  const skipTurn = useCallback(() => {
    if (paused.current || b.active !== 0 || b.phase !== 'aim') return
    b.skip()
    if (lastSound.current) playSound('pass')
    redraw()
  }, [b])
  const choose = useCallback(
    (item: Item) => {
      if (paused.current) return
      const ok = b.select(item)
      if (lastSound.current)
        playSound(
          !ok
            ? 'blocked'
            : item === 'med'
              ? 'pickup'
              : item === 'ult'
                ? 'ready'
                : item === 'plane'
                  ? 'fly'
                  : 'tap',
        )
      redraw()
    },
    [b],
  )
  const hold = useCallback(
    (id: 'space' | number) => {
      if (input.current !== null || paused.current || b.active !== 0 || b.phase !== 'aim') return
      view.current?.recenter()
      b.beginCharge()
      if ((b as Battle).phase === 'charge') input.current = id
      redraw()
    },
    [b],
  )
  const release = useCallback(
    (id: 'space' | number, cancel = false) => {
      if (input.current !== id) return
      input.current = null
      if (cancel) b.interruptCharge()
      else b.release()
      redraw()
    },
    [b],
  )
  useEffect(() => {
    let v: Playfield
    try {
      v = new Playfield(gl.current!, marks.current!, mini.current!, deck.current!)
      view.current = v
    } catch (error) {
      console.error(error)
      setProblem(true)
      return
    }
    lastTick.current = performance.now()
    let frame = 0,
      uiTime = 0
    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(MAX_FRAME_SECONDS, (now - lastTick.current) / 1000))
      lastTick.current = now
      if (!paused.current) {
        v.sound = lastSound.current
        b.update(dt)
        v.draw(b, dt)
        if (b.phase !== 'charge') input.current = null
        if (now - uiTime >= 30 || b.phase === 'charge') {
          redraw()
          uiTime = now
        }
      }
      if (b.phase !== 'end') frame = requestAnimationFrame(loop)
      else redraw()
    }
    frame = requestAnimationFrame(loop)
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !paused.current && b.phase !== 'end') {
        e.preventDefault()
        changeMode('pause')
        return
      }
      if (paused.current || b.phase === 'end' || e.altKey || e.metaKey || e.ctrlKey) return
      if ((e.code === 'F2' || e.key === 'F2') && import.meta.env.DEV) {
        e.preventDefault()
        if (!e.repeat) setDebug((open) => !open)
        return
      }
      if (e.target instanceof HTMLInputElement) return
      if (e.code in moves) {
        e.preventDefault()
        if (e.repeat) return
        setDirection(e.code as Direction, true)
        return
      }
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) hold('space')
        return
      }
      if (e.repeat) return
      const key = /^Digit([1-4])$/.exec(e.code)
      if (key) choose(fixed[Number(key[1]) - 1])
      if (e.code === 'KeyR') choose('ult')
      if (e.code === 'KeyH') choose('med')
      if (e.code === 'Backspace') {
        e.preventDefault()
        b.undo(b.selected.length - 1)
      }
      if (e.code === 'KeyF') v.recenter()
      if (e.code === 'KeyP') skipTurn()
    }
    const keyup = (e: KeyboardEvent) => {
      if (e.code in moves) setDirection(e.code as Direction, false)
      if (e.code === 'Space') {
        e.preventDefault()
        release('space')
      }
    }
    const blur = () => {
      if (!paused.current && b.phase !== 'end') changeMode('pause')
    }
    const hidden = () => {
      if (document.hidden) blur()
    }
    const lost = (e: Event) => {
      e.preventDefault()
      blur()
      setProblem(true)
    }
    const canvas = gl.current!
    canvas.addEventListener('webglcontextlost', lost)
    document.addEventListener('keydown', keydown)
    document.addEventListener('keyup', keyup)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', lost)
      document.removeEventListener('keydown', keydown)
      document.removeEventListener('keyup', keyup)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hidden)
      v.dispose()
      view.current = null
    }
  }, [b, choose, hold, release, changeMode, skipTurn, setDirection])
  const rps = b.phase === 'rps'
  const me = b.players[0],
    p = rps ? me : b.players[b.active],
    aim = b.phase === 'aim' && !b.active
  const charging = b.phase === 'charge',
    flight = b.phase === 'flight' || b.phase === 'settle'
  const power = charging ? p.power : flight ? (p.previousTurn?.power ?? 0) : 0
  const canUse = aim || (charging && b.active === 0)
  const medReason = b.blockReason('med')
  const ultReason = b.blockReason('ult')
  const ultReady = ultReason === null && !mode
  const ultChosen = canUse && b.selected.includes('ult')
  const phaseLabel = flight
    ? '弹道结算'
    : b.phase === 'rps'
      ? '猜拳定先手'
      : b.active === 1
        ? '对手回合'
        : charging
          ? b.returning
            ? '力度回退'
            : '正在蓄力'
          : '你的回合'
  const pilot = b.selected.includes('plane')
  const aimAngle = rps ? me.angle + me.slope : b.aimAngle
  const limits = b.aimLimits
  const slope = pilot ? 0 : p.slope
  const previous = me.previousTurn
  function mapJump(e: ReactPointer<HTMLCanvasElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    view.current?.centerOn(
      ((e.clientX - box.left) / box.width) * b.terrain.width,
      ((e.clientY - box.top) / box.height) * b.terrain.height,
      b.terrain,
    )
  }
  function pad(dir: Direction, index: number) {
    const stop = () => setDirection(dir, false)
    return (
      <button
        aria-label={pressLabel[index]}
        disabled={!aim}
        key={dir}
        className={'dir dir-' + index}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setDirection(dir, true)
          redraw()
        }}
        onPointerCancel={() => b.stopInput()}
        onPointerUp={stop}
        onLostPointerCapture={stop}
      >
        <Icon name={(['left', 'right', 'up', 'down'] as const)[index]} />
      </button>
    )
  }
  return (
    <div
      className="game"
      data-phase={b.phase}
      data-active={rps ? 'pending' : b.active}
      data-weapon={b.weapon.id}
      data-flying={p.flying}
      data-plane={pilot}
      data-paused={!!mode}
      data-facing={me.facing}
      data-moving={me.walking}
    >
      <div className="world">
        <canvas ref={gl} className="scene" aria-label="风车牧场战场" />
        <canvas ref={marks} className="marks" width={1920} height={1080} aria-hidden="true" />
      </div>
      <div
        className="drag"
        aria-label="拖动战场"
        onPointerDown={(e) => {
          if (view.current && !pan.current && e.button === 0) {
            const camera = view.current.camera
            pan.current = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: camera.x, startY: camera.y }
            e.currentTarget.setPointerCapture(e.pointerId)
          }
        }}
        onPointerMove={(e) => {
          const grab = pan.current
          if (grab?.id !== e.pointerId) return
          const scale = 1280 / e.currentTarget.clientWidth
          view.current?.panTo(
            grab.startX + (grab.x - e.clientX) * scale,
            grab.startY + (grab.y - e.clientY) * scale,
            b.terrain,
          )
        }}
        onLostPointerCapture={(e) => {
          if (e.pointerId === pan.current?.id) pan.current = null
        }}
      />
      <header className="score">
        <Identity p={me} />
        <Identity p={b.players[1]} ai />
      </header>
      <div className="turn-center">
        <div className="wind" title={b.wind === 0 ? '无风' : b.wind < 0 ? '向左吹' : '向右吹'}>
          <Windsock wind={b.wind} />
          <b>{Math.abs(b.wind).toFixed(1)}</b>
        </div>
        <div className={'time' + (b.seconds < 5 && !flight && !rps ? ' urgent' : '')}>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle
              cx="32"
              cy="32"
              r="28"
              pathLength="100"
              strokeDasharray={flight || rps ? '100 100' : b.seconds * 5 + ' 100'}
            />
          </svg>
          {flight || rps ? (
            <Icon name={p.flying ? 'fly' : flight ? 'target' : 'clock'} />
          ) : (
            Math.ceil(b.seconds)
          )}
        </div>
        <div className="turn-no">第 {b.turn} 回合</div>
        {previous && (
          <div className="previous-wind" data-wind={previous.wind}>
            上回合
            {previous.wind === 0 ? (
              <b>无风</b>
            ) : (
              <>
                <strong>{previous.wind < 0 ? '←' : '→'}</strong>
                <b>{Math.abs(previous.wind).toFixed(1)}</b>
              </>
            )}
          </div>
        )}
        <div key={b.turn} className={'turn-state' + (!rps && b.active ? ' bot' : '')}>
          {p.flying ? '载人飞行' : pilot && aim ? '飞行瞄准' : phaseLabel}
        </div>
      </div>
      <div className="control-top">
        <button className="round" aria-label="暂停" title="暂停 (Esc)" onClick={() => changeMode('pause')}>
          <Icon name="pause" />
        </button>
        <button className="round" aria-label="操作说明" title="操作说明" onClick={() => changeMode('rules')}>
          <Icon name="help" />
        </button>
        <button
          className="round"
          aria-label="镜头归位"
          title="镜头归位 (F)"
          onClick={() => view.current?.recenter()}
        >
          <Icon name="focus" />
        </button>
        {DebugPanel && (
          <button
            className="round debug-trigger"
            aria-label="调试台"
            title="调试台 (F2)"
            aria-pressed={debug}
            onClick={() => setDebug((value) => !value)}
          >
            <Icon name="sliders" size={17} />
            调试
          </button>
        )}
      </div>
      <canvas
        className="minimap"
        ref={mini}
        width="432"
        height="144"
        aria-label="小地图定位"
        title="点击或拖动查看各层浮岛，按 F 归位"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          mapJump(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) mapJump(e)
        }}
      />
      {b.message && (
        <div className="message" role="status" key={b.message}>
          {b.message}
        </div>
      )}
      <div className="deck" ref={deck}>
        <div className="joystick">
          <AimDial
            degrees={aimAngle}
            min={limits.minAngle + slope}
            max={limits.maxAngle + slope}
            plane={pilot}
            direction={p.facing}
            previous={canUse ? (previous?.angle ?? null) : null}
          />
          {previous && (
            <div className="angle-history" aria-label="我的上一回合">
              上回合
              {previous.angle === null ? <span>未发射</span> : <b>{Math.round(previous.angle)}°</b>}
            </div>
          )}
          {(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const).map(pad)}
        </div>
        <div className="console">
          <div className="slots">
            <div className="inventory">
              {Array.from({ length: INVENTORY_SIZE }, (_, i) => (
                <button
                  key={i}
                  className={'slot bag' + (i < me.meds ? ' stocked' + (medReason ? ' low' : '') : '')}
                  disabled={!canUse || i >= me.meds}
                  {...activation(() => choose('med'))}
                  title={
                    i < me.meds
                      ? (medReason ?? desc.med + ' · ' + COST.med + ' 体力 (H)')
                      : '空投道具格 ' + (i + 1)
                  }
                  aria-label={i < me.meds ? '使用医疗包' : '空格 ' + (i + 1)}
                >
                  {i < me.meds ? (
                    <>
                      <ItemIcon item="med" />
                      <small>{COST.med}</small>
                    </>
                  ) : (
                    <Icon name="box" />
                  )}
                </button>
              ))}
            </div>
            <div className="tools">
              {fixed.map((it, i) => {
                const reason = b.blockReason(it)
                const n = b.selected.filter((o) => o === it).length
                return (
                  <button
                    disabled={!canUse || (it === 'plane' && !aim)}
                    key={it}
                    className={'slot ' + it + (n ? ' chosen' : '') + (reason ? ' low' : '')}
                    {...activation(() => choose(it))}
                    title={itemName[it] + ' · ' + (reason ?? desc[it])}
                    aria-label={itemName[it]}
                  >
                    <ItemIcon item={it} />
                    <kbd>{i + 1}</kbd>
                    <strong>{it === 'boost' ? '+50%' : it === 'extra' ? '+1' : itemName[it]}</strong>
                    <small>{COST[it]}</small>
                  </button>
                )
              })}
            </div>
            <div className="energy">
              <div>
                <Icon name="bolt" size={16} />
                体力<b>{Math.floor(me.stamina + 1e-6)}</b>
              </div>
              <div className="stamina">
                <i style={{ width: me.stamina + '%' }} />
              </div>
            </div>
            <button
              className={'slot ult' + (ultReady ? ' ready' : ultChosen ? ' chosen' : ' low')}
              disabled={!canUse}
              aria-pressed={ultChosen}
              aria-description={ultReady ? '满怒可用，按 R 选择' : (ultReason ?? undefined)}
              title={b.weapon.ultimate + ' · ' + (ultReason ?? desc.ult) + ' (R)'}
              aria-label="必杀"
              {...activation(() => choose('ult'))}
            >
              {ultReady && <UltimateFlames />}
              <ItemIcon item="ult" />
              <strong>{me.rage >= 100 ? '必杀' : Math.floor(me.rage) + '%'}</strong>
            </button>
          </div>
          <PowerMeter power={power} last={previous?.power ?? null} charging={canUse && charging} />
          <div className="choices">
            {b.selected.map((it, i) => {
              const editable = canUse && (it !== 'plane' || aim)
              return (
                <button
                  disabled={!editable}
                  {...activation(() => {
                    b.undo(i)
                    redraw()
                  })}
                  key={i}
                >
                  <ItemIcon item={it} />
                  {it === 'ult'
                    ? b.weapon.ultimate
                    : it === 'plane'
                      ? '飞机 ' + limits.minAngle + '°～' + limits.maxAngle + '°'
                      : itemName[it]}
                  {editable ? ' ×' : ''}
                </button>
              )
            })}
            {!b.selected.length && aim && <span>轻点转身　连点或长按移动　↑ ↓ 调角　空格蓄力</span>}
            {!b.selected.length && canUse && charging && <span>蓄力中可选强化　松开发射</span>}
          </div>
        </div>
        <div className="launch-area">
          <button
            className="skip"
            aria-label="跳过回合"
            aria-keyshortcuts="P"
            title="跳过回合 (P)"
            disabled={!aim}
            onClick={skipTurn}
          >
            <Icon name="skip" size={17} />
            跳过回合<kbd>P</kbd>
          </button>
          <button
            className="launch"
            aria-label="蓄力发射"
            disabled={!canUse}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              hold(e.pointerId)
            }}
            onPointerUp={(e) => release(e.pointerId)}
            onPointerCancel={(e) => release(e.pointerId, true)}
            onLostPointerCapture={(e) => release(e.pointerId, true)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <b>
              {rps
                ? '准备'
                : b.active
                  ? '等待'
                  : charging
                    ? '松开'
                    : flight
                      ? p.flying
                        ? '飞行'
                        : '结算'
                      : '蓄力'}
            </b>
            <span>
              {rps
                ? '猜拳中'
                : b.active
                  ? '对手行动'
                  : charging
                    ? pilot
                      ? '立即起飞'
                      : '立即发射'
                    : flight
                      ? '请稍候'
                      : pilot
                        ? '载人飞机'
                        : ultChosen
                          ? b.weapon.ultimate
                          : b.weapon.name}
            </span>
          </button>
        </div>
      </div>
      {rps && <DrawLots game={b} elapsed={b.rpsTime} sound={sound && !mode} />}
      {debug && DebugPanel && view.current && (
        <Suspense>
          <DebugPanel game={b} view={view.current} close={() => setDebug(false)} />
        </Suspense>
      )}
      {problem ? (
        <Overlay heading="画面初始化失败">
          <p>请开启浏览器硬件加速，并确认支持 WebGL 2 后重试。</p>
          <button className="gold center" onClick={leave}>
            返回准备
          </button>
        </Overlay>
      ) : b.phase === 'end' ? (
        <Report game={b} leave={leave} replay={replay} />
      ) : mode === 'rules' || mode === 'pause-rules' ? (
        <Rules
          close={() => changeMode(mode === 'pause-rules' ? 'pause' : null)}
          ultimate={b.weapon.ultimate}
        />
      ) : (
        mode === 'pause' && (
          <Overlay heading="对局暂停" emblem="pause" variant="pause-card" close={() => changeMode(null)}>
            <div className="pause-scene">
              <strong>风车牧场</strong>
              <small>
                第 {b.turn} 回合　·　{phaseLabel}
              </small>
            </div>
            <div className="pause">
              <button onClick={toggleSound}>
                <Icon name={sound ? 'sound' : 'mute'} />
                音效{sound ? '已开' : '已关'}
              </button>
              <button onClick={() => changeMode('pause-rules')}>
                <Icon name="help" />
                操作说明
              </button>
              <button onClick={leave}>
                <Icon name="home" />
                退出对局
              </button>
            </div>
            <button className="gold center" onClick={() => changeMode(null)}>
              <Icon name="play" />
              继续对战
            </button>
          </Overlay>
        )
      )}
    </div>
  )
}
