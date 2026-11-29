<script setup lang="ts">
import {onMounted,ref} from 'vue'
import {api,errorMessage,post} from '../../shared/api'

type Track={id:string;title:string;mimeType:string}
const endpoint='/admin/stage-music'
const current=ref<Track>()
const title=ref('')
const upload=ref<HTMLInputElement>()
const busy=ref(false)
const message=ref('')
const error=ref('')

async function run(action:()=>Promise<void>) {
  if(busy.value)return
  busy.value=true
  error.value=''
  message.value=''
  try{await action()}
  catch(problem){error.value=errorMessage(problem)}
  finally{busy.value=false}
}
function save() {
  return run(async()=>{
    const file=upload.value?.files?.[0]
    if(!file || file.size>8*1024*1024)throw new Error('请选择 8 MB 以内的 MP3、WAV 或 Ogg 音频')
    const data=new FormData()
    data.set('title',title.value.trim())
    data.set('file',file)
    current.value=await api<Track>(endpoint,{method:'POST',body:data})
    title.value=''
    if(upload.value)upload.value.value=''
    message.value='歌曲已保存，将用于之后发布的演出。'
  })
}
function reset() {
  return run(async()=>{
    await post(endpoint+'/reset')
    current.value=undefined
    message.value='之后发布的演出会使用内置曲目。'
  })
}
onMounted(()=>void run(async()=>{[current.value]=await api<Track[]>(endpoint)}))
</script>

<template>
  <section class="card" aria-labelledby="stage-music-title">
    <h2 id="stage-music-title">舞台自定义音乐</h2>
    <p>上传 MP3、WAV 或 Ogg 音频，单个文件最多 8 MB。已发布的场次会继续使用发布时选定的曲目。</p>
    <p class="small muted">下场演出 {{current?.title||'从内置曲目中选取'}}</p>
    <form class="form-grid" @submit.prevent="save">
      <label class="field">曲名<input v-model="title" maxlength="90" required></label>
      <label class="field">音频文件<input ref="upload" type="file" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg" required></label>
      <div class="action wide">
        <button :disabled="busy">上传并用于之后的演出</button>
        <button v-if="current" type="button" class="secondary" :disabled="busy" @click="reset">恢复内置曲目</button>
      </div>
    </form>
    <p v-if="message" class="notice" role="status">{{message}}</p>
    <p v-if="error" class="error" role="alert">{{error}}</p>
  </section>
</template>
