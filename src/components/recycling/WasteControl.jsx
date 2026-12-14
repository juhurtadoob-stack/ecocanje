import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

const ADMIN_LINKS = [
  ['/admin/reciclajes', 'Registros de reciclaje', true],
  ['/admin/reciclajes/inventario', 'Inventario de residuos'],
  ['/admin/reciclajes/entregas', 'Entregas de materiales'],
  ['/admin/reciclajes/gestores', 'Recicladoras y gestores'],
]

function fechaActualLocal() {
  const now = new Date()
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset())
  return now.toISOString().slice(0, 10)
}

export function AdminWasteNavigation() {
  return (
    <nav className="waste-section-nav" aria-label="Control de reciclaje">
      {ADMIN_LINKS.map(([to, label, end]) => (
        <NavLink key={to} to={to} end={end}>{label}</NavLink>
      ))}
    </nav>
  )
}

export function WasteInventory({ isAdmin }) {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pointFilter, setPointFilter] = useState('')
  const [materialFilter, setMaterialFilter] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const { data, error: rpcError } = await supabase.rpc('get_waste_inventory', {
      p_collection_point_id: null,
    })
    if (rpcError) {
      setRows([])
      setError(rpcError.message || 'No se pudo cargar el inventario.')
    } else {
      setRows(data || [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    supabase.rpc('get_waste_inventory', { p_collection_point_id: null }).then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError) { setRows([]); setError(rpcError.message || 'No se pudo cargar el inventario.') }
      else { setRows(data || []); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  const points = useMemo(() => {
    const values = new Map()
    rows.forEach((row) => values.set(String(row.point_id), row.point_name))
    return [...values].map(([id, name]) => ({ id, name }))
  }, [rows])
  const materials = useMemo(() => {
    const values = new Map()
    rows.forEach((row) => values.set(String(row.material_id), row.material_name))
    return [...values].map(([id, name]) => ({ id, name }))
  }, [rows])
  const visibleRows = rows.filter((row) =>
    (!pointFilter || String(row.point_id) === pointFilter) &&
    (!materialFilter || String(row.material_id) === materialFilter))

  return (
    <section className="waste-page">
      {isAdmin && <AdminWasteNavigation />}
      <header className="waste-page-header">
        <div><span className="section-kicker">CONTROL DE RECICLAJE</span><h1>Inventario de residuos</h1>
          <p>Existencias calculadas desde los reciclajes registrados y las entregas completadas.</p></div>
        <button type="button" className="btn btn-primary" onClick={load} disabled={loading}>Actualizar</button>
      </header>
      <div className="waste-filters">
        {isAdmin && <label>Punto de acopio<select value={pointFilter} onChange={(event) => setPointFilter(event.target.value)}>
          <option value="">Todos los puntos</option>{points.map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}
        </select></label>}
        <label>Material<select value={materialFilter} onChange={(event) => setMaterialFilter(event.target.value)}>
          <option value="">Todos los materiales</option>{materials.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
        </select></label>
      </div>
      {error && <p className="waste-message waste-error" role="alert">{error}</p>}
      {loading ? <p className="waste-message">Cargando inventario...</p> : visibleRows.length === 0 ?
        <p className="waste-message">No hay movimientos de residuos para mostrar.</p> :
        <div className="waste-table-wrap"><table className="waste-table">
          <thead><tr>{isAdmin && <th>Punto de acopio</th>}<th>Material</th><th>Unidad</th><th>Entradas</th><th>Salidas confirmadas</th><th>Disponible</th><th>Estado</th></tr></thead>
          <tbody>{visibleRows.map((row) => <tr key={`${row.point_id}-${row.material_id}`}>
            {isAdmin && <td>{row.point_name}</td>}<td>{row.material_name}</td><td>{row.unit}</td>
            <td>{Number(row.quantity_received).toFixed(2)}</td><td>{Number(row.quantity_delivered).toFixed(2)}</td>
            <td><strong>{Number(row.quantity_available).toFixed(2)}</strong></td>
            <td><span className={`waste-stock-status ${Number(row.quantity_available) > 0 ? 'available' : 'empty'}`}>{Number(row.quantity_available) > 0 ? 'Disponible' : 'No disponible'}</span></td>
          </tr>)}</tbody>
        </table></div>}
    </section>
  )
}

export function WasteRecyclers() {
  const emptyForm = { id: null, name: '', tax_id: '', phone: '', address: '', is_active: true }
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const busy = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error: rpcError } = await supabase.rpc('get_waste_recyclers')
    if (rpcError) { setError(rpcError.message || 'No se pudo cargar el catálogo.'); setRows([]) }
    else { setRows(data || []); setError('') }
    setLoading(false)
  }, [])
  useEffect(() => {
    let active = true
    supabase.rpc('get_waste_recyclers').then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError) { setError(rpcError.message || 'No se pudo cargar el catálogo.'); setRows([]) }
      else { setRows(data || []); setError('') }
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  const save = async (event) => {
    event.preventDefault()
    if (busy.current) return
    busy.current = true
    setSaving(true); setError(''); setSuccess('')
    try {
      const { error: rpcError } = await supabase.rpc('save_waste_recycler', {
        p_id: form.id,
        p_name: form.name.trim(),
        p_tax_id: form.tax_id.trim() || null,
        p_phone: (form.phone || '').trim() || null,
        p_address: (form.address || '').trim() || null,
        p_is_active: form.id ? form.is_active : true,
      })
      if (rpcError) setError(rpcError.message || 'No se pudo guardar el registro.')
      else { setSuccess('Recicladora o gestor guardado.'); setForm(emptyForm); await load() }
    } catch (saveError) {
      setError(saveError.message || 'No se pudo guardar el registro.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const toggleStatus = async (recycler) => {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const { error: rpcError } = await supabase.rpc('save_waste_recycler', {
        p_id: recycler.id,
        p_name: recycler.name,
        p_tax_id: recycler.tax_id,
        p_phone: recycler.phone,
        p_address: recycler.address,
        p_is_active: !recycler.is_active,
      })
      if (rpcError) setError(rpcError.message || 'No se pudo cambiar la disponibilidad.')
      else {
        setSuccess(recycler.is_active ? 'Recicladora desactivada.' : 'Recicladora activada.')
        await load()
      }
    } catch (toggleError) {
      setError(toggleError.message || 'No se pudo cambiar la disponibilidad.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return <section className="waste-page">
    <AdminWasteNavigation />
    <header className="waste-page-header"><div><span className="section-kicker">CONTROL DE RECICLAJE</span><h1>Recicladoras y gestores</h1><p>Administra los destinos disponibles para las entregas.</p></div></header>
    <form className="waste-form" onSubmit={save}>
      <h2>{form.id ? 'Editar registro' : 'Registrar recicladora o gestor'}</h2>
      <div className="waste-form-grid">
        <label>Nombre o razón social<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Identificación o RUC<input value={form.tax_id} onChange={(e) => setForm({ ...form, tax_id: e.target.value })} /></label>
      </div>
      {error && <p className="waste-message waste-error" role="alert">{error}</p>}{success && <p className="waste-message waste-success">{success}</p>}
      <div className="waste-form-actions"><button className="btn btn-primary" disabled={saving}>{saving ? 'Guardando...' : 'Guardar'}</button>
        {form.id && <button type="button" className="btn" onClick={() => setForm(emptyForm)}>Cancelar edición</button>}</div>
    </form>
    <div className="waste-table-wrap"><table className="waste-table"><thead><tr><th>Nombre</th><th>Identificación/RUC</th><th>Estado</th><th>Acciones</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.tax_id || '—'}</td><td><span className={`waste-stock-status ${row.is_active ? 'available' : 'empty'}`}>{row.is_active ? 'Activo' : 'Inactivo'}</span></td>
        <td><div className="waste-row-actions"><button type="button" className="btn" disabled={saving} onClick={() => { setForm({ ...row }); setSuccess(''); setError('') }}>Editar</button><button type="button" className="btn" disabled={saving} onClick={() => toggleStatus(row)}>{row.is_active ? 'Desactivar' : 'Activar'}</button></div></td></tr>)}</tbody>
    </table>{loading && <p className="waste-message">Cargando catálogo...</p>}</div>
  </section>
}

