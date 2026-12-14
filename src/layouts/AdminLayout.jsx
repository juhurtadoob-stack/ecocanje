import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

function AdminLayout({ children }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [mostrarMenuCatalogo, setMostrarMenuCatalogo] = useState(false)
  const catalogoRef = useRef(null)
  const catalogoActivo = pathname === '/admin/productos' || pathname === '/admin/categorias'

  useEffect(() => {
    const manejarClickFuera = (event) => {
      if (catalogoRef.current && !catalogoRef.current.contains(event.target)) {
        setMostrarMenuCatalogo(false)
      }
    }

    document.addEventListener('mousedown', manejarClickFuera)
    return () => document.removeEventListener('mousedown', manejarClickFuera)
  }, [])

  const alternarMenuCatalogo = (event) => {
    event.preventDefault()
    setMostrarMenuCatalogo((estadoActual) => !estadoActual)
  }

  const cerrarMenuCatalogo = () => setMostrarMenuCatalogo(false)

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' })

    if (error) {
      console.error('Error al cerrar sesión:', error)
      return
    }

    navigate('/login')
  }

  return (
    <div className="admin-layout">

      <header className="admin-navbar">

        <div className="container admin-navbar-content">

          <NavLink
            to="/admin"
            className="admin-navbar-logo"
          >
            <img
              src="/logo-ecocanje.png"
              alt="EcoCanje"
              className="admin-navbar-logo-image"
            />
          </NavLink>


          <nav className="admin-navbar-links">

            <NavLink
              to="/admin"
              end
            >
              Inicio
            </NavLink>

            <NavLink to="/admin/usuarios">
              Usuarios
            </NavLink>

            <div className="user-navbar-dropdown admin-navbar-dropdown" ref={catalogoRef}>
              <button
                type="button"
                className={`user-navbar-dropdown-trigger admin-navbar-dropdown-trigger${catalogoActivo || mostrarMenuCatalogo ? ' user-navbar-dropdown-trigger-active' : ''}`}
                onClick={alternarMenuCatalogo}
                aria-expanded={mostrarMenuCatalogo}
                aria-haspopup="true"
              >
                Catálogo
              </button>

              {mostrarMenuCatalogo && (
                <div className="user-navbar-dropdown-menu user-navbar-dropdown-menu-open">
                  <NavLink to="/admin/productos" className="user-navbar-dropdown-item" onClick={cerrarMenuCatalogo}>
                    Productos
                  </NavLink>
                  <NavLink to="/admin/categorias" className="user-navbar-dropdown-item" onClick={cerrarMenuCatalogo}>
                    Categorías
                  </NavLink>
                </div>
              )}
            </div>

            <NavLink to="/admin/beneficios">
              Beneficios
            </NavLink>

            <NavLink to="/admin/materiales">
              Materiales
            </NavLink>

            <NavLink to="/admin/puntos-acopio">
              Puntos de acopio
            </NavLink>

            <NavLink to="/admin/pedidos">
              Pedidos
            </NavLink>

            <NavLink to="/admin/reciclajes">
              Reciclajes
            </NavLink>

            <NavLink to="/admin/finanzas">
              Finanzas
            </NavLink>

          </nav>


          <div className="admin-navbar-account">

            <button
              type="button"
              className="admin-logout"
              onClick={handleLogout}
            >
              Cerrar sesión
            </button>

          </div>

        </div>

      </header>


      <main>
        {children}
      </main>

    </div>
  )
}

export default AdminLayout
