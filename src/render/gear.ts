import type { WeaponId } from '../core/weapons'
import { Part, badge, mailCannon, type Section } from './actor-parts'

const brass = 0xffaf25,
  mint = 0x03cfad,
  jade = 0x057b70,
  ruby = 0xe21f10,
  cream = 0xfff4d3

// Taper both the spiral and the steel underneath to the same point on +X.
function screw(p: Part, start: number, length: number, radius: number) {
  p.barrel(0x075762, start, start + length, radius, 0.05, 0.5)
  const coil: Section[] = []
  const bevel: Section[] = []
  for (let i = 0; i <= 48; i++) {
    const k = i / 48,
      a = k * 5 * Math.PI,
      r = (1 - k) * radius,
      band = 1.95 - 1.25 * k
    coil.push([start + k * length, Math.cos(a) * r, Math.sin(a) * r, band])
    const rim = r + band * 0.83
    bevel.push([start + k * length + band * 0.26, Math.cos(a) * rim, Math.sin(a) * rim, 0.54 - 0.36 * k])
  }
  p.sweep(0xff9c11, coil, 0.25)
  p.sweep(0xffdc62, bevel)
  p.barrel(0xffbf1b, start + length * 0.75, start + length, radius * 0.34, 0.05)
}

export function drillBit() {
  const p = new Part()
  screw(p, 27, 17, 7.4)
  return p
}

function drill() {
  const p = new Part()
  p.block(jade, [4, -4, 0], [5.5, 11, 5], -0.35)
  p.barrel(0x145358, -1, 10, 4, 5, 0.46)
  p.barrel(brass, 0, 2.2, 5)
  p.barrel(mint, 8, 26, 6.66, 8, 0.57)
  p.barrel(cream, 7.4, 10, 7, 7.25, 0.23)
  p.barrel(0x0b6971, 22.1, 25, 8.37, 8.45, 0.28)
  p.barrel(brass, 24, 27, 8.94, 9, 0.43)
  p.barrel(0xffed86, 26.1, 27.1, 9.08, 9.1)
  p.sweep(0x83fff5, [
    [9.5, 4.62, 5.65, 0.12],
    [14, 5.05, 5.51, 0.59],
    [22, 5.32, 6, 0.16],
  ])
  p.sweep(
    brass,
    [
      [11, 6, 0, 1.2],
      [12, 10, 0, 1.2],
      [21, 10, 0, 1.2],
      [22, 7, 0, 1.2],
    ],
    0.3,
  )
  p.block(0x914429, [16.5, 10, 0], [7.2, 2.9, 3])
  p.sweep(
    ruby,
    [
      [15, -5, 0, 1.7],
      [17, -9, 0, 1.7],
      [22, -10, 0, 1.7],
      [24, -7, 0, 1.7],
    ],
    0.32,
  )
  p.block(cream, [17, 0, 7.75], [6.3, 6.3, 1], Math.PI / 4)
  p.block(0x03676b, [17, 0, 8.4], [4.65, 4.65, 1], Math.PI / 4)
  p.oval(0x63fff0, [17, 0, 9], [1.94, 1.94, 1.02])
  p.oval(0xeaffff, [16.4, 0.5, 9.9], [0.63, 0.75, 0.31])
  return p
}

function leaves(p: Part, x: number, size: number) {
  for (const side of [-1, 1]) {
    p.sweep(
      side > 0 ? 0x93c81a : 0x519a17,
      [
        [x, 0, 0, 2 * size],
        [x - 4 * size, 5 * side * size, 0, 3.8 * size],
        [x - 10 * size, 7 * side * size, 1, 3 * size],
        [x - 15 * size, 5 * side * size, 1, 0.16],
      ],
      0.5,
    )
  }
  p.sweep(
    0x609f1c,
    [
      [x + 1, 0, 1, 2],
      [x - 5 * size, 0, 1, 2],
      [x - 10 * size, 2 * size, 1, 1],
    ],
    0.24,
  )
  p.sweep(0xd6e83e, [
    [x - 1 * size, 4.7 * size, 3 * size, 0.12],
    [x - 5 * size, 6.2 * size, 3.5 * size, 0.66 * size],
    [x - 12 * size, 6.2 * size, 3 * size, 0.08],
  ])
}

