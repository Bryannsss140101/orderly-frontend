import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import Alert from '../../components/Alert'
import PasswordInput from '../../components/PasswordInput'
import AuthShell from './AuthShell'

export default function RecuperarPage() {
  const { recuperarClave, isAuthenticated, isLoading } = useAuth()
  const [username, setUsername] = useState('')
  const [codigo, setCodigo] = useState('')
  const [nueva, setNueva] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  if (isAuthenticated) return <Navigate to="/" replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await recuperarClave({ username: username.trim(), codigo: codigo.trim(), nueva })
      navigate('/', { replace: true })
    } catch (cause) { setError(parseApiError(cause)) }
  }

  return <AuthShell title="Recupera tu acceso">
    <p>Si eres mozo o chef, pídele a tu administrador una contraseña nueva. Este formulario es solo para administradores.</p>
    <form className="form" onSubmit={handleSubmit}>
      <label htmlFor="recover-username">Usuario<input id="recover-username" autoComplete="username" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value)} maxLength={100} required/></label>
      <label htmlFor="recover-code">Código de recuperación<input id="recover-code" autoComplete="off" autoCapitalize="none" value={codigo} onChange={(event) => setCodigo(event.target.value)} maxLength={200} required/><small>Lo define quien administra el servidor</small></label>
      <label htmlFor="recover-password">Contraseña nueva<PasswordInput id="recover-password" autoComplete="new-password" value={nueva} onChange={(event) => setNueva(event.target.value)} minLength={10} maxLength={72} required/><small>Mínimo 10 caracteres</small></label>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" type="submit" disabled={isLoading}>{isLoading ? 'Guardando…' : 'Guardar e ingresar'}</button>
    </form>
    <Link className="auth-link" to="/login">Volver</Link>
  </AuthShell>
}
