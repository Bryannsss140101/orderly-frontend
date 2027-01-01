import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Check, Copy, MessageCircle, Plus } from 'lucide-react'
import Alert from '../../components/Alert'
import Modal from '../../components/Modal'
import { parseApiError } from '../../api/client'
import { anularInvitacion, crearInvitacion, enlaceInvitacion, listarInvitaciones, type EstadoInvitacion, type InvitacionResponse } from '../../api/invitacionApi'

const estados: Record<EstadoInvitacion, { label: string; tone: string }> = {
  PENDIENTE: { label: 'Pendiente', tone: 'ready' },
  USADA: { label: 'Registrado', tone: 'ok' },
  ANULADA: { label: 'Anulada', tone: 'off' },
  VENCIDA: { label: 'Vencida', tone: 'off' },
}
const fecha = (value: string) => new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'long' }).format(new Date(value))

export default function NegociosPage() {
  const [invitaciones, setInvitaciones] = useState<InvitacionResponse[]>([])
  const [negocio, setNegocio] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [nueva, setNueva] = useState<InvitacionResponse | null>(null)
  const [anulando, setAnulando] = useState<InvitacionResponse | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try { setInvitaciones(await listarInvitaciones()) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setLoading(false) }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads invitations when the page opens.
  useEffect(() => { void refresh() }, [refresh])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      setNueva(await crearInvitacion(negocio.trim()))
      setNegocio('')
      await refresh()
    } catch (cause) { setError(parseApiError(cause)) }
    finally { setSaving(false) }
  }

  async function confirmarAnular() {
    if (!anulando) return
    setSaving(true)
    setError('')
    try { await anularInvitacion(anulando.id) }
    catch (cause) { setError(parseApiError(cause)) }
    finally { setSaving(false); setAnulando(null) }
    await refresh()
  }

  return <section className="page">
    <header className="page-head"><h1>Negocios</h1></header>
    {error && <Alert onClose={() => setError('')}>{error}</Alert>}
    <form className="card inline-form" onSubmit={handleSubmit}>
      <input aria-label="Nombre del negocio" placeholder="Nombre del negocio de tu cliente" value={negocio} onChange={(event) => setNegocio(event.target.value)} required maxLength={120}/>
      <button className="btn" type="submit" disabled={saving}><Plus size={20}/>{saving && !anulando ? 'Creando…' : 'Invitar negocio'}</button>
    </form>
    {loading && !invitaciones.length ? <p className="loading">Cargando invitaciones…</p>
      : !invitaciones.length ? <section className="card"><p>Todavía no invitaste a nadie. Escribe el nombre de un negocio y te daré un enlace para enviárselo.</p></section>
      : <section className="card"><ul className="rows">{invitaciones.map((item) => <li key={item.id}>
        <div className="row-main"><strong>{item.empresa ?? item.negocio}</strong><span>{item.estado === 'PENDIENTE' ? `El enlace vence el ${fecha(item.venceEn)}` : `Invitado el ${fecha(item.creadaEn)}`}</span></div>
        <span className={`badge ${estados[item.estado].tone}`}>{estados[item.estado].label}</span>
        {item.estado === 'PENDIENTE' && <div className="row-actions"><button type="button" className="btn small quiet" onClick={() => setAnulando(item)} aria-label={`Anular la invitación de ${item.negocio}`}>Anular</button></div>}
      </li>)}</ul></section>}
    {nueva?.token && <EnlaceModal negocio={nueva.negocio} venceEn={nueva.venceEn} enlace={enlaceInvitacion(nueva.token)} onClose={() => setNueva(null)}/>}
    {anulando && <Modal title="Anular invitación" onClose={() => setAnulando(null)} busy={saving}>
      <div className="form">
        <p>El enlace de {anulando.negocio} dejará de funcionar.</p>
        <div className="form-actions"><button type="button" className="btn secondary" onClick={() => setAnulando(null)} disabled={saving}>Volver</button><button type="button" className="btn danger" onClick={() => void confirmarAnular()} disabled={saving}>{saving ? 'Anulando…' : 'Anular'}</button></div>
      </div>
    </Modal>}
  </section>
}

function EnlaceModal({ negocio, venceEn, enlace, onClose }: { negocio: string; venceEn: string; enlace: string; onClose: () => void }) {
  const [copiado, setCopiado] = useState(false)
  const mensaje = `Hola, este es tu enlace para crear la cuenta de ${negocio} en Ordearly. Sirve una sola vez y vence el ${fecha(venceEn)}: ${enlace}`

  async function copiar(input: HTMLInputElement | null) {
    try { await navigator.clipboard.writeText(enlace); setCopiado(true) }
    catch { input?.select() }
  }

  return <Modal title={`Enlace para ${negocio}`} onClose={onClose}>
    <div className="form">
      <p>Envíaselo a tu cliente. Sirve una sola vez y vence el {fecha(venceEn)}.</p>
      <label htmlFor="invite-link">Enlace<input id="invite-link" readOnly value={enlace} onFocus={(event) => event.target.select()}/><small>Cópialo ahora: por seguridad no se vuelve a mostrar.</small></label>
      <div className="form-actions">
        <button type="button" className="btn secondary" onClick={() => void copiar(document.querySelector<HTMLInputElement>('#invite-link'))}>{copiado ? <Check size={20}/> : <Copy size={20}/>}{copiado ? 'Copiado' : 'Copiar'}</button>
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer"><MessageCircle size={20}/>WhatsApp</a>
      </div>
    </div>
  </Modal>
}
