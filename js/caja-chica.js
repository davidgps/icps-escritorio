iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');

const TABLA_CAJAS = 'caja_chica';
const TABLA_RENDICIONES = 'rendiciones_caja_chica';
const TABLA_PROYECTOS = 'proyectos';
const TABLA_TRABAJADORES = 'trabajadores';

let ccCajas = [];
let ccRendiciones = [];
let ccProyectos = [];
let ccTrabajadores = [];

let ccCajaEditandoId = null;
let ccRendEditandoId = null;

function ccEsc(v) {
  if (typeof escaparHtml === 'function') return escaparHtml(v ?? '');
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ccFormatearCLP(n) {
  const num = Number(n || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function ccNormalizarCodigo(c) {
  return String(c || '').trim().toUpperCase().replace(/\s+/g, '');
}

function ccLimpiarRut(r) {
  const clean = String(r || '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 2) return String(r || '').trim().toUpperCase();
  return `${clean.slice(0, -1)}-${clean.slice(-1)}`;
}

function ccHoyISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function ccPeriodoActual() {
  return ccHoyISO().slice(0, 7);
}

function ccFormatearFecha(iso) {
  if (!iso) return '—';
  const str = String(iso).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return str;
}

function ccMostrarError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg) {
    el.textContent = '';
    el.classList.add('hidden');
  } else {
    el.textContent = msg;
    el.classList.remove('hidden');
  }
}

function ccMostrarEstadoTablas(msg, esError = false) {
  const cls = esError ? 'text-red-400' : 'text-gray-400';
  const tCajas = document.getElementById('tabla-cajas');
  if (tCajas) {
    tCajas.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs ${cls}">${ccEsc(msg)}</td></tr>`;
  }
  const tRend = document.getElementById('tabla-rendiciones');
  if (tRend) {
    tRend.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs ${cls}">${ccEsc(msg)}</td></tr>`;
  }
}

function ccVerificarPermiso() {
  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  const bloqueSinPermiso = document.getElementById('bloque-sin-permiso');
  const bloqueCaja = document.getElementById('bloque-caja-chica');
  const btnSalir = document.getElementById('btn-cerrar-sesion');

  if (!sesion || !sesion.rut || sesion.acceso_escritorio === false) {
    bloqueCaja?.classList.add('hidden');
    bloqueSinPermiso?.classList.remove('hidden');
    btnSalir?.classList.add('hidden');
    return false;
  }

  bloqueSinPermiso?.classList.add('hidden');
  bloqueCaja?.classList.remove('hidden');
  btnSalir?.classList.remove('hidden');
  document.getElementById('desktop-nav')?.classList.remove('hidden');
  if (typeof renderizarNavEscritorio === 'function') {
    renderizarNavEscritorio('caja-chica.html');
  }
  return true;
}

function ccNormalizarCaja(r) {
  const estadoRaw = String(r.estado || 'Vigente').trim();
  const estado = /terminad|cerrad|liquid/i.test(estadoRaw) ? 'Terminada' : 'Vigente';
  const fondo = Number(r.monto_asignado ?? r.monto_entregado ?? r.monto ?? 0) || 0;
  const reembolso = Number(r.monto_reembolso_exceso ?? r.reembolso_transferido ?? 0) || 0;

  return {
    id: String(r.id),
    codigo_proyecto: ccNormalizarCodigo(r.codigo_proyecto || 'GENERAL') || 'GENERAL',
    responsable: String(r.responsable_nombre || r.responsable || '').trim(),
    rut: ccLimpiarRut(r.responsable_rut || r.rut || ''),
    periodo: String(r.periodo_apertura || r.periodo || ccHoyISO()).slice(0, 7),
    monto_entregado: Math.round(fondo),
    reembolso_transferido: Math.round(reembolso),
    estado,
    observaciones: String(r.observaciones || '').trim(),
    fecha_termino: r.fecha_termino ? String(r.fecha_termino).slice(0, 10) : ''
  };
}

function ccNormalizarRendicion(r) {
  const codigo = ccNormalizarCodigo(r.codigo_proyecto || 'GENERAL');
  const proyObj = ccProyectos.find((p) => ccNormalizarCodigo(p.codigo_proyecto) === codigo);
  const monto = Number(r.monto ?? r.monto_total ?? 0) || 0;
  const tipoDoc = String(r.tipo_documento || 'Boleta').trim();
  const esComb = Boolean(r.origen_combustible ?? r.es_combustible ?? /combustible/i.test(tipoDoc));

  return {
    id: String(r.id),
    caja_id: String(r.caja_id || ''),
    responsable: String(r.responsable_nombre || r.responsable || '').trim(),
    codigo_proyecto: codigo || 'GENERAL',
    nombre_proyecto: String(proyObj?.nombre_proyecto || '').trim(),
    fecha: String(r.fecha_boleta || r.fecha || r.created_at || ccHoyISO()).slice(0, 10),
    periodo_cierre: String(r.periodo_cierre || r.periodo || ccHoyISO()).slice(0, 7),
    tipo_documento: tipoDoc,
    numero_documento: String(r.numero_documento || '').trim(),
    detalle: String(r.detalle_gasto || r.detalle || r.glosa || '').trim(),
    monto: Math.round(monto),
    es_combustible: esComb,
    combustible_ref: String(r.combustible_ref || '').trim()
  };
}

function ccTotalRendidoCaja(cajaId) {
  return ccRendiciones
    .filter((r) => String(r.caja_id) === String(cajaId))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);
}

async function ccCargarDatos() {
  if (!ccVerificarPermiso()) return;

  if (!db) {
    ccMostrarEstadoTablas('No hay conexión inicializada con Supabase.', true);
    return;
  }

  ccMostrarEstadoTablas('Cargando cajas chicas y rendiciones desde Supabase...', false);

  try {
    const [resProy, resTrab, resCajas, resRend] = await Promise.all([
      db.from(TABLA_PROYECTOS).select('*'),
      db.from(TABLA_TRABAJADORES).select('*'),
      db.from(TABLA_CAJAS).select('*'),
      db.from(TABLA_RENDICIONES).select('*')
    ]);

    ccProyectos = !resProy.error && Array.isArray(resProy.data) ? resProy.data : [];
    ccTrabajadores = !resTrab.error && Array.isArray(resTrab.data) ? resTrab.data : [];

    if (resCajas.error) {
      ccCajas = [];
      ccRendiciones = [];
      ccMostrarEstadoTablas(`Error al cargar ${TABLA_CAJAS} en Supabase: ${resCajas.error.message}`, true);
      ccRenderizar();
      return;
    }

    if (resRend.error) {
      ccCajas = (Array.isArray(resCajas.data) ? resCajas.data : []).map(ccNormalizarCaja);
      ccRendiciones = [];
      ccMostrarEstadoTablas(`Error al cargar ${TABLA_RENDICIONES} en Supabase: ${resRend.error.message}`, true);
      ccRenderizar();
      return;
    }

    ccCajas = (Array.isArray(resCajas.data) ? resCajas.data : [])
      .map(ccNormalizarCaja)
      .sort((a, b) => String(b.periodo || '').localeCompare(String(a.periodo || '')));

    ccRendiciones = (Array.isArray(resRend.data) ? resRend.data : [])
      .map(ccNormalizarRendicion)
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    ccRenderizar();
  } catch (err) {
    ccCajas = [];
    ccRendiciones = [];
    ccMostrarEstadoTablas(`Error al consultar Supabase: ${err?.message || String(err)}`, true);
    ccRenderizar();
  }
}

function ccRenderizarKPIs() {
  const vigentes = ccCajas.filter((c) => c.estado !== 'Terminada');
  const fondoTotal = ccCajas.reduce((acc, c) => acc + Number(c.monto_entregado || 0), 0);
  const totalRendido = ccRendiciones.reduce((acc, r) => acc + Number(r.monto || 0), 0);
  const totalReembolso = ccCajas.reduce((acc, c) => acc + Number(c.reembolso_transferido || 0), 0);
  const saldoNeto = fondoTotal + totalReembolso - totalRendido;
  const combEnCaja = ccRendiciones
    .filter((r) => Boolean(r.es_combustible))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setTxt('kpi-caja-fondo-total', ccFormatearCLP(fondoTotal));
  setTxt(
    'kpi-caja-cantidad',
    `${vigentes.length} caja${vigentes.length === 1 ? '' : 's'} vigente${vigentes.length === 1 ? '' : 's'} (${ccCajas.length} total)`
  );
  setTxt('kpi-caja-rendido', ccFormatearCLP(totalRendido));

  const saldoEl = document.getElementById('kpi-caja-saldo');
  if (saldoEl) {
    saldoEl.textContent = ccFormatearCLP(saldoNeto);
    saldoEl.className = `text-2xl font-black font-mono mt-1 ${saldoNeto < 0 ? 'text-red-400' : 'text-icps-green'}`;
  }

  setTxt('kpi-caja-comb', ccFormatearCLP(combEnCaja));
}

function ccRenderizarTablaCajas() {
  const tbody = document.getElementById('tabla-cajas');
  if (!tbody) return;

  const q = (document.getElementById('filtro-cajas')?.value || '').trim().toLowerCase();
  const filtradas = ccCajas.filter((c) => {
    if (!q) return true;
    return [c.responsable, c.rut, c.periodo, c.estado, c.observaciones]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  if (!filtradas.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-6 text-center text-xs text-gray-400">
          ${ccCajas.length ? 'No hay cajas chicas que coincidan con el filtro.' : 'No hay cajas chicas registradas en Supabase todavía. Usa "+ Nueva Caja Chica" para crear una.'}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtradas.map((c) => {
    const rendido = ccTotalRendidoCaja(c.id);
    const saldo = Number(c.monto_entregado || 0) + Number(c.reembolso_transferido || 0) - rendido;
    const terminada = c.estado === 'Terminada';

    const badgeEstado = terminada
      ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-700/70 text-gray-200 border border-gray-600">Terminada</span>'
      : '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Vigente</span>';

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pr-3">
          <div class="font-bold text-white">${ccEsc(c.responsable || 'Sin responsable')}</div>
          ${c.rut ? `<div class="font-mono text-[10px] text-gray-400">${ccEsc(c.rut)}</div>` : ''}
          ${c.observaciones ? `<div class="text-[10px] text-gray-400 mt-0.5 max-w-xs">${ccEsc(c.observaciones)}</div>` : ''}
        </td>
        <td class="py-3 px-3 whitespace-nowrap">
          <span class="font-mono text-xs font-bold text-icps-cyan">${ccEsc(c.periodo || '—')}</span>
          ${c.fecha_termino ? `<div class="font-mono text-[10px] text-gray-400 mt-0.5">Término: ${ccEsc(ccFormatearFecha(c.fecha_termino))}</div>` : ''}
        </td>
        <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">
          ${ccFormatearCLP(c.monto_entregado)}
          ${c.reembolso_transferido > 0 ? `<div class="text-[10px] text-icps-cyan">+Transf: ${ccFormatearCLP(c.reembolso_transferido)}</div>` : ''}
        </td>
        <td class="py-3 px-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">
          ${ccFormatearCLP(rendido)}
        </td>
        <td class="py-3 px-3 text-right font-mono font-bold whitespace-nowrap ${saldo < 0 ? 'text-red-400' : 'text-icps-green'}">
          ${ccFormatearCLP(saldo)}
        </td>
        <td class="py-3 px-3 text-center whitespace-nowrap">${badgeEstado}</td>
        <td class="py-3 pl-3 text-right whitespace-nowrap space-x-1">
          ${
            !terminada
              ? `<button type="button" data-termino-caja="${ccEsc(c.id)}"
                  class="btn-termino-caja px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-200 border border-amber-500/40">
                  Término Caja
                </button>`
              : ''
          }
          <button type="button" data-edit-caja="${ccEsc(c.id)}"
            class="btn-editar-caja px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-[11px] font-semibold text-gray-200 border border-gray-700">
            Editar
          </button>
          <button type="button" data-del-caja="${ccEsc(c.id)}"
            class="btn-eliminar-caja px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-semibold text-red-300 border border-red-500/40">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  ccEnlazarBotonesCajas();
}

function ccRenderizarTablaRendiciones() {
  const tbody = document.getElementById('tabla-rendiciones');
  if (!tbody) return;

  const q = (document.getElementById('filtro-rendiciones')?.value || '').trim().toLowerCase();
  const mapaCajas = new Map(ccCajas.map((c) => [String(c.id), c]));

  const filtradas = ccRendiciones.filter((r) => {
    if (!q) return true;
    const cajaObj = mapaCajas.get(String(r.caja_id));
    const resp = r.responsable || cajaObj?.responsable || '';
    return [
      r.fecha,
      resp,
      r.codigo_proyecto,
      r.nombre_proyecto,
      r.tipo_documento,
      r.numero_documento,
      r.detalle,
      r.combustible_ref
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  if (!filtradas.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-6 text-center text-xs text-gray-400">
          ${ccRendiciones.length ? 'No hay gastos que coincidan con el filtro.' : 'No hay gastos, vales o boletas registrados en Supabase todavía. Usa "+ Ingresar Gasto / Boleta".'}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtradas.map((r) => {
    const cajaObj = mapaCajas.get(String(r.caja_id));
    const resp = r.responsable || cajaObj?.responsable || 'Caja sin asignar';
    const vinculo = r.es_combustible
      ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">Combustible${r.combustible_ref ? ` · ${ccEsc(r.combustible_ref)}` : ''}</span>`
      : '<span class="text-[11px] text-gray-400">Gasto Caja</span>';

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pr-3 font-mono text-xs text-gray-300 whitespace-nowrap">${ccEsc(ccFormatearFecha(r.fecha))}</td>
        <td class="py-3 px-3 whitespace-nowrap">
          <div class="font-bold text-white">${ccEsc(resp)}</div>
          ${cajaObj?.periodo ? `<div class="font-mono text-[10px] text-gray-400">Período: ${ccEsc(cajaObj.periodo)}</div>` : ''}
        </td>
        <td class="py-3 px-3 whitespace-nowrap">
          <span class="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            ${ccEsc(r.codigo_proyecto)}
          </span>
          ${r.nombre_proyecto ? `<div class="text-[10px] text-gray-400 mt-0.5 max-w-[170px] truncate">${ccEsc(r.nombre_proyecto)}</div>` : ''}
        </td>
        <td class="py-3 px-3">
          <div class="font-bold text-gray-100">${ccEsc(r.tipo_documento)} ${r.numero_documento ? `<span class="font-mono text-icps-cyan">#${ccEsc(r.numero_documento)}</span>` : ''}</div>
          <div class="text-gray-300 mt-0.5">${ccEsc(r.detalle || '—')}</div>
        </td>
        <td class="py-3 px-3 whitespace-nowrap">${vinculo}</td>
        <td class="py-3 px-3 text-right font-mono font-extrabold text-amber-300 whitespace-nowrap">
          ${ccFormatearCLP(r.monto)}
        </td>
        <td class="py-3 pl-3 text-right whitespace-nowrap space-x-1">
          <button type="button" data-edit-rend="${ccEsc(r.id)}"
            class="btn-editar-rend px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-[11px] font-semibold text-gray-200 border border-gray-700">
            Editar
          </button>
          <button type="button" data-del-rend="${ccEsc(r.id)}"
            class="btn-eliminar-rend px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-semibold text-red-300 border border-red-500/40">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  ccEnlazarBotonesRendiciones();
}

function ccRenderizar() {
  ccRenderizarKPIs();
  ccRenderizarTablaCajas();
  ccRenderizarTablaRendiciones();
}

/* --- MODAL CAJA CHICA --- */
function ccMostrarSugerenciasTrabajador() {
  const input = document.getElementById('caja-responsable');
  const box = document.getElementById('sugerencias-caja-trabajador');
  if (!input || !box) return;

  const q = String(input.value || '').trim().toLowerCase();
  const lista = ccTrabajadores.filter((t) => {
    if (t.activo === false) return false;
    const nom = String(t.nombre_completo || t.nombre || '').toLowerCase();
    const rut = String(t.rut || '').toLowerCase();
    return !q || nom.includes(q) || rut.includes(q);
  }).slice(0, 8);

  if (!lista.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = lista.map((t) => {
    const nom = String(t.nombre_completo || t.nombre || '').trim();
    const rut = ccLimpiarRut(t.rut || '');
    const cargo = String(t.cargo || t.rol || '').trim();
    return `
      <button type="button" data-trab-nom="${ccEsc(nom)}" data-trab-rut="${ccEsc(rut)}" data-trab-cargo="${ccEsc(cargo)}"
        class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
        <span class="font-semibold text-white truncate">${ccEsc(nom)}</span>
        <span class="font-mono text-[10px] text-gray-400 shrink-0">${ccEsc(rut)}</span>
      </button>
    `;
  }).join('');

  box.querySelectorAll('button[data-trab-nom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nom = btn.getAttribute('data-trab-nom') || '';
      const rut = btn.getAttribute('data-trab-rut') || '';
      const cargo = btn.getAttribute('data-trab-cargo') || '';
      input.value = nom;
      const rutEl = document.getElementById('caja-rut');
      if (rutEl && rut) rutEl.value = rut;
      const infoEl = document.getElementById('caja-trabajador-info');
      if (infoEl) infoEl.textContent = cargo ? `${cargo} · ${rut}` : rut;
      box.classList.add('hidden');
    });
  });

  box.classList.remove('hidden');
}

function ccAbrirModalCaja(caja = null) {
  ccMostrarError('modal-caja-error', '');
  document.getElementById('sugerencias-caja-trabajador')?.classList.add('hidden');

  const modal = document.getElementById('modal-caja');
  const titulo = document.getElementById('modal-caja-titulo');
  if (!modal) return;

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  };

  if (caja) {
    ccCajaEditandoId = caja.id;
    if (titulo) titulo.textContent = `Modificar Caja Chica (${caja.responsable || 'Responsable'})`;
    setVal('caja-id', caja.id);
    setVal('caja-responsable', caja.responsable);
    setVal('caja-rut', caja.rut);
    setVal('caja-periodo', caja.periodo || ccPeriodoActual());
    setVal('caja-estado', caja.estado || 'Vigente');
    setVal('caja-monto', caja.monto_entregado);
    setVal('caja-reembolso', caja.reembolso_transferido || 0);
    setVal('caja-obs', caja.observaciones);
    setVal('caja-trabajador-info', caja.rut ? `RUT: ${caja.rut}` : '');
  } else {
    ccCajaEditandoId = null;
    if (titulo) titulo.textContent = 'Nueva Caja Chica';
    setVal('caja-id', '');
    setVal('caja-responsable', '');
    setVal('caja-rut', '');
    setVal('caja-periodo', ccPeriodoActual());
    setVal('caja-estado', 'Vigente');
    setVal('caja-monto', '');
    setVal('caja-reembolso', '0');
    setVal('caja-obs', '');
    setVal('caja-trabajador-info', '');
  }

  modal.classList.remove('hidden');
  document.getElementById('caja-responsable')?.focus();
}

function ccCerrarModalCaja() {
  document.getElementById('modal-caja')?.classList.add('hidden');
  document.getElementById('sugerencias-caja-trabajador')?.classList.add('hidden');
  ccCajaEditandoId = null;
  ccMostrarError('modal-caja-error', '');
}

document.getElementById('form-modal-caja')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  ccMostrarError('modal-caja-error', '');

  if (!db) {
    ccMostrarError('modal-caja-error', 'No hay conexión inicializada con Supabase.');
    return;
  }

  const responsable = (document.getElementById('caja-responsable')?.value || '').trim();
  const rut = ccLimpiarRut(document.getElementById('caja-rut')?.value || '');
  const periodo = (document.getElementById('caja-periodo')?.value || ccPeriodoActual()).trim();
  const estado = (document.getElementById('caja-estado')?.value || 'Vigente').trim();
  const monto = Number(document.getElementById('caja-monto')?.value || 0);
  const reembolso = Number(document.getElementById('caja-reembolso')?.value || 0);
  const observaciones = (document.getElementById('caja-obs')?.value || '').trim();

  if (!responsable) {
    ccMostrarError('modal-caja-error', 'Ingresa el responsable de la caja chica.');
    return;
  }
  if (!Number.isFinite(monto) || monto < 0) {
    ccMostrarError('modal-caja-error', 'Ingresa un monto entregado válido.');
    return;
  }

  const cajaExistente = ccCajaEditandoId
    ? ccCajas.find((c) => String(c.id) === String(ccCajaEditandoId))
    : null;
  const codProyectoDefault = cajaExistente?.codigo_proyecto || 'GENERAL';

  const payload = {
    codigo_proyecto: codProyectoDefault,
    responsable_rut: rut || null,
    responsable_nombre: responsable,
    periodo_apertura: periodo,
    monto_asignado: Math.round(monto),
    monto_reembolso_exceso: Math.max(0, Math.round(reembolso || 0)),
    estado,
    fecha_termino: estado === 'Terminada' ? ccHoyISO() : null,
    observaciones: observaciones || null
  };

  const btn = document.getElementById('btn-guardar-modal-caja');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
  }

  const res = ccCajaEditandoId
    ? await db.from(TABLA_CAJAS).update(payload).eq('id', ccCajaEditandoId).select().single()
    : await db.from(TABLA_CAJAS).insert(payload).select().single();

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Guardar Caja';
  }

  if (res.error) {
    ccMostrarError('modal-caja-error', `Error al guardar en Supabase (${TABLA_CAJAS}): ${res.error.message}`);
    return;
  }

  ccCerrarModalCaja();
  await ccCargarDatos();
});

/* --- MODAL TÉRMINO DE CAJA --- */
function ccAbrirModalTermino(cajaId) {
  const caja = ccCajas.find((c) => String(c.id) === String(cajaId));
  if (!caja) return;

  ccMostrarError('modal-termino-error', '');
  const rendido = ccTotalRendidoCaja(caja.id);
  const diferencia = Number(caja.monto_entregado || 0) + Number(caja.reembolso_transferido || 0) - rendido;
  const excesoSugerido = diferencia < 0 ? Math.abs(Math.round(diferencia)) : 0;

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v;
  };

  setVal('termino-caja-id', caja.id);
  setTxt('termino-caja-titulo', `Dar Término a Caja · ${caja.responsable}`);
  setTxt('termino-resp-lbl', caja.responsable || '—');
  setTxt('termino-entregado-lbl', ccFormatearCLP(caja.monto_entregado));
  setTxt('termino-rendido-lbl', ccFormatearCLP(rendido));

  const difEl = document.getElementById('termino-diferencia-lbl');
  if (difEl) {
    difEl.textContent = diferencia < 0
      ? `Exceso gastado: ${ccFormatearCLP(Math.abs(diferencia))}`
      : `Saldo a favor: ${ccFormatearCLP(diferencia)}`;
    difEl.className = `font-mono font-bold ${diferencia < 0 ? 'text-red-400' : 'text-icps-green'}`;
  }

  setVal('termino-monto-transferido', excesoSugerido);
  setVal('termino-nota', caja.observaciones || '');

  document.getElementById('modal-termino-caja')?.classList.remove('hidden');
  document.getElementById('termino-monto-transferido')?.focus();
}

function ccCerrarModalTermino() {
  document.getElementById('modal-termino-caja')?.classList.add('hidden');
  ccMostrarError('modal-termino-error', '');
}

document.getElementById('form-modal-termino')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  ccMostrarError('modal-termino-error', '');

  if (!db) {
    ccMostrarError('modal-termino-error', 'No hay conexión inicializada con Supabase.');
    return;
  }

  const cajaId = document.getElementById('termino-caja-id')?.value;
  const caja = ccCajas.find((c) => String(c.id) === String(cajaId));
  if (!caja) return;

  const extraTransf = Math.max(0, Math.round(Number(document.getElementById('termino-monto-transferido')?.value || 0)));
  const nota = (document.getElementById('termino-nota')?.value || '').trim();
  const nuevoReembolso = Number(caja.reembolso_transferido || 0) + extraTransf;

  const obsFinal = nota
    ? (caja.observaciones && !caja.observaciones.includes(nota) ? `${caja.observaciones} · ${nota}` : nota)
    : (caja.observaciones || null);

  const btn = document.getElementById('btn-confirmar-termino');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Cerrando caja...';
  }

  const { error } = await db
    .from(TABLA_CAJAS)
    .update({
      estado: 'Terminada',
      monto_reembolso_exceso: nuevoReembolso,
      fecha_termino: ccHoyISO(),
      observaciones: obsFinal
    })
    .eq('id', caja.id);

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Dar por Terminada la Caja';
  }

  if (error) {
    ccMostrarError('modal-termino-error', `Error al dar término en Supabase: ${error.message}`);
    return;
  }

  ccCerrarModalTermino();
  await ccCargarDatos();
});

