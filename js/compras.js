const STORAGE_COMPRAS_KEY = 'icps_compras_gastos_v1';
const STORAGE_COMPRAS_SEEDED_KEY = 'icps_compras_gastos_seeded_v1';
const STORAGE_PROVEEDORES_KEY = 'icps_proveedores_v1';

const COMPRAS_INICIALES_SEED = [
  {
    id: 'seed-fc-1041',
    codigo_proyecto: 'PRO-001-2026',
    numero_factura: '1041',
    fecha_factura: '2026-12-03',
    periodo_cierre: '2026-12',
    proveedor_nombre: 'Distribuidora Eléctrica Sur',
    proveedor_rut: '76.412.890-3',
    categoria: 'Transformadores y Equipos',
    detalle_producto: 'Transformador trifásico 45 kVA MT/BT',
    cantidad: 1,
    monto_neto: 3450000,
    iva: 655500,
    monto_total: 4105500,
    factura_atrasada: false,
    observaciones: 'Compra directa para poda y empalme sector Huife Pucon.'
  },
  {
    id: 'seed-fc-1042',
    codigo_proyecto: 'PRO-001-2026',
    numero_factura: '1042',
    fecha_factura: '2026-11-26',
    periodo_cierre: '2026-12',
    proveedor_nombre: 'Ferretería Industrial Temuco',
    proveedor_rut: '77.891.234-K',
    categoria: 'Pernos y Ferretería',
    detalle_producto: 'Pernos ojo galvanizados 5/8" x 250 mm y golillas',
    cantidad: 120,
    monto_neto: 288000,
    iva: 54720,
    monto_total: 342720,
    factura_atrasada: true,
    observaciones: 'Factura entregada atrasada en diciembre correspondiente a encargo de noviembre.'
  },
  {
    id: 'seed-fc-1043',
    codigo_proyecto: 'PRO-002-2026',
    numero_factura: '8834',
    fecha_factura: '2026-12-05',
    periodo_cierre: '2026-12',
    proveedor_nombre: 'Cables y Cobre del Pacífico',
    proveedor_rut: '76.109.542-1',
    categoria: 'Cobre y Conductores',
    detalle_producto: 'Cable de cobre desnudo temple duro 35 mm2 (rollo)',
    cantidad: 3,
    monto_neto: 1260000,
    iva: 239400,
    monto_total: 1499400,
    factura_atrasada: false,
    observaciones: 'Para puesta a tierra y líneas BT de obra.'
  }
];

let comprasCache = [];
let proyectosActivosCache = [];
let proveedoresCache = [];
let tablaSupabaseComprasDisponible = null;

iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
renderizarNavEscritorio('compras.html');

function formatearCLPCompra(monto) {
  return `$${Math.round(Number(monto || 0)).toLocaleString('es-CL')}`;
}

function formatearFechaCLCompra(isoDate) {
  if (!isoDate) return '—';
  const partes = String(isoDate).slice(0, 10).split('-');
  if (partes.length !== 3) return String(isoDate);
  return `${partes[2]}-${partes[1]}-${partes[0]}`;
}

function normalizarCompraFila(row) {
  const fecha = row.fecha_factura || row.fecha || '';
  const periodo = row.periodo_cierre || row.periodo || String(fecha).slice(0, 7) || '2026-12';
  const neto = Number(row.monto_neto ?? row.neto ?? 0);
  const iva = Number(row.iva ?? Math.round(neto * 0.19));
  const total = Number(row.monto_total ?? row.total ?? neto + iva);

  return {
    ...row,
    id: row.id ?? row.uuid ?? `row-${Math.random().toString(36).slice(2, 8)}`,
    codigo_proyecto: row.codigo_proyecto || row.proyecto || '',
    numero_factura: row.numero_factura || row.nro_factura || row.factura || '',
    fecha_factura: fecha,
    periodo_cierre: periodo,
    proveedor_nombre: row.proveedor_nombre || row.proveedor || '',
    proveedor_rut: row.proveedor_rut || row.rut_proveedor || '',
    categoria: row.categoria || 'Materiales Eléctricos',
    detalle_producto: row.detalle_producto || row.producto || row.detalle || '',
    cantidad: Number(row.cantidad ?? 1),
    monto_neto: neto,
    iva,
    monto_total: total,
    factura_atrasada: Boolean(row.factura_atrasada ?? row.atrasada ?? false),
    observaciones: row.observaciones || ''
  };
}

function leerComprasLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_COMPRAS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) {}

  if (!localStorage.getItem(STORAGE_COMPRAS_SEEDED_KEY)) {
    const inicial = COMPRAS_INICIALES_SEED.map((c) => ({ ...c }));
    guardarComprasLocal(inicial);
    localStorage.setItem(STORAGE_COMPRAS_SEEDED_KEY, '1');
    return inicial;
  }
  return [];
}

function guardarComprasLocal(lista) {
  try {
    localStorage.setItem(STORAGE_COMPRAS_KEY, JSON.stringify(lista));
  } catch (_) {}
}

function leerProveedoresLocal() {
  const mapa = new Map();
  try {
    const raw = localStorage.getItem(STORAGE_PROVEEDORES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        arr.forEach((p) => {
          const nombre = String(p.nombre || '').trim();
          const rut = String(p.rut || '').trim().toUpperCase();
          if (nombre) mapa.set(`${nombre.toLowerCase()}|${rut}`, { nombre, rut });
        });
      }
    }
  } catch (_) {}

  COMPRAS_INICIALES_SEED.forEach((c) => {
    const nombre = String(c.proveedor_nombre || '').trim();
    const rut = String(c.proveedor_rut || '').trim().toUpperCase();
    if (nombre) mapa.set(`${nombre.toLowerCase()}|${rut}`, { nombre, rut });
  });

  comprasCache.forEach((c) => {
    const nombre = String(c.proveedor_nombre || '').trim();
    const rut = String(c.proveedor_rut || '').trim().toUpperCase();
    if (nombre) mapa.set(`${nombre.toLowerCase()}|${rut}`, { nombre, rut });
  });

  return Array.from(mapa.values());
}

async function registrarProveedor(nombre, rut) {
  const nom = String(nombre || '').trim();
  const r = String(rut || '').trim().toUpperCase();
  if (!nom) return;

  const actual = leerProveedoresLocal();
  const existe = actual.some((p) => p.nombre.toLowerCase() === nom.toLowerCase() && (p.rut || '') === r);
  if (!existe) {
    actual.push({ nombre: nom, rut: r });
    try {
      localStorage.setItem(STORAGE_PROVEEDORES_KEY, JSON.stringify(actual));
    } catch (_) {}
  }
  proveedoresCache = actual;

  if (db) {
    try {
      await db.from('proveedores').upsert({ nombre: nom, rut: r || null }, { onConflict: 'rut' });
    } catch (_) {}
  }
}

async function cargarProyectosActivos() {
  if (!db) return;
  const { data, error } = await db
    .from('proyectos')
    .select('codigo_proyecto, nombre_proyecto, estado')
    .order('codigo_proyecto', { ascending: true });

  if (!error && Array.isArray(data)) {
    proyectosActivosCache = data.filter((p) => (p.estado || 'Activo') !== 'Cerrado');
  }
}

function sincronizarNombreProyectoSeleccionado() {
  const inputCod = document.getElementById('compra-proyecto');
  const lblNom = document.getElementById('compra-proyecto-nombre');
  if (!inputCod || !lblNom) return;
  const cod = inputCod.value.trim().toUpperCase();
  const match = proyectosActivosCache.find((p) => String(p.codigo_proyecto || '').toUpperCase() === cod);
  lblNom.textContent = match ? `${match.codigo_proyecto} · ${match.nombre_proyecto}` : '';
}

function renderizarSugerenciasProyecto() {
  const input = document.getElementById('compra-proyecto');
  const box = document.getElementById('sugerencias-proyecto');
  if (!input || !box) return;

  const q = input.value.trim().toLowerCase();
  const matches = proyectosActivosCache.filter((p) => {
    if (!q) return true;
    return (
      String(p.codigo_proyecto || '').toLowerCase().includes(q) ||
      String(p.nombre_proyecto || '').toLowerCase().includes(q)
    );
  });

  if (!matches.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = matches.map((p) => `
    <button type="button" data-cod="${escaparHtml(p.codigo_proyecto)}"
      class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
      <span class="font-mono font-bold text-icps-cyan shrink-0">${escaparHtml(p.codigo_proyecto)}</span>
      <span class="text-gray-200 truncate">${escaparHtml(p.nombre_proyecto)}</span>
    </button>
  `).join('');

  box.querySelectorAll('button[data-cod]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-cod') || '';
      sincronizarNombreProyectoSeleccionado();
      box.classList.add('hidden');
    });
  });

  box.classList.remove('hidden');
}

