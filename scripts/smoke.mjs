import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'

const base = process.env.CHARITY_API_URL ?? 'http://127.0.0.1:8080'
const prefix = '/api/v1'
const signingKey = process.env.CHARITY_MOCK_SIGNING_KEY ?? 'local-demo-channel-key-v1'

if (process.env.CHARITY_CHECK_PAGES === '1') {
  for (const [path,title] of [['/','LINK公益'],['/channel','LINK公益'],['/org/','LINK公益中心项目管理'],['/admin/','LINK公益平台管理']]) {
    const response = await fetch(base + path)
    assert.equal(response.status,200,path)
    const html = await response.text()
    assert.ok(html.includes(title),path + ' title')
    const script = html.match(/<script\b[^>]*\bsrc="([^"]+)"/)?.[1]
    assert.ok(script,path + ' JavaScript entry')
    const asset = await fetch(new URL(script,response.url))
    assert.equal(asset.status,200,path + ' JavaScript entry status')
    assert.match(asset.headers.get('content-type') ?? '',/javascript/)
  }
}

function client() {
  let cookie = ''
  return async function request(path, expected, options = {}) {
    const headers = new Headers(options.headers)
    if (cookie) headers.set('Cookie', cookie)
    const body = options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body))
    if (body !== undefined) headers.set('Content-Type', 'application/json')
    const response = await fetch(base + path, { method: options.method ?? 'GET', headers, body })
    const session = response.headers.get('set-cookie')
    if (session) cookie = session.split(';', 1)[0]
    const contentType = response.headers.get('content-type') ?? ''
    const payload = contentType.includes('json') ? await response.json() : await response.text()
    assert.equal(response.status, expected, path + ' ' + JSON.stringify(payload))
    return payload
  }
}

