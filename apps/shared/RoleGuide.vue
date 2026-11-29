<script setup lang="ts">
import {nextTick,onMounted,ref} from 'vue'

const props=defineProps<{role:'user'|'org'|'admin'}>()
const dialog=ref<HTMLDialogElement>()
const guides={
  user:{title:'用户端操作说明', steps:[
    ['沿河探索','点河岸或按方向键移动小猪。手机上可长按场景下方的方向按钮。点击地标打开功能。'],
    ['公益项目与爱心箱','打开明灯、项目星星或爱心箱，查看项目公示。填写金额，在确认窗核对金额、时间、项目和组织方后提交。'],
    ['小猪家园','投递免费爱心领取饲料，再喂养小猪。成长记录和隐私设置位于河源的青玉石，衣柜在家园里。'],
    ['广场互动','在家园或隐私设置复制小猪编号。在「附近小猪」可以搜索、添加好友并从好友列表邀请共舞，对方接受后即可一起跳，并在河岸右上角查看剩余时间。'],
    ['星河大舞台','沿河导航出现演出提示时，点「大舞台」前往剧场。可以点击桥面或按方向键在桥上往返，选座看演出，也可以离座报名上台。入座观众在演出结束后可领取成长值。'],
    ['记录与服务','点击河上的小船查看捐赠和退款状态。点击另一块河源石头申请票据或提交工单。']
  ]},
  org:{title:'组织方操作说明', steps:[
    ['募集看板','查看净募集额和脱敏捐赠记录。若超出目标，点击退回超募金额，系统优先退回时间较晚的捐赠，并向用户发送感谢信。'],
    ['机构认证','填写资质材料编号和有效期，提交平台审核。'],
    ['项目草稿','填写项目名称、简介、受益对象、预算和募集目标，保存后送审。平台两位不同的工作人员审核上架后，用户可以查看项目并参加募捐演出。'],
    ['进展与结项','选择已上架项目，提交进展或结项内容。平台审核通过后，公示出现在用户端，结项项目停止接收捐赠。']
  ]},
  admin:{title:'平台后台操作说明', steps:[
    ['工作台','查看项目、交易、退款和待处理事项。点击竖牌进入相应模块。'],
    ['项目与机构','处理机构资质、项目初审与复核、进展和结项。上架由不同工作人员完成两次审核。'],
    ['财务与票据','查询交易与对账差异，处理退款和票据，按权限导出记录。'],
    ['内容与工单','查看互动内容、举报和服务工单，处理不合规内容并记录结果。'],
    ['用户与规则、审计日志','查看账号和成长规则。系统管理员可管理两份注册清单，下载 Excel 模板并预览后导入，也可签发一次性密码恢复码。操作记录可在审计日志查看。']
  ]}
}
const guide=guides[props.role]
function show(){if(dialog.value && !dialog.value.open)dialog.value.showModal()}
onMounted(async()=>{await nextTick();show()})
</script>

<template>
  <button type="button" class="secondary" @click="show">操作说明</button>
  <dialog ref="dialog" class="role-guide" aria-labelledby="role-guide-title">
    <h2 id="role-guide-title">{{ guide.title }}</h2>
    <p>LINK公益演示捐赠、项目管理和平台审核流程，体验时使用测试资料。</p>
    <dl><template v-for="[title,description] in guide.steps" :key="title">
      <dt>{{ title }}</dt><dd>{{ description }}</dd>
    </template></dl>
    <form method="dialog"><button autofocus>开始使用</button></form>
  </dialog>
</template>

<style scoped>
.role-guide{box-sizing:border-box;width:min(92vw,36rem);max-height:85vh;overflow:auto;border:1px solid #6583a4;border-radius:1rem;padding:1.5rem;background:#15243b;color:#eff7ff}
.role-guide::backdrop{background:#061124b8}
dt{font-weight:700;margin-top:.8rem;color:#a8eadd}
dd{margin:.2rem 0;line-height:1.5}
</style>
