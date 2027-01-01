import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BellRing, Plus, ShoppingBag, X } from 'lucide-react'
import { actualizarMesa, cambiarEstadoMesa, crearMesa, eliminarMesa, listarMesas, listarTodasMesas } from '../../api/mesaApi'
import { listarProductos } from '../../api/catalogoApi'
import { listarPedidosEnCurso } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import Modal from '../../components/Modal'
import { useAuth } from '../../context/AuthContext'
import { useCaja } from '../../context/CajaContext'
import { useSmartPolling } from '../../hooks/useSmartPolling'
import { elapsed, money, orderTitle } from '../../lib/format'
import type { ProductoResponse } from '../../types/catalogo'
import type { EstadoMesa, MesaResponse } from '../../types/mesa'
import type { PedidoResponse } from '../../types/pedido'
import CobroView from './CobroView'
import PedidoView from './PedidoView'
import { playReadyBell } from './readyBell'

type TableState = 'free' | 'busy' | 'ready' | 'held'
const stateLabel: Record<TableState, string> = { free: 'Libre', busy: 'Ocupada', ready: 'Pedido listo', held: 'Reservada' }

function tableState(mesa: MesaResponse, order: PedidoResponse | undefined): TableState {
  if (order?.estado === 'LISTO') return 'ready'
  if (order || mesa.estado === 'OCUPADA') return 'busy'
  return mesa.estado === 'RESERVADA' ? 'held' : 'free'
}

