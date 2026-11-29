<script setup lang="ts">
import RoleGuide from '../../shared/RoleGuide.vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { API, ApiError, api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import { portalUrl, signOut } from '../../shared/sessionGate'
import type { Handoff, Pig, Plaza, PlazaPost, Privacy, Project, Receipt } from '../../shared/api'
import ProjectDisclosure from './ProjectDisclosure.vue'
import Community from './Community.vue'
import RiverHero from './RiverHero.vue'
import PigPortrait from './PigPortrait.vue'
import PigNumber from './PigNumber.vue'
import StageMusicArchive from './StageMusicArchive.vue'
import { playDanceTrack, stageTrack } from './riverDanceAudio'
import type { FundraisingShow } from './riverStations'
import { outfitColors, outfitStyles, pigStage, riverStations, riverStop, seatName, seatsPerSection, stageActs,
  type RiverDance, type SceneDance, type RiverPeer, type RiverStop, type RiverTarget, type StageAct, type StagePerformer, type Wardrobe } from './riverStations'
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
type Audience={occupied:number[];seat:number|null;reward:number|null;capacity:number;performers:StagePerformer[];performerSlot:number|null}
const shows=ref<FundraisingShow[]>([])
const clock=ref(Date.now())
const showId=ref(location.hash==='#stage' ? new URLSearchParams(location.search).get('show')??'' : '')
const audience=ref<Audience>()
const section=ref(0)
const stageCloseup=ref(false)
const releasedSeats=ref(new Set<string>())
const selectedAct=ref<StageAct>('DANCE')
const sectionCount=computed(()=>Math.max(1,Math.ceil((audience.value?.capacity??seatsPerSection)/seatsPerSection)))
const occupiedSeats=computed(()=>new Set(audience.value?.occupied??[]))
const ownPerformance=computed(()=>audience.value?.performers?.find(person=>person.slot===audience.value?.performerSlot))
const showBusy=ref(false)
const showError=ref('')
const rewardDialog=ref<HTMLDialogElement>()
const reward=ref<number>()
const music=ref(false)
const archiveOpen=ref(false)
const archiveId=ref('')
const replayPlayer=ref<InstanceType<typeof StageMusicArchive>>()
let archiveAutoRequested=''
let concertAudio:AudioContext|undefined
let stopConcert:(()=>void)|undefined
let recordedTrack:{id:string;audio:HTMLAudioElement;starting:boolean}|undefined
let nextMusic=0
let stagePolling=false
const offeredRewards=new Set<string>()
const featuredShow=computed(()=>shows.value.filter(show=>show.open && Date.parse(show.endsAt)>clock.value)
  .sort((first,second)=>Date.parse(first.startsAt)-Date.parse(second.startsAt))[0])
const show=computed(()=>showId.value?shows.value.find(item=>item.id===showId.value):featuredShow.value)
const sceneSeat=computed(()=>show.value && !releasedSeats.value.has(show.value.id)?audience.value?.seat??undefined:undefined)
const showStarted=computed(()=>Boolean(show.value && Date.parse(show.value.startsAt)<=clock.value))
const showEnded=computed(()=>Boolean(show.value && Date.parse(show.value.endsAt)<=clock.value))
const showStatus=computed(()=>showEnded.value?'演出已结束':showStarted.value?'正在演出':'即将开演')
const featuredStatus=computed(()=>featuredShow.value && Date.parse(featuredShow.value.startsAt)<=clock.value?'正在演出':'即将开演')
const showRemaining=computed(()=>show.value ? Math.max(0, Math.ceil(
  ((showStarted.value?Date.parse(show.value.endsAt):Date.parse(show.value.startsAt))-clock.value)/1000)) : 0)
