<script setup lang="ts">
import RoleGuide from '../../shared/RoleGuide.vue'
import {signOut} from '../../shared/sessionGate'
import BrushTitle from '../../shared/BrushTitle.vue'
import WorkbenchSky from '../../shared/WorkbenchSky.vue'
import '../../shared/workbench.css'
import { computed, nextTick, onMounted, ref } from 'vue'
import { API, api, chinaDateTime, errorMessage, money, post, statusName, toFen } from '../../shared/api'
import type { AuditRow, ChannelEvent, Counts, DonationTicket, GrowthRule, LedgerRow, ManagedUser, PlatformAccess, PlazaPost, Project, ProjectReview, ProjectUpdate, Qualification, Reconciliation, StaffRole, Support } from '../../shared/api'
import ReviewActions from './ReviewActions.vue'
import StaffRoster from './StaffRoster.vue'
import OrganizationRegistrationProfiles from './OrganizationRegistrationProfiles.vue'
import StageMusic from './StageMusic.vue'
import type { LanternComment } from '../../shared/api'
const lanternComments=ref<LanternComment[]>([])
const props=defineProps<{allowSwitch:boolean;registered:boolean}>()
const recovery=ref<{account:string;code:string}>()
function issueRecovery(id:string,account:string){
  return run(async()=>{
    recovery.value=undefined
    const response=await post<{code:string}>('/admin/users/'+id+'/recovery-code')
    recovery.value={account,code:response.code}
  })
}

const sections = [
  ['overview','工作台','OVERVIEW'], ['projects','项目与机构','PROJECT'], ['finance','财务与票据','FINANCE'],
  ['community','内容与工单','COMMUNITY'], ['settings','用户与规则','SETTINGS'], ['audit','审计日志','AUDIT'],
  ['registry','资质与舞台','REGISTRY'],
] as const
type Section = typeof sections[number][0]
const page = ref<Section>('overview')
const access = ref<PlatformAccess>()
const demoRole = ref('admin')
const staff = ref<StaffRole[]>([])
const roleChanges = ref<Record<string,string>>({})
const can = (capability: string) => Boolean(access.value?.capabilities.includes(capability))
const visibleSections = computed(() => sections.filter(section => can(section[2]) && (section[0]!=='registry' || !can('SETTINGS'))))
const totals = ref<Counts>()
const events = ref<ChannelEvent[]>([])
const projects = ref<Project[]>([])
const reviews = ref<ProjectReview[]>([])
const qualifications = ref<Qualification[]>([])
const updates = ref<ProjectUpdate[]>([])
const ledger = ref<LedgerRow[]>([])
const tickets = ref<DonationTicket[]>([])
const reconciliation = ref<Reconciliation>()
const content = ref<PlazaPost[]>([])
const reports = ref<Support[]>([])
const users = ref<ManagedUser[]>([])
const logs = ref<AuditRow[]>([])
const loading = ref(false)
const error = ref('')
const message = ref('')
const growthPoints = ref(10)
const growthVersion = ref(1)
const resolutions = ref<Record<string,string>>({})
const refundId = ref('')
const refundYuan = ref('')
const selectedRefund = computed(() => ledger.value.find(item => item.id === refundId.value))
let pendingRefund: { id: string; amount: string; key: string } | undefined

