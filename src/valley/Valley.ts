import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { audioStore } from './audio'
import { heightAt, ringRadius } from './terrain'
import {
  dustFragment,
  dustVertex,
  finalShader,
  pointsFragment,
  pointsVertex,
  rayFragment,
  rayVertex,
  terrainFragment,
  terrainVertex,
} from './shaders'

// Field
const FLOWERS = 42000
const LEAVES = 26000
const DUST = 5000
const RAYS = 16
const VALLEY_SPREAD = 22 // how far flowers spread from the centre-line
const CAMERA_HEIGHT = 2.6

// Flight
const SCROLL_UNITS_PER_PX = 0.02
const TOUCH_MULTIPLIER = 20
const IDLE_DRIFT = 1.7 // units per second
const FOLLOW = 2.6 // how fast the camera catches up with the scroll target
const SPEED_FOR_FULL_EFFECT = 22 // units per second

// Intro and hover
const INTRO_SECONDS = 3.8
const HOVER_EASE = 1.5

// Mouse
const TILT_X = 1.7
const TILT_Y = 0.9

const FLOWER_COLOURS = ['#ff6fae', '#f05cff', '#a07cff', '#6ff0ff', '#ffd59a', '#fff1e0', '#ff8f6b']
const LEAF_COLOURS = ['#1f5a40', '#2c7a55', '#4fa878', '#2a6b6b']

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)

