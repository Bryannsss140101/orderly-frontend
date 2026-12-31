import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { cambiarClave as cambiarClaveRequest, getMe, login as loginRequest, recuperarClave as recuperarClaveRequest, registrarEmpresa as registrarEmpresaRequest } from '../api/authApi'
import { listarLocales } from '../api/localApi'
import { LOCAL_ID_KEY, TOKEN_KEY } from '../api/client'
import type { AuthResponse, CambiarClaveRequest, EmpresaRegistroRequest, LoginRequest, RecuperarClaveRequest, Rol, UsuarioResponse } from '../types/auth'

interface AuthContextValue {
  user: UsuarioResponse | null
  token: string | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (credentials: LoginRequest) => Promise<void>
  registrarEmpresa: (data: EmpresaRegistroRequest) => Promise<void>
  recuperarClave: (data: RecuperarClaveRequest) => Promise<void>
  cambiarClave: (data: CambiarClaveRequest) => Promise<void>
  logout: () => void
  hasRole: (roles: Rol[]) => boolean
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_KEY))
  const [user, setUser] = useState<UsuarioResponse | null>(null)
  const [isLoading, setIsLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)))

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(LOCAL_ID_KEY)
    setToken(null)
    setUser(null)
  }, [])

  useEffect(() => {
    let active = true
    const savedToken = localStorage.getItem(TOKEN_KEY)
    if (!savedToken) return () => { active = false }
    getMe()
      .then(async (currentUser) => {
        if (!active) return
        if (currentUser.localId) localStorage.setItem(LOCAL_ID_KEY, String(currentUser.localId))
        else if (currentUser.rol === 'ADMIN' && !localStorage.getItem(LOCAL_ID_KEY)) {
          try {
            const firstLocal = (await listarLocales()).find((local) => local.activo)
            if (firstLocal) localStorage.setItem(LOCAL_ID_KEY, String(firstLocal.id))
          } catch { /* The user can still enter and retry local selection later. */ }
        }
        setUser(currentUser)
      })
      .catch(() => { if (active) clearSession() })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [clearSession])

  useEffect(() => {
    window.addEventListener('auth:expired', clearSession)
    return () => window.removeEventListener('auth:expired', clearSession)
  }, [clearSession])

  const startSession = useCallback(async (request: () => Promise<AuthResponse>) => {
    setIsLoading(true)
    try {
      const response = await request()
      localStorage.setItem(TOKEN_KEY, response.token)
      localStorage.setItem(LOCAL_ID_KEY, String(response.localId))
      setToken(response.token)
      setUser(await getMe())
    } catch (error) {
      clearSession()
      throw error
    } finally {
      setIsLoading(false)
    }
  }, [clearSession])

  const login = useCallback((credentials: LoginRequest) => startSession(() => loginRequest(credentials)), [startSession])
  const registrarEmpresa = useCallback((data: EmpresaRegistroRequest) => startSession(() => registrarEmpresaRequest(data)), [startSession])
  const recuperarClave = useCallback((data: RecuperarClaveRequest) => startSession(() => recuperarClaveRequest(data)), [startSession])

  // The old token stops working, so keep the new one; the selected local does not change.
  const cambiarClave = useCallback(async (data: CambiarClaveRequest) => {
    const response = await cambiarClaveRequest(data)
    localStorage.setItem(TOKEN_KEY, response.token)
    setToken(response.token)
  }, [])

  const logout = useCallback(() => clearSession(), [clearSession])
  const hasRole = useCallback((roles: Rol[]) => Boolean(user && roles.includes(user.rol)), [user])
  const value = useMemo(() => ({ user, token, isAuthenticated: Boolean(token && user), isLoading, login, registrarEmpresa, recuperarClave, cambiarClave, logout, hasRole }), [user, token, isLoading, login, registrarEmpresa, recuperarClave, cambiarClave, logout, hasRole])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- Hook required alongside its provider.
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return context
}
