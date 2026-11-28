<script setup lang="ts">
import RoleGuide from '../../shared/RoleGuide.vue'
import {signOut} from '../../shared/sessionGate'
import BrushTitle from '../../shared/BrushTitle.vue'
import WorkbenchSky from '../../shared/WorkbenchSky.vue'
import '../../shared/workbench.css'
import { nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { api, chinaDateTime, errorMessage, money, post, statusName, toFen } from '../../shared/api'
import type { Donor, Draft, OrgProject, ProjectUpdate, Qualification } from '../../shared/api'

const projects = ref<OrgProject[]>([])
const qualifications = ref<Qualification[]>([])
const updates = ref<ProjectUpdate[]>([])
const donors = ref<Donor[]>([])
const donorProject = ref('')
const error = ref('')
const message = ref('')
const busy = ref(false)
const editing = ref('')
const updateProject = ref('')
const qualification = reactive({ evidenceRef: '', validTo: '' })
const update = reactive({ kind: 'PROGRESS', body: '' })
const form = reactive({ title: '', summary: '', beneficiary: '', budget: '', targetYuan: '', filingNo: '',
  startsAt: '', endsAt: '', fundingMode: 'AMOUNT', unitYuan: '', totalUnits: 1 })
const userUrl = import.meta.env.BASE_URL === '/org/' ? '/' : 'http://127.0.0.1:5173/'

function dateInput(value: string) {
  return new Date(new Date(value).getTime() + 8 * 3600_000).toISOString().slice(0, 16)
}
function resetDraft() {
  editing.value = ''
  Object.assign(form, {
    title: '', summary: '', beneficiary: '', budget: '', targetYuan: '', filingNo: '', fundingMode: 'AMOUNT', unitYuan: '', totalUnits: 1,
    startsAt: dateInput(new Date().toISOString()), endsAt: dateInput(new Date(Date.now() + 30 * 86400_000).toISOString()),
  })
}
resetDraft()

async function run(action: () => Promise<void>, success = '') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try { await action(); message.value = success }
  catch (problem) { error.value = errorMessage(problem) }
  finally { busy.value = false }
}
async function refresh() {
  const [nextProjects, nextQualifications, nextUpdates] = await Promise.all([
    api<OrgProject[]>('/org/projects'), api<Qualification[]>('/org/qualifications'),
    api<ProjectUpdate[]>('/org/project-updates'),
  ])
  projects.value = nextProjects
  qualifications.value = nextQualifications
  updates.value = nextUpdates
}
function refundOverflow(id: string) {
  if (!window.confirm('将按捐赠时间从晚到早退回超募金额，并向受影响的用户发送感谢信。确认办理？')) return
  let refunded = ''
  return run(async () => {
    const result = await post<{ refundedFen:string; count:number }>('/org/projects/' + id + '/overflow-refund')
    refunded = '已办理 ' + result.count + ' 笔，合计 ' + money(result.refundedFen)
    await refresh()
  }).then(() => { if (!error.value && refunded) message.value = refunded })
}
function saveDraft() {
  return run(async () => {
    const payload: Draft = {
      title: form.title, summary: form.summary, beneficiary: form.beneficiary, budget: form.budget,
      filingNo: form.filingNo, targetFen: toFen(form.targetYuan),
      startsAt: form.startsAt + ':00+08:00', endsAt: form.endsAt + ':00+08:00',
    }
    if (form.fundingMode === 'UNIT') {
      payload.unitFen = toFen(form.unitYuan)
      payload.totalUnits = Number(form.totalUnits)
    }
    await post(editing.value ? '/org/projects/' + editing.value + '/draft' : '/org/projects', payload)
    resetDraft()
    await refresh()
  }, '草稿已保存。可在募集看板提交审核。')
}
function edit(project: OrgProject) {
  return run(async () => {
    const draft = await api<Draft>('/org/projects/' + project.id + '/draft')
    editing.value = project.id
    Object.assign(form, draft, {
      startsAt: dateInput(draft.startsAt), endsAt: dateInput(draft.endsAt),
      targetYuan: (Number(draft.targetFen) / 100).toFixed(2),
      fundingMode: draft.unitFen ? 'UNIT' : 'AMOUNT',
      unitYuan: draft.unitFen ? (Number(draft.unitFen) / 100).toFixed(2) : '',
      totalUnits: draft.totalUnits ?? 1,
    })
    window.location.hash = 'draft'
  })
}
function submit(project: OrgProject) {
  return run(async () => {
    await post('/org/projects/' + project.id + '/submit')
    await refresh()
  }, '项目已送审。')
}
function saveQualification() {
  return run(async () => {
    await post('/org/qualifications', qualification)
    qualification.evidenceRef = ''
    qualification.validTo = ''
    await refresh()
  }, '资质申请已提交。')
}
function saveUpdate() {
  return run(async () => {
    await post('/org/projects/' + updateProject.value + '/updates', update)
    update.body = ''
    await refresh()
  }, '已提交公示审核。')
}
function openDonors(project: OrgProject) {
  return run(async () => {
    donors.value = await api<Donor[]>('/org/projects/' + project.id + '/donors')
    donorProject.value = project.title
  })
}
const activeModule=ref(location.hash.slice(1))
async function syncModule(){
  activeModule.value=location.hash.slice(1)
  await nextTick()
  document.getElementById(activeModule.value)?.scrollIntoView()
}
onMounted(()=>window.addEventListener('hashchange',syncModule))
onUnmounted(()=>window.removeEventListener('hashchange',syncModule))
onMounted(() => run(async () => {
  await refresh()
}))
</script>

