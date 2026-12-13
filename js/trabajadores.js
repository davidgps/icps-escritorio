let trabajadoresCache = [];

iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
renderizarNavEscritorio('trabajadores.html');

function calcularDvTrab(cuerpoNumerico) {
  const limpio = String(cuerpoNumerico || '').replace(/\D/g, '');
  if (!limpio) return '';
  let suma = 0;
  let mult = 2;
  for (let i = limpio.length - 1; i >= 0; i -= 1) {
    suma += Number(limpio[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

function validarRutTrab(rutTexto) {
  const limpio = String(rutTexto || '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (limpio.length < 2) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo) || Number(cuerpo) <= 0) return false;
  return calcularDvTrab(cuerpo) === dv;
}

function normalizarRutTrab(rutTexto) {
  const limpio = String(rutTexto || '').replace(/[^0-9kK]/g, '').toUpperCase();
  return limpio.replace(/^(\d+)([0-9K])$/, '$1-$2');
}

function formatearPesosTrab(monto) {
  return `$${Math.round(Number(monto || 0)).toLocaleString('es-CL')}`;
}

function parsearPermisosTrab(raw) {
  if (Array.isArray(raw)) return raw.map((x) => String(x));
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const p = JSON.parse(raw);
      if (Array.isArray(p)) return p.map((x) => String(x));
    } catch (_) {
      return raw.split(',').map((x) => x.trim()).filter(Boolean);
    }
  }
  return [];
}

function abrirModalTrabajador(trab = null) {
  const modal = document.getElementById('modal-trabajador');
  const errEl = document.getElementById('modal-trab-error');
  if (!modal) return;
  errEl.classList.add('hidden');

  const checkboxes = modal.querySelectorAll('input[name="permiso"]');
  checkboxes.forEach((cb) => { cb.checked = false; });

  if (trab) {
    document.getElementById('trab-id').value = trab.id;
    document.getElementById('trab-rut').value = trab.rut || '';
    document.getElementById('trab-nombre').value = trab.nombre_completo || '';
    document.getElementById('trab-cargo').value = trab.cargo || '';
    document.getElementById('trab-sueldo').value = Number(trab.sueldo_imponible || 0);
    document.getElementById('trab-pin').value = trab.pin_acceso || '';
    document.getElementById('trab-rol').value = trab.rol || 'Sin Acceso';
    document.getElementById('trab-acceso-escritorio').checked = Boolean(trab.acceso_escritorio);
    document.getElementById('trab-acceso-movil').checked = Boolean(trab.acceso_movil);
    document.getElementById('trab-activo').checked = trab.activo !== false;

    const perms = parsearPermisosTrab(trab.permisos);
    checkboxes.forEach((cb) => {
      cb.checked = perms.includes(cb.value);
    });

    document.getElementById('modal-trab-titulo').textContent = `Modificar Trabajador (${trab.rut || ''})`;
    document.getElementById('btn-guardar-modal-trab').textContent = 'Guardar Cambios';
  } else {
    document.getElementById('trab-id').value = '';
    document.getElementById('trab-rut').value = '';
    document.getElementById('trab-nombre').value = '';
    document.getElementById('trab-cargo').value = '';
    document.getElementById('trab-sueldo').value = '0';
    document.getElementById('trab-pin').value = '';
    document.getElementById('trab-rol').value = 'Sin Acceso';
    document.getElementById('trab-acceso-escritorio').checked = false;
    document.getElementById('trab-acceso-movil').checked = false;
    document.getElementById('trab-activo').checked = true;
    document.getElementById('modal-trab-titulo').textContent = 'Nuevo Trabajador';
    document.getElementById('btn-guardar-modal-trab').textContent = 'Guardar Trabajador';
  }

  modal.classList.remove('hidden');
  document.getElementById('trab-rut').focus();
}

function cerrarModalTrabajador() {
  const modal = document.getElementById('modal-trabajador');
  if (modal) modal.classList.add('hidden');
}

async function eliminarTrabajador(idTrab, nombreOrRut = '') {
  if (!db) {
    alert('No se pudo conectar con Supabase.');
    return;
  }

  const etiqueta = nombreOrRut ? `a ${nombreOrRut}` : 'a este trabajador';
  const confirmado = confirm(`¿Seguro que deseas eliminar ${etiqueta} de la nómina? Esta acción no se puede deshacer.`);
  if (!confirmado) return;

  const { error } = await db
    .from('trabajadores')
    .delete()
    .eq('id', idTrab);

  if (error) {
    alert(`Error al eliminar trabajador: ${error.message}`);
    return;
  }

  await cargarTrabajadores();
}

function renderizarTablaTrabajadores() {
  const filtro = (document.getElementById('filtro-trabajadores')?.value || '').trim().toLowerCase();
  const tbody = document.getElementById('tabla-trabajadores');
  if (!tbody) return;

  const lista = trabajadoresCache.filter((t) => {
    if (!filtro) return true;
    return (
      String(t.rut || '').toLowerCase().includes(filtro) ||
      String(t.nombre_completo || '').toLowerCase().includes(filtro) ||
      String(t.cargo || '').toLowerCase().includes(filtro) ||
      String(t.rol || '').toLowerCase().includes(filtro)
    );
  });

  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-gray-400">No hay trabajadores que coincidan con el filtro.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map((t) => {
    const perms = parsearPermisosTrab(t.permisos);
    const canalBadges = [];
    if (t.acceso_escritorio) {
      canalBadges.push('<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-icps-cyan/15 text-icps-cyan border border-icps-cyan/30">Escritorio</span>');
    }
    if (t.acceso_movil) {
      canalBadges.push('<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">Móvil</span>');
    }
    if (!canalBadges.length) {
      canalBadges.push('<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-800 text-gray-400 border border-gray-700">Sin Acceso</span>');
    }

    const estadoBadge = t.activo !== false
      ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-icps-green/15 text-icps-green border border-icps-green/30">Activo</span>'
      : '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950/60 text-red-300 border border-red-800/60">Inactivo</span>';

    const etiquetaEliminar = `${t.nombre_completo || ''} (${t.rut || ''})`.trim();

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pr-3 font-mono font-bold text-icps-cyan whitespace-nowrap">${escaparHtml(t.rut)}</td>
        <td class="py-3 px-3">
          <div class="font-bold text-white">${escaparHtml(t.nombre_completo)}</div>
          <div class="text-[11px] text-gray-400">${escaparHtml(t.cargo || '')} · <span class="text-gray-300">${escaparHtml(t.rol || 'Sin Acceso')}</span></div>
        </td>
        <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">${formatearPesosTrab(t.sueldo_imponible)}</td>
        <td class="py-3 px-3"><div class="flex flex-wrap gap-1">${canalBadges.join('')}</div></td>
        <td class="py-3 px-3 text-[11px] text-gray-300">${perms.length ? escaparHtml(perms.join(', ')) : '<span class="text-gray-500">Ninguno</span>'}</td>
        <td class="py-3 px-3 text-center whitespace-nowrap">${estadoBadge}</td>
        <td class="py-3 pl-3 text-right whitespace-nowrap">
          <button type="button" data-editar-trab-id="${escaparHtml(t.id)}"
            class="btn-editar-trab px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 text-[11px] font-semibold">
            Modificar
          </button>
          <button type="button" data-eliminar-trab-id="${escaparHtml(t.id)}" data-eliminar-trab-etiqueta="${escaparHtml(etiquetaEliminar)}"
            class="btn-eliminar-trab ml-1.5 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-editar-trab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-editar-trab-id');
      const found = trabajadoresCache.find((x) => String(x.id) === String(id));
      if (found) abrirModalTrabajador(found);
    });
  });

  tbody.querySelectorAll('.btn-eliminar-trab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-eliminar-trab-id');
      const etiqueta = btn.getAttribute('data-eliminar-trab-etiqueta') || '';
      eliminarTrabajador(id, etiqueta);
    });
  });
}

