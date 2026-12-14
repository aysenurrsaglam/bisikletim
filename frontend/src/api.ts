import { QueryClient, useQuery } from '@tanstack/react-query'
export const labels = {
  NEW: 'Yeni Bildirim',
  UNDER_REVIEW: 'İnceleniyor',
  APPROVED: 'Onaylandı',
  ASSIGNED: 'Personele Atandı',
  IN_PROGRESS: 'Devam Ediyor',
  PENDING_VERIFICATION: 'Kontrol Bekliyor',
  RESOLVED: 'Çözüldü',
  REJECTED: 'Reddedildi',
}
export const priorities = { LOW: 'Düşük', MEDIUM: 'Orta', HIGH: 'Yüksek' }
export const roles = { admin: 'Yönetici', supervisor: 'Bakım Sorumlusu', field_worker: 'Saha Personeli' }
export type Status = keyof typeof labels
export type Priority = keyof typeof priorities
export type User = {
  id: number
  full_name: string
  role: keyof typeof roles
  email: string
  is_active: boolean
  district: string | null
}
export type Options = { categories: string[]; districts: string[]; demo: boolean; max_mb: number }
export type Photo = { id: number; created_at: string }
export type Point = { latitude: number; longitude: number }
export type Report = Point & {
  id: number
  description: string
  category: string
  district: string
  status: Status
  is_demo: boolean
  updated_at: string
  created_at: string
  priority_score: number
  priority_factors: { severity: string; reasons: string[] }
  suggested_priority: Priority
  final_priority: Priority | null
  photos: Photo[]
  task: null | {
    id: number
    worker: Pick<User, 'id' | 'full_name'>
    status: string
    assigned_at: string
    instructions: string
    maintenance_description: string
    photos: Photo[]
  }
}
export type Page = { items: Report[]; total: number; size: number; page: number }
export type Event = { new_status: Status; notes: string; created_at: string }
export type Datum = { name: string; value: number; active?: number }
export type Location = Point & { id: number; status: Status; priority: Priority }
export type Metrics = {
  total: number
  pending: number
  response: number | null
  resolution: number | null
  district: Datum[]
  category: Datum[]
  priority: Datum[]
  status: Datum[]
  trends: Datum[]
  personnel: Datum[]
  locations: Location[]
}
export const date = (s: string) =>
  new Date(s).toLocaleString('tr-TR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Europe/Istanbul',
  })
export const client = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 15000 } },
})
export async function api<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  const csrf =
    document.cookie
      .split('; ')
      .find((c) => c.startsWith('csrf='))
      ?.slice(5) || ''
  const form = body instanceof FormData
  const res = await fetch('/api/v1' + path, {
    method,
    headers: {
      ...(form || !body ? {} : { 'Content-Type': 'application/json' }),
      ...(method !== 'GET' ? { 'X-CSRF': csrf } : {}),
    },
    body: form ? body : JSON.stringify(body),
  }).catch(() => {
    throw Error('Bağlantı kurulamadı. Tekrar deneyin.')
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && path != '/auth/login') {
      client.setQueryData(['/auth/me'], null)
      if (path === '/auth/me') return null as T
    }
    throw Error(data?.detail || 'İşlem tamamlanamadı. Lütfen tekrar deneyin.')
  }
  return data
}
export function useData<T>(path: string, enabled = true) {
  return useQuery<T>({ queryKey: [path], queryFn: () => api<T>(path), enabled })
}
export function useOptions() {
  return useData<Options>('/options')
}
export const query = (values: Record<string, string>) =>
  '?' + new URLSearchParams(Object.entries(values).filter(([, v]) => v)).toString()
