import { createApp } from 'vue'
import App from './App.vue'
import '../../shared/theme.css'
import { authorize } from '../../shared/sessionGate'

authorize('admin').then(current=>{if(current)createApp(App,{allowSwitch:current.demoEnabled&&!current.registered,registered:current.registered}).mount('#app')})
  .catch(()=>{document.querySelector('#app')!.textContent='暂时无法连接账号服务，请刷新重试。'})