function renderizarSugerenciasProveedor() {
  const inputProv = document.getElementById('compra-proveedor');
  const inputRut = document.getElementById('compra-rut-prov');
  const box = document.getElementById('sugerencias-proveedor');
  if (!inputProv || !box) return;

  const lista = leerProveedoresLocal();
  const qProv = inputProv.value.trim().toLowerCase();
  const qRut = (inputRut?.value || '').trim().toLowerCase();

  const matches = lista.filter((p) => {
    if (!qProv && !qRut) return true;
    const matchNom = qProv ? p.nombre.toLowerCase().includes(qProv) : true;
    const matchRut = qRut ? (p.rut || '').toLowerCase().includes(qRut) : true;
    return matchNom && matchRut;
  });

  if (!matches.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = matches.map((p, idx) => `
    <button type="button" data-prov-idx="${idx}"
      class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
      <span class="font-semibold text-white truncate">${escaparHtml(p.nombre)}</span>
      <span class="font-mono text-[11px] text-amber-300 shrink-0">${escaparHtml(p.rut || 'Sin RUT')}</span>
    </button>
  `).join('');

  box.querySelectorAll('button[data-prov-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-prov-idx'));
      const sel = matches[idx];
      if (sel) {
        inputProv.value = sel.nombre;
        if (inputRut && sel.rut) inputRut.value = sel.rut;
      }
      box.classList.add('hidden');
    });
  });

  box.classList.remove('hidden');
}

function recalcularMontosDesdeNeto() {
  const neto = Math.max(0, Math.round(Number(document.getElementById('compra-neto')?.value || 0)));
  const iva = Math.round(neto * 0.19);
  const total = neto + iva;
  document.getElementById('compra-iva').value = String(iva);
  document.getElementById('compra-total').value = String(total);
}

function abrirModalCompra(compra = null) {
  const modal = document.getElementById('modal-compra');
  const errEl = document.getElementById('modal-compra-error');
  if (!modal) return;
  errEl.classList.add('hidden');
  document.getElementById('sugerencias-proyecto')?.classList.add('hidden');
  document.getElementById('sugerencias-proveedor')?.classList.add('hidden');

  if (compra) {
    document.getElementById('compra-id').value = compra.id;
    document.getElementById('compra-proyecto').value = compra.codigo_proyecto || '';
    document.getElementById('compra-numero').value = compra.numero_factura || '';
    document.getElementById('compra-periodo').value = compra.periodo_cierre || '2026-12';
    document.getElementById('compra-fecha').value = compra.fecha_factura ? String(compra.fecha_factura).slice(0, 10) : '2026-12-07';
    document.getElementById('compra-proveedor').value = compra.proveedor_nombre || '';
    document.getElementById('compra-rut-prov').value = compra.proveedor_rut || '';
    document.getElementById('compra-categoria').value = compra.categoria || 'Materiales Eléctricos';
    document.getElementById('compra-detalle').value = compra.detalle_producto || '';
    document.getElementById('compra-cantidad').value = Number(compra.cantidad || 1);
    document.getElementById('compra-neto').value = Number(compra.monto_neto || 0);
    document.getElementById('compra-iva').value = Number(compra.iva || 0);
    document.getElementById('compra-total').value = Number(compra.monto_total || 0);
    document.getElementById('compra-atrasada').checked = Boolean(compra.factura_atrasada);
    document.getElementById('compra-obs').value = compra.observaciones || '';
    document.getElementById('modal-compra-titulo').textContent = `Modificar Factura N° ${compra.numero_factura || ''}`;
    document.getElementById('btn-guardar-modal-compra').textContent = 'Guardar Cambios';
  } else {
    document.getElementById('compra-id').value = '';
    document.getElementById('compra-proyecto').value = '';
    document.getElementById('compra-numero').value = '';
    document.getElementById('compra-periodo').value = '2026-12';
    document.getElementById('compra-fecha').value = '2026-12-07';
    document.getElementById('compra-proveedor').value = '';
    document.getElementById('compra-rut-prov').value = '';
    document.getElementById('compra-categoria').value = 'Materiales Eléctricos';
    document.getElementById('compra-detalle').value = '';
    document.getElementById('compra-cantidad').value = '1';
    document.getElementById('compra-neto').value = '';
    document.getElementById('compra-iva').value = '0';
    document.getElementById('compra-total').value = '0';
    document.getElementById('compra-atrasada').checked = false;
    document.getElementById('compra-obs').value = '';
    document.getElementById('modal-compra-titulo').textContent = 'Nueva Compra / Factura';
    document.getElementById('btn-guardar-modal-compra').textContent = 'Guardar Factura';
  }

  sincronizarNombreProyectoSeleccionado();
  modal.classList.remove('hidden');
  document.getElementById('compra-proyecto').focus();
}

