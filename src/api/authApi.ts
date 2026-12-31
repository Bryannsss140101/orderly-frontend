import { apiClient } from './client'
import type { AuthResponse, CambiarClaveRequest, EmpresaRegistroRequest, LoginRequest, RecuperarClaveRequest, RegisterRequest, UsuarioResponse } from '../types/auth'

// The server may have fallen asleep while the form was open; give it time to wake up.
const WAKE_UP = { timeout: 120_000 }

export async function login(data: LoginRequest): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/login', data, WAKE_UP)
  return response.data
}

export async function registrarEmpresa(data: EmpresaRegistroRequest): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/registro-empresa', data, WAKE_UP)
  return response.data
}

export async function cambiarClave(data: CambiarClaveRequest): Promise<AuthResponse> {
  const response = await apiClient.put<AuthResponse>('/api/v1/auth/clave', data)
  return response.data
}

export async function recuperarClave(data: RecuperarClaveRequest): Promise<AuthResponse> {
  const response = await apiClient.post<AuthResponse>('/api/v1/auth/recuperar', data, WAKE_UP)
  return response.data
}

export async function getMe(): Promise<UsuarioResponse> {
  const response = await apiClient.get<UsuarioResponse>('/api/v1/auth/me')
  return response.data
}

export async function registerUser(data: RegisterRequest): Promise<UsuarioResponse> {
  const localId = data.localId ?? Number(localStorage.getItem('orderly_local_id'))
  const response = await apiClient.post<UsuarioResponse>('/api/v1/auth/register', { ...data, localId })
  return response.data
}
