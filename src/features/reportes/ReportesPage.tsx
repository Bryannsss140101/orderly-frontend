import { useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw } from 'lucide-react'
import { listarJornadas } from '../../api/cajaApi'
import { listarPedidos } from '../../api/pedidoApi'
import { extractList, parseApiError } from '../../api/client'
import Alert from '../../components/Alert'
import { money } from '../../lib/format'
import type { JornadaCajaResponse } from '../../types/caja'
import type { PedidoResponse } from '../../types/pedido'

const currentDate = new Date()
// En el celular el gráfico no cabe entero: se abre en el último día con ventas.
const showLastSale = (box: HTMLDivElement | null) => { if (box) box.scrollLeft = (Number(box.dataset.last) + 2) * 34 - box.clientWidth }

const MONTHS = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat('es-PE', { month: 'long' }).format(new Date(2024, index, 1)))

interface DaySummary {
  day: number
  date: string
  openings: number
  sold: number
  real: number
  digital: number
  cash: number
  cashExpenses: number
  expenses: number
  cashCounted: number | null
  variance: number | null
  hasJourney: boolean
}

function dateKey(value: string) {
  return value.slice(0, 10)
}

function emptyDays(year: number, month: number): DaySummary[] {
  const count = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: count }, (_, index) => ({
    day: index + 1,
    date: `${year}-${String(month + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`,
    openings: 0, sold: 0, real: 0, digital: 0, cash: 0, cashExpenses: 0, expenses: 0,
    cashCounted: null, variance: null, hasJourney: false,
  }))
}

function shortAmount(amount: number) {
  if (amount >= 10000) return `${(amount / 1000).toFixed(0)}k`
  if (amount >= 1000) return `${(amount / 1000).toFixed(1)}k`
  return amount.toFixed(0)
}

