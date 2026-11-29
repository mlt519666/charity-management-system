<script setup lang="ts">
import { reactive, ref } from 'vue'
import { errorMessage, post } from '../../shared/api'
import { portalUrl } from '../../shared/sessionGate'
const props=withDefaults(defineProps<{demoEnabled?:boolean}>(),{demoEnabled:false})
const mode = ref<'login'|'register'|'recover'>('login')
const code = ref('')
const notice = ref('')
const initialEnrollment = ref(false)
const remember=ref(false)
const params=new URLSearchParams(location.search)
const requested=params.get('identity')
const showId=params.get('show')
const stageLink=location.hash==='#stage'
  ? (showId && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(showId) ? '?show='+showId : '')+'#stage'
  : ''
const input = reactive({ account:'', password:'', nickname:'', ageBand:'ADULT', accepted:false,
  identity:requested==='org'||requested==='admin'?requested:'user',organization:'',creditCode:'',evidenceRef:'',validTo:'',staffCode:'',staffNumber:'' })
const busy = ref(false)
const failure = ref('')

function switchMode(next:typeof mode.value) {
  mode.value=next
  failure.value=''
  notice.value=''
  input.password=''
  code.value=''
  initialEnrollment.value=false
}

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
      await post('/auth/register',{...input,ageBand:input.identity==='user'?input.ageBand:null,validTo:input.validTo||null,
        staffNumber:initialEnrollment.value?null:input.staffNumber})
      if(input.identity==='org'){
        input.password=''
        mode.value='login'
        notice.value='已提交资质申请，审核通过后即可用组织方身份登录。'
        return
      }
    } else await post('/auth/login',{account:input.account,password:input.password,identity:input.identity,remember:remember.value})
    input.password = ''
    if (role==='org' || !role && input.identity==='org') location.assign(portalUrl('org'))
    else if (role==='admin'||role==='reviewer'||role==='finance'||role==='auditor'||!role&&input.identity==='admin') location.assign(portalUrl('admin'))
    else if(location.pathname==='/channel') location.reload()
    else {
      const destination=new URL(portalUrl('user')+stageLink,location.href)
      if(destination.href===location.href) location.reload()
      else location.assign(destination.href)
    }
  } catch (problem) {
    failure.value = errorMessage(problem)
  } finally { busy.value = false }
}
</script>

<template>
  <section id="login" class="card account-card" aria-labelledby="account-title">
    <h2 id="account-title">{{ mode === 'login' ? '登录 LINK公益' : mode === 'recover' ? '找回密码' : '注册 LINK公益账号' }}</h2>
    <p v-if="mode==='register' && input.identity==='org'" class="muted account-intro">请按资质管理员提供的登记资料填写。与清单匹配后，可提交开户审核。</p>
    <p v-else-if="mode==='register' && input.identity==='admin'" class="muted account-intro">填写管理员给你的工号和岗位登记码，岗位按开户清单分配。</p>
    <p v-else-if="mode==='recover'" class="muted account-intro">输入已保存或由管理员签发的恢复码。新签发的恢复码有效期为 24 小时，仅可使用一次。</p>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <form @submit.prevent="enter()">
      <div class="account-fields">
        <label v-if="mode!=='recover'" class="field">身份<select v-model="input.identity" @change="failure=''">
          <option value="user">普通用户</option><option value="org">组织方</option><option value="admin">平台人员</option>
        </select></label>
        <label class="field">账号名<input v-model.trim="input.account" required minlength="3" maxlength="40" autocomplete="username"></label>
        <label v-if="mode==='recover'" class="field">恢复码<input v-model.trim="code" required minlength="48" maxlength="48" autocomplete="off"></label>
        <label class="field">{{ mode==='recover'?'新密码':'密码' }}<input v-model="input.password" type="password" required minlength="8" maxlength="128" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"></label>
        <label v-if="mode==='login'" class="check wide"><input v-model="remember" type="checkbox">记住此设备，14 天内免登录</label>
        <template v-if="mode === 'register'">
          <label class="field">昵称<input v-model.trim="input.nickname" required maxlength="40"></label>
          <label v-if="input.identity==='user'" class="field">年龄段<select v-model="input.ageBand"><option value="ADULT">成年人</option><option value="TEEN">14 至 17 岁</option><option value="U14">未满 14 岁</option></select></label>
          <template v-if="input.identity==='org'">
            <label class="field">机构名称<input v-model.trim="input.organization" required maxlength="150"></label>
            <label class="field">统一社会信用代码<input v-model.trim="input.creditCode" required minlength="18" maxlength="18"></label>
            <label class="field">资质材料编号<input v-model.trim="input.evidenceRef" required maxlength="500"></label>
            <label class="field">资质有效期<input v-model="input.validTo" type="date" required></label>
          </template>
          <template v-if="input.identity==='admin'">
            <label v-if="!initialEnrollment" class="field">工号<input v-model.trim="input.staffNumber" required minlength="2" maxlength="40"></label>
            <label class="field">{{ initialEnrollment ? '初始化登记码' : '岗位登记码' }}
              <input v-model.trim="input.staffCode" type="password" required maxlength="128" autocomplete="off">
            </label>
            <label class="check"><input v-model="initialEnrollment" type="checkbox">使用已领取的一次性初始化登记码</label>
          </template>
          <label class="check wide"><input v-model="input.accepted" required type="checkbox">我同意使用测试数据</label>
        </template>
      </div>
      <div class="account-actions">
        <button :disabled="busy">{{ mode === 'login' ? '登录' : mode === 'recover' ? '重置密码' : input.identity==='org'?'提交开户申请':'注册并进入' }}</button>
        <button v-if="mode==='login'" type="button" class="secondary" :disabled="busy" @click="switchMode('recover')">忘记密码</button>
        <button v-else type="button" class="secondary" :disabled="busy" @click="switchMode('login')">返回登录</button>
      </div>
      <button v-if="mode==='login'" type="button" class="account-register" :disabled="busy" @click="switchMode('register')">注册账号</button>
      <div v-if="props.demoEnabled && mode==='login'" class="account-demo" aria-label="演示入口">
          <button type="button" class="secondary" :disabled="busy" @click="enter('user')">进入演示用户</button>
          <button type="button" class="secondary" :disabled="busy" @click="enter('other-user')">进入第二演示用户</button>
          <button type="button" class="secondary" :disabled="busy" @click="enter('org')">进入演示组织方</button>
          <button type="button" class="secondary" :disabled="busy" @click="enter('admin')">进入演示平台</button>
      </div>
    </form>
  </section>
</template>
