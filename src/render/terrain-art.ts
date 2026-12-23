import { meadowLayout } from '../core/terrain'
import {
  type Brush,
  type Fill,
  sheet,
  texture,
  gradient,
  oval,
  shape,
  stroke,
  leaf,
  randomSource,
} from './meadow-paint'

// All paint is baked in world space. Digging reveals the strata already inside
// each island, and only geometry in the damaged columns needs replacing.
type Layer = { top: number; bottom: number }
type Island = (typeof meadowLayout.islands)[number]
const SCALE = 1.25

// Follow an irregular contour without painting adjacent translucent rectangles
// (at fractional atlas scales those leave a wash of vertical seams).
function band(g: Brush, line: readonly number[], lo: number, hi: number, color: Fill, wave = 0) {
  const p = new Path2D()
  const end = line.length - 1
  p.moveTo(-1, line[0] + lo)
  for (let x = 0; x <= end; x++) p.lineTo(x, line[x] + lo)
  p.lineTo(end + 2, line[end] + lo)
  p.lineTo(end + 2, line[end] + hi)
  for (let x = end; x >= 0; x--)
    p.lineTo(x, line[x] + hi + wave * (Math.sin(x * 0.17) + 0.5 * Math.cos(x * 0.46)))
  p.lineTo(-1, line[0] + hi)
  p.closePath()
  shape(g, p, color)
}