/* --- MODAL GASTO / BOLETA / RENDICIÓN --- */
function ccPoblarSelectCajasEnModal(cajaIdSeleccionada = '') {
  const sel = document.getElementById('rend-caja-id');
  if (!sel) return;

  sel.innerHTML = '';
  ccCajas.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = String(c.id);
    opt.textContent = `${c.responsable} (${c.periodo} · ${c.estado})`;
    sel.appendChild(opt);
  });

  if (cajaIdSeleccionada && Array.from(sel.options).some((o) => o.value === String(cajaIdSeleccionada))) {
    sel.value = String(cajaIdSeleccionada);
  } else {
    const vigente = ccCajas.find((c) => c.estado !== 'Terminada') || ccCajas[0];
    if (vigente) sel.value = String(vigente.id);
  }
}

function ccActualizarNombreProyectoRendicion() {
  const inputCod = document.getElementById('rend-proyecto');
  const lblNom = document.getElementById('rend-proyecto-nombre');
  if (!inputCod || !lblNom) return;

  const cod = ccNormalizarCodigo(inputCod.value);
  if (!cod) {
    lblNom.textContent = '';
    return;
  }
  if (cod === 'GENERAL') {
    lblNom.textContent = 'Gasto General / Sin Obra específica';
    return;
  }
  const match = ccProyectos.find((p) => ccNormalizarCodigo(p.codigo_proyecto) === cod);
  lblNom.textContent = match?.nombre_proyecto ? `Obra: ${match.nombre_proyecto}` : 'Código digitado manualmente';
}

