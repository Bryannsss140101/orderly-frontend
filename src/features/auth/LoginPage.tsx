import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import Alert from '../../components/Alert'
import PasswordInput from '../../components/PasswordInput'
import AuthShell from './AuthShell'

export default function LoginPage() {
  const { login, isAuthenticated, isLoading } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const location = useLocation()
  const destination = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/'

  if (isAuthenticated) return <Navigate to="/" replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await login({ username: username.trim(), password })
      navigate(destination, { replace: true })
    } catch (cause) {
      setError(parseApiError(cause))
    }
  }

  return <AuthShell title="Inicia sesión">
    <form className="form" onSubmit={handleSubmit}>
      <label htmlFor="username">Usuario<input id="username" name="username" autoComplete="username" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value)} required/></label>
      <label htmlFor="password">Contraseña<PasswordInput id="password" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required/></label>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" type="submit" disabled={isLoading}>{isLoading ? 'Ingresando…' : 'Ingresar'}</button>
    </form>
    <Link className="auth-link" to="/recuperar">Olvidé mi contraseña</Link>
    <Link className="auth-link" to="/registro">Crear una empresa</Link>
  </AuthShell>
}
