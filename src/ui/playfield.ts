import { Battle } from '../core/battle'
import { frameBattle, panBounds, visibleField, VIEW_WIDTH } from './camera'
import type { Effect, Vec } from '../core/contracts'
import { MAX_HP } from '../core/weapons'
import { SceneView } from '../render/scene'
import { playSound } from './audio'

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.font = '900 ' + size + 'px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.lineWidth = 5
  ctx.strokeStyle = '#173849'
  ctx.strokeText(text, x, y)
  const fill = ctx.createLinearGradient(x, y - size, x, y)
  fill.addColorStop(0, '#fffce2')
  fill.addColorStop(0.6, color)
  fill.addColorStop(1, color)
  ctx.fillStyle = fill
  ctx.fillText(text, x, y)
}

export class Playfield {
  private scene: SceneView
  private hud: CanvasRenderingContext2D
  private minimap: CanvasRenderingContext2D
  private silhouette = document.createElement('canvas')
  private terrainRef?: Battle['terrain']
  private revision = -1
  camera = { x: 512, y: 0 }
  manual = false
  trajectory = false
  collision = false
  sound = true
  private time = 0
  private lastEffect = 0
  private damage = new Map<number, { event: Effect; total: number }>()
  private previousTurn = 0
  private prevEnd = false
  private prevPhase = ''
  private lastImpact?: Vec
  private field = visibleField(1280, 720, 115)
  private readonly resize: ResizeObserver

  constructor(
    canvas: HTMLCanvasElement,
    overlay: HTMLCanvasElement,
    mini: HTMLCanvasElement,
    deck: HTMLDivElement,
  ) {
    this.scene = new SceneView(canvas)
    this.hud = overlay.getContext('2d')!
    this.minimap = mini.getContext('2d')!
    this.silhouette.width = mini.width
    this.silhouette.height = mini.height
    const measure = () => {
      this.field = visibleField(
        overlay.clientWidth,
        deck.parentElement?.clientHeight ?? innerHeight,
        deck.offsetHeight,
      )
    }
    measure()
    this.resize = new ResizeObserver(measure)
    this.resize.observe(deck)
    this.resize.observe(deck.parentElement!)
  }
  dispose() {
    this.resize.disconnect()
    this.scene.dispose()
  }
  panTo(x: number, y: number, map: Battle['terrain']) {
    this.camera = panBounds({ x, y }, map, this.field)
    this.manual = true
  }
  centerOn(x: number, y: number, map: Battle['terrain']) {
    this.panTo(x - VIEW_WIDTH / 2, y - this.field.center, map)
  }
  recenter() {
    this.manual = false
  }
  private moveCamera(b: Battle, dt: number) {
    const focus = b.phase === 'rps' ? 0 : b.active
    const p = b.players[focus],
      other = b.players[1 - focus]
    const lead = b.projectiles[Math.floor(b.projectiles.length / 2)]
    if (this.previousTurn !== b.turn || (this.prevPhase !== b.phase && b.phase === 'flight')) {
      this.manual = false
      this.lastImpact = undefined
    }
    if (this.manual) {
      this.camera = panBounds(this.camera, b.terrain, this.field)
      return
    }
    if (lead) this.lastImpact = { x: lead.x, y: lead.y }
    if (this.lastImpact && b.phase === 'settle') {
      const impact = this.lastImpact
      const falling = b.players.find((player) => player.airborne && Math.abs(player.x - impact.x) < 95)
      if (falling) this.lastImpact = { x: falling.x, y: falling.y }
    }
    const point = lead ?? (b.phase === 'settle' ? this.lastImpact : undefined)
    const ease = this.prevPhase ? 1 - Math.exp(-dt * 8) : 1
    const { x, y } = frameBattle(p, other, point, b.terrain, this.field)
    this.camera.x += (x - this.camera.x) * ease
    this.camera.y += (y - this.camera.y) * ease
  }

