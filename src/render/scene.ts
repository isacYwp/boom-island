import * as THREE from 'three'
import type { BattleState, Gender, Vec } from '../core/contracts'
import type { WeaponId } from '../core/weapons'
import { FighterModel } from './actors'
import { TerrainView } from './terrain-view'
import { MeadowProps } from './terrain-props'
import { Effects } from './effects'

export class SceneView {
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.OrthographicCamera(-640, 640, 360, -360, 0.1, 1500)
  private readonly renderer: THREE.WebGLRenderer
  private readonly fighters: { gender: Gender; weapon: WeaponId; model: FighterModel }[] = []
  private readonly terrain = new TerrainView()
  private readonly props = new MeadowProps()
  private readonly effects = new Effects()
  private ratio = 0

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    this.renderer.setClearColor(0, 0)
    const ambient = new THREE.HemisphereLight(0xfff8eb, 0xa6c5ed, 1.68)
    const sun = new THREE.DirectionalLight(0xffedc1, 2.35)
    sun.position.set(-4, 7, 5)
    const rim = new THREE.DirectionalLight(0xffdaa6, 1.4)
    rim.position.set(5, 5, -6)
    this.scene.add(ambient, sun, rim, this.props.root, this.terrain.root, this.effects.root)
  }

  render(game: BattleState, camera: Vec, dt: number, time: number) {
    // The canvas always presents the same logical field width. Only the
    // framebuffer resolution adapts to the browser's physical pixel count.
    const viewport = this.renderer.domElement
    const ratio = Math.max(1, Math.min(1.75, (viewport.clientWidth * window.devicePixelRatio) / 1280))
    if (ratio !== this.ratio) {
      this.renderer.setSize(Math.round(1280 * ratio), Math.round(720 * ratio), false)
      this.ratio = ratio
    }
    this.camera.position.set(camera.x + 640, -camera.y - 360, 400)
    this.terrain.sync(game.terrain, game.effects, time, game.wind)
    this.props.sync(game.terrain, dt, game.wind)
    this.effects.sync(game, time)
    const weapon = game.weapon.id
    const flight = game.projectiles.find((p) => p.kind === 'plane')
    game.players.forEach((p, i) => {
      if (this.fighters[i]?.gender !== p.gender || this.fighters[i].weapon !== weapon) {
        this.fighters[i]?.model.dispose()
        const model = new FighterModel(p.gender, weapon)
        this.scene.add(model.root)
        this.fighters[i] = { gender: p.gender, weapon, model }
      }
      const acting = game.phase !== 'rps' && game.active === i
      this.fighters[i].model.update(
        p,
        acting,
        dt,
        time,
        flight,
        acting && game.selected.includes('plane'),
        acting && game.phase === 'charge',
      )
    })
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    for (const { model } of this.fighters) model.dispose()
    this.effects.dispose()
    this.props.dispose()
    this.terrain.dispose()
    this.renderer.dispose()
  }
}
