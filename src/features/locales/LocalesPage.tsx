import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import Alert from '../../components/Alert'
import { actualizarLocal, crearLocal, listarLocales, type LocalResponse } from '../../api/localApi'
import { LOCAL_ID_KEY, parseApiError } from '../../api/client'

export default function LocalesPage() {
  const [locales, setLocales] = useState<LocalResponse[]>([])
  const [nombre, setNombre] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')

  const refresh = useCallback(async () => {
    setLoading(true)
    try { setLocales(await listarLocales()) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads locations when the admin opens this page.
  useEffect(() => { void refresh() }, [refresh])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await crearLocal(nombre.trim())
      setNombre('')
      await refresh()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setSaving(false) }
  }

  async function toggle(local: LocalResponse) {
    setError('')
    try {
      const updated = await actualizarLocal(local.id, { nombre: local.nombre, activo: !local.activo })
      setLocales((items) => items.map((item) => item.id === updated.id ? updated : item))
      if (!updated.activo && localStorage.getItem(LOCAL_ID_KEY) === String(updated.id)) {
        const next = locales.find((item) => item.id !== updated.id && item.activo)
        if (next) localStorage.setItem(LOCAL_ID_KEY, String(next.id))
        window.location.reload()
      }
    } catch (cause) { setError(parseApiError(cause)) }
  }

  async function saveName(local: LocalResponse) {
    setError('')
    try {
      const updated = await actualizarLocal(local.id, { nombre: editingName.trim(), activo: local.activo })
      setLocales((items) => items.map((item) => item.id === updated.id ? updated : item))
      setEditingId(null)
    } catch (cause) { setError(parseApiError(cause)) }
  }

  return <section className="page">
    <header className="page-head"><h1>Locales</h1></header>
    {error && <Alert onClose={() => setError('')}>{error}</Alert>}
    <form className="card inline-form" onSubmit={handleSubmit}><input aria-label="Nombre del nuevo local" placeholder="Nombre del nuevo local" value={nombre} onChange={(event) => setNombre(event.target.value)} required maxLength={120}/><button className="btn" type="submit" disabled={saving}><Plus size={20}/>{saving ? 'Guardando…' : 'Agregar'}</button></form>
    {loading && !locales.length ? <p className="loading">Cargando locales…</p> : <section className="card"><ul className="rows">{locales.map((local) => <li key={local.id}>{editingId === local.id
      ? <form className="inline-form" onSubmit={(event) => { event.preventDefault(); void saveName(local) }}><input autoFocus required value={editingName} onChange={(event) => setEditingName(event.target.value)} maxLength={120} aria-label="Nombre del local"/><button className="btn">Guardar</button><button type="button" className="btn secondary" onClick={() => setEditingId(null)}>Cancelar</button></form>
      : <><div className="row-main"><strong>{local.nombre}</strong></div><span className={`badge ${local.activo ? 'ok' : 'off'}`}>{local.activo ? 'Activo' : 'Inactivo'}</span><div className="row-actions"><button type="button" className="btn small quiet" onClick={() => { setEditingId(local.id); setEditingName(local.nombre) }} aria-label={`Cambiar nombre de ${local.nombre}`}>Editar</button><button type="button" className="btn small quiet" onClick={() => void toggle(local)} aria-label={`${local.activo ? 'Desactivar' : 'Activar'} ${local.nombre}`}>{local.activo ? 'Desactivar' : 'Activar'}</button></div></>}</li>)}</ul></section>}
  </section>
}