export function WasteDeliveries({ isAdmin, historyOnly = false }) {
  const [inventory, setInventory] = useState([])
  const [recyclers, setRecyclers] = useState([])
  const [rows, setRows] = useState([])
  const [form, setForm] = useState({ recycler: '', material: '', quantity: '', observations: '' })
  const [review, setReview] = useState(null)
  const [received, setReceived] = useState('')
  const [price, setPrice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const busy = useRef(false)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const [inventoryResult, recyclerResult, deliveriesResult] = await Promise.all([
      supabase.rpc('get_waste_inventory', { p_collection_point_id: null }),
      supabase.rpc('get_waste_recyclers'),
      supabase.rpc('get_waste_deliveries'),
    ])
    const failed = [inventoryResult, recyclerResult, deliveriesResult].find((result) => result.error)
    if (failed) { setError(failed.error.message || 'No se pudo cargar la información de entregas.') }
    setInventory(inventoryResult.data || []); setRecyclers(recyclerResult.data || []); setRows(deliveriesResult.data || [])
    setLoading(false)
  }, [])
  useEffect(() => {
    let active = true
    Promise.all([
      supabase.rpc('get_waste_inventory', { p_collection_point_id: null }),
      supabase.rpc('get_waste_recyclers'),
      supabase.rpc('get_waste_deliveries'),
    ]).then(([inventoryResult, recyclerResult, deliveriesResult]) => {
      if (!active) return
      const failed = [inventoryResult, recyclerResult, deliveriesResult].find((result) => result.error)
      if (failed) setError(failed.error.message || 'No se pudo cargar la información de entregas.')
      setInventory(inventoryResult.data || []); setRecyclers(recyclerResult.data || []); setRows(deliveriesResult.data || [])
      setLoading(false)
    })
    return () => { active = false }
  }, [])

  const materialOptions = useMemo(() => {
    const available = inventory.filter((item) => Number(item.quantity_available) > 0)
    return [...new Map(available.map((item) => [String(item.material_id), item])).values()]
  }, [inventory])
  const selectedMaterial = materialOptions.find((item) => String(item.material_id) === form.material)
  const submit = async (event) => {
    event.preventDefault()
    if (busy.current) return
    busy.current = true
    setSaving(true); setError(''); setSuccess('')
    try {
      const { error: rpcError } = await supabase.rpc('create_waste_delivery', {
        p_recycler_id: Number(form.recycler), p_material_id: Number(form.material),
        p_quantity: Number(form.quantity), p_delivery_date: fechaActualLocal(),
        p_observations: form.observations.trim() || null,
      })
      if (rpcError) setError(rpcError.message || 'No se pudo registrar la entrega.')
      else { setSuccess('Entrega registrada y pendiente de revisión.'); setForm({ ...form, quantity: '', observations: '' }); await load() }
    } catch (submitError) {
      setError(submitError.message || 'No se pudo registrar la entrega.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  const reviewDelivery = async (action) => {
    if (!review || busy.current) return
    busy.current = true
    setSaving(true); setError('')
    try {
      const { error: rpcError } = await supabase.rpc('review_waste_delivery', {
        p_delivery_id: review.id, p_action: action,
        p_quantity_received: action === 'confirmar' ? Number(received) : null,
        p_price_per_kg: action === 'confirmar' && price !== '' ? Number(price) : null,
      })
      if (rpcError) setError(rpcError.message || 'No se pudo revisar la entrega.')
      else { setSuccess(action === 'confirmar' ? 'Entrega confirmada; el inventario se actualizó.' : 'Entrega rechazada.'); setReview(null); setReceived(''); setPrice(''); await load() }
    } catch (reviewError) {
      setError(reviewError.message || 'No se pudo revisar la entrega.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  const statusText = { pendiente: 'Pendiente', completada: 'Completada', rechazada: 'Rechazada' }

  return <section className="waste-page">
    {isAdmin && <AdminWasteNavigation />}
    <header className="waste-page-header"><div><span className="section-kicker">CONTROL DE RECICLAJE</span><h1>{historyOnly ? 'Historial de entregas' : 'Entregas de materiales'}</h1>
      <p>{isAdmin ? 'Revisa las entregas de todos los puntos de acopio.' : 'Registra y consulta las entregas de tu punto de acopio.'}</p></div></header>
    {!isAdmin && !historyOnly && <form className="waste-form" onSubmit={submit}>
      <h2>Registrar entrega</h2><div className="waste-form-grid">
        <label>Recicladora o gestor<select required value={form.recycler} onChange={(e) => setForm({ ...form, recycler: e.target.value })}><option value="">Seleccionar</option>{recyclers.filter((item) => item.is_active).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Material<select required value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })}><option value="">Seleccionar</option>{materialOptions.map((item) => <option key={item.material_id} value={item.material_id}>{item.material_name} ({Number(item.quantity_available).toFixed(2)} {item.unit})</option>)}</select></label>
        <label>Cantidad de salida ({selectedMaterial?.unit || 'unidad'})<input required type="number" min="0.001" step="0.001" max={selectedMaterial?.quantity_available} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
        <label className="waste-wide">Observaciones (opcional)<textarea rows="2" value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} /></label>
      </div>{error && <p className="waste-message waste-error" role="alert">{error}</p>}{success && <p className="waste-message waste-success">{success}</p>}
      <button className="btn btn-primary" disabled={saving || !materialOptions.length}>{saving ? 'Registrando...' : 'Registrar entrega'}</button>
    </form>}
    {(isAdmin || historyOnly) && error && <p className="waste-message waste-error" role="alert">{error}</p>}{success && (isAdmin || historyOnly) && <p className="waste-message waste-success">{success}</p>}
    {loading ? <p className="waste-message">Cargando entregas...</p> : rows.length === 0 ? <p className="waste-message">No hay entregas registradas.</p> :
      <div className="waste-table-wrap"><table className="waste-table"><thead><tr><th>Fecha</th>{isAdmin && <th>Punto</th>}<th>Recicladora</th><th>Material</th><th>Salida</th><th>Recibido</th><th>Estado</th>{isAdmin && <th>Acciones</th>}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}><td>{row.delivery_date}</td>{isAdmin && <td>{row.point_name}</td>}<td>{row.recycler_name}</td><td>{row.material_name}</td><td>{Number(row.quantity_sent).toFixed(2)} {row.unit}</td><td>{row.quantity_received == null ? '—' : `${Number(row.quantity_received).toFixed(2)} ${row.unit}`}</td><td><span className={`waste-stock-status ${row.status}`}>{statusText[row.status] || row.status}</span></td>
          {isAdmin && <td>{row.status === 'pendiente' ? <div className="waste-row-actions"><button className="btn btn-primary" type="button" onClick={() => { setReview(row); setReceived(String(row.quantity_sent)); setPrice('') }}>Revisar</button></div> : row.status === 'completada' ? `S/ ${Number(row.amount_received).toFixed(2)}` : '—'}</td>}</tr>)}</tbody>
      </table></div>}
    {review && <div className="waste-modal-backdrop" role="presentation"><div className="waste-modal" role="dialog" aria-modal="true" aria-labelledby="waste-review-title">
      <h2 id="waste-review-title">Revisar entrega #{review.id}</h2><p>{review.point_name}: {review.material_name} — {Number(review.quantity_sent).toFixed(2)} {review.unit} enviados.</p>
      <label>Peso recibido ({review.unit})<input type="number" min="0" step="0.001" value={received} onChange={(e) => setReceived(e.target.value)} /></label>
      {review.unit?.toLowerCase() === 'kg' && <label>Precio por kg (opcional; vacío para recepción gratuita)<input type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>}
      {error && <p className="waste-message waste-error" role="alert">{error}</p>}
      <div className="waste-form-actions"><button className="btn btn-primary" type="button" disabled={saving || received === ''} onClick={() => reviewDelivery('confirmar')}>Confirmar entrega</button>
        <button className="btn" type="button" disabled={saving} onClick={() => reviewDelivery('rechazar')}>Rechazar</button>
        <button className="btn" type="button" disabled={saving} onClick={() => { setReview(null); setError('') }}>Cerrar</button></div>
    </div></div>}
  </section>
}
