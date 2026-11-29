import * as THREE from 'three'
import { riverX } from './riverScenery'
import { bridgeDistance, stageDistance, type FundraisingShow, type RiverTarget } from './riverStations'

export const bridgeCenter=riverX(bridgeDistance)
export const bridgeEnd=5
export const bridgeRise=(x:number)=>.16+.95*Math.sin(Math.PI*(x-bridgeCenter+bridgeEnd)/(2*bridgeEnd))
const venueX=riverX(stageDistance)-9
const venueZ=-stageDistance
export function stageSeat(index:number) {
  return {x:venueX+(index%4-1.5)*1.43,z:venueZ+3+(Math.floor(index/4))*1.25}
}
type Actor={root:THREE.Group;character:THREE.Group;head:THREE.Group;legs:THREE.Object3D[];mouth:THREE.Object3D}

export function buildFundraisingStage(scene:THREE.Scene,makePig:()=>Actor) {
  const venue=new THREE.Group()
  const bridge=new THREE.Group()
  scene.add(bridge,venue)
  venue.position.set(venueX,0,venueZ)
  const pickables:THREE.Mesh[]=[]
  const box=new THREE.BoxGeometry(1,1,1)
  const timber=new THREE.MeshStandardMaterial({color:0xa87567,roughness:.77})
  const rail=new THREE.MeshStandardMaterial({color:0xe0ab7c,roughness:.56})
  const deck=new THREE.MeshStandardMaterial({color:0x534479,roughness:.58})
  const trim=new THREE.MeshStandardMaterial({color:0x2c2249,roughness:.55})
  const glow=new THREE.MeshStandardMaterial({color:0x96ece5,emissive:0x49bdae,emissiveIntensity:.66})
  function block(group:THREE.Group,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const mesh=new THREE.Mesh(box,material)
    mesh.position.set(x,y,z)
    mesh.scale.set(w,h,d)
    group.add(mesh)
    return mesh
  }
  function pick(mesh:THREE.Mesh,target:RiverTarget) {
    mesh.userData.target=target
    pickables.push(mesh)
  }
  for(let index=0;index<=24;index++) {
    const x=bridgeCenter-bridgeEnd+index*(2*bridgeEnd/24)
    const height=bridgeRise(x)
    const plank=block(bridge,timber,x,height-.07,-bridgeDistance,.415,.15,2.9)
    plank.rotation.z=Math.atan((bridgeRise(x+.1)-bridgeRise(x-.1))/.2)
    pick(plank,{kind:'station',id:'stage'})
    for(const side of [-1,1]) {
      const z=-bridgeDistance+side*1.35
      const hand=block(bridge,rail,x,height+.55,z,.45,.085,.09)
      hand.rotation.z=plank.rotation.z
      if(index%4===0) {
        block(bridge,rail,x,height+.26,z,.095,.55,.1)
        block(bridge,glow,x,height+.64,z,.12,.12,.12)
      }
    }
  }
  pick(block(venue,deck,0,.5,-.62,7.5,1.02,4),{kind:'station',id:'stage'})
  block(venue,glow,0,.9,1.42,7.5,.09,.07)
  block(venue,trim,0,2.72,-2.54,7.3,.25,.26)
  const cones:THREE.Mesh<THREE.ConeGeometry,THREE.MeshBasicMaterial>[]=[]
  const speakers:THREE.Mesh[]=[]
  const coneGeometry=new THREE.ConeGeometry(1.28,3.2,22,1,true)
  const speakerDriver=new THREE.CircleGeometry(.29,24)
  for(const side of [-1,1]) {
    block(venue,trim,side*3.55,1.85,-2.55,.19,2.7,.25)
    block(venue,trim,side*3.26,1.36,.28,.82,1.1,.57)
    for(const height of [1.14,1.65]) {
      const speaker=new THREE.Mesh(speakerDriver,glow)
      speaker.position.set(side*3.26,height,.57)
      venue.add(speaker)
      speakers.push(speaker)
    }
    const cone=new THREE.Mesh(coneGeometry,new THREE.MeshBasicMaterial({
      color:side<0?0x61e4ff:0xfb91dd,side:THREE.DoubleSide,transparent:true,opacity:.24,
      blending:THREE.AdditiveBlending,depthWrite:false,
    }))
    cone.position.set(side*2.85,1.91,-.85)
    venue.add(cone)
    cones.push(cone)
  }
  const chair=new THREE.MeshStandardMaterial({color:0x89689f,roughness:.72})
  const occupiedChair=new THREE.MeshStandardMaterial({color:0x426879,roughness:.7})
  const chairSeats=Array.from({length:16},(_,index)=>{
    const {x,z}=stageSeat(index)
    const seat=block(venue,chair,x-venueX,.27,z-venueZ,1.1,.25,.66)
    const back=block(venue,chair,x-venueX,.52,z-venueZ+.31,1.1,.76,.13)
    for(const mesh of [seat,back]) pick(mesh,{kind:'seat',id:String(index)})
    return [seat,back]
  })
  const performers=Array.from({length:3},(_,index)=>{
    const pig=makePig()
    pig.root.position.set((index-1)*1.9,1.02,-.8)
    pig.root.scale.setScalar(.83)
    venue.add(pig.root)
    return pig
  })
  const fogGeometry=new THREE.SphereGeometry(.28,10,8)
  const fog=Array.from({length:14},()=>{
    const puff=new THREE.Mesh(fogGeometry,new THREE.MeshBasicMaterial({color:0xf3f9ff,transparent:true,depthWrite:false}))
    venue.add(puff)
    return puff
  })
  let show:FundraisingShow|undefined
  let occupants=new Set<number>()
  return {
    pickables,
    show(value?:FundraisingShow) { show=value },
    seats(values:number[]) { occupants=new Set(values) },
    animate() {
      const age=show?(Date.now()-Date.parse(show.startsAt))/1000:-1
      const active=age>=0 && Boolean(show && Date.now()<Date.parse(show.endsAt))
      const phase=active?Math.min(2,Math.floor(age/60)):0
      const beat=age*Math.PI*4.2
      cones.forEach((cone,i)=>{
        cone.visible=active
        cone.rotation.set(.8+Math.sin(beat*.14+i)*.39,0,(i?1:-1)*(.38+Math.sin(beat*.13)*.28))
      })
      speakers.forEach(speaker=>speaker.scale.setScalar(active?1+Math.max(0,Math.cos(beat))*.19:1))
      fog.forEach((puff,i)=>{
        const t=age-(i%7)*.32
        puff.visible=active&&t>=0&&t<5
        if(!puff.visible) return
        puff.position.set((i<7?-1:1)*(2.65-t*.24),1.05+t*.35,.5+Math.sin(i*15)*.55)
        puff.scale.setScalar(.5+t*.31)
        puff.material.opacity=.63*(1-t/5)
      })
      performers.forEach((pig,i)=>{
        const rhythm=beat+i*.75
        pig.character.position.y=active?Math.abs(Math.sin(rhythm))*(phase===2?.96:phase===1?.32:.05):0
        pig.character.rotation.z=active && phase===2 ? Math.sin(rhythm/2)*.65:0
        pig.head.rotation.z=active?Math.sin(rhythm/2)*.22:0
        pig.head.rotation.x=active && phase===0?Math.sin(rhythm)*.15:0
        pig.mouth.scale.y=active && phase===0?.038+Math.abs(Math.sin(rhythm))*.062:.022
        pig.legs.forEach((leg,j)=>{leg.rotation.x=active && phase>0?Math.sin(rhythm+j*Math.PI)*.53:0})
      })
      chairSeats.forEach((pair,index)=>pair.forEach(mesh=>{mesh.material=occupants.has(index)?occupiedChair:chair}))
      return active
    },
  }
}
