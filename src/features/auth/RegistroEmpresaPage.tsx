import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { parseApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import Alert from '../../components/Alert'
import PasswordInput from '../../components/PasswordInput'
import AuthShell from './AuthShell'

export default function RegistroEmpresaPage() {
  const { registrarEmpresa, isAuthenticated, isLoading } = useAuth()
  const [empresa, setEmpresa] = useState('')
  const [local, setLocal] = useState('')
  const [nombre, setNombre] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const navigate = useNavigate()

  if (isAuthenticated) return <Navigate to="/" replace />

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      await registrarEmpresa({ empresa: empresa.trim(), local: local.trim(), nombre: nombre.trim(), username: username.trim(), password, codigo: codigo.trim() })
      navigate('/', { replace: true })
    } catch (cause) { setError(parseApiError(cause)) }
  }

  return <AuthShell title="Crea tu empresa">
    <form className="form" onSubmit={handleSubmit}>
      <div className="form-row">
        <label htmlFor="company-name">Empresa<input id="company-name" value={empresa} onChange={(event) => setEmpresa(event.target.value)} maxLength={120} required/></label>
        <label htmlFor="location-name">Primer local<input id="location-name" value={local} onChange={(event) => setLocal(event.target.value)} maxLength={120} required/></label>
      </div>
      <div className="form-row">
        <label htmlFor="admin-name">Nombre del administrador<input id="admin-name" autoComplete="name" value={nombre} onChange={(event) => setNombre(event.target.value)} maxLength={120} required/></label>
        <label htmlFor="new-username">Usuario<input id="new-username" autoComplete="username" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value)} maxLength={100} required/></label>
      </div>
      <div className="form-row">
        <label htmlFor="new-password">Contraseña<PasswordInput id="new-password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={100} required/><small>Mínimo 10 caracteres</small></label>
        <label htmlFor="activation-code">Código de activación<input id="activation-code" autoComplete="off" autoCapitalize="none" value={codigo} onChange={(event) => setCodigo(event.target.value)} maxLength={200} required/><small>Lo define quien administra el servidor</small></label>
      </div>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" type="submit" disabled={isLoading}>{isLoading ? 'Creando…' : 'Crear cuenta'}</button>
    </form>
    <Link className="auth-link" to="/login">Ya tengo cuenta</Link>
  </AuthShell>
}
