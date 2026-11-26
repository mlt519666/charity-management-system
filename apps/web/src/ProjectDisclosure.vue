<script setup lang="ts">
import { ref } from 'vue'
import { api, errorMessage } from '../../shared/api'
import type { ProjectDetails } from '../../shared/api'

const props = defineProps<{ projectId: string }>()
const detail = ref<ProjectDetails>()
const loading = ref(false)
const failure = ref('')
const dateTime = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai',
})

function displayDate(value?: string) {
  const timestamp = Date.parse(value ?? '')
  return Number.isFinite(timestamp) ? dateTime.format(timestamp) : '暂无公示'
}

async function load() {
  if (loading.value) return
  loading.value = true
  failure.value = ''
  try {
    detail.value = await api<ProjectDetails>('/projects/' + props.projectId)
  } catch (error) {
    failure.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

function onToggle(event: Event) {
  if ((event.currentTarget as HTMLDetailsElement).open) void load()
}
</script>

<template>
  <details class="disclosure" @toggle="onToggle">
    <summary>查看项目详情与公示</summary>
    <p v-if="loading" class="muted" role="status">正在加载公示…</p>
    <div v-else-if="failure">
      <p class="error" role="alert">{{ failure }}</p>
      <button type="button" class="secondary" @click="load">重试</button>
    </div>
    <dl v-else-if="detail">
      <dt>备案编号</dt>
      <dd>{{ detail.filingNo || '暂无公示' }}</dd>
      <dt>募集时间（北京时间）</dt>
      <dd>{{ detail.startsAt && detail.endsAt ? displayDate(detail.startsAt) + ' 至 ' + displayDate(detail.endsAt) : '暂无公示' }}</dd>
      <dt>受益对象</dt>
      <dd>{{ detail.beneficiary || '暂无公示' }}</dd>
      <dt>善款预算</dt>
      <dd>{{ detail.budgetSummary || '暂无公示' }}</dd>
      <dt>项目进展</dt>
      <dd>{{ detail.progressSummary || '暂无公示' }}</dd>
      <dt>项目公示时间（北京时间）</dt>
      <dd>{{ displayDate(detail.publishedAt) }}</dd>
    </dl>
  </details>
</template>

<style scoped>
.disclosure { margin: .8rem 0; padding: .65rem 0; border-block: 1px solid #dce6da; }
summary { color: #275744; cursor: pointer; font-weight: 650; }
dl { margin: .65rem 0 0; }
dt { font-weight: 650; }
dd { margin: 0 0 .55rem; color: #526258; overflow-wrap: anywhere; }
</style>
