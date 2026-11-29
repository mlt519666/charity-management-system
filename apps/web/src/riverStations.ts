export const bridgeDistance=120
export const stageDistance=131
export const stageVenueX=-17

export const riverStations = [
  { id: 'home', name: '小猪家园', landmark: '薄荷河源', icon: '⌂', distance: 4 },
  { id: 'privacy', name: '隐私与成长', landmark: '青玉石', icon: '◆', distance: 4 },
  { id: 'receipts', name: '票据与工单', landmark: '星纹石', icon: '◈', distance: 4 },
  { id: 'projects', name: '公益项目', landmark: '寻星明灯', icon: '✦', distance: 28 },
  { id: 'merit-box', name: '爱心箱', landmark: '爱心渡口', icon: '♥', distance: 57 },
  { id: 'wish', name: '许愿树', landmark: '萤火林', icon: '♧', distance: 87 },
  { id: 'lantern', name: '河灯', landmark: '流光水湾', icon: '◇', distance: 117 },
  { id: 'timeline', name: '捐赠记录', landmark: '善意小船', icon: '≋', distance: 147 },
  { id: 'stage', name: '大舞台', landmark: '星河剧场', icon: '♫', distance: stageDistance-3 },
] as const

export type RiverStop = typeof riverStations[number]['id']
export type RiverTarget =
  | { kind: 'station'; id: RiverStop }
  | { kind: 'project' | 'lantern' | 'peer'; id: string }
  | { kind: 'seat'; id: string }
  | { kind: 'bridge'; id: string }
export type RiverObject = { id: string; label: string }

export function riverStop(hash: string): RiverStop {
  const id = hash.replace(/^#/, '')
  if (id === 'growth') return 'privacy'
  if (id === 'support') return 'receipts'
  if (id === 'plaza') return 'wish'
  return riverStations.find(stop => stop.id === id)?.id ?? 'home'
}

export function pigStage(points: number) {
  if (points >= 100) return { name: '公益伙伴', start: 100, goal: 100 }
  if (points >= 30) return { name: '成长小猪', start: 30, goal: 100 }
  return { name: '新手小猪', start: 0, goal: 30 }
}

export type RiverPeer = {
  id: string; pigNumber?: string; nickname: string; points: number; distance: number; offset: number
  interactive: boolean; gesture?: 'NUDGE' | 'HOP'; gestureAt?: string; gestureDelayMs?: number
  simulated?: boolean
  outfit?: string | null
}

export const outfitStyles = [{id:'cape',name:'披风'},{id:'coat',name:'绒马甲'}] as const
export const outfitColors = [{id:'mint',name:'雾松绿',hex:0x66cdb3},{id:'plum',name:'星芋紫',hex:0x9d83df},
  {id:'peach',name:'蜜桃橙',hex:0xf1a269}] as const
export type Wardrobe = {owned:string[];worn:string;available:number;catalog:string[]}
export type RiverDance = { id:string; leaderId:string; nickname:string; durationMs:number; remainingMs:number; members:string[] }
export type SceneDance = RiverDance & { selfId:string; ends:number }
export type FundraisingShow = {id:string;title:string;startsAt:string;endsAt:string;open:boolean;musicTitle?:string|null}
export const stageActs=[{id:'SING',name:'唱歌'},{id:'DANCE',name:'跳舞'},{id:'ACROBAT',name:'杂技'}] as const
export type StageAct=typeof stageActs[number]['id']
export type StagePerformer={slot:number;nickname:string;outfit:string|null;act:StageAct}
export const seatsPerSection=16
export const seatName=(index:number)=>{
  let row=Math.floor(index/4)+1
  let name=''
  while(row>0) {
    name=String.fromCharCode(65+(row-1)%26)+name
    row=Math.floor((row-1)/26)
  }
  return name+(index%4+1)
}
