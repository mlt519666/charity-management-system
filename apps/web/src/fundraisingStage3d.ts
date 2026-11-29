import * as THREE from 'three'
import { riverX } from './riverScenery'
import { stageTrack } from './riverDanceAudio'
import { bridgeDistance, seatsPerSection, stageDistance, stageVenueX, type FundraisingShow, type RiverTarget, type StageAct, type StagePerformer } from './riverStations'

export const bridgeCenter=riverX(bridgeDistance)
export const bridgeEnd=5
export const bridgeLane=.66
export const bridgeRise=(x:number)=>.16+.95*Math.sin(Math.PI*(x-bridgeCenter+bridgeEnd)/(2*bridgeEnd))
export const venueX=stageVenueX
const venueZ=-stageDistance
export const chairWidth=1.91
export const chairDepth=2.2
export const chairHeight=.53
export const frontAisle=venueZ+3.6
export const stageEntrance={x:venueX+9,z:frontAisle}
const rowSpacing=4.8
export const rampBase={x:venueX-10.7,z:venueZ-1.1}
export const rampTop={x:venueX-5.94,z:rampBase.z}
export const backstage=venueZ-2.95
export function stageSeat(index:number) {
  return {x:venueX+(index%4-1.5)*4.45,z:venueZ+6+(Math.floor(index/4))*rowSpacing}
}
export const nearestAisle=(z:number)=>frontAisle+Math.max(0,Math.round((z-frontAisle)/rowSpacing))*rowSpacing
export function performerSpot(index:number) {
  return {x:venueX+(index-1)*2.75,z:venueZ-1.1}
}
export const stageFloor=1.28
export function stageSurface(x:number,z:number) {
  if(Math.abs(z-rampBase.z)<1.65 && x>=rampBase.x && x<rampTop.x)
    return .085+(stageFloor-.085)*(x-rampBase.x)/(rampTop.x-rampBase.x)
  if(Math.abs(x-venueX)<=6 && z>=venueZ-3.77 && z<=venueZ+1.93)return stageFloor
  return .085
}
export type StageActor={root:THREE.Group;character:THREE.Group;head:THREE.Group;legs:THREE.Object3D[];mouth:THREE.Object3D;
  wear:(outfit?:string|null)=>void}

export function performStageAct(pig:StageActor,act:StageAct|undefined,rhythm:number) {
  pig.character.position.y=act?Math.abs(Math.sin(rhythm))*(act==='ACROBAT'?.96:act==='DANCE'?.32:.05):0
  pig.character.rotation.z=act==='ACROBAT'?Math.sin(rhythm/2)*.65:0
  pig.head.rotation.z=act?Math.sin(rhythm/2)*.22:0
  pig.head.rotation.x=act==='SING'?Math.sin(rhythm)*.15:0
  pig.mouth.scale.y=act==='SING'?.038+Math.abs(Math.sin(rhythm))*.062:.022
  pig.legs.forEach((leg,j)=>{leg.rotation.x=act&&act!=='SING'?Math.sin(rhythm+j*Math.PI)*.53:0})
}

export function bridgeContains(x:number,z:number) {
  return Math.abs(x-bridgeCenter)<=bridgeEnd && Math.abs(z+bridgeDistance)<=bridgeLane
}

