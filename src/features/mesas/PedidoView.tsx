import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Search } from 'lucide-react'
import { agregarItemsPedido, cambiarEstadoPedido, crearPedido, reducirItemPedido } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import Modal from '../../components/Modal'
import { elapsed, money, orderTitle } from '../../lib/format'
import type { ProductoResponse } from '../../types/catalogo'
import type { MesaResponse } from '../../types/mesa'
import type { DetallePedidoResponse, PedidoResponse } from '../../types/pedido'

interface CartLine { id: string; product: ProductoResponse; quantity: number; note: string; paraLlevar: boolean }

interface PedidoViewProps {
  mesa: MesaResponse | null
  order: PedidoResponse | null
  products: ProductoResponse[]
  now: number
  onClose: () => void
  onCharge: () => void
  onDone: (message: string, close: boolean) => Promise<void>
}

const linePrice = (line: CartLine) => (line.product.precioVenta + (line.paraLlevar ? line.product.cargoEnvase : 0)) * line.quantity

export default function PedidoView({ mesa, order, products, now, onClose, onCharge, onDone }: PedidoViewProps) {
  const takeaway = order ? order.tipo === 'PARA_LLEVAR' : !mesa
  const editable = !order || order.estado === 'PENDIENTE' || order.estado === 'LISTO'
  const [cart, setCart] = useState<CartLine[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Todo')
  const [customer, setCustomer] = useState('')
  const [observations, setObservations] = useState('')
  const [showTicket, setShowTicket] = useState(Boolean(order))
  const [cancelling, setCancelling] = useState(false)
  const [removing, setRemoving] = useState<{ item: DetallePedidoResponse; quantity: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const busyRef = useRef(false)
  const nextLine = useRef(0)

  const categories = useMemo(() => ['Todo', ...new Set(products.map((product) => product.categoria))], [products])
  const shown = products.filter((product) => (category === 'Todo' || product.categoria === category)
    && product.nombre.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')))
  const inCart = (productId: number) => cart.reduce((sum, line) => line.product.id === productId ? sum + line.quantity : sum, 0)
  const canAdd = (product: ProductoResponse) => product.area !== 'ESTANTE' || inCart(product.id) < (product.stock ?? 0)
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const cartTotal = cart.reduce((sum, line) => sum + linePrice(line), 0)
  const total = (order?.total ?? 0) + cartTotal
  const title = order ? orderTitle(order) : mesa ? `Mesa ${mesa.numero}` : 'Para llevar'

  function add(product: ProductoResponse) {
    if (!canAdd(product)) return
    nextLine.current += 1
    const id = `linea-${nextLine.current}`
    setCart((current) => {
      const same = current.find((line) => line.product.id === product.id && line.paraLlevar === takeaway && !line.note)
      return same
        ? current.map((line) => line === same ? { ...line, quantity: line.quantity + 1 } : line)
        : [...current, { id, product, quantity: 1, note: '', paraLlevar: takeaway }]
    })
  }

  function change(id: string, changes: Partial<CartLine>) {
    setCart((current) => current.map((line) => line.id === id ? { ...line, ...changes } : line).filter((line) => line.quantity > 0))
  }

  function leave() {
    if (cart.length && !window.confirm('Hay productos sin enviar a cocina. ¿Salir y descartarlos?')) return
    onClose()
  }

  async function run(action: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true); setError('')
    try { await action() }
    catch (cause) { setError(parseApiError(cause)) }
    finally { busyRef.current = false; setBusy(false) }
  }

  const send = () => run(async () => {
    const items = cart.map((line) => ({ productoId: line.product.id, cantidad: line.quantity, paraLlevar: line.paraLlevar, ...(line.note.trim() ? { nota: line.note.trim() } : {}) }))
    if (order) {
      await agregarItemsPedido(order.id, { items })
      setCart([])
      await onDone(`Productos agregados a ${title}.`, false)
      return
    }
    await crearPedido({
      tipo: takeaway ? 'PARA_LLEVAR' : 'SALON',
      ...(mesa ? { mesaId: mesa.id } : {}),
      ...(customer.trim() ? { clienteNombre: customer.trim() } : {}),
      ...(observations.trim() ? { observaciones: observations.trim() } : {}),
      items,
    })
    await onDone(`Pedido de ${title} enviado.`, true)
  })

  // El último producto no se quita: para eso está cancelar el pedido.
  const removable = (item: DetallePedidoResponse) => order && order.items.length > 1 ? item.cantidad : item.cantidad - 1

  const removeItem = () => run(async () => {
    if (!order || !removing) return
    const { item, quantity } = removing
    await reducirItemPedido(order.id, item.id, item.cantidad - quantity)
    setRemoving(null)
    await onDone(`Se quitó ${quantity} ${item.productoNombre} de ${title}.`, false)
  })

  const cancel = () => run(async () => {
    if (!order) return
    await cambiarEstadoPedido(order.id, { estado: 'CANCELADO' })
    await onDone(`Pedido de ${title} cancelado.`, true)
  })

  return <div className={`order${showTicket ? ' show-ticket' : ''}`}>
    <section className="order-main">
      <header className="order-head"><button type="button" className="icon-button" onClick={leave} aria-label="Volver a mesas"><ArrowLeft size={26}/></button><div><h1>{title}</h1><span>{order ? `${order.mozoUsername}, abierto hace ${elapsed(order.creadoEn, now)}` : mesa ? `${mesa.capacidad} personas` : 'Pedido nuevo'}</span></div></header>
      {error && !showTicket && <Alert onClose={() => setError('')}>{error}</Alert>}
      {editable ? <>
        <label className="search"><Search size={20} aria-hidden="true"/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto" aria-label="Buscar producto"/></label>
        <div className="chips">{categories.map((item) => <button type="button" className="chip" key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div>
        {shown.length ? <ul className="product-grid">{shown.map((product) => { const quantity = inCart(product.id); return <li key={product.id}><button type="button" className={`product${quantity ? ' picked' : ''}`} disabled={!canAdd(product)} onClick={() => add(product)}><strong>{product.nombre}</strong><span>{money(product.precioVenta)}{quantity > 0 ? <b className="count">{quantity}</b> : product.area === 'ESTANTE' && <small>Quedan {product.stock}</small>}</span></button></li> })}</ul> : <p className="empty">{products.length ? 'Ningún producto coincide.' : 'Aún no hay productos disponibles en este local.'}</p>}
      </> : <p className="empty">Este pedido ya fue entregado. Solo queda cobrarlo.</p>}
    </section>

    <aside className="ticket" aria-label="Cuenta">
      <header className="order-head only-small"><button type="button" className="icon-button" onClick={editable ? () => setShowTicket(false) : leave} aria-label={editable ? 'Volver a productos' : 'Volver a mesas'}><ArrowLeft size={26}/></button><h1>{title}</h1></header>
      <div className="ticket-scroll">
        {order && <><div className="card-head" style={{ margin: 0 }}><h2>Pedido #{order.id}</h2><span className={`badge ${order.estado === 'LISTO' ? 'ready' : ''}`}>{order.estado === 'LISTO' ? 'Listo' : order.estado === 'ENTREGADO' ? 'Entregado' : 'En preparación'}</span></div>
          <ul className="sent">{order.items.map((item) => <li key={item.id}><b>{item.cantidad}</b><span>{item.productoNombre}</span><span>{money(item.subtotal + item.cargoEnvaseTotal)}</span>{(item.nota || (item.paraLlevar && !takeaway)) && <small>{[item.paraLlevar && !takeaway ? 'Para llevar' : '', item.nota].filter(Boolean).join('. ')}</small>}{editable && removable(item) > 0 && <button type="button" className="sent-remove" disabled={busy} onClick={() => { setError(''); setRemoving({ item, quantity: 1 }) }} aria-label={`Quitar ${item.productoNombre}`}>Quitar</button>}</li>)}</ul>
          {order.observaciones && <p className="order-note">{order.observaciones}</p>}</>}
        {editable && <><h2 className={order ? 'divider' : ''}>Por enviar</h2>
          {cart.length ? <ul className="pending">{cart.map((line) => <li key={line.id}>
            <div><strong>{line.product.nombre}</strong><span>{money(linePrice(line))}</span></div>
            <div className="stepper"><button type="button" onClick={() => change(line.id, { quantity: line.quantity - 1 })} aria-label={`Quitar un ${line.product.nombre}`}>−</button><b>{line.quantity}</b><button type="button" disabled={!canAdd(line.product)} onClick={() => change(line.id, { quantity: line.quantity + 1 })} aria-label={`Agregar un ${line.product.nombre}`}>+</button></div>
            <div className="line-extra"><input maxLength={200} value={line.note} onChange={(event) => change(line.id, { note: event.target.value })} placeholder="Nota para cocina" aria-label={`Nota para ${line.product.nombre}`}/>{!takeaway && <button type="button" className="toggle" aria-pressed={line.paraLlevar} onClick={() => change(line.id, { paraLlevar: !line.paraLlevar })}>Llevar</button>}</div>
          </li>)}</ul> : <p style={{ color: 'var(--muted)' }}>Toca un producto para agregarlo.</p>}
          {!order && <div className="form">{takeaway && <label>Nombre del cliente<input maxLength={120} value={customer} onChange={(event) => setCustomer(event.target.value)}/></label>}<label>Observaciones<textarea maxLength={300} rows={2} value={observations} onChange={(event) => setObservations(event.target.value)}/></label></div>}</>}
      </div>
      {error && <Alert onClose={() => setError('')}>{error}</Alert>}
      <footer className="ticket-foot">
        <div className="ticket-total"><span>Total</span><strong>{money(total)}</strong></div>
        {editable && <button type="button" className="btn large" disabled={!cart.length || busy} onClick={() => void send()}>{busy ? 'Enviando…' : 'Enviar a cocina'}</button>}
        {order && <div className="ticket-buttons">{editable && <button type="button" className="btn danger-quiet" disabled={busy} onClick={() => setCancelling(true)}>Cancelar pedido</button>}<button type="button" className="btn secondary" disabled={busy || cart.length > 0} title={cart.length ? 'Envía o quita los productos pendientes antes de cobrar' : undefined} onClick={onCharge}>Cobrar</button></div>}
      </footer>
    </aside>

    <div className="order-bar"><div><span>{cartCount ? `${cartCount} por enviar` : order ? 'Cuenta actual' : 'Sin productos'}</span><strong>{money(total)}</strong></div><button type="button" className="btn" disabled={!order && !cart.length} onClick={() => setShowTicket(true)}>{cartCount ? 'Revisar y enviar' : 'Ver cuenta'}</button></div>

    {removing && <Modal title={`Quitar ${removing.item.productoNombre}`} onClose={() => { setRemoving(null); setError('') }} busy={busy}>
      <p>Hay {removing.item.cantidad} en el pedido. Se descuenta de la cuenta y cocina verá el cambio.</p>
      {removable(removing.item) > 1 && <div className="remove-count"><span>¿Cuántos quitas?</span><div className="stepper"><button type="button" disabled={removing.quantity <= 1} onClick={() => setRemoving({ ...removing, quantity: removing.quantity - 1 })} aria-label="Quitar menos">−</button><b>{removing.quantity}</b><button type="button" disabled={removing.quantity >= removable(removing.item)} onClick={() => setRemoving({ ...removing, quantity: removing.quantity + 1 })} aria-label="Quitar más">+</button></div></div>}
      {error && <Alert>{error}</Alert>}
      <div className="form-actions"><button type="button" className="btn secondary" disabled={busy} onClick={() => { setRemoving(null); setError('') }}>Volver</button><button type="button" className="btn danger" disabled={busy} onClick={() => void removeItem()}>{busy ? 'Quitando…' : `Quitar ${removing.quantity}`}</button></div>
    </Modal>}

    {cancelling && order && <Modal title="¿Cancelar este pedido?" onClose={() => setCancelling(false)} busy={busy}>
      <p>{title}, {money(order.total)}. El pedido sale de cocina y se repone el stock.{mesa && ' La mesa queda libre.'} No se puede deshacer.</p>
      {error && <Alert>{error}</Alert>}
      <div className="form-actions"><button type="button" className="btn secondary" disabled={busy} onClick={() => setCancelling(false)}>Volver</button><button type="button" className="btn danger" disabled={busy} onClick={() => void cancel()}>{busy ? 'Cancelando…' : 'Cancelar pedido'}</button></div>
    </Modal>}
  </div>
}
