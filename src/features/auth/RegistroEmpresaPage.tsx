import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { parseApiError } from '../../api/client'
import { consultarInvitacion } from '../../api/invitacionApi'
import { useAuth } from '../../context/AuthContext'
import Alert from '../../components/Alert'
import PasswordInput from '../../components/PasswordInput'
import AuthShell from './AuthShell'

/** Clients arrive with an invitation after "#"; without it, the server's activation code is required. */
export default function RegistroEmpresaPage() {
  const token = useLocation().hash.slice(1)
  return <Registro key={token} token={token}/>
}

function Registro({ token }: { token: string }) {
  const { registrarEmpresa, isAuthenticated, isLoading, user, logout } = useAuth()
  const [checking, setChecking] = useState(Boolean(token))
  const [inviteError, setInviteError] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [local, setLocal] = useState('')
  const [nombre, setNombre] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [codigo, setCodigo] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    if (!token) return
    let active = true
    consultarInvitacion(token)
      .then(({ negocio }) => { if (active) setEmpresa(negocio) })
      .catch((cause: unknown) => { if (active) setInviteError(parseApiError(cause)) })
      .finally(() => { if (active) setChecking(false) })
    return () => { active = false }
  }, [token])

  if (isAuthenticated && (!token || sent)) return <Navigate to="/" replace />
  if (isAuthenticated) return <AuthShell title="Ya hay una sesión abierta">
    <p>Entraste como {user?.nombre || user?.username}. Para usar esta invitación, cierra primero esa sesión.</p>
    <button type="button" className="btn large" onClick={logout}>Cerrar sesión y continuar</button>
    <Link className="auth-link" to="/">Volver a mi cuenta</Link>
  </AuthShell>
  if (checking) return <AuthShell title="Crea tu empresa"><p role="status">Revisando tu invitación…</p></AuthShell>
  if (inviteError) return <AuthShell title="No se puede usar este enlace">
    <Alert>{inviteError}</Alert>
    <Link className="auth-link" to="/login">Iniciar sesión</Link>
  </AuthShell>

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setSent(true)
    try {
      await registrarEmpresa({ empresa: empresa.trim(), local: local.trim(), nombre: nombre.trim(), username: username.trim(), password, ...(token ? { invitacion: token } : { codigo: codigo.trim() }) })
      navigate('/', { replace: true })
    } catch (cause) { setSent(false); setError(parseApiError(cause)) }
  }

  const clave = <label htmlFor="new-password">Contraseña<PasswordInput id="new-password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} maxLength={100} required/><small>Mínimo 10 caracteres</small></label>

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
      {token ? clave : <div className="form-row">
        {clave}
        <label htmlFor="activation-code">Código de activación<input id="activation-code" autoComplete="off" autoCapitalize="none" value={codigo} onChange={(event) => setCodigo(event.target.value)} maxLength={200} required/><small>Solo para quien administra Ordearly. Si eres cliente, abre el enlace que te enviaron.</small></label>
      </div>}
      {error && <Alert>{error}</Alert>}
      <button className="btn large" type="submit" disabled={isLoading}>{isLoading ? 'Creando…' : 'Crear cuenta'}</button>
    </form>
    <Link className="auth-link" to="/login">Ya tengo cuenta</Link>
  </AuthShell>
}
