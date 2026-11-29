<script setup lang="ts">
import StageMusicArchive from './StageMusicArchive.vue'
defineProps<{requestedId?:string}>()
</script>

<template>
  <div class="shell listening-page">
    <header><a class="brand" href="/">LINK公益</a><a class="secondary" href="/#stage">进入大舞台</a></header>
    <main class="card">
      <h1>星河大舞台</h1>
      <StageMusicArchive :requested-id="requestedId" />
    </main>
  </div>
</template>

<style scoped>
.listening-page { width:min(100% - 2rem,36rem); margin-inline:auto; }
header { display:flex; align-items:center; justify-content:space-between; gap:.75rem; }
main { margin-top:1rem; }
h1 { font-size:clamp(1.45rem,5vw,2rem); margin:0 0 1rem; }
</style>
