import { useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { listarJornadas } from '../../api/cajaApi'
import { parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import { money } from '../../lib/format'
import { monthTotals, shortAmount, summarizeDays } from '../../lib/reporte'
import type { JornadaCajaResponse } from '../../types/caja'

const currentDate = new Date()
// En el celular el gráfico no cabe entero: se abre en el último día con ventas.
const showLastSale = (box: HTMLDivElement | null) => { if (box) box.scrollLeft = (Number(box.dataset.last) + 2) * 34 - box.clientWidth }

const MONTHS = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('es-PE', { month: 'long' }).format(new Date(2024, index, 1)))

export default function ReportesPage() {
  const [month, setMonth] = useState(currentDate.getMonth())
  const [year, setYear] = useState(currentDate.getFullYear())
  const [jornadas, setJornadas] = useState<JornadaCajaResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReport() {
    setLoading(true)
    setError('')
    try {
      setJornadas((await listarJornadas()).filter((item) => item.estado === 'CERRADA'))
    } catch (cause) {
      setError(parseApiError(cause))
    } finally {
      setLoading(false)
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads the report when the page opens.
  useEffect(() => { void loadReport() }, [])

  const days = useMemo(() => summarizeDays(jornadas, year, month), [jornadas, month, year])
  const totals = monthTotals(days)

  const years = Array.from({ length: Math.max(5, currentDate.getFullYear() - Math.min(...jornadas.map((item) => Number(item.fecha.slice(0, 4))), currentDate.getFullYear()) + 1) }, (_, index) => currentDate.getFullYear() - index)
  const chartMax = Math.max(1, ...days.map((day) => day.real))
  const chartWidth = days.length * 34 + 28
  const chartHeight = 230
  const baseline = 184

  function exportCsv() {
    const rows = [
      ['Día / Fecha', 'Apertura', 'Total vendido', 'Efectivo contado', 'Pagos digitales', 'Gastos', 'Descuadre', 'Total real'],
      ...days.map((day) => [
        `${String(day.day).padStart(2, '0')} - ${new Intl.DateTimeFormat('es-PE', { weekday: 'long' }).format(new Date(year, month, day.day))}`,
        day.hasJourney ? day.openings.toFixed(2) : '', day.real.toFixed(2), day.cashCounted?.toFixed(2) ?? '', day.digital.toFixed(2), day.expenses.toFixed(2), day.variance?.toFixed(2) ?? '', day.real.toFixed(2),
      ]),
    ]
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(';')).join('\r\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `ordearly-reporte-${year}-${String(month + 1).padStart(2, '0')}.csv`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const monthName = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(new Date(year, month, 1))
  const weekday = (day: number) => new Intl.DateTimeFormat('es-PE', { weekday: 'long' }).format(new Date(year, month, day))
  const activeDays = days.filter((day) => day.hasJourney || day.real > 0 || day.expenses > 0)

  return <section className="page">
    <header className="page-head"><h1>Reportes</h1><div className="report-filters">
      <select aria-label="Mes" value={month} onChange={(event) => setMonth(Number(event.target.value))}>{MONTHS.map((name, index) => <option key={name} value={index} disabled={year === currentDate.getFullYear() && index > currentDate.getMonth()}>{name}</option>)}</select>
      <select aria-label="Año" value={year} onChange={(event) => { const nextYear = Number(event.target.value); setYear(nextYear); if (nextYear === currentDate.getFullYear() && month > currentDate.getMonth()) setMonth(currentDate.getMonth()) }}>{years.map((value) => <option key={value} value={value}>{value}</option>)}</select>
      <button type="button" className="icon-button" onClick={() => void loadReport()} disabled={loading} aria-label="Actualizar reporte"><RefreshCw size={20}/></button></div></header>
    {error && <Alert>{error}</Alert>}
    {loading ? <p className="loading">Cargando reporte…</p> : !error && <>
      <div className="kpis">
        <div className="kpi main"><span>Ventas</span><strong>{money(totals.real)}</strong></div>
        <div className="kpi"><span>Yape, Plin y tarjeta</span><strong>{money(totals.digital)}</strong></div>
        <div className="kpi"><span>Efectivo</span><strong>{money(totals.netCash)}</strong></div>
        <div className="kpi"><span>Egresos</span><strong>{money(totals.expenses)}</strong></div>
        <div className={`kpi ${(totals.variance ?? 0) < 0 ? 'bad' : ''}`}><span>Diferencia de caja</span><strong>{totals.variance === null ? '—' : totals.variance === 0 ? 'Cuadra' : `${totals.variance > 0 ? '+' : '−'}${money(Math.abs(totals.variance))}`}</strong></div>
      </div>
      {activeDays.length ? <>
        <section className="card"><h2>Ventas por día</h2><div className="table-scroll" ref={showLastSale} data-last={days.findLastIndex((day) => day.real > 0)}><svg className="chart" width={chartWidth} height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Ventas por día, ${monthName}`}><line x1="14" y1={baseline} x2={chartWidth - 8} y2={baseline}/>{days.map((day, index) => { const x = 18 + index * 34; const barHeight = day.real ? Math.max(3, (day.real / chartMax) * 140) : 0; const y = baseline - barHeight; return <g key={day.date}><title>{day.date}: {money(day.real)}</title>{day.real > 0 && <><rect x={x + 4} y={y} width="24" height={barHeight} rx="3"/><text x={x + 16} y={y - 6} textAnchor="middle" className="value">{shortAmount(day.real)}</text></>}<text x={x + 16} y={baseline + 20} textAnchor="middle">{day.day}</text></g> })}</svg></div></section>
        <section className="card"><header className="card-head"><h2>Detalle por día</h2><button type="button" className="btn small secondary" onClick={exportCsv}><Download size={18}/>Exportar a Excel</button></header><div className="table-scroll"><table><thead><tr><th>Día</th><th>Ventas</th><th>Digital</th><th>Egresos</th><th>Inicial</th><th>Contado</th><th>Diferencia</th></tr></thead><tbody>{activeDays.map((day) => <tr key={day.date}><td className="capitalize"><strong>{weekday(day.day)} {day.day}</strong></td><td><strong>{money(day.real)}</strong></td><td>{money(day.digital)}</td><td>{money(day.expenses)}</td><td>{day.hasJourney ? money(day.openings) : '—'}</td><td>{day.cashCounted === null ? '—' : money(day.cashCounted)}</td><td>{day.variance === null ? '—' : <span className={`badge ${day.variance < 0 ? 'off' : 'ok'}`}>{day.variance === 0 ? 'Cuadra' : `${day.variance > 0 ? 'Sobran' : 'Faltan'} ${money(Math.abs(day.variance))}`}</span>}</td></tr>)}</tbody></table></div></section>
      </> : <p className="card empty">No hay turnos cerrados en {monthName}. Las ventas aparecen aquí al cerrar la caja.</p>}
    </>}
  </section>
}
