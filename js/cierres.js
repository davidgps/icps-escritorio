const STORAGE_CIERRES_KEY = 'icps_cierres_mensuales_v1';
const STORAGE_CAJAS_CIERRE_KEY = 'icps_caja_chica_v1';
const STORAGE_REND_CIERRE_KEY = 'icps_rendiciones_caja_chica_v1';
const STORAGE_BITACORAS_CIERRE_KEYS = [
  'icps_terreno_bitacora_v1',
  'icps_bitacora_v1',
  'icps_bitacoras_v1'
];

let cajasCierreCache = [];
let rendicionesCierreCache = [];
let bitacorasCierreCache = [];
let historialCierresCache = [];
let tablaCierresSupabaseOk = null;

iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
renderizarNavEscritorio('cierres.html');

function formatoCLP(valor) {
  const n = Math.round(Number(valor || 0));
  const signo = n < 0 ? '-' : '';
  return `${signo}$${Math.abs(n).toLocaleString('es-CL')}`;
}

function formatoFechaCL(iso) {
  if (!iso) return '—';
  const partes = String(iso).slice(0, 10).split('-');
  if (partes.length !== 3) return String(iso);
  return `${partes[2]}-${partes[1]}-${partes[0]}`;
}

function siguientePeriodoYDiaUno(periodoYYYYMM) {
  const [yStr, mStr] = String(periodoYYYYMM || '2026-12').split('-');
  let anio = Number(yStr || 2026);
  let mes = Number(mStr || 12);
  mes += 1;
  if (mes > 12) {
    mes = 1;
    anio += 1;
  }
  const mm = String(mes).padStart(2, '0');
  const periodoSiguiente = `${anio}-${mm}`;
  const fechaDiaUno = `${periodoSiguiente}-01`;
  return { periodoSiguiente, fechaDiaUno };
}

function leerJsonLocal(clave, fallback = []) {
  try {
    const raw = localStorage.getItem(clave);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch (_) {
    return fallback;
  }
}

function guardarJsonLocal(clave, dato) {
  try {
    localStorage.setItem(clave, JSON.stringify(dato));
  } catch (_) {}
}

function esBitacoraSinTermino(b) {
  if (!b || typeof b !== 'object') return false;
  const estado = String(b.estado_jornada || b.estado || '').trim().toLowerCase();
  return estado !== 'cerrada';
}

function obtenerPeriodoBitacora(b) {
  return String(b?.fecha || b?.periodo || b?.actualizado_en || '').slice(0, 7);
}

function obtenerBitacorasAbiertasPeriodo(periodoSel) {
  return bitacorasCierreCache.filter((b) => {
    const per = obtenerPeriodoBitacora(b);
    return per === periodoSel && esBitacoraSinTermino(b);
  });
}

function rendidoCajaEnCierre(cajaId) {
  return rendicionesCierreCache
    .filter((r) => String(r.caja_id) === String(cajaId))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);
}

function fondoEfectivoCaja(caja) {
  return Number(caja.monto_asignado || 0) + Number(caja.monto_reembolso_exceso || 0);
}

function saldoCaja(caja) {
  return fondoEfectivoCaja(caja) - rendidoCajaEnCierre(caja.id);
}

