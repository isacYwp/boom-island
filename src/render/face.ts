import * as T from 'three'

// Six painted expressions share one texture. The UV projection is fixed to
// the curved cheek mesh, so the far eye foreshortens as the character turns.
const poses = ['smile', 'focus', 'blink', 'flinch', 'joy', 'gasp'] as const
type Pose = (typeof poses)[number]
const size = 192

function paintPose(c: CanvasRenderingContext2D, female: boolean, pose: Pose) {
  const ink = female ? '#411d25' : '#291e30'
  const aiming = pose === 'focus',
    pain = pose === 'flinch'
  const oval = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient, a = 0) => {
    c.fillStyle = fill
    c.beginPath()
    c.ellipse(x, y, w, h, a, 0, 2 * Math.PI)
    c.fill()
  }
  const line = (d: string, color: string, width: number) => {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke(new Path2D(d))
  }
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const skin = c.createRadialGradient(141, 98, 22, 112, 105, 102)
  skin.addColorStop(0, '#fff0ca')
  skin.addColorStop(0.68, '#ffcc96')
  skin.addColorStop(0.92, '#f2966b')
  skin.addColorStop(1, '#bf5853')
  c.fillStyle = skin
  c.fillRect(0, 0, size, size)
  // A warm cast shadow under the fringe.
  const browShade = c.createLinearGradient(0, 33, 0, 82)
  browShade.addColorStop(0, '#b94636d6')
  browShade.addColorStop(1, '#ca623000')
  c.fillStyle = browShade
  c.fillRect(0, 0, size, 88)
  for (const i of [-1, 1]) {
    const x = 96 + 42 * i
    const blush = c.createRadialGradient(x + 10 * i, 126, 2, x + 10 * i, 126, 26)
    blush.addColorStop(0, '#fe625ba1')
    blush.addColorStop(1, '#f4684d00')
    oval(x + 10 * i, 126, 30, 22, blush)
    c.save()
    c.translate(x, 95)
    c.scale(i, 1)
    line(aiming || !female ? 'M-20 -25 Q 2 -45 19 -36' : 'M-17 -30 Q 0 -44 17 -34', ink, 6)
    if (pose === 'blink' || pain) {
      line(pain ? 'M15 -7 L-13 4 L14 13' : 'M-18 3 Q0 16 20 3', ink, 7)
    } else {
      const shift = i * (aiming ? 6 : 3)
      c.translate(0, aiming ? 3 : 0)
      if (aiming) c.scale(1, 0.84)
      oval(0, 2, 25, 28, ink)
      oval(0, 4, 23, 26, '#fffbec')
      const iris = c.createLinearGradient(0, -19, 0, 26)
      iris.addColorStop(0, ink)
      iris.addColorStop(0.44, female ? '#792819' : '#07535b')
      iris.addColorStop(0.98, female ? '#ffb12b' : '#42ffe1')
      oval(shift, 2, 19, 27, ink)
      oval(shift, 2, 16, 24, iris)
      oval(shift, 0, 10.4, 17, ink)
      oval(shift - 6 * i, -9, 6.9, 8.4, '#fffef9')
      oval(shift + 8 * i, 10, 3.8, 4.3, '#fffceb')
      line('M-23 -7 Q-5 -36 19 -18 L28 -20', ink, 7)
      if (female) line('M17 -11 L29 -15', ink, 5)
    }
    c.restore()
  }
  if (!female) {
    c.save()
    c.translate(39, 144)
    c.rotate(0.65)
    c.fillStyle = '#ffecce'
    c.beginPath()
    c.roundRect(-10, -17, 20, 34, 4)
    c.fill()
    c.strokeStyle = '#a74837'
    c.lineWidth = 1.6
    c.stroke()
    c.fillStyle = '#efac74'
    c.fillRect(-10, -6, 20, 12)
    c.restore()
  }
  oval(99, 122, 4.5, 2.7, '#d86f46', 0.2)
  if (pain || pose === 'gasp') {
    oval(97, 144, pain ? 15 : 9, 10, ink)
    oval(97, 148, pain ? 10 : 6, 4, '#ff7c73')
  } else if (aiming || (!female && pose !== 'joy')) {
    line(aiming ? 'M80 144 Q94 148 113 141' : 'M78 139 Q97 153 121 135', ink, 5.8)
  } else {
    const mouth = new Path2D('M74 136 Q94 140 120 135 Q100 181 74 136Z')
    c.fillStyle = '#84232b'
    c.fill(mouth)
    c.save()
    c.clip(mouth)
    oval(98, 159, 20, 10, '#ff8378')
    oval(96, 135, 21, 8, '#fff8e0')
    c.restore()
    c.strokeStyle = ink
    c.lineWidth = 4.2
    c.stroke(mouth)
  }
}

function faceMap(female: boolean) {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = size * poses.length
  canvas.height = size
  const c = canvas.getContext('2d')!
  for (const pose of poses) {
    c.save()
    c.beginPath()
    c.rect(0, 0, size, size)
    c.clip()
    paintPose(c, female, pose)
    c.restore()
    c.translate(size, 0)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.repeat.x = 1 / poses.length
  return map
}

export class Face {
  private readonly paint: T.MeshBasicMaterial
  constructor(parent: T.Object3D, female: boolean) {
    const map = faceMap(female)
    this.paint = new T.MeshBasicMaterial({ map, color: map ? 0xffffff : 0xffcc9a, toneMapped: false })
    const shape = new T.SphereGeometry(1, 36, 24)
    const { position, uv } = shape.attributes
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, 0.5 + 0.495 * position.getX(i), 0.5 + 0.495 * position.getY(i))
    }
    shape.scale(11.06, 10.44, 10.02)
    const face = new T.Mesh(shape, this.paint)
    face.name = 'Expression'
    face.position.set(0, -0.34, 0.6)
    parent.add(face)
  }
  set(pose: Pose) {
    if (this.paint.map) this.paint.map.offset.x = poses.indexOf(pose) / poses.length
  }
  dispose() {
    this.paint.map?.dispose()
    this.paint.dispose()
  }
}
