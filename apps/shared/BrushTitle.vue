<script setup lang="ts">
import {onMounted,ref} from 'vue'
import {paintTitle} from './brushTitle'
const props=defineProps<{title:string}>()
const canvas=ref<HTMLCanvasElement>()
const painted=ref(false)
onMounted(()=>{if(canvas.value)painted.value=paintTitle(canvas.value,props.title)})
</script>
<template>
  <h1 class="brush-title" :class="{'is-painted':painted}" :aria-label="title">
    <span aria-hidden="true">{{ title }}</span><canvas ref="canvas" aria-hidden="true"></canvas>
  </h1>
</template>
