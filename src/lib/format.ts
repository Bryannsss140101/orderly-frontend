import type { AreaProducto } from '../types/catalogo'
import type { PedidoResponse } from '../types/pedido'

const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })

export const money = (amount: number) => currency.format(amount)
export const cents = (amount: number) => Math.round(amount * 100)
export const shortTime = (value: string) => new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))
export const dateTime = (value: string | null) => value ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : '—'
export const minutesSince = (value: string, now: number) => Math.max(0, Math.floor((now - new Date(value).getTime()) / 60000))

export function elapsed(value: string, now: number) {
  const minutes = minutesSince(value, now)
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

export const areaLabel: Record<AreaProducto, string> = { COCINA: 'Cocina', ESTANTE: 'Estante', ADICIONAL: 'Adicional' }

export const orderTitle = (order: PedidoResponse) => order.tipo === 'SALON'
  ? `Mesa ${order.mesaNumero ?? '—'}`
  : order.clienteNombre ? `Para llevar: ${order.clienteNombre}` : `Para llevar #${order.id}`

export const needsKitchen = (order: PedidoResponse) => order.estado === 'PENDIENTE'
  && order.items.some((item) => item.area !== 'ESTANTE')
