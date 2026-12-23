import * as THREE from 'three'
import { Terrain } from '../core/terrain'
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

// The paint is made once per unique prop. Repeated pinwheels share both
// geometry and texture, but keep independent anchors in the terrain.
function prop(g: Brush, w: number, h: number, base = h / 2) {
  const map = texture(g)
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.42 })
  // The supply kit belongs to the effects graph, which disposes its materials.
  mat.addEventListener('dispose', () => map.dispose())
  const geometry = new THREE.PlaneGeometry(w, h).translate(0, base - h / 2, 0)
  return new THREE.Mesh(geometry, mat)
}

function rounded(
  g: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: Fill,
  edge?: string,
  width = 1,
) {
  const p = new Path2D()
  p.roundRect(x, y, w, h, r)
  shape(g, p, fill, edge, width)
}

function mailbox() {
  const g = sheet(52, 66, 2.5)
  const outline = '#62352e'
  rounded(g, 20, 30, 9, 34, 1, gradient(g, 20, 0, 9, 0, '#dca353', '#996039', '#73432d'), outline, 2)
  stroke(g, 'M22 49 L23 40 M26 57 L25 54 26 44', '#633422', 0.8)
  rounded(g, 6, 35, 37, 5, 2, '#a35326', outline, 2)
  stroke(g, 'M8 37 L41 37', '#ffc85f', 1.5)
  shape(
    g,
    'M8 35 L8 22 Q8 12 17 12 L31 12 Q41 12 41 22 L41 35Z',
    gradient(g, 0, 12, 0, 23, '#ffa436', '#ef4529', '#b22f22'),
    outline,
    2,
  )
  stroke(g, 'M11 21 Q11 14 18 14 L32 14', '#ffdb7b', 2)
  stroke(g, 'M33 14 Q39 15 39 24 L39 34', '#9e2c1f', 2)
  rounded(g, 15, 20, 17, 11, 1, '#fff4c9', '#9e3626', 1.4)
  stroke(g, 'M16 21 L23.5 27 31 21', '#d45226', 1.5)
  rounded(g, 34, 4, 3, 23, 1.5, '#ffb94b', '#92421c')
  shape(g, 'M35 4 L47 4 44 8 47 12 35 12Z', '#ffc73a', '#973926', 1.3)
  oval(g, '#9a3722', 35, 26, 3.2, 3.2)
  oval(g, '#fbd15b', 35, 25, 2, 2)
  for (const x of [12, 16, 22, 35]) leaf(g, '#698329', 23, 61, x - 23, -8 - (x % 5), 6)
  return prop(g, 52, 66, 60)
}

function pinwheel() {
  const g = sheet(38, 38, 3)
  g.translate(19, 19)
  for (let i = 0; i < 4; i++) {
    const warm = i % 2 === 0
    shape(g, 'M0 0 Q-10 -4 -9 -11 L0 -16Z', warm ? '#bb411e' : '#e0a355', '#883c22', 0.85)
    shape(
      g,
      'M0 0 Q-6 -4 -3 -11 L0 -16 Q3 -10 0 0Z',
      gradient(g, -2, -14, 1, 14, ...(warm ? ['#ffb044', '#ef441d'] : ['#fffde4', '#fff292'])),
    )
    stroke(g, 'M-9 -11 L0 -16 1 -11', warm ? '#ffc565' : '#fffdd6', 1)
    g.rotate(Math.PI / 2)
  }
  oval(g, '#712e16', 0, 0, 3.6, 3.6)
  oval(g, '#f6a12c', 0, 0, 2.7, 2.7)
  oval(g, '#fff8b8', -0.6, -1, 1.6, 1.3)
  return prop(g, 38, 38)
}

function post() {
  const g = sheet(32, 44, 2)
  rounded(g, 14, 7, 3, 35, 1, '#eab766', '#77512f', 1.2)
  shape(g, 'M1 40 Q4 30 10 31 Q14 31 17 40Z', gradient(g, 6, 31, 2, 9, '#cca779', '#785046'), '#644237')
  stroke(g, 'M5 34 L9 32 12 33', '#ffe2a2', 1.7)
  for (const x of [10, 19, 29]) leaf(g, '#7f9724', 14, 42, x - 14, -6 - (x % 5), 6)
  return prop(g, 32, 44, 40)
}

