<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { api, errorMessage, post } from '../../shared/api'
import RegistrationWorkbook from './RegistrationWorkbook.vue'

type Profile={creditCode:string;organization:string;evidenceRef:string;validTo:string;enabled:boolean}
const blank:Profile={creditCode:'',organization:'',evidenceRef:'',validTo:'',enabled:true}
const form=reactive({...blank})
const editing=ref('')
const rows=ref<Profile[]>([])
const records=computed(()=>rows.value.map(row=>[row.creditCode,row.organization,row.evidenceRef,row.validTo,row.enabled?'允许注册':'暂停注册']))
const busy=ref(false), failure=ref(''), notice=ref('')
const endpoint='/admin/organization-registration-profiles'
async function run(action:()=>Promise<void>) {
  if (busy.value) return
  busy.value=true
  failure.value=''
  notice.value=''
  try { await action() }
  catch(error) { failure.value=errorMessage(error) }
  finally { busy.value=false }
}
async function refresh() { rows.value=await api<Profile[]>(endpoint) }
function save() {
  return run(async()=>{
    if(editing.value) await api(endpoint+'/'+encodeURIComponent(editing.value),{method:'PUT',body:JSON.stringify(form)})
    else await post(endpoint,{...form})
    clear()
    await refresh()
    notice.value='组织方资料已保存。'
  })
}
function clear() { editing.value='';Object.assign(form,blank) }
function edit(row:Profile) { editing.value=row.creditCode;Object.assign(form,row) }
function toggle(row:Profile) {
  return run(async()=>{
    await post(endpoint+'/'+encodeURIComponent(row.creditCode)+'/enabled',{enabled:!row.enabled})
    await refresh()
    if(editing.value===row.creditCode)clear()
  })
}
onMounted(()=>void run(refresh))
</script>

<template>
  <section class="card" aria-labelledby="organization-roster-title">
    <h2 id="organization-roster-title">组织方注册资料</h2>
    <p class="small muted">只有启用且在有效期内的清单条目可以提交组织方开户申请。匹配后仍须由平台审核。可以导出完整清单、编辑现有资料或暂停该机构的新注册。</p>
    <form class="form-grid" @submit.prevent="save">
      <label class="field">统一社会信用代码<input v-model.trim="form.creditCode" required pattern="[A-Za-z0-9]{18}" maxlength="18"></label>
      <label class="field">机构名称<input v-model.trim="form.organization" required maxlength="150"></label>
      <label class="field">资质材料编号<input v-model.trim="form.evidenceRef" required maxlength="500"></label>
      <label class="field">资质有效期<input v-model="form.validTo" type="date" required></label>
      <div class="action wide">
        <button :disabled="busy">保存资料</button>
        <button type="button" class="secondary" :disabled="busy" @click="clear">清空表单</button>
      </div>
    </form>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <RegistrationWorkbook kind="organizations" :records="records" @saved="run(refresh)" />
    <p v-if="!rows.length && !busy" class="small muted">尚未录入组织方资料。</p>
    <div v-for="row in rows" :key="row.creditCode" class="row record">
      <div><strong>{{ row.organization }}</strong><p class="small muted">{{ row.creditCode }} · {{ row.evidenceRef }} · 有效至 {{ row.validTo }} · {{row.enabled?'允许注册':'暂停注册'}}</p></div>
      <div class="action">
        <button type="button" class="secondary" :disabled="busy" @click="edit(row)">编辑</button>
        <button type="button" class="secondary" :disabled="busy" @click="toggle(row)">{{row.enabled?'暂停注册':'恢复注册'}}</button>
      </div>
    </div>
  </section>
</template>
