// One sample per world pixel. Coordinates grow down and right, independent of
// device resolution. Rendering, AI probes and projectile hits all read this grid.
const WIDTH = 2304,
  HEIGHT = 1050
const MIN_FRAGMENT_AREA = 25
export const DIRECT_PIT_SCALE = 0.85
export const CRATER_WIDTH_SCALE = 1.25
export const CRATER_DEPTH_SCALE = 0.6
export const ROCK_SCALE = 0.84
type Profile = Array<[x: number, grass: number, rock: number]>
type Outline = Readonly<{ start: number; top: readonly number[]; bottom: readonly number[] }>

const islands: Profile[] = [
  // High perches overlook both sides of the meadow. The centre ledge
  // blocks low shots, but a 45° shot can still clear it from either spawn.
  [
    [544, 217, 218],
    [577, 209, 262],
    [614, 214, 277],
    [643, 216, 294],
    [671, 223, 276],
    [716, 226, 264],
    [744, 228, 229],
  ],
  [
    [1066, 274, 275],
    [1098, 261, 297],
    [1137, 253, 319],
    [1168, 251, 299],
    [1191, 256, 306],
    [1218, 263, 264],
  ],
  [
    [1561, 248, 249],
    [1590, 239, 273],
    [1620, 225, 295],
    [1669, 224, 280],
    [1700, 218, 291],
    [1732, 215, 261],
    [1767, 215, 216],
  ],
  // Main battle line.
  [
    [20, 395, 396],
    [64, 382, 464],
    [140, 389, 531],
    [180, 396, 510],
    [251, 408, 545],
    [316, 394, 510],
    [385, 386, 460],
    [425, 390, 391],
  ],
  [
    [471, 398, 399],
    [514, 394, 477],
    [563, 402, 501],
    [588, 404, 541],
    [643, 416, 520],
    [702, 420, 566],
    [750, 415, 558],
    [786, 415, 580],
    [832, 414, 548],
    [884, 410, 566],
    [925, 398, 519],
    [959, 398, 521],
    [986, 407, 473],
    [1015, 414, 415],
  ],
  [
    [1064, 510, 511],
    [1098, 501, 565],
    [1126, 494, 574],
    [1154, 492, 598],
    [1188, 490, 559],
    [1215, 481, 545],
    [1246, 480, 481],
  ],
  [
    [1289, 404, 405],
    [1320, 389, 469],
    [1360, 385, 482],
    [1387, 387, 510],
    [1422, 392, 490],
    [1484, 385, 540],
    [1520, 385, 552],
    [1560, 386, 535],
    [1634, 371, 571],
    [1678, 374, 516],
    [1730, 384, 525],
    [1793, 389, 493],
    [1840, 406, 407],
  ],
  [
    [1908, 460, 461],
    [1958, 456, 523],
    [1984, 447, 515],
    [2033, 418, 538],
    [2088, 402, 519],
    [2148, 396, 553],
    [2191, 392, 509],
    [2220, 384, 516],
    [2250, 376, 468],
    [2291, 371, 372],
  ],
  // Offset catch ledges leave open drops beside both spawns. The outer
  // shelves span the side gaps so players can enter them without digging.
  [
    [303, 678, 679],
    [346, 666, 739],
    [412, 660, 753],
    [457, 655, 787],
    [498, 664, 746],
    [546, 680, 764],
    [596, 688, 736],
    [640, 697, 698],
  ],
  [
    [837, 729, 730],
    [881, 714, 777],
    [916, 706, 761],
    [942, 705, 794],
    [977, 693, 758],
    [1024, 680, 681],
  ],
  [
    [1284, 692, 693],
    [1319, 700, 754],
    [1364, 709, 797],
    [1405, 691, 748],
    [1436, 694, 760],
    [1473, 708, 709],
  ],
  [
    [1660, 712, 713],
    [1702, 707, 754],
    [1747, 695, 786],
    [1790, 692, 763],
    [1838, 679, 812],
    [1884, 677, 777],
    [1948, 681, 782],
    [2001, 690, 691],
  ],
  [
    [1060, 853, 854],
    [1091, 848, 895],
    [1124, 840, 931],
    [1166, 849, 948],
    [1208, 857, 915],
    [1247, 842, 843],
  ],
]

