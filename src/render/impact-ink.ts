import * as T from 'three'

const shape = {
  drop: 0,
  glow: 1,
  star: 2,
  cloud: 3,
  chip: 4,
  flare: 5,
  aid: 6,
  flash: 7,
  gust: 8,
} as const

// Signed distance silhouettes share a single transparent draw. Keep the
// feather around one screen pixel at both phone and desktop resolutions.
function inkMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec2 brush;
      attribute vec3 tint;
      varying vec2 local;
      varying vec2 style;
      varying vec3 hue;
      void main() {
        local = position.xy;
        style = brush;
        hue = tint;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying vec2 style;
      varying vec3 hue;
      float inner(vec2 p, vec2 halfSize) {
        vec2 q = abs(p) - halfSize;
        return length(max(q,0.)) + min(max(q.x,q.y),0.);
      }
      void main() {
        vec2 p=local;
        float r=length(p), d=r-.87;
        float alpha=style.y;
        float type=style.x;
        vec3 pigment=hue;
        if(type<.5) {
          pigment*=.96+.16*p.y;
        } else if(type<1.5){
          d=r-1.;
          alpha*=pow(max(0.,1.-r),1.8);
        } else if(type<2.5){
          d=abs(p.x*p.y)*3.8+r*.4-.37;
          pigment=mix(pigment,vec3(1.),smoothstep(.2,.8,1.-r));
        } else if(type<3.5) {
          d=min(length(p+vec2(.26,-.07))-.56,length(p-vec2(.29,-.18))-.53);
          d=min(d,length(p-vec2(.21,.35))-.48);
          d=min(d,length(p+vec2(.19,.44))-.37);
          pigment*=.55+.4*smoothstep(-.27,-.21,p.y-.18*p.x);
          pigment=mix(pigment,vec3(.98,.88,.64),.53*smoothstep(-.14,-.06,d)*max(0.,p.y+.3));
        } else if(type<4.5){
          d=max(dot(p,vec2(.37,.96))-.78,max(dot(p,vec2(.68,-.65))-.62,inner(p,vec2(.54,.6))))-.08;
          pigment*=.6+.45*smoothstep(.0,.05,p.y-.53*p.x);
        } else if(type<5.5){
          d=abs(p.y)+.63*abs(p.x)-.58;
          pigment=mix(hue,vec3(1.,.97,.79),.87*smoothstep(.0,.2,-d));
        } else if(type<6.5){
          d=min(inner(p,vec2(.19,.76)),inner(p,vec2(.76,.19)))-.14;
          pigment=mix(vec3(.02,.41,.26),hue,smoothstep(.018,.12,-d));
          pigment=mix(pigment,vec3(.96,1.,.74),smoothstep(.16,.24,-d));
        } else if(type<7.5) {
          float a=atan(p.y,p.x);
          float rays=pow(max(0.,sin(a*9.+sin(3.*a)*1.24)),5.);
          d=r-(.39+.5*rays+.055*sin(5.*a));
          pigment=mix(hue,vec3(1.,.97,.68),smoothstep(.03,.14,-d));
        } else {
          d=abs(p.y+.4*p.x*p.x)+.14*p.x*p.x-.10;
        }
        float feather=clamp(fwidth(d)*.62,.01,.27);
        alpha*=1.-smoothstep(-feather,feather,d);
        gl_FragColor=vec4(pigment,alpha);
        #include <colorspace_fragment>
      }`,
  })
}

const capacity = 1120
export class Marks {
  readonly mesh = new T.InstancedMesh(new T.PlaneGeometry(2, 2), inkMaterial(), capacity)
  private brush = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(
    T.DynamicDrawUsage,
  )
  private tint = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
    T.DynamicDrawUsage,
  )
  private colors = new Map<string, T.Color>()
  private transform = new T.Matrix4()

  constructor() {
    this.mesh.geometry.setAttribute('brush', this.brush)
    this.mesh.geometry.setAttribute('tint', this.tint)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.count = 0
  }

  draw(
    x: number,
    y: number,
    z: number,
    color: string,
    w: number,
    h = w,
    angle = 0,
    kind: keyof typeof shape = 'drop',
    alpha = 1,
  ) {
    const i = this.mesh.count
    if (i >= capacity || w < 0.3 || h < 0.3 || alpha < 0.02) return
    const c = Math.cos(angle),
      s = Math.sin(angle)
    this.transform.set(w * c, -h * s, 0, x, w * s, h * c, 0, -y, 0, 0, 1, z, 0, 0, 0, 1)
    this.mesh.setMatrixAt(i, this.transform)
    let tone = this.colors.get(color)
    if (!tone) {
      tone = new T.Color(color)
      this.colors.set(color, tone)
    }
    this.tint.setXYZ(i, tone.r, tone.g, tone.b)
    this.brush.setXY(i, shape[kind], alpha)
    this.mesh.count++
  }

  upload() {
    const count = this.mesh.count
    if (!count) return
    for (const attr of [this.mesh.instanceMatrix, this.brush, this.tint]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, count * attr.itemSize)
      attr.needsUpdate = true
    }
  }
}
