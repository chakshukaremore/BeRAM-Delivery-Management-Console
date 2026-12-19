import { useEffect, useState } from 'react'
import { api, usePolling, STATUSES, label } from './api'
import RiderMap from './RiderMap'
import ResetDemo from './ResetDemo'
import Analytics from './Analytics'
import AddressPicker from './AddressPicker'

export default function Admin() {
  const orders = usePolling('/orders')
  const riders = usePolling('/riders')
  const stores = usePolling('/stores')
  const [tab, setTab] = useState('placed')
  const [message, setMessage] = useState('')
  const [showAnalytics, setShowAnalytics] = useState(false)
  const [place, setPlace] = useState({ address: '', location: null })

  // The footer's "Analytics" link opens the section too
  useEffect(() => {
    const open = () => location.hash === '#analytics' && setShowAnalytics(true)
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])

  const all = orders.data?.orders || []
  const fleet = riders.data?.riders || []
  const count = (s) => all.filter((o) => o.status === s).length
  const riderName = (o) => o.rider?.user?.name || 'Not assigned'

  async function run(path, options) {
    try {
      setMessage((await api(path, options)).message)
      return true
    } catch (err) {
      setMessage(err.message)
      return false
    } finally {
      orders.refresh()
      riders.refresh()
    }
  }

  async function create(e) {
    e.preventDefault()
    const form = e.target
    if (!place.location) {
      setMessage('Choose a delivery location: pick an address suggestion or click the map.')
      return
    }
    const f = Object.fromEntries(new FormData(form))
    const body = {
      store: f.store,
      customerName: f.customerName,
      customerPhone: f.customerPhone,
      customerLocation: place.location,
      orderAmount: Number(f.orderAmount),
    }
    if (await run('/orders', { method: 'POST', body })) {
      form.reset()
      setPlace({ address: '', location: null })
      setTab('placed')
    }
  }

  return (
    <>
      {(orders.error || message) && <p className="notice" role="status">{orders.error || message}</p>}

      <div className="toolbar">
        <ResetDemo scope="admin" onDone={() => { setMessage(''); orders.refresh(); riders.refresh(); stores.refresh() }} />
        <button className="ghost" aria-expanded={showAnalytics} aria-controls="analytics" onClick={() => setShowAnalytics(!showAnalytics)}>
          {showAnalytics ? 'Hide analytics' : 'Analytics'}
        </button>
      </div>

      <nav className="stats" id="overview">
        {STATUSES.map((s) => (
          <button key={s} className={`${s} ${tab === s ? 'on' : ''}`} onClick={() => setTab(s)}>
            <b>{count(s)}</b>{label(s)}
          </button>
        ))}
      </nav>

      {showAnalytics && <section id="analytics" className="block"><Analytics /></section>}

      <div className="grid" id="live-map">
        <RiderMap riders={fleet} orders={all} />
        <form className="panel" id="create-order" onSubmit={create}>
          <h2>Create order</h2>
          <label>Store
            <select name="store" required>
              {stores.data?.stores.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
            </select>
          </label>
          <label>Customer name<input name="customerName" required /></label>
          <label>Phone<input name="customerPhone" pattern="[0-9]{10}" title="10 digits" required /></label>
          <AddressPicker value={place} onChange={setPlace} />
          <label>Amount (₹)<input name="orderAmount" type="number" min="1" required /></label>
          <button>Create order</button>
        </form>
      </div>

      <section className="panel scroll" id="orders">
        <h2>Orders: {label(tab)} ({count(tab)})</h2>
        <table>
          <thead><tr><th>Customer</th><th>Store</th><th>Amount</th><th>Rider</th><th>Actions</th></tr></thead>
          <tbody>
            {all.filter((o) => o.status === tab).slice(0, 50).map((o) => (
              <tr key={o._id}>
                <td>{o.customerName}<br /><small>{o.customerPhone}</small></td>
                <td>{o.store?.name}</td>
                <td>₹{o.orderAmount}</td>
                <td>{riderName(o)}</td>
                <td>
                  {o.status === 'placed' && <button onClick={() => run(`/orders/${o._id}/accept`, { method: 'PATCH' })}>Accept</button>}
                  {['placed', 'accepted'].includes(o.status) && <button className="ghost" onClick={() => run(`/orders/${o._id}/cancel`, { method: 'PATCH' })}>Cancel</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {count(tab) === 0 && <p>No orders in this status.</p>}
        {count(tab) > 50 && <p>Showing the newest 50.</p>}
      </section>
    </>
  )
}
