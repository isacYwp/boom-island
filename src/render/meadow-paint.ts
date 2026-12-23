import { CanvasTexture, SRGBColorSpace } from 'three'

export type Brush = CanvasRenderingContext2D
export type Fill = string | CanvasGradient

export function sheet(w: number, h: number, scale: number) {
  const el = document.createElement('canvas')
  el.width = Math.ceil(w * scale)
  el.height = Math.ceil(h * scale)
  const g = el.getContext('2d')!
  g.scale(el.width / w, el.height / h)
  g.lineJoin = g.lineCap = 'round'
  return g
}

export function texture(g: Brush) {
  const map = new CanvasTexture(g.canvas)
  map.colorSpace = SRGBColorSpace
  return map
}

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function gradient(g: Brush, x: number, y: number, dx: number, dy: number, ...colors: string[]) {
  const fill = g.createLinearGradient(x, y, x + dx, y + dy)
  colors.forEach((color, n) => fill.addColorStop(n / (colors.length - 1), color))
  return fill
}

export function shape(g: Brush, d: string | Path2D, fill: Fill, outline?: string, width = 1) {
  const p = typeof d === 'string' ? new Path2D(d) : d
  g.fillStyle = fill
  g.fill(p)
  if (outline) {
    g.strokeStyle = outline
    g.lineWidth = width
    g.stroke(p)
  }
}

export function stroke(g: Brush, d: string | Path2D, ink: Fill, width = 1) {
  g.strokeStyle = ink
  g.lineWidth = width
  g.stroke(typeof d === 'string' ? new Path2D(d) : d)
}

export function oval(g: Brush, fill: Fill, x: number, y: number, w: number, h: number, rot = 0) {
  g.beginPath()
  g.ellipse(x, y, w, h, rot, 0, Math.PI * 2)
  g.fillStyle = fill
  g.fill()
}

// One broad brushstroke, tapering to the tip. Use the same stroke for flower
// leaves, curls of turf, ivy and the dappled light on the oaks.
export function leaf(g: Brush, fill: Fill, x: number, y: number, dx: number, dy: number, width: number) {
  const k = width / Math.max(1, Math.hypot(dx, dy))
  g.beginPath()
  g.moveTo(x, y)
  g.quadraticCurveTo(x + dx * 0.45 + dy * k, y + dy * 0.45 - dx * k, x + dx, y + dy)
  g.quadraticCurveTo(x + dx * 0.6 - dy * k, y + dy * 0.6 + dx * k, x, y)
  g.fillStyle = fill
  g.fill()
}
