import { useState } from 'react'
import { api } from './api'
import Admin from './Admin'
import Rider from './Rider'
import Footer from './Footer'
import Notifications from './Notifications'

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(sessionStorage.getItem('user')))
  const [error, setError] = useState('')

  async function login(e) {
    e.preventDefault()
    try {
      const body = Object.fromEntries(new FormData(e.target))
      const { token, user } = await api('/auth/login', { method: 'POST', body })
      sessionStorage.setItem('token', token)
      sessionStorage.setItem('user', JSON.stringify(user))
      setUser(user)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  if (!user) {
    return (
      <form className="login panel" onSubmit={login}>
        <div className="brand dark"><span className="logo">B</span><strong>BeRAM</strong></div>
        <p>Smarter Deliveries. Better Operations.</p>
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" required /></label>
        {error && <p className="error">{error}</p>}
        <button>Sign in</button>
      </form>
    )
  }

  return (
    <div className="shell">
      <header>
        <div className="brand">
          <span className="logo">B</span>
          <div><strong>BeRAM</strong><small>Smarter Deliveries. Better Operations.</small></div>
        </div>
        <Notifications user={user} />
        <span>{user.name} ({user.role})</span>
        <button onClick={() => { sessionStorage.clear(); setUser(null) }}>Sign out</button>
      </header>
      <main>{user.role === 'admin' ? <Admin /> : <Rider />}</main>
      <Footer role={user.role} />
    </div>
  )
}
