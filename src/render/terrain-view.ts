import * as THREE from 'three'
import type { Effect } from '../core/contracts'
import { CRATER_WIDTH_SCALE, CRATER_DEPTH_SCALE, Terrain, meadowLayout } from '../core/terrain'
import { makeTerrainArt } from './terrain-art'

const SLICE = 192
const FACE_Z = -14
export const CRATER_OPEN_TIME = 0.18

/** A vertical span has its own top bevel, front face and shaded lower lip.
 * Keeping all spans per column (rather than a height map) allows tunnels,
 * overhangs and disconnected bridges to survive an explosion. */
export class Strips {
  private positions: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  private light: number[] = []

  constructor(
    private width: number,
    private height: number,
  ) {}

  add(x: number, y: number, end: number, back: number, front: number, a = 1, b = 1) {
    if (end <= y) return
    const n = this.positions.length / 3
    this.positions.push(x, -y, back, x + 1, -y, back, x + 1, -end, front, x, -end, front)
    const l = x / this.width,
      r = (x + 1) / this.width
    const v = 1 - y / this.height,
      v2 = 1 - end / this.height
    this.uv.push(l, v, r, v, r, v2, l, v2)
    this.indices.push(n + 2, n + 1, n, n, n + 3, n + 2)
    this.light.push(a, a, a, a, a, a, b, b, b, b, b, b)
  }

  build() {
    const g = new THREE.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.light, 3))
    return g
  }
}

// Subdivide only old paint inside an impact so that the front expands
// down into the island at the same time as it moves outwards.
function blastSlices(g: THREE.BufferGeometry, cuts: Effect[], foliage: boolean) {
  const strips = new Strips(meadowLayout.width, meadowLayout.height)
  const pos = g.getAttribute('position'),
    color = g.getAttribute('color')
  for (let i = 0; i < pos.count; i += 4) {
    const x = pos.getX(i),
      top = -pos.getY(i),
      base = -pos.getY(i + 2)
    const back = pos.getZ(i),
      front = pos.getZ(i + 2)
    // A flower or trailing vine detaches with its stem, never in slices.
    const whole = foliage && back !== front
    let from = base,
      to = top
    for (const cut of cuts) {
      if (Math.abs(x + 0.5 - cut.x) > cut.value * CRATER_WIDTH_SCALE) continue
      const depth = cut.value * CRATER_DEPTH_SCALE
      if (top > cut.y + depth || base < cut.y - depth) continue
      from = Math.min(from, whole ? top : Math.max(top, Math.floor(cut.y - depth)))
      to = Math.max(to, whole ? base : Math.min(base, Math.ceil(cut.y + depth)))
    }
    const a = color.getX(i),
      b = color.getX(i + 2)
    for (let y = from; y < to; ) {
      // Keep the finished bevel hidden until the wave reaches the last row.
      const end = whole ? to : y + 2 >= to ? Math.min(base, to + 16) : y + 2
      const s = (y - top) / (base - top),
        e = (end - top) / (base - top)
      strips.add(
        x,
        y,
        end,
        back + s * (front - back),
        back + e * (front - back),
        a + s * (b - a),
        a + e * (b - a),
      )
      y = end
    }
  }
  return strips.build()
}

// Retain only old strips inside the blast, ordered by the time the expanding
// rim reaches them. Each frame then changes a draw range, never the physics
// grid or vertex buffers. Overlapping pellets expose a strip at first arrival.
export function openingStrips(g: THREE.BufferGeometry, cuts: Effect[]) {
  const pos = g.getAttribute('position')
  const spans: { offset: number; until: number }[] = []
  for (let i = 0; i < pos.count; i += 4) {
    const x = pos.getX(i) + 0.5
    let until = Infinity
    for (const cut of cuts) {
      const u = Math.abs(x - cut.x) / (cut.value * CRATER_WIDTH_SCALE)
      const depth = cut.value * CRATER_DEPTH_SCALE
      if (u > 1 || -pos.getY(i) > cut.y + depth || -pos.getY(i + 2) < cut.y - depth) continue
      const v = Math.max(0, -pos.getY(i) - cut.y, cut.y + pos.getY(i + 2)) / depth
      const front = Math.min(1, Math.hypot(u, 0.7 * v))
      until = Math.min(until, CRATER_OPEN_TIME * (1 - Math.sqrt(1 - front)) - cut.age)
    }
    if (until > 0 && Number.isFinite(until)) spans.push({ offset: (i / 4) * 6, until })
  }
  if (!spans.length) {
    g.setDrawRange(0, 0)
    return () => false
  }
  spans.sort((a, b) => a.until - b.until)
  const index = g.getIndex()!
  const old = index.array.slice()
  spans.forEach(({ offset }, i) => index.array.set(old.subarray(offset, offset + 6), i * 6))
  index.needsUpdate = true
  let first = 0
  return (elapsed: number) => {
    while (first < spans.length && spans[first].until <= elapsed) first++
    g.setDrawRange(first * 6, (spans.length - first) * 6)
    return first < spans.length
  }
}

export class TerrainView {
  readonly root = new THREE.Group()
  private readonly art = makeTerrainArt()
  private readonly fronts = new THREE.MeshBasicMaterial({ map: this.art.rock, vertexColors: true })
  private readonly edges = new THREE.MeshBasicMaterial({ map: this.art.grass, alphaTest: 0.38 })
  private readonly breeze = { value: new THREE.Vector2() }
  private readonly chunks: { face: THREE.Mesh; grass: THREE.Mesh }[] = []
  private current?: Terrain
  private revision = -1
  private lastCut = 0
  private openings: { mesh: THREE.Mesh; start: number; show: (elapsed: number) => boolean }[] = []

