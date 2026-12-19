import { useState } from 'react'
import { usePolling } from './api'

// Real events saved by the backend; the unread count is remembered per user in this browser
export default function Notifications({ user }) {
  const key = `beram-seen-${user.email}`
  const { data, error } = usePolling('/notifications')
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(() => {
    const saved = localStorage.getItem(key)
    if (saved) return Number(saved)
    localStorage.setItem(key, String(Date.now())) // events before the first login count as read
    return Date.now()
  })

  const items = data?.notifications || []
  const isNew = (n) => new Date(n.createdAt).getTime() > seen
  const unread = items.filter(isNew).length

  function markRead() {
    localStorage.setItem(key, String(Date.now()))
    setSeen(Date.now())
  }

  return (
    <div className="bell">
      <button className="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        Notifications{unread > 0 && <span className="badge-count">{unread}</span>}
      </button>
      {open && (
        <div className="bell-panel panel" role="region" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            <button className="ghost" onClick={markRead} disabled={!unread}>Mark all read</button>
          </div>
          {error && <p className="error">{error}</p>}
          {!error && !items.length && <p>No notifications yet.</p>}
          <ul>
            {items.map((n) => (
              <li key={n._id} className={isNew(n) ? 'new' : ''}>
                {n.message}
                <small>{new Date(n.createdAt).toLocaleString()}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
