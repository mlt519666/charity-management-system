<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ApiError, api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import type { Handoff, Pig, Privacy, Project, Receipt } from '../../shared/api'
import ProjectDisclosure from './ProjectDisclosure.vue'
import Community from './Community.vue'
import LocalLogin from './LocalLogin.vue'
import RiverHero from './RiverHero.vue'
import { pigStage, riverStations, riverStop, type RiverStop } from './riverStations'
import './game.css'

const projects = ref<Project[]>([])
const timeline = ref<Receipt[]>([])
const pig = ref<Pig>()
const consentedProject = ref('')
const projectFilter = ref('')
const signedIn = ref(false)
const userProfile = ref<Privacy>()
const message = ref('')
const failure = ref('')
const busy = ref(false)
const stop = ref(riverStop(location.hash))
const meal = ref<{ delta: number; promoted: boolean }>()
const feeding = ref(false)
const stage = computed(() => pigStage(pig.value?.points ?? 0))
const canFeed = computed(() => !busy.value && !feeding.value && (pig.value?.balance ?? 0) > 0)
let mealTimer: number | undefined
const highlighted = computed(() => projects.value.filter(project =>
  project.category !== 'MERIT_BOX' && (project.title + project.summary + project.organization)
    .toLowerCase().includes(projectFilter.value.trim().toLowerCase())))
const meritBox = computed(() => projects.value.find(project => project.category === 'MERIT_BOX'))
const orgUrl = import.meta.env.DEV ? 'http://127.0.0.1:5174/' : '/org/'
const adminUrl = import.meta.env.DEV ? 'http://127.0.0.1:5175/' : '/admin/'

async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  try { await action() } catch (error) { failure.value = errorMessage(error) }
  finally { busy.value = false }
}
async function refresh() {
  const [nextProjects, nextPig, nextTimeline] = await Promise.all([
    api<Project[]>('/projects'), api<Pig>('/me/pig'), api<Receipt[]>('/me/timeline'),
  ])
  projects.value = nextProjects
  pig.value = nextPig
  timeline.value = nextTimeline
}
async function enter() {
  userProfile.value = await api<Privacy>('/me/privacy')
  await refresh()
  signedIn.value = true
}
function syncStop() { stop.value = riverStop(location.hash) }
function navigate(id: RiverStop) {
  if (location.hash !== '#' + id) location.hash = id
  else document.getElementById(id)?.scrollIntoView()
}
onMounted(() => {
  window.addEventListener('hashchange', syncStop)
  void run(async () => {
    projects.value = await api<Project[]>('/projects')
    try { await enter() } catch (problem) {
      if (!(problem instanceof ApiError) || ![401,403].includes(problem.status)) throw problem
    }
  })
})
onUnmounted(() => {
  window.removeEventListener('hashchange', syncStop)
  window.clearTimeout(mealTimer)
})
function leave() {
  return run(async () => {
    await post('/me/logout')
    signedIn.value = false
    userProfile.value = undefined
    pig.value = undefined
    meal.value = undefined
    feeding.value = false
    window.clearTimeout(mealTimer)
    timeline.value = []
    consentedProject.value = ''
  })
}
function startDonation(project: Project) {
  return run(async () => {
    const { consentId } = await post<{ consentId: string }>('/me/consents')
    const handoff = await post<Handoff>('/projects/' + project.id + '/channel-handoffs',
      { consentId }, crypto.randomUUID())
    window.location.assign(handoff.url)
  })
}
function heart() {
  return run(async () => {
    const result = await post<{ awarded: boolean; pig: Pig }>('/plaza/free-heart')
    pig.value = result.pig
    message.value = result.awarded ? '今天的爱心已兑换为 1 份免费饲料。' : '今天已经领取过饲料。'
  })
}
function feed() {
  if (!canFeed.value || !pig.value) return
  const previous = pig.value
  return run(async () => {
    const result = await post<Pick<Pig, 'balance' | 'points'>>('/me/pig/feed', undefined, crypto.randomUUID())
    pig.value = { ...previous, balance: result.balance, points: result.points }
    meal.value = { delta: result.points - previous.points, promoted: pigStage(result.points).name !== pigStage(previous.points).name }
    message.value = ''
    feeding.value = true
    mealTimer = window.setTimeout(() => { feeding.value = false }, 2650)
  })
}
function progress(project: Project): number {
  return Math.min(100, Number(BigInt(project.netFen) * 100n / BigInt(project.targetFen)))
}
</script>

