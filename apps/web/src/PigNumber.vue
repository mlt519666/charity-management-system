<script setup lang="ts">
import { onUnmounted, ref } from 'vue'

const props = defineProps<{ number: string }>()
const field = ref<HTMLInputElement>()
const feedback = ref('')
let timer: number | undefined

async function copy() {
  try {
    await navigator.clipboard.writeText(props.number)
    feedback.value = '已复制'
  } catch {
    field.value?.focus()
    field.value?.select()
    let copied = false
    try { copied = document.execCommand('copy') }
    catch { /* The selection is still available for manual copy. */ }
    feedback.value = copied ? '已复制' : '已选中，可手动复制'
  }
  window.clearTimeout(timer)
  timer = window.setTimeout(() => { feedback.value = '' }, 2400)
}
onUnmounted(() => window.clearTimeout(timer))
</script>

<template>
  <div class="pig-number">
    <label>小猪编号<input ref="field" :value="number" readonly size="15"></label>
    <button class="secondary" type="button" aria-label="复制小猪编号" @click="copy">复制</button>
    <span v-if="feedback" role="status">{{ feedback }}</span>
  </div>
</template>
