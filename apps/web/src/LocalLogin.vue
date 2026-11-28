<script setup lang="ts">
import { reactive, ref } from 'vue'
import { errorMessage, post } from '../../shared/api'
import { portalUrl } from '../../shared/sessionGate'
const props=withDefaults(defineProps<{demoEnabled?:boolean}>(),{demoEnabled:false})
const mode = ref<'login'|'register'|'recover'>('login')
const code = ref('')
const notice = ref('')
const requested=new URLSearchParams(location.search).get('identity')
const input = reactive({ account:'', password:'', nickname:'', ageBand:'ADULT', accepted:false,
  identity:requested==='org'||requested==='admin'?requested:'user',organization:'',creditCode:'',evidenceRef:'',validTo:'',staffCode:'' })
const busy = ref(false)
const failure = ref('')

async function enter(role?: string) {
  busy.value = true
  failure.value = ''
  try {
    if (role) await post('/demo/session',{ role })
    else if (mode.value === 'recover') {
      await post('/auth/recover',{account:input.account,code:code.value,password:input.password})
      code.value=''
      input.password=''
      mode.value='login'
      notice.value='密码已重置，请用新密码登录。'
      return
    }
    else if (mode.value === 'register') {
      await post('/auth/register',{...input,validTo:input.validTo||null})
      if(input.identity==='org'){
        input.password=''
        mode.value='login'
        notice.value='已提交资质申请，审核通过后即可用组织方身份登录。'
        return
      }
    } else await post('/auth/login',{account:input.account,password:input.password,identity:input.identity})
    input.password = ''
    if (role==='org' || !role && input.identity==='org') location.assign(portalUrl('org'))
    else if (role==='admin'||role==='reviewer'||role==='finance'||role==='auditor'||!role&&input.identity==='admin') location.assign(portalUrl('admin'))
    else if(location.pathname==='/channel') location.reload()
    else location.assign(portalUrl('user'))
  } catch (problem) {
    failure.value = errorMessage(problem)
  } finally { busy.value = false }
}
</script>

<template>
  <section id="login" class="card">
    <div class="row"><h2>{{ mode === 'login' ? '登录 LINK公益' : mode === 'recover' ? '找回密码' : '注册 LINK公益账号' }}</h2>
      <button class="secondary" type="button" :disabled="busy" @click="mode = mode === 'login' ? 'register' : 'login'">{{ mode === 'login' ? '注册账号' : '返回登录' }}</button>
    </div>
    <p class="muted">请选择账号对应的身份。组织方需提交资质，平台人员需使用分配的工号登记码。</p>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="mode==='recover'">输入在隐私设置保存的恢复码，或向管理员领取。新签发的恢复码有效期为 24 小时，仅可使用一次。</p>
    <form @submit.prevent="enter()">
      <div class="form-grid">
        <label v-if="mode!=='recover'" class="field">身份<select v-model="input.identity">
          <option value="user">普通用户</option><option value="org">组织方</option><option value="admin">平台人员</option>
        </select></label>
        <label class="field">账号名<input v-model.trim="input.account" required minlength="3" maxlength="40" autocomplete="username"></label>
        <label v-if="mode==='recover'" class="field">恢复码<input v-model.trim="code" required minlength="48" maxlength="48" autocomplete="off"></label>
        <label class="field">{{ mode==='recover'?'新密码':'密码' }}<input v-model="input.password" type="password" required minlength="8" maxlength="128" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"></label>
        <template v-if="mode === 'register'">
          <label class="field">昵称<input v-model.trim="input.nickname" required maxlength="40"></label>
          <label class="field">年龄段<select v-model="input.ageBand"><option value="ADULT">成年人</option><option value="TEEN">14 至 17 岁</option><option value="U14">未满 14 岁</option></select></label>
          <template v-if="input.identity==='org'">
            <label class="field">机构名称<input v-model.trim="input.organization" required maxlength="150"></label>
            <label class="field">统一社会信用代码<input v-model.trim="input.creditCode" required minlength="18" maxlength="18"></label>
            <label class="field">资质材料编号<input v-model.trim="input.evidenceRef" required maxlength="500"></label>
            <label class="field">资质有效期<input v-model="input.validTo" type="date" required></label>
          </template>
          <label v-if="input.identity==='admin'" class="field">工号登记码<input v-model.trim="input.staffCode" required maxlength="128" autocomplete="off"></label>
          <label class="check wide"><input v-model="input.accepted" required type="checkbox">我同意使用测试数据。未成年账号每笔模拟捐赠最多 100 元。</label>
        </template>
      </div>
      <div class="action">
        <button :disabled="busy">{{ mode === 'login' ? '登录' : mode === 'recover' ? '重置密码' : input.identity==='org'?'提交开户申请':'注册并进入' }}</button>
        <button v-if="mode==='login'" type="button" class="secondary" @click="mode='recover'">忘记密码</button>
        <template v-if="props.demoEnabled && mode==='login'">
          <button type="button" class="secondary" :disabled="busy" @click="enter('user')">进入演示用户</button>
          <button type="button" class="secondary" :disabled="busy" @click="enter('other-user')">进入第二演示用户</button>
          <button type="button" class="secondary" :disabled="busy" @click="enter('org')">进入演示组织方</button>
          <button type="button" class="secondary" :disabled="busy" @click="enter('admin')">进入演示平台</button>
        </template>
      </div>
    </form>
  </section>
</template>
