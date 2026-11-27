<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ApiError, api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import type { Handoff, Pig, Privacy, Project, Receipt } from '../../shared/api'
import ProjectDisclosure from './ProjectDisclosure.vue'
import Community from './Community.vue'
import LocalLogin from './LocalLogin.vue'
import RiverHero from './RiverHero.vue'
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
const feedAnimation = ref(0)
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
onMounted(() => run(async () => {
  projects.value = await api<Project[]>('/projects')
  try { await enter() } catch (problem) {
    if (!(problem instanceof ApiError) || ![401,403].includes(problem.status)) throw problem
  }
}))
function leave() {
  return run(async () => {
    await post('/me/logout')
    signedIn.value = false
    userProfile.value = undefined
    pig.value = undefined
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
  return run(async () => {
    const result = await post<Pig>('/me/pig/feed', undefined, crypto.randomUUID())
    if (pig.value) pig.value = { ...pig.value, balance: result.balance, points: result.points }
    feedAnimation.value++
    message.value = '喂养完成，小猪成长值已更新。'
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
      <nav aria-label="用户端导航"><a href="#projects">公益项目</a><a href="#home">小猪家园</a><a href="#plaza">广场</a><a href="#timeline">捐赠记录</a><a href="#receipts">票据</a><a :href="orgUrl">组织方</a><a :href="adminUrl">平台后台</a></nav>
    </header>
    <main>
      <RiverHero :fed="feedAnimation" />
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
      <LocalLogin v-if="!signedIn" @entered="run(enter)" />
      <div class="grid">
        <section id="projects" aria-label="公益项目">
          <div class="card">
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
        <section id="home" class="card tint" aria-label="小猪家园">
          <div class="eyebrow">小猪家园</div>
          <h2>我的粉色小猪</h2>
          <p v-if="!pig" class="muted">在星河里可以和小猪散步。登录后还可以领取饲料和喂养。</p>
          <p v-if="pig" class="metric">{{ pig.points }} 点成长值</p>
          <p v-if="pig" class="muted">{{ pig.points >= 100 ? '公益伙伴' : pig.points >= 30 ? '成长小猪' : '新手小猪' }} · 饲料 {{ pig.balance }} 份</p>
          <div class="action"><button :disabled="busy || !pig" @click="heart">投递免费爱心</button>
            <button class="secondary" :disabled="busy || !pig?.balance" @click="feed">喂养</button></div>
          <div v-if="userProfile" class="record row"><span class="small muted">{{ userProfile.nickname }} · {{ statusName(userProfile.ageBand) }}</span>
            <button class="secondary" :disabled="busy" @click="leave">退出用户账号</button>
          </div>
        </section>
      </div>

      <section v-if="meritBox" id="merit-box" class="card tint">
        <h2>{{ meritBox.title }}</h2>
        <p>{{ meritBox.summary }}</p>
        <ProjectDisclosure :project-id="meritBox.id" />
        <template v-if="userProfile?.ageBand === 'ADULT'">
          <label class="check small"><input :checked="consentedProject === meritBox.id" type="checkbox" @change="consentedProject = consentedProject === meritBox.id ? '' : meritBox.id"> 同意将本次模拟捐赠同步至我的记录</label>
          <button :disabled="busy || consentedProject !== meritBox.id || !meritBox.donationOpen" @click="startDonation(meritBox)">前往模拟功德箱</button>
        </template>
        <a v-else-if="!signedIn" href="#login">登录后体验功德箱</a>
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
    </main>
  </div>
</template>