async function cargarTrabajadores() {
  const tbody = document.getElementById('tabla-trabajadores');
  if (!db) {
    tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-amber-300">No se pudo conectar con Supabase.</td></tr>';
    return;
  }

  const { data, error } = await db
    .from('trabajadores')
    .select('*')
    .order('nombre_completo', { ascending: true });

  if (error) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-red-400">Error al cargar trabajadores: ${escaparHtml(error.message)}</td></tr>`;
    return;
  }

  trabajadoresCache = Array.isArray(data) ? data : [];

  const total = trabajadoresCache.length;
  const activos = trabajadoresCache.filter((t) => t.activo !== false).length;
  const escritorio = trabajadoresCache.filter((t) => t.activo !== false && t.acceso_escritorio === true).length;
  const soloMovil = trabajadoresCache.filter((t) => t.activo !== false && !t.acceso_escritorio && t.acceso_movil === true).length;
  const sinAcceso = trabajadoresCache.filter((t) => t.activo !== false && !t.acceso_escritorio && !t.acceso_movil).length;

  document.getElementById('kpi-trab-total').textContent = String(total);
  document.getElementById('kpi-trab-activos').textContent = `${activos} activo${activos === 1 ? '' : 's'}`;
  document.getElementById('kpi-trab-escritorio').textContent = String(escritorio);
  document.getElementById('kpi-trab-movil').textContent = String(soloMovil);
  document.getElementById('kpi-trab-sin-acceso').textContent = String(sinAcceso);

  renderizarTablaTrabajadores();
}

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  cerrarSesionUsuario();
  window.location.href = 'index.html';
});

