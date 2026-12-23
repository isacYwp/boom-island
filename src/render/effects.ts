import * as THREE from 'three'
import { launch } from '../core/ballistics'
import type { BattleState, Effect, Projectile } from '../core/contracts'
import { CRATER_DEPTH_SCALE, CRATER_WIDTH_SCALE } from '../core/terrain'
import type { WeaponId } from '../core/weapons'
import { ActorMaterials } from './actor-parts'
import { shellPart } from './gear'
import { supplyKit } from './terrain-props'
import { Marks } from './impact-ink'
import { CRATER_OPEN_TIME } from './terrain-view'

const TAU = Math.PI * 2
const paint = (color: string) => new THREE.MeshLambertMaterial({ color })

const trails: Record<WeaponId, [string, string, string]> = {
  mail: ['#ff8321', '#ffdc62', '#e9441e'],
  drill: ['#13dfc3', '#d4fff2', '#058995'],
  chili: ['#ff3710', '#ffc51e', '#c61430'],
}

function drop() {
  const kit = supplyKit()
  const canopy = new THREE.Group()
  const fabric = new THREE.SphereGeometry(27, 40, 10, 0, TAU, 0, Math.PI / 2).toNonIndexed()
  const pos = fabric.attributes.position,
    uv = fabric.attributes.uv
  const colors: number[] = []
  // Split the inflated canopy into ten alternating scalloped panels.
  for (let i = 0; i < pos.count; i += 3) {
    const gore = Math.floor(((uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) * 10) / 3)
    const c = new THREE.Color(gore % 2 === 0 ? '#fff1c5' : '#fb422b')
    for (let j = i; j < i + 3; j++) {
      const puff = Math.abs(Math.sin(uv.getX(j) * Math.PI * 10)) * (1 - uv.getY(j))
      pos.setXYZ(
        j,
        pos.getX(j) * (1 + puff * 0.061),
        pos.getY(j) - puff * 4.6,
        pos.getZ(j) * (1 + puff * 0.061),
      )
      colors.push(c.r, c.g, c.b)
    }
  }
  fabric.computeVertexNormals()
  fabric.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const sail = new THREE.Mesh(fabric, new THREE.MeshLambertMaterial({ vertexColors: true }))
  sail.scale.y = 0.68
  sail.position.y = 41
  canopy.add(sail)
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 36, 5), paint('#795033'))
    line.position.set(side * 18, 26, 0)
    line.rotation.z = -0.48 * side
    canopy.add(line)
  }
  kit.add(canopy)
  return { kit, canopy }
}

function shock() {
  const mat = new THREE.MeshBasicMaterial({ color: '#ffde8f', transparent: true, depthWrite: false })
  return new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 44), mat)
}

