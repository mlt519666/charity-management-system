import { createApp } from 'vue'
import '../../shared/theme.css'

const root = import.meta.env.VITE_PAGES_DEMO === 'true'
  ? import('./PagesDemo.vue')
  : window.location.pathname === '/channel'
  ? import('./ChannelApp.vue')
  : import('./App.vue')
root.then(({ default: App }) => createApp(App).mount('#app'))
