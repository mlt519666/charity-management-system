<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'

const props = defineProps<{ fed: number }>()
const canvasHost = ref<HTMLDivElement>()
const paused = ref(false)
const loaded = ref(false)
const unavailable = ref(false)
const activity = ref('')
const directions = [
  { key: 'ArrowUp', title: '向前走', icon: '↑', x: 0, z: -1 },
  { key: 'ArrowLeft', title: '向左走', icon: '←', x: -1, z: 0 },
  { key: 'ArrowDown', title: '向后走', icon: '↓', x: 0, z: 1 },
  { key: 'ArrowRight', title: '向右走', icon: '→', x: 1, z: 0 },
]
let world: ReturnType<typeof import('./riverWorld').createRiverWorld> | undefined
let visibility: IntersectionObserver | undefined
let inView = true
let disposed = false
let noticeTimer: number | undefined

function updateMotion() {
  world?.pause(paused.value || !inView || document.hidden)
}
function greet() {
  activity.value = '小猪开心地跳了一下！'
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { activity.value = '' }, 2400)
}
function move(x: number, z: number) { world?.move(x, z) }
function handleKey(event: KeyboardEvent) {
  if (event.target !== canvasHost.value) return
  const direction = directions.find(item => item.key === event.key)
  if (direction) {
    event.preventDefault()
    move(direction.x, direction.z)
  } else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    world?.interact()
  }
}

watch(paused, updateMotion)
watch(() => props.fed, (current, previous) => { if (current !== previous) world?.interact() })
onMounted(async () => {
  const host = canvasHost.value
  if (!host) return
  paused.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try {
    const { createRiverWorld } = await import('./riverWorld')
    if (disposed) return
    world = createRiverWorld(host, greet, () => { unavailable.value = true })
    loaded.value = true
    visibility = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? false
      updateMotion()
    })
    visibility.observe(host)
    document.addEventListener('visibilitychange', updateMotion)
    updateMotion()
  } catch {
    unavailable.value = true
  }
})
onUnmounted(() => {
  disposed = true
  visibility?.disconnect()
  document.removeEventListener('visibilitychange', updateMotion)
  window.clearTimeout(noticeTimer)
  world?.dispose()
})
</script>

<template>
  <section class="river-hero" aria-label="星河小猪家园">
    <div class="river-sky" :class="{ 'sky-active': !paused && !loaded }" aria-hidden="true"></div>
    <div
      ref="canvasHost" class="river-viewport" data-testid="river-scene"
      :tabindex="loaded && !unavailable ? 0 : -1"
      role="region" aria-label="3D 星河场景，使用方向键移动小猪，按回车互动"
      @keydown="handleKey"
    ></div>
    <div class="river-copy">
      <p class="river-kicker"><span aria-hidden="true">✦</span> 青禾公益家园</p>
      <h1>星河里的<br><em>公益小猪</em></h1>
      <p class="river-intro">沿河散步，和小猪打个招呼。也可以看看正在募集的公益项目，追踪每一笔模拟善款。</p>
      <div class="river-actions">
        <a class="river-primary" href="#projects">探索公益项目 <span aria-hidden="true">↗</span></a>
        <a class="river-secondary" href="#home">我的小猪</a>
      </div>
      <p class="river-note">本地演示 · 使用模拟金额</p>
    </div>
    <div v-if="loaded && !unavailable" class="river-console">
      <p class="river-tip">点击地面移动 · 点击小猪互动</p>
      <div class="river-controls" aria-label="小猪互动控制">
        <button v-for="item in directions" :key="item.title" type="button" :aria-label="item.title" @click="move(item.x,item.z)">{{ item.icon }}</button>
        <button type="button" aria-label="摸摸小猪" @click="world?.interact()">摸摸小猪</button>
        <button type="button" aria-label="回到起点" @click="world?.center()">回到起点</button>
        <button type="button" :aria-pressed="paused" @click="paused = !paused">{{ paused ? '播放' : '暂停' }}</button>
      </div>
    </div>
    <p v-else-if="unavailable" class="river-tip river-unavailable" role="status">当前浏览器无法开启实时 3D。可以继续使用下方公益功能。</p>
    <p v-if="activity" class="river-reaction" role="status">{{ activity }}</p>
  </section>