function ccMostrarSugerenciasProyectoRendicion() {
  const input = document.getElementById('rend-proyecto');
  const box = document.getElementById('sugerencias-rend-proyecto');
  if (!input || !box) return;

  const q = String(input.value || '').trim().toLowerCase();
  const lista = ccProyectos.filter((p) => {
    if (!q) return true;
    return (
      String(p.codigo_proyecto || '').toLowerCase().includes(q) ||
      String(p.nombre_proyecto || '').toLowerCase().includes(q)
    );
  }).slice(0, 8);

  if (!lista.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = lista.map((p) => {
    const cod = ccNormalizarCodigo(p.codigo_proyecto);
    const nom = String(p.nombre_proyecto || '').trim();
    return `
      <button type="button" data-rend-proy="${ccEsc(cod)}"
        class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
        <span class="font-mono font-bold text-icps-cyan">${ccEsc(cod)}</span>
        <span class="text-gray-300 truncate">${ccEsc(nom)}</span>
      </button>
    `;
  }).join('');

  box.querySelectorAll('button[data-rend-proy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      input.value = btn.getAttribute('data-rend-proy') || '';
      box.classList.add('hidden');
      ccActualizarNombreProyectoRendicion();
    });
  });

  box.classList.remove('hidden');
}

function ccAbrirModalRendicion(rend = null) {
  ccMostrarError('modal-rend-error', '');
  document.getElementById('sugerencias-rend-proyecto')?.classList.add('hidden');

  const modal = document.getElementById('modal-rendicion');
  const titulo = document.getElementById('modal-rend-titulo');
  if (!modal) return;

  ccPoblarSelectCajasEnModal(rend?.caja_id || '');

  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  };
  const setChk = (id, b) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(b);
  };

  if (rend) {
    ccRendEditandoId = rend.id;
    if (titulo) titulo.textContent = 'Modificar Gasto / Boleta';
    setVal('rend-id', rend.id);
    setVal('rend-fecha', rend.fecha || ccHoyISO());
    setVal('rend-proyecto', rend.codigo_proyecto);
    setVal('rend-tipo-doc', rend.tipo_documento || 'Boleta');
    setVal('rend-numero', rend.numero_documento);
    setVal('rend-monto', rend.monto);
    setVal('rend-detalle', rend.detalle);
    setChk('rend-es-combustible', rend.es_combustible);
    setVal('rend-comb-ref', rend.combustible_ref);
  } else {
    ccRendEditandoId = null;
    if (titulo) titulo.textContent = 'Ingresar Gasto / Boleta';
    setVal('rend-id', '');
    setVal('rend-fecha', ccHoyISO());
    setVal('rend-proyecto', '');
    setVal('rend-tipo-doc', 'Boleta');
    setVal('rend-numero', '');
    setVal('rend-monto', '');
    setVal('rend-detalle', '');
    setChk('rend-es-combustible', false);
    setVal('rend-comb-ref', '');
  }

  ccActualizarNombreProyectoRendicion();
  modal.classList.remove('hidden');
  document.getElementById('rend-proyecto')?.focus();
}

