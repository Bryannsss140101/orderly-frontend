export type Rol = 'ADMIN' | 'MOZO' | 'CHEF'

export interface LoginRequest {
  username: string
  password: string
}

export interface AuthResponse {
  token: string
  id: number
  username: string
  nombre: string
  rol: Rol
  empresaId: number
  localId: number
}

export interface EmpresaRegistroRequest {
  empresa: string
  local: string
  nombre: string
  username: string
  password: string
  codigo?: string
  invitacion?: string
}

export interface RegisterRequest {
  nombre: string
  username: string
  password: string
  rol: Rol
  localId?: number
}

export interface UsuarioResponse {
  id: number
  nombre: string
  username: string
  rol: Rol
  activo: boolean
  empresaId: number
  localId: number | null
  /** Administrator of the company that runs Ordearly; missing on older servers. */
  plataforma?: boolean
}

export interface CambiarClaveRequest {
  actual: string
  nueva: string
}

export interface RecuperarClaveRequest {
  username: string
  codigo: string
  nueva: string
}

export interface CambiarEstadoUsuarioRequest {
  activo: boolean
}