document.getElementById('btn-abrir-modal-trabajador')?.addEventListener('click', () => abrirModalTrabajador(null));
document.getElementById('btn-cerrar-modal-trab')?.addEventListener('click', cerrarModalTrabajador);
document.getElementById('btn-cancelar-modal-trab')?.addEventListener('click', cerrarModalTrabajador);
document.getElementById('filtro-trabajadores')?.addEventListener('input', renderizarTablaTrabajadores);

document.getElementById('trab-rut')?.addEventListener('blur', (e) => {
  if (validarRutTrab(e.target.value) && typeof formatearRutPuntos === 'function') {
    e.target.value = formatearRutPuntos(e.target.value);
  }
});

document.getElementById('form-modal-trabajador')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-trab-error');
  const btn = document.getElementById('btn-guardar-modal-trab');
  errEl.classList.add('hidden');

  if (!db) {
    errEl.textContent = 'No se pudo conectar con Supabase.';
    errEl.classList.remove('hidden');
    return;
  }

  const idEdicion = document.getElementById('trab-id').value.trim();
  const rutRaw = document.getElementById('trab-rut').value;
  const nombre = document.getElementById('trab-nombre').value.trim();
  const cargo = document.getElementById('trab-cargo').value.trim();
  const sueldo = Number(document.getElementById('trab-sueldo').value || 0);
  const pin = document.getElementById('trab-pin').value.trim() || null;
  const rol = document.getElementById('trab-rol').value;
  const accesoEscritorio = document.getElementById('trab-acceso-escritorio').checked;
  const accesoMovil = document.getElementById('trab-acceso-movil').checked;
  const activo = document.getElementById('trab-activo').checked;

  if (!validarRutTrab(rutRaw)) {
    errEl.textContent = 'El RUT del trabajador no es válido o su dígito verificador no corresponde.';
    errEl.classList.remove('hidden');
    return;
  }

  if (!nombre || !cargo) {
    errEl.textContent = 'Completa el nombre completo y el cargo.';
    errEl.classList.remove('hidden');
    return;
  }

  if ((accesoEscritorio || accesoMovil) && !pin) {
    errEl.textContent = 'Asigna una clave / PIN si el trabajador tendrá acceso a Escritorio o App Móvil.';
    errEl.classList.remove('hidden');
    return;
  }

  const permisosSeleccionados = Array.from(
    document.querySelectorAll('#form-modal-trabajador input[name="permiso"]:checked')
  ).map((cb) => cb.value);

  btn.disabled = true;
  btn.textContent = 'Guardando...';

  const payload = {
    rut: normalizarRutTrab(rutRaw),
    nombre_completo: nombre,
    cargo,
    sueldo_imponible: Number.isFinite(sueldo) && sueldo >= 0 ? sueldo : 0,
    pin_acceso: pin,
    rol,
    acceso_escritorio: accesoEscritorio,
    acceso_movil: accesoMovil,
    permisos: permisosSeleccionados,
    activo
  };

  const res = idEdicion
    ? await db.from('trabajadores').update(payload).eq('id', idEdicion).select().single()
    : await db.from('trabajadores').insert(payload).select().single();

  btn.disabled = false;
  btn.textContent = idEdicion ? 'Guardar Cambios' : 'Guardar Trabajador';

  if (res.error) {
    errEl.textContent = `Error al guardar: ${res.error.message}`;
    errEl.classList.remove('hidden');
    return;
  }

  cerrarModalTrabajador();
  await cargarTrabajadores();
});

const sesionActiva = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
if (!sesionActiva || !sesionActiva.rut || sesionActiva.acceso_escritorio === false || !tienePermisoEscritorio('trabajadores')) {
  document.getElementById('bloque-sin-permiso')?.classList.remove('hidden');
} else {
  document.getElementById('bloque-trabajadores')?.classList.remove('hidden');
  cargarTrabajadores();
}