  draw(b: Battle, dt: number) {
    this.time += dt
    this.moveCamera(b, dt)
    const c = this.hud
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.scale(c.canvas.width / 1280, c.canvas.height / 720)
    const jolt = b.effects.find((e) => e.kind === 'blast' && e.age < 0.16)
    const cam = { ...this.camera }
    if (jolt) cam.y += Math.sin(jolt.age * 90) * 3 * (1 - jolt.age / 0.16)
    this.scene.render(b, cam, dt, this.time)
    c.translate(-cam.x, -cam.y)
    c.lineJoin = 'round'
    const trail = b.preview(import.meta.env.DEV && this.trajectory)
    const pilot = b.selected.includes('plane')
    const actor = b.players[b.active]
    let visible = 0
    for (const [i, q] of trail.entries()) {
      if (pilot) {
        if (Math.abs(q.x - actor.x) < 31 && q.y > actor.y - 85) continue
        if (visible >= 7 && !(import.meta.env.DEV && this.trajectory)) break
      }
      const pulse = 0.5 + 0.5 * Math.cos(visible++ * 0.87 - this.time * 6)
      c.beginPath()
      c.arc(q.x, q.y, i === 0 ? 2.2 : 3.1 + pulse * 0.95, 0, Math.PI * 2)
      c.fillStyle = pilot ? '#99fcff' : pulse > 0.86 ? '#fff' : '#ffed9f'
      c.lineWidth = 1.9
      c.strokeStyle = pilot ? '#0c4960' : '#883715'
      c.fill()
      c.stroke()
    }
    if (import.meta.env.DEV && this.collision) {
      c.fillStyle = '#06dbc499'
      const endY = Math.min(b.terrain.height, cam.y + 720)
      for (let y = Math.max(0, Math.floor(cam.y)); y < endY; y += 3)
        for (let x = Math.floor(cam.x); x < cam.x + 1280; x += 3)
          if (b.terrain.solid(x, y)) c.fillRect(x, y, 3, 3)
    }
    b.players.forEach((p, i) => {
      if (p.hp <= 0) return
      if (import.meta.env.DEV && this.collision) {
        c.strokeStyle = '#ff2859'
        c.lineWidth = 2
        c.beginPath()
        c.arc(p.x, p.y - 28, 28, 0, Math.PI * 2)
        c.stroke()
      }
      if (b.phase !== 'rps' && i === b.active && !(trail.length && (pilot || b.aimAngle > 78))) {
        const offset = Math.sin(this.time * 4.5) * 3
        c.beginPath()
        c.moveTo(p.x - 11, p.y - 101 + offset)
        c.lineTo(p.x, p.y - 98 + offset)
        c.lineTo(p.x + 11, p.y - 101 + offset)
        c.lineTo(p.x, p.y - 85 + offset)
        c.closePath()
        c.lineWidth = 2
        c.fillStyle = '#ffd743'
        c.strokeStyle = '#a94a13'
        c.fill()
        c.stroke()
        c.strokeStyle = '#fff6bc'
        c.beginPath()
        c.moveTo(p.x - 7, p.y - 98 + offset)
        c.lineTo(p.x, p.y - 96 + offset)
        c.lineTo(p.x + 7, p.y - 98 + offset)
        c.stroke()
      }
      c.fillStyle = '#482917'
      c.beginPath()
      c.roundRect(p.x - 34, p.y + 6, 68, 9, 5)
      c.fill()
      const life = c.createLinearGradient(p.x, p.y + 7, p.x, p.y + 14)
      life.addColorStop(0, i === 0 ? '#f2ffa9' : '#fff9ad')
      life.addColorStop(0.55, i === 0 ? '#8cfa4b' : '#ff7451')
      life.addColorStop(1, i === 0 ? '#38ad2c' : '#d33419')
      c.fillStyle = life
      c.beginPath()
      c.roundRect(p.x - 32, p.y + 8, (64 * p.hp) / MAX_HP, 5, 3)
      c.fill()
    })
    let boomSound = false
    // Merge quick successive hits on the same player. Each new pellet
    // refreshes the pop without piling six labels on top of one another.
    for (const [target, pop] of this.damage) {
      if (!b.effects.includes(pop.event)) this.damage.delete(target)
    }
    for (const e of b.effects) {
      if (e.kind === 'damage' && e.target !== undefined && e.id > this.lastEffect) {
        const prev = this.damage.get(e.target)
        this.damage.set(e.target, { event: e, total: (prev?.total ?? 0) + e.value })
      }
      if (e.kind === 'heal') {
        c.globalAlpha = Math.min(1, (1.15 - e.age) * 3)
        label(c, '+' + e.value, e.x, e.y - 75 - e.age * 72, 28, '#8df894')
        c.globalAlpha = 1
      }
      if (e.id > this.lastEffect) {
        this.lastEffect = e.id
        if (this.sound) {
          if (e.kind === 'blast' && !boomSound) {
            playSound('blast')
            boomSound = true
          }
          if (e.kind === 'shot' || e.kind === 'pickup') playSound(e.kind)
        }
      }
    }
    for (const { event: e, total } of this.damage.values()) {
      const jump = Math.sin(Math.min(1, e.age / 0.3) * Math.PI)
      c.globalAlpha = Math.min(1, (1.15 - e.age) * 3)
      label(c, '−' + Math.max(1, Math.round(total)), e.x, e.y - 86 - e.age * 60, 29 + 6 * jump, '#ffb51e')
      c.globalAlpha = 1
    }
    if (this.sound && b.phase !== 'rps' && b.turn !== this.previousTurn && b.active === 0) playSound('turn')
    if (this.sound && b.phase === 'end' && !this.prevEnd) playSound(b.winner === 0 ? 'win' : 'lose')
    this.prevEnd = b.phase === 'end'
    this.previousTurn = b.turn
    this.prevPhase = b.phase
    this.drawMinimap(b)
  }

