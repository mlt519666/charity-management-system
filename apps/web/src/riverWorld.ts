import * as THREE from 'three'
import { bridgeDistance, outfitColors, riverStations, seatsPerSection, stageDistance, type RiverPeer, type RiverStop, type RiverTarget, type SceneDance, type StagePerformer } from './riverStations'
import { buildScenery, riverX } from './riverScenery'
import { danceBeatSeconds, stageTrack } from './riverDanceAudio'
import { bridgeCenter, bridgeContains, bridgeEnd, bridgeLane, bridgeRise, buildFundraisingStage, chairDepth, chairHeight,
  chairWidth, backstage, frontAisle, nearestAisle, performerSpot, performStageAct, rampBase, rampTop,
  stageEntrance, stageSeat, stageSurface, venueX } from './fundraisingStage3d'
import type { FundraisingShow } from './riverStations'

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
    float center = 2.5 * sin(-z * 0.114) + 1.4 * sin(-z * 0.049);
    float wave = sin(x * 1.2 + z * 4.6 + time * 1.6) +
      sin(x * 2.8 - z * 5.1 - time * 1.1) * 0.54;
    float ribbons = pow(0.5 + 0.5 * sin(wave * 1.6 + z * 2.0), 8.0);
    float chop = pow(0.5 + 0.5 * sin(x * 9.0 + z * 16.0 - time * 3.4 + wave), 18.0);
    float reflection = exp(-abs(x - center + wave * 0.33) * 0.50);
    vec3 color = mix(vec3(0.016, 0.058, 0.122), vec3(0.018, 0.24, 0.29),
      0.40 + 0.26 * sin(x * 0.20 - z * 0.24 + wave * 0.12));
    color += vec3(0.06, 0.34, 0.36) * ribbons * (0.32 + 0.56 * reflection);
    color += mix(vec3(0.05, 0.26, 0.37), vec3(0.41, 0.49, 0.31), reflection) * chop * reflection;
    float mist = smoothstep(19.0, 58.0, cameraPosition.z - z);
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
  const fabric = new THREE.MeshStandardMaterial({color:0x66cdb3,roughness:.92,fog:false})
  const fleece = new THREE.MeshStandardMaterial({color:0xc5f1dc,roughness:1,fog:false})
  const cape = oval(character,fabric,[0,1.03,-.37],[.76,.43,.84])
  const coat = oval(character,fabric,[0,.82,-.17],[.77,.53,.84])
  const clasp = oval(character,gold,[0,.8,.83],[.15,.14,.071])
  const hat = new THREE.Group()
  head.add(hat)
  oval(hat,fabric,[0,.39,.025],[.53,.30,.47])
  for(let i=0;i<13;i++){
    const angle=i*2*Math.PI/13
    oval(hat,fleece,[Math.cos(angle)*.47,.27,Math.sin(angle)*.41],[.105,.092,.108])
  }
  oval(hat,fleece,[.08,.66,-.06],[.14,.13,.14])
  function wear(outfit?:string|null) {
    const [style,color]=outfit?.split('-') ?? []
    const pigment=outfitColors.find(item=>item.id===color)
    cape.visible=Boolean(pigment && style==='cape')
    coat.visible=Boolean(pigment && style==='coat')
    clasp.visible=cape.visible || coat.visible
    hat.visible=clasp.visible
    if (pigment) {
      fabric.color.setHex(pigment.hex)
      fleece.color.copy(fabric.color).lerp(bright.color,.48)
    }
  }
  wear()
  return { root, character, head, legs, mouth, wear }
}

function disposePig(root:THREE.Group) {
  const geometry=new Set<THREE.BufferGeometry>(), material=new Set<THREE.Material>()
  root.traverse(item=>{
    if(item instanceof THREE.Mesh){geometry.add(item.geometry);material.add(item.material as THREE.Material)}
  })
  geometry.forEach(item=>item.dispose())
  material.forEach(item=>item.dispose())
}

