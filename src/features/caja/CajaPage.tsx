import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { abrirJornada, cerrarJornada, listarJornadas, listarMovimientosActuales, registrarGasto } from '../../api/cajaApi'
import { buscarPedidosPagados, listarPedidosPorCobrar } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import Modal from '../../components/Modal'
import { useAuth } from '../../context/AuthContext'
import { useCaja } from '../../context/CajaContext'
import { cents, dateTime, money, orderTitle, shortTime } from '../../lib/format'
import type { GastoCajaResponse, JornadaCajaResponse, MetodoGastoCaja, MetodoPagoCaja, PagoResponse } from '../../types/caja'
import type { PedidoResponse } from '../../types/pedido'

const methods: MetodoPagoCaja[] = ['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA']
const methodNames: Record<MetodoPagoCaja, string> = { EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TARJETA: 'Tarjeta' }
const expenseMethods: MetodoGastoCaja[] = ['EFECTIVO', 'YAPE', 'PLIN']

interface Movements { jornadaId: number; pagos: PagoResponse[]; gastos: GastoCajaResponse[]; orders: Map<number, PedidoResponse> }

const sum = (items: { monto: number }[]) => items.reduce((total, item) => total + cents(item.monto), 0) / 100

function groupSales(movements: Movements) {
  const byOrder = new Map<number, PagoResponse[]>()
  for (const pago of movements.pagos) byOrder.set(pago.pedidoId, [...(byOrder.get(pago.pedidoId) ?? []), pago])
  return [...byOrder].map(([orderId, pagos]) => ({
    orderId,
    order: movements.orders.get(orderId),
    total: sum(pagos),
    at: pagos[0].fechaHora,
    methods: [...new Set(pagos.map((pago) => pago.metodoPago))].map((method) => methodNames[method]).join(' y '),
  })).sort((left, right) => right.at.localeCompare(left.at))
}

