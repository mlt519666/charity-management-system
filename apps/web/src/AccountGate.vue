<script setup lang="ts">
import LocalLogin from './LocalLogin.vue'
import RiverHero from './RiverHero.vue'
import './game.css'
defineProps<{demoEnabled:boolean}>()
</script>
<template>
  <main class="shell game-channel account-page">
    <RiverHero stop="home" ambient />
    <header><strong class="brand">✦ LINK公益</strong></header>
    <LocalLogin :demo-enabled="demoEnabled" />
  </main>
</template>
