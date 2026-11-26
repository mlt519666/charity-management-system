<script setup lang="ts">
import { ref } from 'vue'
defineProps<{ busy: boolean }>()
const emit = defineEmits<{ decide: [decision: string, note: string] }>()
const note = ref('')
</script>

<template>
  <div class="horizontal">
    <label class="field">审核意见<input v-model.trim="note" maxlength="500" placeholder="驳回时必填"></label>
    <button :disabled="busy" @click="emit('decide', 'APPROVE', note)">通过</button>
    <button class="secondary" :disabled="busy || !note" @click="emit('decide', 'REJECT', note)">驳回</button>
  </div>
</template>
