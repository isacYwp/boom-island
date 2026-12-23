import * as T from 'three'

type Point = [number, number, number]
/** x, y, z, width perpendicular to path, optional depth */
export type Section = [number, number, number, number, number?]
const tau = Math.PI * 2

/**
 * Combine the solid details of each moving part. With vertex colours we need one
 * shaded draw per joint (plus a silhouette pass), even for the goggles or face.
 */
export class Part {
  private xyz: number[] = []
  private normals: number[] = []
  private colours: number[] = []
  private indices: number[] = []
  private edges: number[] = []
  private edgeIndices: number[] = []

  private add(g: T.BufferGeometry, colour: number, edge: number) {
    const c = new T.Color(colour)
    const pos = g.getAttribute('position'),
      norm = g.getAttribute('normal')
    const start = this.xyz.length / 3
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const nx = norm.getX(i),
        ny = norm.getY(i),
        nz = norm.getZ(i)
      this.xyz.push(x, y, z)
      this.normals.push(nx, ny, nz)
      this.colours.push(c.r, c.g, c.b)
      this.edges.push(x + edge * nx, y + edge * ny, z + edge * nz)
    }
    const idx = g.getIndex()
    for (let i = 0; i < (idx?.count ?? pos.count); i++) {
      const id = start + (idx ? idx.getX(i) : i)
      this.indices.push(id)
      if (edge) this.edgeIndices.push(id)
    }
    g.dispose()
  }

  oval(c: number, pos: Point, radius: Point, edge = 0, roll = 0, yaw = 0, pitch = 0) {
    const size = Math.max(...radius)
    const n = size > 7 ? 28 : size > 2 ? 16 : 10
    const g = new T.SphereGeometry(1, n, Math.ceil(n * 0.67)).scale(...radius)
    g.rotateX(pitch)
      .rotateY(yaw)
      .rotateZ(roll)
      .translate(...pos)
    this.add(g, c, edge)
  }

  block(c: number, pos: Point, size: Point, roll = 0, yaw = 0, pitch = 0) {
    const g = new T.BoxGeometry(...size)
      .rotateX(pitch)
      .rotateY(yaw)
      .rotateZ(roll)
      .translate(...pos)
    this.add(g, c, 0)
  }

  /** Folded sheets in the side-on camera. Keep the lit face towards local +Z. */
  panel(c: number, a: Point, b: Point, d: Point) {
    const g = new T.BufferGeometry()
    const front = (b[0] - a[0]) * (d[1] - a[1]) > (d[0] - a[0]) * (b[1] - a[1])
    g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...d], 3))
    g.setIndex(front ? [0, 1, 2] : [0, 2, 1])
    g.computeVertexNormals()
    this.add(g, c, 0)
  }

  /** A stepped barrel with local axis +X. */
  barrel(c: number, from: number, to: number, r0: number, r1 = r0, edge = 0, offsetY = 0) {
    const g = new T.CylinderGeometry(r1, r0, to - from, 24)
    g.rotateZ(-Math.PI / 2).translate((to + from) * 0.5, offsetY, 0)
    this.add(g, c, edge)
  }

  /**
   * Varying elliptical sections swept along a curve. The +Z side faces the
   * player, so we control depth separately from the silhouette. Useful for
   * sculpting locks of hair, shoes, lapels and sleeves alike.
   */
  sweep(c: number, sections: Section[], edge = 0, sides = 12) {
    // Round the bends on locks, cuffs and fabric with interpolated cross sections.
    if (sections.length > 2 && sections.length < 11) sections = smoothPath(sections)
    const vertices: number[] = [],
      indices: number[] = []
    const last = sections.length - 1
    for (let i = 0; i <= last; i++) {
      const [x, y, z, w, d = w] = sections[i]
      const prev = sections[Math.max(0, i - 1)],
        next = sections[Math.min(last, i + 1)]
      const angle = Math.atan2(next[1] - prev[1], next[0] - prev[0])
      const nx = -Math.sin(angle),
        ny = Math.cos(angle)
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides,
          r = Math.cos(a) * w
        vertices.push(x + r * nx, y + r * ny, z + Math.sin(a) * d)
        if (i === last) continue
        const id = i * sides + j,
          n = i * sides + ((j + 1) % sides)
        indices.push(id, n, n + sides, id, n + sides, id + sides)
      }
    }
    for (let i = 1; i < sides - 1; i++) {
      const base = last * sides
      indices.push(0, i + 1, i, base, base + i, base + i + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    this.add(g, c, edge)
  }

  finish(parent: T.Object3D, materials: ActorMaterials, name: string) {
    const joint = new T.Group()
    joint.name = name
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colours, 3))
    geo.setIndex(this.indices)
    joint.add(new T.Mesh(geo, materials.paint))
    if (this.edgeIndices.length) {
      const outline = new T.BufferGeometry()
      outline.setAttribute('position', new T.Float32BufferAttribute(this.edges, 3))
      outline.setIndex(this.edgeIndices)
      joint.add(new T.Mesh(outline, materials.edge))
    }
    parent.add(joint)
    return joint
  }
}