// Canopy masses are painted back to front. Each has a shaded underside,
// scalloped rim and a handful of bright leaves that follow the branch.
function crown(g: Brush, x: number, y: number, rx: number, ry: number, rng: () => number) {
  g.save()
  g.translate(x, y)
  g.scale(rx / 80, ry / 45)
  const paint = gradient(g, 8, -50, -9, 105, '#ebeb75', '#a7cb4a', '#689e37', '#438247', '#306350')
  const cloud = new Path2D()
  cloud.ellipse(0, 0, 79, 41, 0, 0, Math.PI * 2)
  for (let i = 0; i < 17; i++) {
    const a = (i * Math.PI * 2) / 17
    const u = Math.sin(a) * 69,
      v = Math.cos(a) * 33,
      r = 12 + rng() * 14
    cloud.moveTo(u + r, v)
    cloud.ellipse(u, v, r, 0.85 * r, 0, 0, Math.PI * 2)
  }
  shape(g, cloud, paint)
  for (let i = 0; i < 52; i++) {
    const a = rng() * Math.PI * 2,
      r = Math.sqrt(rng())
    const u = Math.cos(a) * 75 * r,
      v = Math.sin(a) * 40 * r
    const light = v < 0 ? '#fffc9548' : '#98d64132'
    const size = 8 + rng() * 11
    oval(g, rng() < 0.34 ? '#155b492d' : light, u, v, size, size * 0.66, (rng() - 0.5) * 1.3)
    const dx = rng() * 20 - 10
    const shade = v < -12 ? '#fff79c' : v < 11 ? '#cddf57' : '#8cbd3f'
    leaf(g, shade, u, v, dx - 8, -6 - rng() * 8, 5 + rng() * 5)
    leaf(g, shade, u, v, dx + 9, -4 - rng() * 8, 5 + rng() * 5)
    leaf(g, '#3266384c', u, v + 3, dx + 8, 8, 5)
  }
  g.restore()
}

function tree(side: number, seed: number) {
  const g = sheet(512, 544, 1.15)
  const rng = randomSource(seed)
  g.translate(256, 520)
  g.scale(side, 1)
  crown(g, -112, -360, 100, 61, rng)
  crown(g, 57, -313, 58, 39, rng)
  crown(g, 22, -414, 119, 67, rng)
  // A continuous curved outline leaves a clear window over the high ledges.
  const trunk = new Path2D(
    'M-57 12 Q-15 -4 -44 -60 C-99 -160 -49 -175 -56 -237 Q-89 -246 -131 -341 C-71 -252 -68 -277 -51 -267 Q-55 -316 -123 -361 Q-71 -349 -50 -331 Q-55 -376 -18 -442 Q-34 -379 -23 -333 Q34 -394 115 -393 Q-29 -356 -7 -252 Q6 -231 47 -328 Q45 -250 7 -229 Q-20 -212 -14 -172 Q-7 -128 7 -101 Q17 -68 54 -87 Q39 -59 18 -65 Q17 -20 77 7 Q31 1 20 -8 L30 13Z',
  )
  shape(
    g,
    trunk,
    gradient(g, -66, -60, 102, -22, '#5c4439', '#895741', '#ae7140', '#d39652', '#98613e'),
    '#5d4037',
    3,
  )
  g.save()
  g.clip(trunk)
  shape(g, 'M-69 16 C-6 -59 -110 -124 -32 -239 Q-72 -142 -12 -50 Q-1 -1 -44 12Z', '#4d344580')
  shape(g, 'M1 13 C-33 -65 -69 -170 -27 -223 C-61 -75 6 -101 1 13Z', '#643c32a8')
  shape(g, 'M38 15 Q-51 -87 -24 -191 Q-18 -80 85 0Z', '#ffc76966')
  shape(
    g,
    'M-178 -430 L130 -432 15 -230 Q-15 -198 -31 -156 L-73 -248Z',
    gradient(g, 0, -365, 21, 184, '#343b40', '#54423899', '#734c3f33'),
  )
  stroke(
    g,
    'M-21 10 Q9 -5 -33 -126 M-49 -190 Q-66 -121 -21 -54 M28 -16 Q-1 -59 -4 -86 M-22 -104 Q-46 -156 -13 -231 Q-16 -255 12 -325 M-35 -270 Q-27 -328 -100 -353',
    '#5d352f80',
    3.5,
  )
  stroke(
    g,
    'M20 -32 Q-11 -62 -14 -116 M-36 -86 Q-54 -128 -46 -161 M-13 -147 Q-38 -204 3 -221 M-11 -276 Q4 -316 65 -377 M-3 -241 Q16 -246 32 -286',
    '#ffce7b77',
    3,
  )
  oval(g, '#643d33', -23, -123, 8, 15, -0.26)
  oval(g, '#955534', -24, -122, 5.5, 12, -0.24)
  oval(g, '#52392e', -23, -124, 3, 9, -0.27)
  for (let i = 0; i < 85; i++) {
    const x = rng() * 102 - 63,
      y = -32 - rng() * 295
    oval(g, rng() < 0.63 ? '#85432366' : '#ffcb7169', x, y, 1 + rng() * 4, 3 + rng() * 8, rng() * 0.5 - 0.3)
  }
  g.restore()
  crown(g, -124, -377, 71, 47, rng)
  crown(g, 97, -371, 88, 48, rng)
  crown(g, -13, -418, 110, 61, rng)
  crown(g, 30, -366, 61, 44, rng)
  crown(g, 55, -306, 42, 28, rng)
  crown(g, 47, -85, 20, 12, rng)
  crown(g, -21, -19, 54, 26, rng)
  crown(g, 21, -10, 34, 17, rng)
  return prop(g, 512, 544, 520)
}

