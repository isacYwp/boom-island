import type { Gender, Item } from '../core/contracts'
import type { ReactNode } from 'react'

const lines = {
  star: 'M12 1.5l3.1 6.8 7.4 1-5.4 5.1 1.4 7.3-6.5-3.6-6.5 3.6 1.4-7.3-5.4-5.1 7.4-1z',
  target: 'M2 12h5m10 0h5M12 2v5m0 10v5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0m7.8 0h.4',
  blast: 'm10 7 2-6 3 6 6-3-3 7 5 3-7 1 1 7-6-5-6 4 2-6-6-3 6-2-2-6z',
  clock: 'M3 13a9 9 0 1 1 18 0 9 9 0 1 1-18 0M12 7v6l4 2M10 1h4',
  crown: 'm3 7 5 4 4-8 4 8 5-4-2 10H5z M5 20h14',
  play: 'M6 3v18l14-9Z',
  compass: 'M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0m5 5 3-7 7-3-3 7z M10 10l4 4',
  flag: 'M5 22V3q3-2 7 0t8 0v10q-4 2-8 0t-7 0',
  sound: 'M11 4 5 9H2v6h3l6 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
  mute: 'M11 4 5 9H2v6h3l6 5z M16 9l6 6m0-6-6 6',
  help: 'M9 9a3.1 3.1 0 1 1 5 2.4q-2 1-2 2.6 M12 17v.4 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  pause: 'M8 5v14 M16 5v14',
  close: 'M5 5l14 14M5 19 19 5',
  left: 'M16 4 8 12l8 8',
  right: 'M8 4l8 8-8 8',
  up: 'M4 16l8-8 8 8',
  down: 'M4 8l8 8 8-8',
  check: 'M4 12l5 5L20 6',
  fly: 'm2 10 20-8-7 20-4-9zM11 13 22 2',
  book: 'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1zM12 6v14',
  focus: 'M12 1v5m0 12v5M1 12h5m12 0h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M12 11v2',
  sliders:
    'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  undo: 'M3 12l5-6M3 12l6 4M4 12C15-1 25 11 19 18Q15 22 10 20',
  wind: 'M2 8h11c4 0 4-6 0-6-2 0-3 1-3 2 M2 12h17c4 0 4-6 0-6 M2 16h10c4 0 4 6 0 6-2 0-3-1-3-2',
  skip: 'M2 5v14l8-7zM11 5v14l8-7ZM22 5v14',
  edit: 'm4 16-1 5 5-1L21 7l-4-4zM14 6l4 4',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8z',
  box: 'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 5 9-5M12 12v10M7 5l9 5',
  mark: 'M12 21s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12ZM14 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  home: 'M2 11 12 3l10 8M5 10v11h5v-7h4v7h5V10',
}
export function Icon({ name, size = 22 }: { name: keyof typeof lines; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={['bolt', 'play', 'skip', 'star'].includes(name) ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 4 : 2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={lines[name]} />
    </svg>
  )
}
export function Portrait({ gender }: { gender: Gender }) {
  return <span className={'portrait ' + gender} aria-hidden="true" />
}
export function PostMark() {
  return (
    <svg
      aria-hidden="true"
      className="post-mark"
      viewBox="0 0 144 78"
      fill="#fff4c6"
      stroke="#823c24"
      strokeWidth="3"
      strokeLinejoin="round"
    >
      {[false, true].map((right) => (
        <g key={String(right)} transform={right ? 'translate(144 0) scale(-1 1)' : undefined}>
          <path d="M48 27C25 26 12 16 2 8Q3 25 16 32L10 31Q14 42 26 47L20 46Q28 60 45 57Z" fill="#ffd475" />
          <path
            d="M42 26Q23 24 6 13Q16 33 40 33M40 36Q24 35 15 32Q26 44 40 43M39 46L24 46Q31 52 40 53"
            fill="#fffde2"
            stroke="none"
          />
        </g>
      ))}
      <rect x="35" y="17" width="74" height="51" rx="8" fill="#dc6228" strokeWidth="4" />
      <rect x="38" y="19" width="68" height="44" rx="5" fill="#fff1b5" stroke="none" />
      <path d="M38 56l26-20h17l25 20q0 7-7 7H45q-7 0-7-7Z" fill="#fff9dd" stroke="#d57b33" />
      <path d="M38 25l29 23q5 4 10 0l29-23" fill="#f9be60" stroke="#bc5024" />
      <path d="M39 23q0-4 5-4h56q4 0 5 4L77 44q-5 4-10 0z" stroke="none" fill="#fffde7" />
      <circle cx="72" cy="45" r="9" fill="#ed4a24" stroke="#b32f1c" strokeWidth="2" />
      <path d="m72 38 2 5 5 1-4 3 1 4-4-2-4 2 1-5-4-2 5-1z" fill="#ffda6e" stroke="none" />
    </svg>
  )
}

export const itemName: Record<Item, string> = {
  boost: '增伤',
  extra: '追加',
  split: '三叉',
  med: '医疗包',
  plane: '飞机',
  ult: '必杀',
}
export const desc: Record<Item, string> = {
  boost: '本次伤害 +50%，可叠加两次',
  extra: '追加一轮，两轮各 60% 威力',
  split: '同时向两侧偏 5° 齐射，每发 35%',
  plane: '载人飞出深坑，无法着陆时返航',
  med: '立即回复 10% 最大生命，可与必杀同回合使用',
  ult: '满怒释放，可配合医疗包',
}
function Shell({ x, rot = 0, scale = 1 }: { x: number; rot?: number; scale?: number }) {
  return (
    <g transform={'translate(' + x + ',18) rotate(' + rot + ') scale(' + scale + ')'}>
      <path d="m-4 8 4 13 4-13" fill="#ff7818" stroke="#b43415" />
      <path d="m-2 9 2 8 2-8" fill="#fff799" stroke="none" />
      <path d="M-5 4 -8 9v3L0 10l8 2V9L5 4" fill="#e3552b" />
      <path d="M-5.8 8V-4Q-5-12 0-16 5-12 5.8-4V8Z" fill="#ffa41e" />
      <path d="M-5-4h7V7h-7" fill="#ffe574" stroke="none" />
      <path d="M-5.8-4Q-5-12 0-16 5-12 5.8-4Q0-1-5.8-4Z" fill="#ff492f" />
      <path d="M-2.5-7 -1-11M-3 0v4" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M-6 6h12v4H-6Z" fill="#ffca53" />
      <path d="M-4 7h4" stroke="#fffbc5" />
    </g>
  )
}
const drawings: Record<Item, ReactNode> = {
  boost: (
    <>
      <path
        d="M13 3 19 10 31 2l-2 11 10 1-8 9 7 7-11 1-3 8-7-7-13 5 4-10-7-5 8-6-5-9 11 4z"
        fill="#ed3924"
        stroke="#762522"
        strokeWidth={2.5}
      />
      <path
        d="m15 7 5 7 8-8-2 10 9 1-7 6 6 5-10-1-1 7-5-6-10 5 5-9-8-2 9-4-6-8 8 5z"
        fill="#ffad1d"
        stroke="none"
      />
      <path d="m22 2-12 20 8 1-4 15 17-23-9 1 6-14z" fill="#ffd329" stroke="#ae4b09" strokeWidth="2" />
      <path d="M22 3 12 21h9l-4 11 12-15-10 1 7-15Z" fill="#ffffd7" stroke="none" />
    </>
  ),
  extra: (
    <>
      <Shell x={11} rot={20} scale={0.85} />
      <Shell x={26} rot={20} />
      <path d="M3 13l4-1 1-4 1 4 4 1-4 1-1 4-1-4Z" fill="white" stroke="none" />
    </>
  ),
  split: (
    <>
      <Shell x={10} rot={-26} scale={0.77} />
      <Shell x={30} rot={26} scale={0.77} />
      <Shell x={20} scale={1.04} />
    </>
  ),
  plane: (
    <>
      <path d="M2 33 9 27M10 38l6-7M2 24l3-2" stroke="#9ef5ff" strokeLinecap="round" strokeWidth="2.5" />
      <path d="M1 16 38 2 28 38l-9-12-8 7 1-11Z" fill="#fff5d1" stroke="#103c67" strokeWidth="2.4" />
      <path d="M12 22 38 2 19 26 11 33Z" fill="#6ba5d4" stroke="#27426e" />
      <path d="m1 16 37-14-26 20zM19 26 38 2l-10 36z" fill="#fffcf0" stroke="none" />
      <path d="m7 14 11 3-3 2-11-4zm15 8 8 9-1 4-9-11z" fill="#f44525" stroke="none" />
      <path d="m15 10 5 1-2 2zm10 8 2-3 2 5z" fill="#efb21f" stroke="none" />
    </>
  ),
  med: (
    <g transform="rotate(-8 20 20)">
      <path d="M13 12V5h14v7" stroke="#684125" strokeWidth="5" />
      <path d="M13 12V5h14v7" stroke="#ffd469" strokeWidth="2.6" />
      <rect x="3" y="10" width="34" height="26" rx="5" fill="#d3b695" strokeWidth="2" />
      <rect x="4" y="10" width="32" height="22" rx="4" fill="#fffae6" stroke="none" />
      <path d="M5 18h30" stroke="#deb985" strokeWidth="2" />
      <path d="M16 12h8v5h5v8h-5v5h-8v-5h-5v-8h5Z" fill="#ec3829" stroke="#fff" />
      <path d="M6 14v6m28-6v6" stroke="#ffc339" strokeWidth="3" />
    </g>
  ),
  ult: (
    <>
      <path
        d="M2 21Q8 29 10 21T16 8l1-7Q27 9 23 19 29 15 31 7 46 34 21 38 6 40 2 21"
        fill="#fa4d1c"
        stroke="#78241e"
        strokeWidth={2}
      />
      <path d="M6 26Q14 31 18 11L23 25 31 17Q38 35 20 36 10 35 6 26Z" fill="#ffb31a" stroke="none" />
      <path d="M13 31q7-3 7-12l4 9 5-4q-1 10-8 11-5 0-8-4" fill="#fffede" stroke="none" />
    </>
  ),
}
// The three tongues flicker independently behind the rim of the button.
export function UltimateFlames() {
  return (
    <svg aria-hidden="true" className="ult-flames" viewBox="0 0 100 100">
      <defs>
        <linearGradient id="ult-fire" x2="0" y2="1">
          <stop stopColor="#ff4117" />
          <stop offset=".5" stopColor="#ff8610" />
          <stop offset="1" stopColor="#ffe94b" />
        </linearGradient>
      </defs>
      <g fill="url(#ult-fire)">
        <g className="flame">
          <path d="M29 57C20 34 50 28 45 2C66 18 49 28 66 39Q70 36 72 28Q79 55 59 62Z" />
          <path fill="#fff596" d="M35 53Q31 42 47 30L50 22Q52 37 60 41L62 36Q68 46 57 55Z" />
        </g>
        <g className="flame">
          <path d="M24 87C5 77 3 60 7 48Q11 57 16 57C9 37 24 30 18 17Q38 27 30 49L37 44L38 71Z" />
          <path fill="#ffef70" d="M23 80Q13 75 12 62L19 66Q17 53 24 37Q24 52 35 57Z" />
        </g>
        <g className="flame">
          <path d="M67 82L62 45C61 29 77 29 78 12Q91 29 80 47Q90 44 93 34Q101 70 77 86Z" />
          <path fill="#fff28a" d="M76 78L68 44Q75 37 77 30Q78 46 76 54L89 46Q89 68 76 78Z" />
        </g>
      </g>
      <g fill="#fff7a5">
        <path d="m14 34 3 5-2 6-3-5z" />
        <path d="m62 15 4 5-2 7-4-5z" />
        <path d="m88 31 3 4-2 7-3-5z" />
      </g>
      <circle cx="50" cy="66" r="33" fill="#a72d16" stroke="#fff7b9" strokeWidth="3" />
    </svg>
  )
}

export function ItemIcon({ item }: { item: Item }) {
  return (
    <svg
      aria-hidden="true"
      className="item-icon"
      viewBox="0 0 40 40"
      stroke="#663514"
      strokeWidth="1.2"
      strokeLinejoin="round"
    >
      {drawings[item]}
    </svg>
  )
}