export class Effects {
  readonly root = new THREE.Group()
  private readonly shellMats = new ActorMaterials()
  private readonly bullets: THREE.Group[] = []
  private readonly kits = [drop(), drop()]
  private readonly rings = Array.from({ length: 14 }, shock)
  private readonly shade = [0, 1].map(() => {
    const m = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.33,
      color: '#492028',
      depthWrite: false,
    })
    return new THREE.Mesh(new THREE.CircleGeometry(1, 24), m)
  })
  private readonly marks = new Marks()
  private ri = 0
  constructor() {
    this.root.add(...this.kits.map((d) => d.kit), ...this.rings, ...this.shade, this.marks.mesh)
  }

  private releaseShells() {
    // All six rounds share one mesh and one outline.
    this.bullets[0]?.traverse((node) => {
      if (node instanceof THREE.Mesh) node.geometry.dispose()
    })
    for (const shell of this.bullets) shell.removeFromParent()
    this.bullets.length = 0
  }

  private equip(id: WeaponId) {
    if (this.bullets[0]?.name === id) return
    this.releaseShells()
    const first = shellPart(id).finish(this.root, this.shellMats, id)
    this.bullets.push(first)
    for (let i = 1; i < 6; i++) {
      const copy = first.clone()
      this.bullets.push(copy)
      this.root.add(copy)
    }
  }

  private plume(p: Projectile, idx: number, game: BattleState, time: number) {
    // Plane physics follows the pilot's feet. FighterModel already draws the vehicle.
    if (p.kind === 'plane') return
    const shell = this.bullets[idx]
    if (!shell) return
    const id = game.weapon.id
    const [hot, cool] = trails[id]
    const drilling = id === 'drill' && p.kind === 'ult' && game.terrain.solid(p.x, p.y)
    shell.visible = true
    shell.position.set(p.x, -p.y, 42)
    shell.rotation.set(id === 'drill' ? time * 19 : 0, 0, Math.atan2(-p.vy, p.vx), 'ZXY')
    shell.scale.setScalar(p.kind !== 'ult' ? 1 : id === 'mail' ? 0.7 : 1.3)
    const scale = shell.scale.x
    const speed = Math.max(1, Math.hypot(p.vx, p.vy))
    const heading = shell.rotation.z
    this.marks.draw(p.x, p.y, 30, cool, 30 * scale, 30 * scale, 0, 'glow', 0.85)
    // Reconstruct a short curved wake analytically, independent of FPS.
    for (let k = 12; k >= 0; k--) {
      const t = k * 0.012
      const size = scale * (1 - k / 13) * 8
      const x = p.x - p.vx * t,
        y = p.y - p.vy * t
      if (drilling) {
        const a = k * 4 + time * 13
        this.marks.draw(
          x + Math.cos(a) * size * 2,
          y + Math.sin(a) * size * 2,
          46,
          k % 2 ? '#d7a967' : '#ffe58a',
          size * 0.44,
          size * 0.64,
          a,
          'chip',
        )
      } else {
        const dx = x + game.wind * game.weapon.windFactor * 8 * t * t
        const dy = y + game.debug.gravity * 0.5 * t * t
        const w = Math.max(5, speed * 0.012)
        this.marks.draw(dx, dy, 29, k > 4 ? cool : hot, w * 1.6, size, heading, 'drop', 1 - k / 15)
        this.marks.draw(
          dx,
          dy,
          30,
          k > 5 ? hot : '#fff9cd',
          w * 1.74,
          size * 0.44,
          heading,
          'flare',
          1 - k / 16,
        )
        if (k % 4 === 3) {
          const drift = Math.sin(k * 31 + time * 12) * size * 2.1
          this.marks.draw(
            dx + Math.sin(heading) * drift,
            dy + Math.cos(heading) * drift,
            35,
            cool,
            size * 0.84,
            size,
            heading,
            'star',
          )
        }
      }
    }
  }

  private charging(game: BattleState, time: number) {
    const p = game.players[game.active]
    const plane = game.selected.includes('plane')
    const { x, y } = launch(p, p.power, game.debug.speed, plane ? 'plane' : 'shot')
    const glow = plane ? '#81daff' : trails[game.weapon.id][1]
    const k = p.power / 100
    const size = 10 + 15 * k + 1.76 * Math.sin(time * 16)
    this.marks.draw(x, y, 55, glow, size, size, 0, 'glow', 0.78)
    for (let j = 0; j < 5; j++) {
      const t = (time * 1.66 + j / 5) % 1
      const a = j * 2.4 + time * 2
      const d = (1 - t) * (13 + 11 * k)
      const r = Math.sin(t * Math.PI) * (1.8 + k * 2.64)
      this.marks.draw(x + Math.cos(a) * d, y + Math.sin(a) * d, 55, glow, r, r * 1.34, t * 0.94, 'star')
    }
  }

  private blastCloud(f: Effect, radius: number, weapon: WeaponId) {
    const [hot, light, shade] = trails[weapon]
    const age = f.age,
      phase = f.id * 1.42
    const r = radius * (weapon === 'chili' ? 1.19 : 1)
    // The blast blooms out of the impact, leaving a curl of shaded smoke.
    for (let n = 0; n < 8; n++) {
      const a = phase + (n * TAU) / 8
      const ripple = Math.sin(n * 137 + phase)
      const t = age / (0.63 + 0.12 * ripple)
      if (t >= 1) continue
      const reach = (1 - Math.exp(-t * 8)) * (0.58 + 0.1 * ripple) * r
      const x = f.x + reach * Math.cos(a),
        y = f.y + reach * Math.sin(a) - r * t * 0.87
      const size = r * (0.4 + 0.075 * ripple) * (1 - t * t) * (1 - Math.exp(-t * 9))
      this.marks.draw(
        x,
        y,
        27,
        n % 2 ? '#af6347' : '#ac7a74',
        size * 1.14,
        size * 1.09,
        a,
        'cloud',
        1 - t * t,
      )
      this.marks.draw(
        x - 1,
        y - 3,
        32,
        t > 0.42 ? '#f8dba6' : hot,
        size,
        size * 0.9,
        a * 0.2,
        'cloud',
        1 - t * t,
      )
    }
    if (age < 0.28) {
      const t = age / 0.28
      const s = r * (0.67 + Math.sin(Math.PI * t) * 0.81) * (1 - t * t)
      this.marks.draw(f.x, f.y, 52, light, 2 * s, 2 * s, 0, 'glow')
      this.marks.draw(f.x, f.y, 72, shade, s * 1.34, s * 1.21, phase, 'flash')
      this.marks.draw(f.x, f.y, 73, hot, s, s * 0.94, phase + 0.3, 'flash')
      this.marks.draw(f.x, f.y, 74, '#fffec6', s * 0.47, s * 0.48)
    }
    // A few large, fast tapered fragments read better than a field of dots.
    for (let j = 0; j < 12; j++) {
      const a = (j * TAU) / 12 + phase
      const t = age / (0.31 + 0.15 * Math.cos(4 * a))
      if (t >= 1) continue
      const reach = (0.41 + t * (1.85 + 0.4 * Math.sin(6 * a))) * r
      const width = r * (1 - t)
      const x = f.x + Math.cos(a) * reach,
        y = f.y + Math.sin(a) * reach + 130 * age * age
      this.marks.draw(x, y, 78, j % 2 ? light : hot, width * 0.52, width * 0.096, -a, 'flare')
      if (j % 3 === 0) this.marks.draw(x, y, 79, '#ffef91', width * 0.15, width * 0.2, phase + t, 'star')
    }
  }

  private healing(f: Effect) {
    const t = f.age / 0.96
    if (t >= 1) return
    const rise = Math.sin(t * Math.PI)
    this.marks.draw(f.x, f.y - 34, 21, '#6dff89', 52, 73, 0, 'glow', 0.72 * rise)
    for (let i = 0; i < 2; i++) {
      const step = (t + i * 0.5) % 1,
        y = f.y - 11 - 54 * step
      const a = (step - 0.5) * 0.23
      this.marks.draw(f.x, y, 61, '#4cffa6', 35, 17, a, 'gust', Math.sin(step * Math.PI) * rise)
    }
    for (let j = 0; j < 7; j++) {
      const k = (t - j * 0.068) * 1.72
      if (k < 0 || k > 1) continue
      const dir = j % 2 === 0 ? 1 : -1
      const x = f.x + dir * (16 + 12 * Math.sin(4 * j + k * 2.3))
      const y = f.y - 13 - 63 * k
      const size = (j % 3 === 0 ? 8 : 6) * Math.sin(k * Math.PI)
      this.marks.draw(x, y, 66, '#5dffab', size, size, 0, 'aid')
      this.marks.draw(x + 8 * dir, y + 6, 66, '#f4ff9a', size * 0.63, size * 0.83, k * 0.5, 'star')
    }
  }

  // Rip the topsoil outwards from the actual cut, even when the fireball is
  // higher up on a fighter. Collision and subsequent shots never wait for FX.
  private scatterSoil(f: Effect) {
    const t = f.age / 0.42
    if (t >= 1) return
    const width = f.value * CRATER_WIDTH_SCALE
    const depth = f.value * CRATER_DEPTH_SCALE
    const front = 1 - (1 - Math.min(f.age / CRATER_OPEN_TIME, 1)) ** 2
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 5; ++i) {
        const seed = f.id * 13 + i * 47 + dir
        const lift = 0.6 + 0.4 * Math.sin(seed)
        const dx = width * (front * (0.98 - 0.12 * i) + t * 0.34)
        const x = f.x + dir * dx
        const y = f.y + depth * (t * t * 1.8 - t * (1 + 2.6 * lift))
        const size = (1 - t) * (2.8 + lift * 3)
        this.marks.draw(x, y, 43, i % 2 ? '#b46839' : '#67454c', size, size * 1.3, seed + dir * 7 * t, 'chip')
        const dust = (1 - t) * depth * (0.14 + 0.19 * lift)
        this.marks.draw(
          x,
          f.y - depth * t * lift,
          38,
          i % 2 ? '#f9cc8e' : '#efae6d',
          dust * 1.35,
          dust,
          seed,
          'cloud',
          1 - t,
        )
      }
    }
  }

  private burst(f: Effect, weapon: WeaponId) {
    const age = f.age,
      impact = f.kind === 'blast'
    if (f.kind === 'damage') return
    if (f.kind === 'crater') return this.scatterSoil(f)
    const radius = impact ? Math.max(f.value, 21) : f.kind === 'shot' ? 21 : 32
    const hue = f.kind === 'fly' ? '#a8eaff' : '#a2ff9c'
    const fire = impact || f.kind === 'shot'
    const origin = f.y - (fire ? 0 : 18)
    if (age < 0.38 && this.ri < this.rings.length) {
      const k = age / 0.38
      const ring = this.rings[this.ri++]
      ring.visible = true
      ring.position.set(f.x, -origin, 81)
      ring.scale.setScalar(radius * (0.2 + 1.45 * (1 - (1 - k) ** 3)))
      ring.material.color.setStyle(fire ? '#fff3cb' : hue)
      ring.material.opacity = (1 - k) * 0.94
    }
    if (impact) return this.blastCloud(f, radius, weapon)
    if (f.kind === 'heal') return this.healing(f)
    if (f.kind === 'shot' && age < 0.19) {
      const k = age / 0.19
      const r = radius * (1 + Math.sin(k * Math.PI)) * (1 - k)
      this.marks.draw(f.x, origin, 52, trails[weapon][0], r * 1.2, r, f.id, 'flash')
      this.marks.draw(f.x, origin, 67, '#fffadc', r * 1.3, r * 1.3, 0, 'glow')
    }
    for (let j = 0; j < 11; j++) {
      const seed = j * 881 + f.id * 221
      const k = age / (0.5 * (1 + 0.35 * Math.cos(seed)))
      if (k > 1) continue
      const x = f.x + Math.sin(seed) * radius * 2.74 * age
      const y = origin - Math.abs(Math.cos(seed)) * (radius * 3.5 + 90) * age + (fire ? 270 : 0) * age * age
      const s = (1 - k) * (2.2 + (seed % 13) * 0.38)
      this.marks.draw(x, y, 63, fire ? trails[weapon][1] : hue, s, s * 1.5, seed + k, fire ? 'flare' : 'star')
    }
  }

  sync(game: BattleState, time: number) {
    this.marks.mesh.count = this.ri = 0
    this.equip(game.weapon.id)
    this.rings.forEach((r) => (r.visible = false))
    this.bullets.forEach((b) => (b.visible = false))
    game.players.forEach((p, i) => {
      const shadow = this.shade[i]
      shadow.visible = p.hp > 0 && !p.airborne && !p.flying && p.y < game.terrain.height
      shadow.position.set(p.x, -p.y - 1, 1)
      shadow.scale.set(game.active === i ? 23 : 36, 4.4, 1)
      shadow.rotation.z = (p.slope * p.facing * Math.PI) / 180
    })
    this.kits.forEach(({ kit, canopy }, i) => {
      const c = game.crates[i]
      kit.visible = !!c
      if (!c) return
      canopy.visible = !game.terrain.solid(c.x, c.y + 16)
      kit.position.set(c.x, -c.y, 1)
      kit.rotation.z = canopy.visible ? 0.15 * Math.cos(time * 5) : 0
      for (let j = 0; j < 6; j++) {
        const k = (time * 0.85 + j / 6) % 1
        this.marks.draw(
          c.x + 15 * Math.sin(j * 7 + time),
          c.y - 15 - k * 42,
          6,
          '#fff3ab',
          Math.sin(Math.PI * k) * 3.3,
          Math.sin(Math.PI * k) * 4.7,
          time * 0.78,
          'star',
        )
      }
    })
    game.projectiles.forEach((p, i) => this.plume(p, i, game, time))
    if (game.phase === 'charge') this.charging(game, time)
    for (const e of game.effects) {
      if (e.kind === 'shot' && game.selected.includes('plane')) continue
      this.burst(e, game.weapon.id)
    }
    this.marks.upload()
  }
  dispose() {
    this.releaseShells()
    this.shellMats.dispose()
    this.marks.mesh.dispose()
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
  }
}