export function supplyKit() {
  const g = sheet(42, 40, 3)
  const rim = '#652a22'
  rounded(g, 14, 2, 14, 11, 3, '#ffd87a', rim, 2.4)
  rounded(g, 17, 5, 8, 6, 1, '#964623', rim)
  rounded(g, 4, 10, 34, 25, 4, gradient(g, 0, 17, 2, 18, '#ffe7a6', '#fff4c9', '#dd9855'), rim, 2.6)
  rounded(g, 3, 8, 36, 10, 3, gradient(g, 0, 8, 0, 10, '#ffb444', '#ff582f', '#c33721'), rim, 2)
  stroke(g, 'M6 10 L36 10', '#ffe796', 1.6)
  for (const x of [7, 31]) {
    rounded(g, x, 8, 4, 26, 1.5, gradient(g, x, 0, 4, 0, '#ffc35e', '#cf612e'), rim, 1.2)
    rounded(g, x - 1, 15, 6, 5, 1, '#ffc841', '#8d381e', 1.3)
    oval(g, rim, x + 2, 17.5, 1.3, 0.85)
    oval(g, '#ffed8f', x + 2, 31, 1, 1)
  }
  rounded(g, 12, 14, 18, 17, 5, '#fffad9', '#d88548', 1.1)
  shape(
    g,
    'M18.5 16 L23.5 16 23.5 20 27.5 20 27.5 25 23.5 25 23.5 29 18.5 29 18.5 25 14.5 25 14.5 20 18.5 20Z',
    '#ef3c1e',
  )
  return prop(g, 42, 40)
}

export class MeadowProps {
  readonly root = new THREE.Group()
  private anchors: { object: THREE.Object3D; x: number; y: number }[] = []
  private wheels: THREE.Mesh[] = []
  private trees = [tree(1, 37), tree(-1, 139)]
  private elapsed = 0
  private breeze = 0

  constructor() {
    const terrain = new Terrain()
    // Select the supporting island once. A destroyed prop must never jump
    // to the next island in the same column.
    const anchor = (x: number, z: number, obj: THREE.Object3D, fromY: number) => {
      const y = terrain.surface(x, fromY)
      this.anchors.push({ object: obj, x, y })
      this.root.add(obj)
      obj.position.set(x, -y - 2, z)
    }
    const main = 345,
      lower = 625
    anchor(549, -128, this.trees[0], main)
    this.trees[1].scale.set(1.03, 0.9, 1)
    anchor(1756, -128, this.trees[1], main)
    const box = mailbox()
    anchor(601, -42, box, main)
    anchor(1850, -42, box.clone(), lower)
    const stake = post(),
      sails = pinwheel()
    for (const [x, fromY] of [
      [702, 0],
      [1598, 0],
      [245, main],
      [644, main],
      [1178, main],
      [1692, main],
      [2088, main],
      [458, lower],
      [957, lower],
      [1342, lower],
      [1186, lower],
    ]) {
      const pin = stake.clone(),
        wheel = sails.clone()
      wheel.position.set(0, 32, 2)
      wheel.rotation.z = x * 0.117
      pin.add(wheel)
      this.wheels.push(wheel)
      anchor(x, -27, pin, fromY)
    }
  }

  sync(t: Terrain, dt: number, wind: number) {
    this.elapsed += dt
    this.breeze += (wind - this.breeze) * (1 - Math.exp(-dt * 4))
    for (const { object, x, y } of this.anchors) object.visible = t.solid(x, y)
    for (const wheel of this.wheels) wheel.rotation.z -= dt * this.breeze * 1.28
    this.trees.forEach((tree, i) => {
      tree.rotation.z = -0.0025 * this.breeze + 0.0035 * Math.sin(this.elapsed * 1.5 + 3 * i)
    })
  }

  dispose() {
    const materials = new Set<THREE.Material>()
    const geometries = new Set<THREE.BufferGeometry>()
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        geometries.add(o.geometry)
        materials.add(o.material)
      }
    })
    for (const geometry of geometries) geometry.dispose()
    for (const material of materials) material.dispose()
  }
}
