import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Plus, Search } from 'lucide-react'
import { actualizarProducto, cambiarEstadoProducto, crearProducto, listarProductos, listarTodosProductos } from '../../api/catalogoApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import Modal from '../../components/Modal'
import { areaLabel, money } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import type { AreaProducto, ProductoRequest, ProductoResponse } from '../../types/catalogo'

const areas: AreaProducto[] = ['COCINA', 'ESTANTE', 'ADICIONAL']
const emptyForm: ProductoRequest = { nombre: '', categoria: '', area: 'COCINA', precioVenta: 0, cargoEnvase: 0, stock: null }
const categoryLabel = (category: string) => areaLabel[category.trim().toLocaleUpperCase('es') as AreaProducto] ?? category.trim()

export default function CatalogoPage() {
  const { user } = useAuth()
  const isAdmin = user?.rol === 'ADMIN'
  const [products, setProducts] = useState<ProductoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [area, setArea] = useState<AreaProducto | ''>('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<ProductoResponse | null>(null)
  const [customCategory, setCustomCategory] = useState(false)
  const [form, setForm] = useState<ProductoRequest>(emptyForm)
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try { setProducts(isAdmin ? await listarTodosProductos() : await listarProductos(area || undefined)) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [isAdmin, area])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads the catalogue when filters or permissions change.
  useEffect(() => { void refresh() }, [refresh])

  const categories = useMemo(() => [...new Set(products.map((product) => product.categoria))].sort((a, b) => a.localeCompare(b, 'es')), [products])
  const filtered = useMemo(() => products.filter((product) =>
    (!isAdmin || !area || product.area === area) &&
    (!category || product.categoria === category) &&
    product.nombre.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')),
  ), [products, isAdmin, area, category, search])

  function openCreate() { setEditing(null); setForm(emptyForm); setCustomCategory(false); setModalOpen(true); setError('') }
  function openEdit(product: ProductoResponse) {
    setEditing(product)
    setCustomCategory(!categories.includes(product.categoria))
    setForm({ nombre: product.nombre, categoria: product.categoria, area: product.area, precioVenta: product.precioVenta, cargoEnvase: product.cargoEnvase, stock: product.stock })
    setModalOpen(true); setError('')
  }

  async function submitProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError('')
    const payload = { ...form, stock: form.area === 'ESTANTE' ? Number(form.stock) : null }
    try {
      if (editing) await actualizarProducto(editing.id, payload)
      else await crearProducto(payload)
      setModalOpen(false); await refresh()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setSaving(false) }
  }

  async function toggleAvailability(product: ProductoResponse) {
    setError('')
    try { await cambiarEstadoProducto(product.id, { disponible: !product.disponible }); await refresh() }
    catch (cause) { setError(parseApiError(cause)) }
  }

  return <section className="page">
    <header className="page-head"><h1>Productos</h1>{isAdmin && <button type="button" className="btn" onClick={openCreate}><Plus size={20}/>Nuevo producto</button>}</header>
    {error && !modalOpen && <Alert onClose={() => setError('')}>{error}</Alert>}
    <div className="form-row"><label className="search"><Search size={20} aria-hidden="true"/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" aria-label="Buscar producto"/></label>
      <select aria-label="Categoría" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas las categorías</option>{categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}</select>
      <select aria-label="Área" value={area} onChange={(event) => setArea(event.target.value as AreaProducto | '')}><option value="">Todas las áreas</option>{areas.map((item) => <option key={item} value={item}>{areaLabel[item]}</option>)}</select></div>
    {loading && !products.length ? <p className="loading">Cargando productos…</p> : filtered.length ? <section className="card"><h2>{filtered.length === 1 ? '1 producto' : `${filtered.length} productos`}</h2><ul className="rows">{filtered.map((product) => <li key={product.id}>
      <div className="row-main"><strong>{product.nombre}</strong><span>{[...new Set([categoryLabel(product.categoria), areaLabel[product.area]])].join(', ')}</span></div>
      {product.area === 'ESTANTE' && <span className={`badge ${(product.stock ?? 0) < 5 ? 'off' : ''}`}>Quedan {product.stock ?? 0}</span>}
      {!product.disponible && <span className="badge off">No se vende</span>}
      <b className="price">{money(product.precioVenta)}</b>
      {isAdmin && <div className="row-actions"><button type="button" className="btn small quiet" onClick={() => openEdit(product)} aria-label={`Editar ${product.nombre}`}>Editar</button><button type="button" className="btn small quiet" onClick={() => void toggleAvailability(product)} aria-label={`${product.disponible ? 'Desactivar' : 'Activar'} ${product.nombre}`}>{product.disponible ? 'Desactivar' : 'Activar'}</button></div>}
    </li>)}</ul></section> : <p className="card empty">{products.length ? 'Ningún producto coincide con la búsqueda.' : 'Aún no hay productos. Crea el primero con «Nuevo producto».'}</p>}

    {modalOpen && <Modal title={editing ? 'Editar producto' : 'Nuevo producto'} onClose={() => { setModalOpen(false); setError('') }} busy={saving}><form onSubmit={submitProduct} className="form">
      <label>Nombre<input required value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })}/></label>
      <label>Categoría<select required value={customCategory ? '__custom__' : form.categoria} onChange={(event) => { const value = event.target.value; setCustomCategory(value === '__custom__'); setForm({ ...form, categoria: value === '__custom__' ? '' : value }) }}><option value="" disabled>Elige una categoría</option>{categories.map((item) => <option key={item} value={item}>{categoryLabel(item)}</option>)}<option value="__custom__">Nueva categoría…</option></select></label>
      {customCategory && <label>Nombre de la categoría<input required autoFocus value={form.categoria} onChange={(event) => setForm({ ...form, categoria: event.target.value })}/></label>}
      <div className="form-row"><label>Área<select value={form.area} onChange={(event) => setForm({ ...form, area: event.target.value as AreaProducto, stock: event.target.value === 'ESTANTE' ? (form.stock ?? 0) : null })}>{areas.map((item) => <option key={item} value={item}>{areaLabel[item]}</option>)}</select></label>
        <label>Precio (S/)<input type="number" inputMode="decimal" min="0.01" step="0.01" required value={form.precioVenta || ''} onChange={(event) => setForm({ ...form, precioVenta: Number(event.target.value) })}/></label>
        <label>Cargo por envase (S/)<input type="number" inputMode="decimal" min="0" step="0.01" required value={form.cargoEnvase} onChange={(event) => setForm({ ...form, cargoEnvase: Number(event.target.value) })}/></label>
        {form.area === 'ESTANTE' && <label>Unidades disponibles<input type="number" inputMode="numeric" min="0" step="1" required value={form.stock ?? 0} onChange={(event) => setForm({ ...form, stock: Number(event.target.value) })}/></label>}</div>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" disabled={saving}>{saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear producto'}</button>
    </form></Modal>}
  </section>
}