export function buildFundraisingStage(scene:THREE.Scene,makePig:()=>StageActor) {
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
    const plank=block(bridge,timber,x,height-.07,-bridgeDistance,.415,.15,4.16)
    plank.rotation.z=Math.atan((bridgeRise(x+.1)-bridgeRise(x-.1))/.2)
    pick(plank,{kind:'bridge',id:'stage'})
    for(const side of [-1,1]) {
      const z=-bridgeDistance+side*1.98
      const hand=block(bridge,rail,x,height+.55,z,.45,.085,.09)
      hand.rotation.z=plank.rotation.z
      if(index%4===0) {
        block(bridge,rail,x,height+.26,z,.095,.55,.1)
        block(bridge,glow,x,height+.64,z,.12,.12,.12)
      }
    }
  }
  pick(block(venue,deck,0,stageFloor/2,-.92,12,stageFloor,5.7),{kind:'station',id:'stage'})
  const ramp=block(venue,deck,(rampBase.x+rampTop.x)/2-venueX,(stageFloor+.085)/2-.1,rampBase.z-venueZ,
    Math.hypot(rampTop.x-rampBase.x,stageFloor-.085),.2,3.3)
  ramp.rotation.z=Math.atan((stageFloor-.085)/(rampTop.x-rampBase.x))
  block(venue,glow,0,1.12,1.94,12,.12,.08)
  block(venue,trim,0,4.1,-3.65,11.7,.34,.3)
  const cones:THREE.Mesh<THREE.ConeGeometry,THREE.MeshBasicMaterial>[]=[]
  const speakers:THREE.Mesh[]=[]
  const coneGeometry=new THREE.ConeGeometry(1.28,3.2,22,1,true)
  const speakerDriver=new THREE.CircleGeometry(.29,24)
  for(const side of [-1,1]) {
    block(venue,trim,side*5.72,2.64,-3.64,.28,3.3,.35)
    block(venue,trim,side*5,2.04,.18,1.15,1.52,.73)
    for(const height of [1.75,2.36]) {
      const speaker=new THREE.Mesh(speakerDriver,glow)
      speaker.position.set(side*5,height,.56)
      venue.add(speaker)
      speakers.push(speaker)
    }
    const cone=new THREE.Mesh(coneGeometry,new THREE.MeshBasicMaterial({
      color:side<0?0x61e4ff:0xfb91dd,side:THREE.DoubleSide,transparent:true,opacity:.24,
      blending:THREE.AdditiveBlending,depthWrite:false,
    }))
    cone.position.set(side*4.7,2.15,-.85)
    venue.add(cone)
    cones.push(cone)
  }
  const chair=new THREE.MeshStandardMaterial({color:0x89689f,roughness:.72})
  const occupiedChair=new THREE.MeshStandardMaterial({color:0x426879,roughness:.7})
  const aisle=new THREE.MeshStandardMaterial({color:0x334a5c,roughness:.88})
  const platform=block(venue,aisle,0,-.035,0,16.35,.15,rowSpacing*4)
  const chairSeats=Array.from({length:seatsPerSection},(_,index)=>{
    const seat=block(venue,chair,0,chairHeight-.14,0,chairWidth,.28,chairDepth)
    const back=block(venue,chair,0,.72,0,chairWidth,.82,.22)
    const leg=block(venue,trim,0,.18,0,chairWidth*.8,.36,chairDepth*.7)
    pick(leg,{kind:'seat',id:String(index)})
    for(const mesh of [seat,back]) pick(mesh,{kind:'seat',id:String(index)})
    seat.userData.support=leg
    return [seat,back]
  })
  const performers=Array.from({length:3},(_,index)=>{
    const pig=makePig()
    pig.root.position.set((index-1)*2.75,stageFloor,-1.1)
    pig.root.scale.setScalar(.92)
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
  let cast:StagePerformer[]=[]
  let section=0
  function layoutSeats(page:number) {
    section=page
    chairSeats.forEach(([seat,back],index)=>{
      if(!seat || !back) return
      const seatId=section*seatsPerSection+index
      const {x,z}=stageSeat(seatId)
      seat.position.x=x-venueX
      seat.position.z=z-venueZ
      back.position.x=seat.position.x
      back.position.z=seat.position.z+chairDepth*.47
      const leg=seat.userData.support as THREE.Mesh
      leg.position.x=seat.position.x
      leg.position.z=seat.position.z
      for(const mesh of [seat,back,leg]) mesh.userData.target.id=String(seatId)
    })
    platform.position.z=stageSeat(section*seatsPerSection+7).z-venueZ+rowSpacing/2
  }
  layoutSeats(0)
  return {
    pickables,
    blocked(x:number,z:number,ignored?:number,usingRamp=false) {
      const actorRadius=1.03
      const rampEntry=Math.abs(z-rampBase.z)<=.63 && x>=rampBase.x-.2 && x<=rampTop.x+.72
      if(!usingRamp && !rampEntry && Math.abs(x-venueX)<6+actorRadius
           && z>venueZ-3.77-actorRadius && z<venueZ+1.93+actorRadius) return true
      if(!usingRamp && !rampEntry && x>rampBase.x-actorRadius && x<rampTop.x+actorRadius
           && Math.abs(z-rampBase.z)<1.65+actorRadius) return true
      return chairSeats.some(([seat],index)=>seat && index+section*seatsPerSection!==ignored &&
        Math.abs(x-venueX-seat.position.x)<chairWidth/2+actorRadius &&
        Math.abs(z-venueZ-seat.position.z)<chairDepth/2+actorRadius)
    },
    show(value?:FundraisingShow) { show=value },
    seats(values:number[],page:number) { occupants=new Set(values); if(section!==page)layoutSeats(page) },
    cast(people:StagePerformer[],own?:number) {
      cast=people
      performers.forEach((pig,index)=>{
        pig.root.visible=index!==own
        pig.wear(cast.find(entry=>entry.slot===index)?.outfit)
      })
    },
    animate() {
      const age=show?(Date.now()-Date.parse(show.startsAt))/1000:-1
      const active=age>=0 && Boolean(show && Date.now()<Date.parse(show.endsAt))
      const segment=Math.min(2,Math.max(0,Math.floor(age/60)))
      const phase=active?(['SING','DANCE','ACROBAT'] as const)[segment]:undefined
      const tempo=show?stageTrack(show.id,segment).beat:.5
      const beat=(age%60)*2*Math.PI/tempo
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
      performers.forEach((pig,i)=>performStageAct(pig,phase&&(cast.find(entry=>entry.slot===i)?.act??phase),beat+i*.75))
      chairSeats.forEach((pair,index)=>pair.forEach(mesh=>{mesh.material=occupants.has(section*seatsPerSection+index)?occupiedChair:chair}))
      return active
    },
  }
}
