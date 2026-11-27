<template>
  <div class="workbench-sky" aria-hidden="true">
    <i v-for="i in 48" :key="i" :style="{
      left: ((i * 83.19) % 100) + '%', top: ((i*i*13.27) % 100) + '%',
      animationDelay: -(i % 13) / 2 + 's', '--size': 1 + i % 3 + 'px'
    }"></i>
  </div>
</template>