<template>
  <div class="shell star-workbench">
    <WorkbenchSky />
    <header><strong class="brand">组织工作台 · 本地演示</strong><RoleGuide role="org" /><button class="secondary" @click="signOut">退出登录</button></header>
    <main>
      <section class="hero"><BrushTitle title="LINK公益中心项目管理" />
        <nav class="star-planks" aria-label="组织端导航"><a href="#fundraising"><span>募集看板</span></a><a href="#draft"><span>项目草稿</span></a><a href="#qualifications"><span>机构认证</span></a><a href="#updates"><span>进展与结项</span></a></nav>
      </section>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
      <section v-show="activeModule === 'fundraising'" id="fundraising" class="card workbench-module">
        <div class="row"><h2>募集看板</h2><button class="secondary" :disabled="busy" @click="run(refresh)">刷新</button></div>
        <p v-if="projects.length === 0" class="muted">暂无本组织项目。</p>
        <div v-else class="table-area">
          <table><thead><tr><th>项目</th><th>状态</th><th>目标 · 净募集</th><th>捐赠人数</th><th>操作</th></tr></thead>
            <tbody><tr v-for="project in projects" :key="project.id">
              <td>{{ project.title }}<div v-if="project.reviewNote" class="small muted">{{ project.reviewNote }}</div></td>
              <td><span class="tag">{{ statusName(project.status) }}</span></td>
              <td>{{ money(project.targetFen) }} · {{ money(project.netFen) }}</td><td>{{ project.donors }}</td>
              <td><div class="action">
                <template v-if="project.status === 'DRAFT'"><button class="secondary" :disabled="busy" @click="edit(project)">编辑</button><button :disabled="busy" @click="submit(project)">送审</button></template>
                <button v-if="['OPEN','PAUSED','CLOSED'].includes(project.status)" class="secondary" :disabled="busy" @click="openDonors(project)">脱敏捐赠记录</button>
                <button v-if="BigInt(project.netFen) > BigInt(project.targetFen)" class="secondary" :disabled="busy" @click="refundOverflow(project.id)">退回超募金额</button>
              </div></td>
            </tr></tbody></table>
        </div>
        <div v-if="donorProject" class="record">
          <div class="row"><h3>{{ donorProject }} · 脱敏捐赠记录</h3><button class="secondary" @click="donorProject = ''">收起</button></div>
          <p v-if="!donors.length" class="muted">暂无有效捐赠。</p>
          <div v-for="record in donors" :key="record.reference + record.paidAt" class="row small"><span>{{ record.reference }}</span><span>{{ money(record.amountFen) }} · {{ chinaDateTime(record.paidAt) }}</span></div>
        </div>
      </section>
      <section v-show="activeModule === 'draft'" id="draft" class="card workbench-module">
        <h2>{{ editing ? '编辑项目草稿' : '新建项目草稿' }}</h2>
        <form @submit.prevent="saveDraft">
          <div class="form-grid">
            <label class="field">项目名称<input v-model.trim="form.title" required maxlength="120"></label>
            <label class="field">备案号<input v-model.trim="form.filingNo" required maxlength="80"></label>
            <label class="field">募集目标（元）<input v-model.trim="form.targetYuan" required inputmode="decimal"></label>
            <label class="field">募集方式<select v-model="form.fundingMode"><option value="AMOUNT">自选金额</option><option value="UNIT">按份募集</option></select></label>
            <template v-if="form.fundingMode === 'UNIT'">
              <label class="field">每份金额（元）<input v-model.trim="form.unitYuan" required inputmode="decimal"></label>
              <label class="field">总份数<input v-model.number="form.totalUnits" required type="number" min="1" max="2147483647" step="1"></label>
            </template>
            <label class="field">受益对象<input v-model.trim="form.beneficiary" required maxlength="300"></label>
            <label class="field">募集开始（北京时间）<input type="datetime-local" v-model="form.startsAt" required></label>
            <label class="field">募集结束（北京时间）<input type="datetime-local" v-model="form.endsAt" required></label>
            <label class="field wide">项目说明<textarea v-model.trim="form.summary" required maxlength="2000"></textarea></label>
            <label class="field wide">善款预算<textarea v-model.trim="form.budget" required maxlength="800"></textarea></label>
          </div>
          <div class="action"><button :disabled="busy">保存草稿</button><button v-if="editing" type="button" class="secondary" @click="resetDraft">取消编辑</button></div>
        </form>
      </section>
      <section v-show="activeModule === 'qualifications'" id="qualifications" class="card workbench-module">
        <h2>机构认证</h2>
        <form class="horizontal" @submit.prevent="saveQualification">
          <label class="field">资质材料编号<input v-model.trim="qualification.evidenceRef" required maxlength="500"></label>
          <label class="field">资质有效期<input v-model="qualification.validTo" type="date" required></label>
          <button :disabled="busy">提交认证</button>
        </form>
        <div v-for="record in qualifications" :key="record.id" class="record row">
          <span>{{ record.evidenceRef }} · {{ record.validTo }}</span>
          <span v-if="record.reviewNote" class="small muted">{{ record.reviewNote }}</span>
          <span class="tag">{{ statusName(record.status) }}</span>
        </div>
      </section>
      <section v-show="activeModule === 'updates'" id="updates" class="card workbench-module">
        <h2>进展与结项</h2>
        <form @submit.prevent="saveUpdate">
          <div class="form-grid">
            <label class="field">项目<select v-model="updateProject" required><option value="" disabled>请选择项目</option>
              <option v-for="project in projects.filter(item => ['OPEN','PAUSED'].includes(item.status))" :key="project.id" :value="project.id">{{ project.title }}</option>
            </select></label>
            <label class="field">类型<select v-model="update.kind"><option value="PROGRESS">项目进展</option><option value="CLOSE">项目结项</option></select></label>
            <label class="field wide">公示内容<textarea v-model.trim="update.body" required maxlength="1200"></textarea></label>
          </div>
          <button :disabled="busy">提交公示审核</button>
        </form>
        <div v-for="record in updates" :key="record.id" class="record">
          <div class="row"><strong>{{ record.title }} · {{ statusName(record.kind) }}</strong><span class="tag">{{ statusName(record.state) }}</span></div>
          <p>{{ record.body }}</p><p v-if="record.reviewNote" class="muted small">{{ record.reviewNote }}</p>
        </div>
      </section>
    </main>
  </div>
</template>
