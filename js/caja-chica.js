const STORAGE_CAJAS_KEY = 'icps_caja_chica_v1';
const STORAGE_CAJAS_SEEDED_KEY = 'icps_caja_chica_seeded_v1';
const STORAGE_RENDICIONES_KEY = 'icps_rendiciones_caja_chica_v1';

const CAJAS_INICIALES_SEED = [
  {
    id: 'seed-caja-01',
    codigo_proyecto: 'MULTI',
    responsable_rut: '15.432.890-4',
    responsable_nombre: 'Carlos Mendoza Rivas',
    periodo_apertura: '2026-12',
    monto_asignado: 100000,
    monto_reembolso_exceso: 0,
    estado: 'Vigente',
    fecha_termino: null,
    observaciones: 'Fondo a rendir multi-proyecto; cada boleta o vale se imputa al proyecto que corresponda.'
  },
  {
    id: 'seed-caja-02',
    codigo_proyecto: 'MULTI',
    responsable_rut: '17.890.234-2',
    responsable_nombre: 'Rodrigo Araneda Soto',
    periodo_apertura: '2026-12',
    monto_asignado: 120000,
    monto_reembolso_exceso: 0,
    estado: 'Vigente',
    fecha_termino: null,
    observaciones: 'Fondo de ruta y cuadrilla.'
  }
];

const RENDICIONES_INICIALES_SEED = [
  {
    id: 'seed-rend-01',
    caja_id: 'seed-caja-01',
    codigo_proyecto: 'PRO-001-2026',
    responsable_nombre: 'Carlos Mendoza Rivas',
    fecha_boleta: '2026-12-04',
    periodo_cierre: '2026-12',
    tipo_documento: 'Boleta',
    numero_documento: '55109',
    origen_combustible: false,
    combustible_ref: '',
    detalle_gasto: 'Aceite para motosierra y colación en terreno',
    monto: 75000
  },
  {
    id: 'seed-rend-02',
    caja_id: 'seed-caja-01',
    codigo_proyecto: 'PRO-002-2026',
    responsable_nombre: 'Carlos Mendoza Rivas',
    fecha_boleta: '2026-12-06',
    periodo_cierre: '2026-12',
    tipo_documento: 'Vale Combustible',
    numero_documento: '90812',
    origen_combustible: true,
    combustible_ref: 'LFDX19 · Combustible en ruta',
    detalle_gasto: 'Carga de combustible en terreno pagada desde Caja Chica',
    monto: 35000
  }
];

let cajasCache = [];
let rendicionesCache = [];
let proyectosActivosCajaCache = [];
let trabajadoresCajaCache = [];
let tablaSupabaseCajasDisponible = null;
let tablaSupabaseRendDisponible = null;

iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
renderizarNavEscritorio('caja-chica.html');