  constructor() {
    // Only the decorative leaves move. Interpolate from a free tip to its fixed
    // root in texture space; adjacent strips never pull apart, even on slopes.
    this.edges.onBeforeCompile = (shader) => {
      shader.uniforms.breeze = this.breeze
      shader.vertexShader =
        'uniform vec2 breeze;\n' +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
        float bend = max(position.z + 10., 0.) + max(-18. - position.z, 0.);
        float wave = sin(position.x * 0.036 + breeze.x * 2.) * 0.6
                   + sin(position.x * 0.014 - breeze.x * 3.) * 0.4;
        vMapUv.x -= bend * (0.48 * wave + 0.26 * breeze.y) / ${this.art.columns.length}.;`,
        )
    }
  }

  private replace(mesh: THREE.Mesh, strips: Strips, cuts: Effect[], time: number) {
    const previous = mesh.geometry
    mesh.geometry = strips.build()
    const slices = cuts.length ? blastSlices(previous, cuts, mesh.material === this.edges) : undefined
    previous.dispose()
    if (!slices) return
    const show = openingStrips(slices, cuts)
    if (show(0)) {
      const old = new THREE.Mesh(slices, mesh.material)
      old.position.z = 0.5
      this.root.add(old)
      this.openings.push({ mesh: old, start: time, show })
    } else slices.dispose()
  }

  sync(t: Terrain, effects: Effect[], time: number, wind = 0) {
    this.breeze.value.set(time, wind)
    const fresh = t !== this.current || t.revision < this.revision
    if (this.openings.length)
      this.openings = this.openings.filter(({ mesh, start, show }) => {
        if (!fresh && show(time - start)) return true
        mesh.removeFromParent()
        mesh.geometry.dispose()
        return false
      })
    if (!fresh && t.revision === this.revision) return
    if (fresh) this.lastCut = 0
    const cuts = effects.filter((e) => e.kind === 'crater' && e.id > this.lastCut)
    this.lastCut = cuts.at(-1)?.id ?? this.lastCut
    if (fresh) cuts.length = 0
    for (let start = 0; start < t.width; start += SLICE) {
      const stop = Math.min(start + SLICE, t.width)
      // Include the neighbouring turf when a blast straddles a chunk seam.
      if (!fresh && !t.changedAt.subarray(Math.max(0, start - 10), stop + 10).some((n) => n > this.revision))
        continue
      const face = new Strips(t.width, t.height),
        grass = new Strips(t.width, t.height)
      for (let x = start; x < stop; x++) {
        let y = 0
        const layers = this.art.columns[x]
        while (y < t.height) {
          if (!t.data[y * t.width + x]) {
            y++
            continue
          }
          const top = y
          while (y < t.height && t.data[y * t.width + x]) y++
          const base = y,
            natural = layers.some((layer) => layer.top === top),
            intact = layers.find((layer) => layer.bottom === base - 1)
          // Never sample a sliver of buried turf as a dangling root. Very thin
          // tips should end exactly on the underlying collision silhouette.
          if (intact && base - intact.top > 29 && base - top > 12) grass.add(x, base, base + 58, -18, -23)
          let underside = Math.max(top, base - 8)
          if (natural) {
            let reach = 1
            while (reach < 10 && t.solid(x - reach, top + 4) && t.solid(x + reach, top + 4)) reach++
            grass.add(x, top - 3 - reach * 2.5, top, -6, -10)
            grass.add(x, top, Math.min(base, top + 3 + reach * 2.5), -10, -10)
            face.add(x, top, underside, FACE_Z, FACE_Z)
          } else {
            // A broken lip has a thin dark contour, a sunlit ledge, then
            // ambient shadow over the newly exposed soil or bedrock.
            const lip = Math.min(base, top + 9 + Math.round(Math.sin(x * 0.22) + Math.cos(x * 0.53)))
            const seam = Math.min(base, lip + 5)
            const light = t.data[top * t.width + x] === 2 ? 2.45 : 1.95
            face.add(x, top, Math.min(lip, top + 2), -48, -45, 0.26, 0.58)
            face.add(x, top + 2, lip, -45, FACE_Z, light * 1.34, light * 0.71)
            face.add(x, lip, seam, FACE_Z, FACE_Z, 0.34, 0.89)
            face.add(x, seam, underside, FACE_Z, FACE_Z, 0.89, 1)
            underside = Math.max(seam, underside)
          }
          face.add(x, underside, base, FACE_Z, -28, 1, intact ? 0.62 : 0.22)
        }
      }
      const c = this.chunks[start / SLICE]
      if (!c) {
        const f = new THREE.Mesh(face.build(), this.fronts)
        const g = new THREE.Mesh(grass.build(), this.edges)
        this.chunks.push({ face: f, grass: g })
        this.root.add(f, g)
      } else {
        this.replace(c.face, face, cuts, time)
        this.replace(c.grass, grass, cuts, time)
      }
    }
    this.current = t
    this.revision = t.revision
  }

  dispose() {
    this.fronts.dispose()
    this.edges.dispose()
    this.art.rock.dispose()
    this.art.grass.dispose()
    for (const { mesh } of this.openings) mesh.geometry.dispose()
    for (const { face, grass } of this.chunks) {
      face.geometry.dispose()
      grass.geometry.dispose()
    }
  }
}
