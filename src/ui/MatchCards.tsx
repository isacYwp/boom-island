import { useEffect, useRef, type CSSProperties } from 'react'
import type { BattleState } from '../core/contracts'
import { MAX_HP } from '../core/weapons'
import { Portrait, Icon } from './icons'
import { Overlay } from './overlays'
import { ThrowHand } from './Insignia'
import { playSound } from './audio'

const labels = ['石头', '剪刀', '布']
const beatTime = 0.4
const throwTime = 1
const resultTime = throwTime + 0.2
const unit = (value: number) => Math.min(1, Math.max(0, value))

export function DrawLots({ game, elapsed, sound }: { game: BattleState; elapsed: number; sound: boolean }) {
  // Scrub the entire throw with battle time so a pause or a slow frame never skips the reveal.
  const beat = Math.min(2, Math.floor((elapsed - throwTime) / beatTime + 2))
  const thrown = elapsed >= throwTime
  const result = elapsed >= resultTime
  const heard = useRef(-1)
  useEffect(() => {
    if (beat <= heard.current) return
    heard.current = beat
    if (sound) playSound(beat === 2 ? 'throw' : 'knock')
  }, [beat, sound])
  const motion = {
    '--enter': (1 - unit(elapsed / 0.26)) ** 3,
    '--lift': thrown ? 0 : Math.sin((Math.PI * (elapsed - throwTime)) / beatTime) ** 2,
    '--punch': Math.sin(Math.PI * unit((elapsed - throwTime) / 0.24)),
    '--reward': Math.sin(Math.PI * unit((elapsed - resultTime) / 0.32)),
    '--rays': unit((elapsed - resultTime) / 0.6),
  } as CSSProperties
  return (
    <div className="guess" style={motion} role="status" aria-atomic="true">
      <div className={thrown ? 'duel thrown' : 'duel'}>
        {game.rps.map((hand, i) => (
          <div className={result && game.active === i ? 'hand-win' : ''} key={i}>
            {result && game.active === i && <Icon name="crown" />}
            <span>{i === 0 ? '我方' : '对手'}</span>
            <ThrowHand value={thrown ? hand : 0} />
            {result && <strong>{labels[hand]}</strong>}
          </div>
        ))}
        <i>VS</i>
      </div>
      <div className={result ? 'first' : 'chant'}>
        {result ? (
          <>
            <Icon name="star" />
            {game.active ? '对手先手' : '我方先手'}
            <Icon name="star" />
          </>
        ) : (
          labels.map((name, i) => (
            <span className={i === beat ? 'beat' : ''} key={name}>
              {name}
            </span>
          ))
        )}
      </div>
    </div>
  )
}

export function Report({
  game,
  leave,
  replay,
}: {
  game: BattleState
  leave: () => void
  replay: () => void
}) {
  const win = game.winner === 0
  const draw = game.winner === 'draw'
  return (
    <Overlay
      variant={'report ' + (win ? 'victory' : draw ? 'draw' : 'defeat')}
      heading={win ? '对战胜利' : draw ? '双方平局' : '惜败一局'}
      emblem={win ? 'crown' : draw ? 'flag' : 'compass'}
    >
      <div className="endstats">
        <b>风车牧场　·　第 {game.turn} 回合</b>
        <div className="report-players">
          {game.players.map((pl, i) => (
            <div key={i} className={game.winner === i ? 'winner' : ''}>
              <div className="winner-frame">
                {game.winner === i && <Icon name="crown" />}
                <Portrait gender={pl.gender} />
              </div>
              <span>{i === 0 ? '我方' : '对手'}</span>
              <strong>{pl.name}</strong>
              <div className="left-hp">
                <i style={{ width: (pl.hp / MAX_HP) * 100 + '%' }} />
              </div>
              <small>{Math.ceil(pl.hp)} HP</small>
            </div>
          ))}
          <i>VS</i>
        </div>
      </div>
      <div className="report-actions">
        <button className="center secondary" onClick={leave}>
          <Icon name="home" />
          返回准备
        </button>
        <button className="gold" onClick={replay}>
          <Icon name="undo" />
          再来一局
        </button>
      </div>
    </Overlay>
  )
}