const showElapsed=computed(()=>Math.max(0,clock.value-Date.parse(show.value?.startsAt??'')))
const actIndex=computed(()=>Math.min(2,Math.floor(showElapsed.value/60000)))
const showPhase=computed(()=>'小猪'+stageActs[actIndex.value]?.name)
const musicTrack=computed(()=>show.value?stageTrack(show.value.id,actIndex.value):undefined)
watch(()=>show.value?.id,()=>{
  stopMusic()
  recordedTrack=undefined
  audience.value=undefined
  section.value=0
  stageCloseup.value=false
  showError.value=''
  nextMusic=0
})
function setAudience(value:Audience) {
  if(value.seat===null) stageCloseup.value=false
  if(value.seat!==null && audience.value?.seat!==value.seat)
    section.value=Math.floor(value.seat/seatsPerSection)
  section.value=Math.min(section.value,Math.max(0,Math.ceil((value.capacity??seatsPerSection)/seatsPerSection)-1))
  const current=value.performers?.find(person=>person.slot===value.performerSlot)
  if(current && ownPerformance.value?.act!==current.act) selectedAct.value=current.act
  audience.value=value
}
function selectSection(page:number) {
  section.value=page
  river.value?.viewSection(page)
}
watch([showEnded,audience,showBusy,stop],()=>{
  const id=show.value?.id
  if (stop.value!=='stage' || !id || !showEnded.value || !audience.value || audience.value.seat===null
    || audience.value.reward!==null || showBusy.value || offeredRewards.has(id)) return
  offeredRewards.add(id)
  void actOnShow('reward')
})
watch(stop,current=>{
  if(current!=='stage') { music.value=false; stageCloseup.value=false; closeArchive(); archiveAutoRequested=''; stopMusic() }
  else void syncShows()
})
watch(panel,current=>{ if(current!=='stage') closeArchive() })
const musicUrl=(id:string)=>API+'/stage/shows/'+encodeURIComponent(id)+'/music'
function closeArchive() {
  replayPlayer.value?.pause()
  archiveOpen.value=false
}
function pauseLiveMusic() {
  music.value=false
  stopMusic()
}
function openArchive(id?:string) {
  archiveOpen.value=true
  archiveId.value=id??''
}
async function syncShows() {
  if(stagePolling || document.hidden) return
  stagePolling=true
  try {
    shows.value=await api<FundraisingShow[]>('/stage/shows')
    if(stop.value==='stage' && !showId.value) showId.value=featuredShow.value?.id??''
    if(panel.value==='stage' && showId.value && !show.value && archiveAutoRequested!==showId.value) {
      archiveAutoRequested=showId.value
      openArchive(showId.value)
    }
    const id=show.value?.id
    if (stop.value==='stage' && signedIn.value && id && !showBusy.value) {
      const result=await api<Audience>('/stage/shows/'+id+'/audience')
      if(show.value?.id===id && !showBusy.value) setAudience(result)
    }
  } catch(error) {
    if(stop.value==='stage' && !showBusy.value) showError.value=errorMessage(error)
  } finally { stagePolling=false }
}
async function actOnShow(action:'seat'|'leave'|'reward'|'perform'|'backstage',input?:{seat:number}|{act:StageAct}) {
  const id=show.value?.id
  if (!id || !signedIn.value || showBusy.value) return
  showBusy.value=true
  showError.value=''
  try {
    const result=await post<{points:number}>('/stage/shows/'+id+'/'+action,input)
    const status=await api<Audience>('/stage/shows/'+id+'/audience')
    if(show.value?.id!==id) return
    setAudience(status)
    if(action==='reward') {
      reward.value=result.points
      rewardDialog.value?.showModal()
      pig.value=await api<Pig>('/me/pig')
    }
  } catch(error) {
    showError.value=errorMessage(error)
  } finally { showBusy.value=false }
}
async function toggleConcert() {
  if(music.value) {
    music.value=false
    stopMusic()
    return
  }
  replayPlayer.value?.pause()
  try {
    const current=show.value
    if(current?.musicTitle) {
      const track=recording(current.id)
      track.starting=true
      track.audio.muted=!showStarted.value
      try {
        if(showStarted.value) alignRecording(track.audio)
        await track.audio.play()
        if(!showStarted.value) track.audio.pause()
      } finally { track.starting=false }
    } else {
      concertAudio??=new AudioContext()
      await concertAudio.resume()
    }
    music.value=true
    nextMusic=0
    concertTick()
  } catch { showError.value='浏览器未能播放音乐，请重试。' }
}
function recording(id:string) {
  if(recordedTrack?.id===id)return recordedTrack
  recordedTrack?.audio.pause()
  const audio=new Audio(musicUrl(id))
  audio.loop=true
  audio.preload='metadata'
  return recordedTrack={id,audio,starting:false}
}
function alignRecording(audio:HTMLAudioElement) {
  if(!Number.isFinite(audio.duration) || audio.duration<=0)return
  const target=showElapsed.value/1000%audio.duration
  const drift=Math.abs(target-audio.currentTime)
  if(Math.min(drift,audio.duration-drift)>.5)audio.currentTime=target
}
function stopMusic() {
  recordedTrack?.audio.pause()
  stopConcert?.()
  stopConcert=undefined
  nextMusic=0
}
function concertTick() {
  if (!music.value || document.hidden || !showStarted.value || showEnded.value) {
    if(!recordedTrack?.starting)stopMusic()
    return
  }
  if(show.value?.musicTitle) {
    const track=recording(show.value.id)
    alignRecording(track.audio)
    track.audio.muted=false
    if(track.audio.paused && !track.starting) {
      track.starting=true
      void track.audio.play().catch(()=>{
        if(track!==recordedTrack || document.hidden)return
        music.value=false
        showError.value='无法播放此曲目，请重新点击开启演出音乐。'
      }).finally(()=>{track.starting=false})
    }
    return
  }
  if(!concertAudio)return
  if(clock.value<nextMusic) return
  stopConcert?.()
  const ms=Math.min(16_000,showRemaining.value*1000,60000-showElapsed.value%60000)
  if(ms<=0)return
  stopConcert=playDanceTrack(concertAudio,showElapsed.value%60000+ms,ms,musicTrack.value)
  nextMusic=clock.value+ms
}
const peers = ref<RiverPeer[]>([])
type Contact = { id:string; pigNumber:string; nickname:string; username:string|null; added:boolean }
type Interaction = { id:number; nickname:string; gesture:string; occurredAt:string }
const inviteLabels = {PENDING:'等待回应',ACCEPTED:'对方已接受',DECLINED:'对方已婉拒',EXPIRED:'邀请已超时',WITHDRAWN:'邀请已撤回'}
type Friend = { id:string; pigNumber:string; nickname:string; online:boolean; nearby:boolean; canInvite:boolean
  inviteId:string|null; inviteState:keyof typeof inviteLabels|null }
