iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');

const TABLA_COMPRAS_PRINCIPAL = 'compras_gastos';
const TABLAS_COMPRAS_RESPALDO_LECTURA = [
  'compras_gastos',
  'facturas_compras',
  'ordenes_compra',
  'gastos_proyecto'
];
const TABLA_PROVEEDORES = 'proveedores';

let comprasRegistros = [];
let comprasProyectos = [];
let comprasProveedores = [];
let compraEditandoId = null;

function compEsc(v) {
  if (typeof escaparHtml === 'function') return escaparHtml(v ?? '');
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function compFormatearCLP(n) {
  const num = Number(n || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function compNormalizarCodigo(c) {
  return String(c || '').trim().toUpperCase().replace(/\s+/g, '');
}

function compLimpiarRut(r) {
  const clean = String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 2) return String(r || '').trim().toUpperCase();
  return `${clean.slice(0, -1)}-${clean.slice(-1)}`;
}

function compHoyISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function compPeriodoActual() {
  return compHoyISO().slice(0, 7);
}

function compFormatearFecha(iso) {
  if (!iso) return '—';
  const str = String(iso).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return str;
}

function compMostrarErrorModal(msg) {
  const el = document.getElementById('modal-compra-error');
  if (!el) return;
  if (!msg) {
    el.textContent = '';
    el.classList.add('hidden');
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function compMostrarEstadoTabla(msg, esError = false) {
  const tbody = document.getElementById('tabla-compras');
  if (!tbody) return;
  const color = esError ? 'text-red-400' : 'text-gray-400';
  tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs ${color}">${compEsc(msg)}</td></tr>`;
}

function compVerificarPermisoCompras() {
  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  const bloqueSinPermiso = document.getElementById('bloque-sin-permiso');
  const bloqueCompras = document.getElementById('bloque-compras');

  if (!sesion || !sesion.rut || sesion.acceso_escritorio === false) {
    bloqueCompras?.classList.add('hidden');
    bloqueSinPermiso?.classList.remove('hidden');
    return false;
  }

  bloqueSinPermiso?.classList.add('hidden');
  bloqueCompras?.classList.remove('hidden');
  document.getElementById('desktop-nav')?.classList.remove('hidden');
  if (typeof renderizarNavEscritorio === 'function') {
    renderizarNavEscritorio('compras.html');
  }
  return true;
}

function compNormalizarFila(r) {
  const codigo = compNormalizarCodigo(
    r.codigo_proyecto ?? r.proyecto_codigo ?? r.codigo ?? r.obra ?? 'GENERAL'
  );
  const fechaStr = String(r.fecha || r.fecha_factura || r.fecha_documento || r.created_at || compHoyISO()).slice(0, 10);
  const periodoStr = String(r.mes_cierre || r.periodo || fechaStr.slice(0, 7) || compPeriodoActual()).slice(0, 7);

  const netoRaw = r.monto_neto ?? r.neto;
  const ivaRaw = r.monto_iva ?? r.iva;
  const totalRaw = r.monto_total ?? r.total ?? r.monto ?? r.valor;

  let neto = netoRaw !== undefined && netoRaw !== null && netoRaw !== '' ? Number(netoRaw) : NaN;
  let total = totalRaw !== undefined && totalRaw !== null && totalRaw !== '' ? Number(totalRaw) : NaN;
  let iva = ivaRaw !== undefined && ivaRaw !== null && ivaRaw !== '' ? Number(ivaRaw) : NaN;

  if (!Number.isFinite(neto) && Number.isFinite(total)) {
    neto = Math.round(total / 1.19);
  }
  if (!Number.isFinite(neto)) neto = 0;

  if (!Number.isFinite(iva)) {
    iva = Number.isFinite(total) ? Math.max(0, Math.round(total - neto)) : Math.round(neto * 0.19);
  }
  if (!Number.isFinite(total)) {
    total = Math.round(neto + iva);
  }

  const proyObj = comprasProyectos.find((p) => compNormalizarCodigo(p.codigo_proyecto) === codigo);

  return {
    id: r.id,
    codigo_proyecto: codigo || 'GENERAL',
    nombre_proyecto: String(r.nombre_proyecto || r.proyecto_nombre || proyObj?.nombre_proyecto || '').trim(),
    numero_factura: String(r.numero_factura || r.numero_documento || r.nro_documento || r.folio || '').trim(),
    periodo: periodoStr,
    fecha: fechaStr,
    proveedor: String(r.proveedor_nombre || r.proveedor || r.razon_social || '').trim(),
    rut_proveedor: compLimpiarRut(r.proveedor_rut || r.rut_proveedor || r.rut || ''),
    categoria: String(r.categoria || r.tipo_gasto || r.rubro || 'Materiales Eléctricos').trim(),
    detalle: String(r.producto_detalle || r.detalle || r.glosa || r.descripcion || '').trim(),
    cantidad: Number(r.cantidad || 1) || 1,
    neto: Math.round(neto),
    iva: Math.round(iva),
    total: Math.round(total),
    atrasada: Boolean(r.factura_atrasada ?? r.atrasada ?? false),
    observaciones: String(r.observaciones || r.observacion || '').trim(),
    estado: String(r.estado || 'Imputado').trim()
  };
}

async function compCargarDatos() {
  if (!compVerificarPermisoCompras()) return;

  if (!db) {
    compMostrarEstadoTabla('No hay conexión inicializada con Supabase.', true);
    return;
  }

  compMostrarEstadoTabla('Cargando facturas y compras desde Supabase...', false);

  try {
    const resProy = await db.from('proyectos').select('*');
    comprasProyectos = !resProy.error && Array.isArray(resProy.data) ? resProy.data : [];

    const resProv = await db.from(TABLA_PROVEEDORES).select('*');
    comprasProveedores = !resProv.error && Array.isArray(resProv.data) ? resProv.data : [];

    let dataCompras = null;
    let ultimoError = null;

    for (const tabla of TABLAS_COMPRAS_RESPALDO_LECTURA) {
      const res = await db.from(tabla).select('*');
      if (!res.error && Array.isArray(res.data)) {
        dataCompras = res.data;
        ultimoError = null;
        break;
      }
      if (res.error) {
        ultimoError = `${tabla}: ${res.error.message}`;
      }
    }

    if (!Array.isArray(dataCompras)) {
      comprasRegistros = [];
      compMostrarEstadoTabla(
        `No se pudo leer la tabla de compras en Supabase${ultimoError ? ` (${ultimoError})` : ''}.`,
        true
      );
      compRenderizar();
      return;
    }

    comprasRegistros = dataCompras
      .map(compNormalizarFila)
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    compRenderizar();
  } catch (err) {
    comprasRegistros = [];
    compMostrarEstadoTabla(`Error al consultar Supabase: ${err?.message || String(err)}`, true);
    compRenderizar();
  }
}

function compObtenerFiltradas() {
  const mesSel = (document.getElementById('filtro-compras-mes')?.value || '').trim();
  const texto = (document.getElementById('filtro-compras-texto')?.value || '').trim().toLowerCase();

  return comprasRegistros.filter((c) => {
    if (String(c.estado || '').toLowerCase() === 'anulado') return false;
    if (mesSel && String(c.periodo || c.fecha.slice(0, 7)) !== mesSel) return false;
    if (texto) {
      const hay = [
        c.codigo_proyecto,
        c.nombre_proyecto,
        c.numero_factura,
        c.periodo,
        c.fecha,
        c.proveedor,
        c.rut_proveedor,
        c.categoria,
        c.detalle,
        c.observaciones
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(texto)) return false;
    }
    return true;
  });
}

function compRenderizarKPIs(filtradas) {
  const mesSel = (document.getElementById('filtro-compras-mes')?.value || '').trim();
  const cant = filtradas.length;
  const sumaNeto = filtradas.reduce((acc, c) => acc + Number(c.neto || 0), 0);
  const sumaTotal = filtradas.reduce((acc, c) => acc + Number(c.total || 0), 0);
  const cantAtrasadas = filtradas.filter((c) => Boolean(c.atrasada)).length;

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setTxt('kpi-compras-cant', String(cant));
  setTxt('kpi-compras-periodo-lbl', mesSel ? `Período ${mesSel}` : 'Todos los meses');
  setTxt('kpi-compras-neto', compFormatearCLP(sumaNeto));
  setTxt('kpi-compras-total', compFormatearCLP(sumaTotal));
  setTxt('kpi-compras-atrasadas', String(cantAtrasadas));
}

function compRenderizar() {
  const filtradas = compObtenerFiltradas();
  compRenderizarKPIs(filtradas);

  const tbody = document.getElementById('tabla-compras');
  if (!tbody) return;

  if (!filtradas.length) {
    const mesSel = (document.getElementById('filtro-compras-mes')?.value || '').trim();
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-8 text-center text-xs text-gray-400">
          ${
            comprasRegistros.length
              ? `No hay facturas para ${mesSel ? `el período ${mesSel}` : 'el filtro actual'}. Cambia el selector de mes a "Todos los meses" o limpia la búsqueda.`
              : 'No hay facturas registradas en Supabase todavía. Usa "+ Nueva Compra / Factura" para crear una.'
          }
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtradas.map((c) => {
    const badgeAtrasada = c.atrasada
      ? '<span class="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">Atrasada</span>'
      : '';

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pr-3 whitespace-nowrap">
          <div class="font-mono font-bold text-white">
            ${c.numero_factura ? `Fact. #${compEsc(c.numero_factura)}` : 'Sin N° Factura'}
            ${badgeAtrasada}
          </div>
          <div class="font-mono text-[11px] text-gray-400 mt-0.5">${compEsc(compFormatearFecha(c.fecha))}</div>
        </td>
        <td class="py-3 px-3 whitespace-nowrap">
          <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            ${compEsc(c.codigo_proyecto)}
          </span>
          <div class="font-mono text-[10px] text-gray-400 mt-1">Cierre: ${compEsc(c.periodo)}</div>
          ${c.nombre_proyecto ? `<div class="text-[10px] text-gray-400 max-w-[180px] truncate">${compEsc(c.nombre_proyecto)}</div>` : ''}
        </td>
        <td class="py-3 px-3">
          <div class="font-bold text-gray-100">${compEsc(c.proveedor || 'Sin proveedor')}</div>
          ${c.rut_proveedor ? `<div class="font-mono text-[10px] text-gray-400">${compEsc(c.rut_proveedor)}</div>` : ''}
        </td>
        <td class="py-3 px-3">
          <div class="font-semibold text-amber-300 text-[11px]">${compEsc(c.categoria)}</div>
          <div class="text-gray-200 mt-0.5">${compEsc(c.detalle || '—')}</div>
          ${c.cantidad && c.cantidad !== 1 ? `<div class="font-mono text-[10px] text-gray-400 mt-0.5">Cant: ${compEsc(c.cantidad)}</div>` : ''}
          ${c.observaciones ? `<div class="text-[10px] text-gray-400 mt-0.5">${compEsc(c.observaciones)}</div>` : ''}
        </td>
        <td class="py-3 px-3 text-right font-mono text-gray-300 whitespace-nowrap">
          ${compFormatearCLP(c.neto)}
        </td>
        <td class="py-3 px-3 text-right font-mono font-extrabold text-amber-300 whitespace-nowrap">
          ${compFormatearCLP(c.total)}
        </td>
        <td class="py-3 pl-3 text-right whitespace-nowrap space-x-1">
          <button type="button" data-edit-compra="${compEsc(c.id)}"
            class="btn-editar-compra px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-[11px] font-semibold text-gray-200 border border-gray-700">
            Modificar
          </button>
          <button type="button" data-del-compra="${compEsc(c.id)}"
            class="btn-eliminar-compra px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-semibold text-red-300 border border-red-500/40">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  compEnlazarFilas();
}

function compActualizarNombreProyectoEnModal() {
  const inputCod = document.getElementById('compra-proyecto');
  const lblNom = document.getElementById('compra-proyecto-nombre');
  if (!inputCod || !lblNom) return;

  const cod = compNormalizarCodigo(inputCod.value);
  if (!cod) {
    lblNom.textContent = '';
    return;
  }
  if (cod === 'GENERAL') {
    lblNom.textContent = 'Gasto General / Sin Obra específica';
    return;
  }
  const match = comprasProyectos.find((p) => compNormalizarCodigo(p.codigo_proyecto) === cod);
  lblNom.textContent = match?.nombre_proyecto ? `Obra: ${match.nombre_proyecto}` : 'Código digitado manualmente';
}

function compMostrarSugerenciasProyecto() {
  const input = document.getElementById('compra-proyecto');
  const box = document.getElementById('sugerencias-proyecto');
  if (!input || !box) return;

  const q = String(input.value || '').trim().toLowerCase();
  const coincidencias = comprasProyectos.filter((p) => {
    if (!q) return true;
    return (
      String(p.codigo_proyecto || '').toLowerCase().includes(q) ||
      String(p.nombre_proyecto || '').toLowerCase().includes(q)
    );
  }).slice(0, 8);

  if (!coincidencias.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = coincidencias.map((p) => {
    const cod = compNormalizarCodigo(p.codigo_proyecto);
    const nom = String(p.nombre_proyecto || '').trim();
    return `
      <button type="button" data-proy-cod="${compEsc(cod)}"
        class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
        <span class="font-mono font-bold text-icps-cyan">${compEsc(cod)}</span>
        <span class="text-gray-300 truncate">${compEsc(nom)}</span>
      </button>
    `;
  }).join('');

  box.querySelectorAll('button[data-proy-cod]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-proy-cod') || '';
      box.classList.add('hidden');
      compActualizarNombreProyectoEnModal();
    });
  });

  box.classList.remove('hidden');
}

function compMostrarSugerenciasProveedor() {
  const input = document.getElementById('compra-proveedor');
  const box = document.getElementById('sugerencias-proveedor');
  if (!input || !box) return;

  const q = String(input.value || '').trim().toLowerCase();
  const mapa = new Map();

  comprasProveedores.forEach((pr) => {
    const nom = String(pr.razon_social || pr.nombre || pr.proveedor_nombre || '').trim();
    if (nom) mapa.set(nom.toLowerCase(), { nombre: nom, rut: compLimpiarRut(pr.rut || '') });
  });
  comprasRegistros.forEach((c) => {
    if (c.proveedor && !mapa.has(c.proveedor.toLowerCase())) {
      mapa.set(c.proveedor.toLowerCase(), { nombre: c.proveedor, rut: c.rut_proveedor });
    }
  });

  const lista = Array.from(mapa.values())
    .filter((x) => !q || x.nombre.toLowerCase().includes(q) || x.rut.toLowerCase().includes(q))
    .slice(0, 8);

  if (!lista.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = lista.map((item) => `
    <button type="button" data-prov-nom="${compEsc(item.nombre)}" data-prov-rut="${compEsc(item.rut)}"
      class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
      <span class="font-semibold text-white truncate">${compEsc(item.nombre)}</span>
      ${item.rut ? `<span class="font-mono text-[10px] text-gray-400 shrink-0">${compEsc(item.rut)}</span>` : ''}
    </button>
  `).join('');

  box.querySelectorAll('button[data-prov-nom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-prov-nom') || '';
      const rutInput = document.getElementById('compra-rut-prov');
      const rutSug = btn.getAttribute('data-prov-rut') || '';
      if (rutInput && rutSug) rutInput.value = rutSug;
      box.classList.add('hidden');
    });
  });

  box.classList.remove('hidden');
}

function compCalcularDesdeNeto() {
  const netoEl = document.getElementById('compra-neto');
  const ivaEl = document.getElementById('compra-iva');
  const totEl = document.getElementById('compra-total');
  if (!netoEl || !ivaEl || !totEl) return;

  const rawNeto = String(netoEl.value || '').trim();
  if (rawNeto === '') {
    ivaEl.value = '';
    totEl.value = '';
    return;
  }
  const neto = Math.max(0, Math.round(Number(rawNeto) || 0));
  const iva = Math.round(neto * 0.19);
  ivaEl.value = String(iva);
  totEl.value = String(neto + iva);
}

function compCalcularDesdeTotal() {
  const netoEl = document.getElementById('compra-neto');
  const ivaEl = document.getElementById('compra-iva');
  const totEl = document.getElementById('compra-total');
  if (!netoEl || !ivaEl || !totEl) return;

  const rawTot = String(totEl.value || '').trim();
  if (rawTot === '') return;
  const total = Math.max(0, Math.round(Number(rawTot) || 0));
  const neto = Math.round(total / 1.19);
  const iva = Math.max(0, total - neto);
  netoEl.value = String(neto);
  ivaEl.value = String(iva);
}

function compAbrirModal(compra = null) {
  compMostrarErrorModal('');
  document.getElementById('sugerencias-proyecto')?.classList.add('hidden');
  document.getElementById('sugerencias-proveedor')?.classList.add('hidden');

  const modal = document.getElementById('modal-compra');
  const titulo = document.getElementById('modal-compra-titulo');
  if (!modal) return;

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  };
  const setChk = (id, b) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(b);
  };

  if (compra) {
    compraEditandoId = compra.id;
    if (titulo) titulo.textContent = `Modificar Factura ${compra.numero_factura ? `#${compra.numero_factura}` : ''}`;
    setVal('compra-id', compra.id);
    setVal('compra-proyecto', compra.codigo_proyecto);
    setVal('compra-numero', compra.numero_factura);
    setVal('compra-periodo', compra.periodo || compPeriodoActual());
    setVal('compra-fecha', compra.fecha || compHoyISO());
    setVal('compra-proveedor', compra.proveedor);
    setVal('compra-rut-prov', compra.rut_proveedor);
    setVal('compra-categoria', compra.categoria || 'Materiales Eléctricos');
    setVal('compra-detalle', compra.detalle);
    setVal('compra-cantidad', compra.cantidad || 1);
    setVal('compra-neto', compra.neto);
    setVal('compra-iva', compra.iva);
    setVal('compra-total', compra.total);
    setChk('compra-atrasada', compra.atrasada);
    setVal('compra-obs', compra.observaciones);
  } else {
    compraEditandoId = null;
    if (titulo) titulo.textContent = 'Nueva Compra / Factura';
    const filtroMes = (document.getElementById('filtro-compras-mes')?.value || '').trim();
    setVal('compra-id', '');
    setVal('compra-proyecto', '');
    setVal('compra-numero', '');
    setVal('compra-periodo', filtroMes || compPeriodoActual());
    setVal('compra-fecha', compHoyISO());
    setVal('compra-proveedor', '');
    setVal('compra-rut-prov', '');
    setVal('compra-categoria', 'Materiales Eléctricos');
    setVal('compra-detalle', '');
    setVal('compra-cantidad', '1');
    setVal('compra-neto', '');
    setVal('compra-iva', '');
    setVal('compra-total', '');
    setChk('compra-atrasada', false);
    setVal('compra-obs', '');
  }

  compActualizarNombreProyectoEnModal();
  modal.classList.remove('hidden');
  document.getElementById('compra-proyecto')?.focus();
}

