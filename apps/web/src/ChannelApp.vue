<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, chinaDateTime, toFen, errorMessage, money, post, statusName } from '../../shared/api'
import type { Result } from '../../shared/api'
import RiverHero from './RiverHero.vue'
import './game.css'

const handoff = new URLSearchParams(window.location.search).get('handoff')
const show = handoff && sessionStorage.getItem('stage-handoff:'+handoff)
const result = ref<Result>()
const payment = ref('50.00')
const units = ref(1)
const confirmation = ref<{ amount: string; time: string }>()
const busy = ref(false)
const failure = ref('')
const message = ref('')
const endpoint = '/demo/channel/handoffs/' + encodeURIComponent(handoff ?? '')
async function refresh() {
  if (!handoff) throw new Error('缺少渠道关联号，请从公益项目发起')
  const previousStatus = result.value?.status
  result.value = await api<Result>('/me/handoffs/' + encodeURIComponent(handoff))
  const donation = result.value.donation
  if (previousStatus === 'PENDING' && result.value.status === 'CONFIRMED' && donation) {
    message.value = '模拟捐赠已确认，金额 ' + money(donation.paidFen) + '。'
  } else if (result.value.status === 'FAILED') {
    message.value = ''
  }
}
async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  failure.value = ''
  message.value = ''
  try { await action() } catch (error) { failure.value = errorMessage(error) }
  finally { busy.value = false }
}
onMounted(() => run(refresh))

async function waitFor(check: (value: Result) => boolean) {
  for (let attempt = 0; attempt < 15; attempt += 1) {
    await refresh()
    if (result.value && check(result.value)) return
    await new Promise(resolve => setTimeout(resolve, 300))
  }
  message.value = '渠道已接收，仍在确认。可稍后刷新查看结果。'
}
function reviewPayment() {
  failure.value = ''
  try {
    const unitFen = result.value?.unitFen
    const amount = unitFen ? (BigInt(unitFen) * BigInt(units.value)).toString() : toFen(payment.value)
    if (result.value?.ageBand !== 'ADULT' && BigInt(amount) > 10000n) throw new Error('未成年用户每笔模拟捐赠最多 100 元')
    confirmation.value = { amount, time: new Date().toISOString() }
  } catch (error) { failure.value = errorMessage(error) }
}
function pay() {
  return run(async () => {
    const amount = confirmation.value?.amount
    if (!amount) return
    await post(endpoint + '/payment', { amountFen: amount })
    confirmation.value = undefined
    await waitFor(value => value.status !== 'PENDING')
  })
}
</script>

<template>
  <div class="shell narrow game-channel">
    <RiverHero stop="timeline" ambient />
    <header><strong class="brand">模拟捐赠渠道</strong><a :href="show?'/?show='+encodeURIComponent(show)+'#stage':'/'">{{show?'返回星河大舞台':'返回公益服务'}}</a></header>
    <main>
      <section class="hero">
        <h1>{{ result && result.status !== 'PENDING' ? '模拟捐赠结果' : '确认模拟捐赠' }}</h1>
        <p class="muted">本页面不会发起扣款。</p>
      </section>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
      <form v-if="result?.status === 'PENDING'" class="card stack" @submit.prevent="reviewPayment">
        <h2>{{ result.projectTitle }}</h2>
        <template v-if="result.unitFen">
          <label for="units">捐赠份数 · 每份 {{ money(result.unitFen) }}</label>
          <input id="units" v-model.number="units" class="amount" type="number" required min="1" step="1">
        </template>
        <template v-else>
          <label for="payment">捐赠金额（元）</label>
          <input id="payment" v-model.trim="payment" class="amount" inputmode="decimal" required>
        </template>
        <div><button :disabled="busy" type="submit">核对捐赠信息</button></div>
      </form>
      <p v-if="result?.status === 'FAILED'" class="error" role="alert">模拟捐赠未确认。请返回项目页核对金额、余量和募集状态后重试。</p>
      <section v-if="result?.donation" class="card">
        <div class="row"><h2>{{ result.donation.title }}</h2><span class="tag">{{ statusName(result.status) }}</span></div>
        <div class="stats">
          <div>已确认 <strong>{{ money(result.donation.paidFen) }}</strong></div>
          <div>已退款 <strong>{{ money(result.donation.refundedFen) }}</strong></div>
          <div>净额 <strong>{{ money(result.donation.netFen) }}</strong></div>
        </div>
      </section>
      <dialog v-if="confirmation" open class="card donation-confirm" aria-labelledby="donation-confirm-title">
        <h2 id="donation-confirm-title">确认模拟捐赠</h2>
        <dl>
          <dt>金额</dt><dd>{{ money(confirmation.amount) }}</dd>
          <dt>时间</dt><dd>{{ chinaDateTime(confirmation.time) }}</dd>
          <dt>项目</dt><dd>{{ result?.projectTitle }}</dd>
          <dt>组织方</dt><dd>{{ result?.organization }}</dd>
        </dl>
        <p>提交后由渠道确认。退款记录可在此查看。</p>
        <button type="button" :disabled="busy" @click="pay">确认提交</button>
        <button class="secondary" type="button" :disabled="busy" @click="confirmation = undefined">返回修改</button>
      </dialog>
      <button class="secondary" :disabled="busy" @click="run(refresh)">刷新渠道结果</button>
    </main>
  </div>
</template>

<style scoped>
.donation-confirm{position:fixed;inset:0;margin:auto;z-index:10;max-width:min(90vw,30rem);color:#eff7ff;background:#15243b}
</style>
