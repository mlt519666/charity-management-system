<script setup lang="ts">
import LocalLogin from './LocalLogin.vue'
import RiverHero from './RiverHero.vue'
import './game.css'
defineProps<{demoEnabled:boolean}>()
const show=location.hash==='#stage'?new URLSearchParams(location.search).get('show'):null
const listeningUrl='/?listen='+encodeURIComponent(show??'')
</script>
<template>
  <main class="shell game-channel account-page">
    <RiverHero stop="home" ambient />
    <header><strong class="brand">✦ LINK公益</strong><a :href="listeningUrl">往期配乐</a></header>
    <LocalLogin :demo-enabled="demoEnabled" />
  </main>
</template>