function mineral(g: Brush, x: number, y: number, size: number) {
  g.save()
  g.translate(x, y)
  g.rotate(Math.cos(x) * 0.32)
  g.scale(Math.sin(y) > 0 ? size / 12 : -size / 12, size / 12)
  oval(g, '#34243da8', 0, 1, 15, 7, -0.38)
  for (const [x, y, s, angle] of [
    [-7, 2, 0.55, -0.42],
    [7, 0, 0.68, 0.93],
    [0, 0, 1, 0.34],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(angle)
    g.scale(s, s)
    shape(
      g,
      'M0 -12 L6 -3 4 6 -1 10 -6 3 -5 -6Z',
      gradient(g, 0, -11, 1, 20, '#cbfffc', '#45c7d0', '#225b86'),
      '#303049',
      1.8,
    )
    shape(g, 'M0 -12 L1 -3 -1 10 -5 -6Z', '#93f8f2')
    shape(g, 'M0 -12 L1 -3 -5 -6Z', '#f5fff2')
    stroke(g, 'M-5 -6 L1 -3 6 -3', '#e5fff3aa')
    g.restore()
  }
  g.restore()
}

// The sides are gently rounded rather than triangulated. The broad ledges
// break up the silhouettes, small pebbles and flecks give them scale.
function ledge(g: Brush, x: number, y: number, rx: number, ry: number, soil: boolean, rng: () => number) {
  const value = rng()
  const ramp = soil ? ['#f4b365', '#cb7945', '#844333'] : ['#918390', '#645873', '#363952']
  g.save()
  g.translate(x, y)
  g.rotate((rng() - 0.5) * 0.5)
  g.scale(rx / 24, ry / 14)
  g.globalAlpha = (soil ? 0.42 : 0.56) + 0.3 * value
  const a = 5 + rng() * 9,
    b = 8 + rng() * 9
  const p = new Path2D(
    `M-23 -2 Q-20 -10 -${a} -11 L6 -14 Q${b} -15 20 -7 L24 1 Q25 5 19 8 L4 13 Q-8 16 -17 10 L-23 5 Q-25 1 -23 -2Z`,
  )
  shape(g, p, gradient(g, -6, -12, 7, 26, ...ramp), soil ? '#6d362a94' : '#29263fa8', 1.3)
  g.clip(p)
  shape(
    g,
    `M-24 0 Q-18 -9 -${a} -9 L5 -12 Q${b} -13 23 -5 L17 -18 -19 -17Z`,
    soil ? '#ffe5a9b8' : '#c7bed196',
  )
  shape(g, 'M18 -9 Q14 2 8 3 L-7 8 -23 6 -10 18 25 15 28 -6Z', '#2c1a352f')
  oval(g, '#fff1cf4a', -5, -7, 6, 1.7, -0.24)
  if (value > 0.52) {
    stroke(g, 'M-11 14 L-8 7 -10 5 -4 1 M-9 6 L-16 2', '#41253466', 0.85)
    stroke(g, 'M-10 13 L-7 7 -9 5', '#fff1ca46', 0.8)
  }
  g.restore()
}

function paintRock(g: Brush, { start, top, bottom }: Island) {
  const rng = randomSource(568 + start)
  const w = top.length
  const min = Math.min(...top) - 3
  const max = Math.max(...bottom) + 4
  const layer = top.map(
    (y, x) => y + Math.round(63 + 11 * Math.sin((start + x) * 0.023) + 6 * Math.sin((start + x) * 0.11)),
  )
  g.save()
  g.beginPath()
  g.rect(-2, min, w + 4, max - min)
  g.clip()
  g.fillStyle = gradient(g, 0, min, 12, max - min, '#7e524b', '#574559', '#454060', '#2e314c')
  g.fillRect(-2, min, w + 4, max - min)
  for (let row = 0; row < 5; row++) {
    for (let x = 0; x < w; ) {
      const rx = 16 + rng() * 25,
        ry = 12 + rng() * 10
      const y = layer[x] + 6 + row * 28 + rng() * 15
      if (y < bottom[x] + 32) ledge(g, x, y, rx, ry, false, rng)
      x += Math.floor(rx * (1.1 + rng()))
    }
  }
  // Sienna earth follows the same change of material as the collision map.
  band(g, layer, -100, 5, '#3722357a', 1.1)
  band(g, layer, -100, 1, gradient(g, 0, min, 6, 86, '#763728', '#bd6638', '#a45336', '#773738'), 0.7)
  band(g, top, 4, 40, '#ffa4515c', 3)
  band(g, top, 20, 48, '#ffba632d', 2)
  for (let x = 0; x < w; ) {
    const rx = 7 + rng() * 18,
      ry = 6 + rng() * 8
    ledge(g, x, layer[x] - ry + rng() * 7, rx, ry, true, rng)
    x += Math.floor(rx * (1.3 + rng()))
  }
  for (let x = 0; x < w; x += 2 + Math.floor(rng() * 5)) {
    const dark = rng() < 0.58
    const y = top[x] + 20 + rng() * Math.max(1, bottom[x] - top[x] - 20)
    const size = 1 + rng() ** 3 * 5
    oval(g, dark ? '#3f23385e' : '#fff8c439', x, y, size, size * 0.55, (rng() - 0.5) * 0.8)
    if (size > 2)
      oval(g, dark ? '#ffe2a571' : '#51264145', x - 0.4, y - size * 0.51, size * 0.65, 0.65, -0.26)
  }
  for (let x = 16; x < w - 10; x += 41 + Math.floor(rng() * 74)) {
    g.save()
    g.translate(x, top[x] + 11)
    g.scale(rng() < 0.5 ? -1 : 1, 0.65 + rng() * 0.62)
    const roots = 'M0 0 C3 12 -9 16 -6 24 Q2 32 -6 40 M-6 19 Q-14 18 -20 28 M-3 31 Q2 27 10 32'
    stroke(g, roots, '#652a246e', 3)
    stroke(g, roots, '#ffd5708c', 1.35)
    g.restore()
  }
  for (let x = 53 + Math.floor(rng() * 49); x < w - 30; x += 158 + Math.floor(rng() * 81)) {
    if (bottom[x] - top[x] > 44)
      mineral(g, x, Math.min(layer[x] + 8 + rng() * 16, bottom[x] - 17), 7 + rng() * 5)
  }
  band(g, top, -3, 22, '#4c182885', 2.3)
  band(g, top, 11, 29, '#48222c46', 2.5)
  band(g, bottom, -17, 3, '#19315424')
  band(g, bottom, -7, 3, '#19182f43')
  g.restore()
}

function daisy(g: Brush, x: number, y: number, r: number, warm: boolean) {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    oval(g, warm ? '#fc9944' : '#fffff4', x + Math.sin(a) * r, y + Math.cos(a) * r, 0.65 * r, r, -a)
  }
  oval(g, warm ? '#fff599' : '#ffb615', x, y, r * 0.86, r * 0.82)
  oval(g, '#ffed8e', x - 0.4, y - 0.8, r * 0.52, r * 0.34)
}

function ivy(g: Brush, x: number, y: number, steps: number, drift: number, rng: () => number) {
  for (let i = 0; i < steps; i++) {
    const dx = drift + Math.sin(i + 0.4 * x) * 3
    const size = 7 - (4 * i) / steps
    const next = y + 5 + rng() * 2
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x, next - 2, x + dx, next)
    g.lineWidth = 2.4 - (1.7 * i) / steps
    g.strokeStyle = '#494329'
    g.stroke()
    const dir = i % 2 ? 1 : -1
    leaf(g, '#304838', x, y + 2, dir * size, size + 2, size)
    leaf(g, dir === 1 ? '#85a629' : '#5e8223', x, y + 1, dir * size, size, size * 0.97)
    leaf(g, '#b7cb48', x, y + 1, dir * size * 0.77, size * 0.6, size * 0.28)
    x += dx
    y = next
  }
}

