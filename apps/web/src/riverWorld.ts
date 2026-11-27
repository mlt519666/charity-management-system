import * as THREE from 'three'
import { riverStations, type RiverStop } from './riverStations'

const bankZ = (x: number) => 1.4 + Math.sin((x - 3.05) * 0.17) * 1.7
type FeedingEffect = { delta: number; promoted: boolean }

const waterVertex = `
  varying vec3 world;
  void main() {
    world = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`
const waterFragment = `
  uniform float time;
  varying vec3 world;
  void main() {
    float x = world.x;
    float z = world.z;
    float wave = sin(x * 1.2 + z * 4.6 + time * 1.6) +
      sin(x * 2.8 - z * 5.1 - time * 1.1) * 0.54;
    float ribbons = pow(0.5 + 0.5 * sin(wave * 1.6 + z * 2.0), 8.0);
    float chop = pow(0.5 + 0.5 * sin(x * 9.0 + z * 16.0 - time * 3.4 + wave), 18.0);
    float reflection = exp(-abs(x + z * 0.37 + 2.2 + wave * 0.33) * 0.25);
    vec3 color = mix(vec3(0.016, 0.058, 0.122), vec3(0.018, 0.24, 0.29),
      0.40 + 0.26 * sin(x * 0.20 - z * 0.24 + wave * 0.12));
    color += vec3(0.06, 0.34, 0.36) * ribbons * (0.32 + 0.56 * reflection);
    color += mix(vec3(0.05, 0.26, 0.37), vec3(0.41, 0.49, 0.31), reflection) * chop * reflection;
    float mist = 1.0 - smoothstep(-17.0, -5.0, z);
    gl_FragColor = vec4(mix(color, vec3(0.12, 0.19, 0.30), mist * 0.55), 1.0);
    #include <colorspace_fragment>
  }
`

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function makeSparkles(count: number, range: (random: () => number) => [number, number, number], seed: number) {
  const random = seededRandom(seed)
  const positions: number[] = []
  const sizes: number[] = []
  const phases: number[] = []
  for (let i = 0; i < count; i++) {
    positions.push(...range(random))
    sizes.push(2 + random() * 5.5)
    phases.push(random() * 6.28)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1))
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1))
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, pixelRatio: { value: 1 } },
    depthWrite: false,
    transparent: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float phase;
      attribute float size;
      uniform float time;
      uniform float pixelRatio;
      varying float light;
      varying float warmth;
      void main() {
        vec3 p = position;
        p.x += sin(time * 0.55 + phase) * 0.20;
        p.y += cos(time * 0.70 + phase) * 0.14;
        light = 0.28 + 0.72 * pow(0.5 + 0.5 * sin(time * 1.7 + phase), 2.0);
        warmth = sin(phase * 3.0) * 0.5 + 0.5;
        gl_PointSize = size * pixelRatio * (0.64 + 0.52 * light);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying float light;
      varying float warmth;
      void main() {
        vec2 p = abs(gl_PointCoord - 0.5);
        float glow = exp(-dot(p,p) * 20.0);
        float rays = exp(-min(p.x,p.y) * 34.0 - max(p.x,p.y) * 8.0);
        vec3 color = mix(vec3(0.33,0.88,0.90), vec3(1.0,0.75,0.43), warmth);
        gl_FragColor = vec4(color, (glow * 0.62 + rays * 0.38) * light);
        #include <colorspace_fragment>
      }
    `,
  })
  return new THREE.Points(geometry, material)
}

function makePig() {
  const root = new THREE.Group()
  const character = new THREE.Group()
  root.add(character)
  const sphere = new THREE.SphereGeometry(1, 28, 20)
  const pink = new THREE.MeshStandardMaterial({ color: 0xffa5bc, roughness: 0.37 })
  const pale = new THREE.MeshStandardMaterial({ color: 0xffcad2, roughness: 0.45 })
  const rose = new THREE.MeshStandardMaterial({ color: 0xeb718f, roughness: 0.42 })
  const ink = new THREE.MeshStandardMaterial({ color: 0x260e32, roughness: 0.20 })
  const bright = new THREE.MeshBasicMaterial({ color: 0xfff3f0 })
  const scarf = new THREE.MeshStandardMaterial({ color: 0x43e6b8, roughness: 0.5 })
  const gold = new THREE.MeshStandardMaterial({ color: 0xffce75, emissive: 0x9e5332, emissiveIntensity: 0.5 })
  for (const material of [pink, pale, rose, ink, bright, scarf, gold]) material.fog = false
  function oval(parent: THREE.Object3D, material: THREE.Material, position: number[], scale: number[]) {
    const model = new THREE.Mesh(sphere, material)
    model.position.fromArray(position)
    model.scale.fromArray(scale)
    parent.add(model)
    return model
  }
  oval(character, pink, [0, 0.81, -0.21], [0.74, 0.60, 0.87])
  oval(character, pale, [0, 0.79, 0.25], [0.61, 0.52, 0.60])
  const head = new THREE.Group()
  head.position.set(0, 1.27, 0.46)
  character.add(head)
  oval(head, pink, [0, 0, 0], [0.69, 0.61, 0.59])
  oval(head, pale, [0, -0.15, 0.46], [0.43, 0.32, 0.28])
  oval(head, rose, [0, -0.16, 0.64], [0.34, 0.22, 0.15])
  for (const side of [-1, 1]) {
    const ear = oval(head, pink, [side * 0.46, 0.47, -0.07], [0.23, 0.37, 0.16])
    ear.rotation.z = side * -0.43
    oval(ear, rose, [0, 0.02, 0.62], [0.65, 0.72, 0.44])
    oval(head, ink, [side * 0.33, 0.08, 0.47], [0.095, 0.13, 0.071])
    oval(head, bright, [side * 0.33 - 0.026, 0.126, 0.527], [0.027, 0.033, 0.018])
    oval(head, rose, [side * 0.47, -0.14, 0.41], [0.116, 0.085, 0.036])
    oval(head, ink, [side * 0.122, -0.15, 0.773], [0.053, 0.070, 0.018])
  }
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.072, 9, 36), scarf)
  band.rotation.x = Math.PI / 2 - 0.23
  band.scale.set(1.04, 1.25, 1)
  band.position.set(0, 0.93, 0.53)
  character.add(band)
  const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), gold)
  charm.position.set(0.04, 0.84, 1.03)
  charm.rotation.z = 0.18
  character.add(charm)
  const legs: THREE.Group[] = []
  for (const z of [-0.58, 0.30]) for (const x of [-0.43, 0.43]) {
    const leg = new THREE.Group()
    leg.position.set(x, 0.56, z)
    oval(leg, pink, [0, -0.19, 0], [0.17, 0.40, 0.18])
    oval(leg, rose, [0, -0.36, 0.06], [0.18, 0.16, 0.22])
    character.add(leg)
    legs.push(leg)
  }
  const curl: THREE.Vector3[] = []
  for (let i = 0; i <= 30; i++) {
    const theta = i / 30 * Math.PI * 2.1
    const radius = 0.25 - i / 30 * 0.17
    curl.push(new THREE.Vector3(Math.sin(theta) * radius, 0.91 + Math.cos(theta) * radius, -0.87 - i * 0.013))
  }
  character.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curl), 28, 0.055, 7), pink))
  const mouth = oval(head, ink, [0, -0.313, 0.646], [0.105, 0.022, 0.037])
  return { root, character, head, legs, mouth }
}

export function createRiverWorld(
  host: HTMLDivElement,
  surface: HTMLDivElement | undefined,
  onStation: (station: RiverStop) => void,
  onInteraction: () => void,
  onContextLost: () => void,
) {
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x18233d, 0.042)
  const camera = new THREE.OrthographicCamera(-12, 12, 6, -6, 0.1, 100)
  camera.position.set(6, 4.7, 15)
  camera.lookAt(0, 0.95, -2.3)
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65))
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)
  scene.add(new THREE.HemisphereLight(0xcce1ff, 0x695b83, 2.12))
  const moonlight = new THREE.DirectionalLight(0xffe6ca, 2.9)
  moonlight.position.set(-5, 9, 5)
  const rim = new THREE.DirectionalLight(0x65ffe1, 1.9)
  rim.position.set(6, 3, -3)
  scene.add(moonlight, rim)
  const water = new THREE.Mesh(new THREE.PlaneGeometry(145, 46),
    new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: waterVertex, fragmentShader: waterFragment }))
  water.rotation.x = -Math.PI / 2
  water.position.set(24, -0.30, -2)
  scene.add(water)

  const bank = new THREE.Mesh(new THREE.CylinderGeometry(5, 4.5, 0.75, 64),
    [new THREE.MeshStandardMaterial({ color: 0x1b5b56 }), new THREE.MeshStandardMaterial({ color: 0x234b4b }),
      new THREE.MeshStandardMaterial({ color: 0x163038 })])
  bank.scale.set(1.31, 1, 0.82)
  bank.position.set(3.1, -0.29, 1.4)
  scene.add(bank)
  const shore = new THREE.Shape()
  shore.moveTo(5, -(bankZ(5) - 2.8))
  for (let x = 6; x <= 56; x++) shore.lineTo(x, -(bankZ(x) - 2.8))
  shore.quadraticCurveTo(59, -bankZ(56), 56, -(bankZ(56) + 2.8))
  for (let x = 55; x >= 5; x--) shore.lineTo(x, -(bankZ(x) + 2.8))
  shore.closePath()
  const shoreline = new THREE.Mesh(new THREE.ExtrudeGeometry(shore, { depth: 0.46, bevelEnabled: false }), [
    new THREE.MeshStandardMaterial({ color: 0x234b4b }),
    new THREE.MeshStandardMaterial({ color: 0x1b5b56 }),
  ])
  shoreline.position.y = -0.378
  shoreline.rotation.x = -Math.PI / 2
  scene.add(shoreline)
  const random = seededRandom(68)
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0)
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0x5d6e85, roughness: 0.95 })
  const blossom = new THREE.MeshBasicMaterial({ color: 0xf9ba76 })
  const stem = new THREE.MeshStandardMaterial({ color: 0x59a484 })
  const blossomGeometry = new THREE.IcosahedronGeometry(0.115)
  const stalkGeometry = new THREE.CylinderGeometry(0.026, 0.035, 0.32, 5)
  const twigGeometry = new THREE.CylinderGeometry(0.075, 0.13, 1.6, 6)
  const needlesGeometry = new THREE.ConeGeometry(0.6, 1.25, 7)
  const wood = new THREE.MeshStandardMaterial({ color: 0x44364a })
  const needles = [0x245f5a, 0x2a786b, 0x479884].map(color => new THREE.MeshStandardMaterial({ color }))
  function tree(x: number, z: number, scale: number, level: number) {
    const group = new THREE.Group()
    const twig = new THREE.Mesh(twigGeometry, wood)
    twig.position.y = 0.8
    group.add(twig)
    needles.forEach((material, index) => {
      const layer = new THREE.Mesh(needlesGeometry, material)
      layer.position.y = 0.95 + index * 0.51
      layer.scale.setScalar(1 - index * 0.16)
      group.add(layer)
    })
    group.position.set(x, level, z)
    group.scale.setScalar(scale)
    group.rotation.y = random() * 6
    scene.add(group)
  }
  const horizon = new THREE.Mesh(new THREE.PlaneGeometry(145, 7),
    new THREE.MeshBasicMaterial({ color: 0x24334a }))
  horizon.rotation.x = -Math.PI / 2
  horizon.position.set(24, -0.24, -22)
  scene.add(horizon)
  for (let i = 0; i < 57; i++) {
    const x = -28 + i * 2.1 + random()
    const z = -15.5 - random() * 4.2
    tree(x, z, 0.45 + random() * 0.9, -0.24)
  }
  for (let i = 0; i < 34; i++) {
    const angle = i / 34 * Math.PI * 2
    const x = 3.1 + Math.cos(angle) * (5.9 + random() * 0.35)
    const z = 1.4 + Math.sin(angle) * (3.72 + random() * 0.28)
    const stone = new THREE.Mesh(rockGeometry, rockMaterial)
    stone.position.set(x, -0.01, z)
    stone.rotation.set(random(), random() * 6, random())
    const size = 0.15 + random() * 0.28
    stone.scale.set(size * 1.5, size * 0.72, size)
    scene.add(stone)
    if (i % 4 === 0 && z < 3.2) tree(x * 0.91 + 0.27, z * 0.91, 0.6 + random() * 0.46, 0.08)
    const flower = new THREE.Mesh(blossomGeometry, blossom)
    const stalk = new THREE.Mesh(stalkGeometry, stem)
    flower.position.set(x * 0.83 + 0.52, 0.35, z * 0.83 + 0.24)
    stalk.position.copy(flower.position).y = 0.21
    scene.add(flower, stalk)
  }
  for (let i = 0; i < 49; i++) {
    const x = 9 + i
    const z = bankZ(x) + (i % 2 ? -2.55 : 2.55)
    const stone = new THREE.Mesh(rockGeometry, rockMaterial)
    const size = 0.16 + random() * 0.24
    stone.position.set(x, -0.015, z)
    stone.rotation.y = random() * 6
    stone.scale.set(size * 1.6, size * 0.8, size)
    scene.add(stone)
    if (i % 4 === 1) tree(x, z, 0.5 + random() * 0.45, 0.08)
  }
  const stationMeshes = riverStations.map(({ id, x, color }, index) => {
    const group = new THREE.Group()
    const post = new THREE.Mesh(twigGeometry, wood)
    post.position.y = 0.8
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.34), new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.62,
    }))
    lantern.position.y = 1.85
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.033, 6, 20), new THREE.MeshBasicMaterial({ color }))
    trim.rotation.x = Math.PI / 2
    trim.position.y = 1.85
    group.add(post, lantern, trim)
    group.position.set(x + 1.4, 0.085, bankZ(x + 1.4) - 1.65 - (index % 2) * 0.22)
    scene.add(group)
    return { id, group, lantern, trim }
  })
  const book = new THREE.BoxGeometry(0.98, 0.16, 0.66)
  const storyColors = [0xf5af74, 0x63dacc, 0xbe93e3].map(color =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.65 }))
  for (let i = 0; i < 3; i++) {
    const volume = new THREE.Mesh(book, storyColors[i])
    volume.position.set(12.8 + i * 0.06, 0.17 + i * 0.16, bankZ(12.8) + 1.48)
    volume.rotation.y = i * 0.25
    scene.add(volume)
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.62, 0.65), storyColors[2])
  crate.position.set(21.7, 0.40, bankZ(21.7) + 1.35)
  const heartSides = new THREE.Shape()
  heartSides.moveTo(0, -0.21)
  heartSides.bezierCurveTo(-0.10, -0.12, -0.34, 0.06, -0.22, 0.20)
  heartSides.quadraticCurveTo(-0.12, 0.31, 0, 0.18)
  heartSides.quadraticCurveTo(0.12, 0.31, 0.22, 0.20)
  heartSides.bezierCurveTo(0.34, 0.06, 0.10, -0.12, 0, -0.21)
  const heart = new THREE.Mesh(new THREE.ShapeGeometry(heartSides), new THREE.MeshBasicMaterial({ color: 0xffa9bd }))
  heart.position.set(0, 0.01, 0.326)
  crate.add(heart)
  scene.add(crate)
  const lanternBase = new THREE.CylinderGeometry(0.27, 0.34, 0.09, 8)
  const lanternSilk = new THREE.CylinderGeometry(0.19, 0.23, 0.34, 8)
  const silk = new THREE.MeshBasicMaterial({ color: 0xffcb85 })
  const driftLanterns = Array.from({ length: 8 }, (_, i) => {
    const group = new THREE.Group()
    const flame = new THREE.Mesh(lanternSilk, silk)
    flame.position.y = 0.18
    group.add(new THREE.Mesh(lanternBase, wood), flame)
    group.position.set(26 + i * 1.35, -0.24, 4.3 + (i % 3) * 0.8)
    scene.add(group)
    return group
  })
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.54, 28, 18),
    new THREE.MeshBasicMaterial({ color: 0xffdb9d, fog: false }))
  moon.position.set(-3.1, 2.85, -15.1)
  scene.add(moon)
  const stars = makeSparkles(460, r => [r() * 110 - 31, 1.4 + r() * 13, -20 + r() * 8], 140)
  const fireflies = makeSparkles(170, r => [r() * 77 - 10, 0.6 + r() * 3.9, r() * 14 - 9], 235)
  scene.add(stars, fireflies)

  const pig = makePig()
  pig.root.position.set(3.05, 0.085, 1.32)
  pig.root.rotation.y = -0.28
  pig.root.scale.setScalar(1.42)
  scene.add(pig.root)
  const glintGeometry = new THREE.OctahedronGeometry(0.13)
  const glintMaterial = new THREE.MeshBasicMaterial({ color: 0xffcf81, fog: false })
  const greetingGlints = Array.from({ length: 10 }, () => new THREE.Mesh(glintGeometry, glintMaterial))
  scene.add(...greetingGlints)
  const meal = new THREE.Group()
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.27, 0.1, 24),
    new THREE.MeshStandardMaterial({ color: 0x6ae4de, roughness: 0.34 }))
  const rimDish = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.044, 10, 24), dish.material)
  rimDish.rotation.x = -Math.PI / 2
  rimDish.position.y = 0.064
  const pellets = Array.from({ length: 9 }, (_, index) => {
    const piece = new THREE.Mesh(new THREE.DodecahedronGeometry(0.079),
      index % 2 === 0 ? new THREE.MeshBasicMaterial({ color: 0xffc56e }) : glintMaterial)
    const angle = index * 2.4
    piece.position.set(Math.sin(angle) * (0.095 + index * 0.021), 0.11, Math.cos(angle) * (0.095 + index * 0.021))
    return piece
  })
  meal.add(dish, rimDish, ...pellets)
  meal.visible = false
  scene.add(meal)
  const shadowSurface = document.createElement('canvas')
  shadowSurface.width = shadowSurface.height = 64
  const shadowContext = shadowSurface.getContext('2d')!
  const gradient = shadowContext.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(0,9,18,.64)')
  gradient.addColorStop(1, 'rgba(0,9,18,0)')
  shadowContext.fillStyle = gradient
  shadowContext.fillRect(0, 0, 64, 64)
  const shadowTexture = new THREE.CanvasTexture(shadowSurface)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.25),
    new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.095
  scene.add(shadow)

  const target = new THREE.Vector3().copy(pig.root.position)
  const step = new THREE.Vector3()
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.085)
  const hit = new THREE.Vector3()
  const cameraFocus = new THREE.Vector2(pig.root.position.x, pig.root.position.z)
  const held = new THREE.Vector2()
  let activeStation: RiverStop = 'home'
  let feeding: FeedingEffect | undefined
  let mealTime = 0
  let flight = false
  let paused = false
  let greeting = 0
  let time = 0
  let previous = performance.now()
  let frame = 0
  function aim(x: number, z: number) {
    const nextX = THREE.MathUtils.clamp(x, -1.8, 53)
    target.set(nextX, target.y, THREE.MathUtils.clamp(z, bankZ(nextX) - 1.85, bankZ(nextX) + 1.85))
    if (paused) {
      pig.root.rotation.y = Math.atan2(target.x - pig.root.position.x, target.z - pig.root.position.z)
      pig.root.position.copy(target)
      cameraFocus.set(target.x, target.z)
      draw(0)
    }
  }
  function visit(id: RiverStop) {
    activeStation = id
    const station = riverStations.find(stop => stop.id === id)!
    flight = true
    aim(station.x, bankZ(station.x))
  }
  function interact() {
    greeting = 1
    onInteraction()
    if (paused) draw(0)
  }
  function tap(clientX: number, clientY: number) {
    const box = renderer.domElement.getBoundingClientRect()
    pointer.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    if (raycaster.intersectObject(pig.root, true).length) { interact(); return }
    const station = stationMeshes.find(stop => raycaster.intersectObject(stop.group, true).length)
    if (station) { onStation(station.id); return }
    flight = false
    if (raycaster.ray.intersectPlane(plane, hit)) aim(hit.x, hit.z)
  }
  function placeCamera() {
    const visible = surface?.getBoundingClientRect()
    const full = host.getBoundingClientRect()
    if (!full.width || !full.height) return
    const width = visible?.width || full.width
    const height = visible?.height || full.height
    const narrow = width < 500
    const scale = Math.max(height / 8.3, width / 13.5)
    const centerX = visible ? visible.left + width * 0.5 - full.left : full.width * 0.68
    const centerY = visible ? visible.top + height * 0.58 - full.top : full.height * 0.64
    camera.left = -centerX / scale
    camera.right = (full.width - centerX) / scale
    camera.top = centerY / scale
    camera.bottom = -(full.height - centerY) / scale
    const x = cameraFocus.x
    const z = cameraFocus.y
    camera.position.set(x + (narrow ? 5.3 : 6.4), 5.9, z + 13)
    camera.lookAt(x, 0.65, z)
    camera.updateProjectionMatrix()
  }
  function draw(dt: number) {
    time += dt
    if (feeding) {
      mealTime += dt
      if (mealTime >= 2.65) {
        greeting = feeding.promoted ? 1.65 : 1
        feeding = undefined
      }
    } else if (dt > 0 && held.lengthSq()) {
      flight = false
      aim(pig.root.position.x + held.x * 0.65, pig.root.position.z + held.y * 0.65)
    }
    greeting = Math.max(0, greeting - dt * 0.85)
    water.material.uniforms.time!.value = time
    stars.material.uniforms.time!.value = time
    fireflies.material.uniforms.time!.value = time + 2
    stationMeshes.forEach(({ id, lantern, trim }) => {
      lantern.rotation.y = time * 0.6
      trim.scale.setScalar(id === activeStation ? 1.22 + Math.sin(time * 2.3) * 0.15 : 0.86)
    })
    driftLanterns.forEach((lantern, i) => {
      lantern.position.x = 26 + i * 1.35 + Math.sin(time * 0.45 + i) * 0.68
      lantern.position.y = -0.25 + Math.sin(time * 1.4 + i) * 0.035
      lantern.rotation.z = Math.sin(time * 1.1 + i) * 0.09
    })
    step.subVectors(target, pig.root.position)
    const distance = step.length()
    if (!feeding && distance > 0.025) {
      const speed = flight ? Math.max(4.5, distance * 2.6) : 3.9
      pig.root.position.addScaledVector(step, Math.min(distance, dt * speed) / distance)
      const { x, z } = pig.root.position
      pig.root.position.z = THREE.MathUtils.clamp(z, bankZ(x) - 1.85, bankZ(x) + 1.85)
      const angle = Math.atan2(step.x, step.z)
      const rotation = angle - pig.root.rotation.y
      pig.root.rotation.y += Math.atan2(Math.sin(rotation), Math.cos(rotation)) * Math.min(1, dt * 12)
    }
    const gait = !feeding && distance > 0.025 ? 1 : 0
    const bounce = !feeding && greeting > 0 ? Math.abs(Math.sin((1 - greeting) * 10)) * greeting * 0.38 : 0
    pig.character.position.y = Math.sin(time * (gait ? 15 : 2.9)) * (gait ? 0.065 : 0.024) + bounce
    pig.head.rotation.z = Math.sin(time * 3.2) * (0.05 + greeting * 0.17)
    const bite = feeding ? THREE.MathUtils.smoothstep(mealTime, 0, 0.45) *
      (1 - THREE.MathUtils.smoothstep(mealTime, 1.95, 2.36)) : 0
    pig.head.rotation.x = bite * (0.77 + Math.sin(mealTime * 21) * 0.12)
    pig.head.position.y = 1.27 - bite * 0.45
    pig.mouth.scale.y = 0.022 + bite * (0.027 + 0.024 * Math.sin(mealTime * 21))
    meal.visible = Boolean(feeding)
    pellets.forEach((piece, index) => { piece.visible = mealTime < 0.54 + index * 0.18 })
    pig.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(time * 15 + (index === 0 || index === 3 ? 0 : Math.PI)) * gait * 0.43 })
    greetingGlints.forEach((glint, index) => {
      glint.visible = greeting > 0
      if (!glint.visible) return
      const angle = index * Math.PI * 2 / greetingGlints.length
      const spread = 1 - Math.min(1, greeting)
      const radius = 0.95 + spread * 1.7
      glint.position.set(pig.root.position.x + Math.cos(angle) * radius, 1.6 + spread * 1.4,
        pig.root.position.z + Math.sin(angle) * radius)
      glint.scale.setScalar(Math.max(0.2, greeting))
      glint.rotation.y = time * 2
    })
    shadow.position.set(pig.root.position.x, 0.10, pig.root.position.z)
    const follow = Math.min(1, dt * (flight ? 8 : 5))
    cameraFocus.x = THREE.MathUtils.lerp(cameraFocus.x, pig.root.position.x, follow)
    cameraFocus.y = THREE.MathUtils.lerp(cameraFocus.y, pig.root.position.z, follow)
    placeCamera()
    renderer.render(scene, camera)
  }
  function tick(now: number) {
    const dt = Math.min((now - previous) / 1000, 0.045)
    previous = now
    draw(dt)
    frame = requestAnimationFrame(tick)
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    renderer.setSize(width, height, false)
    stars.material.uniforms.pixelRatio!.value = renderer.getPixelRatio()
    fireflies.material.uniforms.pixelRatio!.value = renderer.getPixelRatio()
    draw(0)
  }
  function loseContext(event: Event) {
    event.preventDefault()
    cancelAnimationFrame(frame)
    onContextLost()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  if (surface) observer.observe(surface)
  renderer.domElement.addEventListener('webglcontextlost', loseContext)
  resize()
  frame = requestAnimationFrame(tick)
  return {
    move(x: number, z: number) {
      flight = false
      if (!feeding) aim(target.x + x * 0.63, target.z + z * 0.63)
    },
    hold(x: number, z: number) { held.set(x, z) },
    tap,
    visit,
    center: () => visit(activeStation),
    eat(effect: FeedingEffect) {
      const { x, z } = pig.root.position
      target.copy(pig.root.position)
      pig.root.rotation.y = 0.83
      if (paused) { greeting = 1; draw(0); return }
      feeding = effect
      mealTime = 0
      greeting = 0
      meal.position.set(x + Math.sin(0.83) * 1.56, 0.14, z + Math.cos(0.83) * 1.56)
    },
    interact,
    pause(value: boolean) {
      if (paused === value) return
      paused = value
      cancelAnimationFrame(frame)
      if (!paused) { previous = performance.now(); frame = requestAnimationFrame(tick) }
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.domElement.removeEventListener('webglcontextlost', loseContext)
      const geometry = new Set<THREE.BufferGeometry>()
      const materials = new Set<THREE.Material>()
      scene.traverse(item => {
        if (item instanceof THREE.Mesh || item instanceof THREE.Points) {
          geometry.add(item.geometry)
          for (const material of [item.material].flat()) materials.add(material)
        }
      })
      geometry.forEach(item => item.dispose())
      materials.forEach(item => item.dispose())
      shadowTexture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
