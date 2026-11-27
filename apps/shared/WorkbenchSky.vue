<script setup lang="ts">
import {onMounted,onUnmounted,ref} from 'vue'
const host=ref<HTMLElement>(), control=ref<HTMLButtonElement>()
const ready=ref(false), warm=ref(false)
let sky:ReturnType<typeof import('./workbenchSky').createSky>|undefined
let disposed=false
function changeLight(){warm.value=!warm.value;sky?.light(warm.value)}
onMounted(async()=>{
  try{
    const {createSky}=await import('./workbenchSky')
    if(!disposed && host.value && control.value){
      sky=createSky(host.value,control.value,()=>{ready.value=true})
      sky.light(warm.value)
    }
  }catch{ /* The moon control retains its CSS appearance without WebGL. */ }
})
onUnmounted(()=>{disposed=true;sky?.dispose()})
</script>
<template>
  <div ref="host" class="workbench-sky" aria-hidden="true"></div>
  <button ref="control" class="workbench-moon" :class="{'moon-rendered':ready,'moon-warm':warm}"
    type="button" aria-label="切换月光" :aria-pressed="warm" title="切换月光" @click="changeLight"></button>
</template>