function paintMeadow(g: Brush, { start, top, bottom }: Island) {
  const rng = randomSource(7812 + start)
  const w = top.length
  // Turf curls downwards over the earth. The thin, outermost ends are
  // clipped by the island mesh itself, so the silhouette stays tapered.
  band(g, top, 0, 21, '#453320', 2)
  band(g, top, 0, 19, '#45601f', 2.3)
  band(g, top, 0, 14, '#72a423', 2)
  for (let x = 0; x < w; x += 3 + Math.floor(rng() * 5)) {
    const y = top[x] + 5,
      h = 8 + rng() * 10
    leaf(
      g,
      gradient(g, x, y, 2, h, '#aed72f', '#77a825', '#496e22'),
      x,
      y,
      (rng() - 0.5) * 14,
      h,
      6 + rng() * 7,
    )
    if (rng() < 0.33) leaf(g, '#c9e84d', x, y, -5, h * 0.65, 3)
  }
  band(g, top, -1, 9, '#acd633', 1.4)
  band(g, top, -1, 5, '#d3e742', 0.95)
  band(g, top, -1, 1.7, '#fff397', 0.45)
  for (let x = 5; x < w - 6; x += 2 + Math.floor(rng() * 4)) {
    const y = top[x]
    const h = 3 + rng() * 4
    oval(g, rng() < 0.65 ? '#fdfb94' : '#c5da34', x, y + 1 + rng() * 4, 2 + rng() * 6, 0.8, -0.1)
    if (rng() > 0.35) leaf(g, '#a6c933', x, y + 1, rng() * 7 - 3, -h, 2 + rng() * 1.8)
    leaf(g, rng() < 0.5 ? '#c2e946' : '#8fc52e', x, y + 5, rng() * 12 - 6, rng() * 6 + 2, 4 + rng() * 3)
  }
  for (let x = 16; x < w - 14; x += 24 + Math.floor(rng() * 38)) {
    const y = top[x] + 2
    for (let i = 0; i < 9; i++) {
      const dx = rng() * 20 - 10,
        h = 6 + rng() * 12
      const tint = gradient(g, x, y + 1, 1, -h, '#516d1e', '#92be22', rng() < 0.65 ? '#d9ed53' : '#b3dc36')
      leaf(g, tint, x + rng() * 18 - 9, y, dx, -h + Math.abs(dx) * 0.4, 3 + rng() * 4)
    }
    if (rng() < 0.37) continue
    for (let i = 0; i < 3; i++) {
      const sx = x - 8 + i * 8,
        dx = rng() * 7 - 3,
        h = 9 + 6 * (i % 2) + rng() * 6
      leaf(g, '#658c23', sx, y, dx, -h, 1.8)
      leaf(g, '#86ad26', sx, y - h * 0.3, i % 2 ? -7 : 7, -3, 4)
      daisy(g, sx + dx, y - h, 1.5 + rng() * 0.93, i === 2 && rng() < 0.45)
    }
  }
  for (let x = 41 + Math.floor(rng() * 32); x < w - 35; x += 90 + Math.floor(rng() * 70)) {
    if (bottom[x] - top[x] < 43) continue
    const y = bottom[x] - 9
    ivy(g, x, y, 5 + Math.floor(rng() * 5), rng() * 3 - 1.5, rng)
    ivy(g, x + 10, y, 4 + Math.floor(rng() * 3), 1, rng)
  }
}

export function makeTerrainArt() {
  const { width, height, islands } = meadowLayout
  const rock = sheet(width, height, SCALE),
    grass = sheet(width, height, SCALE)
  const columns: Layer[][] = Array.from({ length: width }, () => [])
  for (const island of islands) {
    const { start, top, bottom } = island
    for (let i = 0; i < top.length; i++) columns[start + i].push({ top: top[i], bottom: bottom[i] })
    rock.save()
    rock.translate(start, 0)
    paintRock(rock, island)
    rock.restore()
    grass.save()
    grass.translate(start, 0)
    paintMeadow(grass, island)
    grass.restore()
  }
  return { columns, rock: texture(rock), grass: texture(grass) }
}
