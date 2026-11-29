<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { API, api, chinaDateTime, errorMessage } from '../../shared/api'

type Recording={id:string;showTitle:string;musicTitle:string;endsAt:string}
const props=defineProps<{ requestedId?:string }>()
const emit=defineEmits<{play:[]}>()
const recordings=ref<Recording[]>([])
const busy=ref(false)
const failure=ref('')
const selected=ref(props.requestedId??'')
const player=ref<HTMLAudioElement>()
const recording=computed(()=>recordings.value.find(item=>item.id===selected.value))
const address=computed(()=>recording.value?API+'/stage/shows/'+encodeURIComponent(recording.value.id)+'/music':'')

function pause(){player.value?.pause()}
watch(()=>props.requestedId,id=>{
  if(id && recordings.value.some(item=>item.id===id))selected.value=id
})
watch(selected,pause)
async function load() {
  busy.value=true
  failure.value=''
  try {
    const query=props.requestedId?'?show='+encodeURIComponent(props.requestedId):''
    recordings.value=await api<Recording[]>('/stage/music-archive'+query)
    if(!recording.value)selected.value=recordings.value[0]?.id??''
  } catch(error) { failure.value=errorMessage(error) }
  finally { busy.value=false }
}
onMounted(load)
defineExpose({pause})
</script>

<template>
  <section id="stage-music-archive" class="stage-audio-archive" aria-labelledby="stage-archive-title">
    <h2 id="stage-archive-title">往期配乐</h2>
    <p v-if="busy" class="small muted" role="status">正在读取往期配乐…</p>
    <div v-else-if="failure" role="alert"><p>{{failure}}</p>
      <button type="button" class="secondary" @click="load">重新加载</button>
    </div>
    <p v-else-if="!recordings.length" class="small muted">暂无可以试听的往期配乐。</p>
    <template v-else>
      <p v-if="requestedId && !recordings.some(item=>item.id===requestedId)" class="small muted">该场配乐暂未列入往期曲目，可以试听下方的其他配乐。</p>
      <label class="field">选择往期配乐<select v-model="selected">
        <option v-for="item in recordings" :key="item.id" :value="item.id">{{item.musicTitle}} · {{item.showTitle}}</option>
      </select></label>
      <template v-if="recording">
        <p class="small muted">散场于 {{chinaDateTime(recording.endsAt)}}</p>
        <audio :key="recording.id" ref="player" :src="address" :aria-label="'试听 '+recording.musicTitle"
          controls preload="none" @play="emit('play')" />
        <a :href="address">在独立播放器打开</a>
      </template>
    </template>
  </section>
</template>

<style scoped>
.stage-audio-archive { padding:.8rem; border:1px solid #435a77; border-radius:.75rem; }
h2 { font-size:1.15rem; margin:0 0 .65rem; }
audio { display:block; width:100%; min-width:0; margin-block:.5rem; }
select { width:100%; min-width:0; }
</style>
