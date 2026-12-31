import type { ReactNode } from 'react'
import Logo from '../../components/Logo'

const sample = [
  { quantity: 2, name: 'Lomo saltado', note: 'Uno sin cebolla' },
  { quantity: 1, name: 'Ceviche' },
  { quantity: 1, name: 'Jarra de chicha' },
]

export default function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return <div className="auth">
    <aside className="auth-side"><Logo/>
      <div className="auth-rail" aria-hidden="true">
        <div className="auth-ticket">
          <header><b>Mesa 5</b><span>13:24</span></header>
          <ul>{sample.map(({ quantity, name, note }) => <li key={name}><b>{quantity}</b><span>{name}{note && <small>{note}</small>}</span></li>)}</ul>
          <footer>Listo para servir</footer>
        </div>
      </div>
      <p>Salón, cocina y caja en un solo lugar.</p></aside>
    <main className="auth-main"><div className="auth-card"><Logo/><h1>{title}</h1>{children}</div></main>
  </div>
}