function cerrarModalCompra() {
  const modal = document.getElementById('modal-compra');
  if (modal) modal.classList.add('hidden');
  document.getElementById('sugerencias-proyecto')?.classList.add('hidden');
  document.getElementById('sugerencias-proveedor')?.classList.add('hidden');
}

async function eliminarCompra(idCompra, numFactura = '') {
  const etiqueta = numFactura ? `la factura N° ${numFactura}` : 'esta factura';
  const confirmado = confirm(`¿Seguro que deseas eliminar ${etiqueta}? Esta acción no se puede deshacer.`);
  if (!confirmado) return;

  if (db && tablaSupabaseComprasDisponible === true && !String(idCompra).startsWith('local-') && !String(idCompra).startsWith('seed-') && !String(idCompra).startsWith('row-')) {
    const { error } = await db
      .from('compras_gastos')
      .delete()
      .eq('id', idCompra);

    if (error) {
      alert(`Error al eliminar factura: ${error.message}`);
      return;
    }
    await cargarCompras();
    return;
  }

  comprasCache = comprasCache.filter((c) => String(c.id) !== String(idCompra));
  guardarComprasLocal(comprasCache);
  renderizarCompras();
}

function obtenerComprasFiltradas() {
  const mesFiltro = (document.getElementById('filtro-compras-mes')?.value || '').trim();
  const textoFiltro = (document.getElementById('filtro-compras-texto')?.value || '').trim().toLowerCase();

  return comprasCache.filter((c) => {
    const periodo = String(c.periodo_cierre || c.fecha_factura || '').slice(0, 7);
    if (mesFiltro && periodo !== mesFiltro) return false;
    if (!textoFiltro) return true;
    return (
      String(c.codigo_proyecto || '').toLowerCase().includes(textoFiltro) ||
      String(c.numero_factura || '').toLowerCase().includes(textoFiltro) ||
      String(c.proveedor_nombre || '').toLowerCase().includes(textoFiltro) ||
      String(c.proveedor_rut || '').toLowerCase().includes(textoFiltro) ||
      String(c.categoria || '').toLowerCase().includes(textoFiltro) ||
      String(c.detalle_producto || '').toLowerCase().includes(textoFiltro)
    );
  });
}

