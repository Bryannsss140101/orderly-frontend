import { apiClient, extractList, type PagedList } from './client'
import type { AgregarItemsRequest, CambiarEstadoPedidoRequest, CerrarPedidoRequest, CrearPedidoRequest, PedidoResponse } from '../types/pedido'

function normalizePedido(value: PedidoResponse): PedidoResponse {
  return { ...value, items: Array.isArray(value?.items) ? value.items : [] }
}

export async function crearPedido(data: CrearPedidoRequest): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>('/api/v1/pedidos', data)
  return normalizePedido(response.data)
}

export async function listarPedidosCocina(): Promise<PedidoResponse[]> {
  const response = await apiClient.get<PedidoResponse[]>('/api/v1/pedidos/cocina')
  return extractList(response.data).map(normalizePedido)
}

/**
 * Orders the floor cares about: open ones, plus those already paid that the kitchen has not finished
 * (returned as PAGADO). Polled every few seconds, so it must not grow with the sales history.
 */
export async function listarPedidosEnCurso(): Promise<PedidoResponse[]> {
  const response = await apiClient.get<PedidoResponse[]>('/api/v1/pedidos/en-curso')
  return extractList(response.data).map(normalizePedido)
}

/** Orders that still have to be charged. */
export async function listarPedidosPorCobrar(): Promise<PedidoResponse[]> {
  return (await listarPedidosEnCurso()).filter((pedido) => pedido.estado !== 'PAGADO')
}

/** Loads paid orders from newest to oldest and stops once every requested id was found. */
export async function buscarPedidosPagados(ids: number[]): Promise<PedidoResponse[]> {
  const missing = new Set(ids)
  const found: PedidoResponse[] = []
  for (let page = 0; missing.size > 0; page += 1) {
    const { data } = await apiClient.get<PagedList<PedidoResponse>>('/api/v1/pedidos', { params: { estado: 'PAGADO', page, size: 100 } })
    const orders = extractList(data)
    for (const order of orders) if (missing.delete(order.id)) found.push(normalizePedido(order))
    if (orders.length < 100) break
  }
  return found
}

export async function agregarItemsPedido(id: number, data: AgregarItemsRequest): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>(`/api/v1/pedidos/${id}/items`, data)
  return normalizePedido(response.data)
}

export async function cambiarEstadoPedido(id: number, data: CambiarEstadoPedidoRequest): Promise<PedidoResponse> {
  const response = await apiClient.patch<PedidoResponse>(`/api/v1/pedidos/${id}/estado`, data)
  return normalizePedido(response.data)
}

export async function pagarPedido(id: number, data: CerrarPedidoRequest): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>(`/api/v1/pedidos/${id}/pagar`, data)
  return normalizePedido(response.data)
}

/** Lowers the quantity of a product already sent; zero removes it from the order. */
export async function reducirItemPedido(id: number, itemId: number, cantidad: number): Promise<PedidoResponse> {
  const response = await apiClient.patch<PedidoResponse>(`/api/v1/pedidos/${id}/items/${itemId}`, { cantidad })
  return normalizePedido(response.data)
}

export async function anularCobroPedido(id: number, motivo: string): Promise<PedidoResponse> {
  const response = await apiClient.post<PedidoResponse>(`/api/v1/pedidos/${id}/anular-cobro`, { motivo })
  return normalizePedido(response.data)
}
