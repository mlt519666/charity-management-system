import { createApp } from 'vue'
import '../../shared/theme.css'
import { session } from '../../shared/sessionGate'

async function mount(){
  if(import.meta.env.VITE_PAGES_DEMO==='true'){
    createApp((await import('./PagesDemo.vue')).default).mount('#app')
    return
  }
  const current=await session()
  const identity=new URLSearchParams(location.search).get('identity')
  if(current.role!=='user' || identity){
    createApp((await import('./AccountGate.vue')).default,{demoEnabled:current.demoEnabled}).mount('#app')
    return
  }
  const root=location.pathname==='/channel'?await import('./ChannelApp.vue'):await import('./App.vue')
  createApp(root.default).mount('#app')
}
mount().catch(()=>{document.querySelector('#app')!.textContent='暂时无法连接账号服务，请刷新重试。'})