function ccCerrarModalRendicion() {
  document.getElementById('modal-rendicion')?.classList.add('hidden');
  document.getElementById('sugerencias-rend-proyecto')?.classList.add('hidden');
  ccRendEditandoId = null;
  ccMostrarError('modal-rend-error', '');
}

document.getElementById('form-modal-rendicion')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  ccMostrarError('modal-rend-error', '');

  if (!db) {
    ccMostrarError('modal-rend-error', 'No hay conexión inicializada con Supabase.');
    return;
  }

  const cajaId = String(document.getElementById('rend-caja-id')?.value || '');
  const cajaObj = ccCajas.find((c) => String(c.id) === cajaId);
  const fecha = (document.getElementById('rend-fecha')?.value || ccHoyISO()).trim();
  const codigo_proyecto = ccNormalizarCodigo(document.getElementById('rend-proyecto')?.value || '');
  const tipo_documento = (document.getElementById('rend-tipo-doc')?.value || 'Boleta').trim();
  const numero_documento = (document.getElementById('rend-numero')?.value || '').trim();
  const monto = Number(document.getElementById('rend-monto')?.value || 0);
  const detalle = (document.getElementById('rend-detalle')?.value || '').trim();
  const es_combustible = Boolean(document.getElementById('rend-es-combustible')?.checked);
  const combustible_ref = (document.getElementById('rend-comb-ref')?.value || '').trim().toUpperCase();

  if (!cajaObj) {
    ccMostrarError('modal-rend-error', 'Debes seleccionar o crear primero una Caja Chica.');
    return;
  }
  if (!codigo_proyecto) {
    ccMostrarError('modal-rend-error', 'Ingresa o selecciona el proyecto al que se imputa el gasto.');
    return;
  }
  if (!numero_documento) {
    ccMostrarError('modal-rend-error', 'Ingresa el N° de Documento.');
    return;
  }
  if (!Number.isFinite(monto) || monto <= 0) {
    ccMostrarError('modal-rend-error', 'Ingresa un monto mayor a $0.');
    return;
  }
  if (!detalle) {
    ccMostrarError('modal-rend-error', 'Ingresa para qué fue / detalle del gasto.');
    return;
  }

  const payload = {
    caja_id: String(cajaObj.id),
    codigo_proyecto,
    responsable_nombre: cajaObj.responsable || 'Responsable',
    fecha_boleta: fecha,
    periodo_cierre: fecha.slice(0, 7) || cajaObj.periodo || ccPeriodoActual(),
    tipo_documento,
    numero_documento,
    origen_combustible: es_combustible,
    combustible_ref: combustible_ref || null,
    detalle_gasto: detalle,
    monto: Math.round(monto)
  };

  const btn = document.getElementById('btn-guardar-modal-rend');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
  }

  const res = ccRendEditandoId
    ? await db.from(TABLA_RENDICIONES).update(payload).eq('id', ccRendEditandoId).select().single()
    : await db.from(TABLA_RENDICIONES).insert(payload).select().single();

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Guardar Gasto';
  }

  if (res.error) {
    ccMostrarError('modal-rend-error', `Error al guardar gasto en Supabase (${TABLA_RENDICIONES}): ${res.error.message}`);
    return;
  }

  ccCerrarModalRendicion();
  await ccCargarDatos();
});

