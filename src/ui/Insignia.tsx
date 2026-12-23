import { Icon, PostMark } from './icons'

export function FlightLogo() {
  const title = '轰隆岛'
  return (
    <header className="brand" aria-label={title}>
      <PostMark />
      <div className="game-title" data-title={title} aria-hidden="true">
        {title}
      </div>
      <i className="glint" />
      <i className="glint" />
    </header>
  )
}

export function WingSeal({ name }: { name: Parameters<typeof Icon>[0]['name'] }) {
  return (
    <span className="wing-seal" aria-hidden="true">
      <svg viewBox="0 0 126 52">
        {[1, -1].map((s) => (
          <g key={s} transform={s === 1 ? undefined : 'translate(126 0) scale(-1 1)'}>
            <path
              d="M47 16Q21 17 2 5Q5 19 13 21L7 20Q11 29 20 31L15 31Q22 42 46 40Z"
              fill="#fbb34c"
              stroke="#753a20"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path
              d="M42 17Q19 17 5 9Q9 18 14 19L41 24M42 25 11 22Q18 29 41 30M41 32 19 31Q25 37 42 37"
              fill="#fff7c7"
            />
          </g>
        ))}
        <circle cx="63" cy="26" r="24" fill="#ffc75c" stroke="#753a20" strokeWidth="2.8" />
        <circle cx="63" cy="25" r="19" fill="currentColor" stroke="#fff7bc" strokeWidth="2" />
      </svg>
      <Icon name={name} />
    </span>
  )
}

export function Breeze() {
  return (
    <div className="breeze" aria-hidden="true">
      <svg className="air-route" viewBox="0 0 400 160" fill="none">
        <path
          d="M3 152C46 86 154 136 187 84S120 59 156 102 300 86 394 5"
          stroke="#fffce8"
          strokeWidth={2}
          strokeDasharray="6 8"
          strokeLinecap="round"
        />
      </svg>
      <div className="flying-letter">
        <PostMark />
      </div>
      {Array.from({ length: 9 }, (_, i) => (
        <i
          key={i}
          style={{
            left: 4 + i * 11 + '%',
            animationDelay: -i * 2.37 + 's',
            animationDuration: 10 + (i % 4) * 2 + 's',
          }}
        />
      ))}
    </div>
  )
}

export function Windsock({ wind }: { wind: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 28" className="windsock">
      <g
        transform={wind < 0 ? 'translate(40 0) scale(-1 1)' : undefined}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path d="M4 25V4" stroke="#b47231" strokeWidth="4" />
        <path d="M4 24V4" stroke="#ffe8ab" strokeWidth="2" />
        <circle cx="4" cy="4" r="3" fill="#ffd364" />
        <path d="m4 6 7-3m-7 3 7 10" fill="none" stroke="#fbeccc" strokeWidth="1.4" />
        <g
          style={{
            transformOrigin: '10px 8px',
            transform: 'rotate(' + Math.max(0, 43 - 20 * Math.abs(wind)) + 'deg)',
          }}
        >
          <path
            d="M10 2q8 2 14 0t14 3l-1 7q-6-3-13 0t-14 4z"
            fill="#fff6d0"
            stroke="#623628"
            strokeWidth="1.5"
          />
          <path d="M10 2l5 1v12l-5 1Zm11 1 6-2v10l-6 2Zm12-1 5 3-1 7-5-2Z" fill="#ff5d32" />
          <path d="M11 13q7 1 13-2t13-1" stroke="#7c302854" strokeWidth="2" fill="none" />
        </g>
      </g>
    </svg>
  )
}

const hands = [
  'M18 41C8 38 8 26 12 21Q14 16 18 18Q18 11 25 14Q29 9 34 14Q42 10 43 18Q51 17 50 24L49 33Q48 39 42 43V49H19Z',
  'M17 41Q7 34 15 23L21 20 16 8Q16 2 22 4L30 18 38 5Q43 1 46 7L39 23Q49 19 49 27L47 35Q46 40 41 43V49H19Z',
  'M18 42 7 30Q5 22 12 24L19 29 14 12Q14 6 20 8L25 21 24 6Q27 1 31 5L33 20 37 6Q42 2 44 9L40 23 46 14Q52 11 52 18L47 36Q46 40 41 43V49H19Z',
]
export function ThrowHand({ value }: { value: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 60 60" className="hand">
      <g stroke="#703920" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        <path d={hands[value]} fill="#ffdb95" />
        <path d="M17 38Q35 47 48 30L40 46H21Z" fill="#f39b56" stroke="none" />
        {value !== 2 && (
          <path
            d={
              value === 0
                ? 'M18 18L18 25M25 14 26 24M34 14 34 24M43 18 42 25M15 23Q16 22 29 25 33 29 26 32L21 31'
                : 'M38 22Q33 24 37 31T43 25M18 24Q26 20 33 29Q31 34 26 32L21 30'
            }
            fill="none"
          />
        )}
        <path d="M16 45Q32 48 44 45V55Q31 59 16 54Z" fill="currentColor" />
        <path d="m21 49 8 1" stroke="#fff9c3" />
        <circle cx="38" cy="51" r="2" fill="#ffe377" stroke="none" />
      </g>
    </svg>
  )
}
