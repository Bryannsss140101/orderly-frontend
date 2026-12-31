import { useRef, useState } from 'react'
import { ArrowLeft, Plus, Trash2 } from 'lucide-react'
import { pagarPedido } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import { cents, money, needsKitchen, orderTitle } from '../../lib/format'
import type { MetodoPago, PagoParcialRequest, PedidoResponse } from '../../types/pedido'

const methods: { value: MetodoPago; label: string }[] = [
  { value: 'EFECTIVO', label: 'Efectivo' },
  { value: 'YAPE', label: 'Yape' },
  { value: 'PLIN', label: 'Plin' },
  { value: 'TARJETA', label: 'Tarjeta' },
]
interface PayLine { id: number; metodoPago: MetodoPago; monto: string }
const validAmount = (value: string) => /^\d{0,7}(\.\d{0,2})?$/.test(value)

/** The next two notes a customer is likely to hand over. */
function likelyNotes(total: number) {
  const [small, large] = total > 20 ? [50, 100] : [10, 20]
  const first = (Math.floor(total / small) + 1) * small
  return [first, (Math.floor(first / large) + 1) * large]
}

export default function CobroView({ order, onClose, onPaid }: { order: PedidoResponse; onClose: () => void; onPaid: (message: string) => Promise<void> }) {
  const total = order.total
  const [method, setMethod] = useState<MetodoPago>('EFECTIVO')
  const [received, setReceived] = useState('')
  const [split, setSplit] = useState<PayLine[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const savingRef = useRef(false)
  const nextId = useRef(2)

  const change = received === '' ? 0 : (cents(Number(received)) - cents(total)) / 100
  const splitPaid = (split ?? []).reduce((sum, line) => sum + cents(Number(line.monto) || 0), 0)
  const remaining = (cents(total) - splitPaid) / 100
  const ready = split ? split.every((line) => Number(line.monto) > 0) && remaining === 0 : method !== 'EFECTIVO' || change >= 0
  const [note1, note2] = likelyNotes(total)
  const keys = ['7', '8', '9', 'Exacto', '4', '5', '6', String(note1), '1', '2', '3', String(note2), '.', '0', '00', 'Borrar']

  function press(key: string, index: number) {
    if (key === 'Borrar') setReceived((current) => current.slice(0, -1))
    else if (key === 'Exacto') setReceived(total.toFixed(2))
    else if (index % 4 === 3) setReceived(key)
    else setReceived((current) => validAmount(current + key) ? current + key : current)
  }

  function setLine(id: number, changes: Partial<PayLine>) {
    setSplit((current) => {
      if (!current) return current
      const next = current.map((line) => line.id === id ? { ...line, ...changes } : line)
      // With two payments the other one always covers the difference.
      if (changes.monto !== undefined && next.length === 2) {
        return next.map((line) => line.id === id ? line : { ...line, monto: Math.max(0, (cents(total) - cents(Number(changes.monto) || 0)) / 100).toFixed(2) })
      }
      return next
    })
  }

  function addLine() {
    nextId.current += 1
    setSplit((current) => [...(current ?? []), { id: nextId.current, metodoPago: 'EFECTIVO', monto: Math.max(0, remaining).toFixed(2) }])
  }

  async function submit() {
    if (!ready || savingRef.current) return
    savingRef.current = true
    setSaving(true); setError('')
    const pagos: PagoParcialRequest[] = split
      ? split.map((line) => ({ metodoPago: line.metodoPago, monto: Number(line.monto) }))
      : [{ metodoPago: method, monto: total }]
    try {
      await pagarPedido(order.id, { pagos })
      window.dispatchEvent(new Event('caja:refresh'))
      await onPaid(`${orderTitle(order)} cobrado: ${money(total)}.${!split && method === 'EFECTIVO' && change > 0 ? ` Vuelto: ${money(change)}.` : ''}`)
    } catch (cause) { setError(parseApiError(cause)) }
    finally { savingRef.current = false; setSaving(false) }
  }

  return <div className="pay">
    <section className="pay-bill">
      <header className="order-head"><button type="button" className="icon-button" onClick={onClose} disabled={saving} aria-label="Volver al pedido"><ArrowLeft size={26}/></button><h1>Cobrar {order.tipo === 'SALON' ? `mesa ${order.mesaNumero ?? '—'}` : order.clienteNombre ? `a ${order.clienteNombre}` : `pedido #${order.id}`}</h1></header>
      <ul className="sent">{order.items.map((item) => <li key={item.id}><b>{item.cantidad}</b><span>{item.productoNombre}</span><span>{money(item.subtotal + item.cargoEnvaseTotal)}</span></li>)}</ul>
      <div className="due"><span>Total a cobrar</span><div className="amount">{money(total)}</div></div>
    </section>
    <section className="pay-main">
      {needsKitchen(order) && <Alert kind="warn">Este pedido sigue en cocina. Si lo cobras ahora, dejará de verse en la pantalla de cocina.</Alert>}
      <h2>{split ? 'Pago dividido' : 'Método de pago'}</h2>
      {split ? <div className="split"><ul className="split">{split.map((line, index) => <li key={line.id}><select aria-label={`Método del pago ${index + 1}`} value={line.metodoPago} onChange={(event) => setLine(line.id, { metodoPago: event.target.value as MetodoPago })}>{methods.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><input aria-label={`Monto del pago ${index + 1}`} inputMode="decimal" value={line.monto} onChange={(event) => { if (validAmount(event.target.value)) setLine(line.id, { monto: event.target.value }) }}/><button type="button" className="icon-button" disabled={split.length <= 2} aria-label={`Quitar pago ${index + 1}`} onClick={() => setSplit(split.filter((item) => item.id !== line.id))}><Trash2 size={20}/></button></li>)}</ul>
        <button type="button" className="btn quiet" onClick={addLine}><Plus size={20}/>Agregar otro pago</button>
        <div className="cash-boxes"><div className={remaining === 0 ? '' : 'missing'}><span>{remaining < 0 ? 'Sobra' : 'Falta'}</span><strong>{money(Math.abs(remaining))}</strong></div></div></div>
        : <><div className="methods">{methods.map((item) => <button type="button" key={item.value} aria-pressed={method === item.value} onClick={() => setMethod(item.value)}>{item.label}</button>)}</div>
          {method === 'EFECTIVO' ? <><div className="cash-boxes"><div><label htmlFor="received">Recibido</label><input id="received" className="received" inputMode="none" autoComplete="off" value={received} placeholder={total.toFixed(2)} onChange={(event) => { if (validAmount(event.target.value)) setReceived(event.target.value) }}/></div><div className={change < 0 ? 'missing' : 'change'} role="status"><span>{change < 0 ? 'Falta' : 'Vuelto'}</span><strong>{money(Math.abs(change))}</strong></div></div>
            <div className="keypad">{keys.map((key, index) => <button type="button" className={index % 4 === 3 ? 'wide' : ''} key={`${index}-${key}`} onClick={() => press(key, index)}>{index % 4 === 3 && /^\d/.test(key) ? `S/ ${key}` : key}</button>)}</div></>
            : <div className="digital"><strong>Cobra {money(total)} con {methods.find((item) => item.value === method)?.label}</strong><span>Confirma cuando veas el pago en el celular o en el lector.</span></div>}</>}
      {error && <Alert onClose={() => setError('')}>{error}</Alert>}
      <div className="pay-actions"><button type="button" className="btn large secondary" disabled={saving} onClick={() => setSplit(split ? null : [{ id: 1, metodoPago: 'YAPE', monto: '' }, { id: 2, metodoPago: 'EFECTIVO', monto: total.toFixed(2) }])}>{split ? 'Un solo pago' : 'Dividir'}</button><button type="button" className="btn large" disabled={!ready || saving} onClick={() => void submit()}>{saving ? 'Cobrando…' : `Cobrar ${money(total)}`}</button></div>
    </section>
  </div>
}
