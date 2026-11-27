export const riverStations = [
  { id: 'home', name: '小猪家园', landmark: '薄荷码头', icon: '⌂', x: 3.05, color: 0x88f2c9 },
  { id: 'projects', name: '公益项目', landmark: '萤火书岛', icon: '✦', x: 12, color: 0xa7e1ff },
  { id: 'merit-box', name: '爱心箱', landmark: '爱心渡口', icon: '♥', x: 21, color: 0xff9db6 },
  { id: 'plaza', name: '广场与河灯', landmark: '河灯广场', icon: '◇', x: 30, color: 0xffd085 },
  { id: 'timeline', name: '捐赠记录', landmark: '善意长廊', icon: '≋', x: 39, color: 0xadacff },
  { id: 'receipts', name: '票据', landmark: '星信小屋', icon: '✉', x: 48, color: 0xffc093 },
] as const

export type RiverStop = typeof riverStations[number]['id']

export function riverStop(hash: string): RiverStop {
  const id = hash.replace(/^#/, '')
  if (id === 'privacy') return 'plaza'
  if (id === 'support') return 'receipts'
  return riverStations.find(stop => stop.id === id)?.id ?? 'home'
}

export function pigStage(points: number) {
  if (points >= 100) return { name: '公益伙伴', start: 100, goal: 100 }
  if (points >= 30) return { name: '成长小猪', start: 30, goal: 100 }
  return { name: '新手小猪', start: 0, goal: 30 }
}