async function run(action: () => Promise<void>, success = '') {
  if (loading.value) return
  loading.value = true
  error.value = ''
  message.value = ''
  try { await action(); message.value = success }
  catch (problem) { error.value = errorMessage(problem) }
  finally { loading.value = false }
}
async function refresh() {
  switch (page.value) {
    case 'overview': {
      const [counts, recent] = await Promise.all([api<Counts>('/admin/dashboard'), api<ChannelEvent[]>('/admin/channel-events')])
      totals.value = counts
      events.value = recent
      break
    }
    case 'projects': {
      const [queue, org, disclosures, published] = await Promise.all([
        api<ProjectReview[]>('/admin/project-reviews'), api<Qualification[]>('/admin/qualifications'),
        api<ProjectUpdate[]>('/admin/project-updates'), api<Project[]>('/projects'),
      ])
      reviews.value = queue
      qualifications.value = org
      updates.value = disclosures
      projects.value = published
      break
    }
    case 'finance': {
      const [rows, applications, report] = await Promise.all([
        api<LedgerRow[]>('/admin/ledger'), api<DonationTicket[]>('/admin/tickets'), api<Reconciliation>('/admin/reconciliation'),
      ])
      ledger.value = rows
      tickets.value = applications
      reconciliation.value = report
      break
    }
    case 'community': {
      const [posts, inbox, comments] = await Promise.all([api<PlazaPost[]>('/admin/content'), api<Support[]>('/admin/support'),api<LanternComment[]>('/admin/lantern-comments')])
      lanternComments.value=comments
      content.value = posts
      reports.value = inbox
      break
    }
    case 'settings': {
      const [members, rule, assignments] = await Promise.all([
        api<ManagedUser[]>('/admin/users'), api<GrowthRule>('/growth-rules'), api<StaffRole[]>('/admin/staff'),
      ])
      users.value = members
      staff.value = assignments
      roleChanges.value = Object.fromEntries(assignments.map(item => [item.id,item.role]))
      growthPoints.value = rule.pointsPerFeed
      growthVersion.value = rule.version
      break
    }
    case 'audit':
      logs.value = await api<AuditRow[]>('/admin/audit')
  }
}
const moduleOpen=ref(false)
function open(section: Section) {
  return run(async () => { page.value = section; moduleOpen.value=true; await refresh(); await nextTick(); document.getElementById("workbench-module")?.scrollIntoView() })
}
function mutate(path: string, input?: object, success = '操作已完成。') {
  return run(async () => { await post(path,input); await refresh() }, success)
}
function review(path: string, decision: string, note: string) {
  return mutate(path, { decision, note })
}
function refund() {
  return run(async () => {
    const id = refundId.value
    const amount = toFen(refundYuan.value)
    if (pendingRefund?.id !== id || pendingRefund.amount !== amount) {
      pendingRefund = { id, amount, key: crypto.randomUUID() }
    }
    await post('/admin/donations/' + id + '/refund', { amountFen: amount }, pendingRefund.key)
    pendingRefund = undefined
    refundId.value = ''
    refundYuan.value = ''
    await refresh()
  }, '退款请求已送达模拟渠道。请刷新查看确认结果。')
}
function assumeRole() {
  return run(async () => {
    await post('/demo/session', { role: demoRole.value })
    access.value = await api<PlatformAccess>('/admin/access')
    moduleOpen.value = false
    page.value = 'overview'
    await refresh()
  })
}
onMounted(()=>run(async()=>{
  access.value=await api<PlatformAccess>('/admin/access')
  if(!can('OVERVIEW') && can('REGISTRY')){
    page.value='registry'
    moduleOpen.value=true
  }
  await refresh()
}))
</script>

