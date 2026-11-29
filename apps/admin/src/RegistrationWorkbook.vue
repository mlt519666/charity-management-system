<script setup lang="ts">
import { computed, ref } from 'vue'
import { errorMessage, post } from '../../shared/api'

type SheetRow = {row:number; values:string[]}
type RowCheck = {row:number; key:string; errors:string[]}
const props=defineProps<{kind:'staff'|'organizations'; records:(string|number)[][]}>()
const emit=defineEmits<{saved:[]}>()
const staff=computed(()=>props.kind==='staff')
const captions=computed(()=>staff.value ? ['工号','岗位登记码','岗位','有效期（天）'] :
  ['统一社会信用代码','机构名称','资质材料编号','资质有效期'])
const name=computed(()=>staff.value?'平台开户清单':'组织方注册资料')
const endpoint=computed(()=>'/admin/registration-workbooks/'+props.kind)
const pending=ref<SheetRow[]>([])
const review=ref<RowCheck[]>([])
const busy=ref(false)
const failure=ref('')
const notice=ref('')
const ready=computed(()=>review.value.length>0 && review.value.every(row=>!row.errors.length))

async function run(action:()=>Promise<void>) {
  if (busy.value) return
  busy.value=true
  failure.value=''
  notice.value=''
  try { await action() }
  catch (error) { failure.value=errorMessage(error) }
  finally { busy.value=false }
}
async function workbook() {
  const { default: ExcelJS }=await import('exceljs')
  return new ExcelJS.Workbook()
}
function download(template:boolean) {
  return run(async()=>{
    const book=await workbook()
    const sheet=book.addWorksheet('清单',{views:[{state:'frozen',ySplit:1}]})
    sheet.addRow(template ? captions.value : [...captions.value,...(staff.value?['失效时间','状态']:['注册状态'])])
    sheet.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}}
    sheet.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF203F59'}}
    sheet.columns.forEach((column,index)=>{column.width=[25,35,28,22,28,16][index];column.numFmt='@'})
    if (!template) sheet.addRows(props.records)
    const bytes=await book.xlsx.writeBuffer()
    const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
    const link=document.createElement('a')
    link.href=url
    link.download=name.value+(template?'模板':'导出')+'.xlsx'
    link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  })
}
function preview(event:Event) {
  const picker=event.target as HTMLInputElement
  const file=picker.files?.[0]
  picker.value=''
  if (!file || busy.value) return
  pending.value=[]
  review.value=[]
  return run(async()=>{
    if (!/\.xlsx$/i.test(file.name)||file.size>2*1024*1024) throw new Error('请选择不超过 2 MB 的 .xlsx 文件')
    const book=await workbook()
    await book.xlsx.load(await file.arrayBuffer())
    const sheet=book.worksheets[0]
    if (!sheet || captions.value.some((caption,index)=>sheet.getCell(1,index+1).text.trim()!==caption))
      throw new Error('表头不匹配，请下载本清单的模板')
    if (sheet.rowCount>1000) throw new Error('表格行数过多，请删除空行并分批导入')
    const rows:SheetRow[]=[]
    const invalid=new Set<number>()
    sheet.eachRow((row,number)=>{
      if (number===1) return
      const values=captions.value.map((_,index)=>{
        const value=row.getCell(index+1).value
        if (value===null) return ''
        if (value instanceof Date && !staff.value && index===3) return value.toISOString().slice(0,10)
        if (typeof value==='string' || typeof value==='number') return String(value).trim()
        invalid.add(number)
        return ''
      })
      if (values.some(Boolean)||invalid.has(number)) rows.push({row:number,values})
    })
    const checks=await post<RowCheck[]>(endpoint.value+'/preview',{rows})
    review.value=checks.map(row=>invalid.has(row.row)? {...row,errors:[...row.errors,'请填写纯文本、数字或日期，去掉公式和特殊对象']} : row)
    pending.value=rows
  })
}
function confirm() {
  if (!ready.value) return
  return run(async()=>{
    await post(endpoint.value+'/confirm',{rows:pending.value})
    notice.value='已保存 '+review.value.length+' 条资料。'
    pending.value=[]
    review.value=[]
    emit('saved')
  })
}
</script>

<template>
  <fieldset class="registration-workbook">
    <legend>Excel 批量管理</legend>
    <p class="small muted">每次导入最多 100 条。先检查预览，确认后保存。</p>
    <div class="action">
      <button type="button" class="secondary" :disabled="busy" @click="download(true)">下载 Excel 模板</button>
      <button type="button" class="secondary" :disabled="busy" @click="download(false)">导出清单</button>
    </div>
    <label class="field workbook-picker">选择填写好的 .xlsx<input type="file" accept=".xlsx" :disabled="busy" @change="preview"></label>
    <p v-if="staff" class="small muted">导出保留工号、岗位和状态，登记码留空。</p>
    <p v-if="failure" class="error" role="alert">{{ failure }}</p>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <template v-if="review.length">
      <h3>导入预览 · {{ review.length }} 条</h3>
      <ol class="workbook-preview" aria-label="逐行检查结果">
        <li v-for="(row,index) in review" :key="row.row">
          <strong>第 {{ row.row }} 行 · {{ row.key || '缺少编号' }}</strong>
          <span> · {{ pending[index].values.slice(staff?2:1).filter(Boolean).join(' · ') }}</span>
          <p :class="row.errors.length?'workbook-error':'muted'">{{ row.errors.join('；') || '可保存' }}</p>
        </li>
      </ol>
      <button type="button" :disabled="busy || !ready" @click="confirm">确认保存</button>
      <button type="button" class="secondary" :disabled="busy" @click="review=[];pending=[]">取消预览</button>
    </template>
  </fieldset>
</template>
