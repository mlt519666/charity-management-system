<script setup lang="ts">
import {onMounted,onUnmounted,ref,watch} from 'vue'
const props=defineProps<{outfit?:string|null}>()
const host=ref<HTMLElement>()
let portrait:ReturnType<typeof import('./riverWorld').createPigPortrait>|undefined
let closed=false
onMounted(async()=>{
  try{
    const {createPigPortrait}=await import('./riverWorld')
    if(closed || !host.value)return
    portrait=createPigPortrait(host.value)
    portrait.show(props.outfit)
  }catch{ /* Keep the visible text fallback if WebGL is unavailable. */ }
})
watch(()=>props.outfit,value=>portrait?.show(value))
onUnmounted(()=>{closed=true;portrait?.dispose()})
</script>
<template>
  <div ref="host" class="pig-portrait" role="img" aria-label="小猪正面肖像"><span aria-hidden="true">🐷</span></div>
</template>