function initialMap() {
  const data = new Uint8Array(WIDTH * HEIGHT)
  const outlines: Outline[] = []
  for (const island of islands) {
    const top: number[] = []
    const base: number[] = []
    for (let n = 1; n < island.length; n++) {
      const [x0, y0, b0] = island[n - 1],
        [x1, y1, b1] = island[n]
      for (let x = x0; x < x1; x++) {
        const t = (x - x0) / (x1 - x0)
        const y = Math.round(y0 + (y1 - y0) * t * t * (3 - 2 * t))
        const bottom = Math.max(
          y,
          Math.round(
            b0 + (b1 - b0) * t + Math.sin(t * Math.PI) * (Math.sin(x * 0.21) * 3 + Math.cos(x * 0.09) * 5),
          ),
        )
        top.push(y)
        base.push(bottom)
        const layer = y + Math.round(63 + 11 * Math.sin(x * 0.023) + 6 * Math.sin(x * 0.11))
        for (let row = y; row <= bottom; row++) data[row * WIDTH + x] = row < layer ? 1 : 2
      }
    }
    outlines.push({ start: island[0][0], top, bottom: base })
  }
  return { data, outlines }
}

const meadow = initialMap()
// The original contours remain available even after a shaft opens through a
// shelf. New cuts must never acquire the turf or roots of another layer.
export const meadowLayout = { width: WIDTH, height: HEIGHT, islands: meadow.outlines as readonly Outline[] }

// Broad fractures with finer chips along the slopes. Their combined
// amplitude stays below one so they cannot displace the deepest point.
function fracture(u: number, phase: number) {
  return (
    0.37 * Math.sin(7 * u + phase) + 0.21 * Math.sin(15 * u - 2 * phase) + 0.1 * Math.cos(29 * u + 3 * phase)
  )
}

// Position alone determines the irregularity. The factor u² vanishes at
// impact, and the parabola reaches zero at both lips. This fixes the centre
// and the width while keeping asymmetry along the slopes.
function craterColumn(x: number, y: number, radius: number, col: number) {
  const halfWidth = radius * CRATER_WIDTH_SCALE
  if (col < x - halfWidth || col > x + halfWidth) return
  const depth = radius * CRATER_DEPTH_SCALE
  const phase = Math.round(x) * 0.73 + Math.round(y) * 1.31
  const u = (col - x) / halfWidth
  const soilU2 = u * u
  const rockU2 = soilU2 / (ROCK_SCALE * ROCK_SCALE)
  const upper = fracture(u, phase + 1.9)
  const lower = fracture(u, phase)
  const soil = depth * (1 - soilU2)
  const rock = depth * ROCK_SCALE * (1 - rockU2)
  return {
    from: Math.ceil(y - soil * (1 + soilU2 * upper)),
    to: Math.floor(y + soil * (1 + soilU2 * lower)),
    rockFrom: rockU2 <= 1 ? Math.ceil(y - rock * (1 + rockU2 * upper)) : Infinity,
    rockTo: Math.floor(y + rock * (1 + rockU2 * lower)),
  }
}

export class Terrain {
  readonly width = WIDTH
  readonly height = HEIGHT
  readonly data: Uint8Array
  revision = 0
  // Geometry consumers refresh only the horizontal slices touched by a blast.
  readonly changedAt = new Uint32Array(WIDTH)

  constructor(copy?: Terrain) {
    this.data = (copy?.data ?? meadow.data).slice()
    this.revision = copy?.revision ?? 0
  }

  clone() {
    return new Terrain(this)
  }

  solid(x: number, y: number) {
    return (
      x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && this.data[Math.floor(y) * WIDTH + Math.floor(x)] !== 0
    )
  }

  surface(x: number, fromY = 0) {
    if (!(x >= 0 && x < WIDTH)) return Infinity
    const col = Math.floor(x)
    for (let row = Math.max(0, Math.floor(fromY)); row < HEIGHT; row++) {
      if (this.data[row * WIDTH + col]) return row
    }
    return Infinity
  }