export default function ReportesPage() {
  const [month, setMonth] = useState(currentDate.getMonth())
  const [year, setYear] = useState(currentDate.getFullYear())
  const [jornadas, setJornadas] = useState<JornadaCajaResponse[]>([])
  const [orders, setOrders] = useState<PedidoResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function loadReport() {
    setLoading(true)
    setError('')
    try {
      const [cashHistory, allOrders] = await Promise.all([listarJornadas(), listarPedidos('PAGADO')])
      setJornadas(extractList(cashHistory).filter((item) => item.estado === 'CERRADA'))
      setOrders(extractList(allOrders))
    } catch (cause) {
      setError(parseApiError(cause))
    } finally {
      setLoading(false)
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect -- Loads the report when the page opens.
  useEffect(() => { void loadReport() }, [])

  const days = useMemo(() => {
    const result = emptyDays(year, month)
    const byDate = new Map(result.map((item) => [item.date, item]))
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`
    const matchingShifts = jornadas.filter((shift) => shift.fecha.startsWith(monthPrefix)
      || (shift.fechaHoraCierre && dateKey(shift.fechaHoraCierre).startsWith(monthPrefix)))
    for (const shift of matchingShifts) {
      const opened = byDate.get(shift.fecha)
      if (opened) {
        opened.openings += shift.montoApertura
        opened.hasJourney = true
      }
      const closedDate = shift.fechaHoraCierre ? dateKey(shift.fechaHoraCierre) : shift.fecha
      const closed = byDate.get(closedDate)
      if (closed) {
        closed.hasJourney = true
        if (shift.montoContado === null || shift.descuadre === null) {
          closed.cashCounted = null
          closed.variance = null
        } else if (closed.cashCounted !== null || !matchingShifts.some((candidate) => (candidate.fechaHoraCierre ? dateKey(candidate.fechaHoraCierre) : candidate.fecha) === closedDate && (candidate.montoContado === null || candidate.descuadre === null))) {
          closed.cashCounted = (closed.cashCounted || 0) + shift.montoContado
          closed.variance = (closed.variance || 0) + shift.descuadre
        }
      }

      const payments = Array.isArray(shift.pagos) ? shift.pagos : []
      const shiftOrders = orders.filter((order) => {
        const paidAt = new Date(order.actualizadoEn).getTime()
        const openedAt = new Date(shift.fechaHoraApertura).getTime()
        const closedAt = shift.fechaHoraCierre ? new Date(shift.fechaHoraCierre).getTime() : Number.POSITIVE_INFINITY
        return Number.isFinite(paidAt) && Number.isFinite(openedAt) && paidAt >= openedAt && paidAt <= closedAt
      })

      if (payments.length > 0) {
        for (const payment of payments) {
          const day = byDate.get(dateKey(payment.fechaHora))
          if (!day) continue
          day.real += payment.monto
          day.sold += payment.monto
          if (payment.metodoPago === 'EFECTIVO') day.cash += payment.monto
          else day.digital += payment.monto
        }
      } else {
        // Historial de caja de algunas versiones del API solo incluye el total agregado.
        // Usa pedidos pagados cuando estén disponibles y el resumen de la jornada como respaldo.
        const listedOrderTotal = shiftOrders.reduce((total, order) => total + order.total, 0)
        // El historial no detalla métodos de pago. El arqueo sí fija cuánto efectivo neto entró;
        // los egresos se toman como pagados en efectivo, que es lo habitual.
        const cashSalesFromCount = shift.montoContado !== null && shift.descuadre !== null
          ? Math.max(0, shift.montoContado - shift.montoApertura - shift.descuadre + shift.totalGastos)
          : null
        const salesTotal = shift.totalPagos > 0
          ? shift.totalPagos
          : listedOrderTotal || (cashSalesFromCount ?? 0)
        const salesDay = byDate.get(closedDate)
        if (salesDay) {
          salesDay.real += salesTotal
          salesDay.sold += salesTotal
          const listedCashSales = shiftOrders
            .filter((order) => order.metodoPago === 'EFECTIVO')
            .reduce((total, order) => total + order.total, 0)
          const cashSales = Math.min(salesTotal, cashSalesFromCount ?? listedCashSales)
          salesDay.cash += cashSales
          salesDay.digital += Math.max(0, salesTotal - cashSales)
        }
      }
      for (const expense of shift.gastos) {
        const day = byDate.get(dateKey(expense.fechaHora))
        if (day) {
          day.expenses += expense.monto
          if (expense.metodoPago === 'EFECTIVO') day.cashExpenses += expense.monto
        }
      }
      if (shift.gastos.length === 0 && shift.totalGastos > 0) {
        const expensesDay = byDate.get(closedDate)
        if (expensesDay) {
          expensesDay.expenses += shift.totalGastos
          expensesDay.cashExpenses += shift.totalGastos
        }
      }
    }
    return result
  }, [jornadas, month, orders, year])

  const totals = useMemo(() => {
    const varianceEntries = days.filter((day) => day.variance !== null)
    return {
      real: days.reduce((sum, day) => sum + day.real, 0),
      digital: days.reduce((sum, day) => sum + day.digital, 0),
      netCash: days.reduce((sum, day) => sum + day.cash - day.cashExpenses, 0),
      expenses: days.reduce((sum, day) => sum + day.expenses, 0),
      variance: varianceEntries.length ? varianceEntries.reduce((sum, day) => sum + (day.variance || 0), 0) : null,
      varianceIncomplete: jornadas.some((shift) => (shift.fecha.startsWith(`${year}-${String(month + 1).padStart(2, '0')}`)
        || (shift.fechaHoraCierre && dateKey(shift.fechaHoraCierre).startsWith(`${year}-${String(month + 1).padStart(2, '0')}`))) && shift.descuadre === null),
    }
  }, [days, jornadas, month, year])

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
        day.hasJourney ? day.openings.toFixed(2) : '', day.sold.toFixed(2), day.cashCounted?.toFixed(2) ?? '', day.digital.toFixed(2), day.expenses.toFixed(2), day.variance?.toFixed(2) ?? '', day.real.toFixed(2),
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