  private drawMinimap(b: Battle) {
    const c = this.minimap,
      { width: w, height: h } = c.canvas
    const sx = w / b.terrain.width,
      sy = h / b.terrain.height
    if (this.revision !== b.terrain.revision || this.terrainRef !== b.terrain) {
      const m = this.silhouette.getContext('2d')!
      m.clearRect(0, 0, w, h)
      for (let x = 0; x < w; x++) {
        let depth = 0
        for (let y = 0; y < h; y++) {
          if (!b.terrain.solid(x / sx, y / sy)) {
            depth = 0
            continue
          }
          m.fillStyle = depth++ < 3 ? '#c5ef82' : '#c89257'
          m.fillRect(x, y, 1, 1)
        }
      }
      this.revision = b.terrain.revision
      this.terrainRef = b.terrain
    }
    c.clearRect(0, 0, w, h)
    c.drawImage(this.silhouette, 0, 0)
    const top = (this.camera.y + this.field.top) * sy
    const windowHeight = this.field.height * sy
    c.fillStyle = '#ffffff25'
    c.fillRect(this.camera.x * sx, top, VIEW_WIDTH * sx, windowHeight)
    c.lineWidth = 2
    c.strokeStyle = '#fffbd9cc'
    c.strokeRect(this.camera.x * sx, top + 1, VIEW_WIDTH * sx, windowHeight - 2)
    c.fillStyle = '#fff'
    for (const box of b.crates) c.fillRect(box.x * sx - 4, box.y * sy - 4, 8, 8)
    c.fillStyle = '#ffde40'
    for (const shot of b.projectiles) {
      if (shot.kind === 'plane') continue
      c.beginPath()
      c.arc(shot.x * sx, Math.max(4, shot.y * sy), 4, 0, Math.PI * 2)
      c.fill()
    }
    for (const [i, p] of b.players.entries()) {
      if (!p.hp) continue
      c.beginPath()
      const acting = b.phase !== 'rps' && i === b.active
      c.arc(p.x * sx, Math.max(8, (p.y - 28) * sy), acting ? 9 : 7, 0, Math.PI * 2)
      c.strokeStyle = acting ? '#fff7a4' : '#fff'
      c.lineWidth = acting ? 3 : 2
      c.fillStyle = i === 0 ? '#85f4ff' : '#ff5838'
      c.fill()
      c.stroke()
    }
    c.fillStyle = '#fff8'
    for (let i = 1; i < b.terrain.width / 64; i++) c.fillRect(i * 64 * sx - 1, h - 6, 2, i % 5 === 0 ? 6 : 3)
  }
}