function actualizarAvisoDia10(periodoSel, bitacorasAbiertas = []) {
  const badge = document.getElementById('cierre-badge-plazo');
  const texto = document.getElementById('cierre-texto-plazo');
  const estadoChip = document.getElementById('cierre-estado-periodo');
  const btnCerrar = document.getElementById('btn-ejecutar-cierre');
  if (!badge || !texto || !estadoChip) return;

  const { periodoSiguiente } = siguientePeriodoYDiaUno(periodoSel);
  const limiteDia10 = `${periodoSiguiente}-10`;
  const hoyStr = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
  const vencidoPlazo10 = hoyStr > limiteDia10;

  if (bitacorasAbiertas.length > 0) {
    const detalleBit = bitacorasAbiertas
      .slice(0, 4)
      .map((b) => `${b.codigo_proyecto || 'SIN-PROY'} (${b.responsable_nombre || b.patente || formatoFechaCL(b.fecha)} · ${b.estado_jornada || 'En Curso'})`)
      .join(' | ');

    badge.textContent = `Cierre Bloqueado: ${bitacorasAbiertas.length} Bitácora(s) Sin Término en ${periodoSel}`;
    texto.textContent = `Debes cerrar las bitácoras pendientes antes de cerrar el mes: ${detalleBit}. Las cajas chicas sin término sí pasan devengadas al día 01.`;
    if (btnCerrar) {
      btnCerrar.disabled = true;
      btnCerrar.className = 'inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm font-bold text-gray-400 bg-gray-800 border border-gray-700 cursor-not-allowed';
    }
  } else {
    badge.textContent = vencidoPlazo10
      ? `Corte Día 10 Cumplido (Límite: ${formatoFechaCL(limiteDia10)})`
      : `Plazo Imponibles Hasta Día 10 (${formatoFechaCL(limiteDia10)})`;

    texto.textContent = vencidoPlazo10
      ? 'Ya superó el día 10 del mes siguiente: corresponde consolidar sueldos imponibles definitivos (sin descontar AFP ni Fonasa) prorrateados por proyecto y devengar saldos abiertos de caja chica al día 01.'
      : 'Aún dentro del plazo hasta el día 10 para incorporar sueldos imponibles definitivos (sin descontar AFP ni Fonasa). Si cierras ahora, las cajas chicas sin término pasan devengadas al día 01 del mes siguiente.';

    if (btnCerrar) {
      btnCerrar.disabled = false;
      btnCerrar.className = 'inline-flex items-center justify-center px-5 py-3 rounded-xl text-sm font-bold text-icps-dark bg-gradient-to-r from-icps-cyan to-icps-green hover:opacity-95 transition';
    }
  }

  const yaCerrado = historialCierresCache.some((h) => String(h.periodo) === String(periodoSel));
  if (bitacorasAbiertas.length > 0) {
    estadoChip.textContent = `Bloqueado (${bitacorasAbiertas.length} bitácora${bitacorasAbiertas.length === 1 ? '' : 's'} sin término)`;
    estadoChip.className = 'px-3 py-1 rounded-full font-bold text-[11px] bg-red-950/70 text-red-300 border border-red-700/70 shrink-0 self-start sm:self-center';
  } else if (yaCerrado) {
    estadoChip.textContent = `Período ${periodoSel} Cerrado`;
    estadoChip.className = 'px-3 py-1 rounded-full font-bold text-[11px] bg-icps-green/15 text-icps-green border border-icps-green/30 shrink-0 self-start sm:self-center';
  } else {
    estadoChip.textContent = `Período ${periodoSel} Abierto`;
    estadoChip.className = 'px-3 py-1 rounded-full font-bold text-[11px] bg-amber-500/15 text-amber-300 border border-amber-500/30 shrink-0 self-start sm:self-center';
  }
}