</template>

<style scoped>
.river-hero{position:relative;isolation:isolate;min-height:522px;display:flex;align-items:center;overflow:hidden;border:1px solid #405674;border-radius:26px;background:#11192e;margin:22px 0 28px}
.river-sky,.river-viewport{position:absolute;inset:0}
.river-sky{z-index:-3;background:radial-gradient(ellipse at 64% 45%,#443a69 0%,transparent 50%),radial-gradient(ellipse at 36% 58%,#315163 0%,transparent 54%),linear-gradient(180deg,#12152e 0%,#212c50 48%,#102333 100%)}
.river-sky.sky-active{background-size:125% 125%;animation:sky-drift 9s alternate infinite ease-in-out}
@keyframes sky-drift{to{background-position:30% 70%}}
.river-viewport{z-index:-2}
.river-viewport :deep(canvas){width:100%;height:100%;display:block;cursor:crosshair;touch-action:pan-y}
.river-hero::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(90deg,rgba(12,17,34,.91) 0%,rgba(12,17,34,.76) 26%,rgba(12,17,34,0) 61%),linear-gradient(0deg,#0c1429ad,transparent 23%)}
.river-copy{position:relative;padding:46px clamp(28px,5vw,69px);max-width:590px;pointer-events:none}
.river-kicker{display:flex;gap:.55em;align-items:center;color:#a8f7dc;font-weight:750;letter-spacing:.12em;font-size:.85rem}
.river-kicker span{color:#ffcf83}
h1{font-size:clamp(3rem,6.7vw,5.5rem);font-weight:850;letter-spacing:-.055em;line-height:1.04;color:#fbf3f5;margin:13px 0 18px}
h1 em{font-style:normal;color:#f9c9cc;text-shadow:0 5px 32px #e171764c}
.river-intro{color:#d4d9e8;max-width:330px;font-size:.99rem;margin:0 0 22px}
.river-actions{display:flex;gap:10px;flex-wrap:wrap}
.river-actions a{pointer-events:auto;text-decoration:none;font-weight:800;border-radius:11px;padding:.68rem .94rem}
.river-primary{background:#a8f3d7;color:#153448}
.river-primary span{margin-left:.4em}
.river-secondary{color:#eff5ff;border:1px solid #8993ae;background:#171f37a3}
.river-note{color:#b2bed4;margin:14px 0 0;font-size:.77rem}
.river-console{position:absolute;right:24px;bottom:19px;max-width:calc(100% - 48px)}
.river-tip{font-size:.79rem;color:#dfe9f6;text-align:right;margin:0 0 .42rem;text-shadow:0 2px 6px #132035}
.river-controls{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
.river-controls button{min-width:32px;padding:.44rem .54rem;border-radius:8px;border:1px solid #7584a6;background:#151e39e6;color:#ebf0ff;font-size:.75rem}
.river-controls button:hover{background:#323a60;color:white}
.river-reaction{position:absolute;right:28px;bottom:84px;border:1px solid #f6c8cc;background:#49263f;color:#ffdee5;border-radius:9px;padding:.45rem .7rem}
.river-unavailable{position:absolute;right:20px;bottom:16px}
@media(max-width:760px){
  .river-hero{min-height:680px;align-items:flex-start}
  .river-hero::after{background:linear-gradient(180deg,#101728e8 0%,#10172862 49%,transparent 62%,#0c1429be 100%)}
  .river-copy{padding:30px 24px;max-width:420px}
  .river-intro{margin-bottom:14px}
  .river-console{bottom:14px;right:13px;max-width:calc(100% - 26px)}
  .river-controls{gap:4px}
  .river-controls button{font-size:.7rem;padding:.32rem .42rem}
  .river-reaction{right:13px;bottom:90px}
}
@media(prefers-reduced-motion:reduce){.river-sky{animation:none}}
</style>
