import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'

const categorias = ['Transporte', 'Mantenimiento', 'Materiales', 'Servicios', 'Otros']

function fechaLocal(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function inicioMesActual() {
  const now = new Date()
  return fechaLocal(new Date(now.getFullYear(), now.getMonth(), 1))
}

function formatoImporte(value) {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
  }).format(Number(value) || 0)
}

function formatoFecha(value) {
  if (!value) return '—'
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

const formularioInicial = () => ({
  concept: '',
  category: 'Transporte',
  amount: '',
  expense_date: fechaLocal(),
  observations: '',
})

function Finanzas() {
  const [from, setFrom] = useState(inicioMesActual)
  const [to, setTo] = useState(() => fechaLocal())
  const [summary, setSummary] = useState({ total_income: 0, total_expenses: 0, net_balance: 0 })
  const [income, setIncome] = useState([])
  const [expenses, setExpenses] = useState([])
  const [form, setForm] = useState(formularioInicial)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const cargarDatos = async () => {
    if (!from || !to || from > to) {
      return
    }

    const [summaryResult, incomeResult, expensesResult] = await Promise.all([
      supabase.rpc('get_financial_summary', { p_from: from, p_to: to }),
      supabase.rpc('get_financial_income', { p_from: from, p_to: to }),
      supabase.rpc('get_financial_expenses', { p_from: from, p_to: to }),
    ])
    const requestError = summaryResult.error || incomeResult.error || expensesResult.error

    if (requestError) {
      console.error(requestError)
      setError(requestError.message || 'No se pudo cargar la información financiera.')
      setSummary({ total_income: 0, total_expenses: 0, net_balance: 0 })
      setIncome([])
      setExpenses([])
    } else {
      setSummary(summaryResult.data?.[0] || { total_income: 0, total_expenses: 0, net_balance: 0 })
      setIncome(incomeResult.data || [])
      setExpenses(expensesResult.data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    void Promise.resolve().then(cargarDatos)
    // La consulta se actualiza únicamente cuando cambia el periodo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to])

  const movimientos = useMemo(() => [
    ...income.map((item) => ({
      id: `ingreso-${item.delivery_id}`,
      date: item.income_date,
      type: 'Ingreso',
      detail: `${item.recycler_name} · ${item.material_name}`,
      amount: Number(item.amount_received),
    })),
    ...expenses.map((item) => ({
      id: `gasto-${item.id}`,
      date: item.expense_date,
      type: 'Gasto',
      detail: `${item.concept} · ${item.category}`,
      amount: -Number(item.amount),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)), [income, expenses])

  const cambiarCampo = (event) => {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  const cambiarPeriodo = (field, value) => {
    const nextFrom = field === 'from' ? value : from
    const nextTo = field === 'to' ? value : to
    if (field === 'from') setFrom(value)
    else setTo(value)

    if (!nextFrom || !nextTo || nextFrom > nextTo) {
      setError('Selecciona un periodo válido.')
      setLoading(false)
      return
    }
    setError('')
    setLoading(true)
  }

  const resetearFormulario = () => {
    setEditingId(null)
    setForm(formularioInicial())
  }

  const editarGasto = (expense) => {
    setEditingId(expense.id)
    setForm({
      concept: expense.concept,
      category: expense.category,
      amount: String(expense.amount),
      expense_date: expense.expense_date,
      observations: expense.observations || '',
    })
    setError('')
    setSuccess('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const guardarGasto = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    const amount = Number(form.amount)
    if (!form.concept.trim() || !Number.isFinite(amount) || amount <= 0 || !form.expense_date) {
      setError('Completa el concepto, un importe mayor que cero y la fecha.')
      return
    }

    setSaving(true)
    const { error: saveError } = await supabase.rpc('save_financial_expense', {
      p_id: editingId,
      p_concept: form.concept.trim(),
      p_category: form.category,
      p_amount: amount,
      p_expense_date: form.expense_date,
      p_observations: form.observations.trim() || null,
    })
    setSaving(false)

    if (saveError) {
      console.error(saveError)
      setError(saveError.message || 'No se pudo guardar el gasto.')
      return
    }

    setSuccess(editingId ? 'Gasto actualizado.' : 'Gasto registrado.')
    resetearFormulario()
    await cargarDatos()
  }

  return (
    <section className="waste-page finance-page">
      <header className="waste-page-header">
        <div>
          <h1>Gestión financiera</h1>
          <p>Consulta los ingresos por entregas completadas, registra gastos y revisa el balance del periodo.</p>
        </div>
      </header>

      <div className="finance-period waste-filters">
        <label>
          Desde
          <input type="date" value={from} max={to || undefined} onChange={(event) => cambiarPeriodo('from', event.target.value)} />
        </label>
        <label>
          Hasta
          <input type="date" value={to} min={from || undefined} max={fechaLocal()} onChange={(event) => cambiarPeriodo('to', event.target.value)} />
        </label>
      </div>

      {error && <p className="waste-message waste-error" role="alert">{error}</p>}
      {success && <p className="waste-message waste-success" role="status">{success}</p>}

      <div className="finance-summary" aria-live="polite">
        <article className="finance-summary-card">
          <span>Ingresos</span>
          <strong>{formatoImporte(summary.total_income)}</strong>
        </article>
        <article className="finance-summary-card">
          <span>Gastos</span>
          <strong>{formatoImporte(summary.total_expenses)}</strong>
        </article>
        <article className="finance-summary-card">
          <span>Balance neto</span>
          <strong>{formatoImporte(summary.net_balance)}</strong>
        </article>
      </div>

      <form className="waste-form finance-form" onSubmit={guardarGasto}>
        <h2>{editingId ? 'Editar gasto' : 'Registrar gasto'}</h2>
        <div className="waste-form-grid">
          <label>
            Concepto
            <input name="concept" value={form.concept} onChange={cambiarCampo} maxLength={160} required />
          </label>
          <label>
            Categoría
            <select name="category" value={form.category} onChange={cambiarCampo}>
              {categorias.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label>
            Importe (S/)
            <input name="amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={cambiarCampo} required />
          </label>
          <label>
            Fecha
            <input name="expense_date" type="date" value={form.expense_date} onChange={cambiarCampo} required />
          </label>
          <label className="waste-wide">
            Observaciones (opcional)
            <textarea name="observations" value={form.observations} onChange={cambiarCampo} maxLength={1000} />
          </label>
        </div>
        <div className="waste-form-actions">
          <button className="btn-primary" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
          {editingId && <button className="btn-secondary" type="button" disabled={saving} onClick={resetearFormulario}>Cancelar edición</button>}
        </div>
      </form>

      <section className="finance-section">
        <h2>Ingresos por entregas completadas</h2>
        {loading ? <p className="waste-message">Cargando ingresos…</p> : (
          <div className="waste-table-wrap">
            <table className="waste-table">
              <thead><tr><th>Fecha</th><th>Recicladora o gestor</th><th>Material</th><th>Cantidad recibida</th><th>Importe</th></tr></thead>
              <tbody>
                {income.length ? income.map((item) => (
                  <tr key={item.delivery_id}>
                    <td>{formatoFecha(item.income_date)}</td>
                    <td>{item.recycler_name}</td>
                    <td>{item.material_name}</td>
                    <td>{Number(item.quantity_received || 0).toLocaleString('es-PE')} {item.unit}</td>
                    <td>{formatoImporte(item.amount_received)}</td>
                  </tr>
                )) : <tr><td colSpan="5">No hay ingresos registrados para este periodo.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="finance-section">
        <h2>Gastos del periodo</h2>
        {loading ? <p className="waste-message">Cargando gastos…</p> : (
          <div className="waste-table-wrap">
            <table className="waste-table">
              <thead><tr><th>Fecha</th><th>Concepto</th><th>Categoría</th><th>Importe</th><th>Observaciones</th><th>Acciones</th></tr></thead>
              <tbody>
                {expenses.length ? expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{formatoFecha(expense.expense_date)}</td>
                    <td>{expense.concept}</td>
                    <td>{expense.category}</td>
                    <td>{formatoImporte(expense.amount)}</td>
                    <td>{expense.observations || '—'}</td>
                    <td><button className="btn-secondary" type="button" onClick={() => editarGasto(expense)}>Editar</button></td>
                  </tr>
                )) : <tr><td colSpan="6">No hay gastos registrados para este periodo.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="finance-section">
        <h2>Movimientos del periodo</h2>
        {loading ? <p className="waste-message">Cargando movimientos…</p> : (
          <div className="waste-table-wrap">
            <table className="waste-table">
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Importe</th></tr></thead>
              <tbody>
                {movimientos.length ? movimientos.map((movement) => (
                  <tr key={movement.id}>
                    <td>{formatoFecha(movement.date)}</td>
                    <td>{movement.type}</td>
                    <td>{movement.detail}</td>
                    <td>{formatoImporte(movement.amount)}</td>
                  </tr>
                )) : <tr><td colSpan="4">No hay movimientos para este periodo.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}

export default Finanzas
