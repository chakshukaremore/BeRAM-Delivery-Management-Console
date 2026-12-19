import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export default function RiderMap({ riders, orders }) {
  const el = useRef(null)
  const layer = useRef(null)

  useEffect(() => {
    const map = L.map(el.current).setView([21.13, 79.075], 12)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors' }).addTo(map)
    layer.current = L.layerGroup().addTo(map)
    return () => map.remove()
  }, [])

  // Redraw markers after each poll; the map itself is created once
  useEffect(() => {
    layer.current.clearLayers()
    riders.forEach((r) => {
      const mine = orders.filter((o) => o.rider?._id === r._id && ['rider_assigned', 'picked_up'].includes(o.status))
      const popup = document.createElement('div')
      popup.innerText = [r.user?.name, ...mine.map((o) => `${o.customerName}: ${o.status.replace('_', ' ')}`)].join('\n')
      L.circleMarker([r.currentLocation.lat, r.currentLocation.lng], {
        radius: 8,
        color: mine.length ? '#c2560c' : '#17705a',
        fillOpacity: 0.8,
      }).bindPopup(popup).addTo(layer.current)
    })
  }, [riders, orders])

  return <div className="map panel" ref={el} aria-label="Live rider map" />
}