function formatearCLPCaja(monto) {
  const num = Math.round(Number(monto || 0));
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(num).toLocaleString('es-CL')}`;
}

function formatearFechaCLCaja(isoDate) {
  if (!isoDate) return '—';
  const partes = String(isoDate).slice(0, 10).split('-');
  if (partes.length !== 3) return String(isoDate);
  return `${partes[2]}-${partes[1]}-${partes[0]}`;
}

function esIdLocalOSemilla(id) {
  const s = String(id || '');
  return s.startsWith('local-') || s.startsWith('seed-');
}

function limpiarTextoNormalizado(txt) {
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

async function cargarTrabajadoresCaja() {
  if (!db) return;
  const candidatos = ['trabajadores', 'personal', 'usuarios', 'empleados'];
  for (const tabla of candidatos) {
    const { data, error } = await db.from(tabla).select('*').limit(300);
    if (!error && Array.isArray(data) && data.length > 0) {
      trabajadoresCajaCache = data.map((row) => {
        const nombre = row.nombre_completo || row.nombre || row.trabajador || row.funcionario || row.usuario || '';
        const rut = row.rut || row.rut_trabajador || row.documento || '';
        const cargo = row.cargo || row.rol || row.especialidad || '';
        return { nombre: String(nombre).trim(), rut: String(rut).trim().toUpperCase(), cargo: String(cargo).trim() };
      }).filter((t) => t.nombre || t.rut);
      if (trabajadoresCajaCache.length > 0) return;
    }
  }
}

function sincronizarInfoTrabajador() {
  const inputNom = document.getElementById('caja-responsable');
  const inputRut = document.getElementById('caja-rut');
  const lblInfo = document.getElementById('caja-trabajador-info');
  if (!inputNom || !lblInfo) return;

  const qNom = limpiarTextoNormalizado(inputNom.value);
  const qRut = limpiarTextoNormalizado(inputRut?.value || '');
  const match = trabajadoresCajaCache.find((t) => {
    const nomOk = qNom && limpiarTextoNormalizado(t.nombre) === qNom;
    const rutOk = qRut && limpiarTextoNormalizado(t.rut).replace(/[^0-9k]/g, '') === qRut.replace(/[^0-9k]/g, '');
    return nomOk || rutOk;
  });

  lblInfo.textContent = match
    ? `${match.nombre}${match.rut ? ` · RUT ${match.rut}` : ''}${match.cargo ? ` · ${match.cargo}` : ''}`
    : '';
}

function renderizarSugerenciasTrabajador() {
  const inputNom = document.getElementById('caja-responsable');
  const inputRut = document.getElementById('caja-rut');
  const box = document.getElementById('sugerencias-caja-trabajador');
  if (!inputNom || !box) return;

  const q = limpiarTextoNormalizado(inputNom.value || inputRut?.value || '');
  const matches = trabajadoresCajaCache.filter((t) => {
    if (!q) return true;
    return (
      limpiarTextoNormalizado(t.nombre).includes(q) ||
      limpiarTextoNormalizado(t.rut).includes(q) ||
      limpiarTextoNormalizado(t.cargo).includes(q)
    );
  }).slice(0, 25);

  if (!matches.length) {
    box.classList.add('hidden');
    return;
  }

  box.innerHTML = matches.map((t, idx) => `
    <button type="button" data-idx="${idx}"
      class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="font-semibold text-white truncate">${escaparHtml(t.nombre || 'Sin nombre')}</div>
        ${t.cargo ? `<div class="text-[10px] text-gray-400 truncate">${escaparHtml(t.cargo)}</div>` : ''}
      </div>
      <span class="font-mono text-[11px] text-icps-cyan shrink-0">${escaparHtml(t.rut || '')}</span>
    </button>
  `).join('');

  box.querySelectorAll('button[data-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx'));
      const sel = matches[idx];
      if (sel) {
        inputNom.value = sel.nombre;
        if (inputRut && sel.rut) inputRut.value = sel.rut;
        sincronizarInfoTrabajador();
      }
      box.classList.add('hidden');
    });
  });

  box.classList.remove('hidden');
}

async function cargarProyectosActivosCaja() {
  if (!db) return;
  const { data, error } = await db
    .from('proyectos')
    .select('codigo_proyecto, nombre_proyecto, estado')
    .order('codigo_proyecto', { ascending: true });

  if (!error && Array.isArray(data)) {
    proyectosActivosCajaCache = data.filter((p) => (p.estado || 'Activo') !== 'Cerrado');
  }
}

function sincronizarNombreProyecto(inputId, lblId) {
  const inputCod = document.getElementById(inputId);
  const lblNom = document.getElementById(lblId);
  if (!inputCod || !lblNom) return;
  const cod = inputCod.value.trim().toUpperCase();
  const match = proyectosActivosCajaCache.find((p) => String(p.codigo_proyecto || '').toUpperCase() === cod);
  lblNom.textContent = match ? `${match.codigo_proyecto} · ${match.nombre_proyecto}` : '';
}

function renderizarSugerenciasProyecto(inputId, boxId, lblId) {
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  if (!input || !box) return;

  const q = input.value.trim().toLowerCase();
  const matches = proyectosActivosCajaCache.filter((p) => {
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
      sincronizarNombreProyecto(inputId, lblId);
      box.classList.add('hidden');
    });
  });

  box.classList.remove('hidden');
}

function leerCajasLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_CAJAS_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch (_) {}

  if (!localStorage.getItem(STORAGE_CAJAS_SEEDED_KEY)) {
    const iniCajas = CAJAS_INICIALES_SEED.map((c) => ({ ...c }));
    const iniRend = RENDICIONES_INICIALES_SEED.map((r) => ({ ...r }));
    guardarCajasLocal(iniCajas);
    guardarRendicionesLocal(iniRend);
    localStorage.setItem(STORAGE_CAJAS_SEEDED_KEY, '1');
    return iniCajas;
  }
  return [];
}

function guardarCajasLocal(lista) {
  try {
    localStorage.setItem(STORAGE_CAJAS_KEY, JSON.stringify(lista));
  } catch (_) {}
}

function leerRendicionesLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_RENDICIONES_KEY);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr;
    }
  } catch (_) {}
  return [];
}

function guardarRendicionesLocal(lista) {
  try {
    localStorage.setItem(STORAGE_RENDICIONES_KEY, JSON.stringify(lista));
  } catch (_) {}
}

function calcularRendidoDeCaja(cajaId) {
  return rendicionesCache
    .filter((r) => String(r.caja_id) === String(cajaId))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);
}

function calcularFondoDisponibleConReembolso(caja) {
  return Number(caja.monto_asignado || 0) + Number(caja.monto_reembolso_exceso || 0);
}

function calcularDiferenciaCaja(caja) {
  return calcularFondoDisponibleConReembolso(caja) - calcularRendidoDeCaja(caja.id);
}

function poblarSelectCajasEnModal(seleccionadoId = '') {
  const sel = document.getElementById('rend-caja-id');
  if (!sel) return;
  if (!cajasCache.length) {
    sel.innerHTML = '<option value="">Crea primero una Caja Chica</option>';
    return;
  }
  sel.innerHTML = cajasCache.map((c) => {
    const saldo = calcularDiferenciaCaja(c);
    const est = c.estado === 'Terminada' ? ' [TERMINADA]' : '';
    return `<option value="${escaparHtml(c.id)}">${escaparHtml(c.responsable_nombre)} · ${escaparHtml(c.periodo_apertura || '')} (${formatearCLPCaja(saldo)})${escaparHtml(est)}</option>`;
  }).join('');
  if (seleccionadoId) sel.value = String(seleccionadoId);
}

function abrirModalCaja(caja = null) {
  const modal = document.getElementById('modal-caja');
  const errEl = document.getElementById('modal-caja-error');
  if (!modal) return;
  errEl.classList.add('hidden');
  document.getElementById('sugerencias-caja-trabajador')?.classList.add('hidden');

  if (caja) {
    document.getElementById('caja-id').value = caja.id;
    document.getElementById('caja-responsable').value = caja.responsable_nombre || '';
    document.getElementById('caja-rut').value = caja.responsable_rut || '';
    document.getElementById('caja-periodo').value = caja.periodo_apertura || '2026-12';
    document.getElementById('caja-estado').value = caja.estado === 'Terminada' ? 'Terminada' : 'Vigente';
    document.getElementById('caja-monto').value = Number(caja.monto_asignado || 0);
    document.getElementById('caja-reembolso').value = Number(caja.monto_reembolso_exceso || 0);
    document.getElementById('caja-obs').value = caja.observaciones || '';
    document.getElementById('modal-caja-titulo').textContent = `Modificar Caja Chica (${caja.responsable_nombre || ''})`;
    document.getElementById('btn-guardar-modal-caja').textContent = 'Guardar Cambios';
  } else {
    document.getElementById('caja-id').value = '';
    document.getElementById('caja-responsable').value = '';
    document.getElementById('caja-rut').value = '';
    document.getElementById('caja-periodo').value = '2026-12';
    document.getElementById('caja-estado').value = 'Vigente';
    document.getElementById('caja-monto').value = '100000';
    document.getElementById('caja-reembolso').value = '0';
    document.getElementById('caja-obs').value = '';
    document.getElementById('modal-caja-titulo').textContent = 'Nueva Caja Chica';
    document.getElementById('btn-guardar-modal-caja').textContent = 'Guardar Caja';
  }

  sincronizarInfoTrabajador();
  modal.classList.remove('hidden');
  document.getElementById('caja-responsable').focus();
}

function cerrarModalCaja() {
  document.getElementById('modal-caja')?.classList.add('hidden');
  document.getElementById('sugerencias-caja-trabajador')?.classList.add('hidden');
}

function abrirModalTerminoCaja(caja) {
  const modal = document.getElementById('modal-termino-caja');
  const errEl = document.getElementById('modal-termino-error');
  if (!modal || !caja) return;
  errEl.classList.add('hidden');

  const entregado = Number(caja.monto_asignado || 0);
  const rendido = calcularRendidoDeCaja(caja.id);
  const difActual = calcularDiferenciaCaja(caja);
  const excesoSugerido = difActual < 0 ? Math.abs(difActual) : 0;

  document.getElementById('termino-caja-id').value = caja.id;
  document.getElementById('termino-caja-titulo').textContent = `Término de Caja · ${caja.responsable_nombre || ''}`;
  document.getElementById('termino-resp-lbl').textContent = caja.responsable_nombre || '—';
  document.getElementById('termino-entregado-lbl').textContent = formatearCLPCaja(entregado);
  document.getElementById('termino-rendido-lbl').textContent = formatearCLPCaja(rendido);

  const difLbl = document.getElementById('termino-diferencia-lbl');
  if (difActual < 0) {
    difLbl.textContent = `Exceso gastado: ${formatearCLPCaja(Math.abs(difActual))} por transferir`;
    difLbl.className = 'font-mono font-bold text-red-400';
  } else {
    difLbl.textContent = `Saldo a favor / no rendido: ${formatearCLPCaja(difActual)}`;
    difLbl.className = 'font-mono font-bold text-icps-green';
  }

  document.getElementById('termino-monto-transferido').value = String(excesoSugerido);
  document.getElementById('termino-nota').value = excesoSugerido > 0
    ? `Transferencia exceso ${formatearCLPCaja(excesoSugerido)} al dar término a caja.`
    : 'Fondo rendido y dado por terminado.';

  modal.classList.remove('hidden');
  document.getElementById('termino-monto-transferido').focus();
}

function cerrarModalTerminoCaja() {
  document.getElementById('modal-termino-caja')?.classList.add('hidden');
}

function abrirModalRendicion(rend = null) {
  const modal = document.getElementById('modal-rendicion');
  const errEl = document.getElementById('modal-rend-error');
  if (!modal) return;
  errEl.classList.add('hidden');
  document.getElementById('sugerencias-rend-proyecto')?.classList.add('hidden');

  if (!cajasCache.length) {
    alert('Primero crea al menos una Caja Chica para registrar gastos.');
    return;
  }

  poblarSelectCajasEnModal(rend ? rend.caja_id : cajasCache[0].id);

  if (rend) {
    document.getElementById('rend-id').value = rend.id;
    document.getElementById('rend-caja-id').value = String(rend.caja_id);
    document.getElementById('rend-fecha').value = rend.fecha_boleta ? String(rend.fecha_boleta).slice(0, 10) : '2026-12-07';
    document.getElementById('rend-proyecto').value = rend.codigo_proyecto || '';
    document.getElementById('rend-tipo-doc').value = rend.tipo_documento || 'Boleta';
    document.getElementById('rend-numero').value = rend.numero_documento || '';
    document.getElementById('rend-monto').value = Number(rend.monto || 0);
    document.getElementById('rend-detalle').value = rend.detalle_gasto || '';
    document.getElementById('rend-es-combustible').checked = Boolean(rend.origen_combustible);
    document.getElementById('rend-comb-ref').value = rend.combustible_ref || '';
    document.getElementById('modal-rend-titulo').textContent = `Modificar Documento N° ${rend.numero_documento || ''}`;
    document.getElementById('btn-guardar-modal-rend').textContent = 'Guardar Cambios';
  } else {
    document.getElementById('rend-id').value = '';
    document.getElementById('rend-fecha').value = '2026-12-07';
    document.getElementById('rend-proyecto').value = '';
    document.getElementById('rend-tipo-doc').value = 'Boleta';
    document.getElementById('rend-numero').value = '';
    document.getElementById('rend-monto').value = '';
    document.getElementById('rend-detalle').value = '';
    document.getElementById('rend-es-combustible').checked = false;
    document.getElementById('rend-comb-ref').value = '';
    document.getElementById('modal-rend-titulo').textContent = 'Ingresar Gasto / Boleta';
    document.getElementById('btn-guardar-modal-rend').textContent = 'Guardar Gasto';
  }

  sincronizarNombreProyecto('rend-proyecto', 'rend-proyecto-nombre');
  modal.classList.remove('hidden');
  document.getElementById('rend-proyecto').focus();
}

function cerrarModalRendicion() {
  document.getElementById('modal-rendicion')?.classList.add('hidden');
  document.getElementById('sugerencias-rend-proyecto')?.classList.add('hidden');
}

async function eliminarCaja(idCaja, nombreResp = '') {
  const etiqueta = nombreResp ? `la caja chica de ${nombreResp}` : 'esta caja chica';
  if (!confirm(`¿Seguro que deseas eliminar ${etiqueta}?`)) return;

  if (db && tablaSupabaseCajasDisponible === true && !esIdLocalOSemilla(idCaja)) {
    const { error } = await db.from('caja_chica').delete().eq('id', idCaja);
    if (error) {
      alert(`Error al eliminar caja chica: ${error.message}`);
      return;
    }
    await cargarDatosCajaChica();
    return;
  }

  cajasCache = cajasCache.filter((c) => String(c.id) !== String(idCaja));
  rendicionesCache = rendicionesCache.filter((r) => String(r.caja_id) !== String(idCaja));
  guardarCajasLocal(cajasCache);
  guardarRendicionesLocal(rendicionesCache);
  renderizarTodoCajaChica();
}

async function eliminarRendicion(idRend, numDoc = '') {
  const etiqueta = numDoc ? `el documento N° ${numDoc}` : 'este gasto';
  if (!confirm(`¿Seguro que deseas eliminar ${etiqueta}?`)) return;

  if (db && tablaSupabaseRendDisponible === true && !esIdLocalOSemilla(idRend)) {
    const { error } = await db.from('rendiciones_caja_chica').delete().eq('id', idRend);
    if (error) {
      alert(`Error al eliminar gasto: ${error.message}`);
      return;
    }
    await cargarDatosCajaChica();
    return;
  }

  rendicionesCache = rendicionesCache.filter((r) => String(r.id) !== String(idRend));
  guardarRendicionesLocal(rendicionesCache);
  renderizarTodoCajaChica();
}

function renderizarTodoCajaChica() {
  const filtroCaja = (document.getElementById('filtro-cajas')?.value || '').trim().toLowerCase();
  const filtroRend = (document.getElementById('filtro-rendiciones')?.value || '').trim().toLowerCase();

  let fondoTotal = 0;
  let rendidoTotal = 0;
  let saldoTotal = 0;
  let vigentesCount = 0;

  cajasCache.forEach((c) => {
    const fondo = calcularFondoDisponibleConReembolso(c);
    const rend = calcularRendidoDeCaja(c.id);
    const saldo = fondo - rend;
    fondoTotal += fondo;
    rendidoTotal += rend;
    saldoTotal += saldo;
    if (c.estado !== 'Terminada') vigentesCount += 1;
  });

  const combEnCajaTotal = rendicionesCache
    .filter((r) => Boolean(r.origen_combustible))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);

  document.getElementById('kpi-caja-fondo-total').textContent = formatearCLPCaja(fondoTotal);
  document.getElementById('kpi-caja-cantidad').textContent = `${vigentesCount} vigente${vigentesCount === 1 ? '' : 's'} de ${cajasCache.length}`;
  document.getElementById('kpi-caja-rendido').textContent = formatearCLPCaja(rendidoTotal);

  const saldoEl = document.getElementById('kpi-caja-saldo');
  saldoEl.textContent = formatearCLPCaja(saldoTotal);
  saldoEl.className = `text-2xl font-black font-mono mt-1 ${saldoTotal < 0 ? 'text-red-400' : 'text-icps-green'}`;

  document.getElementById('kpi-caja-comb').textContent = formatearCLPCaja(combEnCajaTotal);

  const tbodyCajas = document.getElementById('tabla-cajas');
  const cajasFiltradas = cajasCache.filter((c) => {
    if (!filtroCaja) return true;
    return (
      String(c.responsable_nombre || '').toLowerCase().includes(filtroCaja) ||
      String(c.responsable_rut || '').toLowerCase().includes(filtroCaja) ||
      String(c.periodo_apertura || '').toLowerCase().includes(filtroCaja)
    );
  });

  if (!cajasFiltradas.length) {
    tbodyCajas.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-gray-400">No hay cajas chicas registradas para el filtro.</td></tr>';
  } else {
    tbodyCajas.innerHTML = cajasFiltradas.map((c) => {
      const fondo = calcularFondoDisponibleConReembolso(c);
      const rend = calcularRendidoDeCaja(c.id);
      const saldo = fondo - rend;
      const estaTerminada = c.estado === 'Terminada';

      const badgeEstado = estaTerminada
        ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700">Terminada</span>'
        : saldo < 0
          ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950/70 text-red-300 border border-red-700/70">Exceso por Transferir</span>'
          : '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-icps-green/15 text-icps-green border border-icps-green/30">Vigente</span>';

      return `
        <tr class="hover:bg-gray-900/60 align-top">
          <td class="py-3 pr-3">
            <div class="font-bold text-white">${escaparHtml(c.responsable_nombre)}</div>
            <div class="font-mono text-[11px] text-gray-400">${escaparHtml(c.responsable_rut || 'Sin RUT')}</div>
            ${c.observaciones ? `<p class="text-[11px] text-gray-400 mt-0.5">${escaparHtml(c.observaciones)}</p>` : ''}
          </td>
          <td class="py-3 px-3 whitespace-nowrap">
            <div class="font-mono font-bold text-icps-cyan">Período ${escaparHtml(c.periodo_apertura || '—')}</div>
            <div class="text-[11px] text-gray-400">Multi-proyecto (según boleta)</div>
          </td>
          <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">
            <div>${formatearCLPCaja(fondo)}</div>
            ${Number(c.monto_reembolso_exceso || 0) > 0 ? `<div class="text-[10px] text-icps-cyan">Reembolso: +${formatearCLPCaja(c.monto_reembolso_exceso)}</div>` : ''}
          </td>
          <td class="py-3 px-3 text-right font-mono text-amber-300 whitespace-nowrap">${formatearCLPCaja(rend)}</td>
          <td class="py-3 px-3 text-right font-mono font-bold whitespace-nowrap ${saldo < 0 ? 'text-red-400' : 'text-icps-green'}">${formatearCLPCaja(saldo)}</td>
          <td class="py-3 px-3 text-center whitespace-nowrap">${badgeEstado}</td>
          <td class="py-3 pl-3 text-right whitespace-nowrap">
            ${!estaTerminada ? `
              <button type="button" data-termino-caja-id="${escaparHtml(c.id)}"
                class="btn-termino-caja px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-500/40 text-[11px] font-semibold">
                Término de Caja
              </button>
            ` : ''}
            <button type="button" data-editar-caja-id="${escaparHtml(c.id)}"
              class="btn-editar-caja ml-1 px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 text-[11px] font-semibold">
              Modificar
            </button>
            <button type="button" data-eliminar-caja-id="${escaparHtml(c.id)}" data-eliminar-caja-nom="${escaparHtml(c.responsable_nombre || '')}"
              class="btn-eliminar-caja ml-1 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold">
              Eliminar
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbodyCajas.querySelectorAll('.btn-termino-caja').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = cajasCache.find((x) => String(x.id) === String(btn.getAttribute('data-termino-caja-id')));
        if (found) abrirModalTerminoCaja(found);
      });
    });

    tbodyCajas.querySelectorAll('.btn-editar-caja').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = cajasCache.find((x) => String(x.id) === String(btn.getAttribute('data-editar-caja-id')));
        if (found) abrirModalCaja(found);
      });
    });

    tbodyCajas.querySelectorAll('.btn-eliminar-caja').forEach((btn) => {
      btn.addEventListener('click', () => {
        eliminarCaja(btn.getAttribute('data-eliminar-caja-id'), btn.getAttribute('data-eliminar-caja-nom') || '');
      });
    });
  }

  const tbodyRend = document.getElementById('tabla-rendiciones');
  const rendFiltradas = rendicionesCache.filter((r) => {
    if (!filtroRend) return true;
    return (
      String(r.responsable_nombre || '').toLowerCase().includes(filtroRend) ||
      String(r.codigo_proyecto || '').toLowerCase().includes(filtroRend) ||
      String(r.numero_documento || '').toLowerCase().includes(filtroRend) ||
      String(r.detalle_gasto || '').toLowerCase().includes(filtroRend) ||
      String(r.combustible_ref || '').toLowerCase().includes(filtroRend)
    );
  });

  if (!rendFiltradas.length) {
    tbodyRend.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-gray-400">No hay gastos registrados para el filtro.</td></tr>';
  } else {
    tbodyRend.innerHTML = rendFiltradas.map((r) => {
      const vinculoHtml = r.origen_combustible
        ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-icps-cyan/15 text-icps-cyan border border-icps-cyan/30">Combustible en Caja</span>${r.combustible_ref ? `<div class="font-mono text-[10px] text-gray-400 mt-0.5">${escaparHtml(r.combustible_ref)}</div>` : ''}`
        : '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700">Rendición Caja</span>';

      return `
        <tr class="hover:bg-gray-900/60 align-top">
          <td class="py-3 pr-3 font-mono text-gray-200 whitespace-nowrap">${escaparHtml(formatearFechaCLCaja(r.fecha_boleta))}</td>
          <td class="py-3 px-3 font-semibold text-white">${escaparHtml(r.responsable_nombre)}</td>
          <td class="py-3 px-3 font-mono font-bold text-icps-cyan whitespace-nowrap">${escaparHtml(r.codigo_proyecto)}</td>
          <td class="py-3 px-3">
            <div class="font-bold text-white">${escaparHtml(r.tipo_documento || 'Boleta')} N° ${escaparHtml(r.numero_documento)}</div>
            <div class="text-[11px] text-gray-300 mt-0.5">${escaparHtml(r.detalle_gasto)}</div>
          </td>
          <td class="py-3 px-3">${vinculoHtml}</td>
          <td class="py-3 px-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${formatearCLPCaja(r.monto)}</td>
          <td class="py-3 pl-3 text-right whitespace-nowrap">
            <button type="button" data-editar-rend-id="${escaparHtml(r.id)}"
              class="btn-editar-rend px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 text-[11px] font-semibold">
              Modificar
            </button>
            <button type="button" data-eliminar-rend-id="${escaparHtml(r.id)}" data-eliminar-rend-num="${escaparHtml(r.numero_documento || '')}"
              class="btn-eliminar-rend ml-1.5 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold">
              Eliminar
            </button>
          </td>
        </tr>
      `;
    }).join('');

    tbodyRend.querySelectorAll('.btn-editar-rend').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = rendicionesCache.find((x) => String(x.id) === String(btn.getAttribute('data-editar-rend-id')));
        if (found) abrirModalRendicion(found);
      });
    });

    tbodyRend.querySelectorAll('.btn-eliminar-rend').forEach((btn) => {
      btn.addEventListener('click', () => {
        eliminarRendicion(btn.getAttribute('data-eliminar-rend-id'), btn.getAttribute('data-eliminar-rend-num') || '');
      });
    });
  }
}

