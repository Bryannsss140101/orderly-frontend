import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { registerUser } from '../../api/authApi'
import { cambiarEstadoUsuario, eliminarUsuario, listarUsuarios } from '../../api/usuarioApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import Modal from '../../components/Modal'
import PasswordInput from '../../components/PasswordInput'
import type { RegisterRequest, Rol, UsuarioResponse } from '../../types/auth'

const initialForm: RegisterRequest = { nombre: '', username: '', password: '', rol: 'MOZO' }
const roleNames: Record<Rol, string> = { ADMIN: 'Administrador', MOZO: 'Mozo', CHEF: 'Chef' }

export default function UsuariosPage() {
  const [form, setForm] = useState<RegisterRequest>(initialForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<UsuarioResponse | null>(null)
  const [users, setUsers] = useState<UsuarioResponse[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const refreshUsers = useCallback(async () => {
    setLoadingUsers(true)
    try { setUsers(await listarUsuarios()) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoadingUsers(false) }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads staff accounts when the admin opens this page.
  useEffect(() => { void refreshUsers() }, [refreshUsers])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setCreated(null)
    setBusy(true)
    try {
      const user = await registerUser(form)
      setCreated(user)
      setForm(initialForm)
      setFormOpen(false)
      await refreshUsers()
    } catch (cause) {
      setError(parseApiError(cause))
    } finally {
      setBusy(false)
    }
  }

  async function toggleUser(user: UsuarioResponse) {
    if (updatingUserId !== null) return
    setUpdatingUserId(user.id)
    setError('')
    try {
      const updated = await cambiarEstadoUsuario(user.id, { activo: !user.activo })
      setUsers((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setUpdatingUserId(null) }
  }

  async function deleteUser(user: UsuarioResponse) {
    if (updatingUserId !== null || !window.confirm(`¿Eliminar la cuenta de ${user.nombre}? Esta acción no se puede deshacer.`)) return
    setUpdatingUserId(user.id)
    setError('')
    try {
      await eliminarUsuario(user.id)
      setUsers((current) => current.filter((item) => item.id !== user.id))
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setUpdatingUserId(null) }
  }

  return <section className="page">
    <header className="page-head"><h1>Usuarios</h1><button type="button" className="btn" onClick={() => { setError(''); setFormOpen(true) }}><Plus size={20}/>Nuevo usuario</button></header>
    {error && !formOpen && <Alert onClose={() => setError('')}>{error}</Alert>}
    {created && <Alert kind="ok" onClose={() => setCreated(null)}>Cuenta creada: {created.username}, {roleNames[created.rol]}.</Alert>}
    {loadingUsers && !users.length ? <p className="loading">Cargando usuarios…</p> : <section className="card"><ul className="rows">{users.map((person) => <li key={person.id}>
      <div className="row-main"><strong>{person.nombre}</strong><span>{person.username}, {roleNames[person.rol]}</span></div>
      <span className={`badge ${person.activo ? 'ok' : 'off'}`}>{person.activo ? 'Activo' : 'Inactivo'}</span>
      <div className="row-actions"><button type="button" className="btn small quiet" disabled={updatingUserId !== null} onClick={() => void toggleUser(person)} aria-label={`${person.activo ? 'Desactivar' : 'Activar'} ${person.nombre}`}>{person.activo ? 'Desactivar' : 'Activar'}</button>{!person.activo && <button type="button" className="btn small danger-quiet" disabled={updatingUserId !== null} onClick={() => void deleteUser(person)} aria-label={`Eliminar ${person.nombre}`}>Eliminar</button>}</div>
    </li>)}</ul></section>}

    {formOpen && <Modal title="Nuevo usuario" onClose={() => { setFormOpen(false); setError('') }} busy={busy}><form className="form" onSubmit={handleSubmit}>
      <label>Nombre<input autoComplete="off" required maxLength={120} value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })}/></label>
      <label>Usuario<input autoComplete="off" autoCapitalize="none" required maxLength={100} value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })}/></label>
      <label htmlFor="new-user-password">Contraseña<PasswordInput id="new-user-password" autoComplete="new-password" required minLength={6} maxLength={100} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })}/><small>Mínimo 6 caracteres</small></label>
      <label>Rol<select value={form.rol} onChange={(event) => setForm({ ...form, rol: event.target.value as Rol })}>{(['MOZO', 'CHEF'] as Rol[]).map((role) => <option key={role} value={role}>{roleNames[role]}</option>)}</select></label>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" disabled={busy}>{busy ? 'Creando…' : 'Crear usuario'}</button>
    </form></Modal>}
  </section>
}
