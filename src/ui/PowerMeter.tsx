import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { clamp } from '../core/ballistics'

type Props = { power: number; last: number | null; charging: boolean }

// Local to one match. An anchor never feeds a force or a release event to the simulation.
export function PowerMeter({ power, last, charging }: Props) {
  const [anchor, setAnchor] = useState<number | null>(null)
  const gesture = useRef<{ id: number; start: number; previous: number | null; moved: boolean } | null>(null)
  const valueAt = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return clamp(Math.round(((e.clientX - rect.left) * 100) / rect.width), 0, 100)
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current || e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { id: e.pointerId, start: e.clientX, previous: anchor, moved: false }
    setAnchor(valueAt(e))
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (g?.id !== e.pointerId) return
    if (Math.abs(e.clientX - g.start) > 3) g.moved = true
    if (g.moved) setAnchor(valueAt(e))
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current
    if (g?.id !== e.pointerId) return
    gesture.current = null
    const next = valueAt(e)
    if (e.type !== 'pointerup') setAnchor(g.previous)
    else if (
      g.previous !== null &&
      !g.moved &&
      Math.abs(next - g.previous) <= (e.pointerType === 'touch' ? 1 : 0)
    )
      setAnchor(null)
    else setAnchor(next)
  }
  function keys(e: KeyboardEvent<HTMLDivElement>) {
    const at = anchor ?? Math.round(last ?? 50)
    switch (e.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        setAnchor(Math.max(0, at - 1))
        break
      case 'ArrowRight':
      case 'ArrowUp':
        setAnchor(Math.min(100, at + 1))
        break
      case 'Home':
        setAnchor(0)
        break
      case 'End':
        setAnchor(100)
        break
      case 'Enter':
        setAnchor(anchor === null ? at : null)
        break
      case 'Delete':
      case 'Backspace':
        setAnchor(null)
        break
      default:
        return
    }
    e.preventDefault()
    e.stopPropagation()
  }
  const aligned = charging && anchor !== null && Math.abs(power - anchor) < 1.5
  const same = last !== null && anchor === Math.round(last)
  return (
    <div className={'force' + (aligned ? ' aligned' : '')}>
      <b>{power.toFixed(0)}</b>
      <div
        className="ruler"
        role="slider"
        tabIndex={0}
        aria-label="力度锚点"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={anchor ?? 0}
        aria-valuetext={
          (anchor === null ? '未标记' : '目标力度 ' + anchor) +
          (last === null ? '' : '，上回合力度 ' + Math.round(last))
        }
        title="点击设置参考力度，拖动微调，再点同一位置清除"
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={keys}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="ticks">
          {Array.from({ length: 11 }, (_, i) => (
            <span key={i} style={{ left: i * 10 + '%' }}>
              {i * 10}
            </span>
          ))}
        </div>
        <div className="meter">
          <div className="fill" style={{ width: power + '%' }} />
        </div>
        {last !== null && <span className="previous-power" style={{ left: last + '%' }} />}
        {anchor !== null && (
          <span className={'power-anchor' + (same ? ' coincident' : '')} style={{ left: anchor + '%' }} />
        )}
      </div>
    </div>
  )
}