function renderizarCierre() {
  const periodoSel = (document.getElementById('cierre-periodo')?.value || '2026-12').trim();
  const bitacorasAbiertas = obtenerBitacorasAbiertasPeriodo(periodoSel);
  actualizarAvisoDia10(periodoSel, bitacorasAbiertas);

  const rendDelPeriodo = rendicionesCierreCache.filter((r) => {
    const p = String(r.periodo_cierre || r.fecha_boleta || '').slice(0, 7);
    return p === periodoSel;
  });

  const totalRendido = rendDelPeriodo.reduce((acc, r) => acc + Number(r.monto || 0), 0);
  const combEnCaja = rendDelPeriodo
    .filter((r) => Boolean(r.origen_combustible))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);

  const cajasDelPeriodo = cajasCierreCache.filter((c) => {
    const p = String(c.periodo_apertura || '').slice(0, 7);
    return p === periodoSel;
  });

  const cajasSinTermino = cajasDelPeriodo.filter((c) => c.estado !== 'Terminada');
  const montoADevengar = cajasSinTermino.reduce((acc, c) => {
    const sal = saldoCaja(c);
    return acc + (sal > 0 ? sal : 0);
  }, 0);

  document.getElementById('kpi-cierre-rendido').textContent = formatoCLP(totalRendido);
  document.getElementById('kpi-cierre-rend-cant').textContent = `${rendDelPeriodo.length} documento${rendDelPeriodo.length === 1 ? '' : 's'} en ${periodoSel}`;
  document.getElementById('kpi-cierre-cajas-abiertas').textContent = String(cajasSinTermino.length);
  document.getElementById('kpi-cierre-devengar').textContent = formatoCLP(montoADevengar);
  document.getElementById('kpi-cierre-comb').textContent = formatoCLP(combEnCaja);

  const tbodyCajas = document.getElementById('tabla-cierre-cajas');
  const { fechaDiaUno } = siguientePeriodoYDiaUno(periodoSel);

  if (!cajasDelPeriodo.length) {
    tbodyCajas.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-gray-400">No hay cajas chicas registradas para este período.</td></tr>';
  } else {
    tbodyCajas.innerHTML = cajasDelPeriodo.map((c) => {
      const fondo = fondoEfectivoCaja(c);
      const rend = rendidoCajaEnCierre(c.id);
      const sal = fondo - rend;
      const terminada = c.estado === 'Terminada';

      const badge = terminada
        ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-800 text-gray-300 border border-gray-700">Terminada</span>'
        : '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">Sin Término</span>';

      const accionTexto = terminada
        ? '<span class="text-gray-400 text-[11px]">Ya saldada/terminada</span>'
        : `<span class="text-icps-cyan font-mono text-[11px]">Devenga ${formatoFechaCL(fechaDiaUno)}</span>`;

      return `
        <tr class="hover:bg-gray-900/60">
          <td class="py-3 pr-3 font-bold text-white">${escaparHtml(c.responsable_nombre || '—')}</td>
          <td class="py-3 px-3 font-mono text-gray-300">${escaparHtml(c.periodo_apertura || '—')}</td>
          <td class="py-3 px-3 text-right font-mono text-gray-200">${formatoCLP(fondo)}</td>
          <td class="py-3 px-3 text-right font-mono text-amber-300">${formatoCLP(rend)}</td>
          <td class="py-3 px-3 text-right font-mono font-bold ${sal < 0 ? 'text-red-400' : 'text-icps-green'}">${formatoCLP(sal)}</td>
          <td class="py-3 px-3 text-center">${badge}</td>
          <td class="py-3 pl-3 text-right">${accionTexto}</td>
        </tr>
      `;
    }).join('');
  }

  const tbodyHist = document.getElementById('tabla-historial-cierres');
  if (!historialCierresCache.length) {
    tbodyHist.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-gray-400">Sin cierres mensuales registrados todavía.</td></tr>';
  } else {
    tbodyHist.innerHTML = historialCierresCache.map((h) => `
      <tr class="hover:bg-gray-900/60">
        <td class="py-3 pr-3 font-mono font-bold text-icps-cyan">${escaparHtml(h.periodo)}</td>
        <td class="py-3 px-3 font-mono text-gray-300">${escaparHtml(formatoFechaCL(h.fecha_cierre))}</td>
        <td class="py-3 px-3 text-right font-mono text-amber-300">${formatoCLP(h.total_rendido)}</td>
        <td class="py-3 px-3 text-right font-mono font-bold text-icps-green">${formatoCLP(h.monto_devengado)}</td>
        <td class="py-3 px-3 text-center font-mono text-white">${escaparHtml(h.cajas_traspasadas ?? 0)}</td>
        <td class="py-3 pl-3 text-gray-300">${escaparHtml(h.observacion || '—')}</td>
      </tr>
    `).join('');
  }
}

