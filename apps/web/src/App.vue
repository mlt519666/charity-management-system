<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ApiError, api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import type { Handoff, Pig, Plaza, PlazaPost, Privacy, Project, Receipt } from '../../shared/api'
import ProjectDisclosure from './ProjectDisclosure.vue'
import Community from './Community.vue'
import LocalLogin from './LocalLogin.vue'
import RiverHero from './RiverHero.vue'
import { pigStage, riverStations, riverStop, type RiverPeer, type RiverStop, type RiverTarget } from './riverStations'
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
const panel = ref<RiverStop | 'project' | 'login' | 'peer' | 'nearby'>()
const river = ref<InstanceType<typeof RiverHero>>()
const peers = ref<RiverPeer[]>([])
const riverDistance=ref(4)
const peerId = ref('')
const nearbyPeers = computed(() => peers.value.filter(peer=>Math.abs(peer.distance-riverDistance.value)<=9))
const demoPeers: RiverPeer[] = [
  {id:'demo-mint',nickname:'薄荷团团',points:26,distance:4,offset:5.0,interactive:true,simulated:true},
  {id:'demo-peach',nickname:'晚星桃桃',points:62,distance:4,offset:8.8,interactive:true,simulated:true},
]
const showDemo = computed(() => !nearbyPeers.value.length || (panel.value==='peer' && demoPeers.some(peer=>peer.id===peerId.value)))
const scenePeers = computed(() => showDemo.value ? [...peers.value,...demoPeers] : peers.value)
const listedPeers = computed(() => nearbyPeers.value.length ? nearbyPeers.value : demoPeers)
const selectedPeer = computed(() => scenePeers.value.find(peer=>peer.id===peerId.value))
const mayGreet = computed(() => Boolean(selectedPeer.value?.simulated ||
  (userProfile.value?.interactionAllowed && selectedPeer.value?.interactive && nearbyPeers.value.some(peer=>peer.id===peerId.value))))
let presenceTimer:number|undefined
let pinging=false
const chosenProject = ref('')
const chosenLantern = ref('')
const publicPosts = ref<PlazaPost[]>([])
const effect = ref<{ kind: 'WISH' | 'LAMP'; isPublic: boolean }>()
const starPage = ref(0)
const currentStation = computed(() => riverStations.find(item => item.id === stop.value)!)
const meal = ref<{ delta: number; promoted: boolean }>()
const feeding = ref(false)
const stage = computed(() => pigStage(pig.value?.points ?? 0))
const canFeed = computed(() => !busy.value && !feeding.value && (pig.value?.balance ?? 0) > 0)
let mealTimer: number | undefined
const highlighted = computed(() => projects.value.filter(project =>
  project.category !== 'MERIT_BOX' && (project.title + project.summary + project.organization)
    .toLowerCase().includes(projectFilter.value.trim().toLowerCase())))
const starCount = computed(() => Math.max(1, Math.ceil(highlighted.value.length / 8)))
const stars = computed(() => highlighted.value.slice(starPage.value * 8, starPage.value * 8 + 8)
  .map(({ id, title }) => ({ id, label: title })))
const lanterns = computed(() => publicPosts.value.filter(post => post.kind === 'LAMP')
  .map(({ id, signature }) => ({ id, label: signature || '匿名河灯' })))
