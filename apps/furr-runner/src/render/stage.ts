import * as THREE from 'three'
import { ANIMALS, type AnimalId, type SkillKind } from '../core/animals'
import { buildCourse, type CourseId } from '../core/course'
import { QUAKE_RANGE, type Race, type RaceEvent, type Runner } from '../core/race'
import { AnimalModel, type Pose } from './animal-model'
import { Particles } from './particles'
import { World } from './world'

const AURA: Record<SkillKind, string> = {
  ghost: '#b8a4ff', freeDash: '#ffb02e', float: '#ffd3e6', smash: '#ff4b3a', quake: '#ffc928', gallop: '#5fe0b0', milk: '#ffffff',
}
const FLIP_SECONDS = 0.42
/** ที่ยืนของอีก 6 ตัวในหน้าเลือกตัว เว้นตรงกลางให้ตัวที่เลือก */
const ROW = [4.15, 2.95, 1.75, -1.75, -2.95, -4.15]

interface Actor {
  model: AnimalModel
  aura: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  shadow: THREE.Mesh
  /** ตำแหน่งก่อน step ล่าสุด ใช้ไล่ภาพให้ลื่นระหว่าง step */
  was: { s: number; x: number; y: number }
  flip: number
  dust: number
  /** หน้าเลือกตัว: ก้าวออกมาหน้าแถวแค่ไหน (0-1) และยืนตรงไหนของแถว */
  front: number
  side: number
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
  private readonly ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>
  private readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>
  private world: World | null = null
  private race: Race | null = null
  private picked: AnimalId = 'cat'
  private clock = 0
  private camX = 0
  private camLift = 0
  private kick = 0
  private shake = 0
  private rush = 0
  private endTime = 0
  private insets: Insets = { top: 0, right: 0, bottom: 0 }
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
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.03
    Object.assign(this.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 90 })
    this.scene.add(this.sun, this.sun.target, this.hemi, this.particles.mesh, this.camera)

    const blob = new THREE.CircleGeometry(0.52, 22)
    blob.rotateX(-Math.PI / 2)
    const auraGeo = new THREE.SphereGeometry(1, 20, 14)
    this.actors = Object.fromEntries(ANIMALS.map((a) => {
      const model = new AnimalModel(a)
      const aura = new THREE.Mesh(auraGeo, new THREE.MeshBasicMaterial({ color: AURA[a.skill.kind], transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }))
      const shadow = new THREE.Mesh(blob, new THREE.MeshBasicMaterial({ color: '#2b1d2a', transparent: true, opacity: 0.32, depthWrite: false }))
      aura.visible = false
      this.scene.add(model.root, aura, shadow)
      return [a.id, { model, aura, shadow, was: { s: 0, x: 0, y: 0 }, flip: 0, dust: 0, front: 0, side: 0 }]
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
  }

  /** รูปหน้าของทุกตัวสำหรับใช้ในหน้าจอ วาดจากโมเดลจริง */
  portraits(): Record<AnimalId, string> {
    const size = 176
    const scene = new THREE.Scene()
    const key = new THREE.DirectionalLight('#ffffff', 2.4)
    key.position.set(2, 4, 5)
    scene.add(key, new THREE.HemisphereLight('#ffffff', '#e8c9a8', 1.9))
    const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    this.renderer.setClearColor('#000000', 0)
    const out = Object.fromEntries(ANIMALS.map((a) => {
      const { model } = this.actors[a.id]
      const { parent } = model.root
      model.root.position.set(0, 0, 0)
      model.root.rotation.set(0, 0.32, 0)
      model.update({ ...REST, time: 0, dt: 1 })
      scene.add(model.root)
      const tall = model.root.scale.y
      camera.position.set(0, 1.78 * tall, 4.15 * tall)
      camera.lookAt(0, 1.68 * tall, 0)
      this.renderer.render(scene, camera)
      const copy = document.createElement('canvas')
      copy.width = copy.height = size
      copy.getContext('2d')?.drawImage(this.canvas, 0, 0)
      parent?.add(model.root)
      return [a.id, copy.toDataURL('image/png')]
    })) as Record<AnimalId, string>
    this.renderer.setPixelRatio(this.ratio)
    return out
  }

  setCourse(id: CourseId): void {
    if (this.world?.id === id) return
    this.world?.dispose()
    this.world = new World(buildCourse(id))
    this.scene.add(this.world.group)
    const { theme } = this.world
    this.scene.fog = new THREE.Fog(theme.sky[2], ...theme.fog)
    this.renderer.setClearColor(theme.sky[2], 1)
    this.sun.color.set(theme.sun.color)
    this.sun.intensity = theme.sun.strength
    this.hemi.color.set(theme.hemi.sky)
    this.hemi.groundColor.set(theme.hemi.ground)
    this.hemi.intensity = theme.hemi.strength
  }

  /** พื้นที่จอที่แผงข้อมูลบังอยู่ (px) ภาพจะขยับให้ตัวละครอยู่กลางส่วนที่เหลือ */
  setInsets(insets: Insets): void {
    this.insets = insets
    this.resize()
  }

  resize(): void {
    const w = Math.max(1, this.canvas.clientWidth)
    const h = Math.max(1, this.canvas.clientHeight)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    const { top, right, bottom } = this.insets
    if (top || right || bottom) this.camera.setViewOffset(w, h, right / 2, (bottom - top) / 2, w, h)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
  }

  showLineup(id: AnimalId): void {
    this.race = null
    this.picked = id
    this.world?.reset()
    for (const a of Object.values(this.actors)) {
      a.aura.visible = false
      a.flip = 0
    }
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
    this.endTime = 0
    Object.assign(this.pace, { frames: 0, seconds: 0, before: 0, done: false })
    this.camX = race.player?.x ?? 0
    this.camLift = this.kick = this.shake = this.rush = 0
    this.world?.reset()
    for (const r of race.runners) {
      const a = this.actors[r.animal.id]
      a.flip = 0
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
        case 'stumble':
          this.particles.burst(at, 16, [...dust, '#ffd21f'], { speed: 4.5, up: 4, size: 0.2, fall: 8, span: 0.7 })
          if (r.human) this.shake = 0.5
          break
        case 'fall':
          this.particles.burst(at.setY(at.y - 2), 14, world.id === 'mist' ? ['#ffffff'] : ['#dff6ff', '#7fd0e8'], { speed: 3, up: 7, size: 0.2, fall: 14, span: 0.8 })
          break
        case 'boost': case 'spring': case 'perfect':
          this.particles.burst(at, 12, ['#7fe3ff', '#ffffff', '#ffd23f'], { speed: 4, up: 3, span: 0.5 })
          if (r.human) this.kick = 1
          break
        case 'star':
          if (r.human) {
            world.takeStar(e.value)
            this.particles.burst(at.setY(at.y + 1), 7, ['#ffd21f', '#fff3b0'], { speed: 2.6, up: 2.4, size: 0.1, fall: 1 })
          }
          break
        case 'skill':
          this.particles.burst(at.setY(at.y + 0.8), 22, [AURA[r.animal.skill.kind], '#ffffff'], { speed: 6, up: 3, size: 0.18, span: 0.6 })
          if (r.human) this.kick = 1
          if (r.animal.skill.kind === 'quake') {
            this.ring.visible = true
            this.ring.scale.setScalar(0.5)
            world.path.place(this.ring, r.s, r.x, 0.12)
            if (race.player && Math.abs(race.player.s - r.s) < 24) this.shake = 0.7
          }
          break
        case 'smash':
          world.breakObstacle(e.value, race.time, at)
          this.particles.burst(at, 26, world.id === 'mist' ? ['#8f8896', '#ac7a58', '#c4bdc8'] : ['#efc255', '#d9914f', '#ff4b3a', '#fff6e2'], { speed: 7, up: 6, size: 0.26, fall: 13, span: 0.9, spread: 1.4 })
          if (r.human) this.shake = 0.35
          break
        case 'finish':
          if (r.human) for (let i = 0; i < 5; i++) this.particles.burst(world.path.point(r.s + 2 + i * 2, (i - 2) * 2.2, 3.5, at), 16, ['#ff5a6b', '#ffd23f', '#4fd1ff', '#8ee07a', '#ffffff'], { speed: 4, up: 4, size: 0.13, fall: 4, span: 1.7 })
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
    else this.drawLineup(world, step)
    this.particles.update(step, this.camera)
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

  private drawLineup(world: World, dt: number): void {
    const { path } = world
    let place = 0
    for (const a of ANIMALS) {
      const actor = this.actors[a.id]
      const chosen = a.id === this.picked
      const ease = 1 - Math.exp(-9 * dt)
      actor.front += ((chosen ? 1 : 0) - actor.front) * ease
      actor.side += ((chosen ? 0 : ROW[place++]) - actor.side) * ease
      const k = actor.front
      const hop = Math.sin(k * Math.PI) * 0.5
      const s = -0.4 + k * 4.4
      path.point(s, actor.side, hop, actor.model.root.position)
      actor.model.root.rotation.set(0, Math.PI + (chosen ? Math.sin(this.clock * 0.8) * 0.35 : actor.side * 0.06), 0)
      actor.model.update({ ...REST, mode: chosen && k > 0.9 && this.clock % 5 < 1.5 ? 'cheer' : 'idle', time: this.clock, dt, grounded: hop < 0.05 })
      path.point(s, actor.side, 0.05, actor.shadow.position)
      actor.shadow.visible = true
      actor.shadow.scale.setScalar(actor.model.root.scale.x)
    }
    // ถอยกล้องให้พอดีกับช่องว่างที่เหลือระหว่างโลโก้กับแผงข้อมูล (เมตรต่อพิกเซลของจอ)
    const { clientWidth: w, clientHeight: h } = this.canvas
    const { top, right, bottom } = this.insets
    const wide = w - right
    const scale = Math.max((wide < 620 ? 6.4 : 9.6) / wide, 2.9 / Math.max(120, h - top - bottom))
    const far = (scale * h) / 2 / Math.tan(THREE.MathUtils.degToRad(20))
    this.camera.fov = 40
    this.camera.updateProjectionMatrix()
    path.point(3 + far, Math.sin(this.clock * 0.25) * 0.5, 1.2 + far * 0.085, this.eye)
    path.point(3, 0, 1.2, this.aim)
    this.camera.position.copy(this.eye)
    this.camera.lookAt(this.aim)
    this.light(world, 3, 1)
    this.streaks.material.opacity = 0
    world.update(this.clock, this.clock, 0, this.eye)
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
      path.point(s, x, y, root.position)
      const done = r.finish !== null && r.speed < 0.6
      root.rotation.set(0, Math.PI - path.heading(s) - r.vx * 0.05, 0)
      actor.flip = Math.max(0, actor.flip - dt)
      // คู่แข่งที่วิ่งบังระหว่างกล้องกับผู้เล่นกลายเป็นโปร่งแสง
      const inWay = r !== me && me.finish === null && race.time > -0.9 && s < me.s - 0.7 && s > me.s - 8 && Math.abs(x - me.x) < 2
      const smooth = r.skillTime > 0 && r.animal.skill.kind === 'float'
      const pose: Pose = {
        time: this.clock, dt, speed: r.speed, grounded: r.grounded || smooth, vy: r.vy, modeTime: r.modeTime,
        mode: done ? 'cheer' : race.time < 0 ? 'idle' : r.mode, dashing: r.dashing || r.boostTime > 0 || r.skillTime > 0,
        steer: r.vx / 8, flip: actor.flip / FLIP_SECONDS, solid: inWay ? 0.32 : r.skillTime > 0 && r.animal.skill.kind === 'ghost' ? 0.5 : 1, blink: r.safe > 0 && r.finish === null,
      }
      actor.model.update(pose)
      const overGap = r.mode === 'fall' || race.course.gaps.some((g) => s > g.s0 && s < g.s1)
      actor.shadow.visible = !overGap
      path.point(s, x, 0.055, actor.shadow.position)
      actor.shadow.scale.setScalar(Math.max(0.45, 1 - y * 0.16) * root.scale.x)
      this.effects(r, actor, root.position, dt, world)
    }

    // กล้องตามหลัง เข้าเส้นแล้ววนไปดูหน้าคนวิ่ง
    const upright = this.camera.aspect < 0.9
    const follow = 1 - Math.exp(-9 * dt)
    this.camX += (focus.x * 0.8 - this.camX) * follow
    this.camLift += (Math.max(0, focus.y) * 0.42 - this.camLift) * follow
    this.kick = Math.max(0, this.kick - dt * 1.4)
    this.shake = Math.max(0, this.shake - dt * 1.6)
    const fast = me.finish === null && me.mode === 'run' && (me.dashing || me.boostTime > 0 || me.skillTime > 0) ? 1 : 0
    this.rush += (fast - this.rush) * (1 - Math.exp(-6 * dt))
    if (me.finish !== null) this.endTime += dt
    // นับถอยหลังเริ่มจากเห็นหน้าทุกตัวแล้วเหวี่ยงมาด้านหลัง ตอนเข้าเส้นเหวี่ยงกลับไปข้างหน้า
    const opening = this.calm ? 0 : THREE.MathUtils.smoothstep(-race.time, 0.9, 2.7)
    const swing = Math.max(opening, THREE.MathUtils.smoothstep(this.endTime, 0.5, 2.4))
    const back = (upright ? 8.6 : 7) + this.rush * 0.5
    const angle = swing * Math.PI * 0.94
    const jolt = this.calm ? 0 : this.shake * 0.22
    path.point(focus.s - Math.cos(angle) * back, this.camX + Math.sin(angle) * back * 0.75, (upright ? 4.9 : 4.2) - swing * 2 + this.camLift, this.eye)
    this.eye.x += Math.sin(this.clock * 61) * jolt
    this.eye.y += Math.sin(this.clock * 73) * jolt
    path.point(focus.s + 6.5 * (1 - swing), this.camX * (1 - swing) + focus.x * swing, 1.05 + this.camLift * 0.9, this.aim)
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

  private effects(r: Runner, actor: Actor, at: THREE.Vector3, dt: number, world: World): void {
    actor.aura.visible = r.skillTime > 0 && r.animal.skill.kind !== 'ghost'
    if (actor.aura.visible) {
      const beat = 1 + Math.sin(this.clock * 18) * 0.05
      actor.aura.position.copy(at)
      actor.aura.position.y += 1
      actor.aura.scale.set(0.95 * beat, 1.3 * beat, 0.95 * beat)
      actor.aura.material.opacity = Math.min(0.34, r.skillTime * 0.6)
    }
    const trail = r.dashing || r.boostTime > 0 || r.skillTime > 0
    actor.dust -= dt * (trail ? 26 : 9) * (r.grounded && r.speed > 4 ? 1 : trail && r.mode === 'run' ? 0.6 : 0)
    if (actor.dust > 0) return
    actor.dust = 1
    const colors = r.skillTime > 0 ? [AURA[r.animal.skill.kind], '#ffffff'] : r.boostTime > 0 ? ['#7fe3ff', '#ffffff'] : [world.theme.road.light, '#fff3df']
    this.v.copy(at)
    this.v.y += r.grounded ? 0.1 : 0.6
    this.particles.burst(this.v, 1, colors, { speed: 0.8, up: 1, size: trail ? 0.12 : 0.08, fall: 0.5, span: 0.38 })
  }
}

const REST: Pose = { time: 0, dt: 0, speed: 0, grounded: true, vy: 0, mode: 'idle', modeTime: 0, dashing: false, steer: 0, flip: 0, solid: 1, blink: false }