export default function MesasPage() {
  const { user } = useAuth()
  const { cajaAbierta, cajaError, isLoadingCaja, refreshCaja } = useCaja()
  const isAdmin = user?.rol === 'ADMIN'
  const [params, setParams] = useSearchParams()
  const [mesas, setMesas] = useState<MesaResponse[]>([])
  const [orders, setOrders] = useState<PedidoResponse[]>([])
  const [paidOrders, setPaidOrders] = useState<PedidoResponse[]>([])
  const [products, setProducts] = useState<ProductoResponse[]>([])
  const [now, setNow] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [readyNotices, setReadyNotices] = useState<string[]>([])
  const [tableForm, setTableForm] = useState<{ mesa: MesaResponse | null; numero: string; capacidad: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const previousStates = useRef<Map<number, PedidoResponse> | null>(null)
  const noticeTimer = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      const [allMesas, available, current] = await Promise.all([isAdmin ? listarTodasMesas() : listarMesas(), listarProductos(), listarPedidosEnCurso()])
      const previous = previousStates.current
      const active = current.filter((order) => order.estado !== 'PAGADO')
      const currentIds = new Set(current.map((order) => order.id))
      // Un pedido ya pagado está listo cuando deja la lista de cocina.
      const newlyReady = previous ? [
        ...active.filter((order) => order.estado === 'LISTO' && previous.get(order.id)?.estado !== 'LISTO'),
        ...[...previous.values()].filter((order) => order.estado === 'PAGADO' && !currentIds.has(order.id)),
      ] : []
      if (newlyReady.length) {
        setReadyNotices(newlyReady.map(orderTitle))
        if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current)
        noticeTimer.current = window.setTimeout(() => setReadyNotices([]), 10000)
        playReadyBell()
      }
      previousStates.current = new Map(current.map((order) => [order.id, order]))
      setNow(Date.now())
      setMesas(allMesas)
      setOrders(active)
      setPaidOrders(current.filter((order) => order.estado === 'PAGADO'))
      setProducts(available.filter((product) => product.disponible && (product.area !== 'ESTANTE' || (product.stock ?? 0) > 0)))
      setError('')
      setLoading(false)
    } catch (cause) { setError(parseApiError(cause)) }
  }, [isAdmin])

  const refreshNow = useSmartPolling(refresh, 5000, !isLoadingCaja && cajaAbierta)
  useEffect(() => () => { if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current) }, [])

  if (isLoadingCaja) return <div className="page-loading" role="status">Verificando la caja…</div>
  if (cajaError || !cajaAbierta) return <section className="page"><header className="page-head"><h1>Mesas</h1></header>
    {cajaError ? <Alert>No se pudo verificar la caja: {cajaError}</Alert> : <div className="card cash-open"><h2>La caja está cerrada</h2><p>Ábrela para empezar a atender.</p></div>}
    <div className="row-actions">{!cajaError && <Link className="btn" to="/caja">Abrir caja</Link>}<button type="button" className="btn secondary" onClick={() => void refreshCaja()}>Verificar de nuevo</button></div></section>

  const orderOf = (mesaId: number) => orders.find((order) => order.mesaId === mesaId)
  const closeView = () => setParams({}, { replace: true })

  async function done(message: string, close: boolean) {
    setSuccess(message)
    if (close) { setSelectedId(null); closeView() }
    await refreshNow()
  }

  async function manage(action: () => Promise<unknown>, message: string) {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true); setError('')
    try {
      await action()
      setTableForm(null)
      setSuccess(message)
      await refreshNow()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  const changeState = (mesa: MesaResponse, estado: EstadoMesa, message: string) => void manage(() => cambiarEstadoMesa(mesa.id, { estado }), message)

  function remove(mesa: MesaResponse) {
    if (!window.confirm(`¿Eliminar la mesa ${mesa.numero}? Sus ventas se conservan, pero sin número de mesa. No se puede deshacer.`)) return
    setSelectedId(null)
    void manage(() => eliminarMesa(mesa.id), `Mesa ${mesa.numero} eliminada.`)
  }

  function saveTable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!tableForm) return
    const { mesa } = tableForm
    const payload = { numero: Number(tableForm.numero), capacidad: Number(tableForm.capacidad), zona: mesa?.zona ?? 'SALON' }
    void manage(() => mesa ? actualizarMesa(mesa.id, payload) : crearMesa(payload), mesa ? `Mesa ${payload.numero} actualizada.` : `Mesa ${payload.numero} creada.`)
  }

  const mesaId = Number(params.get('mesa'))
  const orderId = Number(params.get('pedido'))
  const viewMesa = mesaId ? mesas.find((mesa) => mesa.id === mesaId) ?? null : null
  const viewOrder = (orderId ? orders.find((order) => order.id === orderId) : mesaId ? orderOf(mesaId) : undefined) ?? null
  const isNewTakeaway = params.has('llevar')

  if (loading && !error) return <div className="page-loading" role="status">Cargando mesas…</div>
  if (viewOrder && params.has('cobrar')) return <CobroView key={viewOrder.id} order={viewOrder} onClose={() => { const next = new URLSearchParams(params); next.delete('cobrar'); setParams(next, { replace: true }) }} onPaid={(message) => done(message, true)}/>
  if (viewMesa || viewOrder || isNewTakeaway) return <PedidoView key={params.toString()} mesa={viewMesa} order={viewOrder} products={products} now={now} onClose={closeView} onDone={done} onCharge={() => { const next = new URLSearchParams(params); next.set('cobrar', '1'); setParams(next) }}/>

  const states = new Map(mesas.map((mesa) => [mesa.id, tableState(mesa, orderOf(mesa.id))]))
  const count = (state: TableState) => [...states.values()].filter((value) => value === state).length
  const takeaways = orders.filter((order) => order.tipo === 'PARA_LLEVAR').sort((left, right) => left.creadoEn.localeCompare(right.creadoEn))
  const selected = mesas.find((mesa) => mesa.id === selectedId)
  const selectedOrder = selected && orderOf(selected.id)
  const selectedState = selected && states.get(selected.id)

  return <div className="floor-page">
    <section className={`floor${selected ? ' with-panel' : ''}`}>
      <header className="page-head"><h1>Mesas</h1>{isAdmin && <button type="button" className="btn quiet" onClick={() => setTableForm({ mesa: null, numero: String(Math.max(0, ...mesas.map((mesa) => mesa.numero)) + 1), capacidad: '4' })}><Plus size={20}/>Nueva mesa</button>}<button type="button" className="btn secondary" onClick={() => setParams({ llevar: '1' })}><ShoppingBag size={20}/>Para llevar</button></header>
      {error && !tableForm && <Alert onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert kind="ok" onClose={() => setSuccess('')}>{success}</Alert>}
      {readyNotices.length > 0 && <Alert kind="ready" onClose={() => setReadyNotices([])}>{readyNotices.map((notice) => <p key={notice}><BellRing size={20}/>{notice}: listo en cocina</p>)}</Alert>}
      <ul className="legend">{(['free', 'busy', 'ready', 'held'] as const).map((state) => <li className={`${state}${count(state) ? '' : ' none'}`} key={state}><i/>{stateLabel[state]} ({count(state)})</li>)}</ul>
      {mesas.length ? <ul className="plan">{mesas.map((mesa) => {
        const state = states.get(mesa.id) ?? 'free'
        const order = orderOf(mesa.id)
        return <li key={mesa.id}><button type="button" className={`table-figure ${state}`} aria-pressed={selectedId === mesa.id} aria-label={`Mesa ${mesa.numero}, ${stateLabel[state]}`} onClick={() => setSelectedId(mesa.id)}><i/><i/><i/><i/><b>{state === 'ready' && <BellRing size={22}/>}{mesa.numero}</b><span>{order ? elapsed(order.creadoEn, now) : state === 'held' ? 'Reservada' : state === 'busy' ? 'Ocupada' : `${mesa.capacidad} pers.`}</span></button></li>
      })}</ul> : <p className="card empty">{isAdmin ? 'Aún no hay mesas. Crea la primera con «Nueva mesa».' : 'Aún no hay mesas en este local.'}</p>}
      {takeaways.length > 0 && <><h2>Para llevar ({takeaways.length})</h2><ul className="takeaways">{takeaways.map((order) => <li key={order.id}><button type="button" onClick={() => setParams({ pedido: String(order.id) })}><span><strong>{order.clienteNombre || `Pedido #${order.id}`}</strong><em className={`badge ${order.estado === 'LISTO' ? 'ready' : ''}`}>{order.estado === 'LISTO' ? 'Listo' : 'Preparando'}</em></span><span>{elapsed(order.creadoEn, now)}<b>{money(order.total)}</b></span></button></li>)}</ul></>}
      {paidOrders.length > 0 && <><h2>Pagados, en cocina ({paidOrders.length})</h2><ul className="takeaways">{paidOrders.map((order) => <li className="card" key={order.id}><span><strong>{orderTitle(order)}</strong><em className="badge ok">Pagado</em></span><span>{elapsed(order.creadoEn, now)}</span></li>)}</ul></>}
    </section>

    <aside className={`table-panel${selected ? '' : ' idle'}`} aria-label="Mesa seleccionada">
      {!selected || !selectedState ? <p style={{ color: 'var(--muted)', margin: 'auto 0', textAlign: 'center' }}>Toca una mesa para ver su cuenta o abrir un pedido.</p> : <>
        <button type="button" className="icon-button panel-close" onClick={() => setSelectedId(null)} aria-label="Cerrar"><X size={22}/></button>
        <span className={`badge ${selectedState}`}>{stateLabel[selectedState]}</span>
        <h2>Mesa {selected.numero}</h2><p style={{ color: 'var(--muted)' }}>{selected.capacidad} personas</p>
        {selectedOrder && <dl><div><dt>Atiende</dt><dd>{selectedOrder.mozoUsername}</dd></div><div><dt>Abierta hace</dt><dd>{elapsed(selectedOrder.creadoEn, now)}</dd></div></dl>}
        <div className="panel-actions">
          {selectedOrder ? <><div><span style={{ fontWeight: 700 }}>Total</span><div className="amount">{money(selectedOrder.total)}</div></div>
            <button type="button" className="btn large" onClick={() => setParams({ mesa: String(selected.id) })}>Ver pedido</button>
            <button type="button" className="btn large secondary" onClick={() => setParams({ mesa: String(selected.id), cobrar: '1' })}>Cobrar</button></>
            : selectedState === 'busy' ? <><p>Figura ocupada, pero no tiene un pedido abierto.</p><button type="button" className="btn large" disabled={saving} onClick={() => changeState(selected, 'LIBRE', `Mesa ${selected.numero} liberada.`)}>Liberar mesa</button></>
              : <><div className="manage">
                {selectedState === 'held' ? <button type="button" className="btn small quiet" disabled={saving} onClick={() => changeState(selected, 'LIBRE', `Reserva de la mesa ${selected.numero} quitada.`)}>Quitar reserva</button> : <button type="button" className="btn small quiet" disabled={saving} onClick={() => changeState(selected, 'RESERVADA', `Mesa ${selected.numero} reservada.`)}>Reservar</button>}
                {isAdmin && selectedState === 'free' && <><button type="button" className="btn small quiet" onClick={() => setTableForm({ mesa: selected, numero: String(selected.numero), capacidad: String(selected.capacidad) })}>Editar</button><button type="button" className="btn small danger-quiet" disabled={saving} onClick={() => remove(selected)}>Eliminar</button></>}
              </div><button type="button" className="btn large" onClick={() => setParams({ mesa: String(selected.id) })}>Abrir pedido</button></>}
        </div></>}
    </aside>

    {tableForm && <Modal title={tableForm.mesa ? 'Editar mesa' : 'Nueva mesa'} onClose={() => { setTableForm(null); setError('') }} busy={saving}><form className="form" onSubmit={saveTable}>
      <div className="form-row"><label>Número<input type="number" min="1" required value={tableForm.numero} onChange={(event) => setTableForm({ ...tableForm, numero: event.target.value })}/></label><label>Personas<input type="number" min="1" required value={tableForm.capacidad} onChange={(event) => setTableForm({ ...tableForm, capacidad: event.target.value })}/></label></div>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
    </form></Modal>}
  </div>
}
