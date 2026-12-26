import * as THREE from 'three'
import { ANIMALS, type AnimalId, type SkillKind } from '../core/animals'
import { buildCourse, soaked, type CourseId } from '../core/course'
import { QUAKE_RANGE, type Race } from '../core/race'
import type { RaceEvent, Runner } from '../core/runner'
import type { Style, TrailId } from '../core/shop'
import { AnimalModel, bulk, REST, type Pose } from './animal-model'
import { Booth, type Icons } from './booth'
import { Clubhouse, PODIUM, SEATS } from './clubhouse'
import { Extras, SPRING_LIFT } from './extras'
import type { V3 } from './kit'
import { COUCH, Lounge } from './lounge'
import { Particles } from './particles'
import { JOG, Trails } from './trails'
import { World } from './world'

const AURA: Record<SkillKind, string> = {
  ghost: '#b8a4ff', freeDash: '#ffb02e', float: '#ffd3e6', smash: '#ff4b3a', quake: '#ffc928', gallop: '#5fe0b0', milk: '#ffffff',
}
const FLIP_SECONDS = 0.42
const FIRE = ['#ff5a1f', '#ffb02e', '#ffe27a']
/** สีพลุตอนเข้าเส้นที่ 1 2 3 */
const MEDALS = [['#ffd23f', '#fff3b0', '#ff9d3c', '#ffffff'], ['#e6ecf5', '#b8c4d6', '#ffffff', '#7fe3ff'], ['#f0a868', '#d9814a', '#ffe0b8', '#ffffff']]
/** กรอบภาพในห้อง: จุดที่มอง และความกว้างสูง (เมตร) ที่ต้องเห็นครบในส่วนที่แผงไม่บัง */
const FRAMES = { lobby: { at: [0, 1.72, 0.4], wide: 6.7, high: 3.6 }, room: { at: [PODIUM[0], 1.6, 0.3], wide: 2.8, high: 3.35 }, lounge: { at: [0, 2.2, 0.4], wide: 7.6, high: 4.9 } } as const
type Indoors = keyof typeof FRAMES
export type Place = Indoors | 'race'

interface Actor {
  model: AnimalModel
  extras: Extras
  aura: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  shadow: THREE.Mesh
  /** ตำแหน่งก่อน step ล่าสุด ใช้ไล่ภาพให้ลื่นระหว่าง step */
  was: { s: number; x: number; y: number }
  flip: number
  dust: number
  /** ของที่โปรยตามหลัง และจุดที่โปรยครั้งล่าสุด */
  trail: TrailId | null
  shed: THREE.Vector3
  /** มุมที่หันไปเทียบกับแนวถนน 0 = ไปข้างหน้า ขวาเป็นบวก */
  turn: number
  /** ในห้อง: ที่นั่งหรือแท่นยืน และเวลาตั้งแต่ย้ายมา */
  home: V3
  since: number
  /** ไม่ได้อยู่ในห้องนั่งเล่น */
  away: boolean
}

export type Insets = { top: number; right: number; bottom: number }

