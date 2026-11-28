<script setup lang="ts">
import { reactive, ref } from 'vue'
import { errorMessage, post } from '../../shared/api'
const emit = defineEmits<{ entered: [] }>()
const mode = ref<'login'|'register'|'recover'>('login')
const code = ref('')
const notice = ref('')
const input = reactive({ account:'', password:'', nickname:'', ageBand:'ADULT', accepted:false })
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
    else if (mode.value === 'register') await post('/auth/register',input)
    else await post('/auth/login',{ account:input.account,password:input.password })
    input.password = ''
    emit('entered')
  } catch (problem) {
    failure.value = errorMessage(problem)
  } finally { busy.value = false }
}
</script>

<template>
  <section id="login" class="card">
    <div class="row"><h2>{{ mode === 'login' ? '登录小猪家园' : mode === 'recover' ? '找回密码' : '注册本地测试账号' }}</h2>
      <button class="secondary" type="button" :disabled="busy" @click="mode = mode === 'login' ? 'register' : 'login'">{{ mode === 'login' ? '注册账号' : '返回登录' }}</button>
    </div>
    <p class="muted">本地演示使用测试账号。请选择演示身份，或注册自己的测试账号。</p>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="mode==='recover'">输入曾在隐私设置生成的一次性恢复码。成功重置后该码失效。</p>
    <form @submit.prevent="enter()">
      <div class="form-grid">
        <label class="field">账号名<input v-model.trim="input.account" required minlength="3" maxlength="40" autocomplete="username"></label>
        <label v-if="mode==='recover'" class="field">恢复码<input v-model.trim="code" required minlength="48" maxlength="48" autocomplete="off"></label>
        <label class="field">{{ mode==='recover'?'新密码':'密码' }}<input v-model="input.password" type="password" required minlength="8" maxlength="128" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"></label>
        <template v-if="mode === 'register'">
          <label class="field">昵称<input v-model.trim="input.nickname" required maxlength="40"></label>
          <label class="field">年龄段<select v-model="input.ageBand"><option value="ADULT">成年人</option><option value="TEEN">14 至 17 岁</option><option value="U14">未满 14 岁</option></select></label>
          <label class="check wide"><input v-model="input.accepted" required type="checkbox">我同意使用测试数据。未成年账号每笔模拟捐赠最多 100 元。</label>
        </template>
      </div>
      <div class="action">
        <button :disabled="busy">{{ mode === 'login' ? '登录' : mode === 'recover' ? '重置密码' : '注册并进入' }}</button>
        <button v-if="mode==='login'" type="button" class="secondary" @click="mode='recover'">忘记密码</button>
        <button type="button" class="secondary" :disabled="busy" @click="enter('user')">进入演示用户</button>
        <button type="button" class="secondary" :disabled="busy" @click="enter('other-user')">进入第二演示用户</button>
      </div>
    </form>
  </section>
</template>