<template>
  <div class="shell star-workbench">
    <WorkbenchSky />
    <header><strong class="brand">平台工作台</strong><div class="workbench-header-actions"><RoleGuide role="admin" /><button class="secondary" @click="signOut">退出登录</button></div></header>
    <main>
      <section class="hero"><BrushTitle title="LINK公益平台管理" />
        <form v-if="props.allowSwitch" class="horizontal short-form" @submit.prevent="assumeRole">
          <label class="field">演示身份<select v-model="demoRole"><option value="admin">系统管理员</option><option value="reviewer">运营审核</option><option value="finance">财务</option><option value="auditor">审计只读</option></select></label>
          <button class="secondary" :disabled="loading">切换身份</button>
        </form>
        <p v-if="access" class="small muted">当前权限 {{ statusName(access.role) }}</p>
        <nav class="star-planks" aria-label="平台模块">
          <button v-for="[id, label] in visibleSections" :key="id" :class="{secondary: page !== id}" :aria-pressed="page === id" :disabled="loading" @click="open(id)"><span>{{ label }}</span></button>
        </nav>
      </section>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
      <div v-show="moduleOpen" id="workbench-module" class="workbench-module">
      <div class="row"><span v-if="loading" class="muted" role="status">正在加载…</span><span v-else></span><button class="secondary" :disabled="loading" @click="run(refresh)">刷新当前模块</button></div>
      <template v-if="page === 'overview'">
        <section v-if="totals" class="stats" aria-label="渠道指标">
          <div class="card">项目<div class="metric">{{ totals.projects }}</div></div>
          <div class="card">确认捐赠<div class="metric">{{ totals.donations }}</div></div>
          <div class="card">确认退款<div class="metric">{{ totals.refunds }}</div></div>
          <div class="card">账本净额<div class="metric">{{ money(totals.netFen) }}</div></div>
          <div class="card">待处理 / 待复核<div class="metric">{{ totals.pending }} / {{ totals.conflicts }}</div></div>
        </section>
        <section class="card">
          <h2>近期渠道事件</h2><p v-if="!events.length" class="muted">暂无渠道事件。</p>
          <div v-for="event in events" :key="event.id" class="record row"><span>{{ event.eventRef }}</span><span>{{ statusName(event.status) }} · {{ chinaDateTime(event.receivedAt) }}</span></div>
        </section>
      </template>
      <template v-else-if="page === 'projects'">
        <section class="card">
          <h2>项目审核与上架</h2><p v-if="!reviews.length" class="muted">暂无送审项目。</p>
          <article v-for="entry in reviews" :key="entry.id + '-' + entry.revision" class="record">
            <div class="row"><strong>{{ entry.title }} · {{ entry.organization }}</strong><span class="tag">{{ statusName(entry.state) }}</span></div>
            <p>{{ entry.summary }}</p>
            <dl class="key-value"><div><dt>备案号</dt><dd>{{ entry.filingNo }}</dd></div><div><dt>募集目标</dt><dd>{{ money(entry.targetFen) }}</dd></div><div><dt>受益对象</dt><dd>{{ entry.beneficiary }}</dd></div><div><dt>预算</dt><dd>{{ entry.budget }}</dd></div></dl>
            <p v-if="entry.reviewNote" class="muted">{{ entry.reviewNote }}</p>
            <ReviewActions v-if="entry.state === 'SUBMITTED' && can('PROJECT_WRITE')" :busy="loading" @decide="(decision,note) => review('/admin/projects/' + entry.id + '/review',decision,note)"/>
            <template v-if="entry.state === 'APPROVED' && can('PROJECT_WRITE')">
              <p v-if="entry.reviewedBy === access?.actorId" class="muted">请切换至另一位有权限的演示人员确认上架。</p>
              <button v-else :disabled="loading" @click="mutate('/admin/projects/' + entry.id + '/publish')">确认上架</button>
            </template>
          </article>
        </section>
        <section class="card">
          <h2>已公示项目</h2>
          <div v-for="project in projects" :key="project.id" class="record row"><span>{{ project.title }} · {{ statusName(project.status) }}</span>
            <button v-if="['OPEN','SOLD_OUT'].includes(project.status) && can('PROJECT_WRITE')" class="secondary" :disabled="loading" @click="mutate('/admin/projects/' + project.id + '/pause')">暂停募集</button>
            <button v-if="project.status === 'PAUSED' && can('PROJECT_WRITE')" class="secondary" :disabled="loading" @click="mutate('/admin/projects/' + project.id + '/resume')">恢复募集</button>
          </div>
        </section>
        <section class="card">
          <h2>机构认证</h2><p v-if="!qualifications.length" class="muted">暂无机构申请。</p>
          <article v-for="entry in qualifications" :key="entry.id" class="record">
            <div class="row"><strong>{{ entry.organization }}</strong><span class="tag">{{ statusName(entry.status) }}</span></div>
            <p>材料 {{ entry.evidenceRef }} · 到期 {{ entry.validTo }}</p>
            <p v-if="entry.reviewNote" class="muted">{{ entry.reviewNote }}</p>
            <ReviewActions v-if="entry.status === 'SUBMITTED' && can('PROJECT_WRITE')" :busy="loading" @decide="(decision,note) => review('/admin/qualifications/' + entry.id + '/review',decision,note)"/>
          </article>
        </section>
        <section class="card">
          <h2>进展与结项审核</h2><p v-if="!updates.length" class="muted">暂无公示申请。</p>
          <article v-for="entry in updates" :key="entry.id" class="record">
            <div class="row"><strong>{{ entry.title }} · {{ statusName(entry.kind) }}</strong><span class="tag">{{ statusName(entry.state) }}</span></div>
            <p>{{ entry.body }}</p><p v-if="entry.reviewNote" class="muted">{{ entry.reviewNote }}</p>
            <ReviewActions v-if="entry.state === 'SUBMITTED' && can('PROJECT_WRITE')" :busy="loading" @decide="(decision,note) => review('/admin/project-updates/' + entry.id + '/review',decision,note)"/>
          </article>
        </section>
      </template>
      <template v-else-if="page === 'finance'">
        <section v-if="reconciliation" class="card">
          <div class="row"><h2>模拟账本对账</h2><a v-if="can('EXPORT')" :href="API + '/admin/reports/export'">下载交易 CSV</a></div>
          <dl class="key-value">
            <div><dt>捐赠记录净额</dt><dd>{{ money(reconciliation.donationNetFen) }}</dd></div><div><dt>账本净额</dt><dd>{{ money(reconciliation.ledgerNetFen) }}</dd></div><div><dt>差异笔数</dt><dd>{{ reconciliation.differences }}</dd></div>
          </dl>
        </section>
        <section class="card">
          <h2>捐赠与退款</h2><p v-if="!ledger.length" class="muted">暂无模拟交易。</p>
          <form v-if="selectedRefund && can('FINANCE_WRITE')" class="horizontal" @submit.prevent="refund">
            <label class="field">退款金额（元，剩余 {{ money(selectedRefund.netFen) }}）<input v-model.trim="refundYuan" required inputmode="decimal"></label>
            <button :disabled="loading">提交模拟退款</button><button type="button" class="secondary" @click="refundId = ''">取消</button>
          </form>
          <div v-for="row in ledger" :key="row.id" class="record row">
            <span><strong>{{ row.title }}</strong><span class="muted small"> · {{ chinaDateTime(row.paidAt) }}</span><br>支付 {{ money(row.paidFen) }} · 已退 {{ money(row.refundedFen) }} · 净额 {{ money(row.netFen) }}</span>
            <button v-if="row.netFen !== '0' && can('FINANCE_WRITE')" class="secondary" :disabled="loading" @click="refundId = row.id; refundYuan = ''">退款</button>
          </div>
        </section>
        <section class="card">
          <h2>演示票据</h2><p v-if="!tickets.length" class="muted">暂无票据申请。</p>
          <div v-for="row in tickets" :key="row.id" class="record row">
            <span>{{ row.title }} · {{ money(row.netFen) }} · {{ statusName(row.state) }}</span>
            <div v-if="can('FINANCE_WRITE')" class="action">
              <button v-if="row.state === 'REQUESTED'" :disabled="loading" @click="mutate('/admin/tickets/' + row.id + '/state',{status:'ISSUED'})">开具</button>
              <button v-if="row.state !== 'VOID'" class="secondary" :disabled="loading" @click="mutate('/admin/tickets/' + row.id + '/state',{status:'VOID'})">作废</button>
            </div>
          </div>
        </section>
      </template>
      <template v-else-if="page === 'community'">
        <section class="card"><h2>内容审核</h2><p v-if="!content.length" class="muted">暂无待审核内容。</p>
          <div v-for="entry in content" :key="entry.id" class="record">
            <div class="row"><strong>{{ statusName(entry.kind) }}</strong><span class="tag">{{ statusName(entry.state) }}</span></div><p>{{ entry.body }}</p>
            <p v-if="entry.signature" class="small muted">署名 {{ entry.signature }}</p>
            <div class="action">
              <button v-if="entry.state === 'SUBMITTED'" :disabled="loading" @click="review('/admin/content/' + entry.id + '/review','APPROVE','')">发布</button>
              <button v-if="entry.state === 'SUBMITTED'" class="secondary" :disabled="loading" @click="review('/admin/content/' + entry.id + '/review','REJECT','')">驳回</button>
              <button v-if="entry.state === 'PUBLISHED'" class="secondary" :disabled="loading" @click="review('/admin/content/' + entry.id + '/review','HIDE','')">隐藏</button>
            </div>
          </div>
        </section>
        <section class="card"><h2>河灯评论</h2>
          <div v-for="comment in lanternComments" :key="comment.id" class="record">
            <p>{{ comment.body }}</p><p class="muted">{{ comment.nickname }} · {{ chinaDateTime(comment.createdAt) }}</p>
            <button v-if="!comment.hidden" class="secondary" :disabled="loading" @click="mutate('/admin/lantern-comments/'+comment.id+'/hide',{})">隐藏评论</button>
            <span v-else class="tag">已隐藏</span>
          </div>
        </section>
        <section class="card"><h2>举报与服务工单</h2><p v-if="!reports.length" class="muted">暂无工单。</p>
          <article v-for="entry in reports" :key="entry.id" class="record">
            <div class="row"><strong>{{ statusName(entry.caseKind) }}</strong><span class="tag">{{ statusName(entry.state) }}</span></div><p>{{ entry.body }}</p>
            <p v-if="entry.resolution" class="muted">{{ entry.resolution }}</p>
            <form v-if="entry.state !== 'RESOLVED'" class="horizontal" @submit.prevent="mutate('/admin/support/' + entry.id + '/resolve',{state:'RESOLVED',resolution:resolutions[entry.id]})">
              <label class="field">处理结果<input v-model.trim="resolutions[entry.id]" required maxlength="1000"></label>
              <button v-if="entry.state === 'OPEN'" type="button" class="secondary" :disabled="loading" @click="mutate('/admin/support/' + entry.id + '/resolve',{state:'INVESTIGATING'})">开始处理</button>
              <button :disabled="loading">结单</button>
            </form>
          </article>
        </section>
      </template>
      <template v-else-if="page === 'settings'">
        <StaffRoster v-if="props.registered && can('SETTINGS')" />
        <OrganizationRegistrationProfiles v-if="props.registered && can('SETTINGS')" />
        <StageMusic v-if="props.registered && can('REGISTRY')" />
        <section class="card"><h2>成长值配置 · 版本 {{ growthVersion }}</h2>
          <form class="horizontal short-form" @submit.prevent="mutate('/admin/growth-rules',{pointsPerFeed:growthPoints})">
            <label class="field">每份饲料成长值<input v-model.number="growthPoints" type="number" required min="1" max="100"></label><button :disabled="loading">更新规则</button>
          </form>
        </section>
        <section class="card"><h2>用户与猪猪</h2>
          <div v-if="recovery" class="record" role="status">
            <strong>{{ recovery.account }} 的一次性恢复码</strong>
            <p><code>{{ recovery.code }}</code></p>
            <p>请通过已核验的私密渠道交给账号本人。</p>
            <button class="secondary" @click="recovery=undefined">关闭</button>
          </div>
          <div v-for="user in users" :key="user.id" class="record row">
            <span>{{ user.nickname }} · {{ statusName(user.ageBand) }} · {{ user.points }} 点 · {{ statusName(user.status) }}<br>
              <small>账号 {{ user.accountName || '演示身份' }} · ID {{ user.id }}</small></span>
            <div class="action managed-user-actions">
              <button v-if="props.registered && user.accountName" class="secondary" :disabled="loading" @click="issueRecovery(user.id,user.accountName)">发起密码重置</button>
              <button class="secondary" :disabled="loading" @click="mutate('/admin/users/' + user.id + '/state',{status:user.status === 'ACTIVE' ? 'RESTRICTED' : 'ACTIVE'})">{{ user.status === 'ACTIVE' ? '冻结' : '解冻' }}</button>
            </div>
          </div>
        </section>
        <section class="card"><h2>角色权限</h2>
          <div v-for="item in staff" :key="item.id" class="record">
            <p><strong>{{ statusName(item.role) }}</strong> · {{ item.name }}</p>
            <form v-if="item.role !== 'SYSTEM_ADMIN'" class="horizontal short-form" @submit.prevent="mutate('/admin/staff/' + item.id + '/role',{role:roleChanges[item.id]})">
              <label class="field">岗位<select v-model="roleChanges[item.id]"><option value="REVIEWER">运营审核</option><option value="FINANCE">财务</option><option value="AUDITOR">审计只读</option><option value="ORG_REGISTRAR">资质与舞台管理员</option></select></label>
              <button :disabled="loading || roleChanges[item.id] === item.role">更新权限</button>
            </form>
          </div>
        </section>
      </template>
      <template v-else-if="page === 'registry' && props.registered && can('REGISTRY')">
        <OrganizationRegistrationProfiles />
        <StageMusic />
      </template>
      <section v-else-if="page==='audit'" class="card"><h2>审计日志</h2><p v-if="!logs.length" class="muted">暂无审计记录。</p>
        <article v-for="entry in logs" :key="entry.id" class="record">
          <div class="row"><strong>{{ entry.actionCode }} · {{ statusName(entry.state) }}</strong><span class="small muted">{{ chinaDateTime(entry.recordedAt) }}</span></div>
          <p class="small muted">操作者 {{ entry.actorRef }} · 对象 {{ entry.targetRef }}</p>
        </article>
      </section>
      </div>
    </main>
  </div>
</template>
