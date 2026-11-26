import { createApp } from 'vue'
import '../../shared/theme.css'

const root = window.location.pathname === '/channel'
  ? import('./ChannelApp.vue')
  : import('./App.vue')
root.then(({ default: App }) => createApp(App).mount('#app'))
