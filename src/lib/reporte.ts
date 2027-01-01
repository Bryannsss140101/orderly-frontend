import type { JornadaCajaResponse } from '../types/caja'

// Same file in the web and the mobile app: change both.
export interface DaySummary {
  day: number
  date: string
  openings: number
  real: number
  digital: number
  cash: number
  cashExpenses: number
  expenses: number
  cashCounted: number | null
  variance: number | null
  hasJourney: boolean
}

const closingDate = (shift: JornadaCajaResponse) => (shift.fechaHoraCierre ?? shift.fecha).slice(0, 10)

export function shortAmount(amount: number) {
  if (amount >= 10000) return `${(amount / 1000).toFixed(0)}k`
  if (amount >= 1000) return `${(amount / 1000).toFixed(1)}k`
  return amount.toFixed(0)
}

/** Every day of the month; a shift adds its opening cash the day it opened and everything else the day it closed. */
export function summarizeDays(jornadas: JornadaCajaResponse[], year: number, month: number): DaySummary[] {
  const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index): DaySummary => ({
    day: index + 1,
    date: `${year}-${String(month + 1).padStart(2, '0')}-${String(index + 1).padStart(2, '0')}`,
    openings: 0, real: 0, digital: 0, cash: 0, cashExpenses: 0, expenses: 0,
    cashCounted: null, variance: null, hasJourney: false,
  }))
  const byDate = new Map(days.map((day) => [day.date, day]))
  for (const shift of jornadas) {
    const opened = byDate.get(shift.fecha)
    if (opened) {
      opened.openings += shift.montoApertura
      opened.hasJourney = true
    }
    const closed = byDate.get(closingDate(shift))
    if (!closed) continue
    closed.hasJourney = true
    closed.real += shift.totalPagos
    closed.cash += shift.pagosEfectivo
    closed.digital += shift.totalPagos - shift.pagosEfectivo
    closed.expenses += shift.totalGastos
    closed.cashExpenses += shift.gastosEfectivo
    if (shift.montoContado !== null) closed.cashCounted = (closed.cashCounted ?? 0) + shift.montoContado
    if (shift.descuadre !== null) closed.variance = (closed.variance ?? 0) + shift.descuadre
  }
  return days
}

export function monthTotals(days: DaySummary[]) {
  const sum = (pick: (day: DaySummary) => number) => Math.round(days.reduce((total, day) => total + pick(day), 0) * 100) / 100
  return {
    real: sum((day) => day.real),
    digital: sum((day) => day.digital),
    netCash: sum((day) => day.cash - day.cashExpenses),
    expenses: sum((day) => day.expenses),
    variance: days.some((day) => day.variance !== null) ? sum((day) => day.variance ?? 0) : null,
  }
}
