import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { searchAddress, reverseGeocode } from './geocode'

const NAGPUR = [21.1458, 79.0882]
const DEBOUNCE_MS = 700

// value = { address, location: {lat, lng} | null }. Address and coordinates always change together:
// typing clears the location, picking a suggestion or clicking the map sets both.
export default function AddressPicker({ value, onChange }) {
  const [matches, setMatches] = useState([])
  const [status, setStatus] = useState('') // '', loading, empty, error
  const mapEl = useRef(null)
  const map = useRef(null)
  const marker = useRef(null)
  const latest = useRef(onChange)
  const clickId = useRef(0)
  useEffect(() => { latest.current = onChange })

  useEffect(() => {
    const m = L.map(mapEl.current).setView(NAGPUR, 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(m)
    m.on('click', async ({ latlng: { lat, lng } }) => {
      const id = ++clickId.current
      latest.current({ address: 'Finding address…', location: { lat, lng } })
      const name = await reverseGeocode(lat, lng).catch(() => null)
      if (id !== clickId.current) return // a newer click replaced this one
      latest.current({ address: name || `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`, location: { lat, lng } })
    })
    map.current = m
    return () => m.remove()
  }, [])

  // Keep the marker and map view in step with the selected coordinates
  useEffect(() => {
    marker.current?.remove()
    marker.current = null
    const loc = value.location
    if (!loc) return
    marker.current = L.circleMarker([loc.lat, loc.lng], { radius: 9, color: '#c2560c', fillOpacity: 0.9 }).addTo(map.current)
    map.current.setView([loc.lat, loc.lng], Math.max(map.current.getZoom(), 15))
  }, [value.location])

  // Debounced search: one request after the Admin pauses typing
  useEffect(() => {
    const q = value.address.trim()
    if (value.location || q.length < 3) return
    const ctrl = new AbortController()
    const timer = setTimeout(async () => {
      setStatus('loading')
      try {
        const found = await searchAddress(q, ctrl.signal)
        setMatches(found)
        setStatus(found.length ? '' : 'empty')
      } catch (err) {
        if (err.name !== 'AbortError') setStatus('error')
      }
    }, DEBOUNCE_MS)
    return () => { clearTimeout(timer); ctrl.abort() }
  }, [value.address, value.location])

  const choose = (p) => {
    clickId.current++ // ignore any pending map-click lookup
    setMatches([])
    setStatus('')
    onChange({ address: p.label, location: { lat: p.lat, lng: p.lng } })
  }

  return (
    <div className="picker">
      <label>Customer delivery address
        <input
          value={value.address}
          placeholder="Type an address, then pick a suggestion"
          autoComplete="off"
          onChange={(e) => { clickId.current++; setMatches([]); setStatus(''); onChange({ address: e.target.value, location: null }) }}
        />
      </label>
      {!value.location && status === 'loading' && <small>Searching…</small>}
      {!value.location && status === 'empty' && <small>No matching address. Try more detail or click the map.</small>}
      {!value.location && status === 'error' && <small className="error">Address search is unavailable. Click the map to choose a location.</small>}
      {!value.location && matches.length > 0 && (
        <ul className="suggest" role="listbox">
          {matches.map((p) => <li key={p.id} role="option" aria-selected="false" onClick={() => choose(p)}>{p.label}</li>)}
        </ul>
      )}
      <small>{value.location ? `Selected: ${value.location.lat.toFixed(5)}, ${value.location.lng.toFixed(5)}` : 'No location selected yet. You can also click the map.'}</small>
      <div className="picker-map" ref={mapEl} aria-label="Delivery location map" />
    </div>
  )
}