/** กล้อง แสง ตัวละคร และเอฟเฟกต์ ไม่มีกติกาเกมอยู่ในนี้ */
export class Stage {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(58, 1, 0.1, 330)
  private readonly sun = new THREE.DirectionalLight()
  private readonly hemi = new THREE.HemisphereLight()
  private readonly actors: Record<AnimalId, Actor>
  private readonly particles = new Particles()
  private readonly trails = new Trails()
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  private readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
  private world: World | null = null
  private race: Race | null = null
  private place: Place = 'lobby'
  private readonly club = new Clubhouse()
  private readonly den = new Lounge(this.club.view.texture)
  private readonly booth: Booth
  /** 0 = กล้องอยู่ห้องนั่งรอ 1 = มุมแต่งตัว */
  private glide = 0
  /** วิ่งอยู่กับที่บนแท่นให้ดูของที่โปรย */
  jog = false
  private sidle = 0
  /** มุมที่ผู้เล่นหมุนตัวละครบนแท่น และมุมที่ยังต้องหมุนโชว์ชุดใหม่ */
  private spin = 0
  private twirl = 0
  private back = 0
  private clock = 0
  private camX = 0
  private camLift = 0
  private kick = 0
  private shake = 0
  private rush = 0
  private endTime = 0
  private insets: Insets = { top: 0, right: 0, bottom: 0 }
  private shown: Insets = { top: 0, right: 0, bottom: 0 }
  private ratio: number
  private readonly pace = { frames: 0, seconds: 0, before: 0, sharp: 0, done: false }
  private readonly calm: boolean
  private readonly eye = new THREE.Vector3()
  private readonly aim = new THREE.Vector3()
  private readonly v = new THREE.Vector3()

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.ratio = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = 1.1
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.radius = 2.2
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 })
    this.scene.fog = new THREE.Fog('#ffffff', 400, 900)
    this.scene.add(this.sun, this.sun.target, this.hemi, this.particles.mesh, this.trails.group, this.camera, this.club.group, this.den.group)
    this.booth = new Booth(this.renderer)

    const blob = new THREE.CircleGeometry(0.52, 22)
    blob.rotateX(-Math.PI / 2)
    const auraGeo = new THREE.SphereGeometry(1, 20, 14)
    this.actors = Object.fromEntries(ANIMALS.map((a, i) => {
      const model = new AnimalModel(a)
      const extras = new Extras()
      const aura = new THREE.Mesh(auraGeo, new THREE.MeshBasicMaterial({ color: '#ff6a1f', transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }))
      const shadow = new THREE.Mesh(blob, new THREE.MeshBasicMaterial({ color: '#2b1d2a', transparent: true, opacity: 0.32, depthWrite: false }))
      aura.visible = false
      this.scene.add(model.root, aura, shadow, extras.group)
      return [a.id, { model, extras, aura, shadow, was: { s: 0, x: 0, y: 0 }, flip: 0, dust: 0, trail: null, shed: new THREE.Vector3(0, -99, 0), turn: 0, home: SEATS[i], since: 9, away: false }]
    })) as unknown as Record<AnimalId, Actor>

    const ring = new THREE.RingGeometry(0.86, 1, 48)
    ring.rotateX(-Math.PI / 2)
    this.ring = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#ffc928', transparent: true, opacity: 0, depthWrite: false }))
    this.ring.visible = false
    this.scene.add(this.ring)

    // เส้นความเร็ววิ่งออกจากกลางจอ ติดอยู่กับกล้อง
    const lines: number[] = []
    for (let i = 0; i < 46; i++) {
      const a = i * 2.399
      const r = 2.5 + (i % 5) * 0.55
      const z = -4 - (i % 7) * 1.5
      lines.push(Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02, z + 1.5)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
    this.streaks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, fog: false, depthTest: false }))
    this.streaks.frustumCulled = false
    this.camera.add(this.streaks)
    this.resize()
  }

  /** รูปหน้าตามชุดที่ใส่อยู่ */
  face(id: AnimalId, rage = false): string {
    return this.booth.face(this.actors[id].model, rage)
  }
  icons(): Icons {
    return this.booth.icons()
  }

  setCourse(id: CourseId): void {
    if (this.world?.id === id) return
    this.world?.dispose()
    this.world = new World(buildCourse(id))
    this.scene.add(this.world.group)
    this.peek(this.world)
  }

  /** ถ่ายภาพสนามตรงจุดออกตัวไว้ใส่หน้าต่างห้องนั่งรอ */
  private peek(world: World): void {
    const hidden = Object.values(this.actors).flatMap((a) => [a.model.root, a.shadow, a.aura, a.extras.group]).filter((o) => o.visible)
    for (const o of hidden) o.visible = false
    this.outside(true)
    const { width, height } = this.club.view
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 330)
    world.path.point(-17, 3, 4.2, camera.position)
    camera.lookAt(world.path.point(30, 0, 3))
    this.light(world, 8, 0)
    world.update(0, 1, 10, camera.position)
    this.renderer.setRenderTarget(this.club.view)
    this.renderer.render(this.scene, camera)
    this.renderer.setRenderTarget(null)
    for (const o of hidden) o.visible = true
    this.outside(this.place === 'race')
  }

  /** สลับแสง หมอก และฉากระหว่างสนามกับในห้อง */
  private outside(on: boolean): void {
    const { world, sun, hemi } = this
    const fog = this.scene.fog as THREE.Fog
    const den = this.place === 'lounge'
    if (world) world.group.visible = on
    this.club.group.visible = !on && !den
    this.den.group.visible = !on && den
    if (on && world) {
      const { theme } = world
      fog.color.set(theme.sky[2])
      ;[fog.near, fog.far] = theme.fog
      this.renderer.setClearColor(theme.sky[2], 1)
      sun.color.set(theme.sun.color)
      sun.intensity = theme.sun.strength
      hemi.color.set(theme.hemi.sky)
      hemi.groundColor.set(theme.hemi.ground)
      hemi.intensity = theme.hemi.strength
      return
    }
    fog.near = 400
    fog.far = 900
    this.renderer.setClearColor(den ? '#ffc797' : '#b5e3d2', 1)
    sun.color.set(den ? '#ffdfb0' : '#fff3df')
    sun.intensity = 2.3
    hemi.color.set(den ? '#ffeedd' : '#fffaf0')
    hemi.groundColor.set(den ? '#c98a6a' : '#d9a878')
    hemi.intensity = den ? 1.6 : 1.75
  }

  /** พื้นที่จอที่แผงข้อมูลบังอยู่ (px) ภาพจะขยับให้ตัวละครอยู่กลางส่วนที่เหลือ */
  setInsets(insets: Insets): void {
    this.insets = insets
    if (this.place === 'race') this.shown = insets
    this.resize()
  }

  resize(): void {
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.lens()
  }
  private lens(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas
    const { top, right, bottom } = this.shown
    if (top || right || bottom) this.camera.setViewOffset(w, h, right / 2, (bottom - top) / 2, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  /** ย้ายไปอีกห้อง คืน true ถ้าภาพตัดไปเลยแทนที่กล้องจะเลื่อนไป (ห้องนั่งรอกับมุมแต่งตัวอยู่ห้องเดียวกัน) */
  private move(place: Indoors): boolean {
    const cut = this.place === 'race' || (this.place === 'lounge') !== (place === 'lounge')
    this.race = null
    this.place = place
    this.outside(false)
    if (!cut) return false
    this.glide = place === 'room' ? 1 : 0
    this.shown = this.insets
    this.streaks.material.opacity = 0
    this.ring.visible = false
    for (const a of Object.values(this.actors)) a.aura.visible = a.extras.group.visible = a.away = false
    return true
  }
  /** จัดที่นั่งในห้องนั่งเล่น null = ที่ว่าง คนที่เพิ่งมากระโดดลงนั่ง */
  gather(seats: readonly (AnimalId | null)[]): void {
    const arrive = this.move('lounge')
    for (const { id } of ANIMALS) {
      const actor = this.actors[id]
      const home = COUCH[seats.indexOf(id)] as V3 | undefined
      if (home && (actor.away || actor.home !== home)) {
        actor.home = home
        actor.since = arrive ? 9 : 0
      }
      actor.away = !home
    }
  }
  /** เข้าห้องนั่งรอหรือมุมแต่งตัว ตัวของผู้เล่นนั่งกลางแถวหน้าหรือยืนบนแท่น */
  indoors(me: AnimalId, place: 'lobby' | 'room'): void {
    const arrive = this.move(place)
    const others = ANIMALS.map((a) => a.id).filter((id) => id !== me).sort((a, b) => bulk(a) - bulk(b))
    ;[me, ...others].forEach((id, i) => {
      const actor = this.actors[id]
      const home = i === 0 && place === 'room' ? PODIUM : SEATS[i]
      if (actor.home === home) return
      actor.home = home
      actor.since = arrive ? 9 : 0
    })
    if (place === 'lobby') this.spin = 0
  }

  /** show = หมุนตัวโชว์ชุดใหม่หนึ่งรอบ คืน true ถ้าชุดเปลี่ยนจริง */
  dress(id: AnimalId, style: Style, show = false): boolean {
    const actor = this.actors[id]
    const changed = actor.model.dress(style.outfit, style.dye)
    actor.trail = style.trail
    if (changed && show) {
      actor.since = 0.3
      if (!this.calm) this.twirl = Math.PI * 2
    }
    return changed
  }
  /** กระโดดดีใจและมีประกายรอบตัวหลังได้ของใหม่ */
  cheer(id: AnimalId): void {
    const { model, home } = this.actors[id]
    this.actors[id].since = 0.3
    this.particles.burst(this.v.set(home[0], home[1] + model.root.scale.y, home[2]), 34, MEDALS[0], { speed: 3.2, up: 3.5, size: 0.09, fall: 4, span: 0.9, spread: 1.1 })
  }
  /** ลากนิ้วหรือเมาส์หมุนตัวละครบนแท่น */
  turn(pixels: number): void {
    this.spin += pixels * 0.011
  }
  /** จุดบนจอ (px) เหนือหัว และระยะจากกล้อง (เมตร ติดลบ = อยู่หลังกล้อง) */
  above(id: AnimalId): { x: number; y: number; far: number } {
    const { position, scale } = this.actors[id].model.root
    const tall = this.place === 'race' ? 2.15 : 1.75
    const far = -this.v.set(position.x, position.y + tall * scale.y, position.z).applyMatrix4(this.camera.matrixWorldInverse).z
    this.v.applyMatrix4(this.camera.projectionMatrix)
    return { x: ((this.v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - this.v.y) / 2) * this.canvas.clientHeight, far }
  }

  /** สัตว์ที่อยู่ใต้จุดที่แตะบนจอ */
  pick(clientX: number, clientY: number): AnimalId | null {
    const box = this.canvas.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), this.camera)
    let best: { id: AnimalId; d: number } | null = null
    for (const a of ANIMALS) {
      const hit = ray.intersectObject(this.actors[a.id].model.root, true)[0]
      if (hit && (!best || hit.distance < best.d)) best = { id: a.id, d: hit.distance }
    }
    return best?.id ?? null
  }

  startRace(race: Race): void {
    this.race = race
    this.place = 'race'
    for (const { model } of Object.values(this.actors)) model.root.visible = true
    this.shown = this.insets
    this.outside(true)
    this.endTime = 0
    Object.assign(this.pace, { frames: 0, seconds: 0, before: 0, done: false })
    this.camX = race.player?.x ?? 0
    this.camLift = this.kick = this.shake = this.rush = this.back = 0
    this.world?.reset(race.rules.items)
    for (const r of race.runners) {
      const a = this.actors[r.animal.id]
      a.flip = a.turn = 0
      a.was = { s: r.s, x: r.x, y: r.y }
    }
  }

  /** เรียกก่อนเดินกติกาทุก step */
  capture(): void {
    for (const r of this.race?.runners ?? []) Object.assign(this.actors[r.animal.id].was, { s: r.s, x: r.x, y: r.y })
  }

  react(events: readonly RaceEvent[]): void {
    const { race, world } = this
    if (!race || !world) return
    for (const e of events) {
      const r = race.runners[e.runner] as Runner | undefined
      if (!r) continue
      const actor = this.actors[r.animal.id]
      const at = world.path.point(r.s, r.x, Math.max(0, r.y), new THREE.Vector3())
      const dust = [world.theme.road.light, world.theme.road.base, '#ffffff']
      switch (e.kind) {
        case 'jump':
          this.particles.burst(at, 5, dust, { speed: 2.4, up: 1 })
          break
        case 'jump2':
          actor.flip = FLIP_SECONDS
          this.particles.burst(at, 6, ['#ffffff'], { speed: 2, up: 0.2, size: 0.12 })
          break
        case 'land':
          this.particles.burst(at, 6, dust, { speed: 3, up: 0.8 })
          break
        case 'stumble': case 'slip':
          this.particles.burst(at, 16, [...dust, '#ffd21f'], { speed: 4.5, up: 4, size: 0.2, fall: 8, span: 0.7 })
          if (r.human) this.shake = 0.5
          break
        case 'bump': case 'stomp': case 'ram':
          this.particles.burst(at.setY(at.y + 0.9), e.kind === 'ram' ? 24 : 14, ['#ffffff', '#ffd21f', '#ff8a2e'], { speed: e.kind === 'ram' ? 8 : 5, up: 4, size: 0.2, fall: 7, span: 0.55 })
          if (r.human || race.runners[e.value]?.human) this.shake = e.kind === 'ram' ? 0.6 : 0.4
          break
        case 'box':
          if (r.human) world.openBox(e.value)
          this.particles.burst(at.setY(at.y + 0.9), 16, ['#ff5fa2', '#35b6ff', '#4fcf6a', '#ffd23f'], { speed: 4.5, up: 4, size: 0.14, fall: 6, span: 0.6 })
          break
        case 'ink':
          this.particles.burst(at.setY(at.y + 1.6), 18, ['#3b2a5e', '#4d3a78', '#2b1d2a'], { speed: 3.5, up: 2.5, size: 0.24, fall: 7, span: 0.7 })
          break
        case 'weight':
          this.particles.burst(at, 12, ['#8f8ea3', ...dust], { speed: 3.5, up: 2, size: 0.18, fall: 6 })
          break
        case 'block':
          this.particles.burst(at.setY(at.y + 1), 20, ['#c9f3ff', '#7fdcff', '#ffffff'], { speed: 5, up: 3, size: 0.13, fall: 2, span: 0.5, spread: 1.2 })
          break
        case 'fall':
          this.particles.burst(at.setY(at.y - 2), 14, world.theme.pit.splash, { speed: 3, up: 7, size: 0.2, fall: 14, span: 0.8 })
          break
        case 'boost': case 'spring': case 'perfect': case 'flash':
          this.particles.burst(at, 12, ['#7fe3ff', '#ffffff', '#ffd23f'], { speed: 4, up: 3, span: 0.5 })
          if (r.human) this.kick = 1
          break
        case 'star':
          if (r.human) {
            world.takeStar(e.value)
            this.particles.burst(at.setY(at.y + 1), 7, ['#ffd21f', '#fff3b0'], { speed: 2.6, up: 2.4, size: 0.1, fall: 1 })
          }
          break
        case 'rage':
          this.particles.burst(at.setY(at.y + 0.8), 34, [...FIRE, AURA[r.animal.skill.kind]], { speed: 7.5, up: 5, size: 0.24, span: 0.75 })
          if (r.human) {
            this.kick = 1
            this.shake = 0.45
          }
          if (r.animal.skill.kind === 'quake') {
            this.ring.visible = true
            this.ring.scale.setScalar(0.5)
            world.path.place(this.ring, r.s, r.x, 0.12)
            if (race.player && Math.abs(race.player.s - r.s) < 24) this.shake = 0.7
          }
          break
        case 'smash':
          world.breakObstacle(e.value, race.time, at)
          this.particles.burst(at, 26, world.theme.debris, { speed: 7, up: 6, size: 0.26, fall: 13, span: 0.9, spread: 1.4 })
          if (r.human) this.shake = 0.35
          break
        case 'finish':
          if (!r.human) break
          for (let i = 0; i < 5; i++) this.particles.burst(world.path.point(r.s + 2 + i * 2, (i - 2) * 2.2, 3.5, at), 16, ['#ff5a6b', '#ffd23f', '#4fd1ff', '#8ee07a', '#ffffff'], { speed: 4, up: 4, size: 0.13, fall: 4, span: 1.7 })
          if (e.value > MEDALS.length) break
          for (let i = 0; i < (e.value === 1 ? 4 : 2); i++) this.particles.burst(world.path.point(r.s + 7 + i * 3.5, (i % 2 ? 1 : -1) * (1.5 + i), 5.5 + i * 0.8, at), e.value === 1 ? 30 : 22, MEDALS[e.value - 1], { speed: 6.5, up: 2.5, size: 0.15, fall: 2.2, span: 1.9, spread: 0.4 })
          if (!this.calm) this.kick = 1
          break
      }
    }
  }

  /** blend = เศษของ step ที่ยังไม่ถึง (0-1), moving = false ตอนหยุดเกมชั่วคราว */
  render(dt: number, blend: number, moving = true): void {
    const { world, race } = this
    if (!world) return
    if (moving) this.clock += dt
    const step = moving ? dt : 0
    if (race) this.drawRace(race, world, step, blend)
    else this.drawIndoors(step)
    this.particles.update(step, this.camera)
    this.trails.update(step, this.camera)
    if (this.ring.visible) {
      const size = this.ring.scale.x + step * 26
      this.ring.scale.setScalar(size)
      this.ring.material.opacity = Math.max(0, 1 - size / (QUAKE_RANGE + 2))
      this.ring.visible = size < QUAKE_RANGE + 2
    }
    this.renderer.render(this.scene, this.camera)
    this.adapt(dt)
  }

  /** เครื่องช้า: ลดความละเอียดภาพทีละขั้นจนลื่น ถ้าลดแล้วไม่เร็วขึ้น (ไม่ได้ช้าที่การ์ดจอ) คืนความคมเดิมแล้วเลิกลอง */
  private adapt(dt: number): void {
    const { pace } = this
    if (pace.done || dt >= 0.1) return
    pace.frames += 1
    pace.seconds += dt
    if (pace.frames < 80) return
    const mean = pace.seconds / pace.frames
    pace.frames = pace.seconds = 0
    if (pace.before && mean > pace.before * 0.92) {
      pace.done = true
      return this.sharpen(pace.sharp)
    }
    pace.before = 0
    if (mean < 0.022 || this.ratio <= 0.75) return
    pace.before = mean
    pace.sharp = this.ratio
    this.sharpen(Math.max(0.75, this.ratio * 0.8))
  }
  private sharpen(ratio: number): void {
    this.ratio = ratio
    this.renderer.setPixelRatio(ratio)
    this.resize()
  }

  /** แสงมาจากด้านหลังกล้องเสมอ: front 0 = กล้องอยู่หลังตัววิ่ง, 1 = กล้องอยู่ข้างหน้า */
  private light(world: World, s: number, front: number): void {
    const h = world.path.heading(s)
    const along = -13 + front * 28
    const at = world.path.point(s, 0, 0, this.sun.target.position)
    this.sun.position.set(at.x + Math.cos(h) * 9 + Math.sin(h) * along, at.y + 26, at.z + Math.sin(h) * 9 - Math.cos(h) * along)
    this.sun.target.updateMatrixWorld()
  }

  private drawIndoors(dt: number): void {
    const follow = this.calm ? 1 : 1 - Math.exp(-5.5 * dt)
    this.glide += ((this.place === 'room' ? 1 : 0) - this.glide) * follow
    this.twirl *= Math.exp(-3.6 * dt)
    for (const a of ANIMALS) {
      const actor = this.actors[a.id]
      const { home, shadow, model: { root } } = actor
      actor.since += dt
      root.visible = !actor.away
      if (actor.away) {
        shadow.visible = false
        continue
      }
      const stand = home === PODIUM
      const jog = stand && this.jog && actor.trail !== null
      if (stand) this.sidle += ((jog ? 1.15 : 0) - this.sidle) * follow
      // กระโดดลงมานั่งหรือยืนที่ใหม่
      const drop = Math.max(0, 1 - actor.since / 0.38)
      root.position.set(home[0], home[1] + drop * drop * 0.9, home[2])
      root.rotation.set(0, stand ? this.spin + this.twirl + this.sidle + (jog ? 0 : Math.sin(this.clock * 0.6) * 0.35) : home[0] * -0.09, 0)
      const joy = stand && ((actor.since > 0.3 && actor.since < 1.5) || this.clock % 8 < 1.3)
      actor.model.update({ ...REST, mode: jog ? 'run' : stand ? (joy ? 'cheer' : 'idle') : 'sit', speed: jog ? 11 : 0, time: this.clock, dt, grounded: jog || drop === 0 })
      if (jog) this.shedIndoors(actor, dt)
      shadow.visible = stand
      shadow.position.set(home[0], home[1] + 0.01, home[2])
      shadow.scale.setScalar(root.scale.x)
    }
    // ถอยกล้องให้เห็นครบในส่วนของจอที่แผงข้อมูลไม่ได้บัง
    for (const key of ['top', 'right', 'bottom'] as const) this.shown = { ...this.shown, [key]: this.shown[key] + (this.insets[key] - this.shown[key]) * follow }
    this.camera.fov = 34
    this.lens()
    const { clientWidth: w, clientHeight: h } = this.canvas
    const { top, right, bottom } = this.shown
    const sway = this.calm ? 0 : Math.sin(this.clock * 0.3)
    const spot = ({ at, wide, high }: (typeof FRAMES)[Indoors], eye: THREE.Vector3, aim: THREE.Vector3): void => {
      const far = (Math.max(wide / Math.max(160, w - right), high / Math.max(120, h - top - bottom)) * h) / 2 / Math.tan(THREE.MathUtils.degToRad(17))
      aim.fromArray(at)
      eye.set(at[0] + sway * 0.3, at[1] + far * 0.07, at[2] + far)
    }
    const { position } = this.camera
    if (this.place === 'lounge') spot(FRAMES.lounge, position, this.aim)
    else {
      spot(FRAMES.lobby, this.eye, this.aim)
      spot(FRAMES.room, position, this.v)
      position.lerpVectors(this.eye, position, this.glide)
      this.aim.lerp(this.v, this.glide)
    }
    this.camera.lookAt(this.aim)
    this.sun.target.position.set(this.aim.x, 1, 0)
    this.sun.position.set(this.aim.x - 5, 11, 9)
    this.sun.target.updateMatrixWorld()
    ;(this.place === 'lounge' ? this.den : this.club).update(this.clock)
  }

  /** วิ่งอยู่กับที่: พื้นเหมือนเลื่อนไปข้างหลัง ของที่โปรยจึงไหลตาม */
  private shedIndoors(actor: Actor, dt: number): void {
    if (!actor.trail) return
    const { root } = actor.model
    const flow = new THREE.Vector3(-Math.sin(root.rotation.y), 0, -Math.cos(root.rotation.y)).multiplyScalar(JOG)
    this.v.copy(root.position)
    this.v.y += 0.09
    actor.shed.addScaledVector(flow, dt)
    if (this.trails.follow(actor.trail, actor.shed, this.v, flow)) actor.shed.copy(this.v)
  }

  private drawRace(race: Race, world: World, dt: number, blend: number): void {
    const { path } = world
    const me = race.player ?? race.runners[0]
    let focus = { s: 0, x: 0, y: 0 }
    for (const r of race.runners) {
      const actor = this.actors[r.animal.id]
      const s = actor.was.s + (r.s - actor.was.s) * blend
      const x = actor.was.x + (r.x - actor.was.x) * blend
      const y = actor.was.y + (r.y - actor.was.y) * blend
      if (r === me) focus = { s, x, y }
      const { root } = actor.model
      const raised = r.springy > 0 && r.finish === null
      path.point(s, x, y + (raised ? SPRING_LIFT : 0), root.position)
      const done = r.finish !== null && r.speed < 0.6
      // หันไปทางที่วิ่ง หยุดหรือล้มอยู่ก็ค้างทิศเดิม
      if (r.mode === 'run' && Math.hypot(r.speed, r.vx) > 1.2) {
        const off = Math.atan2(r.vx, r.speed) - actor.turn
        actor.turn += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-14 * dt))
      }
      root.rotation.set(0, Math.PI - path.heading(s) - actor.turn, 0)
      actor.flip = Math.max(0, actor.flip - dt)
      // โดนร่างเกรี้ยวกราดกระแทก: หมุนคว้างกลางอากาศ
      const thrown = r.mode === 'down' && r.y > 0.15
      // คู่แข่งที่วิ่งบังระหว่างกล้องกับผู้เล่นกลายเป็นโปร่งแสง
      const inWay = r !== me && me.finish === null && race.time > -0.9 && s < me.s - 0.7 && s > me.s - 8 && Math.abs(x - me.x) < 2
      const smooth = r.rage > 0 && r.animal.skill.kind === 'float'
      const pose: Pose = {
        time: this.clock, dt, speed: Math.hypot(r.speed, r.vx), grounded: r.grounded || smooth, vy: r.vy, modeTime: r.modeTime,
        mode: done ? 'cheer' : race.time < 0 ? 'idle' : r.mode, dashing: r.dashing || r.boostTime > 0 || r.rage > 0,
        steer: r.vx / 8, flip: thrown ? 1 - ((r.modeTime * 1.5) % 1) : actor.flip / FLIP_SECONDS, solid: inWay ? 0.32 : r.rage > 0 && r.animal.skill.kind === 'ghost' ? 0.5 : 1, blink: r.safe > 0 && r.finish === null, rage: r.rage > 0,
      }
      actor.model.update(pose)
      const overGap = r.mode === 'fall' || race.course.gaps.some((g) => s > g.s0 && s < g.s1)
      actor.shadow.visible = !overGap
      path.point(s, x, 0.055, actor.shadow.position)
      actor.shadow.scale.setScalar(Math.max(0.45, 1 - y * 0.16) * root.scale.x)
      this.effects(r, actor, root.position, dt, world, race.time)
      if (actor.trail && race.time > 0) {
        this.v.copy(root.position)
        this.v.y += 0.09
        // หยุดหรือโดนล้มอยู่ไม่โปรย และไม่ลากเส้นข้ามช่วงนั้น
        if (r.mode !== 'run' || Math.hypot(r.speed, r.vx) < 2.5 || this.trails.follow(actor.trail, actor.shed, this.v)) actor.shed.copy(this.v)
      }
      actor.extras.update(r, path.point(s, x, y, this.v), root.rotation.y, root.scale.x, this.clock, this.camera.position)
    }
    world.showTraps(race.traps)

    // กล้องตามหลัง เข้าเส้นแล้ววนไปดูหน้าคนวิ่ง
    const upright = this.camera.aspect < 0.9
    const follow = 1 - Math.exp(-9 * dt)
    this.camX += (focus.x * 0.8 - this.camX) * follow
    this.camLift += (Math.max(0, focus.y) * 0.42 - this.camLift) * follow
    this.kick = Math.max(0, this.kick - dt * 1.4)
    this.shake = Math.max(0, this.shake - dt * 1.6)
    const fast = me.finish === null && me.mode === 'run' && (me.dashing || me.boostTime > 0 || me.rage > 0) ? 1 : 0
    this.rush += (fast - this.rush) * (1 - Math.exp(-6 * dt))
    if (me.finish !== null) this.endTime += dt
    // นับถอยหลังเริ่มจากเห็นหน้าทุกตัวแล้วเหวี่ยงมาด้านหลัง ตอนเข้าเส้นเหวี่ยงกลับไปข้างหน้า
    const opening = this.calm ? 0 : THREE.MathUtils.smoothstep(-race.time, 0.9, 2.7)
    const swing = Math.max(opening, THREE.MathUtils.smoothstep(this.endTime, 0.5, 2.4))
    // วิ่งย้อนกลับมาหากล้อง: ถอยและยกกล้องให้เห็นทางข้างหลังตัว
    const away = me.finish === null && me.mode === 'run' && me.speed < -1.5 ? 1 : 0
    this.back += (away - this.back) * (1 - Math.exp(-3 * dt))
    const back = (upright ? 8.6 : 7) + this.rush * 0.5 + (me.rage > 0 ? 0.9 : 0) + this.back * 3.4
    const angle = swing * Math.PI * 0.94
    const jolt = this.calm ? 0 : this.shake * 0.22
    path.point(focus.s - Math.cos(angle) * back, this.camX + Math.sin(angle) * back * 0.75, (upright ? 4.9 : 4.2) - swing * 2 + this.camLift + this.back * 1.1, this.eye)
    this.eye.x += Math.sin(this.clock * 61) * jolt
    this.eye.y += Math.sin(this.clock * 73) * jolt
    path.point(focus.s + 6.5 * (1 - swing) - this.back * 6.5, this.camX * (1 - swing) + focus.x * swing, 1.05 + this.camLift * 0.9, this.aim)
    this.camera.position.copy(this.eye)
    this.camera.lookAt(this.aim)
    this.camera.fov = (upright ? 72 : 60) + (this.calm ? 0 : this.rush * 7 + this.kick * 6)
    this.camera.updateProjectionMatrix()
    this.streaks.material.opacity = this.calm ? 0 : this.rush * 0.5 * (1 - swing)
    this.streaks.position.z = ((this.clock * 22) % 3) - 1.5
    this.streaks.rotation.z = Math.floor(this.clock * 14) * 1.7
    this.light(world, focus.s + 6 * (1 - swing), swing)
    const shown = race.time - (1 - blend) / 60
    world.update(shown, this.clock, focus.s, this.eye)
  }

  private effects(r: Runner, actor: Actor, at: THREE.Vector3, dt: number, world: World, time: number): void {
    actor.aura.visible = r.rage > 0
    if (actor.aura.visible) {
      const beat = 1 + Math.sin(this.clock * 18) * 0.05
      actor.aura.position.copy(at)
      actor.aura.position.y += 1.2
      actor.aura.scale.set(1.15 * beat, 1.55 * beat, 1.15 * beat)
      actor.aura.material.opacity = Math.min(0.24, r.rage * 0.4)
    }
    const trail = r.dashing || r.boostTime > 0 || r.rage > 0
    actor.dust -= dt * (trail ? 26 : 9) * (r.grounded && Math.abs(r.speed) > 4 ? 1 : trail && r.mode === 'run' ? 0.6 : 0)
    if (actor.dust > 0) return
    actor.dust = 1
    const hot = r.rage > 0 || r.hot > 0
    const floor = r.grounded ? world.course.zones.find((z) => (z.kind === 'ice' || z.kind === 'wave') && r.s > z.s0 && r.s < z.s1) : undefined
    const wet = floor?.kind === 'wave' && soaked(floor, time, r.x)
    const colors = hot ? FIRE : wet ? world.theme.pit.splash : r.boostTime > 0 || floor?.kind === 'ice' ? ['#7fe3ff', '#ffffff'] : [world.theme.road.light, '#fff3df']
    this.v.copy(at)
    this.v.y += r.grounded ? 0.1 : 0.6
    if (wet) this.particles.burst(this.v, 3, colors, { speed: 2.2, up: 2.8, size: 0.13, fall: 8, span: 0.45 })
    else this.particles.burst(this.v, 1, colors, { speed: 0.8, up: 1, size: hot ? 0.2 : trail ? 0.12 : 0.08, fall: hot ? -1 : 0.5, span: 0.38 })
  }
}
