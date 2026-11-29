<script setup lang="ts">
import {nextTick,onMounted,ref} from 'vue'

const props=defineProps<{role:'user'|'org'|'admin'}>()
const dialog=ref<HTMLDialogElement>()
const guides={
  user:{title:'用户端操作说明', steps:[
    ['沿河探索','点河岸或按方向键移动小猪。手机上可长按场景下方的方向按钮。用沿河导航或点击地标打开功能。'],
    ['小猪家园与好友','投递免费爱心领取饲料，喂养小猪、兑换衣柜装扮。复制小猪编号给朋友。在「附近小猪」搜索公开账号、查看互动日志，或从好友列表邀请附近好友共舞。'],
    ['公益项目与爱心箱','查看项目和公示后打开模拟渠道。填写金额，核对金额、时间、项目和组织方再提交。未成年账号每笔最多模拟捐赠 100 元。'],
    ['许愿树与河灯','打开许愿树写下心愿，或从河灯查看、发布和评论公开河灯。请使用测试内容。'],
    ['星河大舞台','点「大舞台」前往剧场，或用方向键、点击桥面手动过桥。选座后可切换舞台特写，点「开启演出音乐」试听。离座后可报名上台，入座观众散场后可领成长值。错过演出时，可从节目单打开「往期配乐」。'],
    ['记录、隐私与服务','在「捐赠记录」查看模拟交易、退款和感谢信。在「隐私与成长」管理公开在线与互动，或生成一次性恢复码。通过「票据与工单」申请演示票据或提交问题。']
  ]},
  org:{title:'组织方操作说明', steps:[
    ['开户与机构认证','开户时按平台清单填写机构名称、统一社会信用代码、资质材料编号和有效期，审核通过后登录。更新资质时，在「机构认证」填写新材料编号和有效期并送审。'],
    ['项目草稿','填写项目内容、募集目标及起止时间并保存。在「募集看板」送审，平台由两位不同的工作人员先审核再上架。'],
    ['募集看板','查看净募集额和脱敏捐赠记录。超募时可退回溢出部分，系统优先处理时间较晚的捐赠，并向用户发送感谢信。'],
    ['演出、进展与结项','募捐上架后生成舞台场次。到用户端节目单核对演出时间。选择已公开的项目提交进展或结项，经平台审核后对用户公示。']
  ]},
  admin:{title:'平台后台操作说明', steps:[
    ['工作台','查看项目、交易、退款和待处理事项，点击竖牌进入岗位有权操作的模块。'],
    ['项目与机构','审批组织开户和机构资质，处理项目初审、进展和结项。另一位有项目权限的工作人员确认上架。'],
    ['财务与票据','按岗位查询模拟账本、差异、退款和票据，或导出交易 CSV。'],
    ['内容与工单','查看内容、河灯评论、举报和服务工单，按权限隐藏内容或记录处理结果。'],
    ['用户与规则、审计日志','系统管理员管理平台开户清单、账号和成长规则，按需签发一次性恢复码。可用 Excel 模板预览并确认导入，操作记录可在审计日志查看。'],
    ['资质与舞台','资质与舞台管理员在同名竖牌管理组织注册资料、导入或导出清单，并上传舞台配乐。系统管理员从「用户与规则」进入同一功能。']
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
