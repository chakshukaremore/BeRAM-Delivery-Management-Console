import { useCallback, useEffect, useState } from 'react'

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000'

export async function api(path, { method = 'GET', body } = {}) {
  const token = sessionStorage.getItem('token')
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401 && token) {
    sessionStorage.clear()
    location.reload()
  }
  if (!res.ok) throw new Error(data.message || 'Request failed')
  return data
}

// Fetch now, then again every 3 seconds
export function usePolling(path) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const refresh = useCallback(
    () => api(path).then((d) => { setData(d); setError('') }).catch((e) => setError(e.message)),
    [path],
  )
  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 3000)
    return () => clearInterval(id)
  }, [refresh])
  return { data, error, refresh }
}

export const STATUSES = ['placed', 'accepted', 'rider_assigned', 'picked_up', 'delivered', 'cancelled']
export const label = (s) => s.replace('_', ' ')
