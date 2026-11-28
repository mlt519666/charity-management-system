<script setup lang="ts">
import RoleGuide from '../../shared/RoleGuide.vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ApiError, api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import type { Handoff, Pig, Plaza, PlazaPost, Privacy, Project, Receipt } from '../../shared/api'
import ProjectDisclosure from './ProjectDisclosure.vue'
import Community from './Community.vue'
import RiverHero from './RiverHero.vue'
import PigPortrait from './PigPortrait.vue'
import { outfitColors, outfitStyles, pigStage, riverStations, riverStop, type RiverDance, type SceneDance, type RiverPeer, type RiverStop, type RiverTarget, type Wardrobe } from './riverStations'
import './game.css'

const projects = ref<Project[]>([])
const timeline = ref<Receipt[]>([])
const overflowNotes = ref<{id:string;projectTitle:string;organization:string;refundFen:string;issuedAt:string}[]>([])
const pig = ref<Pig>()
const consentedProject = ref('')
const projectFilter = ref('')
const signedIn = ref(false)
const userProfile = ref<Privacy>()
const message = ref('')
const failure = ref('')
const busy = ref(false)
const stop = ref(riverStop(location.hash))
const panel = ref<RiverStop | 'project' | 'login' | 'peer' | 'nearby' | 'wardrobe'>()
const wardrobe=ref<Wardrobe>()
const outfitStyle=ref('cape')
const outfitColor=ref('mint')
const outfitChoice=computed(()=>outfitStyle.value+'-'+outfitColor.value)
const outfitOwned=computed(()=>wardrobe.value?.owned.includes(outfitChoice.value))
const river = ref<InstanceType<typeof RiverHero>>()
const peers = ref<RiverPeer[]>([])
type Contact = { id:string; nickname:string; username:string|null; added:boolean }
type Interaction = { id:number; nickname:string; gesture:string; occurredAt:string }
const contactQuery=ref('')
const contacts=ref<Contact[]>([])
const interactions=ref<Interaction[]>([])
const addedFriends=ref<string[]>([])

function searchContacts(){
  return run(async()=>{contacts.value=await post<Contact[]>('/plaza/contacts',{query:contactQuery.value})})
}
function addFriend(id:string){
  return run(async()=>{
    await post('/me/friends/'+id)
    addedFriends.value.push(id)
    message.value='已添加到好友'
  })
}
function loadInteractions(){
  return run(async()=>{interactions.value=await api<Interaction[]>('/me/interactions')})
}
const riverDistance=ref(4)
const closePeerIds=ref<string[]>([])
const peerId = ref('')
const nearbyPeers = computed(() => peers.value.filter(peer=>Math.abs(peer.distance-riverDistance.value)<=9))
const npcNames=['薄荷团团','晚星桃桃','松果糯糯','月光绒绒','溪石圆圆','云朵啵啵']
const npcReach=computed(()=>Math.max(0,Math.floor((riverDistance.value-7.3)/14)))
const demoPeers=computed<RiverPeer[]>(()=>Array.from({length:5},(_,index)=>{
  const i=Math.max(0,npcReach.value-2)+index
  const color=outfitColors[i%outfitColors.length]!
  return {id:'npc-'+i,nickname:npcNames[i%npcNames.length]!,points:26+i%6*36,distance:7.3+i*14,
    offset:i%2?5.35:8.45,interactive:true,simulated:true,outfit:i%3===1?'coat-'+color.id:i%3===2?'cape-'+color.id:''}
}))
const showDemo = computed(() => !nearbyPeers.value.length || (panel.value==='peer' && demoPeers.value.some(peer=>peer.id===peerId.value)))
const scenePeers = computed(() => showDemo.value ? [...peers.value,...demoPeers.value] : peers.value)
const listedPeers = computed(() => nearbyPeers.value.length ? nearbyPeers.value :
  [...demoPeers.value].sort((a,b)=>Math.abs(a.distance-riverDistance.value)-Math.abs(b.distance-riverDistance.value)).slice(0,3))
const selectedPeer = computed(() => scenePeers.value.find(peer=>peer.id===peerId.value))
const closeToPeer=computed(()=>closePeerIds.value.includes(peerId.value))
const mayGreet = computed(() => closeToPeer.value && Boolean(selectedPeer.value?.simulated ||
  (userProfile.value?.interactionAllowed && selectedPeer.value?.interactive)))