export default function CajaPage() {
  const { user } = useAuth()
  const { cajaActual: current, cajaError, isLoadingCaja, refreshCaja } = useCaja()
  const isAdmin = user?.rol === 'ADMIN'
  const [history, setHistory] = useState<JornadaCajaResponse[]>([])
  const [movements, setMovements] = useState<Movements | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [openingAmount, setOpeningAmount] = useState('')
  const [dialog, setDialog] = useState<'expense' | 'close' | null>(null)
  const [concept, setConcept] = useState('')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<MetodoGastoCaja>('EFECTIVO')
  const [counted, setCounted] = useState('')
  const [unpaid, setUnpaid] = useState<PedidoResponse[] | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const knownOrders = useRef(new Map<number, PedidoResponse>())

  const refreshHistory = useCallback(async () => {
    if (!isAdmin) return
    try { setHistory((await listarJornadas()).filter((jornada) => jornada.estado === 'CERRADA')) }
    catch (cause) { setError((previous) => previous || parseApiError(cause)) }
  }, [isAdmin])

  useEffect(() => { void refreshHistory() }, [refreshHistory])

  useEffect(() => {
    if (!current) return
    let active = true
    void (async () => {
      try {
        const { pagos, gastos } = await listarMovimientosActuales()
        const missing = [...new Set(pagos.map((pago) => pago.pedidoId))].filter((id) => !knownOrders.current.has(id))
        for (const order of await buscarPedidosPagados(missing)) knownOrders.current.set(order.id, order)
        if (active) setMovements({ jornadaId: current.id, pagos, gastos, orders: new Map(knownOrders.current) })
      } catch (cause) { if (active) setError((previous) => previous || parseApiError(cause)) }
    })()
    return () => { active = false }
  }, [current])

  async function save(action: () => Promise<void>) {
    if (savingRef.current) return
    savingRef.current = true
    setSaving(true); setError('')
    try { await action() }
    catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  function handleOpen(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save(async () => {
      await abrirJornada({ montoApertura: Number(openingAmount) })
      setOpeningAmount('')
      setNotice('Caja abierta. Ya puedes atender mesas.')
      await refreshCaja()
    })
  }

  function handleExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save(async () => {
      await registrarGasto({ concepto: concept.trim(), monto: Number(amount), metodoPago: method })
      setConcept(''); setAmount(''); setDialog(null)
      setNotice('Egreso registrado.')
      await refreshCaja()
    })
  }

  function startClosing() {
    setCounted(''); setError(''); setUnpaid(null); setDialog('close')
    listarPedidosPorCobrar().then(setUnpaid).catch((cause: unknown) => setError(`No se pudo comprobar si quedan pedidos sin cobrar. ${parseApiError(cause)}`))
  }

  function handleClose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save(async () => {
      const closed = await cerrarJornada({ montoContado: Number(counted) })
      const difference = closed.descuadre ?? 0
      setDialog(null)
      setNotice(`Caja cerrada. ${difference === 0 ? 'El efectivo cuadra.' : `${difference > 0 ? 'Sobran' : 'Faltan'} ${money(Math.abs(difference))}.`}`)
      await Promise.all([refreshCaja(), refreshHistory()])
    })
  }

  if (isLoadingCaja) return <div className="page-loading" role="status">Consultando la caja…</div>

  const shift = current && movements?.jornadaId === current.id ? movements : null
  const paidWith = (item: MetodoPagoCaja) => sum((shift?.pagos ?? []).filter((pago) => pago.metodoPago === item))
  const cashOut = sum((shift?.gastos ?? []).filter((gasto) => gasto.metodoPago === 'EFECTIVO'))
  const expected = current ? (cents(current.montoApertura) + cents(paidWith('EFECTIVO')) - cents(cashOut)) / 100 : 0
  const difference = (cents(Number(counted)) - cents(expected)) / 100
  const sales = shift ? groupSales(shift) : []

  return <section className="page">
    <header className="page-head"><h1>Caja</h1>{current && <div className="row-actions cash-actions"><button type="button" className="btn secondary" onClick={() => { setError(''); setDialog('expense') }}><Plus size={20}/>Nuevo egreso</button>{isAdmin && <button type="button" className="btn danger" disabled={!shift} onClick={startClosing}>Cerrar caja</button>}</div>}</header>
    {error && !dialog && <Alert onClose={() => setError('')}>{error}</Alert>}
    {cajaError && <Alert>No se pudo consultar la caja: {cajaError} <button type="button" className="btn small secondary" onClick={() => void refreshCaja()}>Reintentar</button></Alert>}
    {notice && <Alert kind="ok" onClose={() => setNotice('')}>{notice} {current && <Link to="/mesas" style={{ textDecoration: 'underline' }}>Ir a mesas</Link>}</Alert>}

    {cajaError ? null : !current ? <form className="card form cash-open" onSubmit={handleOpen}><h2>La caja está cerrada</h2><label>Efectivo inicial (S/)<input type="number" inputMode="decimal" min="0" step="0.01" required value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} placeholder="0.00"/></label><button className="btn large" disabled={saving}>{saving ? 'Abriendo…' : 'Abrir caja'}</button></form>
      : !shift ? <p className="card loading" role="status">Cargando movimientos…</p> : <>
        <p>Abierta el {dateTime(current.fechaHoraApertura)} con {money(current.montoApertura)}</p>
        <div className="kpis four"><div className="kpi main"><span>Efectivo en caja</span><strong>{money(expected)}</strong></div><div className="kpi"><span>Ventas</span><strong>{money(sum(shift.pagos))}</strong></div>{methods.map((item) => <div className="kpi" key={item}><span>{item === 'EFECTIVO' ? 'Ventas en efectivo' : methodNames[item]}</span><strong>{money(paidWith(item))}</strong></div>)}<div className="kpi"><span>Egresos</span><strong>{money(sum(shift.gastos))}</strong></div><div className="kpi"><span>Ganancia</span><strong>{money((cents(sum(shift.pagos)) - cents(sum(shift.gastos))) / 100)}</strong></div></div>
        {shift.gastos.length > 0 && <section className="card"><h2>Egresos del turno</h2><ul className="rows">{shift.gastos.map((gasto) => <li key={gasto.id}><div className="row-main"><strong>{gasto.concepto}</strong><span>{shortTime(gasto.fechaHora)}, {methodNames[gasto.metodoPago]}</span></div><b>{money(gasto.monto)}</b></li>)}</ul></section>}
        <section className="card"><h2>Ventas del turno ({sales.length})</h2>{sales.length ? <ul className="sales">{sales.map((sale) => <li key={sale.orderId}><header><strong>{sale.order ? orderTitle(sale.order) : `Pedido #${sale.orderId}`}</strong><span>{shortTime(sale.at)}, {sale.methods}</span><b>{money(sale.total)}</b></header>{sale.order && <ul className="sent">{sale.order.items.map((item) => <li key={item.id}><b>{item.cantidad}</b><span>{item.productoNombre}</span><span>{money(item.subtotal + item.cargoEnvaseTotal)}</span>{item.nota && <small>{item.nota}</small>}</li>)}</ul>}</li>)}</ul> : <p className="empty">Aún no hay ventas en este turno.</p>}</section>
      </>}

    {isAdmin && history.length > 0 && <details className="card"><summary>Turnos anteriores ({history.length})</summary><div className="table-scroll"><table><thead><tr><th>Apertura</th><th>Cierre</th><th>Inicial</th><th>Ventas</th><th>Egresos</th><th>Contado</th><th>Diferencia</th></tr></thead><tbody>{history.map((jornada) => <tr key={jornada.id}><td>{dateTime(jornada.fechaHoraApertura)}</td><td>{dateTime(jornada.fechaHoraCierre)}</td><td>{money(jornada.montoApertura)}</td><td>{money(jornada.totalPagos)}</td><td>{money(jornada.totalGastos)}</td><td>{jornada.montoContado === null ? '—' : money(jornada.montoContado)}</td><td><Variance amount={jornada.descuadre}/></td></tr>)}</tbody></table></div></details>}

    {dialog === 'expense' && <Modal title="Nuevo egreso" onClose={() => setDialog(null)} busy={saving}><form className="form" onSubmit={handleExpense}>
      <label>Concepto<input required maxLength={200} value={concept} onChange={(event) => setConcept(event.target.value)}/></label>
      <div className="form-row"><label>Monto (S/)<input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00"/></label><label>Pagado con<select value={method} onChange={(event) => setMethod(event.target.value as MetodoGastoCaja)}>{expenseMethods.map((item) => <option key={item} value={item}>{methodNames[item]}</option>)}</select></label></div>
      {error && <Alert>{error}</Alert>}
      <button className="btn large" disabled={saving}>{saving ? 'Guardando…' : 'Guardar egreso'}</button>
    </form></Modal>}

    {dialog === 'close' && shift && <Modal title="Cerrar caja" onClose={() => setDialog(null)} busy={saving}><form className="form" onSubmit={handleClose}>
      {unpaid && unpaid.length > 0 && <Alert kind="warn">Quedan {unpaid.length === 1 ? '1 pedido' : `${unpaid.length} pedidos`} sin cobrar por {money(unpaid.reduce((total, order) => total + order.total, 0))}: {unpaid.map(orderTitle).join(', ')}. Cóbralos o cancélalos antes de cerrar.</Alert>}
      <div className="summary"><div><span>Efectivo que debe haber</span><strong>{money(expected)}</strong></div></div>
      <label>Efectivo contado (S/)<input type="number" inputMode="decimal" min="0" step="0.01" required autoFocus value={counted} onChange={(event) => setCounted(event.target.value)} placeholder="0.00"/></label>
      {counted !== '' && <div className="summary"><div><span>Diferencia</span><strong><Variance amount={difference}/></strong></div></div>}
      {error && <Alert>{error}</Alert>}
      <div className="form-actions"><button type="button" className="btn secondary" disabled={saving} onClick={() => setDialog(null)}>Volver</button><button className="btn danger" disabled={saving}>{saving ? 'Cerrando…' : 'Cerrar caja'}</button></div>
    </form></Modal>}
  </section>
}

function Variance({ amount }: { amount: number | null }) {
  if (amount === null) return '—'
  return <span className={`badge ${amount < 0 ? 'off' : 'ok'}`}>{amount === 0 ? 'Cuadra' : `${amount > 0 ? 'Sobran' : 'Faltan'} ${money(Math.abs(amount))}`}</span>
}