function renderizarCompras() {
  const lista = obtenerComprasFiltradas();
  const tbody = document.getElementById('tabla-compras');
  const mesFiltro = (document.getElementById('filtro-compras-mes')?.value || '').trim();

  const totalNeto = lista.reduce((acc, c) => acc + Number(c.monto_neto || 0), 0);
  const totalConIva = lista.reduce((acc, c) => acc + Number(c.monto_total || 0), 0);
  const atrasadas = lista.filter((c) => Boolean(c.factura_atrasada)).length;

  document.getElementById('kpi-compras-cant').textContent = String(lista.length);
  document.getElementById('kpi-compras-periodo-lbl').textContent = mesFiltro ? `Cierre ${mesFiltro}` : 'Todos los meses';
  document.getElementById('kpi-compras-neto').textContent = formatearCLPCompra(totalNeto);
  document.getElementById('kpi-compras-total').textContent = formatearCLPCompra(totalConIva);
  document.getElementById('kpi-compras-atrasadas').textContent = String(atrasadas);

  if (!tbody) return;

  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-gray-400">No hay facturas para el filtro seleccionado.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map((c) => {
    const badgeAtrasada = c.factura_atrasada
      ? '<span class="ml-1.5 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">ATRASADA</span>'
      : '';

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pr-3 whitespace-nowrap">
          <div class="font-mono font-bold text-icps-cyan">Fact. ${escaparHtml(c.numero_factura)} ${badgeAtrasada}</div>
          <div class="font-mono text-[11px] text-gray-400 mt-0.5">Emisión: ${escaparHtml(formatearFechaCLCompra(c.fecha_factura))}</div>
        </td>
        <td class="py-3 px-3 whitespace-nowrap">
          <div class="font-mono font-bold text-white">${escaparHtml(c.codigo_proyecto)}</div>
          <div class="font-mono text-[11px] text-gray-400">Cierre: ${escaparHtml(c.periodo_cierre || '—')}</div>
        </td>
        <td class="py-3 px-3">
          <div class="font-bold text-white">${escaparHtml(c.proveedor_nombre)}</div>
          ${c.proveedor_rut ? `<div class="font-mono text-[11px] text-gray-400">${escaparHtml(c.proveedor_rut)}</div>` : ''}
        </td>
        <td class="py-3 px-3">
          <div class="font-semibold text-gray-100">${escaparHtml(c.detalle_producto)} <span class="text-icps-cyan font-mono">(${escaparHtml(c.cantidad)} un.)</span></div>
          <div class="text-[11px] text-gray-400">${escaparHtml(c.categoria || 'Materiales Eléctricos')}</div>
          ${c.observaciones ? `<p class="text-[11px] text-gray-400 mt-0.5">${escaparHtml(c.observaciones)}</p>` : ''}
        </td>
        <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">${formatearCLPCompra(c.monto_neto)}</td>
        <td class="py-3 px-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${formatearCLPCompra(c.monto_total)}</td>
        <td class="py-3 pl-3 text-right whitespace-nowrap">
          <button type="button" data-editar-compra-id="${escaparHtml(c.id)}"
            class="btn-editar-compra px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 text-[11px] font-semibold">
            Modificar
          </button>
          <button type="button" data-eliminar-compra-id="${escaparHtml(c.id)}" data-eliminar-compra-num="${escaparHtml(c.numero_factura || '')}"
            class="btn-eliminar-compra ml-1.5 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-editar-compra').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-editar-compra-id');
      const found = comprasCache.find((x) => String(x.id) === String(id));
      if (found) abrirModalCompra(found);
    });
  });

  tbody.querySelectorAll('.btn-eliminar-compra').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-eliminar-compra-id');
      const num = btn.getAttribute('data-eliminar-compra-num') || '';
      eliminarCompra(id, num);
    });
  });
}

async function cargarCompras() {
  if (db) {
    const { data, error } = await db
      .from('compras_gastos')
      .select('*');

    console.log('[Compras] Supabase data:', data, 'error:', error);

    if (!error && Array.isArray(data)) {
      tablaSupabaseComprasDisponible = true;
      comprasCache = data.map(normalizarCompraFila);
      guardarComprasLocal(comprasCache);
      proveedoresCache = leerProveedoresLocal();
      renderizarCompras();
      return;
    }

    if (error) {
      console.error('[Compras] Error consultando compras_gastos:', error.message, error);
      tablaSupabaseComprasDisponible = false;
    }
  }

  comprasCache = leerComprasLocal().map(normalizarCompraFila);
  proveedoresCache = leerProveedoresLocal();
  renderizarCompras();
}

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  cerrarSesionUsuario();
  window.location.href = 'index.html';
});

document.getElementById('btn-abrir-modal-compra')?.addEventListener('click', () => abrirModalCompra(null));
document.getElementById('btn-cerrar-modal-compra')?.addEventListener('click', cerrarModalCompra);
document.getElementById('btn-cancelar-modal-compra')?.addEventListener('click', cerrarModalCompra);
document.getElementById('filtro-compras-mes')?.addEventListener('change', renderizarCompras);
document.getElementById('filtro-compras-texto')?.addEventListener('input', renderizarCompras);
document.getElementById('compra-neto')?.addEventListener('input', recalcularMontosDesdeNeto);

document.getElementById('compra-proyecto')?.addEventListener('input', () => {
  sincronizarNombreProyectoSeleccionado();
  renderizarSugerenciasProyecto();
});
document.getElementById('compra-proyecto')?.addEventListener('focus', renderizarSugerenciasProyecto);

document.getElementById('compra-proveedor')?.addEventListener('input', renderizarSugerenciasProveedor);
document.getElementById('compra-proveedor')?.addEventListener('focus', renderizarSugerenciasProveedor);
document.getElementById('compra-rut-prov')?.addEventListener('input', renderizarSugerenciasProveedor);

document.addEventListener('click', (e) => {
  if (!e.target.closest('#compra-proyecto') && !e.target.closest('#sugerencias-proyecto')) {
    document.getElementById('sugerencias-proyecto')?.classList.add('hidden');
  }
  if (!e.target.closest('#compra-proveedor') && !e.target.closest('#compra-rut-prov') && !e.target.closest('#sugerencias-proveedor')) {
    document.getElementById('sugerencias-proveedor')?.classList.add('hidden');
  }
});

