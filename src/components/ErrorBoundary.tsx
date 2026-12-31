import { Component, type ReactNode } from 'react'

interface ErrorBoundaryState { hasError: boolean }

export default class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }
  static getDerivedStateFromError(): ErrorBoundaryState { return { hasError: true } }
  render() {
    if (this.state.hasError) return <main className="full-message" role="alert"><div><h1>Algo salió mal</h1><p>Recarga la página para continuar.</p><button className="btn" onClick={() => window.location.reload()}>Recargar</button></div></main>
    return this.props.children
  }
}
