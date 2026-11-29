import * as T from 'three'
import { bridgeDistance, riverStations, stageDistance, stageVenueX, type RiverObject, type RiverStop, type RiverTarget } from './riverStations'

export const riverX = (distance: number) => 2.5 * Math.sin(distance * 0.114) + 1.4 * Math.sin(distance * 0.049)
const inTheater=(x:number,distance:number)=>distance<=stageDistance+5 && x>stageVenueX-13 && x<stageVenueX+12
const reach = 28
const bankY = 0.085
const distanceOf = (id: RiverStop) => riverStations.find(station => station.id === id)!.distance

export function buildScenery(scene: T.Scene, water: T.ShaderMaterial) {
  const land = new T.MeshStandardMaterial({ color: 0x234e4e, roughness: 0.93, side: T.DoubleSide })
  const stoneGeo = new T.DodecahedronGeometry(1)
  const leafGeo = new T.IcosahedronGeometry(1, 1)
  const cube = new T.BoxGeometry(1, 1, 1)
  const post = new T.CylinderGeometry(0.085, 0.15, 1, 7)
  const glowGeo = new T.OctahedronGeometry(1)
  const wood = new T.MeshStandardMaterial({ color: 0x805345 })
  const violet = new T.MeshStandardMaterial({ color: 0x685886 })
  const rock = new T.MeshStandardMaterial({ color: 0x55718a })
  const foliage = [0x397976, 0x4a9985, 0x7abb89].map(color => new T.MeshStandardMaterial({ color, flatShading: true }))
  const gold = new T.MeshBasicMaterial({ color: 0xffcd7c, fog: false })
  const rose = new T.MeshBasicMaterial({ color: 0xff819e, fog: false })
  const mint = new T.MeshBasicMaterial({ color: 0x83f4ce, fog: false })
  const paper = new T.MeshBasicMaterial({ color: 0xffba75, fog: false })
  const cream = new T.MeshStandardMaterial({ color: 0xf5bd91 })
  const lampShade = new T.CylinderGeometry(0.34, 0.49, 0.50, 8)
  const lampBase = new T.CylinderGeometry(0.48, 0.35, 0.13, 8)
  const roof = new T.CylinderGeometry(0, 1, 1, 4)
  const fishBody = new T.SphereGeometry(1, 10, 7)
  const fishTail = new T.ConeGeometry(1, 1, 4)
  const fishColors = [0xffa96f,0x81e8db,0xe3f598,0xcb9aee,0xf382ad]
    .map(color => new T.MeshBasicMaterial({color}))
  const heartShape = new T.Shape()
  heartShape.moveTo(0, -0.6)
  heartShape.bezierCurveTo(-1.3, 0.1, -0.45, 0.9, 0, 0.45)
  heartShape.bezierCurveTo(0.45, 0.9, 1.3, 0.1, 0, -0.6)
  const heart = new T.ExtrudeGeometry(heartShape, { depth: 0.12, bevelEnabled: false })
  const starShape = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + i * Math.PI / 5
    const radius = i % 2 ? 0.45 : 1
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius
    if (i) starShape.lineTo(x, y)
    else starShape.moveTo(x, y)
  }
  starShape.closePath()
  const starGeo = new T.ExtrudeGeometry(starShape, { depth: 0.18, bevelSize: 0.055, bevelThickness: 0.06, bevelSegments: 1 })
  const pickGeo = new T.SphereGeometry(1, 10, 8)
  const pickMat = new T.MeshBasicMaterial({ visible: false })
  const pickables: T.Object3D[] = []
  const stations = new Map<RiverStop, T.Group>()
  const trees: T.Group[] = []
  const chunks = new Map<number, T.Group>()
  const schools = new Map<number, T.Group[]>()
  let activeReach = -1
  let leapStarted = 0
  const starGroup = new T.Group()
  const publicGroup = new T.Group()
  const effects = new T.Group()
  scene.add(starGroup, publicGroup, effects)

  function mesh(group: T.Group, geometry: T.BufferGeometry, material: T.Material,
    x: number, y: number, z: number, sx: number, sy: number, sz: number) {
    const model = new T.Mesh(geometry, material)
    model.position.set(x,y,z)
    model.scale.set(sx,sy,sz)
    group.add(model)
    return model
  }
  function target(group: T.Group, value: RiverTarget, y: number, size: number) {
    const hit = mesh(group,pickGeo,pickMat,0,y,0,size,size,size)
    hit.userData.target = value
    pickables.push(hit)
  }
  function at(distance: number, offset: number, y = bankY) {
    const group = new T.Group()
    group.position.set(riverX(distance) + offset,y,-distance)
    return group
  }
  function tree(group: T.Group, size: number) {
    mesh(group,post,wood,0,0.9,0,size * 1.8,size * 2.3,size * 1.8)
    const crown = new T.Group()
    crown.position.y = size * 1.65
    for (let i = 0; i < 5; i++) {
      const angle = i * 2.4
      mesh(crown,leafGeo,foliage[i % foliage.length]!,Math.cos(angle)*size*.63,size*(.35+i*.22),
        Math.sin(angle)*size*.52,size*.86,size*.82,size*.81)
    }
    group.add(crown)
    return crown
  }
  function lantern(group: T.Group, scale = 1) {
    mesh(group,lampBase,wood,0,0.03,0,scale,scale,scale)
    mesh(group,lampShade,paper,0,0.32*scale,0,scale,scale,scale)
    mesh(group,glowGeo,gold,0,0.65*scale,0,0.17*scale,0.20*scale,0.17*scale)
  }
  for (const item of riverStations) {
    const { id, distance } = item
    const group = at(distance + (id === 'privacy' ? -1.7 : id === 'receipts' ? 2.4 : 0),
      id === 'privacy' ? 3.85 : id === 'receipts' ? 7.9 : id === 'timeline' ? 0.85 : 4.75,
      id === 'timeline' ? -0.23 : bankY)
    stations.set(id,group)
    scene.add(group)
    if (id === 'home') {
      mesh(group,cube,cream,0,0.81,0,2.5,1.62,2.02)
      mesh(group,roof,violet,0,2.21,0,2.2,1.23,2.0).rotation.y = Math.PI / 4
      mesh(group,cube,wood,0,0.55,1.03,.56,1.1,.12)
      for (const x of [-.82,.82]) mesh(group,cube,gold,x,1.03,1.04,.42,.49,.07)
      mesh(group,cube,rock,-.8,2.45,-.2,.35,.66,.38)
      target(group,{kind:'station',id},1.18,1.48)
    } else if (id === 'projects') {
      mesh(group,post,wood,0,1.48,0,2.25,3.0,2.25)
      mesh(group,lampBase,rock,0,.12,0,1.8,1.9,1.8)
      const top = new T.Group()
      top.position.y = 2.68
      lantern(top,1.9)
      group.add(top)
      target(group,{kind:'station',id},2.45,1.15)
    } else if (id === 'merit-box') {
      mesh(group,cube,violet,0,.68,0,1.85,1.36,1.25)
      const lid = mesh(group,cube,wood,0,1.42,0,2,.21,1.38)
      lid.rotation.x = -.09
      mesh(group,heart,rose,0,.72,.64,.68,.65,.65)
      target(group,{kind:'station',id},.78,1.15)
    } else if (id === 'wish') {
      for (const [shift, offset] of [[-3,-5.8],[0,5.8],[3,7.5],[5,-6.3]] as const) {
        const willow = at(distance + shift,offset)
        const crown = tree(willow,1.44)
        trees.push(crown)
        for (let i = -1; i <= 1; i++) mesh(crown,glowGeo,mint,i*.76,.08,.9,.08,.22,.10)
        scene.add(willow)
        target(willow,{kind:'station',id},1.9,1.72)
      }
    } else if (id === 'lantern') {
      lantern(group,2)
      target(group,{kind:'station',id},.68,1.05)
    } else if (id === 'timeline') {
      mesh(group,stoneGeo,wood,0,.23,0,1.02,.34,2.16)
      mesh(group,cube,cream,0,.46,0,1.35,.16,1.75)
      mesh(group,post,wood,.15,1.16,-.58,.7,1.59,.7)
      mesh(group,cube,paper,.49,1.58,-.58,.64,.63,.08)
      target(group,{kind:'station',id},.62,1.5)
    } else {
      const stone = mesh(group,stoneGeo,id === 'privacy' ? foliage[0]! : violet,0,.54,0,.85,.85,.65)
      stone.rotation.y = .32
      mesh(group,glowGeo,id === 'privacy' ? mint : gold,0,1.33,0,.23,.43,.23)
      target(group,{kind:'station',id},.62,.97)
    }
  }
  function ribbon(start: number, from: number, to: number, y: number, material: T.Material) {
    const points: number[] = [], index: number[] = []
    for (let i = 0; i <= reach; i++) {
      const d = start+i, center = riverX(d)
      points.push(center+from,y,-d,center+to,y,-d)
      if (i) { const a = i*2; index.push(a-2,a-1,a,a-1,a+1,a) }
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    return new T.Mesh(geometry,material)
  }
  function terrain(distance: number) {
    const current = Math.floor(distance/reach)
    for (const [key,group] of chunks) {
      if (key >= current-1 && key <= current+3) continue
      group.removeFromParent()
      for (const child of group.children.slice(0,3)) (child as T.Mesh).geometry.dispose()
      chunks.delete(key)
      schools.delete(key)
    }
    for (let key = current-1; key <= current+3; key++) {
      if (chunks.has(key)) continue
      const start = key*reach, group = new T.Group()
      group.add(ribbon(start,-3.6,3.6,-.29,water),ribbon(start,-38,-3.55,bankY,land),ribbon(start,3.55,18,bankY,land))
      for (let i = 0; i < 16; i++) {
        const d = start + i*1.75 + .24, side = i%2 ? 1 : -1
        if (Math.abs(d-bridgeDistance)<2.4) continue
        const x = riverX(d)+side*(3.68 + .16*Math.sin(i+key))
        mesh(group,stoneGeo,rock,x,.03,-d,.27+.15*Math.cos(i),.27,.25+.15*Math.sin(i))
        if (i % 2 === 1) {
          const marker = mesh(group,glowGeo,i % 4 === 1 ? mint : gold,riverX(d)+4.15,.14,-d,.055,.09,.055)
          marker.rotation.y = i
        }
        const treeX=riverX(d)+side*(8.5+1.1*Math.sin(i+key))
        if (i%4 === 0 && !inTheater(treeX,d)) {
          const pine = new T.Group()
          pine.position.set(treeX,bankY,-d)
          tree(pine,.64+Math.abs(Math.sin(i+key))*.3)
          group.add(pine)
        }
        const patchX = riverX(d)+side*(5.2+2.7*(.5+.5*Math.sin(i*12.7+key)))
        if(inTheater(patchX,d)) continue
        mesh(group,stoneGeo,rock,patchX,.21,-d,.34,.24,.26)
        for (let j=0;j<3;j++) {
          const xj=patchX+.25*j, zj=-d+.27*Math.sin(j+i)
          mesh(group,post,foliage[j]!,xj,.19,zj,.28,.32+j*.06,.28)
          if (i%2===0) mesh(group,glowGeo,j===1?rose:gold,xj,.39+j*.055,zj,.075,.08,.075)
        }
      }
      const count = 3 + Math.abs(Math.imul(key+17,1103515245) >>> 12)%3
      const fish = Array.from({length:count},(_,i)=>{
        const model=new T.Group()
        const color=fishColors[Math.abs(key+i)%fishColors.length]!
        const scale=.7+.45*(.5+.5*Math.sin(key*13.3+i*4.8))
        mesh(model,fishBody,color,0,0,0,.13,.11,.30)
        const tail=mesh(model,fishTail,color,0,0,.31,.13,.24,.10)
        tail.rotation.x=-Math.PI/2
        model.scale.setScalar(scale)
        group.add(model)
        return model
      })
      schools.set(key,fish)
      scene.add(group)
      chunks.set(key,group)
    }
  }
  function replace(group: T.Group, items: readonly RiverObject[], kind: 'project' | 'lantern') {
    for (let i = pickables.length-1; i >= 0; i--) {
      if (pickables[i]?.parent?.parent === group) pickables.splice(i,1)
    }
    group.clear()
    items.forEach(({id},i) => {
      const model = kind === 'project'
        ? at(distanceOf('projects')+2+i*2.15,[-1.4,1.45,3.3,5.1][i%4]!,5.2+(i%2)*.75)
        : at(distanceOf('lantern')-3 + Math.floor(i/4)*1.9,[-1.6,-.3,1,2.35][i%4]!,-.25)
      if (kind === 'project') mesh(model,starGeo,i%2 ? mint : gold,0,0,0,.73,.73,.73)
      else lantern(model,.83)
      model.userData.distance = -model.position.z
      model.userData.offset = model.position.x-riverX(-model.position.z)
      model.userData.height = model.position.y
      model.userData.label = items[i]?.label
      target(model,{kind,id},kind === 'project' ? 0 : .38,kind === 'project' ? .84 : .64)
      group.add(model)
    })
  }
  let burst: { kind: 'WISH' | 'LAMP'; elapsed: number; distance: number } | undefined
  function play(kind: 'WISH' | 'LAMP') {
    const distance = distanceOf(kind === 'WISH' ? 'wish' : 'lantern')
    effects.clear()
    if (kind === 'WISH') {
      for (let i = 0; i < 13; i++) mesh(effects,glowGeo,i%2 ? gold : mint,0,0,0,.12,.12,.12)
    } else {
      const model = new T.Group()
      lantern(model,1.3)
      effects.add(model)
    }
    burst = {kind,elapsed:0,distance}
  }
  function animate(time: number, dt: number, distance: number) {
    terrain(distance)
    const reachIndex=Math.floor(distance/reach)
    if (reachIndex!==activeReach) { activeReach=reachIndex; leapStarted=time }
    for (const [key,fish] of schools) fish.forEach((model,i)=>{
      const elapsed=time-leapStarted
      const jump=i===0 && key===activeReach ? Math.max(0,Math.sin(Math.PI*T.MathUtils.clamp((elapsed-.55)/1.3,0,1))) : 0
      const d=key*reach+4+i*4.2+Math.sin(time*.45+i)*1.4+(i===0?Math.min(2,elapsed)*jump:0)
      model.position.set(riverX(d)+Math.sin(time*.65+i*2.3)*1.95,-.265+jump*1.02,-d)
      model.rotation.x=jump*.75*Math.cos(elapsed*2.3)
      model.rotation.y=Math.sin(time*1.55+i)*.42
    })
    trees.forEach((crown,i)=> {
      crown.rotation.z = Math.sin(time*1.43+i)*.13
      crown.rotation.x = Math.cos(time*1.07+i)*.06
      crown.children.forEach((leaf,j) => { leaf.rotation.y = Math.sin(time*2.1+j+i)*.28 })
    })
    for (const id of ['privacy','receipts','projects','merit-box','lantern'] as const) {
      const group = stations.get(id)!
      const ornament = group.children[group.children.length-2]
      if (ornament) ornament.rotation.y = Math.sin(time*1.15)*.24
    }
    const boat = stations.get('timeline')!
    const cycle = (time*.31+4) % 14
    const voyage = distanceOf('timeline')-5 + cycle
    boat.position.set(riverX(voyage)+.85 + .3*Math.sin(time*.4),-.23+.075*Math.sin(time*1.7),-voyage)
    boat.scale.setScalar(Math.max(.02,Math.min(1,cycle,14-cycle)))
    boat.rotation.z = Math.sin(time*1.38)*.105
    boat.rotation.y = Math.sin(time*.57)*.15
    starGroup.children.forEach((model,i)=>{
      const drift = (time*.26+i*.39)%9
      const d = model.userData.distance+drift
      model.position.x = riverX(d)+model.userData.offset
      model.position.z = -d
      model.rotation.y = Math.sin(time*.8+i)*.67
      model.position.y = model.userData.height+.22*Math.sin(time*1.6+i)
      model.scale.setScalar((.92+.12*Math.sin(time*2+i))*Math.max(.42,Math.min(1,drift+0.42,9.42-drift)))
    })
    publicGroup.children.forEach((model,i)=>{
      const d = model.userData.distance + 2.1*Math.sin(time*.23+i*.22)
      model.position.set(riverX(d)+model.userData.offset,-.26+.055*Math.sin(time*1.4+i),-d)
      model.rotation.z = Math.sin(time*1.2+i)*.13
    })
    if (!burst) return
    burst.elapsed += dt
    if (burst.elapsed >= 6.2) {effects.clear();burst = undefined;return}
    const {kind,elapsed,distance: launch} = burst
    effects.children.forEach((item,i)=>{
      if (kind === 'WISH') {
        const age = Math.max(0,elapsed-i*.09)
        item.position.set(riverX(launch)+5.7+Math.sin(age*3.3+i)*age*.42,1.45+age*(1.1+i*.025),-launch+Math.cos(i+age)*age*.62)
        item.scale.setScalar(age > 0 ? .17*Math.sin(Math.min(1,age/5.1)*Math.PI) : 0)
      } else {
        const d = launch+elapsed*1.2
        const offset = 4.4*Math.exp(-elapsed*1.35) + .25*Math.sin(elapsed*2)
        item.position.set(riverX(d)+offset,-.27+.22*Math.exp(-elapsed*1.4)+.065*Math.sin(elapsed*2.6),-d)
        item.rotation.z = Math.sin(elapsed*2.5)*.12
        item.scale.setScalar(Math.min(1,(6.2-elapsed)*1.45))
      }
    })
  }
  return {pickables,animate,play,projects:(items:readonly RiverObject[])=>replace(starGroup,items,'project'),
    lanterns:(items:readonly RiverObject[])=>replace(publicGroup,items,'lantern'),
    dispose() {
      for (const geometry of [stoneGeo,leafGeo,cube,post,glowGeo,lampShade,lampBase,roof,heart,starGeo,pickGeo,fishBody,fishTail]) geometry.dispose()
      for (const material of [land,wood,violet,rock,...foliage,gold,rose,mint,paper,cream,pickMat,...fishColors]) material.dispose()
    }}
}
