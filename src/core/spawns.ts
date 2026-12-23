type Span = readonly [min: number, max: number]
type Pair = readonly [player: number, rival: number]

// Open stretches of turf on the seven exposed islands. The approach to
// each perch matters: the rear of a slope can be safe for one shot line
// yet hidden behind a shelf for another.
const westCove: Span = [125, 149]
const westHeadland: Span = [306, 340]
const westPeak: Span = [619, 647]
const westBase: Span = [780, 889]
const westShelf: Span = [780, 810]
const westRim: Span = [927, 951]
const crest: Span = [1130, 1142]
const eastRim: Span = [1326, 1397]
const eastTip: Span = [1326, 1356]
const eastBase: Span = [1462, 1524]
const eastPeak: Span = [1625, 1669]
const eastCove: Span = [2120, 2178]

// Choose the encounter before sampling the coordinates, so a short
// summit gets the same chance as a wide meadow. Each pair has a clear
// 45° or 55° shot both ways and fits a single camera frame.
const layouts: readonly (readonly [Span, Span])[] = [
  [westCove, westRim],
  [westBase, eastBase],
  [westHeadland, eastTip],
  [eastRim, eastCove],
  [westPeak, crest],
  [crest, eastPeak],
  [westPeak, eastPeak],
  [westCove, westPeak],
  [eastPeak, eastCove],
  [westPeak, eastBase],
  [westRim, eastPeak],
  [westShelf, crest],
  [crest, eastBase],
  [westHeadland, crest],
  [crest, eastCove],
]

// Keep the last opening out of the draw even if the players swap sides.
// This local stream never advances combat, wind or supply rolls.
export function spawnPair(seed: number, previousSpawns?: Pair): Pair {
  function choose(min: number, max: number) {
    seed = (seed + 0x9e3779b9) | 0
    let n = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad)
    n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
    const sample = (n ^ (n >>> 15)) >>> 0
    return min + (sample % (max - min + 1))
  }
  let choices = layouts
  if (previousSpawns) {
    const left = Math.min(...previousSpawns)
    const right = Math.max(...previousSpawns)
    choices = layouts.filter(([[a, b], [c, d]]) => left < a || left > b || right < c || right > d)
  }
  const [west, east] = choices[choose(0, choices.length - 1)]
  const left = choose(...west)
  const right = choose(...east)
  return choose(0, 1) ? [left, right] : [right, left]
}