function chili() {
  const p = new Part()
  p.block(0x85321b, [5, -4, 0], [5, 11, 5], -0.35)
  leaves(p, 10, 1.05)
  p.barrel(0x983d1c, 6, 10, 6, 7.3, 0.48)
  p.barrel(brass, 8, 9.6, 7.3)
  p.sweep(
    ruby,
    [
      [9, 0, 0, 6.57],
      [16, -1, 0, 8],
      [24, 0, 0, 9],
      [33, 0, 0, 7],
    ],
    0.44,
    14,
  )
  p.barrel(0x753222, 30, 33, 9, 8, 0.37)
  p.barrel(0xda5c24, 30, 30.8, 9.2, 9.1)
  p.barrel(ruby, 33, 42, 7.6, 10.2, 0.45)
  p.barrel(brass, 41, 44, 10.5, 11, 0.3)
  p.barrel(0xffed86, 42.7, 43.6, 11, 11.18)
  p.barrel(0x671826, 44, 44.1, 8.8)
  p.sweep(0xff9357, [
    [33, 4.7, 6.42, 0.04],
    [36, 5.15, 7, 0.9],
    [41, 6.12, 8.32, 0.11],
  ])
  p.sweep(0xff9a62, [
    [11, 4.1, 5, 0.04],
    [14, 4.44, 5.83, 0.89],
    [19, 5.15, 6.72, 0.14],
  ])
  p.oval(cream, [22, 1, 8.3], [4.9, 3.9, 1.25], 0.38)
  p.oval(0x2c1720, [24, 1, 9.65], [1.64, 2.05, 0.7])
  p.oval(0xffffff, [23.3, 1.6, 10.35], [0.48, 0.51, 0.22])
  p.block(ruby, [21, 4.71, 10.5], [11.2, 4, 0.7], -0.28)
  p.block(0x812322, [22, 2.55, 11], [10, 0.86, 0.58], -0.28)
  p.sweep(brass, [
    [11, -2, 6, 0.2],
    [16, -4.5, 7, 1.7],
    [21, -5.7, 7, 1.45],
    [27, -3, 7, 0.14],
  ])
  return p
}

export function weaponPart(id: WeaponId) {
  if (id === 'drill') return drill()
  if (id === 'chili') return chili()
  return mailCannon()
}

export function shellPart(id: WeaponId) {
  const p = new Part()
  if (id === 'drill') {
    p.barrel(0x0c776d, -12, -1, 5.4, 7.46, 0.48)
    p.barrel(mint, -10, -5, 6.55, 7)
    p.barrel(brass, -4, -1, 8.4, 8.4, 0.3)
    screw(p, -1, 17, 6.8)
  } else if (id === 'chili') {
    leaves(p, -6, 0.67)
    p.sweep(
      ruby,
      [
        [-7, 0, 0, 4.6],
        [-4, -0.3, 0, 7],
        [3, -1, 0, 6.4],
        [10, 0.6, 0, 3.44],
        [15, 5.4, 0, 0.13],
      ],
      0.52,
    )
    p.sweep(0xffbe69, [
      [-5, 3.4, 5.3, 0.25],
      [-1, 3.6, 5.5, 1.14],
      [5, 2.78, 5, 0.15],
    ])
    p.oval(0xfffbdf, [0, -0.05, 6.45], [2.45, 1.62, 0.75], 0.15, -0.32)
    p.oval(0x402037, [1, -0.38, 7.11], [0.78, 1.19, 0.39])
    p.block(0x85171f, [0, 1.15, 7.35], [5.1, 0.8, 0.4], -0.29)
  } else {
    p.oval(0xf02d17, [1.5, 0, 0], [11.5, 7, 7], 0.5)
    p.oval(0xffb066, [6.8, 3.5, 5.1], [3.42, 0.81, 0.48], 0, -0.26)
    p.barrel(brass, -6.4, -4.7, 6.73, 7.11, 0.19)
    p.barrel(0x603438, -11, -6, 5.02, 5.63, 0.35)
    for (const side of [-1, 1]) {
      p.panel(0x972133, [-14, 9 * side, 0], [-8, 3 * side, 0], [-5, 5 * side, 0])
      p.panel(0xffb82f, [-14, 9 * side, 0], [-13, 5 * side, 0], [-8, 3 * side, 0])
    }
    badge(p, 2, 0.15, 7.27, 1.2)
  }
  return p
}

