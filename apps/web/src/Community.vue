<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { api, chinaDateTime, errorMessage, money, post, statusName } from '../../shared/api'
import type { DonationTicket, FeedEntry, GrowthRule, Plaza, PlazaPost, Privacy, Project, Receipt, Support } from '../../shared/api'

const props = defineProps<{ projects: Project[]; timeline: Receipt[] }>()
const privacy = ref<Privacy>()
const plaza = ref<Plaza>({ online: 0, posts: [] })
const posts = ref<PlazaPost[]>([])
const reports = ref<Support[]>([])
const tickets = ref<DonationTicket[]>([])
const history = ref<FeedEntry[]>([])
const rule = ref<GrowthRule>()
const busy = ref(false)
const failure = ref('')
const message = ref('')
const present = ref(false)
const entry = reactive({ kind: 'WISH', body: '' })
const report = reactive({ kind: 'QUESTION', body: '', projectId: '', postId: '' })
let heartbeat: number | undefined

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
  const [profile, square, ownPosts, inbox, applications, feeds, growth] = await Promise.all([
    api<Privacy>('/me/privacy'), api<Plaza>('/plaza'), api<PlazaPost[]>('/me/posts'),
    api<Support[]>('/me/support'), api<DonationTicket[]>('/me/tickets'),
    api<FeedEntry[]>('/me/pig/feeding'), api<GrowthRule>('/growth-rules'),
  ])
  privacy.value = profile
  plaza.value = square
  posts.value = ownPosts
  reports.value = inbox
  tickets.value = applications
  history.value = feeds
  rule.value = growth
}

function setPrivacy() {
  return run(async () => {
    privacy.value = await api<Privacy>('/me/privacy', {method: 'PUT', body: JSON.stringify(privacy.value)})
    if (!privacy.value.plazaVisible) present.value = false
    plaza.value = await api<Plaza>('/plaza')
  }, '隐私设置已保存。')
}

function togglePresence() {
  return run(async () => {
    if (present.value) {
      await post('/plaza/leave')
      present.value = false
    } else {
      await post('/plaza/enter')
      present.value = Boolean(privacy.value?.plazaVisible)
    }
    plaza.value = await api<Plaza>('/plaza')
  })
}
function submitPost() {
  return run(async () => {
    await post('/plaza/posts', entry)
    entry.body = ''
    posts.value = await api<PlazaPost[]>('/me/posts')
  }, '已提交内容审核。')
}
function like(id: string) {
  return run(async () => { await post('/plaza/posts/' + id + '/react'); plaza.value = await api<Plaza>('/plaza') })
}
function reportPost(id: string) {
  report.kind = 'REPORT'
  report.postId = id
  report.projectId = ''
  window.location.hash = 'support'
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
  const body = ['青禾公益 · ' + kind + '（模拟）', '编号 ' + id, '项目 ' + title, '净额 ' + money(amount),
    '日期 ' + chinaDateTime(time), '此文件用于本地测试展示。'].join('\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF',body], {type:'text/plain;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'charity-demo-' + id + '.txt'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
onMounted(() => {
  void run(refresh)
  heartbeat = window.setInterval(() => {
    if (present.value && document.visibilityState === 'visible') {
      void post<{online:number}>('/plaza/enter')
        .then(result => { plaza.value.online = result.online })
        .catch(() => { present.value = false })
    }
  }, 30_000)
})
onUnmounted(() => window.clearInterval(heartbeat))
</script>

<template>
  <p v-if="failure" class="error" role="alert">{{ failure }}</p>
  <p v-if="message" class="notice" role="status">{{ message }}</p>
  <section id="plaza" class="card">
    <div class="row"><h2>公益广场</h2><span class="tag">公开在线 {{ plaza.online }} 只小猪</span></div>
    <div class="action">
      <button v-if="privacy?.plazaVisible" class="secondary" :disabled="busy" @click="togglePresence">{{ present ? '离开广场' : '进入广场' }}</button>
      <a v-else href="#privacy">开启在线可见</a><a href="#merit-box">查看公益功德箱</a>
      <button class="secondary" :disabled="busy" @click="run(refresh)">刷新广场</button>
    </div>
    <form @submit.prevent="submitPost">
      <div class="form-grid">
        <label class="field">互动方式<select v-model="entry.kind"><option value="WISH">许愿树</option><option value="LAMP">放河灯</option></select></label>
        <label class="field wide">内容<textarea v-model.trim="entry.body" maxlength="300" required></textarea></label>
      </div>
      <button :disabled="busy || !privacy?.interactionAllowed">提交审核</button>
      <span v-if="!privacy?.interactionAllowed" class="small muted"> 可在隐私设置开启互动。</span>
    </form>
    <details v-if="posts.length" class="record"><summary>我的互动审核</summary>
      <p v-for="item in posts" :key="item.id">{{ statusName(item.kind) }} · {{ item.body }} · {{ statusName(item.state) }}</p>
    </details>
    <p v-if="!plaza.posts.length" class="record muted">暂无已公开的许愿或河灯。</p>
    <article v-for="item in plaza.posts" :key="item.id" class="record">
      <div class="row"><strong>{{ statusName(item.kind) }}</strong><span class="muted small">{{ chinaDateTime(item.createdAt) }}</span></div>
      <p>{{ item.body }}</p>
      <div class="action">
        <button class="secondary" :disabled="busy || !privacy?.interactionAllowed" @click="like(item.id)">点赞（{{ item.reactions }}）</button>
        <button class="secondary" @click="reportPost(item.id)">举报</button>
      </div>
    </article>
  </section>
  <div class="grid">
    <section id="privacy" class="card">
      <h2>隐私设置</h2>
      <form v-if="privacy" @submit.prevent="setPrivacy">
        <p>{{ privacy.nickname }} · {{ statusName(privacy.ageBand) }}</p>
        <label class="check"><input v-model="privacy.donationAnonymous" type="checkbox" :disabled="privacy.ageBand !== 'ADULT'">默认匿名捐赠</label>
        <label class="check"><input v-model="privacy.plazaVisible" type="checkbox" :disabled="privacy.ageBand !== 'ADULT'">允许计入广场在线数</label>
        <label class="check"><input v-model="privacy.interactionAllowed" type="checkbox" :disabled="privacy.ageBand !== 'ADULT'">允许广场互动</label>
        <button :disabled="busy">保存隐私设置</button>
      </form>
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
  <section id="receipts" class="card">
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
</template>