async function cargarDatosCajaChica() {
  if (db) {
    const resCajas = await db.from('caja_chica').select('*');
    if (!resCajas.error && Array.isArray(resCajas.data) && resCajas.data.length > 0) {
      tablaSupabaseCajasDisponible = true;
      cajasCache = resCajas.data;
      guardarCajasLocal(cajasCache);
    } else if (!resCajas.error) {
      tablaSupabaseCajasDisponible = true;
      cajasCache = leerCajasLocal();
    } else {
      tablaSupabaseCajasDisponible = false;
      cajasCache = leerCajasLocal();
    }

    const resRend = await db.from('rendiciones_caja_chica').select('*');
    if (!resRend.error && Array.isArray(resRend.data) && resRend.data.length > 0) {
      tablaSupabaseRendDisponible = true;
      rendicionesCache = resRend.data;
      guardarRendicionesLocal(rendicionesCache);
    } else if (!resRend.error) {
      tablaSupabaseRendDisponible = true;
      const loc = leerRendicionesLocal();
      rendicionesCache = loc.length ? loc : RENDICIONES_INICIALES_SEED.map((r) => ({ ...r }));
      guardarRendicionesLocal(rendicionesCache);
    } else {
      tablaSupabaseRendDisponible = false;
      const loc = leerRendicionesLocal();
      rendicionesCache = loc.length ? loc : RENDICIONES_INICIALES_SEED.map((r) => ({ ...r }));
      guardarRendicionesLocal(rendicionesCache);
    }
  } else {
    cajasCache = leerCajasLocal();
    rendicionesCache = leerRendicionesLocal();
  }

  renderizarTodoCajaChica();
}

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  cerrarSesionUsuario();
  window.location.href = 'index.html';
});

