import { api, post } from './api'

export type Session = { role:'guest'|'user'|'org'|'admin'; demoEnabled:boolean; registered:boolean }
export const session = () => api<Session>('/auth/session')
export const signOut = async () => {
  await post('/auth/logout')
  location.assign('/?identity=user')
}

export async function authorize(role:'org'|'admin') {
  const current=await session()
  if (current.role===role) return current
  location.replace('/?identity='+role)
}