let presenceTimer:number|undefined
let locationTimer:number|undefined
let pinging=false
const dance = ref<SceneDance>()
const danceAllowed = computed(()=>signedIn.value && userProfile.value?.plazaVisible && userProfile.value?.interactionAllowed)
const inDance = computed(()=>Boolean(dance.value?.members.includes(dance.value.selfId)))
let audio:AudioContext|undefined
let danceTimer:number|undefined

function receiveDance(current?:RiverDance) {
  if (!current || !userProfile.value) return
  dance.value = {...current,selfId:userProfile.value.id,ends:performance.now()+current.remainingMs}
  window.clearTimeout(danceTimer)
  danceTimer = window.setTimeout(()=>{dance.value=undefined},current.remainingMs)
}

function playBeat(remaining:number) {
  const context=audio
  if (!context || context.state!=='running') return
  const end=context.currentTime+remaining/1000
  const phase=10-remaining/1000
  const first=Math.ceil(phase*2)
  for (let beat=first, start=context.currentTime+first/2-phase; start<end; beat++,start+=.5) {
    const note=context.createOscillator(), gain=context.createGain()
    note.type=beat%2===0?'sine':'triangle'
    note.frequency.setValueAtTime([130.81,164.81,196,220][beat%4]!,start)
    gain.gain.setValueAtTime(.001,start)
    gain.gain.exponentialRampToValueAtTime(.12,start+.025)
    gain.gain.exponentialRampToValueAtTime(.001,start+.24)
    note.connect(gain).connect(context.destination)
    note.start(start)
    note.stop(start+.25)
  }
}

function startDance() {
  if (!danceAllowed.value || inDance.value) return
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(()=>{})
  } catch { /* The scene works without audio when the browser lacks Web Audio. */ }
  return run(async()=>{
    const where=river.value?.location()
    if (!where) throw new Error('请先开启 3D 场景')
    await post('/plaza/enter',where)
    const current=await post<RiverDance>('/plaza/dance',{id:dance.value?.id})
    receiveDance(current)
    playBeat(current.remainingMs)
    panel.value=undefined
  })
}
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
  const [nextProjects, nextPig, nextTimeline, notes] = await Promise.all([
    api<Project[]>('/projects'), api<Pig>('/me/pig'), api<Receipt[]>('/me/timeline'),
    api<typeof overflowNotes.value>('/me/overflow-notes'),
  ])
  projects.value = nextProjects
  pig.value = nextPig
  timeline.value = nextTimeline
  overflowNotes.value = notes
}
async function enter() {
  userProfile.value = await api<Privacy>('/me/privacy')
  await refresh()
  wardrobe.value=await api<Wardrobe>('/me/pig/wardrobe')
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
  if(gesture && !river.value?.nearby(peerId.value))return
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
    const result=await post<{peers:RiverPeer[];dance?:RiverDance}>('/plaza/enter',{
      ...location,...(gesture?{target,gesture}:{}),
    })
    if (signedIn.value && userProfile.value===profile) {
      peers.value=result.peers
      if (result.dance) receiveDance(result.dance)
    }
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
  if (!profile.plazaVisible || !profile.interactionAllowed) dance.value=undefined
  if (!profile.plazaVisible) peers.value=[]
  else void updatePresence()
}
function releasePost(kind: 'WISH' | 'LAMP', isPublic: boolean) {
  panel.value = undefined
  effect.value = { kind, isPublic }
}
onMounted(() => {
  locationTimer=window.setInterval(()=>{
    riverDistance.value=river.value?.location()?.distance ?? riverDistance.value
    closePeerIds.value=scenePeers.value.filter(peer=>river.value?.nearby(peer.id)).map(peer=>peer.id)
  },150)
  presenceTimer=window.setInterval(()=>void updatePresence(),1900)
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
  window.clearInterval(locationTimer)
  window.removeEventListener('hashchange', syncStop)
  window.clearTimeout(mealTimer)
  window.clearTimeout(danceTimer)
  void audio?.close()
})
function leave() {
  return run(async () => {
    if (userProfile.value?.plazaVisible) await post('/plaza/leave')
    await post('/me/logout')
    location.assign('/?identity=user')
    signedIn.value = false
    contacts.value=[]
    interactions.value=[]
    addedFriends.value=[]
    userProfile.value = undefined
    peers.value=[]
    wardrobe.value=undefined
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
    if(wardrobe.value)wardrobe.value={...wardrobe.value,available:Math.max(0,Math.floor(result.points/100)-wardrobe.value.owned.length)}
    meal.value = { delta: result.points - previous.points, promoted: pigStage(result.points).name !== pigStage(previous.points).name }
    message.value = ''
    feeding.value = true
    mealTimer = window.setTimeout(() => { feeding.value = false }, 2650)
  })
}
function changeOutfit(action:'WEAR'|'REDEEM',outfit:string) {
  return run(async()=>{
    wardrobe.value=await post<Wardrobe>('/me/pig/wardrobe',{action,outfit})
    message.value=action==='REDEEM'?'已兑换并换穿新服装。':outfit?'已换穿这套服装。':'已恢复粉皮造型。'
  })
}
function progress(project: Project): number {
  return Math.min(100, Number(BigInt(project.netFen) * 100n / BigInt(project.targetFen)))
}
</script>

