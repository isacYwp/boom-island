import { useEffect, useRef, type ReactNode } from 'react'
import { Icon, ItemIcon } from './icons'
import { WingSeal } from './Insignia'
import { PLANE_LIMITS } from '../core/ballistics'
import { COST } from '../core/ordnance'
import type { Item } from '../core/contracts'
export function Overlay({
  heading,
  children,
  close,
  wide = false,
  emblem = 'book',
  variant = '',
}: {
  heading: string
  children: ReactNode
  close?: () => void
  wide?: boolean
  emblem?: Parameters<typeof Icon>[0]['name']
  variant?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-label={heading}
      className={'panel ' + variant + (wide ? ' wide' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close?.()
      }}
    >
      <div>
        <header>
          <WingSeal name={emblem} />
          <h2>{heading}</h2>
          {close && (
            <button className="close" aria-label="关闭" onClick={close}>
              <Icon name="close" />
            </button>
          )}
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Rules({ close, ultimate }: { close: () => void; ultimate: string }) {
  const tips: [Item, string][] = [
    ['boost', '增伤 50%'],
    ['extra', '追加一发'],
    ['split', '三向齐射'],
    ['plane', '飞行 ' + PLANE_LIMITS.minAngle + '°–' + PLANE_LIMITS.maxAngle + '°'],
    ['med', '立即回复 10%'],
    ['ult', ultimate],
  ]
  return (
    <Overlay heading="操作说明" emblem="compass" close={close} wide>
      <div className="instructions">
        <ol>
          <li>
            <b>移动</b>　轻点左右转身，连点小步走，长按连续走。上下调角，拖动战场或点小地图查看，按 F 归位。
          </li>
          <li>
            <b>开炮</b>　长按空格或蓄力键，松开发射。到 100 后力度回退，退到 0
            就取消并结束回合。倒计时不会打断蓄力。
          </li>
          <li>
            <b>瞄准</b>
            　顶部对比两回合风况，左下看上回合角度，金线标记上回合力度。点力度尺设蓝色锚点，拖动微调，再点清除。
          </li>
          <li>
            <b>搭配</b>
            　蓄力时可选强化（1～3）或必杀（R），点已选项撤销。医疗包（H）能配必杀。要飞出坑，先选飞机（4）再蓄力。
          </li>
          <li>
            <b>回合</b>　瞄准时按 P
            或点「跳过回合」。拾取或打中空投可获医疗包。击败对手或令其坠出地图即可获胜。
          </li>
        </ol>
        <div className="legend">
          {tips.map(([key, t]) => (
            <div key={key}>
              <ItemIcon item={key} />
              <strong>{t}</strong>
              <span>{key === 'ult' ? '满怒' : COST[key] + ' 体力'}</span>
            </div>
          ))}
        </div>
      </div>
      <button className="gold center" onClick={close}>
        知道了
      </button>
    </Overlay>
  )
}
