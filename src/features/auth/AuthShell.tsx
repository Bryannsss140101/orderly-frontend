import type { ReactNode } from 'react'

export default function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return <div className="auth">
    <aside className="auth-side"><strong className="brand">Ordearly</strong>
      <div className="auth-floor" aria-hidden="true">{['', 'busy', '', 'busy', 'ready', '', '', 'held', 'busy'].map((state, index) => <span className={`table-figure ${state}`} key={index}><i/><i/><i/><i/><b>{index + 1}</b></span>)}</div>
      <p>Salón, cocina y caja en un solo lugar.</p></aside>
    <main className="auth-main"><div className="auth-card"><strong className="brand">Ordearly</strong><h1>{title}</h1>{children}</div></main>
  </div>
}
