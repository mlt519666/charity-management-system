import * as THREE from 'three'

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
  return { root, character, head, legs }
}

export function createRiverWorld(
  host: HTMLDivElement,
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
  const water = new THREE.Mesh(new THREE.PlaneGeometry(77, 34),
    new THREE.ShaderMaterial({ uniforms: { time: { value: 0 } }, vertexShader: waterVertex, fragmentShader: waterFragment }))
  water.rotation.x = -Math.PI / 2
  water.position.set(0, -0.30, 0)
  scene.add(water)

  const bank = new THREE.Mesh(new THREE.CylinderGeometry(5, 4.5, 0.75, 64),
    [new THREE.MeshStandardMaterial({ color: 0x1b5b56 }), new THREE.MeshStandardMaterial({ color: 0x234b4b }),
      new THREE.MeshStandardMaterial({ color: 0x163038 })])
  bank.scale.set(1.31, 1, 0.82)
  bank.position.set(3.1, -0.29, 1.4)
  scene.add(bank)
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
  const horizon = new THREE.Mesh(new THREE.PlaneGeometry(74, 7),
    new THREE.MeshBasicMaterial({ color: 0x24334a }))
  horizon.rotation.x = -Math.PI / 2
  horizon.position.set(0, -0.24, -18.1)
  scene.add(horizon)
  for (let i = 0; i < 24; i++) {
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
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.54, 28, 18),
    new THREE.MeshBasicMaterial({ color: 0xffdb9d, fog: false }))
  moon.position.set(-3.1, 2.85, -15.1)
  scene.add(moon)
  const stars = makeSparkles(300, r => [r() * 65 - 32.5, 1.4 + r() * 9, -18 + r() * 8], 140)
  const fireflies = makeSparkles(90, r => [r() * 22 - 9, 0.6 + r() * 3.9, r() * 14 - 9], 235)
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
  let paused = false
  let greeting = 0
  let time = 0
  let previous = performance.now()
  let frame = 0
  function aim(x: number, z: number) {
    const limit = Math.max(1, Math.hypot((x - 3.1) / 4.2, (z - 1.4) / 2.65))
    target.set(3.1 + (x - 3.1) / limit, target.y, 1.4 + (z - 1.4) / limit)
    if (paused) {
      pig.root.rotation.y = Math.atan2(target.x - pig.root.position.x, target.z - pig.root.position.z)
      pig.root.position.copy(target)
      draw(0)
    }
  }
  function interact() {
    greeting = 1
    onInteraction()
    if (paused) draw(0)
  }
  function tap(event: PointerEvent) {
    const box = renderer.domElement.getBoundingClientRect()
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    if (raycaster.intersectObject(pig.root, true).length) { interact(); return }
    if (raycaster.ray.intersectPlane(plane, hit)) aim(hit.x, hit.z)
  }
  function draw(dt: number) {
    time += dt
    greeting = Math.max(0, greeting - dt * 0.85)
    water.material.uniforms.time!.value = time
    stars.material.uniforms.time!.value = time
    fireflies.material.uniforms.time!.value = time + 2
    step.subVectors(target, pig.root.position)
    const distance = step.length()
    if (distance > 0.025) {
      pig.root.position.addScaledVector(step, Math.min(distance, dt * 3.25) / distance)
      const angle = Math.atan2(step.x, step.z)
      const rotation = angle - pig.root.rotation.y
      pig.root.rotation.y += Math.atan2(Math.sin(rotation), Math.cos(rotation)) * Math.min(1, dt * 12)
    }
    const gait = distance > 0.025 ? 1 : 0
    const bounce = greeting > 0 ? Math.abs(Math.sin((1 - greeting) * 10)) * greeting * 0.55 : 0
    pig.character.position.y = Math.sin(time * (gait ? 15 : 2.9)) * (gait ? 0.065 : 0.024) + bounce
    pig.head.rotation.z = Math.sin(time * 3.2) * (0.05 + greeting * 0.17)
    pig.legs.forEach((leg, index) => { leg.rotation.x = Math.sin(time * 15 + (index === 0 || index === 3 ? 0 : Math.PI)) * gait * 0.43 })
    greetingGlints.forEach((glint, index) => {
      glint.visible = greeting > 0
      if (!glint.visible) return
      const angle = index * Math.PI * 2 / greetingGlints.length
      const radius = 0.95 + (1 - greeting) * 1.7
      glint.position.set(pig.root.position.x + Math.cos(angle) * radius, 1.6 + (1 - greeting) * 1.4,
        pig.root.position.z + Math.sin(angle) * radius)
      glint.scale.setScalar(Math.max(0.2, greeting))
      glint.rotation.y = time * 2
    })
    shadow.position.set(pig.root.position.x, 0.10, pig.root.position.z)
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
    const aspect = width / height
    const span = aspect < 1.35 ? 5.4 : 5.1
    camera.left = -span * aspect
    camera.right = span * aspect
    camera.top = span
    camera.bottom = -span
    camera.position.set(aspect < 1.35 ? 8.3 : 6, 4.7, 15)
    camera.lookAt(aspect < 1.35 ? 2.7 : 0, 0.95, -2.3)
    camera.updateProjectionMatrix()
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
  renderer.domElement.addEventListener('pointerdown', tap)
  renderer.domElement.addEventListener('webglcontextlost', loseContext)
  resize()
  frame = requestAnimationFrame(tick)
  return {
    move: (x: number, z: number) => aim(target.x + x * 0.85, target.z + z * 0.72),
    center: () => aim(3.05, 1.32),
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
      renderer.domElement.removeEventListener('pointerdown', tap)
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
