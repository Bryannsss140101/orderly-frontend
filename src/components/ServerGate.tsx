import { useEffect, useState, type ReactNode } from 'react'

const API_URL: string = import.meta.env.VITE_API_URL || ''
const GIVE_UP_AFTER = 180_000

type Status = 'checking' | 'starting' | 'ready' | 'failed'

/**
 * The hosted server sleeps when nobody uses it and needs over a minute to wake up.
 * Wait for it before loading the app, so requests do not fail and end the session.
 */
export default function ServerGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(API_URL ? 'checking' : 'ready')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!API_URL) return
    let active = true
    let request: AbortController | null = null
    const notice = window.setTimeout(() => setStatus((current) => current === 'checking' ? 'starting' : current), 2500)
    void (async () => {
      const deadline = Date.now() + GIVE_UP_AFTER
      while (active && Date.now() < deadline) {
        const current = new AbortController()
        request = current
        const limit = window.setTimeout(() => current.abort(), 30_000)
        try {
          const response = await fetch(`${API_URL}/actuator/health`, { cache: 'no-store', signal: current.signal })
          if (response.ok) { if (active) setStatus('ready'); return }
        } catch { /* Still asleep or offline: try again. */ }
        finally { window.clearTimeout(limit) }
        await new Promise((resolve) => window.setTimeout(resolve, 2000))
      }
      if (active) setStatus('failed')
    })()
    return () => { active = false; request?.abort(); window.clearTimeout(notice) }
  }, [attempt])

  if (status === 'ready') return children
  if (status === 'failed') return <div className="full-message" role="alert"><div><h1>No se pudo conectar</h1><p>Revisa tu internet y vuelve a intentarlo.</p><button type="button" className="btn" onClick={() => { setStatus('checking'); setAttempt((current) => current + 1) }}>Reintentar</button></div></div>
  return <div className="full-message" role="status">{status === 'starting' && <div><h1>Iniciando el servidor…</h1><p>Puede tardar hasta dos minutos si no se ha usado en un rato. Se abrirá solo.</p></div>}</div>
}