document.getElementById('btn-abrir-modal-caja')?.addEventListener('click', () => abrirModalCaja(null));
document.getElementById('btn-cerrar-modal-caja')?.addEventListener('click', cerrarModalCaja);
document.getElementById('btn-cancelar-modal-caja')?.addEventListener('click', cerrarModalCaja);

document.getElementById('btn-cerrar-modal-termino')?.addEventListener('click', cerrarModalTerminoCaja);
document.getElementById('btn-cancelar-modal-termino')?.addEventListener('click', cerrarModalTerminoCaja);

document.getElementById('btn-abrir-modal-rendicion')?.addEventListener('click', () => abrirModalRendicion(null));
document.getElementById('btn-cerrar-modal-rend')?.addEventListener('click', cerrarModalRendicion);
document.getElementById('btn-cancelar-modal-rend')?.addEventListener('click', cerrarModalRendicion);

document.getElementById('filtro-cajas')?.addEventListener('input', renderizarTodoCajaChica);
document.getElementById('filtro-rendiciones')?.addEventListener('input', renderizarTodoCajaChica);

document.getElementById('caja-responsable')?.addEventListener('input', () => {
  sincronizarInfoTrabajador();
  renderizarSugerenciasTrabajador();
});
document.getElementById('caja-responsable')?.addEventListener('focus', () => {
  renderizarSugerenciasTrabajador();
});
document.getElementById('caja-rut')?.addEventListener('input', () => {
  sincronizarInfoTrabajador();
  renderizarSugerenciasTrabajador();
});

