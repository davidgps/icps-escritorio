const MODULOS_ESCRITORIO_ICPS = [
  { href: 'gerencia.html', label: 'Resumen para Gerencia', permiso: 'proyectos' },
  { href: 'proyectos.html', label: 'Proyectos y Obras', permiso: 'proyectos' },
  { href: 'trabajadores.html', label: 'Trabajadores', permiso: 'trabajadores' },
  { href: 'compras.html', label: 'Compras y Gastos', permiso: 'compras' },
  { href: 'vehiculos.html', label: 'Vehículos y Flota', permiso: 'flota' },
  { href: 'terreno_bitacora.html', label: 'Bitácoras', permiso: 'bitacoras' },
  { href: 'combustible.html', label: 'Combustible', permiso: 'combustible' },
  { href: 'caja-chica.html', label: 'Caja Chica', permiso: 'caja_chica' },
  { href: 'cierres.html', label: 'Cierres Mensuales', permiso: 'cierres' },
  { href: 'informe.html', label: 'Informe', permiso: 'informe' }
];

function normalizarPermisosUsuario(sesion) {
  if (!sesion) return [];
  if (String(sesion.rol || '').toLowerCase() === 'administrador') {
    return MODULOS_ESCRITORIO_ICPS.map((m) => m.permiso);
  }
  const raw = sesion.permisos;
  if (Array.isArray(raw)) {
    return raw.map((p) => String(p).trim().toLowerCase());
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((p) => String(p).trim().toLowerCase());
    } catch (_) {
      return raw.split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
    }
  }
  return [];
}

function tienePermisoEscritorio(permisoRequerido) {
  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  if (!sesion || !sesion.rut) return false;
  if (sesion.acceso_escritorio === false) return false;
  if (String(sesion.rol || '').toLowerCase() === 'administrador') return true;
  const lista = normalizarPermisosUsuario(sesion);
  return lista.includes(String(permisoRequerido || '').trim().toLowerCase());
}

function renderizarNavEscritorio(archivoActivo = 'gerencia.html') {
  const nav = document.getElementById('desktop-nav');
  const cont = document.getElementById('desktop-nav-links');
  if (!nav || !cont) return;

  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  if (!sesion || !sesion.rut || sesion.acceso_escritorio === false) {
    nav.classList.add('hidden');
    cont.innerHTML = '';
    return;
  }

  const permisos = normalizarPermisosUsuario(sesion);
  const esAdmin = String(sesion.rol || '').toLowerCase() === 'administrador';

  const visibles = MODULOS_ESCRITORIO_ICPS.filter((mod) => {
    if (esAdmin) return true;
    return permisos.includes(mod.permiso);
  });

  nav.classList.remove('hidden');
  cont.className = 'flex flex-wrap items-center gap-1.5 text-xs font-semibold';
  cont.innerHTML = visibles.map((mod) => {
    const activa = archivoActivo.toLowerCase() === mod.href.toLowerCase();
    const clases = activa
      ? 'px-3 py-1.5 rounded-lg bg-icps-cyan/20 text-icps-cyan border border-icps-cyan/40 whitespace-nowrap'
      : 'px-3 py-1.5 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800/80 whitespace-nowrap transition';
    return `<a href="${mod.href}" class="${clases}">${escaparHtml(mod.label)}</a>`;
  }).join('');
}