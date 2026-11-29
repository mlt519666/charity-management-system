export const API = '/api/v1'

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  const response = await fetch(API + path, { ...init, headers, credentials: 'same-origin' })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new ApiError(response.status, body.code ?? 'HTTP_ERROR',
      body.message || '请求失败（' + response.status + '）')
  }
  if (response.status === 204 || response.headers.get('content-length') === '0') return undefined as T
  return await response.json() as T
}

export function post<T>(path: string, payload?: object, key?: string): Promise<T> {
  return api<T>(path, {
    method: 'POST',
    body: payload === undefined ? undefined : JSON.stringify(payload),
    headers: key ? { 'Idempotency-Key': key } : undefined,
  })
}

export type Project = {
  id: string; title: string; summary: string; organization: string; status: string
  targetFen: string; netFen: string; donationOpen: boolean; category: string
  unitFen: string | null; totalUnits: number | null; remainingUnits: number | null
}
export type ProjectDetails = Project & {
  filingNo: string | null; startsAt: string; endsAt: string; publishedAt: string
  beneficiary: string | null; budgetSummary: string | null; progressSummary: string | null
}
export type PublicProgress = { id: string; kind: 'PROGRESS' | 'CLOSE'; body: string; publishedAt: string }
export type OrgProject = Pick<Project,'id' | 'title' | 'status' | 'targetFen' | 'netFen'> & {
  donors: number; donations: number; reviewNote: string | null
}
export type Receipt = {
  id: string; handoffId: string; projectId: string; title: string
  status: 'CONFIRMED' | 'PARTIALLY_REFUNDED' | 'REFUNDED'
  paidFen: string; refundedFen: string; netFen: string; paidAt: string
}
export type Handoff = { handoffId: string; url: string; expiresAt: string }
export type Result = { status: 'PENDING' | 'FAILED' | Receipt['status']; donation: Receipt | null; projectTitle: string; organization: string; ageBand: string; unitFen: string | null }
export type Pig = { id: string; balance: number; points: number }
export type Counts = { projects: number; donations: number; refunds: number; pending: number; conflicts: number; netFen: string }
export type ChannelEvent = { id: string; eventRef: string; status: string; receivedAt: string }
export type Draft = {
  title: string; summary: string; beneficiary: string; budget: string; targetFen: string
  filingNo: string; startsAt: string; endsAt: string; unitFen?: string | null; totalUnits?: number | null
}
export type Qualification = {
  id: string; organization: string; evidenceRef: string; validTo: string; status: string; reviewNote: string | null
}
export type ProjectReview = Pick<Draft,'title' | 'summary' | 'beneficiary' | 'budget' | 'targetFen' | 'filingNo'> & {
  id: string; organization: string; revision: number; state: string; reviewNote: string | null; reviewedBy: string | null
}
export type ProjectUpdate = {
  id: string; projectId: string; title: string; kind: string; body: string; state: string
  reviewNote: string | null; createdAt: string
}
export type Donor = { reference: string; amountFen: string; paidAt: string }
export type Privacy = {
  id: string; pigNumber: string; nickname: string; ageBand: string; donationAnonymous: boolean; plazaVisible: boolean
  interactionAllowed: boolean; revision: number
}
export type PlazaPost = { id: string; kind: string; body: string; signature: string; isPublic: boolean; state: string; reactions: number; createdAt: string }
export type Plaza = { online: number; posts: PlazaPost[] }
export type LanternComment = { id:string; postId:string; nickname:string; body:string; hidden:boolean; createdAt:string }
export type Support = { id: string; caseKind: string; body: string; state: string; resolution: string | null; createdAt: string }
export type DonationTicket = { id: string; title: string; state: string; netFen: string; issuedAt: string | null }
export type LedgerRow = {
  id: string; title: string; transactionRef: string; paidFen: string; refundedFen: string; netFen: string; paidAt: string
}
export type Reconciliation = { payments: number; refunds: number; donationNetFen: string; ledgerNetFen: string; differences: number }
export type ManagedUser = { id: string; accountName: string | null; nickname: string; ageBand: string; status: string; points: number; plazaVisible: boolean }
export type AuditRow = { id: string; actorRef: string; actionCode: string; targetRef: string; state: string; recordedAt: string }
export type FeedEntry = { id: string; points: number; occurredAt: string }
export type GrowthRule = { version: number; pointsPerFeed: number }
export type PlatformAccess = { actorId: string; role: string; capabilities: string[] }
export type StaffRole = { id: string; name: string; role: string }

const dateTime = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai',
})
export const chinaDateTime = (value: string) => dateTime.format(new Date(value))

export function toFen(yuan: string): string {
  const amount = yuan.trim()
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount)) throw new Error('请输入有效金额，最多两位小数')
  const [whole = '0', fraction = ''] = amount.split('.')
  const fen = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  if (fen === 0n) throw new Error('金额须大于零')
  return fen.toString()
}

export function money(fen: string): string {
  const amount = BigInt(fen)
  const negative = amount < 0n
  const absolute = negative ? -amount : amount
  return (negative ? '−' : '') + '¥' + (absolute / 100n).toLocaleString('zh-CN')
    + '.' + (absolute % 100n).toString().padStart(2, '0')
}

const statusNames: Record<string, string> = {
  OPEN: '募集中', PAUSED: '暂停', CLOSED: '已结束', SOLD_OUT: '已满额', DRAFT: '草稿', CONFIRMED: '已确认',
  PARTIALLY_REFUNDED: '部分退款', REFUNDED: '已全额退款', PENDING: '待确认',
  APPLIED: '已处理', RECEIVED: '已接收', WAIT_DEP: '等待原交易', CONFLICT: '待复核', FAILED: '待复核',
  REVIEW: '待审核', WAIT_CHANNEL: '待上架', SUBMITTED: '待审核', APPROVED: '已通过', REJECTED: '已驳回',
  VERIFIED: '已认证', PUBLISHED: '已发布', HIDDEN: '已隐藏', PRIVATE: '仅自己可见', ACTIVE: '正常', RESTRICTED: '已冻结',
  REQUESTED: '待开具', ISSUED: '已开具', VOID: '已作废', INVESTIGATING: '处理中', RESOLVED: '已解决',
  WISH: '许愿', LAMP: '河灯', REPORT: '举报', QUESTION: '咨询', COMPLAINT: '投诉',
  PROGRESS: '项目进展', CLOSE: '项目结项', ADULT: '成年人', U14: '未满 14 岁', TEEN: '未成年人', UNKNOWN: '未确认',
  SYSTEM_ADMIN: '系统管理员', REVIEWER: '运营审核', FINANCE: '财务', AUDITOR: '审计只读', ORG_REGISTRAR:'资质与舞台管理员',
}
export const statusName = (status: string) => statusNames[status] ?? status

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '请求失败，请稍后重试'
}