async function eventually(read, matches) {
  for (let i = 0; i < 45; i += 1) {
    const value = await read()
    if (matches(value)) return value
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  assert.fail('Worker did not apply the expected event in time.')
}

const guest = client()
const user = client()
const other = client()
const org = client()
const admin = client()
const reviewer = client()
const finance = client()
const auditor = client()
const post = (request, path, status, body, key) => request(prefix + path, status, {
  method: 'POST', body, headers: key ? { 'Idempotency-Key': key } : undefined,
})
const login = (request, role) => post(request, '/demo/session', 200, { role })

assert.equal((await guest(prefix + '/health', 200)).status, 'UP')
await guest(prefix + '/me/timeline', 401)
await login(user, 'user')
await login(other, 'other-user')
await login(org, 'org')
await login(admin, 'admin')
await login(reviewer, 'reviewer')
await login(finance, 'finance')
await login(auditor, 'auditor')
assert.equal((await auditor(prefix + '/admin/access', 200)).role, 'AUDITOR')
await finance(prefix + '/admin/project-reviews', 403)
await reviewer(prefix + '/admin/ledger', 403)
await auditor(prefix + '/admin/reports/export', 403)
await user(prefix + '/admin/dashboard', 403)
const project = (await user(prefix + '/projects', 200)).find(row => row.donationOpen)
const loveBox = (await guest(prefix + '/projects',200)).find(row=>row.category==='MERIT_BOX')
assert.ok(loveBox?.donationOpen, '爱心箱可接受模拟捐赠')
assert.equal(loveBox.title,'爱心箱')
assert.equal((await guest(prefix+'/projects/'+loveBox.id,200)).title,'爱心箱')

async function checkLoveBox() {
  const projectPath = '/projects/' + loveBox.id
  const orgPath = '/org' + projectPath
  const readOrgNet = async () => BigInt((await org(prefix + orgPath + '/dashboard',200)).netFen)
  const originalNet = await readOrgNet()
  const { consentId } = await post(user, '/me/consents',201)
  const { handoffId } = await post(user, projectPath + '/channel-handoffs',201,{ consentId },randomUUID())
  const channelPath = '/demo/channel/handoffs/' + handoffId
  const read = () => user(prefix + '/me/handoffs/' + handoffId,200)
  await post(user, channelPath + '/payment',202,{ amountFen:'700' },randomUUID())
  const paid = await eventually(read, row => row.status === 'CONFIRMED')
  assert.equal(paid.donation.netFen,'700')
  assert.equal(await readOrgNet(),originalNet + 700n)
  assert.ok((await org(prefix + orgPath + '/donors',200))
    .some(row => row.amountFen === '700' && row.reference.startsWith('捐赠者')))

  await post(finance, '/admin/donations/' + paid.donation.id + '/refund',202,{ amountFen:'200' },randomUUID())
  assert.equal((await eventually(read, row => row.status === 'PARTIALLY_REFUNDED')).donation.netFen,'500')
  await post(finance, '/admin/donations/' + paid.donation.id + '/refund',202,{ amountFen:'500' },randomUUID())
  assert.equal((await eventually(read, row => row.status === 'REFUNDED')).donation.netFen,'0')
  const timeline = (await user(prefix + '/me/timeline',200)).find(row => row.id === paid.donation.id)
  assert.equal(timeline?.netFen,'0')
  const entry = (await finance(prefix + '/admin/ledger',200)).find(row => row.id === paid.donation.id)
  assert.deepEqual([entry?.title,entry?.paidFen,entry?.refundedFen,entry?.netFen],['爱心箱','700','700','0'])
  assert.equal(await readOrgNet(),originalNet)
  assert.equal(BigInt((await guest(prefix + projectPath,200)).netFen),originalNet)
  const reconciliation = await finance(prefix + '/admin/reconciliation',200)
  assert.equal(reconciliation.differences,0)
  console.log(`PASS: 爱心箱模拟捐赠 ¥7，财务退款 ¥2 和 ¥5，项目净额 ${originalNet} 分，流水 ${entry.transactionRef}`)
}

await checkLoveBox()
if (process.argv.includes('--love-box-only')) process.exit(0)
assert.ok(project)
const outside = '30000000-0000-4000-8000-000000000002'
const disclosure = await guest(prefix + '/projects/' + project.id, 200)
assert.equal(disclosure.title, project.title)
assert.equal(disclosure.filingNo, 'DEMO-001')
assert.ok(Date.parse(disclosure.startsAt) < Date.parse(disclosure.endsAt))
assert.ok(Number.isFinite(Date.parse(disclosure.publishedAt)))
assert.ok(disclosure.beneficiary && disclosure.budgetSummary && disclosure.progressSummary)
await guest(prefix + '/projects/' + outside, 404)
await guest(prefix + '/projects/' + outside + '/progress', 404)
assert.equal((await guest(prefix + '/projects/' + project.id + '/progress', 200))[0].body, disclosure.progressSummary)
await org(prefix + '/org/projects/' + outside + '/dashboard', 404)
assert.ok((await org(prefix + '/org/projects', 200)).every(row => row.id !== outside))
const baseline = await admin(prefix + '/admin/dashboard', 200)
const beforePig = await user(prefix + '/me/pig', 200)
const { consentId } = await post(user, '/me/consents', 201)
const handoffPath = '/projects/' + project.id + '/channel-handoffs'
const handoffKey = randomUUID()
const { handoffId } = await post(user, handoffPath, 201, { consentId }, handoffKey)
assert.equal((await post(user, handoffPath, 201, { consentId }, handoffKey)).handoffId, handoffId)
await post(user, handoffPath, 409, { consentId: randomUUID() }, handoffKey)
const read = () => user(prefix + '/me/handoffs/' + handoffId, 200)
assert.equal((await read()).status, 'PENDING')
await other(prefix + '/me/handoffs/' + handoffId, 404)

const event = {
  eventRef: 'pay-' + handoffId, kind: 'PAY', handoffId, currency: 'CNY', amountFen: '5000',
}
const send = (payload, status, valid = true) => {
  const raw = JSON.stringify(payload)
  const timestamp = Math.floor(Date.now() / 1000).toString()
  const signature = valid ? createHmac('sha256', signingKey).update(timestamp + '.').update(raw).digest('hex') : '0'.repeat(64)
  return guest('/integrations/v1/mock/events', status, {
    method: 'POST', raw, headers: { 'X-Mock-Timestamp': timestamp, 'X-Mock-Signature': signature },
  })
}
await send(event, 401, false)
assert.equal((await send(event, 202)).disposition, 'ACCEPTED')
assert.equal((await send(event, 202)).disposition, 'DUPLICATE')
const confirmed = await eventually(read, value => value.status === 'CONFIRMED')
assert.equal(confirmed.donation.netFen, '5000')
await other(prefix + '/me/donations/' + confirmed.donation.id, 404)
assert.equal((await user(prefix + '/me/timeline', 200)).filter(row => row.id === confirmed.donation.id).length, 1)
assert.equal((await send({ ...event, amountFen: '5100' }, 409)).disposition, 'CONFLICT')
const orgProject = await org(prefix + '/org/projects/' + project.id + '/dashboard', 200)
assert.equal(BigInt(orgProject.netFen) - BigInt(project.netFen), 5000n)
assert.ok(orgProject.donors >= 1)
const donors = await org(prefix + '/org/projects/' + project.id + '/donors', 200)
assert.ok(donors.some(row => row.amountFen === '5000' && row.reference.startsWith('捐赠者')))
await org(prefix + '/org/projects/' + outside + '/donors', 404)
await post(other, '/me/donations/' + confirmed.donation.id + '/ticket', 404)
await post(user, '/me/donations/' + confirmed.donation.id + '/ticket', 204)
await post(finance, '/admin/tickets/' + confirmed.donation.id + '/state', 204, { status:'ISSUED' })
assert.equal((await user(prefix + '/me/tickets',200)).find(row => row.id === confirmed.donation.id).state,'ISSUED')

const refundEvent = amountFen => ({eventRef:'refund-'+randomUUID(),kind:'REFUND',handoffId,currency:'CNY',amountFen})
const refund = refundEvent('2000')
assert.equal((await send(refund,202)).disposition, 'ACCEPTED')
assert.equal((await send(refund,202)).disposition, 'DUPLICATE')
const partial = await eventually(read, value => value.status === 'PARTIALLY_REFUNDED')
assert.equal(partial.donation.netFen, '3000')
assert.equal((await user(prefix + '/me/tickets',200)).find(row => row.id === confirmed.donation.id).state,'VOID')
await send(refundEvent('3001'),202)
await eventually(() => admin(prefix + '/admin/dashboard', 200), value => value.conflicts >= baseline.conflicts + 2)
assert.equal((await read()).donation.netFen, '3000')
await post(finance, '/admin/donations/' + confirmed.donation.id + '/refund', 202, { amountFen:'3000' }, randomUUID())
const complete = await eventually(read, value => value.status === 'REFUNDED')
assert.equal(complete.donation.netFen, '0')
const after = await admin(prefix + '/admin/dashboard', 200)
assert.equal(after.donations - baseline.donations, 1)
assert.equal(after.refunds - baseline.refunds, 2)
assert.equal(after.netFen, baseline.netFen)
assert.deepEqual(await user(prefix + '/me/pig', 200), beforePig)
const balances = await finance(prefix + '/admin/reconciliation',200)
assert.equal(balances.ledgerNetFen,balances.donationNetFen)
assert.equal(balances.differences,0)
assert.ok((await finance(prefix + '/admin/reports/export',200)).includes('交易编号'))

const heart = await post(other, '/plaza/free-heart', 200)
assert.equal((await post(other, '/plaza/free-heart', 200)).awarded, false)
if (heart.pig.balance > 0) {
  const key = randomUUID()
  const fed = await post(other, '/me/pig/feed', 200, undefined, key)
  assert.equal(fed.points - heart.pig.points, (await guest(prefix + '/growth-rules',200)).pointsPerFeed)
  assert.equal(fed.balance, heart.pig.balance - 1)
  assert.deepEqual(await post(other, '/me/pig/feed', 200, undefined, key), fed)
}

const marker = randomUUID().slice(0,8)
const qualificationInput = { evidenceRef:'QA-'+marker,validTo:new Date(Date.now()+86400_000*30).toISOString().slice(0,10) }
await post(org, '/org/qualifications', 204, qualificationInput)
const qualification = (await reviewer(prefix + '/admin/qualifications',200)).find(row => row.evidenceRef === qualificationInput.evidenceRef)
assert.ok(qualification)
await post(reviewer, '/admin/qualifications/' + qualification.id + '/review', 204, {decision:'APPROVE',note:''})
assert.equal((await org(prefix + '/org/qualifications',200))[0].status,'VERIFIED')

const draft = {
  title:'回归项目 '+marker, summary:'验证送审到结项', beneficiary:'社区居民', budget:'图书及活动物料',
  targetFen:'100000', filingNo:'QA-'+marker, startsAt:new Date(Date.now()-60000).toISOString(),
  endsAt:new Date(Date.now()+3600_000).toISOString(), unitFen:'2500', totalUnits:40,
}
const {id:draftId}=await post(org,'/org/projects',201,draft)
assert.equal((await org(prefix+'/org/projects/'+draftId+'/draft',200)).title,draft.title)
await guest(prefix+'/projects/'+draftId,404)
await post(org,'/org/projects/'+draftId+'/submit',204)
await post(auditor,'/admin/projects/'+draftId+'/review',403,{decision:'APPROVE'})
await post(reviewer,'/admin/projects/'+draftId+'/review',204,{decision:'REJECT',note:'补充预算'})
assert.equal((await org(prefix+'/org/projects',200)).find(row=>row.id===draftId).reviewNote,'补充预算')
await post(org,'/org/projects/'+draftId+'/draft',200,{...draft,budget:'图书预算增加说明'})
await post(org,'/org/projects/'+draftId+'/submit',204)
await post(reviewer,'/admin/projects/'+draftId+'/review',204,{decision:'APPROVE'})
await guest(prefix+'/projects/'+draftId,404)
await post(reviewer,'/admin/projects/'+draftId+'/publish',409)
await post(admin,'/admin/projects/'+draftId+'/publish',204)
const showPath='/stage/shows/'+draftId
const staged=(await guest(prefix+'/stage/shows',200)).find(show=>show.id===draftId)
assert.equal(staged.title,draft.title)
assert.ok(Date.parse(staged.endsAt)>Date.parse(staged.startsAt))
await guest(prefix+showPath+'/audience',401)
await post(user,showPath+'/seat',422,{seat:16})
await post(user,showPath+'/seat',204,{seat:0})
await post(other,showPath+'/seat',409,{seat:0})
assert.deepEqual((await user(prefix+showPath+'/audience',200)).occupied,[0])
await post(user,showPath+'/reward',409)
await post(user,showPath+'/leave',204)
await post(other,showPath+'/seat',204,{seat:0})
await post(other,showPath+'/leave',204)
const visibleUnitProject = () => guest(prefix+'/projects/'+draftId,200)
assert.equal((await visibleUnitProject()).remainingUnits,40)
await post(admin,'/admin/projects/'+draftId+'/pause',204)
assert.equal((await visibleUnitProject()).donationOpen,false)
await post(admin,'/admin/projects/'+draftId+'/resume',204)
assert.equal((await visibleUnitProject()).donationOpen,true)

async function unitHandoff(person) {
  const consent=await post(person,'/me/consents',201)
  const handoff=await post(person,'/projects/'+draftId+'/channel-handoffs',201,consent,randomUUID())
  return handoff.handoffId
}
const unitFirst=await unitHandoff(user)
const unitSecond=await unitHandoff(other)
const processUnit=(person,id) => person(prefix+'/me/handoffs/'+id,200)
await post(user,'/demo/channel/handoffs/'+unitFirst+'/payment',202,{amountFen:'100000'})
const unitReceipt = await eventually(() => processUnit(user,unitFirst), data=>data.status==='CONFIRMED')
assert.equal((await visibleUnitProject()).status,'SOLD_OUT')
assert.equal((await visibleUnitProject()).remainingUnits,0)
await post(other,'/demo/channel/handoffs/'+unitSecond+'/payment',202,{amountFen:'2500'})
await eventually(() => processUnit(other,unitSecond), data=>data.status==='FAILED')
await post(finance,'/admin/donations/'+unitReceipt.donation.id+'/refund',202,{amountFen:'2500'},randomUUID())
await eventually(visibleUnitProject, data=>data.remainingUnits===1)
assert.equal((await visibleUnitProject()).donationOpen,true)
await post(finance,'/admin/donations/'+unitReceipt.donation.id+'/refund',202,{amountFen:'97500'},randomUUID())
await eventually(visibleUnitProject, data=>data.remainingUnits===40)

await post(org,'/org/projects/'+draftId+'/updates',204,{kind:'PROGRESS',body:'已采购图书'})
assert.deepEqual(await guest(prefix+'/projects/'+draftId+'/progress',200),[])
const pendingUpdate = (await reviewer(prefix+'/admin/project-updates',200)).find(row=>row.projectId===draftId)
await post(reviewer,'/admin/project-updates/'+pendingUpdate.id+'/review',204,{decision:'APPROVE'})
assert.equal((await guest(prefix+'/projects/'+draftId,200)).progressSummary,'已采购图书')
const openCheckout = await unitHandoff(user)
await post(org,'/org/projects/'+draftId+'/updates',204,{kind:'CLOSE',body:'完整结项公示'})
assert.deepEqual((await guest(prefix+'/projects/'+draftId+'/progress',200)).map(row=>row.body),['已采购图书'])
const closing = (await reviewer(prefix+'/admin/project-updates',200)).find(row=>row.projectId===draftId && row.kind==='CLOSE')
await post(admin,'/admin/project-updates/'+closing.id+'/review',204,{decision:'APPROVE'})
const closed=await guest(prefix+'/projects/'+draftId,200)
assert.equal(closed.status,'CLOSED')
assert.equal(closed.donationOpen,false)
const freshConsent = await post(user,'/me/consents',201)
assert.equal((await post(user,'/projects/'+draftId+'/channel-handoffs',409,freshConsent,randomUUID())).code,'PROJECT_NOT_OPEN')
assert.equal((await post(user,'/demo/channel/handoffs/'+openCheckout+'/payment',409,{amountFen:'2500'})).code,'PROJECT_NOT_OPEN')
assert.equal((await processUnit(user,openCheckout)).status,'FAILED')
const lateEvent = { ...event, eventRef:'pay-'+openCheckout, handoffId:openCheckout, amountFen:'2500' }
const lateAccepted = await send(lateEvent,202)
await eventually(() => admin(prefix+'/admin/channel-events',200),
  rows => rows.some(row => row.id === lateAccepted.eventId && row.status === 'CONFLICT'))
assert.equal((await visibleUnitProject()).netFen,'0')
const publicHistory=await guest(prefix+'/projects/'+draftId+'/progress',200)
assert.deepEqual(publicHistory.map(row=>[row.kind,row.body]),[['CLOSE','完整结项公示'],['PROGRESS','已采购图书']])

const own = await user(prefix+'/me/privacy',200)
const settings = { donationAnonymous:true,plazaVisible:true,interactionAllowed:true,revision:own.revision }
const updated=await user(prefix+'/me/privacy',200,{method:'PUT',body:settings})
assert.equal(updated.revision,own.revision+1)
await user(prefix+'/me/privacy',409,{method:'PUT',body:settings})
await post(user,'/plaza/enter',200)
const otherPrivacy=await other(prefix+'/me/privacy',200)
const otherVisible=await other(prefix+'/me/privacy',200,{method:'PUT',body:{...otherPrivacy,plazaVisible:true,interactionAllowed:true}})
const here={distance:4,offset:7.2}
const otherRoster=await post(other,'/plaza/enter',200,here)
const firstPeer=otherRoster.peers.find(peer=>peer.nickname===own.nickname)
assert.ok(firstPeer && Number.isInteger(firstPeer.points))
const roster=await post(user,'/plaza/enter',200,here)
const secondPeer=roster.peers.find(peer=>peer.nickname===otherPrivacy.nickname)
assert.ok(secondPeer?.interactive)
const scheduled=await post(user,'/plaza/enter',200,{...here,target:secondPeer.id,gesture:'NUDGE'})
assert.ok(scheduled.gestureDelayMs>1500 && scheduled.gestureDelayMs<=2500)
assert.equal((await user(prefix+'/me/interactions',200))[0].gesture,'NUDGE')
assert.equal((await other(prefix+'/me/interactions',200))[0].gesture,'NUDGE')
assert.equal((await post(user,'/plaza/contacts',200,{query:secondPeer.id}))[0].id,secondPeer.id)
await post(user,'/me/friends/'+secondPeer.id,204)
assert.equal((await post(user,'/plaza/contacts',200,{query:secondPeer.id}))[0].added,true)
const incoming=(await post(other,'/plaza/enter',200,here)).peers.find(peer=>peer.id===firstPeer.id)
assert.equal(incoming.gesture,'NUDGE')
assert.ok(incoming.gestureDelayMs<=scheduled.gestureDelayMs)
assert.match(firstPeer.pigNumber,/^P\d{8}-\d{4,}$/)
assert.notEqual(firstPeer.pigNumber,secondPeer.pigNumber)
const byNumber=await post(user,'/plaza/contacts',200,{query:secondPeer.pigNumber.toLowerCase()})
assert.deepEqual(byNumber.map(person=>person.pigNumber),[secondPeer.pigNumber])
assert.equal((await post(user,'/plaza/contacts',200,{query:secondPeer.pigNumber+'0'})).length,0)
await post(other,'/plaza/enter',200,{...here,target:firstPeer.id,gesture:'HOP'})
assert.equal((await post(user,'/plaza/enter',200,here)).peers.find(peer=>peer.id===secondPeer.id).gesture,'HOP')
assert.equal((await post(other,'/plaza/enter',200,{...here,distance:120})).peers.length,0)
await other(prefix+'/me/privacy',200,{method:'PUT',body:{...otherPrivacy,revision:otherVisible.revision}})
assert.ok((await post(user,'/plaza/enter',200,here)).peers.every(peer=>peer.id!==secondPeer.id))
assert.ok((await guest(prefix+'/plaza',200)).online>=1)
const {id:postId}=await post(user,'/plaza/posts',201,{kind:'WISH',body:'公益愿望 '+marker})
const privateLamp=await post(user,'/plaza/posts',201,{kind:'LAMP',body:'私人的河灯 '+marker,signature:'河边旅人',isPublic:false})
assert.equal(privateLamp.state,'PRIVATE')
const storedLamp=(await user(prefix+'/me/posts',200)).find(row=>row.id===privateLamp.id)
assert.equal(storedLamp.signature,'河边旅人')
assert.equal(storedLamp.isPublic,false)
assert.ok((await reviewer(prefix+'/admin/content',200)).every(row=>row.id!==privateLamp.id))
await post(reviewer,'/admin/content/'+privateLamp.id+'/review',409,{decision:'APPROVE'})
const publicLamp=await post(user,'/plaza/posts',201,{kind:'LAMP',body:'公开河灯 '+marker,signature:'青禾旅人',isPublic:true})
assert.ok((await guest(prefix+'/plaza',200)).posts.every(row=>![postId,privateLamp.id].includes(row.id)))
assert.equal(publicLamp.state,'PUBLISHED')
const commentPath='/plaza/posts/'+publicLamp.id+'/comments'
await post(user,commentPath,422,{body:'傻 逼'})
await post(user,commentPath,204,{body:'愿大家顺利 '+marker})
const comment=(await guest(prefix+commentPath,200))[0]
assert.equal(comment.body,'愿大家顺利 '+marker)
await post(reviewer,'/admin/lantern-comments/'+comment.id+'/hide',204)
assert.deepEqual(await guest(prefix+commentPath,200),[])
assert.equal((await guest(prefix+'/plaza',200)).posts.find(row=>row.id===publicLamp.id).signature,'青禾旅人')
assert.ok((await guest(prefix+'/plaza',200)).posts.every(row=>row.id!==postId))
await post(reviewer,'/admin/content/'+postId+'/review',204,{decision:'APPROVE'})
await post(user,'/plaza/posts/'+postId+'/react',204)
await post(user,'/plaza/posts/'+postId+'/react',204)
assert.equal((await guest(prefix+'/plaza',200)).posts.find(row=>row.id===postId).reactions,1)
await post(user,'/me/support',204,{kind:'REPORT',body:'审核测试 '+marker,postId})
const report=(await reviewer(prefix+'/admin/support',200)).find(row=>row.body==='审核测试 '+marker)
await post(reviewer,'/admin/support/'+report.id+'/resolve',204,{state:'RESOLVED',resolution:'已复核'})
assert.equal((await user(prefix+'/me/support',200)).find(row=>row.id===report.id).resolution,'已复核')
await post(reviewer,'/admin/content/'+postId+'/review',204,{decision:'HIDE'})
await post(user,'/plaza/leave',204)
await user(prefix+'/me/privacy',200,{method:'PUT',body:{...own,revision:updated.revision}})

const newUser = client()
const credentials = {account:'test-'+marker,password:randomUUID()}
const registered=await post(newUser,'/auth/register',201,{...credentials,nickname:'测试用户',ageBand:'TEEN',accepted:true})
assert.ok(registered.userId)
assert.equal((await newUser(prefix+'/me/pig',200)).points,0)
assert.equal((await newUser(prefix+'/me/privacy',200)).ageBand,'TEEN')
const teenagePrivacy=await newUser(prefix+'/me/privacy',200)
assert.equal(teenagePrivacy.id,registered.userId)
assert.match(teenagePrivacy.pigNumber,/^P\d{8}-\d{4,}$/)
assert.notEqual(teenagePrivacy.pigNumber,firstPeer.pigNumber)
assert.equal((await newUser(prefix+'/me/privacy',200,{method:'PUT',body:{...teenagePrivacy,plazaVisible:true,interactionAllowed:true}})).interactionAllowed,true)
const teenageConsent=await post(newUser,'/me/consents',201)
const {handoffId:teenageHandoff}=await post(newUser,'/projects/'+project.id+'/channel-handoffs',201,teenageConsent,randomUUID())
await post(newUser,'/demo/channel/handoffs/'+teenageHandoff+'/payment',422,{amountFen:'10001'})
await post(newUser,'/demo/channel/handoffs/'+teenageHandoff+'/payment',202,{amountFen:'10000'})
assert.equal((await eventually(()=>processUnit(newUser,teenageHandoff),row=>row.status==='CONFIRMED')).donation.paidFen,'10000')
const recovery=await post(newUser,'/me/recovery-code',200)
const reset={account:credentials.account,code:recovery.code,password:'New8pass'}
await post(guest,'/auth/recover',204,reset)
await post(guest,'/auth/recover',422,reset)
await post(guest,'/auth/login',401,credentials)
credentials.password=reset.password
await post(newUser,'/me/logout',204)
await newUser(prefix+'/me/privacy',401)
await post(newUser,'/auth/login',200,credentials)
await newUser(prefix+'/me/privacy',200)
assert.equal((await newUser(prefix+'/me/privacy',200)).pigNumber,teenagePrivacy.pigNumber)
const closet='/me/pig/wardrobe'
assert.equal((await newUser(prefix+closet,200)).available,0)
await post(newUser,closet,409,{action:'REDEEM',outfit:'cape-mint'})
await post(newUser,closet,409,{action:'WEAR',outfit:'coat-peach'})
await post(admin,'/admin/growth-rules',204,{pointsPerFeed:100})
assert.equal((await post(newUser,'/plaza/free-heart',200)).awarded,true)
assert.equal((await post(newUser,'/me/pig/feed',200,undefined,randomUUID())).points,100)
const outfit={action:'REDEEM',outfit:'cape-mint'}
const redeemed=await post(newUser,closet,200,outfit)
assert.equal(redeemed.worn,'cape-mint')
assert.equal(redeemed.available,0)
assert.deepEqual((await post(newUser,closet,200,outfit)).owned,['cape-mint'])
await post(newUser,closet,409,{action:'REDEEM',outfit:'coat-peach'})
assert.equal((await post(newUser,closet,200,{action:'WEAR',outfit:''})).worn,'')
assert.equal((await post(newUser,closet,200,{action:'WEAR',outfit:'cape-mint'})).worn,'cape-mint')
assert.equal((await newUser(prefix+'/me/pig',200)).points,100)
assert.equal((await newUser(prefix+closet,200)).worn,'cape-mint')
assert.ok(!(await user(prefix+closet,200)).owned.includes('cape-mint'))
await post(admin,'/admin/growth-rules',204,{pointsPerFeed:10})
assert.ok((await auditor(prefix+'/admin/audit',200)).some(row=>row.actionCode==='PROJECT_PUBLISHED' && row.targetRef===draftId))

const enrolledOrg=client()
const basic={nickname:'验收账号',ageBand:'ADULT',accepted:true,password:randomUUID()}
const orgSignup={...basic,identity:'org',account:'org-'+marker,organization:'验收机构 '+marker,
  creditCode:randomUUID().replaceAll('-','').slice(0,18).toUpperCase(),
  evidenceRef:'ORG-'+marker,validTo:new Date(Date.now()+180*86400000).toISOString().slice(0,10)}
await post(enrolledOrg,'/auth/register',202,orgSignup)
assert.equal((await enrolledOrg(prefix+'/auth/session',200)).role,'guest')
await post(enrolledOrg,'/auth/login',403,orgSignup)
await post(enrolledOrg,'/auth/login',403,{...orgSignup,identity:'user'})
const pending = (await reviewer(prefix+'/admin/qualifications',200)).find(row=>row.evidenceRef===orgSignup.evidenceRef)
assert.ok(pending)
await post(reviewer,'/admin/qualifications/'+pending.id+'/review',204,{decision:'REJECT',note:'请修正材料'})
orgSignup.evidenceRef += '-REVISED'
await post(enrolledOrg,'/auth/register',202,orgSignup)
const revised = (await reviewer(prefix+'/admin/qualifications',200)).find(row=>row.evidenceRef===orgSignup.evidenceRef)
assert.ok(revised)
await post(reviewer,'/admin/qualifications/'+revised.id+'/review',204,{decision:'APPROVE',note:''})
await post(enrolledOrg,'/auth/login',200,orgSignup)
assert.equal((await enrolledOrg(prefix+'/auth/session',200)).role,'org')
assert.deepEqual(await enrolledOrg(prefix+'/org/projects',200),[])
await post(enrolledOrg,'/org/projects/'+loveBox.id+'/overflow-refund',404)

const staff=client()
const staffSignup={...basic,identity:'admin',account:'staff-'+marker,staffCode:'wrong-code'}
await post(staff,'/auth/register',422,staffSignup)
await post(admin,'/admin/users/'+registered.userId+'/recovery-code',403)
await admin(prefix+'/admin/staff-roster',403)
await reviewer(prefix+'/admin/staff-roster',403)
if (process.env.CHARITY_STAFF_TEST_CODE) {
  staffSignup.staffCode=process.env.CHARITY_STAFF_TEST_CODE
  await post(staff,'/auth/register',201,staffSignup)
  assert.equal((await staff(prefix+'/admin/access',200)).role,'SYSTEM_ADMIN')
  await post(guest,'/auth/register',422,{...staffSignup,account:'reuse-'+marker})
  await post(guest,'/auth/login',403,{...staffSignup,identity:'user'})
  const rosterPath='/admin/staff-roster'
  const enrollment={staffNumber:'LNK-'+marker,code:randomUUID(),role:'FINANCE',validDays:2}
  await post(reviewer,rosterPath,403,enrollment)
  await post(staff,rosterPath,204,enrollment)
  const saved=(await staff(prefix+rosterPath,200)).find(row=>row.staffNumber===enrollment.staffNumber.toUpperCase())
  assert.equal(saved.state,'AVAILABLE')
  assert.ok(!JSON.stringify(saved).includes(enrollment.code))
  const selfSignup={...basic,identity:'admin',account:'roster-'+marker,staffNumber:enrollment.staffNumber,staffCode:enrollment.code}
  await post(guest,'/auth/register',422,{...selfSignup,staffNumber:'unknown-'+marker})
  await post(guest,'/auth/register',422,{...selfSignup,staffCode:randomUUID()})
  await post(staff,rosterPath+'/'+enrollment.staffNumber+'/revoke',204)
  await post(guest,'/auth/register',422,selfSignup)
  enrollment.code=randomUUID()
  await post(staff,rosterPath,204,enrollment)
  const newStaff=client()
  await post(newStaff,'/auth/register',201,{...selfSignup,staffCode:enrollment.code})
  assert.equal((await newStaff(prefix+'/admin/access',200)).role,'FINANCE')
  await newStaff(prefix+rosterPath,403)
  await post(guest,'/auth/register',422,{...selfSignup,staffCode:enrollment.code,account:'second-'+marker})
  await post(staff,rosterPath,409,enrollment)
  const used=(await staff(prefix+rosterPath,200)).find(row=>row.staffNumber===enrollment.staffNumber.toUpperCase())
  assert.equal(used.state,'USED')
  assert.equal(used.accountName,selfSignup.account)
  const batch='/admin/registration-workbooks/staff'
  const batchCode=randomUUID()
  const batchRow={row:2,values:['XLS-'+marker,batchCode,'财务','2']}
  const badRows={rows:[batchRow,{row:7,values:['xls-'+marker,'too-short','其他','100']}]}
  await post(reviewer,batch+'/preview',403,badRows)
  const problems=await post(staff,batch+'/preview',200,badRows)
  assert.ok(problems[0].errors.some(error=>error.includes('重复')))
  assert.ok(problems[1].errors.some(error=>error.includes('登记码')))
  await post(staff,batch+'/confirm',409,badRows)
  assert.ok(!(await staff(prefix+rosterPath,200)).some(row=>row.staffNumber==='XLS-'+marker.toUpperCase()))
  const rows={rows:[batchRow,{row:3,values:['XLS2-'+marker,randomUUID(),'审计只读','5']}]}
  assert.ok((await post(staff,batch+'/preview',200,rows)).every(row=>row.errors.length===0))
  await post(staff,batch+'/confirm',204,rows)
  await post(staff,batch+'/confirm',409,rows)
  const batchStaff=client()
  await post(batchStaff,'/auth/register',201,{...selfSignup,account:'excel-'+marker,staffNumber:batchRow.values[0],staffCode:batchCode})
  assert.equal((await batchStaff(prefix+'/admin/access',200)).role,'FINANCE')
  const profile={...orgSignup,creditCode:randomUUID().replaceAll('-','').slice(0,18).toUpperCase(),
    account:'orgxls-'+marker,evidenceRef:'ORG-XLS-'+marker}
  const orgBatch='/admin/registration-workbooks/organizations'
  const profileRows={rows:[{row:2,values:[profile.creditCode,profile.organization,profile.evidenceRef,profile.validTo]}]}
  assert.deepEqual((await post(staff,orgBatch+'/preview',200,profileRows))[0].errors,[])
  await post(staff,orgBatch+'/confirm',204,profileRows)
  const profilesPath='/admin/organization-registration-profiles'
  await reviewer(prefix+profilesPath,403)
  assert.ok((await staff(prefix+profilesPath,200)).some(row=>row.creditCode===profile.creditCode))
  const profileOrg=client()
  await post(profileOrg,'/auth/register',422,{...profile,evidenceRef:'wrong'})
  profile.evidenceRef+='-EDIT'
  await post(staff,profilesPath,204,{creditCode:profile.creditCode,organization:profile.organization,evidenceRef:profile.evidenceRef,validTo:profile.validTo})
  await post(profileOrg,'/auth/register',202,profile)
  await post(profileOrg,'/auth/login',403,profile)
  const issued=await post(staff,'/admin/users/'+registered.userId+'/recovery-code',200)
  await post(guest,'/auth/recover',204,{account:credentials.account,code:issued.code,password:'New8passAgain'})
  await newUser(prefix+'/me/privacy',401)
  await post(newUser,'/auth/login',200,{...credentials,password:'New8passAgain'})
  assert.ok((await staff(prefix+'/admin/audit',200)).some(row=>row.actionCode==='PASSWORD_RECOVERY_ISSUED' && row.targetRef===registered.userId))
}

await post(user,'/auth/register',201,{...basic,account:'adult-'+marker})
async function paymentFor(request, amount) {
  const consent=await post(request,'/me/consents',201)
  const {handoffId}=await post(request,'/projects/'+loveBox.id+'/channel-handoffs',201,consent,randomUUID())
  await post(request,'/demo/channel/handoffs/'+handoffId+'/payment',202,{amountFen:String(amount)},randomUUID())
  return (await eventually(()=>processUnit(request,handoffId),row=>row.status==='CONFIRMED')).donation.id
}
const orgLove='/org/projects/'+loveBox.id
const snapshot=await org(prefix+orgLove+'/dashboard',200)
const early=await paymentFor(user,BigInt(snapshot.targetFen)-BigInt(snapshot.netFen)-300n)
const late=await paymentFor(newUser,700)
assert.deepEqual(await post(org,orgLove+'/overflow-refund',200),{refundedFen:'400',count:1})
assert.deepEqual(await post(org,orgLove+'/overflow-refund',200),{refundedFen:'0',count:0})
const ledger=await finance(prefix+'/admin/ledger',200)
assert.equal(ledger.find(row=>row.id===early).refundedFen,'0')
assert.equal(ledger.find(row=>row.id===late).refundedFen,'400')
assert.equal((await org(prefix+orgLove+'/dashboard',200)).netFen,snapshot.targetFen)
const notes=await newUser(prefix+'/me/overflow-notes',200)
assert.equal(notes[0].refundFen,'400')
assert.equal(notes[0].projectTitle,'爱心箱')
assert.ok(notes[0].organization && notes[0].issuedAt)
assert.deepEqual(await user(prefix+'/me/overflow-notes',200),[])

const position={distance:13,offset:7}
for(const request of [user,newUser,other]) {
  const profile=await request(prefix+'/me/privacy',200)
  await request(prefix+'/me/privacy',200,{method:'PUT',body:{...profile,plazaVisible:true,interactionAllowed:true}})
  await post(request,'/plaza/enter',200,position)
}
const invitationsPath='/plaza/dance-invitations'
const adult=await user(prefix+'/me/privacy',200)
const friend=await newUser(prefix+'/me/privacy',200)
const otherPlayer=await other(prefix+'/me/privacy',200)
await post(user,invitationsPath,409,{friendId:friend.id})
await post(user,'/me/friends/'+otherPlayer.id,204)
const declined=await post(user,invitationsPath,200,{friendId:otherPlayer.id})
await post(other,invitationsPath+'/'+declined.id+'/respond',204,{accept:false})
assert.equal((await user(prefix+'/me/friends',200)).find(row=>row.id===otherPlayer.id).inviteState,'DECLINED')
await post(user,invitationsPath,409,{friendId:otherPlayer.id})
await post(user,'/me/friends/'+friend.id,204)
const friendState=async()=> (await user(prefix+'/me/friends',200)).find(row=>row.id===friend.id)
assert.deepEqual([ (await friendState()).online,(await friendState()).nearby,(await friendState()).canInvite ],[true,true,true])
await post(newUser,'/plaza/enter',200,{...position,distance:200})
assert.deepEqual([ (await friendState()).online,(await friendState()).nearby ],[true,false])
await post(newUser,'/plaza/leave',204)
assert.equal((await friendState()).online,false)
await post(newUser,'/plaza/enter',200,position)
const withdrawn=await post(user,invitationsPath,200,{friendId:friend.id})
assert.equal((await friendState()).inviteState,'PENDING')
await post(newUser,invitationsPath+'/'+withdrawn.id+'/withdraw',409)
await post(user,invitationsPath+'/'+withdrawn.id+'/withdraw',204)
assert.equal((await friendState()).inviteState,'WITHDRAWN')
await post(newUser,invitationsPath+'/'+withdrawn.id+'/respond',409,{accept:true})
const invite=await post(user,invitationsPath,200,{friendId:friend.id})
assert.notEqual(invite.id,withdrawn.id)
assert.equal((await post(user,invitationsPath,200,{friendId:friend.id})).id,invite.id)
assert.ok((await post(newUser,'/plaza/enter',200,position)).invitations.some(item=>item.id===invite.id && item.senderId===adult.id))
assert.ok(!(await post(other,'/plaza/enter',200,position)).invitations.some(item=>item.id===invite.id))
await post(other,invitationsPath+'/'+invite.id+'/respond',409,{accept:true})
await post(newUser,invitationsPath+'/'+invite.id+'/respond',422,{})
await post(newUser,invitationsPath+'/'+invite.id+'/respond',204,{accept:true})
assert.equal((await friendState()).inviteState,'ACCEPTED')
await post(newUser,invitationsPath+'/'+invite.id+'/respond',409,{accept:true})
const dance=(await post(user,'/plaza/enter',200,position)).dance
assert.equal(dance.members.length,2)
assert.equal(dance.durationMs,32000)
assert.ok(dance.remainingMs>28000 && dance.remainingMs<=32000)
assert.equal((await post(other,'/plaza/enter',200,position)).dance.id,dance.id)
assert.equal((await post(other,'/plaza/dance',200,{id:dance.id})).members.length,3)
assert.equal((await post(user,'/plaza/enter',200,position)).dance.members.length,3)
assert.equal((await newUser(prefix+'/me/interactions',200))[0].gesture,'DANCE')
assert.ok((await user(prefix+'/me/interactions',200)).filter(event=>event.gesture==='DANCE').length>=2)
await post(other,'/plaza/enter',200,{...position,distance:200})
await post(other,'/plaza/dance',200,{id:dance.id})

await post(user, '/auth/logout', 204)
await user(prefix + '/me/timeline', 401)
console.log('PASS: donation, refunds, tickets, reconciliation, project workflow, privacy, moderation, support, signup, staff access, feeding, wardrobe, overflow and multiplayer dance.')
