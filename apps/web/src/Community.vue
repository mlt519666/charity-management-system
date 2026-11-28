<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import type { DonationTicket, FeedEntry, GrowthRule, LanternComment, PlazaPost, Privacy, Project, Receipt, Support } from '../../shared/api'

import type { RiverStop } from './riverStations'
import PigNumber from './PigNumber.vue'

const props = defineProps<{ projects: Project[]; timeline: Receipt[]; signedIn: boolean
  panel?: RiverStop | 'project' | 'login' | 'peer' | 'nearby' | 'wardrobe'; publicPosts: PlazaPost[]; lanternId: string }>()
const emit = defineEmits<{ refreshPublic: []; released: [kind: 'WISH' | 'LAMP', isPublic: boolean]; open: [id: RiverStop]; openLantern: [id: string]; privacyChanged:[profile:Privacy] }>()
const wishFilter = ref('')
const kind = computed(() => props.panel === 'wish' ? 'WISH' : 'LAMP')
const activeLantern = computed(() => props.publicPosts.find(item => item.kind === 'LAMP' && item.id === props.lanternId))
const comments=ref<LanternComment[]>([])
const commentBody=ref('')
watch(()=>activeLantern.value?.id,async id=>{
  comments.value=[]
  commentBody.value=''
  if(!id)return
  try{
    const rows=await api<LanternComment[]>('/plaza/posts/'+id+'/comments')
    if(activeLantern.value?.id===id)comments.value=rows
  }catch(problem){if(activeLantern.value?.id===id)failure.value=errorMessage(problem)}
})
function submitComment(){
  const id=activeLantern.value?.id
  if(!id)return
  return run(async()=>{
    await post('/plaza/posts/'+id+'/comments',{body:commentBody.value})
    const rows=await api<LanternComment[]>('/plaza/posts/'+id+'/comments')
    if(activeLantern.value?.id===id){comments.value=rows;commentBody.value=''}
  },'评论已发布')
}
const publishedLanterns = computed(() => props.publicPosts.filter(item => item.kind === 'LAMP'))
const wishes = computed(() => props.publicPosts.filter(item => item.kind === 'WISH' &&
  (item.body + ' ' + item.signature).toLowerCase().includes(wishFilter.value.trim().toLowerCase())))
const privacy = ref<Privacy>()
const recoveryCode = ref('')
const posts = ref<PlazaPost[]>([])
const reports = ref<Support[]>([])
const tickets = ref<DonationTicket[]>([])
const history = ref<FeedEntry[]>([])
const rule = ref<GrowthRule>()
const busy = ref(false)
const failure = ref('')
const message = ref('')

const entry = reactive({ body: '', signature: '', isPublic: false })
const report = reactive({ kind: 'QUESTION', body: '', projectId: '', postId: '' })


async function run(action: () => Promise<void>, success = '') {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  message.value = ''
  try { await action(); message.value = success }
  catch (problem) { failure.value = errorMessage(problem) }
  finally { busy.value = false }
}

async function refresh() {
  const [profile, ownPosts, inbox, applications, feeds, growth] = await Promise.all([
    api<Privacy>('/me/privacy'), api<PlazaPost[]>('/me/posts'),
    api<Support[]>('/me/support'), api<DonationTicket[]>('/me/tickets'),
    api<FeedEntry[]>('/me/pig/feeding'), api<GrowthRule>('/growth-rules'),
  ])
  privacy.value = profile
  posts.value = ownPosts
  reports.value = inbox
  tickets.value = applications
  history.value = feeds
  rule.value = growth
}

function setPrivacy() {
  return run(async () => {
    privacy.value = await api<Privacy>('/me/privacy', {method: 'PUT', body: JSON.stringify(privacy.value)})
    emit('privacyChanged',privacy.value)
  }, '隐私设置已保存。')
}
function submitPost() {
  const submittedKind = kind.value
  const isPublic = entry.isPublic
  return run(async () => {
    await post('/plaza/posts', { ...entry, kind: submittedKind })
    entry.body = ''
    entry.signature = ''
    entry.isPublic = false
    emit('released', submittedKind, isPublic)
    try { posts.value = await api<PlazaPost[]>('/me/posts') } catch { /* The submission already succeeded. */ }
  })
}
function like(id: string) {
  return run(async () => { await post('/plaza/posts/' + id + '/react'); emit('refreshPublic') })
}
function reportPost(id: string) {
  report.kind = 'REPORT'
  report.postId = id
  report.projectId = ''
  emit('open', 'receipts')
}
function sendReport() {
  return run(async () => {
    await post('/me/support',{ ...report, projectId: report.projectId || null, postId: report.postId || null })
    report.body = ''
    report.postId = ''
    reports.value = await api<Support[]>('/me/support')
  }, '工单已提交。')
}
function request(record: Receipt) {
  return run(async () => {
    await post('/me/donations/' + record.id + '/ticket')
    tickets.value = await api<DonationTicket[]>('/me/tickets')
  }, '演示票据申请已提交。')
}