function ccEnlazarBotonesCajas() {
  document.querySelectorAll('.btn-termino-caja').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      ccAbrirModalTermino(btn.getAttribute('data-termino-caja'));
    });
  });

  document.querySelectorAll('.btn-editar-caja').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-caja');
      const item = ccCajas.find((c) => String(c.id) === String(id));
      if (item) ccAbrirModalCaja(item);
    });
  });

  document.querySelectorAll('.btn-eliminar-caja').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-caja');
      const item = ccCajas.find((c) => String(c.id) === String(id));
      if (!confirm(`¿Eliminar la caja chica de ${item?.responsable || 'este responsable'}?`)) return;

      const { error } = await db.from(TABLA_CAJAS).delete().eq('id', id);
      if (error) {
        alert(`Error al eliminar caja en Supabase: ${error.message}`);
        return;
      }
      await ccCargarDatos();
    });
  });
}

function ccEnlazarBotonesRendiciones() {
  document.querySelectorAll('.btn-editar-rend').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-rend');
      const item = ccRendiciones.find((r) => String(r.id) === String(id));
      if (item) ccAbrirModalRendicion(item);
    });
  });

  document.querySelectorAll('.btn-eliminar-rend').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-rend');
      const item = ccRendiciones.find((r) => String(r.id) === String(id));
      if (!confirm(`¿Eliminar el gasto ${item?.numero_documento ? `#${item.numero_documento}` : ''} de ${item?.detalle || 'caja chica'}?`)) return;

      const { error } = await db.from(TABLA_RENDICIONES).delete().eq('id', id);
      if (error) {
        alert(`Error al eliminar gasto en Supabase: ${error.message}`);
        return;
      }
      await ccCargarDatos();
    });
  });
}

