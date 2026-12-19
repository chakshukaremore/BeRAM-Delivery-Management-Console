import { useEffect, useRef, useState } from 'react'
import { api } from './api'

// scope "admin" resets all demo data, scope "rider" resets only the logged-in rider
export default function ResetDemo({ scope, onDone }) {
  const [enabled, setEnabled] = useState(null) // null while loading
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const dialog = useRef(null)
  const isAdmin = scope === 'admin'

  // The server decides whether resets are allowed (DEMO_MODE)
  useEffect(() => {
    api('/demo/status').then((d) => setEnabled(d.demoMode)).catch(() => setEnabled(false))
  }, [])

  async function confirm() {
    if (busy) return
    setBusy(true)
    try {
      const data = await api(isAdmin ? '/demo/reset' : '/demo/reset/me', { method: 'POST' })
      setResult({ ok: true, text: data.message })
      onDone?.()
    } catch (err) {
      setResult({ ok: false, text: err.message })
    } finally {
      setBusy(false)
      dialog.current.close()
    }
  }

  return (
    <div className="reset">
      <button
        className="ghost"
        onClick={() => { setResult(null); dialog.current.showModal() }}
        disabled={busy || !enabled}
        title={enabled === false ? 'Reset is off: set DEMO_MODE=true on the server' : undefined}
      >
        {busy ? 'Resetting…' : isAdmin ? 'Reset Demo Data' : 'Reset My Demo Account'}
      </button>
      {enabled === false && isAdmin && <small>Reset is off. Set DEMO_MODE=true in server/.env and restart the server.</small>}
      {result && <span role="status" className={result.ok ? 'ok' : 'error'}>{result.text}</span>}

      <dialog ref={dialog} onCancel={(e) => busy && e.preventDefault()}>
        <h2>{isAdmin ? 'Reset demo data?' : 'Reset your demo account?'}</h2>
        <p>
          {isAdmin
            ? 'This restores the 5 demo stores, 10 demo riders and their demo orders, locations and availability. Orders you created yourself are not deleted.'
            : 'This restores your demo location, availability and demo orders. Other riders are not affected.'}
        </p>
        <button onClick={confirm} disabled={busy}>{busy ? 'Resetting…' : 'Yes, reset'}</button>
        <button className="ghost" onClick={() => dialog.current.close()} disabled={busy}>Cancel</button>
      </dialog>
    </div>
  )
}
