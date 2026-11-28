import { api, post } from './api'

type Portal = 'user'|'org'|'admin'
export type Session = { role:'guest'|Portal; demoEnabled:boolean; registered:boolean }
const productionPaths = {user:'/',org:'/org/',admin:'/admin/'}
const developmentPorts = {user:5173,org:5174,admin:5175}
export function portalUrl(role:Portal) {
  return import.meta.env.DEV ? `http://127.0.0.1:${developmentPorts[role]}/` : productionPaths[role]
}
export const session = () => api<Session>('/auth/session')
export const signOut = async () => {
  await post('/auth/logout')
  location.assign(portalUrl('user')+'?identity=user')
}

export async function authorize(role:'org'|'admin') {
  const current=await session()
  if (current.role===role) return current
  location.replace(portalUrl('user')+'?identity='+role)
}