document.getElementById('btn-abrir-modal-caja')?.addEventListener('click', () => ccAbrirModalCaja(null));
document.getElementById('btn-cerrar-modal-caja')?.addEventListener('click', ccCerrarModalCaja);
document.getElementById('btn-cancelar-modal-caja')?.addEventListener('click', ccCerrarModalCaja);

document.getElementById('btn-cerrar-modal-termino')?.addEventListener('click', ccCerrarModalTermino);
document.getElementById('btn-cancelar-modal-termino')?.addEventListener('click', ccCerrarModalTermino);

document.getElementById('btn-abrir-modal-rendicion')?.addEventListener('click', () => {
  if (!ccCajas.length) {
    alert('Primero crea una Caja Chica con "+ Nueva Caja Chica".');
    return;
  }
  ccAbrirModalRendicion(null);
});
document.getElementById('btn-cerrar-modal-rend')?.addEventListener('click', ccCerrarModalRendicion);
document.getElementById('btn-cancelar-modal-rend')?.addEventListener('click', ccCerrarModalRendicion);

document.getElementById('caja-responsable')?.addEventListener('input', ccMostrarSugerenciasTrabajador);
document.getElementById('caja-responsable')?.addEventListener('focus', ccMostrarSugerenciasTrabajador);

document.getElementById('rend-proyecto')?.addEventListener('input', () => {
  ccActualizarNombreProyectoRendicion();
  ccMostrarSugerenciasProyectoRendicion();
});
document.getElementById('rend-proyecto')?.addEventListener('focus', ccMostrarSugerenciasProyectoRendicion);

document.addEventListener('click', (e) => {
  if (!e.target.closest('#caja-responsable') && !e.target.closest('#sugerencias-caja-trabajador')) {
    document.getElementById('sugerencias-caja-trabajador')?.classList.add('hidden');
  }
  if (!e.target.closest('#rend-proyecto') && !e.target.closest('#sugerencias-rend-proyecto')) {
    document.getElementById('sugerencias-rend-proyecto')?.classList.add('hidden');
  }
});

document.getElementById('filtro-cajas')?.addEventListener('input', ccRenderizarTablaCajas);
document.getElementById('filtro-rendiciones')?.addEventListener('input', ccRenderizarTablaRendiciones);

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  window.location.replace('index.html');
});

ccCargarDatos();