document.getElementById('form-modal-compra')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-compra-error');
  const btn = document.getElementById('btn-guardar-modal-compra');
  errEl.classList.add('hidden');

  const idEdicion = document.getElementById('compra-id').value.trim();
  const codigoProyecto = document.getElementById('compra-proyecto').value.trim().toUpperCase();
  const numeroFactura = document.getElementById('compra-numero').value.trim();
  const periodoCierre = document.getElementById('compra-periodo').value.trim();
  const fechaFactura = document.getElementById('compra-fecha').value;
  const proveedorNombre = document.getElementById('compra-proveedor').value.trim();
  const proveedorRut = document.getElementById('compra-rut-prov').value.trim().toUpperCase() || null;
  const categoria = document.getElementById('compra-categoria').value;
  const detalleProducto = document.getElementById('compra-detalle').value.trim();
  const cantidad = Number(document.getElementById('compra-cantidad').value);
  const montoNeto = Math.round(Number(document.getElementById('compra-neto').value));
  const ivaInput = document.getElementById('compra-iva').value.trim();
  const totalInput = document.getElementById('compra-total').value.trim();
  const iva = ivaInput !== '' ? Math.round(Number(ivaInput)) : Math.round(montoNeto * 0.19);
  const montoTotal = totalInput !== '' ? Math.round(Number(totalInput)) : montoNeto + iva;
  const facturaAtrasada = document.getElementById('compra-atrasada').checked;
  const observaciones = document.getElementById('compra-obs').value.trim() || null;

  if (!codigoProyecto || !numeroFactura || !periodoCierre || !fechaFactura || !proveedorNombre || !detalleProducto) {
    errEl.textContent = 'Completa proyecto, N° factura, mes de cierre, fecha, proveedor y producto/detalle.';
    errEl.classList.remove('hidden');
    return;
  }

  if (!Number.isFinite(cantidad) || cantidad <= 0 || !Number.isFinite(montoNeto) || montoNeto < 0) {
    errEl.textContent = 'Verifica la cantidad y el monto neto de la factura.';
    errEl.classList.remove('hidden');
    return;
  }

  const payload = {
    codigo_proyecto: codigoProyecto,
    numero_factura: numeroFactura,
    fecha_factura: fechaFactura,
    periodo_cierre: periodoCierre,
    proveedor_nombre: proveedorNombre,
    proveedor_rut: proveedorRut,
    categoria,
    detalle_producto: detalleProducto,
    cantidad,
    monto_neto: montoNeto,
    iva: Number.isFinite(iva) && iva >= 0 ? iva : Math.round(montoNeto * 0.19),
    monto_total: Number.isFinite(montoTotal) && montoTotal >= 0 ? montoTotal : montoNeto + (Number.isFinite(iva) ? iva : Math.round(montoNeto * 0.19)),
    factura_atrasada: facturaAtrasada,
    observaciones
  };

  await registrarProveedor(proveedorNombre, proveedorRut);

  if (db && tablaSupabaseComprasDisponible === true && !idEdicion.startsWith('local-') && !idEdicion.startsWith('seed-') && !idEdicion.startsWith('row-')) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';

    const res = idEdicion
      ? await db.from('compras_gastos').update(payload).eq('id', idEdicion).select().single()
      : await db.from('compras_gastos').insert(payload).select().single();

    btn.disabled = false;
    btn.textContent = idEdicion ? 'Guardar Cambios' : 'Guardar Factura';

    if (res.error) {
      errEl.textContent = `Error al guardar: ${res.error.message}`;
      errEl.classList.remove('hidden');
      return;
    }

    cerrarModalCompra();
    await cargarCompras();
    return;
  }

  if (idEdicion) {
    comprasCache = comprasCache.map((c) => (String(c.id) === String(idEdicion) ? { ...c, ...payload } : c));
  } else {
    comprasCache.unshift({ id: `local-${Date.now()}`, ...payload });
  }
  guardarComprasLocal(comprasCache);
  cerrarModalCompra();
  renderizarCompras();
});

const sesionActiva = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
if (!sesionActiva || !sesionActiva.rut || sesionActiva.acceso_escritorio === false || !tienePermisoEscritorio('compras')) {
  document.getElementById('bloque-sin-permiso')?.classList.remove('hidden');
} else {
  document.getElementById('bloque-compras')?.classList.remove('hidden');
  cargarProyectosActivos();
  cargarCompras();
}