<template>
  <div class="shell game-shell">
    <header>
      <a class="brand game-brand" href="/"><span aria-hidden="true">✦</span>青禾公益</a>
      <nav aria-label="后台入口"><a :href="orgUrl">组织方</a><a :href="adminUrl">平台后台</a></nav>
    </header>
    <nav class="river-map" aria-label="沿河站点">
      <a v-for="item in riverStations" :key="item.id" :href="'#' + item.id"
        :aria-current="stop === item.id ? 'location' : undefined">
        <span aria-hidden="true">{{ item.icon }}</span>{{ item.name }}
      </a>
    </nav>
    <div class="river-layout">
    <RiverHero :stop="stop" :feeding="meal" :can-feed="canFeed" @navigate="navigate" @feed="feed" />
    <main>
      <section class="river-welcome">
        <h1>星河里的<em>公益小猪</em></h1>
        <p>沿河散步，和小猪互动，看看每一份善意去了哪里。</p>
        <div class="river-actions"><a href="#projects">探索公益项目</a><a href="#home">我的小猪</a></div>
      </section>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
      <LocalLogin v-if="!signedIn" @entered="run(enter)" />
        <section id="home" class="card tint" aria-label="小猪家园">
          <div class="eyebrow">薄荷码头</div>
          <h2>小猪家园</h2>
          <p v-if="!pig" class="muted">登录后可领取饲料，喂养你的小猪。</p>
          <template v-if="pig">
            <div class="row pig-growth">
              <p class="metric">{{ pig.points }} <span>点成长值</span></p>
              <span class="tag">{{ stage.name }}</span>
            </div>
            <progress :value="stage.start === stage.goal ? 1 : pig.points - stage.start"
              :max="stage.start === stage.goal ? 1 : stage.goal - stage.start" aria-label="小猪成长进度" />
            <p class="row small muted"><span>饲料 {{ pig.balance }} 份</span>
              <span>{{ stage.start === stage.goal ? '已达到公益伙伴阶段' : '距离下一阶段还差 ' + (stage.goal - pig.points) + ' 点' }}</span></p>
          </template>
          <div class="action"><button :disabled="busy || !pig" @click="heart">投递免费爱心</button>
            <button class="secondary" :disabled="!canFeed" @click="feed">{{ feeding ? '小猪进食中…' : '喂养小猪' }}</button></div>
          <div v-if="userProfile" class="record row"><span class="small muted">{{ userProfile.nickname }} · {{ statusName(userProfile.ageBand) }}</span>
            <button class="secondary" :disabled="busy" @click="leave">退出用户账号</button>
          </div>
        </section>
        <section id="projects" aria-label="公益项目">
          <div class="card">
            <div class="eyebrow">萤火书岛</div>
            <h2>公益项目</h2>
            <label class="field">搜索公益项目<input v-model="projectFilter" type="search" placeholder="按项目名称或组织搜索"></label>
            <p v-if="highlighted.length === 0" class="muted">{{ busy ? '正在加载…' : '暂无符合条件的项目' }}</p>
          </div>
          <article v-for="project in highlighted" :key="project.id" class="card">
            <div class="row"><div class="eyebrow">{{ project.organization }}</div><span class="tag">{{ statusName(project.status) }}</span></div>
            <h2>{{ project.title }}</h2>
            <p class="muted">{{ project.summary }}</p>
            <div class="row small"><span>当前净募集 <strong>{{ money(project.netFen) }}</strong></span><span>目标 {{ money(project.targetFen) }}</span></div>
            <p v-if="project.unitFen" class="small muted">每份 {{ money(project.unitFen) }} · 剩余 {{ project.remainingUnits }} / {{ project.totalUnits }} 份</p>
            <progress :value="progress(project)" max="100" :aria-label="project.title + '募集进度'" />
            <ProjectDisclosure :project-id="project.id" />
            <p v-if="!project.donationOpen" class="small muted project-closed" role="status">{{ project.status === 'CLOSED' ? '项目已结束，模拟捐赠已关闭。' : '项目当前未开放模拟捐赠。' }}</p>
            <template v-else-if="userProfile?.ageBand === 'ADULT'">
              <label class="check small"><input :checked="consentedProject === project.id" type="checkbox" @change="consentedProject = consentedProject === project.id ? '' : project.id"> 同意将本次模拟捐赠同步至我的记录</label>
              <button :disabled="busy || consentedProject !== project.id" @click="startDonation(project)">前往模拟渠道</button>
            </template>
            <a v-else-if="!signedIn" href="#login">登录后参与模拟捐赠</a>
          </article>
        </section>
      <section id="merit-box" class="card tint">
        <div class="eyebrow">爱心渡口</div>
        <h2>爱心箱</h2>
        <template v-if="meritBox">
        <p>{{ meritBox.summary }}</p>
        <ProjectDisclosure :project-id="meritBox.id" />
        <template v-if="userProfile?.ageBand === 'ADULT'">
          <label class="check small"><input :checked="consentedProject === meritBox.id" type="checkbox" @change="consentedProject = consentedProject === meritBox.id ? '' : meritBox.id"> 同意将本次模拟捐赠同步至我的记录</label>
          <button :disabled="busy || consentedProject !== meritBox.id || !meritBox.donationOpen" @click="startDonation(meritBox)">前往模拟功德箱</button>
        </template>
        <a v-else-if="!signedIn" href="#login">登录后体验功德箱</a>
        </template>
        <p v-else class="muted">{{ busy ? '正在加载…' : '爱心箱暂未开放。' }}</p>
      </section>
      <section id="timeline" class="card" aria-label="捐赠记录">
        <div class="row"><h2>我的捐赠记录</h2><button class="secondary" :disabled="busy" @click="run(refresh)">刷新</button></div>
        <p v-if="timeline.length === 0" class="muted">暂无已确认捐赠。</p>
        <ul v-else class="clean">
          <li v-for="record in timeline" :key="record.id" class="entry row">
            <div><strong>{{ record.title }}</strong><div class="small muted">{{ statusName(record.status) }} · {{ chinaDateTime(record.paidAt) }}</div></div>
            <div><span>净额 {{ money(record.netFen) }}</span> · <a :href="'/channel?handoff=' + record.handoffId">查看渠道记录</a></div>
          </li>
        </ul>
      </section>
      <Community v-if="signedIn" :projects="projects" :timeline="timeline" />
      <template v-else>
        <section id="plaza" class="card"><h2>广场与河灯</h2><a href="#login">登录后参与广场互动</a></section>
        <section id="receipts" class="card"><h2>捐赠票据</h2><a href="#login">登录后查看票据</a></section>
      </template>
    </main>
    </div>
  </div>
</template>
