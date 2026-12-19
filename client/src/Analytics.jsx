import { usePolling } from './api'

export default function Analytics() {
  const { data, error } = usePolling('/analytics')
  if (error) return <p className="notice">{error}</p>
  if (!data) return null

  const t = data.totals
  const cards = [
    ['Total orders', t.total],
    ['Delivered', t.delivered],
    ['Cancelled', t.cancelled],
    ['Active', t.active],
    ['Avg delivery time', t.avgDeliveryMinutes === null ? '–' : `${t.avgDeliveryMinutes} min`],
    ['Delivery success rate', t.successRate === null ? '–' : `${t.successRate}%`],
  ]

  return (
    <div className="panel">
      <h2>Analytics</h2>
      <div className="kpis">
        {cards.map(([name, value]) => <div key={name}><b>{value}</b><small>{name}</small></div>)}
      </div>
      <small>Success rate = delivered ÷ (delivered + cancelled).</small>
      <div className="scroll">
        <table>
          <thead><tr><th>Rider</th><th>Delivered</th><th>Active</th><th>Avg delivery (min)</th><th>Status</th></tr></thead>
          <tbody>
            {data.riders.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td><td>{r.delivered}</td><td>{r.active}</td>
                <td>{r.avgDeliveryMinutes ?? '–'}</td>
                <td>{r.isAvailable ? 'Available' : 'Busy'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