export function createPigPortrait(host:HTMLElement) {
  const scene=new THREE.Scene(), pig=makePig()
  const camera=new THREE.OrthographicCamera(-1.13,1.13,1.13,-1.13,.1,20)
  camera.position.set(0,1.42,5)
  camera.lookAt(0,1.07,0)
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
  renderer.setSize(144,144,false)
  scene.add(pig.root,new THREE.HemisphereLight(0xffe6ec,0x765778,2.5))
  const light=new THREE.DirectionalLight(0xffebdc,2.25)
  light.position.set(-3,4,5)
  scene.add(light)
  host.appendChild(renderer.domElement)
  return {show(outfit?:string|null){pig.wear(outfit);renderer.render(scene,camera)},
    dispose(){disposePig(pig.root);renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()}}
}

export function createRiverWorld(
  host: HTMLDivElement,
  surface: HTMLDivElement | undefined,
  onTarget: (target: RiverTarget) => void,
  onInteraction: () => void,
  onContextLost: () => void,
  onHints: (hints: { label:string; x:number; y:number }[]) => void = () => {},
) {
  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x18233d, 0.042)
  const camera = new THREE.OrthographicCamera(-12, 12, 6, -6, 0.1, 100)
  camera.position.set(6, 4.7, 15)
  camera.lookAt(0, 0.95, -2.3)
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setClearColor(0x000000, 0)
  const resolutionLimit=window.matchMedia('(pointer: coarse)').matches?1.25:1.65
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, resolutionLimit))
  renderer.domElement.setAttribute('aria-hidden', 'true')
  host.appendChild(renderer.domElement)
  scene.add(new THREE.HemisphereLight(0xcce1ff, 0x695b83, 2.12))
  const moonlight = new THREE.DirectionalLight(0xffe6ca, 2.9)
  moonlight.position.set(-5, 9, 5)
  const rim = new THREE.DirectionalLight(0x65ffe1, 1.9)
  rim.position.set(6, 3, -3)
  scene.add(moonlight, rim)
  const water = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } }, vertexShader: waterVertex, fragmentShader: waterFragment,
    side: THREE.DoubleSide,
  })
  const scenery = buildScenery(scene,water)
  const venue=buildFundraisingStage(scene,makePig)
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.69, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffdfa5, fog: false }))
  const stars = makeSparkles(265, r => [r()*74-37,2+r()*20,-42+r()*12],140)
  const fireflies = makeSparkles(75, r => [r()*25-12.5,0.5+r()*4,r()*35-24],235)
  scene.add(moon,stars,fireflies)

  const pig = makePig()
  pig.root.position.set(riverX(4) + 7.2, 0.085, -4)
  pig.root.rotation.y = 0.36
  const walkingScale=1.42
  const dimensions=new THREE.Box3().setFromObject(pig.root).getSize(new THREE.Vector3())
  const sittingScale=Math.min(walkingScale*.9,chairWidth*.92/dimensions.x,chairDepth*.9/dimensions.z)
  pig.root.scale.setScalar(walkingScale)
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
  const companions = new Map<string,{peer:RiverPeer; model:THREE.Group; actor:ReturnType<typeof makePig>}>()
  let gesture: RiverPeer['gesture']
  let gestureTarget = ''
  let gestureTime = 0
  let pendingGesture: { action:RiverPeer['gesture']; id:string; starts:number }|undefined
  let hintTime = -1
  function nearby(id:string) {
    const other=companions.get(id)?.model
    return Boolean(other && Math.hypot(other.position.x-pig.root.position.x,other.position.z-pig.root.position.z)<=4.7)
  }
  function perform(action:RiverPeer['gesture'], id:string, delay=0) {
    if (delay>0) {
      pendingGesture={action,id,starts:performance.now()+delay}
      return
    }
    if (!nearby(id)) return
    gesture = action
    gestureTarget = id
    gestureTime = 1
    held.set(0,0)
    target.copy(pig.root.position)
  }
  function setPeers(peers:RiverPeer[]) {
    for (const [id,entry] of companions) if (!peers.some(peer=>peer.id===id)) {
      entry.model.removeFromParent()
      disposePig(entry.model)
      companions.delete(id)
    }
    for(const peer of peers){
      const old=companions.get(peer.id)
      if (old) {
        if (old.peer.outfit!==peer.outfit) old.actor.wear(peer.outfit)
        if (peer.gestureAt && peer.gestureAt!==old.peer.gestureAt) perform(peer.gesture,peer.id,peer.gestureDelayMs)
        old.peer=peer
        continue
      }
      const actor=makePig(), model=actor.root
      model.scale.setScalar(1.24)
      actor.wear(peer.outfit)
      model.position.set(riverX(peer.distance)+peer.offset,.085,-peer.distance)
      scene.add(model)
      companions.set(peer.id,{peer,model,actor})
      if (peer.gestureAt) perform(peer.gesture,peer.id,peer.gestureDelayMs)
    }
  }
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
  let bank=1
  let crossing=false
  let seated:number|undefined
  let performer:StagePerformer|undefined
  let stageShow:FundraisingShow|undefined
  let closeup=false
  let cast:StagePerformer[]=[]
  let leavingSeat:number|undefined
  let stageTransit=false
  const waypoints:{x:number;z:number;across?:number;exact?:boolean;walk?:boolean}[]=[]
  function allowed(x:number,z:number) {
    const current=pig.root.position
    const deck=bridgeContains(current.x,current.z)
    if (deck && Math.abs(x-bridgeCenter)<bridgeEnd)
      return {x,z:THREE.MathUtils.clamp(z,-bridgeDistance-bridgeLane,-bridgeDistance+bridgeLane)}
    if (bridgeContains(x,z) && Math.abs(current.z+bridgeDistance)<=bridgeLane)
      return {x,z}
    const distance=bank===1?Math.max(0,-z):-z
    const center=riverX(distance)
    const side=deck ? Math.sign(x-bridgeCenter)||bank : bank
    const point={x:THREE.MathUtils.clamp(x,center+(side===1?3.95:-34),center+(side===1?9.1:-3.95)),z:-distance}
    const blocked=(x:number,z:number)=>venue.blocked(x,z,leavingSeat??seated,stageTransit)
    if(side===1 || !blocked(point.x,point.z)) return point
    if(!blocked(current.x,point.z)) return {x:current.x,z:point.z}
    if(!blocked(point.x,current.z)) return {x:point.x,z:current.z}
    return {x:current.x,z:current.z}
  }
  function updateBank() {
    const {x,z}=pig.root.position
    if(!bridgeContains(x,z)) bank=x>=riverX(-z)?1:-1
  }
  function aim(x: number, z: number) {
    const point=allowed(x,z)
    target.set(point.x,.085,point.z)
    if (paused) {
      pig.root.rotation.y = Math.atan2(target.x - pig.root.position.x, target.z - pig.root.position.z)
      pig.root.position.copy(target)
      updateBank()
      cameraFocus.set(target.x, target.z)
      draw(0)
    }
  }
  function advance() {
    const next=waypoints.shift()
    if (!next) {
      leavingSeat=undefined
      stageTransit=false
      return
    }
    crossing=next.across!==undefined
    flight=!crossing && !next.walk
    if (crossing || next.exact) target.set(next.x,.085,next.z)
    else aim(next.x,next.z)
    if (paused) {
      pig.root.position.copy(target)
      updateBank()
      cameraFocus.set(target.x,target.z)
      crossing=false
      advance()
    }
  }
  function route(destination:RiverStop,seat?:number,preview?:{x:number;z:number}) {
    const stop=riverStations.find(item=>item.id===destination)!
    const side=destination==='stage'?-1:1
    waypoints.length=0
    held.set(0,0)
    const current=pig.root.position
    const leavingStage=stageSurface(current.x,current.z)>.2
    stageTransit=Boolean(leavingStage || (destination==='stage' && performer))
    if(leavingStage && (!performer || destination!=='stage')) {
      waypoints.push({x:current.x,z:backstage,walk:true,exact:true},
        {x:rampTop.x,z:backstage,walk:true,exact:true}, {...rampTop,walk:true,exact:true},
        {...rampBase,walk:true,exact:true})
    }
    const oldSeat=leavingSeat===undefined?undefined:stageSeat(leavingSeat)
    if(oldSeat) {
      const aisle=nearestAisle(oldSeat.z-1.8)
      waypoints.push({x:oldSeat.x,z:aisle,walk:true,exact:true},{x:venueX,z:aisle,walk:true,exact:true})
    }
    const outsideWest=crossing || bridgeContains(current.x,current.z) || bank===1
    if (crossing || bridgeContains(pig.root.position.x,pig.root.position.z)) waypoints.push({x:bridgeCenter+side*(bridgeEnd+.08),z:-bridgeDistance,across:side})
    else if (side!==bank) waypoints.push(
      {x:bridgeCenter+bank*bridgeEnd,z:-bridgeDistance},
      {x:bridgeCenter+side*(bridgeEnd+.08),z:-bridgeDistance,across:side},
    )
    if(destination==='stage' && (seat!==undefined || performer || preview)) {
      if(outsideWest) waypoints.push(stageEntrance)
      else if(leavingStage) waypoints.push({x:rampBase.x,z:frontAisle})
      else if(current.z<frontAisle) {
        if(current.z<backstage-1.7) waypoints.push({x:stageEntrance.x,z:current.z})
        const x=current.x<venueX?rampBase.x:stageEntrance.x
        waypoints.push({x,z:frontAisle})
      } else {
        const gap=nearestAisle(oldSeat?oldSeat.z-1.8:current.z)
        waypoints.push({x:current.x,z:gap},{x:venueX,z:gap})
      }
      if(performer) {
        const spot=performerSpot(performer.slot)
        waypoints.push({x:venueX,z:frontAisle},{x:rampBase.x,z:frontAisle},
          {...rampBase,exact:true,walk:true},{...rampTop,exact:true,walk:true},
          {x:rampTop.x,z:backstage,exact:true,walk:true},{x:spot.x,z:backstage,exact:true,walk:true},
          {...spot,exact:true,walk:true})
      } else {
        const point=seat===undefined?preview!:stageSeat(seat)
        const aisle=nearestAisle(seat===undefined?point.z:point.z-1.8)
        waypoints.push({x:venueX,z:aisle},{x:point.x,z:aisle},{...point,exact:true,walk:true})
      }
    } else waypoints.push(destination==='stage'?stageEntrance:{x:riverX(stop.distance)+side*7.2,z:-stop.distance})
    advance()
    if(paused) draw(0)
  }
  function visit(id: RiverStop) {
    activeStation = id
    venue.cast(cast,id==='stage'?performer?.slot:undefined)
    route(id,id==='stage'?seated:undefined)
  }
  function interact() {
    greeting = 1
    onInteraction()
    if (paused) draw(0)
  }
  function manualMovement() {
    if (feeding || leavingSeat!==undefined || stageTransit && stageSurface(pig.root.position.x,pig.root.position.z)>.2 ||
        (activeStation==='stage' && (seated!==undefined || performer))) return false
    if (flight || crossing || waypoints.length) target.copy(pig.root.position)
    waypoints.length=0
    leavingSeat=undefined
    stageTransit=false
    flight=false
    crossing=false
    return true
  }
  function tap(clientX: number, clientY: number) {
    const box = renderer.domElement.getBoundingClientRect()
    pointer.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    const pigHit = raycaster.intersectObject(pig.root, true)[0]
    const object = raycaster.intersectObjects([...scenery.pickables,...venue.pickables],false)[0]
    const peerHit = [...companions.values()].map(entry=>({entry,hit:raycaster.intersectObject(entry.model,true)[0]}))
      .filter(item=>item.hit).sort((a,b)=>a.hit!.distance-b.hit!.distance)[0]
    if (peerHit && peerHit.hit!.distance < Math.min(pigHit?.distance ?? Infinity,object?.distance ?? Infinity)) {
      onTarget({kind:'peer',id:peerHit.entry.peer.id})
      return
    }
    if (object && object.distance < (pigHit?.distance ?? Infinity)) {
      const picked=object.object.userData.target as RiverTarget
      if(picked.kind==='bridge') {
        if(manualMovement()) {
          const z=THREE.MathUtils.clamp(object.point.z,-bridgeDistance-bridgeLane,-bridgeDistance+bridgeLane)
          if(!bridgeContains(pig.root.position.x,pig.root.position.z) && Math.abs(pig.root.position.z+bridgeDistance)>bridgeLane) {
            waypoints.push({x:object.point.x,z,across:bank})
            aim(bridgeCenter+bank*(bridgeEnd+.08),z)
          } else aim(object.point.x,z)
        }
      } else onTarget(picked)
      return
    }
    if (pigHit) { interact(); return }
    if (manualMovement() && raycaster.ray.intersectPlane(plane, hit)) aim(hit.x, hit.z)
  }
  function placeCamera() {
    const visible = surface?.getBoundingClientRect()
    const full = host.getBoundingClientRect()
    if (!full.width || !full.height) return
    const width = visible?.width || full.width
    const height = visible?.height || full.height
    const narrow = width < 500
    const watching=activeStation==='stage' && bank===-1 && seated!==undefined && !waypoints.length &&
      Math.abs(cameraFocus.y-stageSeat(seated).z)<2.1
    const backRow=watching?Math.max(0,cameraFocus.y+stageDistance-8):0
    const focus=watching && closeup
    const baseScale=narrow?Math.min(height/12.5,width/17.6):Math.max(height/14,width/25)
    const scale=baseScale*(focus?1.17:Math.max(.55,1-backRow*.018))
    const centerX = visible ? visible.left + width * (narrow ? watching?.49:.62 : .69) - full.left : full.width * .68
    const centerY = visible ? visible.top + height * (narrow && activeStation==='stage'?.36:.63) - full.top : full.height * .64
    camera.left = -centerX / scale
    camera.right = (full.width - centerX) / scale
    camera.top = centerY / scale
    camera.bottom = -(full.height - centerY) / scale
    const x=focus?venueX:THREE.MathUtils.lerp(cameraFocus.x,venueX,Math.min(.6,backRow*.037))
    const z=focus?-stageDistance+6:cameraFocus.y-Math.min(7,backRow*.28)
    camera.position.set(x + 1.6, 8.1, z + 14)
    if(focus)camera.lookAt(venueX,.95,-stageDistance)
    else camera.lookAt(x - (narrow ? 2.15 : 1), 0.75, z - 5)
    camera.updateProjectionMatrix()
  }
  let dance:SceneDance|undefined
  let danceFollowing=false
  const stage = new THREE.Group()
  const cabinets = new THREE.BoxGeometry(.66,1.13,.57)
  const cabinetMaterial = new THREE.MeshStandardMaterial({color:0x252147,roughness:.58})
  const driver = new THREE.CircleGeometry(.23,20)
  const driverMaterial = new THREE.MeshBasicMaterial({color:0x99e5ff})
  const beams:THREE.Mesh<THREE.ConeGeometry,THREE.MeshBasicMaterial>[]=[]
  const beamGeometry = new THREE.ConeGeometry(.92,2.6,20,1,true)
  for (const side of [-1,1]) {
    const cabinet = new THREE.Mesh(cabinets,cabinetMaterial)
    const cone = new THREE.Mesh(driver,driverMaterial)
    cabinet.position.set(0,.58,side*1.25)
    cone.position.set(0,0,.29)
    cabinet.add(cone)
    stage.add(cabinet)
    const beam = new THREE.Mesh(beamGeometry,new THREE.MeshBasicMaterial({
      color:side<0?0x67e9ff:0xff7dc8,transparent:true,opacity:.27,
      depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    }))
    beam.position.set(-.72,1.02,side*1.25)
    stage.add(beam)
    beams.push(beam)
  }
  stage.visible=false
  scene.add(stage)

  function danceStep(actor:ReturnType<typeof makePig>,phase:number) {
    actor.character.position.y+=Math.abs(Math.sin(phase))*.32
    actor.character.position.z+=Math.sin(phase/2)*.19
    actor.head.rotation.z+=Math.cos(phase/2)*.24
    actor.legs.forEach((leg,index)=>{leg.rotation.x+=Math.sin(phase+index*Math.PI)*.33})
  }

  function draw(dt: number) {
    time += dt
    if (pendingGesture && performance.now()>=pendingGesture.starts) {
      const {action,id}=pendingGesture
      pendingGesture=undefined
      perform(action,id)
    }
    if (feeding) {
      mealTime += dt
      if (mealTime >= 2.65) {
        greeting = feeding.promoted ? 1.65 : 1
        feeding = undefined
      }
    } else if (dt > 0 && gestureTime<=0 && held.lengthSq() && manualMovement()) {
      flight = false
      aim(pig.root.position.x + held.x * 0.65, pig.root.position.z + held.y * 0.65)
    }
    greeting = Math.max(0, greeting - dt * 0.85)
    water.uniforms.time!.value = time
    stars.material.uniforms.time!.value = time
    fireflies.material.uniforms.time!.value = time + 2
    step.subVectors(target, pig.root.position)
    const distance = step.length()
    if (!feeding && distance > 0.025) {
      const speed = flight ? Math.max(4.5, distance * 2.6) : 3.9
      const fraction=Math.min(distance,dt*speed)/distance
      const x=pig.root.position.x+step.x*fraction,z=pig.root.position.z+step.z*fraction
      const point=crossing?{x,z}:allowed(x,z)
      pig.root.position.set(point.x,.085,point.z)
      updateBank()
      const angle = Math.atan2(step.x, step.z)
      const rotation = angle - pig.root.rotation.y
      pig.root.rotation.y += Math.atan2(Math.sin(rotation), Math.cos(rotation)) * Math.min(1, dt * 12)
    }
    if (dt>0 && distance<=.025) {
      pig.root.position.copy(target)
      updateBank()
      crossing=false
      advance()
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
    const performanceActive=venue.animate()
    const stationary=activeStation==='stage' && distance<=.025 && !crossing && !waypoints.length
    const sitting=stationary && seated!==undefined
    const onStage=stationary && performer
    const chairIndex=leavingSeat??seated
    const chair=chairIndex===undefined?undefined:stageSeat(chairIndex)
    const chairDistance=chair?Math.hypot(chair.x-pig.root.position.x,chair.z-pig.root.position.z):Infinity
    const chairBlend=leavingSeat!==undefined?1:1-THREE.MathUtils.smoothstep(chairDistance,.38,2.6)
    const chairLift=1-THREE.MathUtils.smoothstep(chairDistance,.3,1.35)
    const visibleScale=THREE.MathUtils.lerp(walkingScale,sittingScale,chairBlend)
    pig.root.scale.setScalar(visibleScale)
    pig.character.rotation.z=0
    if (bridgeContains(pig.root.position.x,pig.root.position.z)) pig.character.position.y+=bridgeRise(pig.root.position.x)/walkingScale
    const surfaceLift=stageSurface(pig.root.position.x,pig.root.position.z)-.085
    pig.character.position.y+=(surfaceLift+(chairHeight-.085)*chairLift)/visibleScale
    if (sitting) {
      pig.root.rotation.y=Math.PI
      if(performanceActive) {
        pig.head.rotation.z=Math.sin(time*7)*.26
        pig.head.rotation.x=Math.cos(time*7)*.15
      }
    }
    if(onStage) {
      const elapsed=stageShow?(Date.now()-Date.parse(stageShow.startsAt))/1000:0
      const tempo=stageShow?stageTrack(stageShow.id,Math.min(2,Math.max(0,Math.floor(elapsed/60)))).beat:.5
      const beat=(elapsed%60)*2*Math.PI/tempo
      performStageAct(pig,performanceActive?onStage.act:undefined,beat+onStage.slot*.75)
      pig.character.position.y+=surfaceLift/visibleScale
      pig.root.rotation.y=0
    }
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
    scenery.animate(time,dt,closeup && activeStation==='stage' && seated!==undefined?stageDistance:-cameraFocus.y)
    gestureTime=Math.max(0,gestureTime-dt*.82)
    const actionWave=Math.sin(gestureTime*Math.PI)
    pig.character.position.z=0
    for (const {model,peer,actor} of companions.values()) {
      const phase=time*(.43+(peer.distance%5)*.07)+peer.distance*.71
      const distance=peer.distance+(peer.simulated?Math.sin(phase)*1.25:0)
      const nextX=riverX(distance)+peer.offset+(peer.simulated?Math.cos(phase)*.55:0)
      const nextZ=-distance
      const dx=nextX-model.position.x, dz=nextZ-model.position.z
      if (Math.hypot(dx,dz)>.025) model.rotation.y=Math.atan2(dx,dz)
      model.position.x+=dx*Math.min(1,dt*4)
      model.position.z+=dz*Math.min(1,dt*4)
      actor.character.position.y=Math.sin(phase*8)*.034
      actor.character.position.z=0
      actor.head.rotation.x=0
      actor.head.rotation.z=peer.simulated?Math.sin(phase*1.2)*.13:0
      actor.legs.forEach((leg,i)=>{leg.rotation.x=peer.simulated?Math.sin(phase*11+i*Math.PI)*.19:0})
    }
    const partner=companions.get(gestureTarget)
    if (partner && gestureTime>0) {
      const {model,actor}=partner
      const dx=model.position.x-pig.root.position.x, dz=model.position.z-pig.root.position.z
      const angle=Math.atan2(dx,dz)
      pig.root.rotation.y=angle
      model.rotation.y=angle+Math.PI
      if (gesture==='NUDGE') {
        const separation=Math.hypot(dx,dz)
        const contact=(separation-3.2)*.5*actionWave
        pig.character.position.z=contact/pig.root.scale.x
        actor.character.position.z=contact/model.scale.x
        pig.head.rotation.x=.065*actionWave
        actor.head.rotation.x=.065*actionWave
      } else if(gesture==='HOP'){
        pig.character.position.y+=actionWave*.65
        actor.character.position.y+=actionWave*.62
      }
    }
    const remaining = dance ? dance.ends-performance.now() : 0
    stage.visible = false
    if (dance && remaining>0) {
      const selfLeads = dance.selfId===dance.leaderId
      const leader = selfLeads ? pig.root : companions.get(dance.leaderId)?.model
      const phase=(dance.durationMs-remaining)*Math.PI/(danceBeatSeconds*1000)
      if (leader) {
        stage.visible = true
        stage.position.set(leader.position.x+1.7,.1,leader.position.z-.8)
        beams.forEach((beam,i)=>{
          beam.rotation.z=1.6+Math.sin(phase/2+i*Math.PI)*.35
          beam.rotation.x=Math.sin(phase/3+i)*.35
          beam.material.opacity=.18+.14*Math.abs(Math.sin(phase+i))
        })
        if (!selfLeads && dance.members.includes(dance.selfId) && !held.lengthSq() && !feeding &&
          (target.distanceToSquared(pig.root.position)<.04 || danceFollowing)) {
          const index=dance.members.indexOf(dance.selfId)
          const angle=(index+1)*2.4
          aim(leader.position.x+Math.cos(angle)*2.15,leader.position.z+Math.sin(angle)*2.15)
          danceFollowing=true
        }
      }
      if (dance.members.includes(dance.selfId)) danceStep(pig,phase)
      for (const member of dance.members) {
        const peer=companions.get(member)
        if (peer) danceStep(peer.actor,phase)
      }
    } else danceFollowing=false
    stars.position.set(cameraFocus.x-5,0,cameraFocus.y)
    fireflies.position.set(cameraFocus.x-4,0,cameraFocus.y)
    moon.position.set(cameraFocus.x-10,10,cameraFocus.y-34)
    placeCamera()
    if (surface && (time-hintTime>.12 || dt===0)) {
      hintTime=time
      scene.updateMatrixWorld(true)
      camera.updateMatrixWorld()
      const bounds=surface.getBoundingClientRect(), canvas=host.getBoundingClientRect()
      const nearby= scenery.pickables.map(item=>{
        const pos=item.getWorldPosition(new THREE.Vector3())
        const id=item.userData.target as RiverTarget
        return {pos,label:id.kind==='station'?riverStations.find(station=>station.id===id.id)?.name:item.parent?.userData.label}
      })
      for (const {model,peer} of companions.values()) nearby.push({pos:model.position.clone().add(new THREE.Vector3(0,1.3,0)),
        label:peer.nickname+(peer.simulated?' · 演示':'')})
      const hints=nearby.map(item=>({...item,distance:Math.hypot(item.pos.x-pig.root.position.x,item.pos.z-pig.root.position.z)}))
        .filter(item=>item.label && item.distance<9).sort((a,b)=>a.distance-b.distance).flatMap(item=>{
          item.pos.y+=.7
          item.pos.project(camera)
          const x=(1+item.pos.x)*canvas.width/2+canvas.left-bounds.left
          const y=(1-item.pos.y)*canvas.height/2+canvas.top-bounds.top
          return x>38 && x<bounds.width-38 && y>38 && y<bounds.height-20?[{label:item.label as string,x,y}]:[]
        })
      onHints(hints.filter((hint,i)=>!hints.slice(0,i).some(other=>Math.abs(hint.x-other.x)<82 && Math.abs(hint.y-other.y)<28)).slice(0,4))
    }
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
      if (!manualMovement()) return
      danceFollowing = false
      flight = false
      if (!feeding && gestureTime<=0) aim(target.x + x * 0.63, target.z + z * 0.63)
    },
    hold(x: number, z: number) { held.set(x, z) },
    tap(x: number, y: number) { danceFollowing=false; tap(x,y) },
    peers: setPeers,
    nearby,
    wear: pig.wear,
    perform,
    dance(value?:SceneDance) { if (dance?.id!==value?.id) danceFollowing=false; dance=value },
    performance(value?:FundraisingShow) { stageShow=value;venue.show(value); if(paused) draw(0) },
    closeup(value:boolean) { closeup=value; if(paused) draw(0) },
    cast(people:StagePerformer[],slot?:number) {
      const old=performer
      cast=people
      performer=people.find(person=>person.slot===slot)
      venue.cast(people,activeStation==='stage'?performer?.slot:undefined)
      if(activeStation==='stage' && old?.slot!==performer?.slot) route('stage',seated)
    },
    seats(occupied:number[],page:number,seat?:number) {
      venue.seats(occupied,page)
      if(seat===seated) return
      if(activeStation==='stage' && seated!==undefined && seat===undefined) {
        const previous=stageSeat(seated)
        if(pig.root.position.distanceToSquared(new THREE.Vector3(previous.x,.085,previous.z))<4) leavingSeat=seated
      }
      seated=seat
      if(activeStation==='stage' && seat!==undefined) route('stage',seat)
      else if(leavingSeat!==undefined) {
        const point=stageSeat(leavingSeat)
        const aisle=nearestAisle(point.z-1.8)
        waypoints.length=0
        waypoints.push({x:point.x,z:aisle,exact:true,walk:true},{x:venueX,z:aisle,exact:true,walk:true})
        advance()
      }
    },
    viewSection(page:number) {
      if(activeStation!=='stage' || seated!==undefined || performer) return
      const aisle=stageSeat(page*seatsPerSection+1)
      route('stage',undefined,{x:venueX,z:nearestAisle(aisle.z-1.8)})
    },
    location() {
      const {x,z}=pig.root.position
      const spot=performer?performerSpot(performer.slot):seated===undefined?undefined:stageSeat(seated)
      const settled=activeStation==='stage' && spot && Math.hypot(x-spot.x,z-spot.z)<.07
      return {distance:-z,offset:x-riverX(-z),shore:bridgeContains(x,z)?'桥上':bank===1?'东岸':'西岸',
        pose:leavingSeat!==undefined?'standing-up':settled?(performer?'performing':'seated'):'walking'}
    },
    projects: scenery.projects,
    lanterns: scenery.lanterns,
    play(kind: 'WISH' | 'LAMP') { if (!paused) scenery.play(kind) },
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
      scenery.dispose()
      water.dispose()
      shadowTexture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
