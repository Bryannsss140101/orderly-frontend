import { useCallback, useRef, useState } from 'react'
import { BellRing, RefreshCw } from 'lucide-react'
import { cambiarEstadoPedido, listarPedidos, listarPedidosCocina } from '../../api/pedidoApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import { minutesSince } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import type { PedidoResponse } from '../../types/pedido'
import { useSmartPolling } from '../../hooks/useSmartPolling'

export default function CocinaPage() {
  const { user } = useAuth()
  const [orders, setOrders] = useState<PedidoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [updating, setUpdating] = useState<number | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [checkedDishes, setCheckedDishes] = useState<Set<string>>(() => new Set())
  const [error, setError] = useState('')
  const updatingRef = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      // /cocina solo permite ADMIN y CHEF; MOZO consulta el mismo estado desde el endpoint paginado.
      const all = user?.rol === 'MOZO' ? await listarPedidos('PENDIENTE') : await listarPedidosCocina()
      setCurrentTime(Date.now())
      setOrders((Array.isArray(all) ? all : []).filter((order) => order.estado === 'PENDIENTE'
        && (Array.isArray(order.items) ? order.items : []).some((item) => item.area === 'COCINA' || item.area === 'ADICIONAL'))
        .sort((left, right) => new Date(left.creadoEn).getTime() - new Date(right.creadoEn).getTime()))
      setError('')
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [user])

  const refreshNow = useSmartPolling(refresh, 5000)

  async function markReady(order: PedidoResponse) {
    if (updatingRef.current !== null) return
    updatingRef.current = order.id
    setUpdating(order.id)
    setError('')
    try {
      const updatedOrder = await cambiarEstadoPedido(order.id, { estado: 'LISTO' })
      if (updatedOrder.estado !== 'LISTO') throw new Error('El servidor no confirmó que la comanda esté lista.')
      setOrders((current) => current.filter((currentOrder) => currentOrder.id !== order.id))
      setCheckedDishes((current) => {
        const remaining = new Set(current)
        order.items.forEach((item) => remaining.delete(`${order.id}:${item.id}`))
        return remaining
      })
    } catch (cause) { setError(parseApiError(cause)); await refreshNow() }
    finally { updatingRef.current = null; setUpdating(null) }
  }

  function toggleDish(orderId: number, itemId: number) {
    const key = `${orderId}:${itemId}`
    setCheckedDishes((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  return <section className="kitchen">
    <header className="page-head"><h1>Cocina</h1><span>{orders.length === 1 ? '1 pedido' : `${orders.length} pedidos`}</span><button type="button" className="btn small secondary" disabled={refreshing} onClick={() => { setRefreshing(true); void refreshNow().finally(() => setRefreshing(false)) }}><RefreshCw size={18}/>{refreshing ? 'Actualizando…' : 'Actualizar'}</button></header>
    {error && <Alert>{error}</Alert>}
    {loading ? <p className="loading">Cargando pedidos…</p> : orders.length ? <div className="tickets">{orders.map((order) => {
      const minutes = minutesSince(order.creadoEn, currentTime)
      return <article className={`kitchen-ticket ${minutes >= 15 ? 'urgent' : minutes >= 8 ? 'late' : ''}`} key={order.id}>
        <header><h2>{order.tipo === 'SALON' ? `Mesa ${order.mesaNumero ?? '—'}` : order.clienteNombre || `Pedido #${order.id}`}</h2><span>{minutes < 1 ? 'Ahora' : `${minutes} min`}</span></header>
        <div>
          {order.tipo === 'PARA_LLEVAR' && <strong className="takeaway-tag">Para llevar</strong>}
          <ul>{order.items.filter((item) => item.area !== 'ESTANTE').map((item) => {
            const key = `${order.id}:${item.id}`
            return <li key={item.id}><button type="button" className="dish" aria-pressed={checkedDishes.has(key)} onClick={() => toggleDish(order.id, item.id)}><b>{item.cantidad}</b><span>{item.productoNombre}</span>{item.paraLlevar && order.tipo === 'SALON' && <em className="go">Para llevar</em>}{item.nota && <em>{item.nota}</em>}</button></li>
          })}</ul>
          {order.observaciones && <p className="order-note">{order.observaciones}</p>}
          <button type="button" className="btn large" disabled={updating !== null} onClick={() => void markReady(order)}><BellRing size={21}/>{updating === order.id ? 'Avisando…' : 'Marcar listo'}</button>
        </div>
      </article>
    })}</div> : !error && <p className="empty">No hay pedidos en cocina.</p>}
  </section>
}