export class Valley {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400)
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private finalPass: ShaderPass
  private curve: THREE.CatmullRomCurve3
  private pathLength: number
  private shared = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uMouseOn: { value: 0 },
    uAspect: { value: 1 },
    uSizeScale: { value: 500 },
    uDisperse: { value: 0 },
    uIntro: { value: 0 },
  }
  private terrainMaterial: THREE.ShaderMaterial
  private rayMaterials: THREE.ShaderMaterial[] = []

  private target = 0
  private current = 0
  private speed = 0
  private hover = 0
  private hoverTarget = 0
  private lastMuffle = -1
  private mouse = new THREE.Vector2()
  private mouseSmooth = new THREE.Vector2()
  private mouseOn = 0
  private hasMouse = false
  private touchY: number | null = null
  private start = performance.now()
  private last = performance.now()
  private raf = 0
  private loadedSent = false
  private reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private container: HTMLElement
  private onLoaded: () => void
  private onIntroDone: () => void

  constructor(root: HTMLElement, onLoaded: () => void, onIntroDone: () => void) {
    this.onLoaded = onLoaded
    this.onIntroDone = onIntroDone
    this.container = root.querySelector<HTMLElement>('.js-canvas-container') ?? root

    const small = window.innerWidth <= 820
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75))
    this.renderer.setClearColor(0x000000, 1)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.0
    this.container.appendChild(this.renderer.domElement)

    // Camera path: a closed loop along the valley floor
    const pts: THREE.Vector3[] = []
    for (let i = 0; i < 96; i++) {
      const th = (i / 96) * Math.PI * 2
      const r = ringRadius(th)
      const x = Math.cos(th) * r
      const z = Math.sin(th) * r
      let h = 0
      for (let k = -2; k <= 2; k++) {
        const t2 = th + k * 0.02
        const r2 = ringRadius(t2)
        h += heightAt(Math.cos(t2) * r2, Math.sin(t2) * r2)
      }
      pts.push(new THREE.Vector3(x, h / 5 + CAMERA_HEIGHT, z))
    }
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
    this.pathLength = this.curve.getLength()

    this.terrainMaterial = this.buildTerrain()
    this.buildField(small ? 0.55 : 1)
    this.buildDust(small ? 0.6 : 1)
    this.buildRays()

    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.62, 0.55, 0.26)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.finalPass = new ShaderPass(finalShader)
    this.composer.addPass(this.finalPass)

    this.resize()
    new ResizeObserver(() => this.resize()).observe(this.container)
    this.bindInput()

    this.renderer.compile(this.scene, this.camera)
    this.raf = requestAnimationFrame(this.tick)
  }

  startHoverTransition() {
    this.hoverTarget = 1
  }

  stopHoverTransition() {
    this.hoverTarget = 0
  }

  private buildTerrain() {
    const size = 340
    const seg = window.innerWidth <= 820 ? 200 : 300
    const geo = new THREE.PlaneGeometry(size, size, seg, seg)
    geo.rotateX(-Math.PI / 2)
    const pos = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)))
    }
    geo.computeVertexNormals()
    const mat = new THREE.ShaderMaterial({
      vertexShader: terrainVertex,
      fragmentShader: terrainFragment,
      uniforms: { uIntro: this.shared.uIntro },
    })
    this.scene.add(new THREE.Mesh(geo, mat))
    return mat
  }

  private buildField(scale: number) {
    const flowers = Math.round(FLOWERS * scale)
    const leaves = Math.round(LEAVES * scale)
    const total = flowers + leaves
    const position = new Float32Array(total * 3)
    const color = new Float32Array(total * 3)
    const rand = new Float32Array(total * 4)
    const type = new Float32Array(total)
    const size = new Float32Array(total)
    const c = new THREE.Color()
    let rng = 1234567
    const random = () => {
      rng = (rng * 16807) % 2147483647
      return rng / 2147483647
    }
    const gauss = () => (random() + random() + random() - 1.5) / 1.5

    for (let i = 0; i < total; i++) {
      const isFlower = i < flowers
      const th = random() * Math.PI * 2
      let off = gauss() * VALLEY_SPREAD * (isFlower ? 1 : 1.5)
      if (Math.abs(off) < 1.2) off += Math.sign(off || 1) * 1.2 // keep the flight line clear
      const r = ringRadius(th) + off
      const x = Math.cos(th) * r
      const z = Math.sin(th) * r
      const y = heightAt(x, z) + (isFlower ? 0.15 + random() * 1.1 : 0.05 + random() * 0.5)
      position.set([x, y, z], i * 3)
      c.set(isFlower ? FLOWER_COLOURS[Math.floor(random() * FLOWER_COLOURS.length)] : LEAF_COLOURS[Math.floor(random() * LEAF_COLOURS.length)])
      const k = isFlower ? 0.8 + random() * 0.5 : 0.45 + random() * 0.3
      color.set([c.r * k, c.g * k, c.b * k], i * 3)
      rand.set([random(), random(), random(), random()], i * 4)
      type[i] = isFlower ? 1 : 0
      size[i] = isFlower ? 0.1 + random() * 0.2 : 0.22 + random() * 0.3
    }

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4))
    geo.setAttribute('aType', new THREE.BufferAttribute(type, 1))
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1))
    const mat = new THREE.ShaderMaterial({
      vertexShader: pointsVertex,
      fragmentShader: pointsFragment,
      uniforms: this.shared,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const pts = new THREE.Points(geo, mat)
    pts.frustumCulled = false
    this.scene.add(pts)
  }

  private buildDust(scale: number) {
    const n = Math.round(DUST * scale)
    const position = new Float32Array(n * 3)
    const rand = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const th = Math.random() * Math.PI * 2
      const r = ringRadius(th) + (Math.random() - 0.5) * 40
      const x = Math.cos(th) * r
      const z = Math.sin(th) * r
      position.set([x, heightAt(x, z) + 1 + Math.random() * 9, z], i * 3)
      rand.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(position, 3))
    geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4))
    const mat = new THREE.ShaderMaterial({
      vertexShader: dustVertex,
      fragmentShader: dustFragment,
      uniforms: this.shared,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    const pts = new THREE.Points(geo, mat)
    pts.frustumCulled = false
    this.scene.add(pts)
  }

  private buildRays() {
    for (let i = 0; i < RAYS; i++) {
      const th = (i / RAYS) * Math.PI * 2 + Math.random() * 0.2
      const r = ringRadius(th) + (Math.random() - 0.5) * 30
      const x = Math.cos(th) * r
      const z = Math.sin(th) * r
      const h = 26 + Math.random() * 14
      const geo = new THREE.PlaneGeometry(4 + Math.random() * 5, h)
      geo.translate(0, h / 2, 0)
      const mat = new THREE.ShaderMaterial({
        vertexShader: rayVertex,
        fragmentShader: rayFragment,
        uniforms: { uTime: this.shared.uTime, uIntro: this.shared.uIntro, uSeed: { value: Math.random() } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.position.set(x, heightAt(x, z) - 1, z)
      mesh.rotation.z = (Math.random() - 0.5) * 0.35
      mesh.userData.billboard = true
      this.rayMaterials.push(mat)
      this.scene.add(mesh)
    }
  }

  private bindInput() {
    window.addEventListener(
      'wheel',
      (e) => {
        const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY
        this.target += Math.max(-300, Math.min(300, dy)) * SCROLL_UNITS_PER_PX
      },
      { passive: true },
    )
    window.addEventListener(
      'touchstart',
      (e) => {
        this.touchY = e.touches[0]?.clientY ?? null
      },
      { passive: true },
    )
    window.addEventListener(
      'touchmove',
      (e) => {
        const y = e.touches[0]?.clientY
        if (y == null || this.touchY == null) return
        const dy = this.touchY - y
        this.touchY = y
        this.target += dy * SCROLL_UNITS_PER_PX * TOUCH_MULTIPLIER * 0.1
      },
      { passive: true },
    )
    window.addEventListener('touchend', () => (this.touchY = null))
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return
      this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1)
      this.hasMouse = true
    })
    document.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget) this.hasMouse = false
    })
  }

  private resize() {
    const w = this.container.clientWidth || window.innerWidth
    const h = this.container.clientHeight || window.innerHeight
    if (w === 0 || h === 0) return
    this.renderer.setSize(w, h, false)
    this.composer.setSize(w, h)
    this.bloom.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.fov = w / h < 0.8 ? 70 : 55
    this.camera.updateProjectionMatrix()
    const pr = this.renderer.getPixelRatio()
    this.shared.uAspect.value = w / h
    this.shared.uSizeScale.value = (h * pr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2))
    this.finalPass.uniforms.uResolution.value = [w * pr, h * pr]
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick)
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const t = (now - this.start) / 1000
    this.shared.uTime.value = t

    // intro
    const introT = Math.min(1, t / (this.reduced ? 1 : INTRO_SECONDS))
    this.shared.uIntro.value = easeOutCubic(Math.min(1, introT * 1.3))

    // hover transition
    this.hover += (this.hoverTarget - this.hover) * (1 - Math.exp(-dt * HOVER_EASE))
    const disperse = easeInOut(Math.min(1, Math.max(0, this.hover)))
    this.shared.uDisperse.value = disperse
    if (Math.abs(disperse - this.lastMuffle) > 0.01) {
      this.lastMuffle = disperse
      audioStore().setMuffle(disperse)
    }

    // flight: virtual scroll + idle drift, easing to a stop while hovering
    const flight = 1 - disperse
    this.target += dt * IDLE_DRIFT * (this.reduced ? 0.4 : 1) * flight * introT
    this.target += (this.current - this.target) * (1 - Math.exp(-dt * 3)) * disperse
    const prev = this.current
    this.current += (this.target - this.current) * (1 - Math.exp(-dt * FOLLOW))
    const v = Math.abs(this.current - prev) / Math.max(dt, 1e-4)
    this.speed += (Math.min(1, v / SPEED_FOR_FULL_EFFECT) - this.speed) * (1 - Math.exp(-dt * 4))

    // camera
    const u = (((this.current / this.pathLength) % 1) + 1) % 1
    const pos = this.curve.getPointAt(u)
    const ahead = this.curve.getPointAt((u + 9 / this.pathLength) % 1)
    const intro = easeOutCubic(introT)
    const back = this.curve.getPointAt((((u - 30 / this.pathLength) % 1) + 1) % 1)
    pos.lerpVectors(back.setY(back.y + 22), pos, intro)
    pos.y += Math.sin(t * 0.6) * 0.07

    this.mouseOn += ((this.hasMouse ? 1 : 0) - this.mouseOn) * (1 - Math.exp(-dt * 4))
    this.mouseSmooth.lerp(this.mouse, 1 - Math.exp(-dt * 3))
    this.shared.uMouse.value.copy(this.mouseSmooth)
    this.shared.uMouseOn.value = this.mouseOn

    const forward = ahead.clone().sub(pos).normalize()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
    const look = ahead.clone()
    look.y -= 0.7
    look.addScaledVector(right, this.mouseSmooth.x * TILT_X * this.mouseOn)
    look.y += this.mouseSmooth.y * TILT_Y * this.mouseOn
    this.camera.position.copy(pos)
    this.camera.lookAt(look)

    // light rays face the camera around their vertical axis
    for (const child of this.scene.children) {
      if (child.userData.billboard) {
        child.rotation.y = Math.atan2(pos.x - child.position.x, pos.z - child.position.z)
      }
    }

    this.finalPass.uniforms.uTime.value = t
    this.finalPass.uniforms.uSpeed.value = this.speed
    this.composer.render()

    if (!this.loadedSent) {
      this.loadedSent = true
      requestAnimationFrame(() => this.onLoaded())
    }
    if (introT >= 1) this.onIntroDone()
  }

  dispose() {
    cancelAnimationFrame(this.raf)
    this.renderer.dispose()
    this.terrainMaterial.dispose()
    this.rayMaterials.forEach((m) => m.dispose())
  }
}
