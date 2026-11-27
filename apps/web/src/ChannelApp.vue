<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, ApiError, errorMessage, money, post, statusName } from '../../shared/api'
import type { Result } from '../../shared/api'
import RiverHero from './RiverHero.vue'
import './game.css'

const handoff = new URLSearchParams(window.location.search).get('handoff')
const result = ref<Result>()
const payment = ref('50.00')
const units = ref(1)
const refund = ref('20.00')
const busy = ref(false)
const failure = ref('')
const message = ref('')
const endpoint = '/demo/channel/handoffs/' + encodeURIComponent(handoff ?? '')
const refundStorageKey = 'charity:pending-refund:' + handoff
type PendingRefund = { key: string; amountFen: string; refundedBefore: string }

function pendingRefund(): PendingRefund | null {
  const stored = sessionStorage.getItem(refundStorageKey)
  return stored ? JSON.parse(stored) as PendingRefund : null
}

function toFen(yuan: string): string {
  if (!/^[0-9]{1,5}(\.[0-9]{1,2})?$/.test(yuan)) throw new Error('请输入最多两位小数的金额')
  const [whole, decimal = ''] = yuan.split('.')
  const fen = BigInt(whole) * 100n + BigInt(decimal.padEnd(2, '0'))
  if (fen <= 0n || fen > 1000000n) throw new Error('金额范围为 0.01 至 10,000 元')
  return fen.toString()
}
async function refresh() {
  if (!handoff) throw new Error('缺少渠道关联号，请从公益项目发起')
  const previousStatus = result.value?.status
  result.value = await api<Result>('/me/handoffs/' + encodeURIComponent(handoff))
  const pending = pendingRefund()
  const donation = result.value.donation
  if (pending && donation && pending.refundedBefore !== donation.refundedFen) {
    sessionStorage.removeItem(refundStorageKey)
    message.value = donation.netFen === '0'
      ? '模拟捐赠已全额退款，净额 ¥0.00。'
      : '退款状态已更新，当前净额 ' + money(donation.netFen) + '。'
  } else if (previousStatus === 'PENDING' && result.value.status === 'CONFIRMED' && donation) {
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
function pay() {
  return run(async () => {
    const unitFen = result.value?.unitFen
    const amountFen = unitFen ? (BigInt(unitFen) * BigInt(units.value)).toString() : toFen(payment.value)
    if (BigInt(amountFen) > 1000000n) throw new Error('单笔模拟捐赠上限为 10,000 元')
    await post(endpoint + '/payment', { amountFen })
    message.value = '模拟渠道已提交支付事件。'
    await waitFor(value => value.status !== 'PENDING')
  })
}
function sendRefund(full: boolean) {
  return run(async () => {
    const record = result.value?.donation
    if (!record) return
    const amountFen = full ? record.netFen : toFen(refund.value)
    if (result.value?.unitFen && BigInt(amountFen) % BigInt(result.value.unitFen) !== 0n) {
      throw new Error('按份项目需按整份退款')
    }
    if (BigInt(amountFen) > BigInt(record.netFen)) throw new Error('退款不能超过剩余净额')
    const pending = pendingRefund()
    if (pending && pending.amountFen !== amountFen) {
      throw new Error('上一笔退款仍在确认，请先刷新渠道结果')
    }
    const attempt = pending ?? { key: crypto.randomUUID(), amountFen, refundedBefore: record.refundedFen }
    sessionStorage.setItem(refundStorageKey, JSON.stringify(attempt))
    try {
      await post(endpoint + '/refunds', { amountFen }, attempt.key)
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
        sessionStorage.removeItem(refundStorageKey)
      }
      throw error
    }
    message.value = '模拟渠道已提交退款事件。'
    await waitFor(value => value.donation?.refundedFen !== record.refundedFen)
  })
}
</script>

<template>
  <div class="shell narrow game-channel">
    <RiverHero stop="timeline" ambient />
    <header><strong class="brand">模拟捐赠渠道</strong><a href="/">返回公益服务</a></header>
    <main>
      <section class="hero">
        <h1>{{ result && result.status !== 'PENDING' ? '模拟捐赠结果' : '确认模拟捐赠' }}</h1>
        <p class="muted">本页面不会发起扣款。</p>
      </section>
      <p v-if="failure" class="error" role="alert">{{ failure }}</p>
      <p v-if="message" class="notice" role="status">{{ message }}</p>
      <form v-if="result?.status === 'PENDING'" class="card stack" @submit.prevent="pay">
        <h2>{{ result.projectTitle }}</h2>
        <template v-if="result.unitFen">
          <label for="units">捐赠份数 · 每份 {{ money(result.unitFen) }}</label>
          <input id="units" v-model.number="units" class="amount" type="number" required min="1" step="1">
        </template>
        <template v-else>
          <label for="payment">捐赠金额（元）</label>
          <input id="payment" v-model.trim="payment" class="amount" inputmode="decimal" required>
        </template>
        <div><button :disabled="busy" type="submit">确认模拟支付</button></div>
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
      <form v-if="result?.donation && result.donation.netFen !== '0'" class="card stack" @submit.prevent="sendRefund(false)">
        <label for="refund">退款金额（元）</label>
        <input id="refund" v-model.trim="refund" class="amount" inputmode="decimal" required>
        <div class="action">
          <button :disabled="busy" type="submit">模拟部分退款</button>
          <button class="secondary" :disabled="busy" type="button" @click="sendRefund(true)">退还剩余金额</button>
        </div>
      </form>
      <button class="secondary" :disabled="busy" @click="run(refresh)">刷新渠道结果</button>
    </main>
  </div>
</template>
