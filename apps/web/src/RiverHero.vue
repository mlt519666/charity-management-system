<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { riverStations, type RiverObject, type RiverPeer, type RiverStop, type RiverTarget, type SceneDance, type FundraisingShow, type StagePerformer } from './riverStations'

const props = defineProps<{
  stop: RiverStop
  feeding?: { delta: number; promoted: boolean }
  canFeed?: boolean
  ambient?: boolean
  projects?: RiverObject[]
  lanterns?: RiverObject[]
  effect?: { kind: 'WISH' | 'LAMP'; isPublic: boolean }
  peers?: RiverPeer[]
  outfit?: string
  dance?: SceneDance
  show?: FundraisingShow
  seats?: number[]
  seat?: number
  section?: number
  closeup?: boolean
  cast?: StagePerformer[]
  performerSlot?: number
}>()
const emit = defineEmits<{ open: [target: RiverTarget]; feed: [] }>()
const canvasHost = ref<HTMLDivElement>()
const surface = ref<HTMLDivElement>()
const paused = ref(false)
const loaded = ref(false)
const unavailable = ref(false)
const activity = ref('')
const hints = ref<{label:string;x:number;y:number}[]>([])
const activeDirection = ref('')
const shore=ref('')
const pose=ref('')
const station = computed(() => riverStations.find(item => item.id === props.stop))
const directions = [
  { key: 'ArrowUp', title: '向前走', icon: '↑', x: 0, z: -1 },
  { key: 'ArrowLeft', title: '向左走', icon: '←', x: -1, z: 0 },
  { key: 'ArrowDown', title: '向后走', icon: '↓', x: 0, z: 1 },
  { key: 'ArrowRight', title: '向右走', icon: '→', x: 1, z: 0 },
]
let world: ReturnType<typeof import('./riverWorld').createRiverWorld> | undefined
let disposed = false
let noticeTimer: number | undefined
let shoreTimer: number | undefined
let pointer: { id: number; x: number; y: number } | undefined
let controlPointer: number | undefined

function updateMotion() {
  if (document.hidden || paused.value) release()
  world?.pause(paused.value || document.hidden)
}
function announce(text: string, duration = 2300) {
  activity.value = text
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { activity.value = '' }, duration)
}
function press(event: PointerEvent, direction: typeof directions[number]) {
  if (!event.isPrimary || event.button !== 0 || controlPointer !== undefined) return
  const button = event.currentTarget as HTMLButtonElement
  button.setPointerCapture(event.pointerId)
  controlPointer = event.pointerId
  activeDirection.value = direction.key
  world?.move(direction.x, direction.z)
  world?.hold(direction.x, direction.z)
}
function release(event?: PointerEvent) {
  if (event && event.pointerId !== controlPointer) return
  controlPointer = undefined
  activeDirection.value = ''
  world?.hold(0, 0)
}
function beginTap(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
}
function finishTap(event: PointerEvent) {
  const start = pointer
  pointer = undefined
  if (start?.id === event.pointerId &&
    Math.hypot(start.x - event.clientX, start.y - event.clientY) <= 12) {
    world?.tap(event.clientX, event.clientY)
  }
}
function handleKey(event: KeyboardEvent) {
  const direction = directions.find(item => item.key === event.key)
  if (direction) {
    event.preventDefault()
    world?.move(direction.x, direction.z)
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    world?.interact()
  }
}