// Folded wings, red postal stripes and blue keel. The pilot sits between the
// far wing and the near wing, with feet hanging over the central fold.
export function paperPlane() {
  const p = new Part()
  const nose: [number, number, number] = [49, 12, 4]
  const keel: [number, number, number] = [-23, 9, 3]
  const tip: [number, number, number] = [-46, 29, -14]
  const near: [number, number, number] = [-42, -9, 17]
  p.panel(0xfff7d8, nose, keel, tip)
  p.panel(0x4095c0, nose, keel, [-28, -9, 4])
  p.panel(0xfff8dd, nose, [-19, 9, 10], near)
  p.panel(0x91ddfa, nose, [-23, 9, 3], [-19, 9, 10])
  // Cool shadows on the folded paper and a narrow sunlit leading edge.
  p.panel(0x96cced, nose, [-18.9, 9, 10.34], [-22, 6, 11.7])
  p.panel(0x87bbeb, nose, [-24, 9, 3.57], [-29, 14, -0.24])
  p.panel(0xe89839, nose, near, [-37, -5.38, 16.2])
  for (const corner of [tip, near]) {
    p.sweep(0x915237, [
      [...corner, 0.65],
      [...nose, 0.48],
    ])
    const back = corner === tip ? keel : [-19, 9, 10]
    p.sweep(0x70413a, [
      [...corner, 0.65],
      [back[0], back[1], back[2], 0.55],
    ])
    for (const f of [0.09, 0.19]) {
      const a = (k: number): typeof tip => [
        corner[0] + (nose[0] - corner[0]) * k,
        corner[1] + (nose[1] - corner[1]) * k,
        corner[2] + (nose[2] - corner[2]) * k + 0.35,
      ]
      const b = (k: number): typeof tip => [
        back[0] + (nose[0] - back[0]) * k,
        back[1] + (nose[1] - back[1]) * k,
        back[2] + (nose[2] - back[2]) * k + 0.35,
      ]
      const stripe = f > 0.1 ? 0xff5532 : 0xc52019
      p.panel(stripe, a(f), b(f), a(f + 0.056))
      p.panel(stripe, b(f), b(f + 0.056), a(f + 0.056))
    }
  }
  p.sweep(0x2179af, [
    [-24, 9, 9, 1.35],
    [...nose, 0.33],
  ])
  p.oval(0x9d4931, [-12, 4.5, 13], [5.9, 5, 1.2], 0.33, 0.2)
  p.oval(brass, [-12, 4.87, 14], [5.43, 4.48, 0.93], 0.18, 0.2)
  p.oval(0x165394, [-12, 4.89, 14.83], [4.6, 3.55, 0.38], 0, 0.2)
  badge(p, -12, 4.88, 15.28, 0.84)
  p.oval(0x784128, [-3, 10, 0], [10.8, 3.5, 6], 0.43)
  p.sweep(
    0x7d4328,
    [
      [15, 9, 0, 1.5],
      [14, 19, 0, 1.65],
      [11, 24, 0, 1.65],
    ],
    0.35,
  )
  p.block(brass, [11, 24, 0], [2.8, 2.8, 12])
  p.barrel(0x1c6484, -35, -21, 4.5, 5.1, 0.43, 6)
  p.barrel(brass, -30, -27, 5.51, 5.68, 0.25, 6)
  p.barrel(0x2f385b, -36, -33, 5.19, 4.22, 0.22, 6)
  p.barrel(0xff9740, -36, -35, 5.56, 5.64, 0, 6)
  return p
}

export function windWake() {
  const p = new Part()
  p.sweep(0xff8220, [
    [-23, 0.82, 0, 0.1],
    [-11, -0.47, 0, 3.8],
    [-4, 0.23, 0, 4.53],
    [0, 0, 0, 3.8],
  ])
  p.sweep(0xffefa8, [
    [-16, -0.26, 3, 0.24],
    [-9, 0.31, 3.65, 2.75],
    [0, 0.33, 3.7, 2.15],
  ])
  p.sweep(0xfffefa, [
    [-9, 0.37, 6, 0.14],
    [-4, 0.6, 6.01, 1.54],
    [0, 0.25, 6.33, 1.2],
  ])
  for (const side of [-1, 1]) {
    p.sweep(0xc0f2ff, [
      [-51, side * 7, 0, 0.08],
      [-29, side * 9, 0, 1.1],
      [-10, side * 10, 0, 0.31],
    ])
    p.sweep(0xfffafa, [
      [-35, side * 5, 0, 0.07],
      [-18, side * 6, 0, 0.95],
      [-8, side * 7, 0, 0.12],
    ])
  }
  return p
}