<template>
  <div class="shell game-shell">
    <header>
      <a class="brand game-brand" href="/"><span aria-hidden="true">✦</span>LINK公益</a>
      <nav aria-label="后台入口"><RoleGuide v-if="signedIn" role="user" /><a :href="orgUrl">组织方</a><a :href="adminUrl">平台后台</a></nav>
    </header>
    <nav class="river-map" aria-label="沿河站点">
      <a v-for="item in riverStations" :key="item.id" :href="'#' + item.id"
        :aria-current="stop === item.id ? 'location' : undefined" @click.prevent="visit(item.id)">
        <span aria-hidden="true">{{ item.icon }}</span>{{ item.name }}
      </a>
      <button v-if="!signedIn" class="secondary" type="button" @click="panel = 'login'">登录</button>
    </nav>
    <div class="river-layout river-explore">
      <RiverHero ref="river" :stop="stop" :feeding="meal" :can-feed="canFeed" :projects="stars" :lanterns="lanterns" :peers="scenePeers" :outfit="wardrobe?.worn"
        :effect="effect" :dance="dance" @open="open" @feed="feed" />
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
          <button v-if="danceAllowed" class="secondary" type="button" :disabled="busy || inDance" @click="startDance">
            {{ inDance?'正在共舞':dance?'加入'+dance.nickname+'的共舞':'发起共舞' }}
          </button>
        </div>
        <section v-if="panel === 'nearby'" class="card">
          <h2>附近小猪</h2>
          <template v-if="signedIn">
            <form class="action" @submit.prevent="searchContacts">
              <label>搜索公开用户<input v-model.trim="contactQuery" required maxlength="40" placeholder="用户 ID 或用户名"></label>
              <button :disabled="busy">搜索</button>
            </form>
            <ul class="clean"><li v-for="contact in contacts" :key="contact.id">
              <strong>{{ contact.nickname }}</strong> <small>{{ contact.username }}</small>
              <button class="secondary" :disabled="busy || contact.added || addedFriends.includes(contact.id)" @click="addFriend(contact.id)">{{contact.added || addedFriends.includes(contact.id)?'已添加':'添加好友'}}</button>
            </li></ul>
            <button class="secondary" :disabled="busy" @click="loadInteractions">查看互动日志</button>
            <ul class="clean"><li v-for="item in interactions" :key="item.id">{{ item.nickname }} · {{ item.gesture==='NUDGE'?'碰碰鼻尖':'一起跳' }} · {{ chinaDateTime(item.occurredAt) }}</li></ul>
          </template>
          <p class="small muted">{{ nearbyPeers.length ? '点击昵称或场景中的小猪即可查看。' : '附近暂无可见的在线玩家。可以先和演示小猪互动。' }}</p>
          <ul class="clean star-list">
            <li v-for="peer in listedPeers" :key="peer.id"><button class="secondary" type="button"
              @click="open({kind:'peer',id:peer.id})">{{ peer.nickname }}{{ peer.simulated ? ' · 演示' : '' }}{{ closePeerIds.includes(peer.id) ? ' · 可互动' : '' }}</button></li>
          </ul>
          <button v-if="signedIn && !userProfile?.plazaVisible" class="secondary" type="button"
            @click="open({kind:'station',id:'privacy'})">设置我的在线可见性</button>
          <a v-else-if="!signedIn" href="#login">登录后可与真实玩家见面</a>
        </section>
        <section v-if="panel === 'peer'" class="card">
          <template v-if="selectedPeer">
            <div class="pig-profile-header">
              <div><h2>{{ selectedPeer.nickname }}</h2><span v-if="selectedPeer.simulated" class="tag">演示小猪</span>
                <p>{{ pigStage(selectedPeer.points).name }} · {{ selectedPeer.points }} 点成长值</p></div>
              <PigPortrait :outfit="selectedPeer.outfit" />
            </div>
            <div class="action">
              <template v-if="mayGreet">
                <button @click="updatePresence('NUDGE')">碰碰鼻尖</button>
                <button class="secondary" @click="updatePresence('HOP')">一起跳</button>
              </template>
              <button class="secondary" @click="message=''; panel='nearby'">附近小猪</button>
              <button v-if="signedIn && !selectedPeer.simulated" class="secondary" :disabled="busy || addedFriends.includes(selectedPeer.id)" @click="addFriend(selectedPeer.id)">{{addedFriends.includes(selectedPeer.id)?'已添加':'添加好友'}}</button>
            </div>
            <p v-if="!closeToPeer" class="muted">沿河走近这只小猪，就能打招呼。</p>
            <p v-else-if="!mayGreet" class="muted">双方开启互动后可以打招呼。</p>
          </template>
          <p v-else>这只小猪已经走远了。</p>
        </section>
        <section v-if="panel === 'wardrobe'" class="card">
          <div class="pig-profile-header"><div><h2>小猪衣柜</h2><p>每累计 100 点可兑换一套，成长值保留。</p></div>
            <PigPortrait :outfit="outfitChoice" /></div>
          <p v-if="!signedIn"><a href="#login">登录后可兑换和换穿</a></p>
          <p v-else-if="wardrobe" class="tag">可兑换 {{ wardrobe.available }} 套 · 已有 {{ wardrobe.owned.length }} 套</p>
          <div class="wardrobe-choice">
            <label class="field">款式<select v-model="outfitStyle"><option v-for="item in outfitStyles" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
            <label class="field">颜色<select v-model="outfitColor"><option v-for="item in outfitColors" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
          </div>
          <p class="small muted">肖像为试穿预览。每套配同色系绒帽。</p>
          <div v-if="wardrobe" class="action">
            <button v-if="outfitOwned" :disabled="busy || wardrobe.worn===outfitChoice" @click="changeOutfit('WEAR',outfitChoice)">{{ wardrobe.worn===outfitChoice?'正在穿':'换穿这套' }}</button>
            <button v-else :disabled="busy || !wardrobe.available || !wardrobe.catalog.includes(outfitChoice)" @click="changeOutfit('REDEEM',outfitChoice)">兑换并穿上</button>
            <button v-if="wardrobe.worn" class="secondary" :disabled="busy" @click="changeOutfit('WEAR','')">恢复粉皮</button>
          </div>
        </section>
        <a v-if="panel === 'login' && !signedIn" class="card" href="/?identity=user">返回三端登录</a>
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
            <button class="secondary" :disabled="!canFeed" @click="feed">{{ feeding ? '小猪进食中…' : '喂养小猪' }}</button>
            <button class="secondary" @click="message='';panel='wardrobe'">小猪衣柜</button></div>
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
            <template v-else-if="signedIn">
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
        <template v-if="signedIn">
          <label class="check small"><input :checked="consentedProject === meritBox.id" type="checkbox" @change="consentedProject = consentedProject === meritBox.id ? '' : meritBox.id"> 同意将本次模拟捐赠同步至我的记录</label>
          <button :disabled="busy || consentedProject !== meritBox.id || !meritBox.donationOpen" @click="startDonation(meritBox)">前往模拟爱心箱</button>
        </template>
        <a v-else-if="!signedIn" href="#login">登录后体验爱心箱</a>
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
        <article v-for="note in overflowNotes" :key="note.id" class="entry">
          <h3>感谢信 · {{ note.projectTitle }}</h3>
          <p>谢谢你的支持！项目已达到募集目标，本次已退回超募部分 {{ money(note.refundFen) }}。</p>
          <p class="small muted">{{ note.organization }} · {{ chinaDateTime(note.issuedAt) }}</p>
        </article>
      </section>
      <Community :signed-in="signedIn" :panel="panel" :projects="projects" :timeline="timeline"
        :public-posts="publicPosts" :lantern-id="chosenLantern"
        @refresh-public="refreshPlaza" @released="releasePost" @open="id => open({kind:'station',id})"
        @open-lantern="id => open({kind:'lantern',id})" @privacy-changed="syncPrivacy" />
    </main>
    </div>
  </div>
</template>
