import type { ReactNode } from 'react'
import { X } from 'lucide-react'

export default function Alert({ kind = 'error', children, onClose }: { kind?: 'error' | 'ok' | 'ready' | 'warn'; children: ReactNode; onClose?: () => void }) {
  return <div className={`alert ${kind}`} role={kind === 'error' ? 'alert' : 'status'}><div>{children}</div>{onClose && <button type="button" onClick={onClose} aria-label="Cerrar aviso"><X size={18}/></button>}</div>
}
