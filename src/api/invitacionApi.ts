import { apiClient } from './client'

export type EstadoInvitacion = 'PENDIENTE' | 'USADA' | 'ANULADA' | 'VENCIDA'

export interface InvitacionResponse {
  id: number
  negocio: string
  estado: EstadoInvitacion
  creadaEn: string
  venceEn: string
  empresa: string | null
  /** Only present right after creating it; the server keeps just a fingerprint. */
  token: string | null
}

export async function listarInvitaciones(): Promise<InvitacionResponse[]> {
  const response = await apiClient.get<InvitacionResponse[]>('/api/v1/invitaciones')
  return Array.isArray(response.data) ? response.data : []
}

export async function crearInvitacion(negocio: string): Promise<InvitacionResponse> {
  const response = await apiClient.post<InvitacionResponse>('/api/v1/invitaciones', { negocio })
  return response.data
}

export async function anularInvitacion(id: number): Promise<void> {
  await apiClient.delete(`/api/v1/invitaciones/${id}`)
}

export async function consultarInvitacion(token: string): Promise<{ negocio: string; venceEn: string }> {
  const response = await apiClient.post<{ negocio: string; venceEn: string }>('/api/v1/auth/invitacion', { token }, { timeout: 120_000 })
  return response.data
}

/** The token goes after "#", which browsers never send to the web host. */
export const enlaceInvitacion = (token: string) => `${window.location.origin}/registro#${token}`
