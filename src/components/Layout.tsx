import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Building2, ChartColumn, CookingPot, KeyRound, LogOut, Menu, Package, Store, Table2, UsersRound, Wallet, type LucideIcon } from 'lucide-react'
import { listarLocales, type LocalResponse } from '../api/localApi'
import { LOCAL_ID_KEY } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useCaja } from '../context/CajaContext'
import type { Rol } from '../types/auth'
import CambiarClaveModal from './CambiarClaveModal'
import Logo from './Logo'
import Modal from './Modal'

interface Section { path: string; label: string; icon: LucideIcon; roles: Rol[]; primary?: boolean; platform?: boolean }

const sections: Section[] = [
  { path: '/mesas', label: 'Mesas', icon: Table2, roles: ['ADMIN', 'MOZO'], primary: true },
  { path: '/cocina', label: 'Cocina', icon: CookingPot, roles: ['ADMIN', 'MOZO', 'CHEF'], primary: true },
  { path: '/caja', label: 'Caja', icon: Wallet, roles: ['ADMIN', 'MOZO'], primary: true },
  { path: '/reportes', label: 'Reportes', icon: ChartColumn, roles: ['ADMIN'] },
  { path: '/catalogo', label: 'Productos', icon: Package, roles: ['ADMIN'] },
  { path: '/usuarios', label: 'Usuarios', icon: UsersRound, roles: ['ADMIN'] },
  { path: '/locales', label: 'Locales', icon: Store, roles: ['ADMIN'] },
  { path: '/negocios', label: 'Negocios', icon: Building2, roles: ['ADMIN'], platform: true },
]
const roleLabels: Record<Rol, string> = { ADMIN: 'Administrador', MOZO: 'Mozo', CHEF: 'Chef' }

export default function Layout() {
  const { user, logout } = useAuth()
  const { cajaAbierta, cajaError, isLoadingCaja } = useCaja()
  const { pathname } = useLocation()
  const [locales, setLocales] = useState<LocalResponse[]>([])
  const [activeLocalId, setActiveLocalId] = useState(() => localStorage.getItem(LOCAL_ID_KEY) || '')
  const [menuOpen, setMenuOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const visible = sections.filter((section) => user && section.roles.includes(user.rol) && (!section.platform || user.plataforma))
  const primary = visible.filter((section) => section.primary)
  const secondary = visible.filter((section) => !section.primary)
  const identity = user?.nombre || user?.username || 'Usuario'

  useEffect(() => {
    if (user?.rol !== 'ADMIN') return
    void listarLocales().then((items) => {
      const active = items.filter((item) => item.activo)
      setLocales(active)
      const stored = localStorage.getItem(LOCAL_ID_KEY)
      const selected = active.find((item) => String(item.id) === stored) || active[0]
      if (selected && String(selected.id) !== stored) localStorage.setItem(LOCAL_ID_KEY, String(selected.id))
      if (selected) setActiveLocalId(String(selected.id))
    }).catch(() => setLocales([]))
  }, [user?.rol])

  function changeLocal(localId: string) {
    if (!localId || localId === activeLocalId) return
    localStorage.setItem(LOCAL_ID_KEY, localId)
    setActiveLocalId(localId)
    window.location.assign(pathname)
  }

  const cashStatus = user?.rol !== 'CHEF' && !isLoadingCaja && <Link className={`cash-status ${cajaError ? 'unknown' : cajaAbierta ? 'open' : 'closed'}`} to="/caja" onClick={() => setMenuOpen(false)}>{cajaError ? 'Caja sin verificar' : cajaAbierta ? 'Caja abierta' : 'Caja cerrada'}</Link>
  const localPicker = user?.rol === 'ADMIN' && locales.length > 0 && <label className="local-picker"><Store size={18} aria-hidden="true"/><select aria-label="Local activo" value={activeLocalId} onChange={(event) => changeLocal(event.target.value)}>{locales.map((local) => <option value={local.id} key={local.id}>{local.nombre}</option>)}</select></label>
  const person = <div className="person"><strong>{identity}</strong><span>{user && roleLabels[user.rol]}</span></div>

  return <div className="shell">
    <aside className="rail">
      <Link className="brand" to="/"><Logo compact/></Link>
      <nav aria-label="Secciones">{visible.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path}><Icon size={22} aria-hidden="true"/><span>{label}</span></NavLink>)}</nav>
      <button type="button" className="rail-exit" onClick={logout}><LogOut size={22} aria-hidden="true"/><span>Salir</span></button>
    </aside>
    <div className="shell-main">
      <header className="topbar">{cashStatus}{localPicker}{person}<button type="button" className="btn small quiet" onClick={() => setPasswordOpen(true)}><KeyRound size={18} aria-hidden="true"/>Contraseña</button></header>
      <main><Outlet/></main>
    </div>
    <nav className="tabbar" aria-label="Secciones principales">
      {primary.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path}><Icon size={22} aria-hidden="true"/><span>{label}</span></NavLink>)}
      <button type="button" className={secondary.some((section) => pathname.startsWith(section.path)) ? 'active' : ''} aria-haspopup="dialog" onClick={() => setMenuOpen(true)}><Menu size={22} aria-hidden="true"/><span>Más</span></button>
    </nav>
    {menuOpen && <Modal title="Más" onClose={() => setMenuOpen(false)}>
      <div className="more-status">{person}{cashStatus}{localPicker}</div>
      {secondary.length > 0 && <nav className="more-links" aria-label="Administración">{secondary.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} onClick={() => setMenuOpen(false)}><Icon size={22} aria-hidden="true"/>{label}</NavLink>)}</nav>}
      <button type="button" className="btn quiet" onClick={() => { setMenuOpen(false); setPasswordOpen(true) }}><KeyRound size={20} aria-hidden="true"/>Cambiar contraseña</button>
      <button type="button" className="btn secondary" onClick={logout}><LogOut size={20} aria-hidden="true"/>Cerrar sesión</button>
    </Modal>}
    {passwordOpen && <CambiarClaveModal onClose={() => setPasswordOpen(false)}/>}
  </div>
}