type DanceInvite = { id:string; senderId:string; recipientId:string; nickname:string }
const contactQuery=ref('')
const contacts=ref<Contact[]>([])
const searched=ref(false)
const interactions=ref<Interaction[]>([])
const friends=ref<Friend[]>([])
const invitations=ref<DanceInvite[]>([])
const socialTab=ref<'nearby'|'friends'|'history'>('nearby')
const incomingInvite=computed(()=>invitations.value.find(item=>item.recipientId===userProfile.value?.id))
const friendIds=computed(()=>new Set(friends.value.map(friend=>friend.id)))

let friendsRequest=0
let friendsPolling=false
async function loadFriends() {
  const request=++friendsRequest
  const rows=await api<Friend[]>('/me/friends')
  if (request===friendsRequest) friends.value=rows
}
function openSocial(tab:typeof socialTab.value='nearby') {
  message.value=''
  panel.value='nearby'
  socialTab.value=tab
  if (tab==='friends') return run(loadFriends)
  if (tab==='history') return run(async()=>{interactions.value=await api<Interaction[]>('/me/interactions')})
}

function searchContacts(){
  return run(async()=>{
    contacts.value=await post<Contact[]>('/plaza/contacts',{query:contactQuery.value})
    searched.value=true
  })
}
function addFriend(id:string){
  return run(async()=>{
    await post('/me/friends/'+id)
    await loadFriends()
    message.value='已添加到好友'
  })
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
const danceSeconds = ref(0)
const danceAllowed = computed(()=>signedIn.value && userProfile.value?.plazaVisible && userProfile.value?.interactionAllowed)
const inDance = computed(()=>Boolean(dance.value?.members.includes(dance.value.selfId)))
let audio:AudioContext|undefined
let danceTimer:number|undefined
let stopDanceTrack:(()=>void)|undefined

function clearDance() {
  dance.value=undefined
  danceSeconds.value=0
  stopDanceTrack?.()
  stopDanceTrack=undefined
  window.clearTimeout(danceTimer)
}

function receiveDance(current?:RiverDance) {
  if (!current || !userProfile.value) return
  const now=performance.now()
  const nextEnd=now+current.remainingMs
  const ends=dance.value?.id===current.id ? Math.min(dance.value.ends,nextEnd) : nextEnd
  const remaining=Math.max(0,ends-now)
  if (!remaining) { clearDance(); return }
  dance.value = {...current,selfId:userProfile.value.id,ends}
  danceSeconds.value=Math.ceil(remaining/1000)
  window.clearTimeout(danceTimer)
  danceTimer = window.setTimeout(clearDance,remaining)
  startSound()
}

function unlockAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume().then(startSound).catch(()=>{})
  } catch { /* The scene works without audio when the browser lacks Web Audio. */ }
}
function startSound() {
  if (!audio || audio.state!=='running' || !dance.value || !inDance.value || stopDanceTrack) return
  const remaining=dance.value.ends-performance.now()
  if (remaining>0) stopDanceTrack=playDanceTrack(audio,dance.value.durationMs,remaining)
}
function startDance() {
  if (!danceAllowed.value || inDance.value || busy.value) return
  unlockAudio()
  return run(async()=>{
    const where=river.value?.location()
    if (!where) throw new Error('请先开启 3D 场景')
    await post('/plaza/enter',where)
    const current=await post<RiverDance>('/plaza/dance',{id:dance.value?.id})
    receiveDance(current)
    panel.value=undefined
  })
}
function inviteFriend(friend:Friend) {
  unlockAudio()
  return run(async()=>{
    await post<DanceInvite>('/plaza/dance-invitations',{friendId:friend.id})
    await loadFriends()
  })
}
function withdrawInvite(friend:Friend) {
  if (!friend.inviteId) return
  return run(async()=>{
    await post('/plaza/dance-invitations/'+friend.inviteId+'/withdraw')
    await loadFriends()
  })
}
function replyInvite(invite:DanceInvite,accept:boolean) {
  if (accept) unlockAudio()
  return run(async()=>{
    await post('/plaza/dance-invitations/'+invite.id+'/respond',{accept})
    invitations.value=invitations.value.filter(item=>item.id!==invite.id)
    if (accept) panel.value=undefined
    await updatePresence()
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
const orgUrl = portalUrl('org')
const adminUrl = portalUrl('admin')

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
  const [nextWardrobe,nextFriends]=await Promise.all([api<Wardrobe>('/me/pig/wardrobe'),api<Friend[]>('/me/friends')])
  wardrobe.value=nextWardrobe
  friends.value=nextFriends
  signedIn.value = true
  if (panel.value === 'login') panel.value = undefined
}
function syncStop() {
  stop.value = riverStop(location.hash)
  panel.value = stop.value==='stage'?'stage':location.hash === '#login' && !signedIn.value ? 'login' : undefined
}
function visit(id: RiverStop) {
  if(stop.value==='stage' && id!=='stage' && ownPerformance.value) void actOnShow('backstage')
  panel.value = id==='stage'?'stage':undefined
  if(id==='stage' && stop.value!=='stage') showId.value=featuredShow.value?.id??''
  stop.value = id
  if (location.hash !== '#' + id) history.pushState(null, '', '#' + id)
}
function open(target: RiverTarget) {
  if(target.kind==='bridge') return
  if (target.kind === 'station') {
    if (target.id !== stop.value) visit(target.id)
    chosenLantern.value = ''
    panel.value = target.id
  } else if (target.kind === 'seat') {
    if(stop.value!=='stage') visit('stage')
    panel.value='stage'
    if(show.value?.open && !showEnded.value && audience.value && audience.value.seat===null)
      void actOnShow('seat',{seat:Number(target.id)})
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
  if (!location || location.offset<3.9 || (pinging && !gesture)) return
  const profile=userProfile.value, target=peerId.value
  if (!gesture) pinging=true
  try {
    const result=await post<{peers:RiverPeer[];dance?:RiverDance;gestureDelayMs?:number;invitations?:DanceInvite[]}>('/plaza/enter',{
      distance:location.distance,offset:location.offset,...(gesture?{target,gesture}:{}),
    })
    if (signedIn.value && userProfile.value===profile) {
      peers.value=result.peers
      invitations.value=result.invitations ?? []
      if (result.dance) receiveDance(result.dance)
      else if (dance.value && !inDance.value) clearDance()
    }
    if (gesture) {
      river.value?.perform(gesture,target,result.gestureDelayMs)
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
  if (!profile.plazaVisible || !profile.interactionAllowed) {
    clearDance()
    invitations.value=[]
  }
  if (!profile.plazaVisible) peers.value=[]
  else void updatePresence()
}
function releasePost(kind: 'WISH' | 'LAMP', isPublic: boolean) {
  panel.value = undefined
  effect.value = { kind, isPublic }
}
onMounted(() => {
  locationTimer=window.setInterval(()=>{
    clock.value=Date.now()
    concertTick()
    if (dance.value) danceSeconds.value=Math.max(0,Math.ceil((dance.value.ends-performance.now())/1000))
    riverDistance.value=river.value?.location()?.distance ?? riverDistance.value
    closePeerIds.value=scenePeers.value.filter(peer=>river.value?.nearby(peer.id)).map(peer=>peer.id)
  },150)
  presenceTimer=window.setInterval(()=>{
    void syncShows()
    void updatePresence()
    if (signedIn.value && panel.value==='nearby' && socialTab.value==='friends' && !busy.value && !friendsPolling) {
      friendsPolling=true
      void loadFriends().catch(()=>{}).finally(()=>{friendsPolling=false})
    }
  },1900)
  window.addEventListener('hashchange', syncStop)
  syncStop()
  void syncShows()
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
  clearDance()
  stopMusic()
  void concertAudio?.close()
  void audio?.close()
})
function leave() {
  return run(async () => {
    if (userProfile.value?.plazaVisible) await post('/plaza/leave')
    await signOut()
    signedIn.value = false
    audience.value=undefined
    offeredRewards.clear()
    contacts.value=[]
    interactions.value=[]
    friends.value=[]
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
function startDonation(project: Pick<Project,'id'>, fromStage=false) {
  return run(async () => {
    const { consentId } = await post<{ consentId: string }>('/me/consents')
    const handoff = await post<Handoff>('/projects/' + project.id + '/channel-handoffs',
      { consentId }, crypto.randomUUID())
    if(fromStage) sessionStorage.setItem('stage-handoff:'+handoff.handoffId,project.id)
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
      <nav class="portal-actions" aria-label="后台入口"><RoleGuide v-if="signedIn" role="user" /><a class="portal-link" :href="orgUrl">组织方</a><a class="portal-link" :href="adminUrl">平台后台</a></nav>
    </header>
    <nav class="river-map" aria-label="沿河站点">
      <a v-for="item in riverStations" :key="item.id" :href="'#' + item.id"
        :aria-current="stop === item.id ? 'location' : undefined"
        :class="{'river-stage-link':item.id==='stage' && featuredShow}" @click.prevent="visit(item.id)">
        <span aria-hidden="true">{{ item.icon }}</span>{{ item.name }}
        <small v-if="item.id==='stage' && featuredShow">{{ featuredStatus }}</small>
      </a>
      <button v-if="!signedIn" class="secondary" type="button" @click="panel = 'login'">登录</button>
    </nav>
    <div class="river-layout river-explore">
      <RiverHero ref="river" :stop="stop" :feeding="meal" :can-feed="canFeed" :projects="stars" :lanterns="lanterns" :peers="scenePeers" :outfit="wardrobe?.worn"
        :effect="effect" :dance="stop==='stage'?undefined:dance" :show="show" :seats="audience?.occupied" :seat="sceneSeat"
        :section="section" :closeup="stageCloseup" :cast="audience?.performers"
        :performer-slot="audience?.performerSlot??undefined" @open="open" @feed="feed">
        <div v-if="inDance" class="river-dance-status">
          <span>正在共舞</span><strong role="timer" aria-label="共舞剩余时间">{{ danceSeconds }} 秒</strong>
        </div>
        <div v-else-if="incomingInvite" class="river-invite" role="group" aria-label="共舞邀请">
          <div><strong>{{ incomingInvite.nickname }}</strong><span>邀请你一起共舞</span></div>
          <div class="river-invite-actions">
            <button :disabled="busy" type="button" @click="replyInvite(incomingInvite,true)">接受</button>
            <button :disabled="busy" class="secondary" type="button" @click="replyInvite(incomingInvite,false)">婉拒</button>
          </div>
        </div>
      </RiverHero>
      <main :class="{ 'river-sheet-open': panel, 'river-stage-panel':panel==='stage' }">
        <div v-if="!panel" class="river-guide">
          <strong>{{ currentStation.landmark }}</strong>
          <button type="button" @click="open({kind:'station', id:stop})">打开{{ currentStation.name }}</button>
          <button v-if="stop === 'home'" class="secondary" type="button" @click="open({kind:'station', id:'privacy'})">隐私与成长</button>
          <button v-if="stop === 'home'" class="secondary" type="button" @click="open({kind:'station', id:'receipts'})">票据与工单</button>
        </div>
        <div v-else-if="panel !== 'nearby' && panel!=='stage'" class="river-sheet-heading">
          <button class="secondary" type="button" aria-label="关闭内容，回到河岸" @click="panel = undefined">回到河岸 ×</button>
        </div>
        <p v-if="failure" class="error" role="alert">{{ failure }}</p>
        <p v-if="message && panel" class="notice" role="status">{{ message }}</p>
        <div v-if="!panel" class="river-guide river-companions">
          <button class="secondary" type="button" @click="openSocial()">附近小猪</button>
          <button v-if="danceAllowed && !inDance" class="secondary" type="button" :disabled="busy" @click="startDance">
            {{ dance?'加入'+dance.nickname+'的共舞':'发起共舞' }}
          </button>
        </div>
        <section v-if="panel==='stage'" class="card stage-program" aria-labelledby="stage-title">
          <div class="stage-heading">
            <h2 id="stage-title">星河大舞台</h2>
            <button type="button" class="secondary" @click="panel=undefined">收起节目单</button>
          </div>
          <p class="small muted">点桥面或用方向键沿桥往返。可以点场景里的椅子，也可以在节目单选座。</p>
          <button type="button" class="secondary" :aria-expanded="archiveOpen" aria-controls="stage-music-archive"
            @click="archiveOpen?closeArchive():openArchive()">{{archiveOpen?'收起往期配乐':'往期配乐'}}</button>
          <StageMusicArchive v-if="archiveOpen" ref="replayPlayer" class="stage-program-archive"
            :requested-id="archiveId" @play="pauseLiveMusic" />
          <label v-if="shows.length>1 || (shows.length && !show)" class="field">选择场次
            <select v-model="showId"><option v-if="!show" :value="showId" disabled>请选择场次</option><option v-for="entry in shows" :key="entry.id" :value="entry.id">{{entry.title}} · {{chinaDateTime(entry.startsAt)}}</option></select>
          </label>
          <p v-if="!show" class="muted">暂无演出。获批的项目公开募捐后会安排演出。</p>
          <template v-else>
            <h3>{{show.title}}</h3>
            <p>{{showStatus}}<template v-if="!showEnded"> · {{showStarted?showPhase+'，剩余':'距离开演'}} {{showRemaining}} 秒</template></p>
            <p v-if="showStarted && !showEnded && musicTrack" class="small muted">演出曲目 {{show.musicTitle||musicTrack.name}}</p>
            <a v-if="showEnded && show.musicTitle" :href="'/?listen='+encodeURIComponent(show.id)">试听本场配乐 · {{show.musicTitle}}</a>
            <p v-if="showError" class="error" role="alert">{{showError}}</p>
            <a v-if="!signedIn" href="/?identity=user">登录后入座并领取成长值</a>
            <template v-else-if="audience">
              <template v-if="!showEnded">
                <p v-if="audience.seat!==null" class="notice">已入座 · {{seatName(audience.seat)}}</p>
                <p v-else-if="ownPerformance" class="notice">已上台 · {{stageActs.find(act=>act.id===ownPerformance?.act)?.name}}</p>
                <template v-else-if="show.open">
                  <div class="stage-seat-pages" aria-label="观众区">
                    <button class="secondary" type="button" :disabled="section===0" @click="selectSection(section-1)">上一组</button>
                    <span>第 {{section+1}} / {{sectionCount}} 组</span>
                    <button class="secondary" type="button" :disabled="section+1>=sectionCount" @click="selectSection(section+1)">下一组</button>
                  </div>
                  <div class="stage-seats" role="group" aria-label="选择观众席">
                    <button v-for="index in seatsPerSection" :key="index" type="button" class="secondary"
                      :title="occupiedSeats.has(section*seatsPerSection+index-1)?'已占用':'可入座'"
                      :disabled="showBusy || occupiedSeats.has(section*seatsPerSection+index-1)"
                      @click="actOnShow('seat',{seat:section*seatsPerSection+index-1})">{{seatName(section*seatsPerSection+index-1)}}</button>
                  </div>
                </template>
                <div v-if="show.open && audience.seat===null" class="stage-cast">
                  <label class="field">表演项目
                    <select v-model="selectedAct"><option v-for="act in stageActs" :key="act.id" :value="act.id">{{act.name}}</option></select>
                  </label>
                  <button type="button" :disabled="showBusy || (!ownPerformance && (audience.performers?.length??0)>=3)"
                    @click="actOnShow('perform',{act:selectedAct})">{{ownPerformance?'更换表演':'上台表演'}}</button>
                </div>
                <p v-if="audience.performers?.length" class="small muted">台上玩家 {{audience.performers.map(person=>person.nickname).join('、')}}</p>
                <div class="action">
                  <button type="button" class="secondary" :aria-pressed="music" @click="toggleConcert">{{music?'关闭音乐':'开启演出音乐'}}</button>
                  <button v-if="sceneSeat!==undefined" type="button" class="secondary" :aria-pressed="stageCloseup"
                    @click="stageCloseup=!stageCloseup">{{stageCloseup?'返回座位视角':'舞台特写'}}</button>
                  <button v-if="audience.seat!==null" type="button" class="secondary" :disabled="showBusy" @click="actOnShow('leave')">离座</button>
                  <button v-if="ownPerformance" type="button" class="secondary" :disabled="showBusy" @click="actOnShow('backstage')">下台</button>
                </div>
              </template>
              <template v-else-if="audience.seat!==null">
                <button v-if="audience.reward===null" type="button" :disabled="showBusy" @click="actOnShow('reward')">领取观演成长值</button>
                <p v-else class="notice">本场已获得 {{audience.reward}} 点成长值。</p>
                <button v-if="sceneSeat!==undefined" class="secondary" type="button" @click="releasedSeats.add(show.id)">离座</button>
              </template>
              <button v-else-if="ownPerformance" class="secondary" type="button" :disabled="showBusy" @click="actOnShow('backstage')">下台</button>
            </template>
            <template v-if="show.open && !showEnded && signedIn">
              <p class="small muted">观演免费。入座观众可领取 1–100 点成长值。</p>
              <template v-if="showStarted">
                <label class="check"><input type="checkbox" v-model="consentedProject" :true-value="show.id" false-value=""> 同意将模拟捐赠同步至我的记录</label>
                <button type="button" :disabled="busy || consentedProject!==show.id" @click="startDonation(show,true)">为本项目模拟捐赠</button>
              </template>
            </template>
          </template>
        </section>
        <section v-if="panel === 'nearby'" class="card river-social">
          <div class="river-social-heading">
            <h2>附近小猪</h2>
            <button class="secondary" type="button" aria-label="关闭内容，回到河岸" @click="panel=undefined">回到河岸 ×</button>
          </div>
          <nav v-if="signedIn" class="river-social-tabs" aria-label="小猪社交">
            <button type="button" :aria-pressed="socialTab!=='friends'" @click="openSocial('nearby')">附近</button>
            <button type="button" :aria-pressed="socialTab==='friends'" @click="openSocial('friends')">我的好友</button>
          </nav>
          <template v-if="socialTab==='nearby'">
            <form v-if="signedIn" class="river-social-search" @submit.prevent="searchContacts">
              <label for="river-contact-query">搜索公开用户</label>
              <input id="river-contact-query" v-model.trim="contactQuery" type="search" required maxlength="40" placeholder="小猪编号或用户名" @input="searched=false;contacts=[]">
              <div class="river-social-actions">
                <button :disabled="busy">搜索</button>
                <button type="button" class="secondary" :disabled="busy" @click="openSocial('history')">查看互动日志</button>
              </div>
            </form>
            <p v-if="searched && !contacts.length" class="river-social-empty">没找到符合条件的小猪。</p>
            <ul v-if="contacts.length" class="river-social-list" aria-label="搜索结果">
              <li v-for="contact in contacts" :key="contact.id">
                <div><strong>{{ contact.nickname }}</strong><small>{{ contact.pigNumber }}</small></div>
                <button class="secondary" :disabled="busy || contact.added || friendIds.has(contact.id)" @click="addFriend(contact.id)">
                  {{ contact.added || friendIds.has(contact.id) ? '已添加' : '添加好友' }}
                </button>
              </li>
            </ul>
            <h3>{{ nearbyPeers.length ? '附近在线' : '演示伙伴' }}</h3>
            <ul class="river-social-list">
              <li v-for="peer in listedPeers" :key="peer.id">
                <div><strong>{{ peer.nickname }}</strong><small>{{ peer.simulated ? '演示小猪' : peer.pigNumber }}{{ closePeerIds.includes(peer.id) ? ' · 可互动' : '' }}</small></div>
                <button class="secondary" type="button" :aria-label="'查看'+peer.nickname" @click="open({kind:'peer',id:peer.id})">名片</button>
              </li>
            </ul>
            <button v-if="signedIn && !userProfile?.plazaVisible" class="secondary" type="button"
              @click="open({kind:'station',id:'privacy'})">开启在线可见</button>
          </template>
          <template v-else-if="socialTab==='friends'">
            <p v-if="!friends.length" class="river-social-empty">还没有好友。可在「附近」搜索并添加。</p>
            <ul v-else class="river-social-list" aria-label="好友列表">
              <li v-for="friend in friends" :key="friend.id">
                <div>
                  <strong>{{ friend.nickname }}</strong>
                  <small>{{ friend.pigNumber }}</small>
                  <span class="river-friend-presence" :class="{'is-online':friend.online}">
                    {{ friend.online ? (friend.nearby ? '在线 · 在附近' : '在线 · 不在附近') : '离线' }}
                  </span>
                  <p class="river-friend-invite" role="status">{{ friend.inviteState ? inviteLabels[friend.inviteState] : '' }}</p>
                </div>
                <button v-if="friend.inviteState==='PENDING'" class="secondary" type="button" :disabled="busy" @click="withdrawInvite(friend)">撤回邀请</button>
                <button v-else class="secondary" type="button" :disabled="busy || !friend.canInvite" @click="inviteFriend(friend)">邀请共舞</button>
              </li>
            </ul>
            <p v-if="friends.some(friend=>!friend.nearby)" class="river-social-empty">走到同一段河岸，并同时开启在线可见和互动后即可邀请。</p>
          </template>
          <template v-else>
            <h3>互动日志</h3>
            <p v-if="!interactions.length" class="river-social-empty">暂无互动记录。</p>
            <ul v-else class="river-social-list" aria-label="互动记录">
              <li v-for="item in interactions" :key="item.id">
                <div><strong>{{ item.nickname }}</strong><small>{{ chinaDateTime(item.occurredAt) }}</small></div>
                <span>{{ item.gesture==='DANCE'?'一起共舞':item.gesture==='NUDGE'?'碰碰鼻尖':'一起跳' }}</span>
              </li>
            </ul>
          </template>
        </section>
        <section v-if="panel === 'peer'" class="card">
          <template v-if="selectedPeer">
            <div class="pig-profile-header">
              <div><h2>{{ selectedPeer.nickname }}</h2><span v-if="selectedPeer.simulated" class="tag">演示小猪</span>
                <p v-else-if="selectedPeer.pigNumber" class="small muted">小猪编号 {{ selectedPeer.pigNumber }}</p>
                <p>{{ pigStage(selectedPeer.points).name }} · {{ selectedPeer.points }} 点成长值</p></div>
              <PigPortrait :outfit="selectedPeer.outfit" />
            </div>
            <div class="action">
              <template v-if="mayGreet">
                <button @click="updatePresence('NUDGE')">碰碰鼻尖</button>
                <button class="secondary" @click="updatePresence('HOP')">一起跳</button>
              </template>
              <button class="secondary" @click="openSocial()">附近小猪</button>
              <button v-if="signedIn && !selectedPeer.simulated" class="secondary" :disabled="busy || friendIds.has(selectedPeer.id)" @click="addFriend(selectedPeer.id)">{{friendIds.has(selectedPeer.id)?'已添加':'添加好友'}}</button>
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
          <div v-if="userProfile" class="record">
            <PigNumber :number="userProfile.pigNumber" />
            <div class="row"><span class="small muted">{{ userProfile.nickname }} · {{ statusName(userProfile.ageBand) }}</span>
              <button class="secondary" :disabled="busy" @click="leave">退出用户账号</button></div>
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
    <dialog ref="rewardDialog" class="stage-reward" aria-labelledby="stage-reward-title">
      <form method="dialog"><h2 id="stage-reward-title">观演奖励</h2><p>小猪获得了 <strong>{{reward}}</strong> 点成长值！</p><button>收下</button></form>
    </dialog>
  </div>
</template>