function compCerrarModal() {
  document.getElementById('modal-compra')?.classList.add('hidden');
  document.getElementById('sugerencias-proyecto')?.classList.add('hidden');
  document.getElementById('sugerencias-proveedor')?.classList.add('hidden');
  compraEditandoId = null;
  compMostrarErrorModal('');
}

async function compGuardarProveedorSiNoExiste(nombre, rut) {
  if (!db || !nombre) return;
  const existe = comprasProveedores.some(
    (p) => String(p.razon_social || p.nombre || p.proveedor_nombre || '').trim().toLowerCase() === nombre.toLowerCase()
  );
  if (existe) return;

  try {
    const res = await db.from(TABLA_PROVEEDORES).insert({
      razon_social: nombre,
      rut: rut || null
    }).select().single();
    if (!res.error && res.data) {
      comprasProveedores.push(res.data);
    }
  } catch (_) {}
}

document.getElementById('form-modal-compra')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  compMostrarErrorModal('');

  if (!db) {
    compMostrarErrorModal('No hay conexión inicializada con Supabase.');
    return;
  }

  const codigo_proyecto = compNormalizarCodigo(document.getElementById('compra-proyecto')?.value || '');
  const numero_factura = (document.getElementById('compra-numero')?.value || '').trim();
  const periodo = (document.getElementById('compra-periodo')?.value || compPeriodoActual()).trim();
  const fecha = (document.getElementById('compra-fecha')?.value || compHoyISO()).trim();
  const proveedor = (document.getElementById('compra-proveedor')?.value || '').trim();
  const rut_proveedor = compLimpiarRut(document.getElementById('compra-rut-prov')?.value || '');
  const categoria = (document.getElementById('compra-categoria')?.value || 'Materiales Eléctricos').trim();
  const detalle = (document.getElementById('compra-detalle')?.value || '').trim();
  const cantidad = Number(document.getElementById('compra-cantidad')?.value || 1);

  const rawNeto = String(document.getElementById('compra-neto')?.value || '').trim();
  const rawIva = String(document.getElementById('compra-iva')?.value || '').trim();
  const rawTotal = String(document.getElementById('compra-total')?.value || '').trim();

  let neto = rawNeto !== '' ? Math.max(0, Math.round(Number(rawNeto) || 0)) : NaN;
  let total = rawTotal !== '' ? Math.max(0, Math.round(Number(rawTotal) || 0)) : NaN;
  let iva = rawIva !== '' ? Math.max(0, Math.round(Number(rawIva) || 0)) : NaN;

  if (!Number.isFinite(neto) && Number.isFinite(total)) {
    neto = Math.round(total / 1.19);
  }
  if (!Number.isFinite(neto)) neto = 0;
  if (!Number.isFinite(iva)) iva = Math.round(neto * 0.19);
  if (!Number.isFinite(total)) total = Math.round(neto + iva);

  const atrasada = Boolean(document.getElementById('compra-atrasada')?.checked);
  const observaciones = (document.getElementById('compra-obs')?.value || '').trim();

  if (!codigo_proyecto) {
    compMostrarErrorModal('Ingresa o selecciona un Código de Proyecto.');
    return;
  }
  if (!numero_factura) {
    compMostrarErrorModal('Ingresa el N° de Factura.');
    return;
  }
  if (!proveedor) {
    compMostrarErrorModal('Ingresa el nombre del proveedor.');
    return;
  }
  if (!detalle) {
    compMostrarErrorModal('Ingresa el producto o ítem comprado.');
    return;
  }
  if (!Number.isFinite(cantidad) || cantidad <= 0) {
    compMostrarErrorModal('Ingresa una cantidad válida mayor a 0.');
    return;
  }
  if (neto <= 0 && total <= 0) {
    compMostrarErrorModal('Ingresa el Monto Neto ($) o Total Factura ($).');
    return;
  }

  const proyObj = comprasProyectos.find((p) => compNormalizarCodigo(p.codigo_proyecto) === codigo_proyecto);
  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;

  const payload = {
    codigo_proyecto,
    nombre_proyecto: proyObj?.nombre_proyecto || (codigo_proyecto === 'GENERAL' ? 'Gasto General' : codigo_proyecto),
    numero_factura,
    numero_documento: numero_factura,
    periodo,
    mes_cierre: periodo,
    fecha,
    fecha_factura: fecha,
    proveedor_nombre: proveedor,
    proveedor,
    proveedor_rut: rut_proveedor || null,
    rut_proveedor: rut_proveedor || null,
    categoria,
    producto_detalle: detalle,
    detalle,
    glosa: detalle,
    cantidad,
    monto_neto: neto,
    neto,
    monto_iva: iva,
    iva,
    monto_total: total,
    total,
    monto: total,
    factura_atrasada: atrasada,
    atrasada,
    observaciones: observaciones || null,
    estado: 'Imputado',
    creado_por: sesion?.nombre_completo || sesion?.rut || 'Escritorio'
  };

  const btnGuardar = document.getElementById('btn-guardar-modal-compra');
  if (btnGuardar) {
    btnGuardar.disabled = true;
    btnGuardar.textContent = 'Guardando...';
  }

  const res = compraEditandoId
    ? await db.from(TABLA_COMPRAS_PRINCIPAL).update(payload).eq('id', compraEditandoId).select().single()
    : await db.from(TABLA_COMPRAS_PRINCIPAL).insert(payload).select().single();

  if (btnGuardar) {
    btnGuardar.disabled = false;
    btnGuardar.textContent = 'Guardar Factura';
  }

  if (res.error) {
    compMostrarErrorModal(`Error al guardar en Supabase (${TABLA_COMPRAS_PRINCIPAL}): ${res.error.message}`);
    return;
  }

  await compGuardarProveedorSiNoExiste(proveedor, rut_proveedor);

  const selMes = document.getElementById('filtro-compras-mes');
  if (selMes && selMes.value && selMes.value !== periodo) {
    selMes.value = periodo;
  }

  compCerrarModal();
  await compCargarDatos();
});