function smoothPath(path: Section[]) {
  const result: Section[] = []
  for (let i = 1; i < path.length; i++) {
    const a = path[Math.max(0, i - 2)],
      b = path[i - 1],
      c = path[i],
      d = path[Math.min(path.length - 1, i + 1)]
    const mid: Section = [0, 0, 0, 0, 0]
    for (let j = 0; j < 5; j++) {
      const value = (9 * ((b[j] ?? b[3]) + (c[j] ?? c[3])) - (a[j] ?? a[3]) - (d[j] ?? d[3])) / 16
      mid[j] = j < 3 ? value : Math.max(0.045, value)
    }
    result.push(b, mid)
  }
  result.push(path[path.length - 1])
  return result
}

export class ActorMaterials {
  readonly pulse = new T.Vector2()
  // A deliberately broad band of reflected sky, warm key and fine sunlit
  // contour keep colours readable when a face is only twenty pixels across.
  readonly paint = new T.ShaderMaterial({
    vertexColors: true,
    toneMapped: false,
    uniforms: { pulse: { value: this.pulse } },
    vertexShader: `
      varying vec3 n;
      varying vec3 base;
      void main(){
        n=normalMatrix*normal;
        base=color.rgb;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader: `
      varying vec3 n;
      varying vec3 base;
      uniform vec2 pulse;
      void main(){
        vec3 normal = normalize(n);
        float key=dot(normal,vec3(-.46,.72,.52));
        vec3 shade=mix(vec3(.51,.43,.60),vec3(1.08,1.,.94),smoothstep(-.22,.04,key));
        float rim=pow(1.-clamp(normal.z,0.,1.),2.);
        float back=smoothstep(.08,.89,normal.y-.37*normal.x);
        float spec=dot(normal,vec3(-.26,.49,.83));
        vec3 lit=base*shade+vec3(.035,.037,.068)*base.b;
        lit+=vec3(.10,.074,.052)*smoothstep(.91,.98,spec);
        lit+=vec3(.49,.26,.09)*rim*back;
        lit+=base*vec3(.27,.22,.13)*smoothstep(.7,.78,key);
        lit+=vec3(.22,.12,.026)*pulse.y*rim;
        gl_FragColor=vec4(mix(lit,vec3(1.,.43,.30),pulse.x*.72),1.);
        #include <colorspace_fragment>
      }`,
  })
  readonly edge = new T.MeshBasicMaterial({ color: 0x361830, side: T.BackSide, toneMapped: false })
  dispose() {
    this.paint.dispose()
    this.edge.dispose()
  }
}

const skin = 0xffc491,
  milk = 0xffedc8,
  gold = 0xffb336,
  brown = 0x90442a
const pants = 0x353256,
  leather = 0x482939

export function sculptFace(female: boolean) {
  const p = new Part()
  const dark = female ? 0x762938 : 0x262244
  const hair = female ? 0xc3542a : 0x3e416a
  const light = female ? 0xffac58 : 0x8c89c2
  p.oval(dark, [-0.5, 1, -2], [12.6, 12.4, 10], 0.64)
  // Recessed outline and ears frame the interchangeable painted expression.
  p.oval(0x722837, [0, -0.5, -0.14], [11.33, 10.65, 9.45], 0.52)
  for (const i of [-1, 1]) {
    p.oval(skin, [10.35 * i, -2, 1], [2.76, 3.3, 2.3], 0.48)
    p.oval(0xdd6b52, [11 * i, -2.3, 2.7], [1.24, 1.86, 0.68])
    p.oval(gold, [11.1 * i, -4.61, 2.61], [0.82, 0.82, 0.79], 0.19)
  }

  // Large silhouette locks are visible even at the normal 75 px gameplay size.
  p.oval(hair, [0, 6.4, -0.8], [12.6, 8.2, 10.7], 0.56)
  if (female) {
    p.sweep(
      hair,
      [
        [-4, 11, 3, 5],
        [-8, 7, 5, 4.7],
        [-11, 3, 4, 3],
        [-11, -1, 4, 2],
        [-9, -5, 5, 0.08],
      ],
      0.25,
    )
    p.sweep(
      hair,
      [
        [4, 11, 2, 5],
        [8, 6, 5, 4],
        [9, 1, 5, 2.6],
        [9, -1, 6, 1],
        [8, -4, 7, 0.1],
      ],
      0.3,
    )
    p.sweep(
      dark,
      [
        [-9, 6, 0, 3.4],
        [-12, 2, 0, 2.6],
        [-13, -2, 0, 2],
        [-12, -6, -1, 1],
        [-10, -8, -1, 0.15],
      ],
      0.38,
    )
    p.sweep(
      hair,
      [
        [3, 9, 5, 3.8],
        [1, 7, 8.7, 3.5],
        [-1, 5.6, 9.4, 2.6],
        [-3.4, 4, 9.9, 1.3],
        [-5.9, 3, 9.3, 0.08],
      ],
      0.2,
    )
    p.sweep(
      hair,
      [
        [2, 10, 6, 3.2],
        [5, 7, 8.3, 2.6],
        [7, 4.8, 8.1, 1.45],
        [7.6, 1.7, 7.5, 0.1],
      ],
      0.22,
    )
    p.sweep(
      hair,
      [
        [-1, 10, 7, 3],
        [-4.7, 7, 8.3, 3],
        [-7.6, 5, 7.9, 2.2],
        [-10, 3, 6, 0.12],
      ],
      0.23,
    )
    p.sweep(light, [
      [-2, 8, 11, 0.15],
      [-4, 6.9, 11.6, 0.52],
      [-6, 5.9, 10.3, 0.08],
    ])
    p.sweep(light, [
      [-5, 12, 6, 0.23],
      [-9, 9, 7, 0.7],
      [-11, 6.7, 6.4, 0.16],
    ])
    // Brass goggles with leather strap, inset sapphire lenses and sky glints.
    p.sweep(brown, [
      [-11, 1, -4, 1.4],
      [-12.4, 5, 1, 1.55],
      [-10, 8, 6, 1.5],
      [-6, 9.4, 9, 1.45],
    ])
    p.block(gold, [0, 9.75, 10.35], [4, 1.75, 1.8])
    for (const i of [-1, 1]) {
      const yaw = i * 0.36
      p.oval(0x653327, [i * 4.95, 10.4, 7.55], [5.55, 4.9, 2.8], 0.51, 0.12 * i, yaw, -0.55)
      p.oval(gold, [i * 5.2, 11.25, 9], [5.25, 4.45, 2.1], 0.25, 0.12 * i, yaw, -0.55)
      p.oval(0x1c3f75, [i * 5.55, 12, 10.2], [4, 3.25, 1.55], 0, 0.12 * i, yaw, -0.55)
      p.oval(0x2491e8, [i * 5.65, 12.25, 10.7], [3.48, 2.7, 1.35], 0, 0.12 * i, yaw, -0.55)
      p.oval(0xf8ffff, [i * 5.35 - 1, 13.4, 11.68], [1.78, 0.72, 0.45], 0, 0.42, yaw, -0.55)
    }
    // Lacquered strap on the temple and light caught in the fringe.
    p.block(0x773423, [-11.94, 5.09, 3.43], [4.7, 3.14, 1.82], 0.68, -0.7)
    p.block(gold, [-12.24, 5.04, 4.1], [3.76, 2.56, 1.55], 0.68, -0.7)
    p.block(brown, [-12.51, 5.08, 4.74], [2.17, 1.27, 1.3], 0.68, -0.7)
    p.sweep(light, [
      [-11, -0.7, 6.7, 0.12],
      [-10.8, 2.4, 7.93, 0.56],
      [-9.7, 4.15, 9.12, 0.12],
    ])
    // Hair tie behind the goggles.
    p.oval(gold, [-9, 8, -5], [3.6, 4.2, 4], 0.31)
  } else {
    // Wind-swept indigo fringe, slightly asymmetric.
    p.sweep(
      hair,
      [
        [-3, 13, 0, 2.41],
        [-9, 11, 3, 4.34],
        [-14, 8, 4, 2.17],
        [-18, 10, 4, 0.05],
      ],
      0.38,
    )
    p.sweep(light, [
      [-5, 13, 6.3, 0.19],
      [-10, 11, 7.48, 0.57],
      [-14, 9.4, 5, 0.19],
    ])
    p.sweep(
      hair,
      [
        [4, 8, 6, 3.45],
        [1, 7, 8.2, 3.5],
        [0, 4.6, 9.6, 2.6],
        [-0.5, 2.3, 10, 1.6],
        [-2, 0.2, 10.45, 0.05],
      ],
      0.29,
    )
    p.sweep(
      hair,
      [
        [-1, 10, 6, 4],
        [-5, 8, 8, 3.8],
        [-8.4, 4, 7.3, 2.86],
        [-10, 1, 6, 1.15],
        [-9.6, -2, 5.75, 0.1],
      ],
      0.35,
    )
    p.sweep(
      hair,
      [
        [3, 11, 4, 4.2],
        [8, 7, 7, 3.1],
        [10.2, 4, 6, 2],
        [10, -1, 6, 0.12],
      ],
      0.3,
    )
    p.sweep(
      hair,
      [
        [-1, 11, 1, 3],
        [-6, 11, 2, 4],
        [-11, 10, 3, 3],
        [-15, 12, 2, 1.9],
        [-16, 14, 1, 0.15],
      ],
      0.38,
    )
    p.sweep(
      hair,
      [
        [-8, 8, 1, 4],
        [-10, 6, 1, 3.5],
        [-15, 4, 1, 2.2],
        [-18, 5, 2, 0.08],
      ],
      0.4,
    )
    p.sweep(
      hair,
      [
        [-8, 6, -4, 4],
        [-12, 2, -3, 3],
        [-14, -0.8, -4, 1.9],
        [-17, -1, -3, 0.1],
      ],
      0.4,
    )
    p.sweep(
      dark,
      [
        [-8, 2, -4, 4],
        [-11, -3, -4, 2.9],
        [-14, -6, -4, 0.07],
      ],
      0.3,
    )
    p.sweep(
      hair,
      [
        [4, 11, 1, 3.7],
        [1, 14, 3, 2.7],
        [-3, 15, 2, 1.6],
        [-5, 17.7, 1, 0.08],
      ],
      0.25,
    )
    p.sweep(
      hair,
      [
        [3, 9, 1, 3.6],
        [9, 9, 2, 3],
        [12, 11, 1, 1.4],
        [13, 14, 1, 0.11],
      ],
      0.23,
    )
    p.sweep(light, [
      [-11, 12, 5, 0.1],
      [-7, 12, 7, 0.75],
      [-3, 11.4, 9, 0.17],
    ])
    p.sweep(light, [
      [-6, 8, 11.5, 0.22],
      [-3, 9.7, 11, 0.66],
      [0, 9.6, 11, 0.06],
    ])
    p.sweep(light, [
      [1, 8, 12, 0.1],
      [2.9, 9.8, 10, 0.61],
      [5, 9.5, 10, 0.18],
    ])
  }
  return p
}

export function ponytail() {
  const p = new Part()
  p.sweep(
    0xc2562c,
    [
      [0, 1, 0, 1.35],
      [-4, 8, 0.5, 2.12],
      [-10, 11, 0, 1.45],
      [-14, 8.5, 0, 0.61],
      [-14, 7, 0.1, 0.08],
    ],
    0.3,
  )
  p.sweep(0xf89848, [
    [-1, 4, 0.1, 0.15],
    [-4, 10, 1.8, 0.64],
    [-9, 11.76, 1.25, 0.1],
  ])
  p.sweep(
    0x863323,
    [
      [1, 1, 0, 2],
      [-4, 4, 0, 4.5],
      [-10, 3, 0, 6.4],
      [-13, -2, 0.5, 6],
      [-15, -8, 1, 4.25],
      [-17, -12, 0.5, 3],
      [-20, -15, 0.5, 1.9],
      [-23, -14, 0, 0.1],
    ],
    0.46,
    12,
  )
  p.sweep(
    0xc85928,
    [
      [1, 1, 0, 1.3],
      [-5, 5, 0.5, 3.6],
      [-9, 4, 3, 4],
      [-12, 1, 4, 3.1],
      [-14, -4, 5, 2],
      [-14, -8, 5, 0.1],
    ],
    0.22,
  )
  p.sweep(
    0xaf4822,
    [
      [-9, 2, 2, 3],
      [-11, -4, 3, 3.8],
      [-12, -10, 2, 3.5],
      [-11, -15, 1, 2.1],
      [-8, -17, 0, 0.07],
    ],
    0.31,
  )
  p.sweep(0xff9c4d, [
    [-4, 6.5, 4, 0.08],
    [-7, 7, 5, 0.54],
    [-10, 5, 6, 0.15],
  ])
  return p
}

const orange = 0xff791d,
  teal = 0x128c79,
  scarf = 0xff3733

/** The little mail logo is built from solids so it follows the object at any zoom. */
export function badge(p: Part, x: number, y: number, z: number, k: number) {
  p.block(milk, [x, y, z], [5 * k, 3.6 * k, 0.45])
  for (const i of [-1, 1]) {
    p.block(0xd46529, [x + i * 1.18 * k, y + 0.55 * k, z + 0.3], [3.18 * k, 0.38 * k, 0.19], 0.73 * i)
    p.sweep(milk, [
      [x + i * 2.5 * k, y, z, 1.17 * k, 0.19],
      [x + i * 4 * k, y + 0.42 * k, z, 0.9 * k, 0.15],
      [x + i * 5.3 * k, y + 1.7 * k, z, 0.08, 0.16],
    ])
  }
}

export function jacket(female: boolean) {
  const p = new Part()
  const cloth = female ? orange : teal
  // pelvical joint, fitted belt, flight jacket and two lapels
  p.oval(pants, [0, 0.4, 0], [6.6, 5.2, 5.4], 0.55)
  p.sweep(
    leather,
    [
      [0, 2, 0, 6.4, 5.1],
      [0, 4.45, 0, 6.5, 5.1],
    ],
    0.32,
    14,
  )
  p.block(gold, [2.2, 3.3, 5.15], [3.4, 2.4, 1])
  p.sweep(
    milk,
    [
      [0, 4.15, 0, 6.6, 5.25],
      [0, 6, 0, 6.7, 5.5],
    ],
    0.29,
    14,
  )
  p.sweep(
    cloth,
    [
      [0, 5.25, 0, 6.6, 5.3],
      [0, 10, 0, 7, 5.85],
      [0, 14, 0, 8.25, 5.8],
      [0, 17, 0, 7.7, 5.3],
      [0, 19, 0, 3.85, 4.4],
    ],
    0.55,
    14,
  )
  p.sweep(pants, [
    [2, 4.55, 5.25, 1.8, 0.31],
    [2, 11, 5.65, 2.2, 0.38],
    [2, 17, 5.6, 2.9, 0.52],
  ])
  for (const i of [-1, 1]) {
    p.sweep(milk, [
      [2 + i * 1.9, 5, 5.65, 0.49, 0.56],
      [2 + i * 2.2, 11.5, 5.78, 0.52, 0.5],
      [2 + i * 3.9, 17.8, 4.7, 1.3, 1.1],
    ])
  }
  p.oval(skin, [0, 19.2, 0], [3.9, 4, 3.9])
  if (female) {
    p.oval(0xae1517, [-1, 18.6, 0], [9.25, 3.45, 7.1], 0.54, -0.13)
    p.oval(scarf, [-1.8, 20.1, 0], [8.7, 2.9, 7.5], 0.41, -0.12)
    p.oval(0xf83820, [0.7, 18.6, 5.4], [6.44, 2.03, 2.6], 0.24, 0.18)
    p.oval(0xda1f18, [-8, 18.75, 1], [3, 2.8, 3.45], 0.4)
    p.block(brown, [-5.1, 0.2, 2.8], [5, 5.8, 4.8], -0.16)
    p.block(0x9e4c24, [-5.25, 1.4, 4.6], [5.3, 3.3, 2], -0.16)
    p.block(gold, [-5, 0.37, 5.76], [1.2, 1.5, 0.35], -0.16)
  } else {
    p.oval(0x125650, [-5, 17.4, -1], [8.2, 5.9, 7.35], 0.48, -0.3)
    p.oval(teal, [-4.2, 19, 1], [8.9, 3.5, 7.9], 0.43, -0.37)
    p.sweep(milk, [
      [-10.5, 21.1, 3.3, 1.35],
      [-5, 19.9, 7.4, 1.21],
      [1.4, 15, 7.3, 1],
      [7.1, 18.8, 3.3, 1.4],
    ])
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4
      p.oval(gold, [1.5 + Math.cos(a) * 1.7, 15.1 + Math.sin(a) * 1.7, 7.85], [1.9, 0.99, 0.65], 0.1, a)
    }
    p.oval(0xffd955, [1.5, 15.1, 8.4], [1.1, 1.1, 1.1])
  }
  return p
}

/** Free ends and hem are animated independently of the upper body. */
export function looseCloth(female: boolean) {
  const p = new Part()
  if (female) {
    p.sweep(
      0xb9171d,
      [
        [0, 0, 0, 1.85, 0.91],
        [-8, -1, 0, 2.5, 0.93],
        [-19, -5, 1, 2.6, 0.92],
        [-24, -4.2, 1, 2.3, 0.88],
        [-29, -2.2, 1, 0.05, 0.28],
      ],
      0.37,
    )
    p.sweep(
      scarf,
      [
        [0, 0, 0, 1.7, 1.22],
        [-8, 3.3, -1, 2.8, 1.1],
        [-18, 6.6, -2, 3.4, 1.4],
        [-23, 6, -2, 3.2, 0.97],
        [-30, 2, -3, 0.09, 0.17],
      ],
      0.32,
    )
    p.sweep(0xff5632, [
      [-4, 3, 0.45, 0.28, 0.22],
      [-13, 6, 0.44, 0.63, 0.25],
      [-19, 7.8, -0.41, 0.45, 0.22],
      [-23, 7, -0.9, 0.08, 0.15],
    ])
  } else {
    p.sweep(
      teal,
      [
        [2, 1.4, 0, 4.75, 4.35],
        [0.8, -4, 0, 5.5, 4.2],
        [-3, -11.5, 0.5, 5.8, 4.5],
        [-8, -17.8, 0, 3.9, 3],
        [-10.2, -18.2, 0, 0.25, 0.45],
      ],
      0.55,
    )
    p.sweep(milk, [
      [1, 1.6, 3, 0.72],
      [-0.2, -4, 4.33, 0.98],
      [-3, -11, 4.88, 0.92],
      [-10, -19, 1.2, 1.04],
    ])
    p.sweep(0xfa913e, [
      [-6.1, -6, 1.09, 0.74],
      [-4, -10, 4.88, 0.92],
      [-1.5, -14, 4.55, 0.91],
    ])
  }
  return p
}

// The centreline of each rigid limb runs from local y=0 to y=1, stretched
// by the pose solver below the rotating pivot. Real geometry is in world units.
export function upperArm(female: boolean) {
  const p = new Part()
  p.oval(female ? orange : teal, [0, 3.5, 0], [4.15, 5.3, 4.1], 0.48)
  p.sweep(
    milk,
    [
      [0, 5.7, 0, 4.16],
      [0, 6.9, 0, 4.4],
      [0, 8.2, 0, 4.12],
    ],
    0.26,
    12,
  )
  if (female) badge(p, 0, 2.65, 4.1, 0.56)
  else
    p.sweep(gold, [
      [-1.35, 0.3, 3.77, 0.37],
      [0.2, 2.6, 4.18, 0.36],
      [1.9, 2.3, 3.8, 0.3],
    ])
  return p
}

export function lowerArm() {
  const p = new Part()
  p.sweep(
    skin,
    [
      [0, -0.75, 0, 2.81],
      [0, 4.82, 0, 2.42],
      [0, 8, 0, 1.9],
    ],
    0.35,
  )
  p.sweep(
    leather,
    [
      [0, 5.2, 0, 2.68],
      [0, 6.8, 0, 2.8],
      [0, 8, 0, 2.56],
    ],
    0.29,
  )
  return p
}

export function glove() {
  const p = new Part()
  p.oval(leather, [0, 0, 0], [3.46, 3.5, 3.3], 0.37)
  for (let j = -1; j <= 1; j++) {
    p.oval(skin, [j * 1.65, 1.13, 2.35], [0.97, 1.97, 0.95], 0, 0.06 * j)
  }
  p.oval(0xffbb83, [2.55, 1.37, 0.2], [1.83, 1.27, 1.6], 0.18, 0.82)
  return p
}

export function leg(upper: boolean) {
  const p = new Part()
  if (upper) {
    p.sweep(
      pants,
      [
        [0, -1.5, 0, 3.4],
        [0, 3.35, 0, 4.62],
        [0, 9, 0, 4],
        [0, 12.75, 0, 3.61],
      ],
      0.48,
      12,
    )
    p.block(0x252141, [0, 6, 3.6], [4.89, 4.4, 1.75])
    p.block(0x474668, [0, 4.71, 4.37], [5.1, 1.8, 1])
    p.oval(0xc98537, [0, 4.97, 4.99], [0.4, 0.4, 0.34])
  } else {
    p.sweep(
      0x302e50,
      [
        [0, -1.3, 0, 3.42],
        [0, 2, 0, 4.13],
        [0, 6.8, 0, 3.66],
        [0, 11.8, 0, 3.1],
      ],
      0.51,
      12,
    )
    p.sweep(0x494568, [
      [-3, 2.1, 2, 0.61],
      [0, 2.2, 4.12, 0.44],
      [3, 1.1, 2, 0.09],
    ])
  }
  return p
}

export function boot() {
  const p = new Part()
  p.sweep(
    brown,
    [
      [0, -4.2, 0, 3.55],
      [0, 0, 0, 3.29],
      [0, 4.4, 0, 3.9],
    ],
    0.35,
    12,
  )
  p.oval(0x8b4627, [1.8, -2.1, 0], [6.01, 2.75, 3.79], 0.41)
  p.oval(0x392534, [1.75, -4.32, 0], [6.36, 1.03, 4.03], 0.28)
  p.sweep(
    milk,
    [
      [0, 3.3, 0, 4.07],
      [0, 4.17, 0, 4.3],
      [0, 6.26, 0, 4.19],
    ],
    0.35,
    12,
  )
  for (const h of [0, 1]) {
    p.block(0xffca74, [2.16, 0.2 + 1.73 * h, 2.62], [2.75, 0.77, 0.77], 0.22)
  }
  return p
}

/** Barrel points along local +X. The muzzle centre matches the simulation at (44,0). */
export function mailCannon() {
  const p = new Part()
  p.block(0x663521, [4.6, -4, 0], [4.9, 10.4, 4.8], -0.3)
  p.barrel(0x763428, -0.8, 10, 3.7, 4.75, 0.35)
  p.barrel(0xcd6128, 0, 2, 4.71, 4.75, 0.35)
  p.barrel(gold, 8, 12, 5.4, 6.55, 0.29)
  p.barrel(0xae2914, 12, 36, 6.7, 7.72, 0.48)
  p.barrel(0xf1471f, 13, 35, 6.8, 7.8)
  p.barrel(milk, 12, 16.9, 6.93, 7.12, 0.24)
  p.barrel(gold, 17, 18.1, 7.17)
  p.barrel(milk, 35, 41, 7.81, 8.1, 0.25)
  p.barrel(0xde671f, 39.94, 41.31, 8.43, 8.67)
  p.barrel(gold, 40.7, 44, 8.63, 8.63, 0.32)
  p.barrel(0xffe97c, 43.04, 44, 8.85, 8.84)
  p.sweep(0xfff7c7, [
    [35, 5.61, 5.61, 0.05],
    [38, 5.71, 5.85, 0.73],
    [43.63, 6.03, 6.56, 0.17],
  ])
  p.barrel(0x502131, 44.01, 44.16, 7.4)
  p.block(0x965027, [18, -7, 0], [11.72, 2.52, 4], 0.09)
  p.block(gold, [18.35, -8.2, 0], [9.04, 1.2, 3.5])
  p.block(gold, [20, 7.3, 0], [3, 2.8, 3])
  p.block(0x592d26, [20, 8.64, 0], [3.7, 1.1, 2.8])
  p.sweep(0xff9f56, [
    [18, 4.5, 5.4, 0.06],
    [26, 5.12, 5.52, 0.64],
    [34, 5.5, 5.51, 0.13],
  ])
  badge(p, 26.48, 0.3, 7.59, 1.51)
  for (const i of [14, 38, 42]) p.oval(gold, [i, 1.3, i === 14 ? 7.1 : 8.08], [0.73, 0.73, 0.69])
  return p
}