  // Look up the pre-blast top of this particular layer. Looking down from
  // the sky would mistake an independent platform above the pilot for a lip.
  originalSurface(x: number, floor: number) {
    for (const layer of meadow.outlines) {
      const col = Math.floor(x) - layer.start
      if (col >= 0 && col < layer.top.length && layer.top[col] <= floor && floor <= layer.bottom[col])
        return layer.top[col]
    }
    return floor
  }

  /** Predict a breach of one contiguous solid span [top, bottom). Tiny
   * fragments can only help a real blast, so the preview ignores cleanup. */
  wouldClearColumn(x: number, y: number, radius: number, col: number, top: number, bottom: number) {
    if (!(radius > 0) || !Number.isFinite(x + y + radius + col + top + bottom)) return false
    col = Math.floor(col)
    const first = Math.ceil(top),
      last = Math.ceil(bottom) - 1
    if (col < 0 || col >= WIDTH || first < 0 || last >= HEIGHT || first > last) return false
    const cut = craterColumn(x, y, radius, col)
    if (!cut || first < cut.from || last > cut.to) return false
    for (let row = first; row <= last; row++) {
      const material = this.data[row * WIDTH + col]
      if (!material || (material === 2 && (row < cut.rockFrom || row > cut.rockTo))) return false
    }
    return true
  }

  carve(x: number, y: number, radius: number) {
    if (!(radius > 0) || !Number.isFinite(x + y + radius)) return
    const halfWidth = radius * CRATER_WIDTH_SCALE
    const depth = radius * CRATER_DEPTH_SCALE
    const left = Math.max(0, Math.ceil(x - halfWidth)),
      right = Math.min(WIDTH - 1, Math.floor(x + halfWidth))
    const top = Math.max(0, Math.ceil(y - depth)),
      bottom = Math.min(HEIGHT - 1, Math.floor(y + depth))
    if (right < left || bottom < top) return
    let changed = false
    for (let col = left; col <= right; col++) {
      const cut = craterColumn(x, y, radius, col)
      if (!cut) continue
      const from = Math.max(top, cut.from),
        to = Math.min(bottom, cut.to)
      for (let row = from; row <= to; row++) {
        const i = row * WIDTH + col
        if (this.data[i] === 1 || (this.data[i] === 2 && row >= cut.rockFrom && row <= cut.rockTo)) {
          this.data[i] = 0
          changed = true
        }
      }
    }
    if (!changed) return
    this.removeSpecks(left, top, right, bottom)
    this.revision++
    this.changedAt.fill(this.revision, Math.max(0, left - MIN_FRAGMENT_AREA), right + MIN_FRAGMENT_AREA + 1)
  }

  // A newly detached component must touch the cut. Extend the flood fill by
  // the speck threshold, so a legitimate island crossing this window survives.
  private removeSpecks(l: number, t: number, r: number, b: number) {
    const margin = MIN_FRAGMENT_AREA
    const left = Math.max(0, l - margin),
      top = Math.max(0, t - margin)
    const right = Math.min(WIDTH - 1, r + margin),
      bottom = Math.min(HEIGHT - 1, b + margin)
    const w = right - left + 1,
      h = bottom - top + 1
    const seen = new Uint8Array(w * h)
    const queue = new Int32Array(w * h)
    let count = 0
    const visit = (p: number) => {
      if (!seen[p] && this.data[(top + Math.floor(p / w)) * WIDTH + left + (p % w)]) {
        seen[p] = 1
        queue[count++] = p
      }
    }
    for (let row = Math.max(0, t - 1); row <= Math.min(HEIGHT - 1, b + 1); row++) {
      for (let col = Math.max(0, l - 1); col <= Math.min(WIDTH - 1, r + 1); col++) {
        if (!this.data[row * WIDTH + col]) continue
        count = 0
        visit((row - top) * w + (col - left))
        for (let n = 0; n < count; n++) {
          const p = queue[n]
          if (p % w > 0) visit(p - 1)
          if ((p % w) + 1 < w) visit(p + 1)
          if (p >= w) visit(p - w)
          if (p + w < w * h) visit(p + w)
        }
        if (count >= MIN_FRAGMENT_AREA) continue
        for (let n = 0; n < count; n++) {
          const p = queue[n]
          this.data[(top + Math.floor(p / w)) * WIDTH + left + (p % w)] = 0
        }
      }
    }
  }
}