document.getElementById('rend-proyecto')?.addEventListener('input', () => {
  sincronizarNombreProyecto('rend-proyecto', 'rend-proyecto-nombre');
  renderizarSugerenciasProyecto('rend-proyecto', 'sugerencias-rend-proyecto', 'rend-proyecto-nombre');
});
document.getElementById('rend-proyecto')?.addEventListener('focus', () => {
  renderizarSugerenciasProyecto('rend-proyecto', 'sugerencias-rend-proyecto', 'rend-proyecto-nombre');
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('#caja-responsable') && !e.target.closest('#sugerencias-caja-trabajador')) {
    document.getElementById('sugerencias-caja-trabajador')?.classList.add('hidden');
  }
  if (!e.target.closest('#rend-proyecto') && !e.target.closest('#sugerencias-rend-proyecto')) {
    document.getElementById('sugerencias-rend-proyecto')?.classList.add('hidden');
  }
});

document.getElementById('form-modal-caja')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-caja-error');
  const btn = document.getElementById('btn-guardar-modal-caja');
  errEl.classList.add('hidden');

  const idEdicion = document.getElementById('caja-id').value.trim();
  const responsableNombre = document.getElementById('caja-responsable').value.trim();
  const responsableRut = document.getElementById('caja-rut').value.trim().toUpperCase() || null;
  const periodoApertura = document.getElementById('caja-periodo').value.trim();
  const estado = document.getElementById('caja-estado').value;
  const montoAsignado = Math.round(Number(document.getElementById('caja-monto').value));
  const montoReembolso = Math.round(Number(document.getElementById('caja-reembolso').value || 0));
  const observaciones = document.getElementById('caja-obs').value.trim() || null;

  if (!responsableNombre || !periodoApertura || !Number.isFinite(montoAsignado) || montoAsignado < 0) {
    errEl.textContent = 'Completa responsable, período y monto entregado válido.';
    errEl.classList.remove('hidden');
    return;
  }

  const prevCaja = idEdicion ? cajasCache.find((c) => String(c.id) === String(idEdicion)) : null;
  const payload = {
    codigo_proyecto: prevCaja?.codigo_proyecto || 'MULTI',
    responsable_nombre: responsableNombre,
    responsable_rut: responsableRut,
    periodo_apertura: periodoApertura,
    estado,
    monto_asignado: montoAsignado,
    monto_reembolso_exceso: Number.isFinite(montoReembolso) && montoReembolso >= 0 ? montoReembolso : 0,
    fecha_termino: estado === 'Terminada' ? new Date().toISOString().slice(0, 10) : null,
    observaciones
  };

  if (db && tablaSupabaseCajasDisponible === true && idEdicion && !esIdLocalOSemilla(idEdicion)) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    const res = await db.from('caja_chica').update(payload).eq('id', idEdicion).select().single();
    btn.disabled = false;
    btn.textContent = 'Guardar Cambios';

    if (res.error) {
      errEl.textContent = `Error al modificar caja chica: ${res.error.message}`;
      errEl.classList.remove('hidden');
      return;
    }
    cerrarModalCaja();
    await cargarDatosCajaChica();
    return;
  }

  if (idEdicion) {
    cajasCache = cajasCache.map((c) => (String(c.id) === String(idEdicion) ? { ...c, ...payload } : c));
  } else {
    cajasCache.unshift({ id: `local-caja-${Date.now()}`, ...payload });
  }
  guardarCajasLocal(cajasCache);
  cerrarModalCaja();
  renderizarTodoCajaChica();
});

