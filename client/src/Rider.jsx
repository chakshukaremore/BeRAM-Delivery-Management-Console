import { usePolling, label } from './api'
import ResetDemo from './ResetDemo'

export default function Rider() {
  const { data, error, refresh } = usePolling('/rider/me')
  if (error) return <p className="notice">{error}</p>
  if (!data) return <p>Loading your orders…</p>

  const active = data.orders.filter((o) => o.status !== 'delivered')
  const done = data.orders.filter((o) => o.status === 'delivered')

  const STEPS = [['rider_assigned', 'Assigned'], ['picked_up', 'Picked up'], ['delivered', 'Delivered']]
  const card = (o) => (
    <article className="panel" key={o._id}>
      <span className={`badge ${o.status}`}>{label(o.status)}</span>
      <ol className="track" aria-label="Order progress">
        {STEPS.map(([s, text], i) => (
          <li key={s} className={i <= STEPS.findIndex(([k]) => k === o.status) ? 'done' : ''}>{text}</li>
        ))}
      </ol>
      <h3>{o.customerName} · ₹{o.orderAmount}</h3>
      <p>{o.customerPhone}</p>
      <p>Pick up: {o.store?.name}, {o.store?.address}</p>
      <p>Drop: {o.customerLocation.lat.toFixed(4)}, {o.customerLocation.lng.toFixed(4)}</p>
    </article>
  )

  const { rider } = data
  const updated = rider.locationUpdatedAt
    ? new Date(rider.locationUpdatedAt).toLocaleString()
    : 'No movement recorded yet'

  return (
    <div className="rider-page">
      <section className="panel status" id="status">
        <span className={`dot ${rider.isAvailable ? 'free' : 'busy'}`} />
        <div>
          <strong>{rider.isAvailable ? 'Available' : 'Busy'}</strong>
          <small>{rider.activeOrdersCount} of 2 active orders</small>
        </div>
        <small>Last location update: {updated}</small>
        <ResetDemo scope="rider" onDone={refresh} />
      </section>
      <h2 id="active-orders">Active orders ({active.length} of 2)</h2>
      <div className="cards">{active.map(card)}</div>
      {!active.length && <p>No active orders. New assignments appear here.</p>}
      <h2 id="delivered">Delivered ({done.length})</h2>
      <div className="cards">{done.slice(0, 12).map(card)}</div>
    </div>
  )
}