const selectedProject = computed(() => projects.value.find(project => project.id === chosenProject.value))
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
  if (panel.value === 'login') panel.value = undefined
}
function syncStop() {
  stop.value = riverStop(location.hash)
  panel.value = location.hash === '#login' && !signedIn.value ? 'login' : undefined
}
function visit(id: RiverStop) {
  panel.value = undefined
  stop.value = id
  if (location.hash !== '#' + id) history.pushState(null, '', '#' + id)
}
function open(target: RiverTarget) {
  if (target.kind === 'station') {
    if (target.id !== stop.value) visit(target.id)
    chosenLantern.value = ''
    panel.value = target.id
  } else if (target.kind === 'peer') {
    peerId.value=target.id
    panel.value='peer'
  } else if (target.kind === 'project') {
    if (stop.value !== 'projects') visit('projects')
    chosenProject.value = target.id
    panel.value = 'project'
  } else {
    if (stop.value !== 'lantern') visit('lantern')
    chosenLantern.value = target.id
    panel.value = 'lantern'
  }
}
async function refreshPlaza() {
  try { publicPosts.value = (await api<Plaza>('/plaza')).posts }
  catch (problem) { failure.value = errorMessage(problem) }
}
async function updatePresence(gesture?:RiverPeer['gesture']) {
  if (gesture && selectedPeer.value?.simulated) {
    river.value?.perform(gesture,peerId.value)
    reportGesture(gesture==='HOP'?'和演示小猪一起跳了一下！':'演示小猪碰了碰你的鼻尖。')
    return
  }
  if (!signedIn.value || !userProfile.value?.plazaVisible || (document.hidden && !gesture)) return
  const location = river.value?.location()
  if (!location || (pinging && !gesture)) return
  const profile=userProfile.value, target=peerId.value
  if (!gesture) pinging=true
  try {
    const result=await post<{peers:RiverPeer[]}>('/plaza/enter',{
      ...location,...(gesture?{target,gesture}:{}),
    })
    if (signedIn.value && userProfile.value===profile) peers.value=result.peers
    if (gesture) {
      river.value?.perform(gesture,target)
      reportGesture(gesture==='HOP'?'一起跳了一下！':'小猪碰了碰鼻尖。')
    }
  } catch (problem) {
    if (gesture) failure.value=errorMessage(problem)
  } finally { if (!gesture) pinging=false }
}
function reportGesture(text:string) {
  if (window.matchMedia('(max-width:720px)').matches) {
    panel.value=undefined
    message.value=''
    river.value?.announce(text)
  } else message.value=text
}
function syncPrivacy(profile:Privacy) {
  userProfile.value=profile
  if (!profile.plazaVisible) peers.value=[]
  else void updatePresence()
}
function releasePost(kind: 'WISH' | 'LAMP', isPublic: boolean) {
  panel.value = undefined
  effect.value = { kind, isPublic }
}
onMounted(() => {
  presenceTimer=window.setInterval(()=>{
    riverDistance.value=river.value?.location()?.distance ?? riverDistance.value
    void updatePresence()
  },1900)
  window.addEventListener('hashchange', syncStop)
  syncStop()
  void run(async () => {
    projects.value = await api<Project[]>('/projects')
    void refreshPlaza()
    try { await enter() } catch (problem) {
      if (!(problem instanceof ApiError) || ![401,403].includes(problem.status)) throw problem
    }
  })
})
onUnmounted(() => {
  window.clearInterval(presenceTimer)
  window.removeEventListener('hashchange', syncStop)
  window.clearTimeout(mealTimer)
})
function leave() {
  return run(async () => {
    if (userProfile.value?.plazaVisible) await post('/plaza/leave')
    await post('/me/logout')
    signedIn.value = false
    userProfile.value = undefined
    peers.value=[]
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
        :aria-current="stop === item.id ? 'location' : undefined" @click.prevent="visit(item.id)">
        <span aria-hidden="true">{{ item.icon }}</span>{{ item.name }}
      </a>
      <button v-if="!signedIn" class="secondary" type="button" @click="panel = 'login'">登录</button>
    </nav>
    <div class="river-layout river-explore">
      <RiverHero ref="river" :stop="stop" :feeding="meal" :can-feed="canFeed" :projects="stars" :lanterns="lanterns" :peers="scenePeers"
        :effect="effect" @open="open" @feed="feed" />
      <main :class="{ 'river-sheet-open': panel }">
        <div v-if="!panel" class="river-guide">
          <strong>{{ currentStation.landmark }}</strong>
          <button type="button" @click="open({kind:'station', id:stop})">打开{{ currentStation.name }}</button>
          <button v-if="stop === 'home'" class="secondary" type="button" @click="open({kind:'station', id:'privacy'})">隐私与成长</button>
          <button v-if="stop === 'home'" class="secondary" type="button" @click="open({kind:'station', id:'receipts'})">票据与工单</button>
        </div>
        <div v-else class="river-sheet-heading">
          <button class="secondary" type="button" aria-label="关闭内容，回到河岸" @click="panel = undefined">回到河岸 ×</button>
        </div>
        <p v-if="failure" class="error" role="alert">{{ failure }}</p>
        <p v-if="message && panel" class="notice" role="status">{{ message }}</p>
        <div v-if="!panel" class="river-guide river-companions">
          <button class="secondary" type="button" @click="message=''; panel='nearby'">附近小猪</button>
        </div>
        <section v-if="panel === 'nearby'" class="card">
          <h2>附近小猪</h2>
          <p class="small muted">{{ nearbyPeers.length ? '点击昵称或场景中的小猪即可查看。' : '附近暂无可见的在线玩家。可以先和演示小猪互动。' }}</p>
          <ul class="clean star-list">
            <li v-for="peer in listedPeers" :key="peer.id"><button class="secondary" type="button"
              @click="open({kind:'peer',id:peer.id})">{{ peer.nickname }}{{ peer.simulated ? ' · 演示' : '' }}</button></li>
          </ul>
          <button v-if="signedIn && !userProfile?.plazaVisible" class="secondary" type="button"
            @click="open({kind:'station',id:'privacy'})">设置我的在线可见性</button>
          <a v-else-if="!signedIn" href="#login">登录后可与真实玩家见面</a>
        </section>
        <section v-if="panel === 'peer'" class="card">
          <template v-if="selectedPeer">
            <div class="row"><h2>{{ selectedPeer.nickname }}</h2><span v-if="selectedPeer.simulated" class="tag">演示小猪</span></div>
            <p>{{ pigStage(selectedPeer.points).name }} · {{ selectedPeer.points }} 点成长值</p>
            <div class="action">
              <button :disabled="!mayGreet" @click="updatePresence('NUDGE')">碰碰鼻尖</button>
              <button class="secondary" :disabled="!mayGreet" @click="updatePresence('HOP')">一起跳</button>
              <button class="secondary" @click="message=''; panel='nearby'">附近小猪</button>
            </div>
            <p v-if="!mayGreet" class="muted">两只小猪靠近且双方开启互动后可以打招呼。</p>
          </template>
          <p v-else>这只小猪已经走远了。</p>
        </section>
        <LocalLogin v-if="panel === 'login' && !signedIn" @entered="run(enter)" />
        <section v-if="panel === 'home'" id="home" class="card tint" aria-label="小猪家园">
          <div class="eyebrow">薄荷码头</div>
          <h2>小猪家园</h2>
          <p v-if="!pig" class="muted"><a href="#login">登录</a>后可领取饲料，喂养你的小猪。</p>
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
        <section v-if="panel === 'projects'" id="projects" aria-label="公益项目">
          <div class="card">
            <div class="eyebrow">萤火书岛</div>
            <h2>公益项目</h2>
            <label class="field">搜索公益项目<input v-model="projectFilter" type="search" @input="starPage = 0" placeholder="按项目名称或组织搜索"></label>
            <p v-if="highlighted.length === 0" class="muted">{{ busy ? '正在加载…' : '暂无符合条件的项目' }}</p>
            <ul class="clean star-list">
              <li v-for="item in stars" :key="item.id"><button type="button" class="secondary"
                @click="open({kind:'project',id:item.id})">✦ {{ item.label }}</button></li>
            </ul>
            <div v-if="starCount > 1" class="action">
              <button class="secondary" :disabled="starPage === 0" @click="starPage--">前一片星空</button>
              <button class="secondary" :disabled="starPage + 1 >= starCount" @click="starPage++">下一片星空</button>
            </div>
          </div>
        </section>
        <section v-if="panel === 'project' && selectedProject" aria-label="项目详情">
          <button class="secondary" @click="panel = 'projects'">返回星星搜索</button>
          <article v-for="project in [selectedProject]" :key="project.id" class="card">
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
      <section v-if="panel === 'merit-box'" id="merit-box" class="card tint">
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
      <section v-if="panel === 'timeline'" id="timeline" class="card" aria-label="捐赠记录">
        <div class="row"><h2>我的捐赠记录</h2><button v-if="signedIn" class="secondary" :disabled="busy" @click="run(refresh)">刷新</button></div>
        <p v-if="!signedIn"><a href="#login">登录后查看捐赠记录</a></p><p v-else-if="timeline.length === 0" class="muted">暂无已确认捐赠。</p>
        <ul v-else class="clean">
          <li v-for="record in timeline" :key="record.id" class="entry row">
            <div><strong>{{ record.title }}</strong><div class="small muted">{{ statusName(record.status) }} · {{ chinaDateTime(record.paidAt) }}</div></div>
            <div><span>净额 {{ money(record.netFen) }}</span> · <a :href="'/channel?handoff=' + record.handoffId">查看渠道记录</a></div>
          </li>
        </ul>
      </section>
      <Community :signed-in="signedIn" :panel="panel" :projects="projects" :timeline="timeline"
        :public-posts="publicPosts" :lantern-id="chosenLantern"
        @refresh-public="refreshPlaza" @released="releasePost" @open="id => open({kind:'station',id})"
        @open-lantern="id => open({kind:'lantern',id})" @privacy-changed="syncPrivacy" />
    </main>
    </div>
  </div>
</template>