document.getElementById('form-modal-termino')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-termino-error');
  const btn = document.getElementById('btn-confirmar-termino');
  errEl.classList.add('hidden');

  const idCaja = document.getElementById('termino-caja-id').value.trim();
  const transferido = Math.max(0, Math.round(Number(document.getElementById('termino-monto-transferido').value || 0)));
  const nota = document.getElementById('termino-nota').value.trim();

  const cajaActual = cajasCache.find((c) => String(c.id) === String(idCaja));
  if (!cajaActual) return;

  const reembolsoPrevio = Number(cajaActual.monto_reembolso_exceso || 0);
  const nuevoReembolso = reembolsoPrevio + transferido;
  const obsActual = cajaActual.observaciones ? `${cajaActual.observaciones} · ` : '';
  const nuevaObs = nota ? `${obsActual}${nota}` : cajaActual.observaciones || null;

  const payload = {
    estado: 'Terminada',
    monto_reembolso_exceso: nuevoReembolso,
    fecha_termino: new Date().toISOString().slice(0, 10),
    observaciones: nuevaObs
  };

  if (db && tablaSupabaseCajasDisponible === true && !esIdLocalOSemilla(idCaja)) {
    btn.disabled = true;
    btn.textContent = 'Terminando...';
    const res = await db.from('caja_chica').update(payload).eq('id', idCaja).select().single();
    btn.disabled = false;
    btn.textContent = 'Dar por Terminada la Caja';

    if (res.error) {
      errEl.textContent = `Error al dar término a la caja: ${res.error.message}`;
      errEl.classList.remove('hidden');
      return;
    }
    cerrarModalTerminoCaja();
    await cargarDatosCajaChica();
    return;
  }

  cajasCache = cajasCache.map((c) => (String(c.id) === String(idCaja) ? { ...c, ...payload } : c));
  guardarCajasLocal(cajasCache);
  cerrarModalTerminoCaja();
  renderizarTodoCajaChica();
});

