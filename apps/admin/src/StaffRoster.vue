<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { api, chinaDateTime, errorMessage, post, statusName } from '../../shared/api'
import { portalUrl } from '../../shared/sessionGate'
import RegistrationWorkbook from './RegistrationWorkbook.vue'

const roles = ['SYSTEM_ADMIN','REVIEWER','FINANCE','AUDITOR','ORG_REGISTRAR'] as const
const states = { AVAILABLE:'可注册', USED:'已注册', EXPIRED:'已过期', REVOKED:'已撤销' }
type RosterEntry = {
  staffNumber:string; role:typeof roles[number]; state:keyof typeof states; expiresAt:string; accountName:string|null
}
const rows=ref<RosterEntry[]>([])
const records=computed(()=>rows.value.map(row=>[
  row.staffNumber,'',statusName(row.role),'',chinaDateTime(row.expiresAt),states[row.state],
]))
const form=reactive({staffNumber:'',code:'',role:'REVIEWER' as typeof roles[number],validDays:1})
const busy=ref(false)
const failure=ref('')
const notice=ref('')
const endpoint='/admin/staff-roster'
const registrationUrl=portalUrl('user')+'?identity=admin'

async function run(action:()=>Promise<void>) {
  if (busy.value) return
  busy.value=true
  failure.value=''
  notice.value=''
  try { await action() }
  catch (error) { failure.value=errorMessage(error) }
  finally { busy.value=false }
}
async function refresh() { rows.value=await api<RosterEntry[]>(endpoint) }
function save() {
  return run(async()=>{
    await post(endpoint,{...form})
    form.code=''
    form.staffNumber=''
    await refresh()
    notice.value='开户资料已保存。'
  })
}
function reset(entry:RosterEntry) {
  Object.assign(form,{staffNumber:entry.staffNumber,role:entry.role,code:'',validDays:1})
  document.getElementById('roster-code')?.focus()
}
function revoke(number:string) {
  return run(async()=>{
    await post(endpoint+'/'+encodeURIComponent(number)+'/revoke')
    await refresh()
    notice.value='登记码已撤销。'
  })
}
onMounted(()=>void run(refresh))
</script>

<template>
  <section class="card" aria-labelledby="staff-roster-title">
    <div class="row">
      <h2 id="staff-roster-title">平台开户清单</h2>
      <a :href="registrationUrl" target="_blank" rel="noopener">打开注册入口</a>
    </div>
    <p class="small muted">把工号和登记码私下交给注册人。两项匹配后可使用一次，岗位以这里的记录为准。</p>
    <form class="form-grid" @submit.prevent="save">
      <label class="field">工号<input v-model.trim="form.staffNumber" required minlength="2" maxlength="40" pattern="[A-Za-z0-9][A-Za-z0-9_\-]{1,39}"></label>
      <label class="field">自定登记码<input id="roster-code" v-model.trim="form.code" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label>
      <label class="field">岗位<select v-model="form.role"><option v-for="role in roles" :key="role" :value="role">{{ statusName(role) }}</option></select></label>
      <label class="field">有效期（天）<input v-model.number="form.validDays" type="number" required min="1" max="90"></label>
      <div class="action wide">
        <button :disabled="busy">保存到清单</button>
        <button type="button" class="secondary" :disabled="busy" @click="run(refresh)">刷新清单</button>
      </div>
    </form>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <RegistrationWorkbook kind="staff" :records="records" @saved="run(refresh)" />
    <p v-if="!rows.length && !busy" class="small muted">暂未添加开户资料。</p>
    <div v-for="entry in rows" :key="entry.staffNumber" class="row record">
      <div>
        <div><strong>{{ entry.staffNumber }}</strong> · {{ statusName(entry.role) }} · {{ states[entry.state] }}</div>
        <p class="small muted">到期 {{ chinaDateTime(entry.expiresAt) }}<template v-if="entry.accountName"> · 账号 {{ entry.accountName }}</template></p>
      </div>
      <div v-if="entry.state!=='USED'" class="action">
        <button type="button" class="secondary" :disabled="busy" @click="reset(entry)">重设</button>
        <button v-if="entry.state==='AVAILABLE'" type="button" class="secondary" :disabled="busy" @click="revoke(entry.staffNumber)">撤销</button>
      </div>
    </div>
  </section>
</template>
