<script setup lang="ts">
import {ref,watch} from 'vue'
import RiverHero from './RiverHero.vue'
import WorkbenchSky from '../../shared/WorkbenchSky.vue'
import BrushTitle from '../../shared/BrushTitle.vue'
import {riverStations,type RiverStop} from './riverStations'
import './game.css'
import '../../shared/workbench.css'
const role=ref('user'), stop=ref<RiverStop>('home'), panel=ref(''), notice=ref('')
const saved=JSON.parse(localStorage.getItem('link-pages-v1')||'{"points":10,"paid":0,"wishes":[]}')
const state=ref<{points:number;paid:number;wishes:string[]}>(saved)
const text=ref(''),amount=ref(10),feeding=ref<{delta:number;promoted:boolean}>()
watch(state,()=>localStorage.setItem('link-pages-v1',JSON.stringify(state.value)),{deep:true})
function feed(){state.value.points+=10;feeding.value={delta:10,promoted:state.value.points%100===0};notice.value='小猪吃饱啦，成长值 +10'}
const org=['募集看板','项目草稿','机构认证','进展与结项']
const admin=['工作台','项目与机构','财务与票据','内容与工单','用户与规则','审计日志']
function open(id:string){panel.value=id}
</script>
<template>
 <div class="shell" :class="role==='user'?'game-shell':'star-workbench'">
  <WorkbenchSky v-if="role!=='user'"/>
  <header><strong>✦ LINK公益</strong><nav aria-label="切换演示端"><button @click="role='user';panel=''">用户端</button><button @click="role='org';panel=''">组织方</button><button @click="role='admin';panel=''">平台后台</button></nav></header>
  <p class="preview-note">在线交互演示 · 数据仅保存在当前浏览器 · 所有金额均为模拟</p>
  <template v-if="role==='user'">
   <nav class="river-map"><button v-for="s in riverStations" :key="s.id" @click="stop=s.id;panel=s.id">{{s.icon}} {{s.name}}</button></nav>
   <RiverHero :stop="stop" :feeding="feeding" :can-feed="true" :projects="[{id:'books',label:'社区图书角'}]" @feed="feed" @open="target=>open(target.kind==='seat'?'stage':target.id)"/>
   <main><section v-if="panel" class="card">
    <button class="secondary" @click="panel=''">回到河岸 ×</button>
    <h2>{{riverStations.find(s=>s.id===panel)?.name||'社区图书角'}}</h2>
    <template v-if="panel==='home'||panel==='privacy'"><p>成长值 {{state.points}} · {{state.points>=100?'公益伙伴':'成长小猪'}}</p><button @click="feed">喂养小猪</button><p>每次体验喂养增加 10 点，刷新页面后保留。</p></template>
    <template v-else-if="panel==='wish'||panel==='lantern'"><label>写下你的心愿<textarea v-model="text" maxlength="200"></textarea></label><button :disabled="!text.trim()" @click="state.wishes.push(text);text='';notice='心愿已保存到当前浏览器'">保存心愿</button><p v-for="w in state.wishes" :key="w">{{w}}</p></template>
    <template v-else-if="panel==='timeline'||panel==='receipts'"><p>模拟捐赠净额 ¥{{state.paid.toFixed(2)}}</p><p v-if="!state.paid">尚无有效模拟捐赠</p></template>
    <template v-else-if="panel==='stage'"><p>可过桥查看 3D 舞台。募捐演出、座位和成长值由完整服务同步。</p></template>
    <template v-else><p>为社区孩子添一间图书角。体验模拟捐赠和退款，结果保存在当前浏览器。</p><label>模拟金额（元）<input v-model.number="amount" type="number" min="1" max="10000"></label><button :disabled="!Number.isFinite(amount)||amount<=0||amount>10000" @click="state.paid+=amount;notice='模拟捐赠成功'">模拟捐赠</button><button :disabled="!state.paid" @click="state.paid=0;notice='模拟金额已全额退回'">模拟全额退款</button></template>
   </section></main>
  </template>
  <main v-else><section class="hero"><BrushTitle :title="role==='org'?'LINK公益中心项目管理':'LINK公益平台管理'"/><nav class="star-planks"><button v-for="name in role==='org'?org:admin" :key="name" @click="panel=name"><span>{{name}}</span></button></nav></section>
   <section v-if="panel" class="card"><h2>{{panel}}</h2><p>本页面展示后台场景和模块入口，完整审核、权限和账本功能请使用 Java + MySQL 版本。</p><p>浏览器内模拟捐赠净额 ¥{{state.paid.toFixed(2)}} · 小猪成长值 {{state.points}}</p><label v-if="panel==='项目草稿'">演示项目名称<input placeholder="输入项目名称体验表单"></label><button @click="notice='已完成界面交互体验'">体验操作</button></section>
  </main><p v-if="notice" role="status" class="notice">{{notice}}</p>
 </div>
</template>
<style scoped>
header nav{display:flex;gap:.5rem;flex-wrap:wrap}.preview-note{font-size:.9rem;color:#b6d5e3;padding:.5rem 0}textarea{display:block;width:100%;min-height:5rem}.notice{position:fixed;bottom:1rem;left:50%;transform:translateX(-50%);z-index:10;padding:1rem;border-radius:1rem;background:#244b53;color:white}main{margin-top:1rem}.card button{margin:.4rem}.river-map button{white-space:nowrap}input{display:block;margin:.5rem 0}
</style>