async function ejecutarCierreMensual() {
  const periodoSel = (document.getElementById('cierre-periodo')?.value || '2026-12').trim();
  if (!periodoSel) return;

  await cargarBitacorasParaCierre();
  const bitacorasAbiertas = obtenerBitacorasAbiertasPeriodo(periodoSel);
  if (bitacorasAbiertas.length > 0) {
    alert(`No se puede cerrar el mes ${periodoSel}: hay ${bitacorasAbiertas.length} bitácora(s) sin término (estado_jornada distinto de Cerrada). Ciérralas en Bitácoras primero.`);
    renderizarCierre();
    return;
  }

  const { periodoSiguiente, fechaDiaUno } = siguientePeriodoYDiaUno(periodoSel);

  const cajasDelPeriodo = cajasCierreCache.filter((c) => String(c.periodo_apertura || '').slice(0, 7) === periodoSel);

  let montoDevengadoTotal = 0;
  let cajasTraspasadasCount = 0;

  cajasCierreCache = cajasCierreCache.map((c) => {
    if (String(c.periodo_apertura || '').slice(0, 7) !== periodoSel || c.estado === 'Terminada') {
      return c;
    }
    const sal = saldoCaja(c);
    const rem = sal > 0 ? sal : 0;
    montoDevengadoTotal += rem;
    cajasTraspasadasCount += 1;

    const marcaDevengo = `Devengado de ${periodoSel} al ${formatoFechaCL(fechaDiaUno)} (saldo ${formatoCLP(rem)})`;
    const obsNueva = c.observaciones ? `${c.observaciones} · ${marcaDevengo}` : marcaDevengo;

    return {
      ...c,
      periodo_apertura: periodoSiguiente,
      monto_asignado: rem > 0 ? rem : Number(c.monto_asignado || 0),
      observaciones: obsNueva
    };
  });

  const rendDelPeriodo = rendicionesCierreCache.filter((r) => {
    const p = String(r.periodo_cierre || r.fecha_boleta || '').slice(0, 7);
    return p === periodoSel;
  });
  const totalRendido = rendDelPeriodo.reduce((acc, r) => acc + Number(r.monto || 0), 0);

  const nuevoCierre = {
    id: `cierre-${periodoSel}-${Date.now()}`,
    periodo: periodoSel,
    periodo_siguiente: periodoSiguiente,
    fecha_devengo: fechaDiaUno,
    fecha_cierre: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }),
    total_rendido: totalRendido,
    monto_devengado: montoDevengadoTotal,
    cajas_traspasadas: cajasTraspasadasCount,
    observacion: cajasTraspasadasCount > 0
      ? `Cerrado sin bloquear por ${cajasTraspasadasCount} caja(s) sin término; saldo devengado al ${formatoFechaCL(fechaDiaUno)}. Boletas conservan su fecha real.`
      : `Cerrado sin cajas chicas pendientes en ${periodoSel}.`
  };

  historialCierresCache = [nuevoCierre, ...historialCierresCache.filter((h) => String(h.periodo) !== periodoSel)];

  guardarJsonLocal(STORAGE_CAJAS_CIERRE_KEY, cajasCierreCache);
  guardarJsonLocal(STORAGE_CIERRES_KEY, historialCierresCache);

  if (db) {
    try {
      await db.from('cierres_mensuales').upsert(nuevoCierre, { onConflict: 'periodo' });
    } catch (_) {}
  }

  renderizarCierre();
  alert(`Cierre del período ${periodoSel} completado. Cajas sin término traspasadas a ${periodoSiguiente} (día 01: ${formatoFechaCL(fechaDiaUno)}).`);
}

async function cargarBitacorasParaCierre() {
  if (db) {
    try {
      const res = await db.from('bitacoras').select('*').order('fecha', { ascending: false });
      if (!res.error && Array.isArray(res.data)) {
        bitacorasCierreCache = res.data;
        return;
      }
    } catch (_) {}
  }

  for (const k of STORAGE_BITACORAS_CIERRE_KEYS) {
    const arr = leerJsonLocal(k, []);
    if (arr.length) {
      bitacorasCierreCache = arr;
      return;
    }
  }
  bitacorasCierreCache = [];
}

async function cargarDatosCierre() {
  cajasCierreCache = leerJsonLocal(STORAGE_CAJAS_CIERRE_KEY, []);
  rendicionesCierreCache = leerJsonLocal(STORAGE_REND_CIERRE_KEY, []);
  historialCierresCache = leerJsonLocal(STORAGE_CIERRES_KEY, []);
  await cargarBitacorasParaCierre();

  if (db) {
    const resCajas = await db.from('caja_chica').select('*');
    if (!resCajas.error && Array.isArray(resCajas.data) && resCajas.data.length > 0) {
      cajasCierreCache = resCajas.data;
      guardarJsonLocal(STORAGE_CAJAS_CIERRE_KEY, cajasCierreCache);
    }

    const resRend = await db.from('rendiciones_caja_chica').select('*');
    if (!resRend.error && Array.isArray(resRend.data) && resRend.data.length > 0) {
      rendicionesCierreCache = resRend.data;
      guardarJsonLocal(STORAGE_REND_CIERRE_KEY, rendicionesCierreCache);
    }

    const resCierres = await db.from('cierres_mensuales').select('*');
    if (!resCierres.error && Array.isArray(resCierres.data)) {
      tablaCierresSupabaseOk = true;
      if (resCierres.data.length > 0) {
        historialCierresCache = resCierres.data;
        guardarJsonLocal(STORAGE_CIERRES_KEY, historialCierresCache);
      }
    } else {
      tablaCierresSupabaseOk = false;
    }
  }

  renderizarCierre();
}

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  cerrarSesionUsuario();
  window.location.href = 'index.html';
});

document.getElementById('cierre-periodo')?.addEventListener('change', renderizarCierre);
document.getElementById('btn-ejecutar-cierre')?.addEventListener('click', ejecutarCierreMensual);

const sesionActiva = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
if (!sesionActiva || !sesionActiva.rut || sesionActiva.acceso_escritorio === false || !tienePermisoEscritorio('cierres')) {
  document.getElementById('bloque-sin-permiso')?.classList.remove('hidden');
} else {
  document.getElementById('bloque-cierres')?.classList.remove('hidden');
  cargarDatosCierre();
}