function download(title: string,id: string,amount: string,time: string,kind: string) {
  const body = ['LINK公益 · ' + kind + '（模拟）', '编号 ' + id, '项目 ' + title, '净额 ' + money(amount),
    '日期 ' + chinaDateTime(time), '此文件用于本地测试展示。'].join('\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF',body], {type:'text/plain;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'charity-demo-' + id + '.txt'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
watch(() => props.signedIn, signedIn => {
  if (signedIn) void run(refresh)
  else {
    privacy.value = undefined
    recoveryCode.value = ''
    posts.value = []
    reports.value = []
    tickets.value = []
    history.value = []
    entry.body = ''
    entry.signature = ''
    entry.isPublic = false
  }
})
watch(() => props.panel, panel => {
  failure.value = ''
  message.value = ''
  if (panel === 'wish' || panel === 'lantern') {
    entry.body = ''
    entry.signature = ''
    entry.isPublic = false
    emit('refreshPublic')
  }
  if (panel === 'privacy' && props.signedIn) void run(refresh)
})
</script>

<template>
  <p v-if="failure && panel" class="error" role="alert">{{ failure }}</p>
  <p v-if="message && panel" class="notice" role="status">{{ message }}</p>
  <section v-if="panel === 'wish' || panel === 'lantern'" class="card riverside-post">
    <h2>{{ panel === 'wish' ? '许愿树' : activeLantern ? '漂来的河灯' : '放一盏河灯' }}</h2>
    <article v-if="activeLantern" class="record">
      <p>{{ activeLantern.body }}</p>
      <p class="muted">{{ activeLantern.signature || '匿名' }}</p>
      <div v-if="signedIn" class="action">
        <button class="secondary" :disabled="busy || !privacy?.interactionAllowed" @click="like(activeLantern.id)">点赞（{{ activeLantern.reactions }}）</button>
        <button class="secondary" @click="reportPost(activeLantern.id)">举报</button>
      </div>
      <button class="secondary" @click="emit('open','lantern')">放自己的河灯</button>
      <h3>评论</h3>
      <ul class="clean"><li v-for="item in comments" :key="item.id" class="record">
        <p>{{ item.body }}</p><small>{{ item.nickname }} · {{ chinaDateTime(item.createdAt) }}</small>
      </li></ul>
      <form v-if="signedIn" @submit.prevent="submitComment">
        <label class="field">写评论<textarea v-model.trim="commentBody" required maxlength="300"></textarea></label>
        <button :disabled="busy || !privacy?.interactionAllowed">发布评论</button>
      </form>
    </article>
    <template v-else>
      <form v-if="signedIn" @submit.prevent="submitPost">
        <label class="field">内容<textarea v-model.trim="entry.body" maxlength="300" required></textarea></label>
        <label class="field">署名<input v-model.trim="entry.signature" maxlength="36" placeholder="留空则匿名"></label>
        <label class="check"><input v-model="entry.isPublic" type="checkbox"> {{panel==='wish'?'审核通过后公开':'直接公开河灯'}}</label>
        <div class="action">
          <button :disabled="busy || !privacy?.interactionAllowed">{{ panel === 'wish' ? '放飞心愿' : '放入河流' }}</button>
          <button v-if="!privacy?.interactionAllowed" class="secondary" type="button" @click="emit('open','privacy')">开启互动权限</button>
        </div>
      </form>
      <p v-else><a href="#login">登录后留下自己的{{ panel === 'wish' ? '心愿' : '河灯' }}</a></p>
      <details v-if="posts.some(item => item.kind === kind)" class="record"><summary>我的{{ panel === 'wish' ? '心愿' : '河灯' }}</summary>
        <p v-for="item in posts.filter(post => post.kind === kind)" :key="item.id">{{ item.body }} · {{ statusName(item.state) }}</p>
      </details>
      <template v-if="panel === 'wish'">
        <label class="field record">搜索公开心愿<input type="search" v-model="wishFilter" placeholder="按内容或署名搜索"></label>
        <p v-if="!wishes.length" class="muted">没有符合条件的公开心愿。</p>
        <article v-for="item in wishes" :key="item.id" class="record">
          <p>{{ item.body }}</p><p class="muted small">{{ item.signature || '匿名' }} · {{ chinaDateTime(item.createdAt) }}</p>
          <div v-if="signedIn" class="action">
            <button class="secondary" :disabled="busy || !privacy?.interactionAllowed" @click="like(item.id)">点赞（{{ item.reactions }}）</button>
            <button class="secondary" @click="reportPost(item.id)">举报</button>
          </div>
        </article>
      </template>
      <template v-else>
        <p class="small muted">点击水面的河灯可阅读已公开内容。</p>
        <details v-if="publishedLanterns.length" class="record"><summary>水面上的公开河灯</summary>
          <ul class="clean star-list">
            <li v-for="item in publishedLanterns" :key="item.id"><button type="button" class="secondary"
              @click="emit('openLantern',item.id)">◇ {{ item.signature || '匿名河灯' }}</button></li>
          </ul>
        </details>
      </template>
    </template>
  </section>
  <p v-if="!signedIn && (panel === 'privacy' || panel === 'receipts')" class="card"><a href="#login">登录后查看此处内容</a></p>
  <div v-if="signedIn && panel === 'privacy'">
    <section id="privacy" class="card">
      <h2>隐私设置</h2>
      <form v-if="privacy" :aria-busy="busy" @submit.prevent="setPrivacy">
        <p>{{ privacy.nickname }} · {{ statusName(privacy.ageBand) }}</p>
        <PigNumber :number="privacy.pigNumber" />
        <label class="check"><input v-model="privacy.donationAnonymous" type="checkbox" :disabled="busy || privacy.ageBand !== 'ADULT'">默认匿名捐赠</label>
        <label class="check"><input v-model="privacy.plazaVisible" type="checkbox" :disabled="busy">公开在线小猪、昵称和成长值</label>
        <label class="check"><input v-model="privacy.interactionAllowed" type="checkbox" :disabled="busy">允许广场互动</label>
        <button :disabled="busy">保存隐私设置</button>
      </form>
      <button type="button" class="secondary" :disabled="busy" @click="run(async () => { recoveryCode = (await post<{code:string}>('/me/recovery-code')).code })">生成一次性密码恢复码</button>
      <p v-if="recoveryCode">请保存到安全位置。重新生成会替换旧码。<br><code>{{ recoveryCode }}</code></p>
    </section>
    <section id="growth" class="card tint">
      <h2>成长规则与喂养记录</h2>
      <p v-if="rule">每份免费饲料增加 {{ rule.pointsPerFeed }} 点。每日北京时间可领取一份。</p>
      <div class="row"><span class="small muted">累计支持 {{ new Set(props.timeline.filter(item => item.netFen !== '0').map(item => item.projectId)).size }} 个项目</span>
        <button class="secondary" :disabled="busy" @click="run(refresh)">刷新喂养记录</button>
      </div>
      <div v-for="item in history" :key="item.id" class="record row"><span>免费喂养 +{{ item.points }}</span><span class="muted small">{{ chinaDateTime(item.occurredAt) }}</span></div>
    </section>
  </div>
  <div v-if="signedIn && panel === 'receipts'"><section id="receipts" class="card">
    <div class="row"><h2>捐赠证书与演示票据</h2><button class="secondary" :disabled="busy" @click="run(refresh)">刷新票据</button></div>
    <p v-if="!props.timeline.some(item => item.netFen !== '0')" class="muted">有确认且仍有净额的捐赠后可申请。</p>
    <div v-for="item in props.timeline.filter(row => row.netFen !== '0')" :key="item.id" class="record row">
      <span>{{ item.title }} · {{ money(item.netFen) }}</span>
      <div class="action">
        <button class="secondary" @click="download(item.title,item.id,item.netFen,item.paidAt,'捐赠纪念证书')">下载证书</button>
        <button :disabled="busy || tickets.some(ticket => ticket.id === item.id)" @click="request(item)">申请演示票据</button>
      </div>
    </div>
    <div v-for="item in tickets" :key="item.id" class="record row">
      <span>{{ item.title }} · {{ statusName(item.state) }}</span>
      <button v-if="item.state === 'ISSUED' && item.issuedAt" class="secondary" @click="download(item.title,item.id,item.netFen,item.issuedAt,'模拟捐赠票据')">下载演示票据</button>
    </div>
  </section>
  <section id="support" class="card">
    <h2>消息与服务工单</h2>
    <form @submit.prevent="sendReport">
      <div class="form-grid">
        <label class="field">类型<select v-model="report.kind"><option value="QUESTION">咨询</option><option value="REPORT">举报</option><option value="COMPLAINT">投诉</option></select></label>
        <label class="field">相关项目<select v-model="report.projectId"><option value="">无</option><option v-for="project in props.projects" :key="project.id" :value="project.id">{{ project.title }}</option></select></label>
        <label class="field wide">{{ report.postId ? '举报说明（已关联广场内容）' : '说明' }}<textarea v-model.trim="report.body" maxlength="1000" required></textarea></label>
      </div>
      <button :disabled="busy">提交工单</button>
    </form>
    <div v-for="item in reports" :key="item.id" class="record">
      <div class="row"><strong>{{ statusName(item.caseKind) }}</strong><span class="tag">{{ statusName(item.state) }}</span></div>
      <p>{{ item.body }}</p><p v-if="item.resolution" class="muted">{{ item.resolution }}</p>
    </div>
  </section>
  </div>
</template>
