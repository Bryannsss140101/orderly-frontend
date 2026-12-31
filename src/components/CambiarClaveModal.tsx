import { useState, type FormEvent } from 'react'
import { parseApiError } from '../api/client'
import { useAuth } from '../context/AuthContext'
import Alert from './Alert'
import Modal from './Modal'
import PasswordInput from './PasswordInput'

export default function CambiarClaveModal({ onClose }: { onClose: () => void }) {
  const { user, cambiarClave } = useAuth()
  const minimum = user?.rol === 'ADMIN' ? 10 : 6
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError('')
    try { await cambiarClave({ actual, nueva }); setDone(true) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setBusy(false) }
  }

  return <Modal title="Cambiar contraseña" onClose={onClose} busy={busy}>
    {done ? <><Alert kind="ok">Contraseña cambiada. Tu cuenta se cerró en los demás equipos.</Alert><button type="button" className="btn large" onClick={onClose}>Listo</button></>
      : <form className="form" onSubmit={handleSubmit}>
        <label htmlFor="current-password">Contraseña actual<PasswordInput id="current-password" autoComplete="current-password" required maxLength={100} value={actual} onChange={(event) => setActual(event.target.value)}/></label>
        <label htmlFor="next-password">Contraseña nueva<PasswordInput id="next-password" autoComplete="new-password" required minLength={minimum} maxLength={72} value={nueva} onChange={(event) => setNueva(event.target.value)}/><small>Mínimo {minimum} caracteres</small></label>
        {error && <Alert>{error}</Alert>}
        <button className="btn large" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>}
  </Modal>
}
