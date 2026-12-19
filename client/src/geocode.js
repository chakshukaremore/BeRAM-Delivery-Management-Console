// OpenStreetMap Nominatim client. Usage policy: max 1 request per second, no bulk use.
// The public server is meant for light use; for heavy production use, point
// VITE_GEOCODER_URL at your own Nominatim instance or a hosted geocoding service.
const baseUrl = () => import.meta.env.VITE_GEOCODER_URL || 'https://nominatim.openstreetmap.org'
const COUNTRY = 'in' // bias results to India; set to '' to search worldwide
const MIN_GAP_MS = 1100

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const aborted = () => new DOMException('Aborted', 'AbortError')
const cache = new Map()
let chain = Promise.resolve()
let last = 0

// Every request (search and reverse) goes through one queue, spaced at least 1.1 s apart
function limited(task, signal) {
  const run = chain.then(async () => {
    if (signal?.aborted) throw aborted()
    const wait = last + MIN_GAP_MS - Date.now()
    if (wait > 0) await sleep(wait)
    if (signal?.aborted) throw aborted() // superseded while waiting: skip the network call
    last = Date.now()
    return task()
  })
  chain = run.catch(() => {})
  return run
}

export async function searchAddress(query, signal) {
  const key = query.trim().toLowerCase()
  if (cache.has(key)) return cache.get(key)
  const params = new URLSearchParams({ format: 'jsonv2', q: query, limit: '5', 'accept-language': 'en' })
  if (COUNTRY) params.set('countrycodes', COUNTRY)
  const res = await limited(() => fetch(`${baseUrl()}/search?${params}`, { signal }), signal)
  if (!res.ok) throw new Error(`Address search failed (${res.status})`)
  const places = (await res.json())
    .map((r) => ({ id: r.place_id, label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
  cache.set(key, places)
  return places
}

// Returns the address text for a map click, or null when none is available
export async function reverseGeocode(lat, lng) {
  const params = new URLSearchParams({ format: 'jsonv2', lat, lon: lng, zoom: '18', 'accept-language': 'en' })
  const res = await limited(() => fetch(`${baseUrl()}/reverse?${params}`))
  if (!res.ok) throw new Error(`Reverse geocoding failed (${res.status})`)
  return (await res.json()).display_name || null
}
