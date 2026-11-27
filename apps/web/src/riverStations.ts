export const riverStations = [
  { id: 'home', name: '小猪家园', landmark: '薄荷河源', icon: '⌂', distance: 4 },
  { id: 'privacy', name: '隐私与成长', landmark: '青玉石', icon: '◆', distance: 4 },
  { id: 'receipts', name: '票据与工单', landmark: '星纹石', icon: '◈', distance: 4 },
  { id: 'projects', name: '公益项目', landmark: '寻星明灯', icon: '✦', distance: 20 },
  { id: 'merit-box', name: '爱心箱', landmark: '爱心渡口', icon: '♥', distance: 36 },
  { id: 'wish', name: '许愿树', landmark: '萤火林', icon: '♧', distance: 52 },
  { id: 'lantern', name: '河灯', landmark: '流光水湾', icon: '◇', distance: 68 },
  { id: 'timeline', name: '捐赠记录', landmark: '善意小船', icon: '≋', distance: 84 },
] as const

export type RiverStop = typeof riverStations[number]['id']
export type RiverTarget =
  | { kind: 'station'; id: RiverStop }
  | { kind: 'project' | 'lantern'; id: string }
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
