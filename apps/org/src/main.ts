import { createApp } from 'vue'
import App from './App.vue'
import '../../shared/theme.css'
import { authorize } from '../../shared/sessionGate'

authorize('org').then(current=>{if(current)createApp(App).mount('#app')})
  .catch(()=>{document.querySelector('#app')!.textContent='暂时无法连接账号服务，请刷新重试。'})