function compEnlazarFilas() {
  document.querySelectorAll('.btn-editar-compra').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-compra');
      const item = comprasRegistros.find((x) => String(x.id) === String(id));
      if (item) compAbrirModal(item);
    });
  });

  document.querySelectorAll('.btn-eliminar-compra').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-compra');
      const item = comprasRegistros.find((x) => String(x.id) === String(id));
      const label = item?.numero_factura ? `la factura #${item.numero_factura}` : 'este registro';
      if (!confirm(`¿Eliminar ${label} de ${item?.proveedor || 'compras'}?`)) return;

      const { error } = await db.from(TABLA_COMPRAS_PRINCIPAL).delete().eq('id', id);
      if (error) {
        alert(`Error al eliminar en Supabase: ${error.message}`);
        return;
      }
      await compCargarDatos();
    });
  });
}

document.getElementById('btn-abrir-modal-compra')?.addEventListener('click', () => compAbrirModal(null));
document.getElementById('btn-cerrar-modal-compra')?.addEventListener('click', compCerrarModal);
document.getElementById('btn-cancelar-modal-compra')?.addEventListener('click', compCerrarModal);

document.getElementById('compra-proyecto')?.addEventListener('input', () => {
  compActualizarNombreProyectoEnModal();
  compMostrarSugerenciasProyecto();
});
document.getElementById('compra-proyecto')?.addEventListener('focus', compMostrarSugerenciasProyecto);

document.getElementById('compra-proveedor')?.addEventListener('input', compMostrarSugerenciasProveedor);
document.getElementById('compra-proveedor')?.addEventListener('focus', compMostrarSugerenciasProveedor);

document.addEventListener('click', (e) => {
  if (!e.target.closest('#compra-proyecto') && !e.target.closest('#sugerencias-proyecto')) {
    document.getElementById('sugerencias-proyecto')?.classList.add('hidden');
  }
  if (!e.target.closest('#compra-proveedor') && !e.target.closest('#sugerencias-proveedor')) {
    document.getElementById('sugerencias-proveedor')?.classList.add('hidden');
  }
});

document.getElementById('compra-neto')?.addEventListener('input', compCalcularDesdeNeto);
document.getElementById('compra-total')?.addEventListener('input', compCalcularDesdeTotal);

document.getElementById('filtro-compras-mes')?.addEventListener('change', compRenderizar);
document.getElementById('filtro-compras-texto')?.addEventListener('input', compRenderizar);

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  window.location.replace('index.html');
});

compCargarDatos();