import type { ReactNode } from 'react'
import Logo from '../../components/Logo'

export default function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return <div className="auth">
    <aside className="auth-side" lang="en">
      <p>Orders in.<br/>Plates out.</p>
      <div className="auth-chef" aria-hidden="true"><Logo compact/></div>
    </aside>
    <main className="auth-main"><div className="auth-card"><Logo/><h1>{title}</h1>{children}</div></main>
  </div>
}