watch(paused, updateMotion)
watch(() => props.stop, stop => world?.visit(stop))
watch(() => props.projects, items => world?.projects(items ?? []))
watch(() => props.lanterns, items => world?.lanterns(items ?? []))
watch(() => props.peers, items => world?.peers(items ?? []))
watch(() => props.outfit, outfit => world?.wear(outfit))
watch(() => props.dance, dance => world?.dance(dance))
watch(() => props.show, show => world?.performance(show))
watch(() => props.closeup, value=>world?.closeup(Boolean(value)))
watch(() => [props.seats,props.section,props.seat] as const, ([seats,section,seat]) => world?.seats(seats??[],section??0,seat))
watch(() => [props.cast,props.performerSlot] as const, ([cast,slot])=>world?.cast(cast??[],slot))
defineExpose({
  location: () => world?.location(),
  viewSection: (page:number) => world?.viewSection(page),
  nearby: (id:string) => world?.nearby(id) ?? false,
  perform: (action:RiverPeer['gesture'], id:string, delay?:number) => world?.perform(action,id,delay),
  announce,
})
watch(() => props.effect, effect => {
  if (!effect) return
  world?.play(effect.kind)
  const action = effect.kind === 'WISH' ? '萤火虫带着心愿飞上夜空。' : '你的河灯漂入了河湾。'
  announce(action + (effect.isPublic ? effect.kind === 'LAMP' ? '河灯已公开。' : '公开心愿待审核。' : '仅自己可见。'), 5300)
})
watch(() => props.feeding, meal => {
  if (!meal) {
    activity.value = ''
    window.clearTimeout(noticeTimer)
    return
  }
  world?.eat(meal)
  const growth = meal.delta >= 0 ? '+' + meal.delta : String(meal.delta)
  const result = (meal.promoted ? '小猪升级了！' : '小猪吃饱了！') + ' 成长值 ' + growth
  if (paused.value || unavailable.value) { announce(result, 4200); return }
  window.clearTimeout(noticeTimer)
  activity.value = '小猪正在吃饲料 · 成长值 ' + growth
  noticeTimer = window.setTimeout(() => announce(result, 2700), 2650)
})
onMounted(async () => {
  const host = canvasHost.value
  if (!host) return
  paused.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    const { createRiverWorld } = await import('./riverWorld')
    if (disposed) return
    world = createRiverWorld(host, surface.value, target => emit('open', target),
      () => { if (!activity.value.includes('成长值')) announce('小猪开心地跳了一下！') },
      () => { unavailable.value = true }, labels => { hints.value=labels })
    loaded.value = true
    world.projects(props.projects ?? [])
    world.lanterns(props.lanterns ?? [])
    world.peers(props.peers ?? [])
    world.wear(props.outfit)
    world.dance(props.dance)
    world.performance(props.show)
    world.closeup(Boolean(props.closeup))
    world.seats(props.seats??[],props.section??0,props.seat)
    world.cast(props.cast??[],props.performerSlot)
    shoreTimer=window.setInterval(()=>{
      const position=world?.location()
      shore.value=position?.shore??''
      pose.value=position?.pose??''
    },150)
    if (props.stop !== 'home') world.visit(props.stop)
    document.addEventListener('visibilitychange', updateMotion)
    window.addEventListener('blur', releaseControl)
    updateMotion()
  } catch {
    unavailable.value = true
  }
})
function releaseControl() { release() }
onUnmounted(() => {
  disposed = true
  document.removeEventListener('visibilitychange', updateMotion)
  window.removeEventListener('blur', releaseControl)
  window.clearTimeout(noticeTimer)
  window.clearInterval(shoreTimer)
  world?.dispose()
})
</script>

<template>
  <div class="river-backdrop" :class="{ 'sky-active': !paused && !loaded, 'river-ambient': ambient }" aria-hidden="true">
    <div ref="canvasHost" class="river-canvas"></div>
  </div>
  <aside v-if="!ambient" class="river-rail" aria-label="星河互动场景">
    <div class="river-view">
      <div
        ref="surface" class="river-viewport" data-testid="river-scene" :data-stage-pose="stop==='stage'?pose:undefined"
        :tabindex="loaded && !unavailable ? 0 : -1"
        role="region" aria-label="3D 星河场景，方向键移动小猪，按回车互动"
        @keydown="handleKey" @pointerdown="beginTap" @pointerup="finishTap" @pointercancel="pointer = undefined"
      ></div>
      <span v-for="(hint,index) in hints" :key="hint.label+index" class="river-hint" aria-hidden="true"
        :style="{left:hint.x+'px',top:hint.y+'px'}">{{ hint.label }}</span>
      <div class="river-place">
        <span aria-hidden="true">{{ station?.icon }}</span>
        <div><span>LINK星河<template v-if="stop==='stage' && shore"> · {{shore}}</template></span><strong>{{ station?.landmark }}</strong></div>
      </div>
      <slot />
      <p v-if="activity" class="river-reaction" role="status">{{ activity }}</p>
      <p v-else-if="loaded && !unavailable" class="river-tip">点河岸走动 · 点小猪互动</p>
      <p v-else-if="unavailable" class="river-tip" role="status">此浏览器无法开启实时 3D。</p>
    </div>
    <div v-if="loaded && !unavailable" class="river-console" aria-label="小猪互动控制">
      <div class="river-dpad" aria-label="长按方向键连续走动">
        <button
          v-for="item in directions" :key="item.key" type="button" :aria-label="item.title"
          :class="{ 'is-held': activeDirection === item.key }"
          @pointerdown="press($event, item)" @pointerup="release" @pointercancel="release"
          @lostpointercapture="release" @contextmenu.prevent
          @click="event => { if (event.detail === 0) world?.move(item.x, item.z) }"
        >{{ item.icon }}</button>
      </div>
      <div class="river-commands">
        <button v-if="canFeed && stop === 'home'" type="button" @click="emit('feed')">喂一口</button>
        <button v-else type="button" @click="world?.interact()">摸摸小猪</button>
        <button type="button" aria-label="回到当前站点" title="回到当前站点" @click="world?.center()"><span aria-hidden="true">◎</span></button>
        <button type="button" :aria-label="paused ? '播放场景' : '暂停场景'" :title="paused ? '播放场景' : '暂停场景'" :aria-pressed="paused" @click="paused = !paused"><span aria-hidden="true">{{ paused ? '▶' : 'Ⅱ' }}</span></button>
      </div>
    </div>
  </aside>
</template>
