iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');

const TABLA_CAJAS = 'caja_chica';
const TABLA_RENDICIONES = 'rendiciones_caja_chica';
const TABLA_COMPRAS = 'compras_gastos';
const TABLA_COMBUSTIBLE = 'cargas_combustible';
const TABLA_BITACORAS = 'bitacoras';
const TABLA_PROYECTOS = 'proyectos';
const TABLA_CIERRES = 'cierres_mensuales';

let ciCajas = [];
let ciRendiciones = [];
let ciCompras = [];
let ciCombustible = [];
let ciBitacoras = [];
let ciProyectos = [];
let ciHistorial = [];
let ciTablaCierresDisponible = true;

function ciEsc(v) {
  if (typeof escaparHtml === 'function') return escaparHtml(v ?? '');
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function ciFormatearCLP(n) {
  const num = Number(n || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function ciNormalizarCodigo(c) {
  return String(c || '').trim().toUpperCase().replace(/\s+/g, '');
}

function ciHoyISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function ciPeriodoActual() {
  return ciHoyISO().slice(0, 7);
}

function ciSiguientePeriodo(periodo) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(periodo || '').trim());
  if (!match) return ciPeriodoActual();
  let y = Number(match[1]);
  let m = Number(match[2]) + 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function ciFormatearFecha(iso) {
  if (!iso) return '—';
  const str = String(iso).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return str;
}

function ciVerificarPermiso() {
  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  const bloqueSinPermiso = document.getElementById('bloque-sin-permiso');
  const bloqueCierres = document.getElementById('bloque-cierres');
  const btnSalir = document.getElementById('btn-cerrar-sesion');

  if (!sesion || !sesion.rut || sesion.acceso_escritorio === false) {
    bloqueCierres?.classList.add('hidden');
    bloqueSinPermiso?.classList.remove('hidden');
    btnSalir?.classList.add('hidden');
    return false;
  }

  bloqueSinPermiso?.classList.add('hidden');
  bloqueCierres?.classList.remove('hidden');
  btnSalir?.classList.remove('hidden');
  document.getElementById('desktop-nav')?.classList.remove('hidden');
  if (typeof renderizarNavEscritorio === 'function') {
    renderizarNavEscritorio('cierres.html');
  }
  return true;
}

function ciNormalizarCaja(r) {
  const estadoRaw = String(r.estado || 'Vigente').trim();
  const estado = /terminad|cerrad|liquid/i.test(estadoRaw) ? 'Terminada' : 'Vigente';
  const fondo = Number(r.monto_asignado ?? r.monto_entregado ?? r.monto ?? 0) || 0;
  const reembolso = Number(r.monto_reembolso_exceso ?? r.reembolso_transferido ?? 0) || 0;

  return {
    id: String(r.id),
    codigo_proyecto: ciNormalizarCodigo(r.codigo_proyecto || 'GENERAL') || 'GENERAL',
    responsable: String(r.responsable_nombre || r.responsable || '').trim(),
    rut: String(r.responsable_rut || r.rut || '').trim(),
    periodo: String(r.periodo_apertura || r.periodo || ciHoyISO()).slice(0, 7),
    monto_entregado: Math.round(fondo),
    reembolso_transferido: Math.round(reembolso),
    estado,
    observaciones: String(r.observaciones || '').trim(),
    fecha_termino: r.fecha_termino ? String(r.fecha_termino).slice(0, 10) : ''
  };
}

function ciNormalizarRendicion(r) {
  const fechaStr = String(r.fecha_boleta || r.fecha || r.created_at || ciHoyISO()).slice(0, 10);
  const periodoStr = String(r.periodo_cierre || r.periodo || fechaStr.slice(0, 7) || ciPeriodoActual()).slice(0, 7);
  const tipoDoc = String(r.tipo_documento || 'Boleta').trim();
  const esComb = Boolean(r.origen_combustible ?? r.es_combustible ?? /combustible/i.test(tipoDoc));

  return {
    id: String(r.id),
    caja_id: String(r.caja_id || ''),
    codigo_proyecto: ciNormalizarCodigo(r.codigo_proyecto || 'GENERAL') || 'GENERAL',
    responsable: String(r.responsable_nombre || r.responsable || '').trim(),
    fecha: fechaStr,
    periodo: periodoStr,
    tipo_documento: tipoDoc,
    numero_documento: String(r.numero_documento || '').trim(),
    detalle: String(r.detalle_gasto || r.detalle || r.glosa || '').trim(),
    monto: Math.round(Number(r.monto ?? r.monto_total ?? 0) || 0),
    es_combustible: esComb
  };
}

function ciRendidoCaja(cajaId) {
  return ciRendiciones
    .filter((r) => String(r.caja_id) === String(cajaId))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);
}

function ciSaldoCaja(caja) {
  return Number(caja.monto_entregado || 0) + Number(caja.reembolso_transferido || 0) - ciRendidoCaja(caja.id);
}

async function ciCargarDatos() {
  if (!ciVerificarPermiso()) return;

  if (!db) {
    const tbCajas = document.getElementById('tabla-cierre-cajas');
    if (tbCajas) {
      tbCajas.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs text-red-400">No hay conexión inicializada con Supabase.</td></tr>`;
    }
    return;
  }

  try {
    const [resCajas, resRend, resComp, resComb, resBit, resProy] = await Promise.all([
      db.from(TABLA_CAJAS).select('*'),
      db.from(TABLA_RENDICIONES).select('*'),
      db.from(TABLA_COMPRAS).select('*'),
      db.from(TABLA_COMBUSTIBLE).select('*'),
      db.from(TABLA_BITACORAS).select('*'),
      db.from(TABLA_PROYECTOS).select('*')
    ]);

    ciCajas = !resCajas.error && Array.isArray(resCajas.data) ? resCajas.data.map(ciNormalizarCaja) : [];
    ciRendiciones = !resRend.error && Array.isArray(resRend.data) ? resRend.data.map(ciNormalizarRendicion) : [];
    ciCompras = !resComp.error && Array.isArray(resComp.data) ? resComp.data : [];
    ciCombustible = !resComb.error && Array.isArray(resComb.data) ? resComb.data : [];
    ciBitacoras = !resBit.error && Array.isArray(resBit.data) ? resBit.data : [];
    ciProyectos = !resProy.error && Array.isArray(resProy.data) ? resProy.data : [];

    try {
      const resCierres = await db.from(TABLA_CIERRES).select('*');
      if (resCierres.error) {
        ciTablaCierresDisponible = false;
        ciHistorial = [];
      } else {
        ciTablaCierresDisponible = true;
        ciHistorial = (Array.isArray(resCierres.data) ? resCierres.data : []).sort((a, b) =>
          String(b.periodo || '').localeCompare(String(a.periodo || ''))
        );
      }
    } catch (_) {
      ciTablaCierresDisponible = false;
      ciHistorial = [];
    }

    ciRenderizar();
  } catch (err) {
    const tbCajas = document.getElementById('tabla-cierre-cajas');
    if (tbCajas) {
      tbCajas.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs text-red-400">Error al consultar Supabase: ${ciEsc(err?.message || String(err))}</td></tr>`;
    }
  }
}

function ciActualizarAvisoPlazo(periodo, estaCerrado) {
  const badgePlazo = document.getElementById('cierre-badge-plazo');
  const textoPlazo = document.getElementById('cierre-texto-plazo');
  const estadoEl = document.getElementById('cierre-estado-periodo');

  const hoy = new Date();
  const diaHoy = hoy.getDate();
  const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;

  if (badgePlazo) {
    if (periodo === mesActual && diaHoy <= 10) {
      badgePlazo.textContent = `Ventana Día 10 · Hoy es día ${diaHoy}`;
    } else if (diaHoy > 10) {
      badgePlazo.textContent = `Post-Día 10 · Hoy es día ${diaHoy}`;
    } else {
      badgePlazo.textContent = `Período ${periodo}`;
    }
  }

  if (textoPlazo) {
    textoPlazo.textContent =
      `Plazo hasta el día 10 del mes siguiente para incorporar sueldos imponibles definitivos (sin descontar AFP ni Fonasa) y prorratear Horas Hombre por proyecto (${ciCompras.length} compra(s), ${ciCombustible.length} carga(s) comb., ${ciBitacoras.length} bitácora(s), ${ciProyectos.length} obra(s) cargadas en base).`;
  }

  if (estadoEl) {
    if (estaCerrado) {
      estadoEl.textContent = `Período ${periodo} Cerrado`;
      estadoEl.className = 'px-3 py-1 rounded-full font-bold text-[11px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0 self-start sm:self-center';
    } else {
      estadoEl.textContent = `Período ${periodo} Abierto`;
      estadoEl.className = 'px-3 py-1 rounded-full font-bold text-[11px] bg-amber-500/15 text-amber-200 border border-amber-500/40 shrink-0 self-start sm:self-center';
    }
  }
}

function ciRenderizar() {
  const periodoInput = document.getElementById('cierre-periodo');
  const periodo = (periodoInput?.value || ciPeriodoActual()).trim();
  const periodoSig = ciSiguientePeriodo(periodo);

  const rendPeriodo = ciRendiciones.filter((r) => r.periodo === periodo);
  const totalRendido = rendPeriodo.reduce((acc, r) => acc + Number(r.monto || 0), 0);
  const combPeriodo = rendPeriodo
    .filter((r) => Boolean(r.es_combustible))
    .reduce((acc, r) => acc + Number(r.monto || 0), 0);

  const cajasPeriodo = ciCajas.filter((c) => c.periodo <= periodo);
  const cajasSinTermino = cajasPeriodo.filter((c) => c.estado !== 'Terminada');
  const montoDevengar = cajasSinTermino.reduce((acc, c) => {
    const sal = ciSaldoCaja(c);
    return acc + (sal > 0 ? sal : 0);
  }, 0);

  const cierreExistente = ciHistorial.find((h) => String(h.periodo || '') === periodo);
  ciActualizarAvisoPlazo(periodo, Boolean(cierreExistente));

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setTxt('kpi-cierre-rendido', ciFormatearCLP(totalRendido));
  setTxt('kpi-cierre-rend-cant', `${rendPeriodo.length} documento${rendPeriodo.length === 1 ? '' : 's'} imputado${rendPeriodo.length === 1 ? '' : 's'}`);
  setTxt('kpi-cierre-cajas-abiertas', String(cajasSinTermino.length));
  setTxt('kpi-cierre-devengar', ciFormatearCLP(montoDevengar));
  setTxt('kpi-cierre-comb', ciFormatearCLP(combPeriodo));

  const tbCajas = document.getElementById('tabla-cierre-cajas');
  if (tbCajas) {
    if (!cajasPeriodo.length) {
      tbCajas.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs text-gray-400">No hay cajas chicas registradas hasta el período ${ciEsc(periodo)}.</td></tr>`;
    } else {
      tbCajas.innerHTML = cajasPeriodo.map((c) => {
        const rend = ciRendidoCaja(c.id);
        const sal = ciSaldoCaja(c);
        const terminada = c.estado === 'Terminada';
        const accionTxt = terminada
          ? '<span class="text-[11px] text-gray-400">Sin arrastre (Terminada)</span>'
          : `<span class="text-[11px] font-semibold text-icps-cyan">Devenga ${ciFormatearCLP(sal > 0 ? sal : 0)} al ${ciEsc(periodoSig)}-01</span>`;

        return `
          <tr class="hover:bg-gray-900/60 align-top">
            <td class="py-3 pr-3">
              <div class="font-bold text-white">${ciEsc(c.responsable || 'Sin responsable')}</div>
              ${c.rut ? `<div class="font-mono text-[10px] text-gray-400">${ciEsc(c.rut)}</div>` : ''}
            </td>
            <td class="py-3 px-3 font-mono text-xs text-icps-cyan whitespace-nowrap">${ciEsc(c.periodo)}</td>
            <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">${ciFormatearCLP(c.monto_entregado)}</td>
            <td class="py-3 px-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${ciFormatearCLP(rend)}</td>
            <td class="py-3 px-3 text-right font-mono font-bold whitespace-nowrap ${sal < 0 ? 'text-red-400' : 'text-icps-green'}">${ciFormatearCLP(sal)}</td>
            <td class="py-3 px-3 text-center whitespace-nowrap">
              <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${terminada ? 'bg-gray-700/70 text-gray-200 border border-gray-600' : 'bg-amber-500/15 text-amber-200 border border-amber-500/40'}">
                ${ciEsc(c.estado)}
              </span>
            </td>
            <td class="py-3 pl-3 text-right whitespace-nowrap">${accionTxt}</td>
          </tr>
        `;
      }).join('');
    }
  }

  const tbHist = document.getElementById('tabla-historial-cierres');
  if (tbHist) {
    if (!ciHistorial.length) {
      const msg = !ciTablaCierresDisponible
        ? 'La tabla cierres_mensuales aún no existe en Supabase (el arrastre de cajas abiertas al día 01 igual se puede ejecutar).'
        : 'Sin cierres registrados todavía en Supabase.';
      tbHist.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-xs text-gray-400">${ciEsc(msg)}</td></tr>`;
    } else {
      tbHist.innerHTML = ciHistorial.map((h) => `
        <tr class="hover:bg-gray-900/60 align-top">
          <td class="py-3 pr-3 font-mono font-bold text-icps-cyan whitespace-nowrap">${ciEsc(h.periodo || '—')}</td>
          <td class="py-3 px-3 font-mono text-xs text-gray-300 whitespace-nowrap">${ciEsc(ciFormatearFecha(h.fecha_cierre || h.created_at))}</td>
          <td class="py-3 px-3 text-right font-mono text-amber-300 whitespace-nowrap">${ciFormatearCLP(h.total_rendido ?? h.rendido_mes ?? 0)}</td>
          <td class="py-3 px-3 text-right font-mono text-icps-green whitespace-nowrap">${ciFormatearCLP(h.monto_devengado ?? h.devengado_dia01 ?? 0)}</td>
          <td class="py-3 px-3 text-center font-mono text-xs text-gray-200 whitespace-nowrap">${ciEsc(h.cajas_pasadas ?? 0)}</td>
          <td class="py-3 pl-3 text-xs text-gray-300">${ciEsc(h.observaciones || h.detalle || '—')}</td>
        </tr>
      `).join('');
    }
  }
}

async function ciEjecutarCierre() {
  if (!db) {
    alert('No hay conexión inicializada con Supabase.');
    return;
  }

  const periodo = (document.getElementById('cierre-periodo')?.value || ciPeriodoActual()).trim();
  const periodoSig = ciSiguientePeriodo(periodo);

  const rendPeriodo = ciRendiciones.filter((r) => r.periodo === periodo);
  const totalRendido = rendPeriodo.reduce((acc, r) => acc + Number(r.monto || 0), 0);

  const cajasAbiertas = ciCajas.filter((c) => c.periodo <= periodo && c.estado !== 'Terminada');
  const montoDevengar = cajasAbiertas.reduce((acc, c) => {
    const sal = ciSaldoCaja(c);
    return acc + (sal > 0 ? sal : 0);
  }, 0);

  const ok = confirm(
    `¿Confirmar cierre del período ${periodo}?\n\n` +
    `• Rendiciones del mes: ${ciFormatearCLP(totalRendido)}\n` +
    `• Cajas sin término a devengar: ${cajasAbiertas.length} (${ciFormatearCLP(montoDevengar)} al ${periodoSig}-01)`
  );
  if (!ok) return;

  const btn = document.getElementById('btn-ejecutar-cierre');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Cerrando período...';
  }

  try {
    for (const caja of cajasAbiertas) {
      const marca = `[Devengado cierre ${periodo} -> ${periodoSig}-01]`;
      const obsNueva = caja.observaciones
        ? (caja.observaciones.includes(marca) ? caja.observaciones : `${caja.observaciones} · ${marca}`)
        : marca;

      const { error: errCaja } = await db
        .from(TABLA_CAJAS)
        .update({
          periodo_apertura: periodoSig,
          observaciones: obsNueva
        })
        .eq('id', caja.id);

      if (errCaja) {
        throw new Error(`Error actualizando caja de ${caja.responsable}: ${errCaja.message}`);
      }
    }

    if (ciTablaCierresDisponible) {
      const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
      const { error: errCierre } = await db.from(TABLA_CIERRES).insert({
        periodo,
        fecha_cierre: ciHoyISO(),
        total_rendido: Math.round(totalRendido),
        monto_devengado: Math.round(montoDevengar),
        cajas_pasadas: cajasAbiertas.length,
        cerrado_por: sesion?.nombre_completo || sesion?.rut || 'Escritorio',
        observaciones: `Cierre ${periodo} · Devengo al ${periodoSig}-01 (${cajasAbiertas.length} caja(s))`
      });

      if (errCierre) {
        alert(`Cajas actualizadas, pero no se pudo guardar en ${TABLA_CIERRES}: ${errCierre.message}`);
      }
    }

    await ciCargarDatos();
    alert(`Cierre del período ${periodo} procesado correctamente.`);
  } catch (err) {
    alert(err?.message || String(err));
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Cerrar Mes y Devengar Pendientes';
    }
  }
}

document.getElementById('cierre-periodo')?.addEventListener('change', ciRenderizar);
document.getElementById('btn-ejecutar-cierre')?.addEventListener('click', ciEjecutarCierre);

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  window.location.replace('index.html');
});

ciCargarDatos();