document.getElementById('form-modal-rendicion')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-rend-error');
  const btn = document.getElementById('btn-guardar-modal-rend');
  errEl.classList.add('hidden');

  const idEdicion = document.getElementById('rend-id').value.trim();
  const cajaId = document.getElementById('rend-caja-id').value;
  const fechaBoleta = document.getElementById('rend-fecha').value;
  const codigoProyecto = document.getElementById('rend-proyecto').value.trim().toUpperCase();
  const tipoDocumento = document.getElementById('rend-tipo-doc').value;
  const numeroDocumento = document.getElementById('rend-numero').value.trim();
  const monto = Math.round(Number(document.getElementById('rend-monto').value));
  const detalleGasto = document.getElementById('rend-detalle').value.trim();
  const origenCombustible = document.getElementById('rend-es-combustible').checked;
  const combustibleRef = document.getElementById('rend-comb-ref').value.trim();

  const cajaSel = cajasCache.find((c) => String(c.id) === String(cajaId));
  if (!cajaSel || !fechaBoleta || !codigoProyecto || !numeroDocumento || !detalleGasto || !Number.isFinite(monto) || monto <= 0) {
    errEl.textContent = 'Completa caja chica, fecha real, proyecto a derivar, N° documento, detalle y monto válido.';
    errEl.classList.remove('hidden');
    return;
  }

  const payload = {
    caja_id: cajaSel.id,
    codigo_proyecto: codigoProyecto,
    responsable_nombre: cajaSel.responsable_nombre,
    fecha_boleta: fechaBoleta,
    periodo_cierre: String(fechaBoleta).slice(0, 7) || cajaSel.periodo_apertura || '2026-12',
    tipo_documento: origenCombustible ? 'Vale Combustible' : tipoDocumento,
    numero_documento: numeroDocumento,
    origen_combustible: origenCombustible,
    combustible_ref: combustibleRef || null,
    detalle_gasto: detalleGasto,
    monto
  };

  if (db && tablaSupabaseRendDisponible === true && idEdicion && !esIdLocalOSemilla(idEdicion)) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    const res = await db.from('rendiciones_caja_chica').update(payload).eq('id', idEdicion).select().single();
    btn.disabled = false;
    btn.textContent = 'Guardar Cambios';

    if (res.error) {
      errEl.textContent = `Error al guardar gasto: ${res.error.message}`;
      errEl.classList.remove('hidden');
      return;
    }
    cerrarModalRendicion();
    await cargarDatosCajaChica();
    return;
  }

  if (idEdicion) {
    rendicionesCache = rendicionesCache.map((r) => (String(r.id) === String(idEdicion) ? { ...r, ...payload } : r));
  } else {
    rendicionesCache.unshift({ id: `local-rend-${Date.now()}`, ...payload });
  }
  guardarRendicionesLocal(rendicionesCache);
  cerrarModalRendicion();
  renderizarTodoCajaChica();
});

const sesionActiva = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
if (!sesionActiva || !sesionActiva.rut || sesionActiva.acceso_escritorio === false || !tienePermisoEscritorio('caja_chica')) {
  document.getElementById('bloque-sin-permiso')?.classList.remove('hidden');
} else {
  document.getElementById('bloque-caja-chica')?.classList.remove('hidden');
  cargarTrabajadoresCaja();
  cargarProyectosActivosCaja();
  cargarDatosCajaChica();
}