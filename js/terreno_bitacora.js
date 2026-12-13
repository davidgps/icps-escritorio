/* ============================================================================
   MÓDULO TERRENO_BITACORA · SISTEMA ICPS
   1. Estado y utilidades base (con regla RUT chileno)
   2. Sesión, permisos y navegación
   3. Catálogos desde Supabase (proyectos, vehículos, trabajadores) y cálculo HH
   4. Búsquedas interactivas (proyecto, vehículo, responsable, cuadrilla)
   5. Georreferencia no transable (GPS Actual) + Puntos ilimitados + Horas Auto
   6. Persistencia directa en Supabase (bitacoras) y modal
   ============================================================================ */

// --- 1. Estado y utilidades base ---
const estadoBitacora = {
  registros: [],
  proyectos: [],
  vehiculos: [],
  trabajadores: [],
  cuadrilla: [],
  puntosJornada: [],
  gpsActualCapturado: false,
  candidatoCuadrilla: null,
  cargandoCatalogos: null
};

function obtenerClienteDbBit() {
  if (typeof db !== 'undefined' && db) return db;
  if (window.db) return window.db;
  if (window.supabase && typeof SUPABASE_URL !== 'undefined' && typeof SUPABASE_ANON_KEY !== 'undefined') {
    window.db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    return window.db;
  }
  return null;
}

function obtenerFechaHoyChileIso() {
  if (typeof obtenerFechaHoraChile === 'function') {
    return obtenerFechaHoraChile().isoDate;
  }
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const map = {};
  partes.forEach((p) => { map[p.type] = p.value; });
  return `${map.year}-${map.month}-${map.day}`;
}

function normalizarFechaIsoBit(fechaRaw) {
  const m = String(fechaRaw || '').trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : String(fechaRaw || '').slice(0, 10);
}

function escBit(val) {
  if (typeof escaparHtml === 'function') return escaparHtml(val);
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatearCLPBit(monto) {
  const n = Math.round(Number(monto || 0));
  const signo = n < 0 ? '-' : '';
  return `${signo}$${Math.abs(n).toLocaleString('es-CL')}`;
}

function limpiarRutBit(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function calcularDvRutBit(cuerpo) {
  const nums = String(cuerpo || '').replace(/\D/g, '');
  if (!nums) return '';
  let suma = 0;
  let mult = 2;
  for (let i = nums.length - 1; i >= 0; i -= 1) {
    suma += Number(nums[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return '0';
  if (resto === 10) return 'K';
  return String(resto);
}

function validarRutBit(rut) {
  if (typeof validarRutChileno === 'function') return validarRutChileno(rut);
  const limpio = limpiarRutBit(rut);
  if (limpio.length < 2) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo) || Number(cuerpo) <= 0) return false;
  return calcularDvRutBit(cuerpo) === dv;
}

function formatearRutBit(rut) {
  const limpio = limpiarRutBit(rut);
  if (!limpio) return '';
  if (limpio.length === 1) return limpio;
  if (typeof formatearRutPuntos === 'function') {
    return formatearRutPuntos(limpio);
  }
  const cuerpo = limpio.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const dv = limpio.slice(-1);
  return `${cuerpo}-${dv}`;
}

function aplicarMascaraRutEnVivo(input) {
  if (!input) return;
  const limpio = limpiarRutBit(input.value).slice(0, 9);
  input.value = limpio.length >= 2 ? formatearRutBit(limpio) : limpio;
}

function normalizarTextoBit(txt) {
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizarPatenteBit(pat) {
  if (typeof limpiarPatente6 === 'function') return limpiarPatente6(pat);
  return String(pat || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
}

function normalizarCodigoProyBit(cod) {
  if (typeof normalizarCodigoProyecto === 'function') return normalizarCodigoProyecto(cod);
  return String(cod || '').trim().toUpperCase().replace(/\s+/g, '');
}

function obtenerCodigoProyectoObj(p) {
  return normalizarCodigoProyBit(
    p?.codigo_proyecto || p?.codigo || p?.cod_proyecto || p?.id_proyecto || p?.id || ''
  );
}

function obtenerNombreProyectoObj(p) {
  return String(
    p?.nombre_proyecto || p?.nombre || p?.titulo || p?.descripcion || p?.obra || ''
  ).trim();
}

function obtenerNombreTrabajadorObj(t) {
  return String(
    t?.nombre_completo || t?.nombre || t?.nombres || t?.full_name || ''
  ).trim();
}

function obtenerRutTrabajadorObj(t) {
  return formatearRutBit(t?.rut || t?.run || t?.rut_trabajador || '');
}

function obtenerCargoTrabajadorObj(t) {
  return String(t?.cargo || t?.rol || t?.especialidad || t?.puesto || '').trim();
}

function obtenerMaximoPersonasVehiculo(tipoVehiculo) {
  const txt = String(tipoVehiculo || '').toLowerCase();
  if (txt.includes('camion') || txt.includes('camión') || txt.includes('pluma') || txt.includes('grua') || txt.includes('grúa')) {
    return 3;
  }
  return 5;
}

function mostrarAlertaBit(msg, esError = false) {
  const el = document.getElementById('bit-alerta');
  if (!el) return;
  el.textContent = msg;
  el.className = esError
    ? 'rounded-xl border px-4 py-3 text-xs bg-red-950/60 border-red-700 text-red-200'
    : 'rounded-xl border px-4 py-3 text-xs bg-emerald-950/50 border-emerald-700/60 text-emerald-200';
  el.classList.remove('hidden');
}

function esBitacoraCerradaEnAlerta(b) {
  const estado = String(b?.estado_jornada || 'En Curso').trim().toLowerCase();
  if (estado === 'cerrada') return true;
  const pts = Array.isArray(b?.puntos_json) ? b.puntos_json : [];
  const ultimo = pts.length ? pts[pts.length - 1] : null;
  const tipoUltimo = String(ultimo?.tipo || b?.tipo_hito || '').trim().toLowerCase();
  return tipoUltimo.includes('cierre') || tipoUltimo.includes('término') || tipoUltimo.includes('termino');
}

function asegurarContenedorAlertaAnteriores() {
  let box = document.getElementById('bit-alerta-abiertas-anteriores');
  if (box) return box;

  const ancla =
    document.getElementById('bit-alerta') ||
    document.getElementById('tabla-bitacoras')?.closest('section, div.rounded-2xl') ||
    document.getElementById('bloque-bitacoras');

  if (!ancla || !ancla.parentNode) return null;

  box = document.createElement('div');
  box.id = 'bit-alerta-abiertas-anteriores';
  box.className = 'hidden mb-4';
  ancla.parentNode.insertBefore(box, ancla);
  return box;
}

function renderizarAlertaBitacorasAbiertasAnteriores() {
  const box = asegurarContenedorAlertaAnteriores();
  if (!box) return;

  const hoyChile = obtenerFechaHoyChileIso();
  const abiertasAnteriores = estadoBitacora.registros.filter((b) => {
    const fechaBit = normalizarFechaIsoBit(b.fecha);
    return !esBitacoraCerradaEnAlerta(b) && fechaBit && fechaBit < hoyChile;
  });

  if (!abiertasAnteriores.length) {
    box.innerHTML = '';
    box.classList.add('hidden');
    return;
  }

  box.className = 'rounded-2xl border border-amber-500/50 bg-amber-950/40 px-4 py-3.5 text-xs text-amber-100 space-y-2.5 mb-4';
  box.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="font-bold text-amber-300 text-sm">
        Aviso: Hay ${abiertasAnteriores.length} bitácora(s) abierta(s) de días anteriores a hoy (${escBit(hoyChile)})
      </div>
      <span class="text-[11px] font-mono text-amber-200/80">Requiere revisión / cierre administrativo</span>
    </div>
    <div class="space-y-1.5">
      ${abiertasAnteriores.map((b) => {
        const fechaBit = normalizarFechaIsoBit(b.fecha);
        const codProy = normalizarCodigoProyBit(b.codigo_proyecto);
        const pat = normalizarPatenteBit(b.patente);
        const resp = b.responsable_nombre || 'Sin responsable';
        const rut = formatearRutBit(b.responsable_rut || '');
        const ultEst = b.ultimo_estado ? ` · ${b.ultimo_estado}` : '';
        return `
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-950/75 border border-amber-800/50 px-3 py-2">
            <div class="min-w-0">
              <span class="font-mono font-bold text-amber-300">${escBit(fechaBit)}</span>
              <span class="mx-1.5 text-gray-500">|</span>
              <strong class="text-white">${escBit(resp)}</strong>
              ${rut ? `<span class="font-mono text-[10px] text-gray-400">(${escBit(rut)})</span>` : ''}
              <span class="mx-1.5 text-gray-500">·</span>
              <span class="font-mono text-icps-cyan">${escBit(codProy || 'SIN-OBRA')}</span>
              ${pat ? `<span class="font-mono text-gray-300">· ${escBit(pat)}</span>` : ''}
              <span class="text-[11px] text-amber-200/80">${escBit(ultEst)}</span>
            </div>
            <button type="button" data-abrir-pendiente="${escBit(b.id)}"
              class="btn-abrir-pendiente px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 border border-amber-400/50 text-[11px] font-bold shrink-0">
              Revisar / Cerrar
            </button>
          </div>
        `;
      }).join('')}
    </div>
  `;

  box.querySelectorAll('.btn-abrir-pendiente').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idBuscado = btn.getAttribute('data-abrir-pendiente');
      const fila = estadoBitacora.registros.find((x) => String(x.id) === String(idBuscado));
      if (fila) void abrirModalBitacora(fila);
    });
  });

  box.classList.remove('hidden');
}

function bloquearCamposGpsEnModal() {
  ['bit-punto-lat', 'bit-punto-lng'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.readOnly = true;
    el.setAttribute('readonly', 'readonly');
    el.setAttribute('aria-readonly', 'true');
  });
}

// --- 2. Sesión, permisos y navegación ---
function inicializarEncabezadoYPermisos() {
  if (typeof iniciarRelojChile === 'function') iniciarRelojChile('live-clock');
  if (typeof aplicarEncabezadoUsuario === 'function') aplicarEncabezadoUsuario('header-user-name');
  if (typeof renderizarNavEscritorio === 'function') renderizarNavEscritorio('terreno_bitacora.html');

  document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
    if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
    window.location.href = 'index.html';
  });

  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  const sinPermiso =
    !sesion ||
    !sesion.rut ||
    sesion.acceso_escritorio === false ||
    (typeof tienePermisoEscritorio === 'function' && !tienePermisoEscritorio('bitacoras'));

  if (sinPermiso) {
    document.getElementById('bloque-sin-permiso')?.classList.remove('hidden');
    return false;
  }

  document.getElementById('bloque-bitacoras')?.classList.remove('hidden');
  return true;
}

// --- 3. Catálogos desde Supabase y cálculo HH ---
function horaAMinutos(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function fechaHoraAMinutosAbsolutos(fechaIso, hhmm, fechaBaseIso = '') {
  const mins = horaAMinutos(hhmm);
  if (mins == null) return null;
  const fStr = normalizarFechaIsoBit(fechaIso || fechaBaseIso);
  const mFecha = fStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!mFecha) return mins;
  const utcMs = Date.UTC(Number(mFecha[1]), Number(mFecha[2]) - 1, Number(mFecha[3]));
  return Math.round(utcMs / 60000) + mins;
}

function calcularHorasAutomaticasDesdePuntos(puntos, horaEventoFallback = '', fechaBaseFallback = '') {
  const lista = Array.isArray(puntos) ? puntos : [];
  const marcas = lista
    .map((p) => {
      const mAbs = fechaHoraAMinutosAbsolutos(p?.fecha, p?.hora, fechaBaseFallback);
      const mSolo = horaAMinutos(p?.hora);
      return { mAbs, mSolo };
    })
    .filter((x) => x.mSolo != null);

  if (marcas.length >= 2) {
    const tieneFechasEnPuntos = lista.some((p) => Boolean(normalizarFechaIsoBit(p?.fecha)));
    if (tieneFechasEnPuntos && marcas.every((x) => x.mAbs != null)) {
      const diffMin = marcas[marcas.length - 1].mAbs - marcas[0].mAbs;
      return Math.round(Math.max(0, diffMin / 60) * 100) / 100;
    }
    const inicio = marcas[0].mSolo;
    let fin = marcas[marcas.length - 1].mSolo;
    if (fin < inicio) fin += 24 * 60;
    const diffHoras = Math.max(0, (fin - inicio) / 60);
    return Math.round(diffHoras * 100) / 100;
  }

  if (marcas.length === 1 && horaEventoFallback) {
    const mEv = horaAMinutos(horaEventoFallback);
    if (mEv != null && mEv !== marcas[0].mSolo) {
      let diff = mEv - marcas[0].mSolo;
      if (diff < 0) diff += 24 * 60;
      return Math.round((diff / 60) * 100) / 100;
    }
  }

  return 0;
}

function calcularCostoHoraTrabajador(trabajador, usarReal = false) {
  if (!trabajador) return 0;
  const sueldoImponible = Number(trabajador.sueldo_imponible || 0);
  const sueldoBase = usarReal
    ? sueldoImponible
    : Number(trabajador.sueldo_aprox || sueldoImponible || 0);
  const horasMes = Number(trabajador.horas_mensuales || 180) || 180;
  return sueldoBase > 0 ? sueldoBase / horasMes : 0;
}

function buscarTrabajadorPorRutONombre(rut, nombre) {
  const rutLimpio = limpiarRutBit(rut);
  const nomLimpio = normalizarTextoBit(nombre);
  return estadoBitacora.trabajadores.find((t) => {
    const tRut = limpiarRutBit(obtenerRutTrabajadorObj(t));
    const tNom = normalizarTextoBit(obtenerNombreTrabajadorObj(t));
    return (rutLimpio && tRut === rutLimpio) || (nomLimpio && tNom === nomLimpio);
  }) || null;
}

function obtenerHorasFilaBitacora(fila) {
  const puntos = Array.isArray(fila?.puntos_json) ? fila.puntos_json : [];
  if (puntos.length >= 2) {
    return calcularHorasAutomaticasDesdePuntos(puntos, fila?.hora_evento || '', fila?.fecha || '');
  }
  return Math.max(0, Number(fila?.horas_imputadas || 0));
}

function calcularCostosFilaBitacora(fila) {
  const horas = obtenerHorasFilaBitacora(fila);
  const participantes = [];

  if (fila.responsable_nombre || fila.responsable_rut) {
    participantes.push({ rut: fila.responsable_rut, nombre: fila.responsable_nombre });
  }
  if (Array.isArray(fila.cuadrilla_json)) {
    fila.cuadrilla_json.forEach((p) => {
      if (p && (p.rut || p.nombre)) participantes.push(p);
    });
  }
  if (!participantes.length) {
    const cant = Math.max(1, Number(fila.cantidad_cuadrilla || 1));
    for (let i = 0; i < cant; i += 1) participantes.push({});
  }

  let est = 0;
  let real = 0;
  participantes.forEach((p) => {
    const tr = buscarTrabajadorPorRutONombre(p.rut, p.nombre);
    est += horas * calcularCostoHoraTrabajador(tr, false);
    real += horas * calcularCostoHoraTrabajador(tr, true);
  });

  return { horas, estimado: Math.round(est), real: Math.round(real) };
}

function poblarFiltroProyectosBitacora() {
  const sel = document.getElementById('filtro-bit-proyecto');
  if (!sel) return;
  const prev = sel.value;
  const opts = estadoBitacora.proyectos.map((p) => {
    const cod = obtenerCodigoProyectoObj(p);
    const nom = obtenerNombreProyectoObj(p);
    return `<option value="${escBit(cod)}">${escBit(cod)}${nom ? ` · ${escBit(nom)}` : ''}</option>`;
  }).join('');
  sel.innerHTML = '<option value="">Todos los proyectos</option>' + opts;
  if (prev) sel.value = prev;
}

async function cargarCatalogosBitacora(forzarRecarga = false) {
  if (estadoBitacora.cargandoCatalogos && !forzarRecarga) {
    return estadoBitacora.cargandoCatalogos;
  }

  const ejecutarLectura = async () => {
    const cliente = obtenerClienteDbBit();
    if (!cliente) {
      estadoBitacora.proyectos = [];
      estadoBitacora.vehiculos = [];
      estadoBitacora.trabajadores = [];
      poblarFiltroProyectosBitacora();
      mostrarAlertaBit('No hay conexión con el cliente de Supabase.', true);
      return;
    }

    const [resProy, resVeh, resTrab] = await Promise.all([
      cliente.from('proyectos').select('*'),
      cliente.from('vehiculos').select('*'),
      cliente.from('trabajadores').select('*')
    ]);

    if (resProy.error) {
      estadoBitacora.proyectos = [];
      mostrarAlertaBit(`Error leyendo proyectos desde Supabase: ${resProy.error.message}`, true);
    } else {
      estadoBitacora.proyectos = Array.isArray(resProy.data)
        ? [...resProy.data].sort((a, b) =>
            obtenerCodigoProyectoObj(a).localeCompare(obtenerCodigoProyectoObj(b), 'es')
          )
        : [];
    }

    if (resVeh.error) {
      estadoBitacora.vehiculos = [];
      mostrarAlertaBit(`Error leyendo vehículos desde Supabase: ${resVeh.error.message}`, true);
    } else {
      estadoBitacora.vehiculos = Array.isArray(resVeh.data)
        ? resVeh.data
            .filter((v) => v && normalizarPatenteBit(v.patente))
            .map((v) => ({
              ...v,
              patente: normalizarPatenteBit(v.patente),
              tipo_vehiculo: v.tipo_vehiculo || 'Camioneta',
              marca: v.marca || '',
              modelo: v.modelo || ''
            }))
            .sort((a, b) => a.patente.localeCompare(b.patente, 'es'))
        : [];
    }

    if (resTrab.error) {
      estadoBitacora.trabajadores = [];
      mostrarAlertaBit(`Error leyendo trabajadores desde Supabase: ${resTrab.error.message}`, true);
    } else {
      estadoBitacora.trabajadores = Array.isArray(resTrab.data)
        ? resTrab.data
            .map((t) => ({
              ...t,
              rut: obtenerRutTrabajadorObj(t),
              nombre_completo: obtenerNombreTrabajadorObj(t),
              cargo: obtenerCargoTrabajadorObj(t)
            }))
            .filter((t) => t.nombre_completo || t.rut)
            .sort((a, b) => a.nombre_completo.localeCompare(b.nombre_completo, 'es'))
        : [];
    }

    poblarFiltroProyectosBitacora();
  };

  estadoBitacora.cargandoCatalogos = ejecutarLectura().finally(() => {
    estadoBitacora.cargandoCatalogos = null;
  });

  return estadoBitacora.cargandoCatalogos;
}

// --- 4. Búsquedas interactivas (proyecto, vehículo, responsable, cuadrilla) ---
function ocultarTodasLasSugerenciasBit() {
  [
    'sugerencias-bit-proyecto',
    'sugerencias-bit-vehiculo',
    'sugerencias-bit-resp-rut',
    'sugerencias-bit-resp-nom',
    'sugerencias-bit-cuadrilla'
  ].forEach((id) => document.getElementById(id)?.classList.add('hidden'));
}

function seleccionarProyectoEnModal(cod, nombre = '', ubicacion = '', mostrarEnCajaComoNombre = true) {
  const codNorm = normalizarCodigoProyBit(cod);
  const match = estadoBitacora.proyectos.find((p) => obtenerCodigoProyectoObj(p) === codNorm);
  const nomFinal = nombre || obtenerNombreProyectoObj(match);
  const dirFinal = ubicacion || match?.direccion_proyecto || match?.ubicacion || '';

  const inputHidden = document.getElementById('bit-proyecto');
  const inputBuscar = document.getElementById('bit-proyecto-buscar');
  if (inputHidden) inputHidden.value = codNorm;
  if (inputBuscar) {
    inputBuscar.value = mostrarEnCajaComoNombre && nomFinal ? `${codNorm} · ${nomFinal}` : codNorm;
  }

  const detEl = document.getElementById('bit-proyecto-detalle');
  if (detEl) {
    detEl.textContent = nomFinal ? `${codNorm} · ${nomFinal}${dirFinal ? ` (${dirFinal})` : ''}` : codNorm;
  }
  ocultarTodasLasSugerenciasBit();
}

async function buscarProyectosEnModal() {
  const input = document.getElementById('bit-proyecto-buscar');
  const box = document.getElementById('sugerencias-bit-proyecto');
  if (!input || !box) return;

  if (!estadoBitacora.proyectos.length) {
    await cargarCatalogosBitacora();
  }

  const textoCrudo = String(input.value || '');
  const sinPrefijoSeleccionado = textoCrudo.includes('·')
    ? textoCrudo.split('·').slice(1).join('·').trim() || textoCrudo.split('·')[0].trim()
    : textoCrudo;
  const q = normalizarTextoBit(sinPrefijoSeleccionado);
  const qCompacto = q.replace(/[^a-z0-9]/g, '');

  const matches = estadoBitacora.proyectos.filter((p) => {
    if (!q) return true;
    const cod = normalizarTextoBit(obtenerCodigoProyectoObj(p));
    const nom = normalizarTextoBit(obtenerNombreProyectoObj(p));
    const dir = normalizarTextoBit(p?.direccion_proyecto || p?.ubicacion || p?.cliente || '');
    const combinado = `${cod} ${nom} ${dir}`;
    return (
      combinado.includes(q) ||
      (qCompacto && combinado.replace(/[^a-z0-9]/g, '').includes(qCompacto))
    );
  }).slice(0, 25);

  if (!matches.length) {
    box.innerHTML = `<div class="px-3 py-2 text-gray-400">Sin proyectos en Supabase que coincidan (${estadoBitacora.proyectos.length} cargados).</div>`;
    box.classList.remove('hidden');
    return;
  }

  box.innerHTML = matches.map((p, idx) => {
    const cod = obtenerCodigoProyectoObj(p);
    const nom = obtenerNombreProyectoObj(p);
    return `
      <button type="button" data-idx="${idx}"
        class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2 border-b border-gray-800/60 last:border-b-0">
        <span class="font-mono font-bold text-icps-cyan shrink-0">${escBit(cod || 'SIN-COD')}</span>
        <span class="text-gray-200 truncate text-right">${escBit(nom || 'Obra sin nombre')}</span>
      </button>
    `;
  }).join('');

  box.querySelectorAll('button[data-idx]').forEach((btn) => {
    btn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const p = matches[Number(btn.getAttribute('data-idx'))];
      if (!p) return;
      seleccionarProyectoEnModal(
        obtenerCodigoProyectoObj(p),
        obtenerNombreProyectoObj(p),
        p?.direccion_proyecto || p?.ubicacion || '',
        true
      );
    });
  });

  box.classList.remove('hidden');
}

function seleccionarVehiculoEnModal(veh) {
  if (!veh) return;
  const pat = normalizarPatenteBit(veh.patente);
  const tipo = veh.tipo_vehiculo || 'Camioneta';
  const maxP = obtenerMaximoPersonasVehiculo(tipo);
  document.getElementById('bit-vehiculo').value = pat;
  document.getElementById('bit-vehiculo-buscar').value = pat;
  const detEl = document.getElementById('bit-vehiculo-detalle');
  if (detEl) detEl.textContent = [tipo, veh.marca, veh.modelo].filter(Boolean).join(' · ') || pat;
  document.getElementById('bit-tope-cuadrilla-info')?.setAttribute('data-max-veh', String(maxP));
  actualizarTopeCuadrillaUI();
  ocultarTodasLasSugerenciasBit();
}

async function buscarVehiculosEnModal() {
  const input = document.getElementById('bit-vehiculo-buscar');
  const box = document.getElementById('sugerencias-bit-vehiculo');
  if (!input || !box) return;

  if (!estadoBitacora.vehiculos.length) {
    await cargarCatalogosBitacora();
  }

  const q = normalizarTextoBit(input.value);
  const qPat = normalizarPatenteBit(input.value).toLowerCase();

  const matches = estadoBitacora.vehiculos.filter((v) => {
    if (!q) return true;
    const pat = normalizarTextoBit(v.patente);
    const desc = normalizarTextoBit(`${v.tipo_vehiculo || ''} ${v.marca || ''} ${v.modelo || ''}`);
    return pat.includes(q) || (qPat && pat.includes(qPat)) || desc.includes(q);
  }).slice(0, 15);

  if (!matches.length) {
    box.innerHTML = `<div class="px-3 py-2 text-gray-400">Sin vehículos en Supabase que coincidan (${estadoBitacora.vehiculos.length} cargados).</div>`;
    box.classList.remove('hidden');
    return;
  }

  box.innerHTML = matches.map((v, idx) => {
    const pat = normalizarPatenteBit(v.patente);
    const desc = [v.tipo_vehiculo || 'Camioneta', v.marca, v.modelo].filter(Boolean).join(' · ');
    return `
      <button type="button" data-idx="${idx}"
        class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2 border-b border-gray-800/60 last:border-b-0">
        <span class="font-mono font-bold text-icps-cyan shrink-0">${escBit(pat)}</span>
        <span class="text-gray-200 truncate text-right">${escBit(desc)}</span>
      </button>
    `;
  }).join('');

  box.querySelectorAll('button[data-idx]').forEach((btn) => {
    btn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      seleccionarVehiculoEnModal(matches[Number(btn.getAttribute('data-idx'))]);
    });
  });

  box.classList.remove('hidden');
}

function sincronizarResponsableInfo() {
  const rutRaw = document.getElementById('bit-rut-resp')?.value || '';
  const rutVal = limpiarRutBit(rutRaw);
  const nomVal = normalizarTextoBit(document.getElementById('bit-nombre-resp')?.value || '');
  const infoEl = document.getElementById('bit-resp-info');
  if (!infoEl) return;

  const tr = estadoBitacora.trabajadores.find((t) => {
    const tRut = limpiarRutBit(obtenerRutTrabajadorObj(t));
    const tNom = normalizarTextoBit(obtenerNombreTrabajadorObj(t));
    return (rutVal && tRut === rutVal) || (nomVal && tNom === nomVal);
  });

  if (tr) {
    infoEl.className = 'text-[11px] text-emerald-300 -mt-1';
    infoEl.textContent = `${obtenerNombreTrabajadorObj(tr)} · RUT ${obtenerRutTrabajadorObj(tr)}${obtenerCargoTrabajadorObj(tr) ? ` · ${obtenerCargoTrabajadorObj(tr)}` : ''}`;
    return;
  }

  if (rutVal.length >= 8 && !validarRutBit(rutRaw)) {
    infoEl.className = 'text-[11px] text-red-400 font-semibold -mt-1';
    infoEl.textContent = `RUT ${formatearRutBit(rutRaw)} inválido (dígito verificador no corresponde).`;
    return;
  }

  infoEl.textContent = '';
}

async function mostrarSugerenciasTrabajador(inputRutId, inputNomId, boxId, porRut, alElegir) {
  const inputRut = document.getElementById(inputRutId);
  const inputNom = document.getElementById(inputNomId);
  const box = document.getElementById(boxId);
  if (!box) return;

  if (!estadoBitacora.trabajadores.length) {
    await cargarCatalogosBitacora();
  }

  const qRut = limpiarRutBit(inputRut?.value || '').toLowerCase();
  const qNom = normalizarTextoBit(inputNom?.value || '');
  const query = porRut ? qRut : qNom;

  const matches = estadoBitacora.trabajadores.filter((t) => {
    if (!query) return true;
    const tRut = limpiarRutBit(obtenerRutTrabajadorObj(t)).toLowerCase();
    const tNom = normalizarTextoBit(obtenerNombreTrabajadorObj(t));
    const tCargo = normalizarTextoBit(obtenerCargoTrabajadorObj(t));
    return (
      tRut.includes(query) ||
      tNom.includes(query) ||
      tCargo.includes(query) ||
      (qRut && tRut.includes(qRut)) ||
      (qNom && tNom.includes(qNom))
    );
  }).slice(0, 25);

  if (!matches.length) {
    box.innerHTML = `<div class="px-3 py-2 text-gray-400">Sin trabajadores en Supabase que coincidan (${estadoBitacora.trabajadores.length} cargados).</div>`;
    box.classList.remove('hidden');
    return;
  }

  box.innerHTML = matches.map((t, idx) => {
    const nom = obtenerNombreTrabajadorObj(t);
    const rut = obtenerRutTrabajadorObj(t);
    const cargo = obtenerCargoTrabajadorObj(t);
    return `
      <button type="button" data-idx="${idx}"
        class="w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2 border-b border-gray-800/60 last:border-b-0">
        <div class="min-w-0">
          <div class="font-semibold text-white truncate">${escBit(nom || rut)}</div>
          ${cargo ? `<div class="text-[10px] text-gray-400 truncate">${escBit(cargo)}</div>` : ''}
        </div>
        <span class="font-mono text-[11px] text-icps-cyan shrink-0">${escBit(rut)}</span>
      </button>
    `;
  }).join('');

  box.querySelectorAll('button[data-idx]').forEach((btn) => {
    btn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const tr = matches[Number(btn.getAttribute('data-idx'))];
      if (tr) alElegir(tr, inputRut, inputNom, box);
    });
  });

  box.classList.remove('hidden');
}

function obtenerTopeActualModal() {
  const topEl = document.getElementById('bit-tope-cuadrilla-info');
  if (topEl && topEl.getAttribute('data-max-veh')) {
    return Number(topEl.getAttribute('data-max-veh'));
  }
  const pat = normalizarPatenteBit(document.getElementById('bit-vehiculo')?.value || '');
  const veh = estadoBitacora.vehiculos.find((v) => normalizarPatenteBit(v.patente) === pat);
  return obtenerMaximoPersonasVehiculo(veh?.tipo_vehiculo || 'Camioneta');
}

function actualizarTopeCuadrillaUI() {
  const maxPersonas = obtenerTopeActualModal();
  const maxAcompanantes = Math.max(0, maxPersonas - 1);
  const infoEl = document.getElementById('bit-tope-cuadrilla-info');
  if (infoEl) {
    infoEl.textContent = `Tope permitido para este vehículo: ${maxPersonas} personas en total (responsable + hasta ${maxAcompanantes} acompañantes).`;
  }

  if (estadoBitacora.cuadrilla.length > maxAcompanantes) {
    estadoBitacora.cuadrilla = estadoBitacora.cuadrilla.slice(0, maxAcompanantes);
  }

  const cntEl = document.getElementById('bit-contador-cuadrilla');
  if (cntEl) cntEl.textContent = `${1 + estadoBitacora.cuadrilla.length} / ${maxPersonas} personas`;

  const box = document.getElementById('bit-lista-cuadrilla');
  if (!box) return;

  if (!estadoBitacora.cuadrilla.length) {
    box.innerHTML = '<span class="text-[11px] text-gray-500">Sin acompañantes agregados (solo responsable).</span>';
    return;
  }

  box.innerHTML = estadoBitacora.cuadrilla.map((p, idx) => `
    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-800 border border-gray-700 text-[11px] text-gray-200">
      ${escBit(p.nombre || p.rut)}${p.rut ? ` <span class="font-mono text-[10px] text-icps-cyan">(${escBit(p.rut)})</span>` : ''}
      <button type="button" data-rem-cuad="${idx}" class="text-red-400 hover:text-red-200 font-bold">×</button>
    </span>
  `).join('');

  box.querySelectorAll('[data-rem-cuad]').forEach((btn) => {
    btn.addEventListener('click', () => {
      estadoBitacora.cuadrilla.splice(Number(btn.getAttribute('data-rem-cuad')), 1);
      actualizarTopeCuadrillaUI();
    });
  });
}

// --- 5. Georreferencia no transable (GPS Actual) + Puntos ilimitados + Horas Auto ---
function construirUrlGoogleMapsDesdeDatos(lat, lng, lugar) {
  const tieneCoords =
    lat != null &&
    lng != null &&
    String(lat).trim() !== '' &&
    String(lng).trim() !== '' &&
    !Number.isNaN(Number(lat)) &&
    !Number.isNaN(Number(lng));

  if (tieneCoords) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`)}`;
  }

  const textoLugar = String(lugar || '').trim();
  if (textoLugar) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(textoLugar)}`;
  }

  return '';
}

function construirUrlGoogleMaps(fila) {
  const puntos = Array.isArray(fila?.puntos_json) ? fila.puntos_json : [];
  const ultimoConUbicacion = [...puntos].reverse().find(
    (p) => (p.latitud != null && p.longitud != null && p.latitud !== '' && p.longitud !== '') || p.lugar
  );
  if (ultimoConUbicacion) {
    return construirUrlGoogleMapsDesdeDatos(
      ultimoConUbicacion.latitud,
      ultimoConUbicacion.longitud,
      ultimoConUbicacion.lugar
    );
  }
  return construirUrlGoogleMapsDesdeDatos(fila?.latitud, fila?.longitud, fila?.ubicacion_texto);
}

function actualizarEnlaceMapsModal() {
  const link = document.getElementById('btn-abrir-maps-modal');
  if (!link) return;

  const url = construirUrlGoogleMapsDesdeDatos(
    document.getElementById('bit-punto-lat')?.value,
    document.getElementById('bit-punto-lng')?.value,
    document.getElementById('bit-punto-lugar')?.value
  );

  if (url) {
    link.href = url;
    link.classList.remove('opacity-40', 'pointer-events-none');
  } else {
    link.href = '#';
    link.classList.add('opacity-40', 'pointer-events-none');
  }
}

function refrescarHorasCalculadasModal() {
  const badge = document.getElementById('bit-horas-calculadas-badge');
  const cntBadge = document.getElementById('bit-contador-puntos-badge');
  if (cntBadge) {
    cntBadge.textContent = String(estadoBitacora.puntosJornada.length);
  }
  if (!badge) return;
  const horaEv = document.getElementById('bit-hora')?.value || '';
  const fechaBase = document.getElementById('bit-fecha')?.value || '';
  const horas = calcularHorasAutomaticasDesdePuntos(estadoBitacora.puntosJornada, horaEv, fechaBase);
  badge.textContent = `${horas.toLocaleString('es-CL', { maximumFractionDigits: 2 })} h`;
}

function siguienteEtiquetaPuntoTrabajo() {
  const existentes = estadoBitacora.puntosJornada.filter((p) =>
    /^Punto de Trabajo(\s+#?\d+)?$/i.test(String(p?.tipo || '').trim())
  ).length;
  return `Punto de Trabajo #${existentes + 1}`;
}

function limpiarCamposGpsParaSiguientePunto() {
  const latEl = document.getElementById('bit-punto-lat');
  const lngEl = document.getElementById('bit-punto-lng');
  if (latEl) latEl.value = '';
  if (lngEl) lngEl.value = '';
  bloquearCamposGpsEnModal();
  estadoBitacora.gpsActualCapturado = false;
  actualizarEnlaceMapsModal();
}

function renderizarPuntosJornadaModal() {
  const box = document.getElementById('bit-lista-puntos');
  if (!box) return;

  if (!estadoBitacora.puntosJornada.length) {
    box.innerHTML = '<p class="text-[11px] text-amber-300/90">Presiona <strong>GPS Actual</strong> para fijar el <strong>Inicio / Asistencia</strong> sin poder alterarlo, y agrega todos los puntos del día hasta el <strong>Término / Cierre</strong>.</p>';
    refrescarHorasCalculadasModal();
    return;
  }

  const fechaBase = normalizarFechaIsoBit(document.getElementById('bit-fecha')?.value || '');

  box.innerHTML = estadoBitacora.puntosJornada.map((pt, idx) => {
    const tieneCoords =
      pt.latitud != null && pt.longitud != null && pt.latitud !== '' && pt.longitud !== '' &&
      !Number.isNaN(Number(pt.latitud)) && !Number.isNaN(Number(pt.longitud));
    const gpsTxt = tieneCoords
      ? `${Number(pt.latitud).toFixed(6)}, ${Number(pt.longitud).toFixed(6)} (GPS bloqueado)`
      : (pt.lugar ? 'Referencia lugar' : 'Sin GPS');
    const urlMaps = construirUrlGoogleMapsDesdeDatos(pt.latitud, pt.longitud, pt.lugar);
    const fechaPt = normalizarFechaIsoBit(pt?.fecha);
    const fechaTag = fechaPt && fechaPt !== fechaBase ? `[${fechaPt}] ` : '';

    return `
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-950/90 border border-gray-800 px-3 py-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-2 min-w-0">
          <span class="font-mono text-[10px] text-gray-500">${idx + 1}.</span>
          <span class="font-mono font-bold text-icps-cyan">${escBit(fechaTag)}${escBit(pt.hora || '--:--')}</span>
          <span class="font-bold text-white">${escBit(pt.tipo || 'Punto')}</span>
          <span class="font-mono text-gray-400">${escBit(gpsTxt)}</span>
          ${pt.lugar ? `<span class="text-gray-200">${escBit(pt.lugar)}</span>` : ''}
        </div>
        <div class="flex items-center gap-2 shrink-0">
          ${urlMaps ? `
            <a href="${escBit(urlMaps)}" target="_blank" rel="noopener noreferrer"
              class="px-2 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-[10px] font-semibold">
              Google Maps
            </a>
          ` : ''}
          <button type="button" data-rem-pto="${idx}" class="text-red-400 hover:text-red-200 font-bold px-1">×</button>
        </div>
      </div>
    `;
  }).join('');

  box.querySelectorAll('[data-rem-pto]').forEach((btn) => {
    btn.addEventListener('click', () => {
      estadoBitacora.puntosJornada.splice(Number(btn.getAttribute('data-rem-pto')), 1);
      renderizarPuntosJornadaModal();
    });
  });

  refrescarHorasCalculadasModal();
}

function obtenerNombreProyectoBit(cod) {
  const c = normalizarCodigoProyBit(cod);
  const p = estadoBitacora.proyectos.find((item) => obtenerCodigoProyectoObj(item) === c);
  return obtenerNombreProyectoObj(p);
}

function renderizarBitacoras() {
  renderizarAlertaBitacorasAbiertasAnteriores();

  const proyFiltro = normalizarCodigoProyBit(document.getElementById('filtro-bit-proyecto')?.value || '');
  const hitoFiltro = (document.getElementById('filtro-bit-hito')?.value || '').trim();
  const txtFiltro = normalizarTextoBit(document.getElementById('filtro-bit-texto')?.value || '');

  const filtradas = estadoBitacora.registros.filter((b) => {
    if (proyFiltro && normalizarCodigoProyBit(b.codigo_proyecto) !== proyFiltro) return false;
    if (hitoFiltro && String(b.tipo_hito || '') !== hitoFiltro) return false;
    if (!txtFiltro) return true;
    const cuadStr = Array.isArray(b.cuadrilla_json)
      ? b.cuadrilla_json.map((x) => `${x.nombre || ''} ${x.rut || ''}`).join(' ')
      : '';
    const ptosStr = Array.isArray(b.puntos_json)
      ? b.puntos_json.map((p) => `${p.fecha || ''} ${p.tipo || ''} ${p.hora || ''} ${p.lugar || ''}`).join(' ')
      : '';
    const nomProy = obtenerNombreProyectoBit(b.codigo_proyecto);
    return (
      normalizarTextoBit(b.codigo_proyecto).includes(txtFiltro) ||
      normalizarTextoBit(nomProy).includes(txtFiltro) ||
      normalizarTextoBit(b.patente).includes(txtFiltro) ||
      normalizarTextoBit(b.responsable_nombre).includes(txtFiltro) ||
      limpiarRutBit(b.responsable_rut).includes(limpiarRutBit(txtFiltro)) ||
      normalizarTextoBit(b.ubicacion_texto).includes(txtFiltro) ||
      normalizarTextoBit(b.detalle_faena).includes(txtFiltro) ||
      normalizarTextoBit(cuadStr).includes(txtFiltro) ||
      normalizarTextoBit(ptosStr).includes(txtFiltro)
    );
  });

  let horasSum = 0;
  let estSum = 0;
  let realSum = 0;
  let enCursoCount = 0;

  filtradas.forEach((b) => {
    const c = calcularCostosFilaBitacora(b);
    horasSum += c.horas;
    estSum += b.es_estimativo === false ? 0 : c.estimado;
    realSum += b.es_estimativo === false ? c.real : 0;
    if (!esBitacoraCerradaEnAlerta(b)) enCursoCount += 1;
  });

  document.getElementById('kpi-bit-total').textContent = String(filtradas.length);
  document.getElementById('kpi-bit-activas').textContent = `${enCursoCount} en curso`;
  document.getElementById('kpi-bit-horas').textContent = `${horasSum.toLocaleString('es-CL', { maximumFractionDigits: 2 })} h`;
  document.getElementById('kpi-bit-costo-est').textContent = formatearCLPBit(estSum);
  document.getElementById('kpi-bit-costo-real').textContent = formatearCLPBit(realSum);

  const tbody = document.getElementById('tabla-bitacoras');
  if (!tbody) return;

  if (!filtradas.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-gray-400">No hay registros de bitácora en Supabase para el filtro actual.</td></tr>';
    return;
  }

  tbody.innerHTML = filtradas.map((b) => {
    const c = calcularCostosFilaBitacora(b);
    const codProy = normalizarCodigoProyBit(b.codigo_proyecto);
    const nomProy = obtenerNombreProyectoBit(codProy);
    const acompNombres = Array.isArray(b.cuadrilla_json)
      ? b.cuadrilla_json.map((p) => (p.nombre && p.rut ? `${p.nombre} (${p.rut})` : (p.nombre || p.rut))).filter(Boolean).join(', ')
      : '';
    const puntos = Array.isArray(b.puntos_json) ? b.puntos_json : [];
    const urlMaps = construirUrlGoogleMaps(b);
    const montoMostrar = b.es_estimativo === false ? c.real : c.estimado;
    const etiquetaMonto = b.es_estimativo === false ? 'Cierre real' : 'Estimativo';
    const fechaFila = normalizarFechaIsoBit(b.fecha);

    const puntosHtml = puntos.length
      ? puntos.map((pt, i) => {
          const u = construirUrlGoogleMapsDesdeDatos(pt.latitud, pt.longitud, pt.lugar);
          const tieneCoords =
            pt.latitud != null && pt.longitud != null && pt.latitud !== '' && pt.longitud !== '' &&
            !Number.isNaN(Number(pt.latitud)) && !Number.isNaN(Number(pt.longitud));
          const coordTxt = tieneCoords ? `${Number(pt.latitud).toFixed(6)}, ${Number(pt.longitud).toFixed(6)}` : '';
          const fechaPt = normalizarFechaIsoBit(pt?.fecha);
          const fechaLbl = fechaPt && fechaPt !== fechaFila ? `${fechaPt} ` : '';
          return `
            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span class="font-mono text-[10px] text-gray-500">${i + 1}.</span>
              <span class="font-mono text-icps-cyan">${escBit(fechaLbl)}${escBit(pt.hora || '--:--')}</span>
              <span class="font-semibold text-white">${escBit(pt.tipo || 'Punto')}</span>
              ${coordTxt ? `<span class="font-mono text-[10px] text-gray-400">[${escBit(coordTxt)}]</span>` : ''}
              ${pt.lugar ? `<span class="text-gray-300">· ${escBit(pt.lugar)}</span>` : ''}
              ${u ? `<a href="${escBit(u)}" target="_blank" rel="noopener noreferrer" class="text-emerald-300 underline text-[10px]">Maps</a>` : ''}
            </div>
          `;
        }).join('')
      : `<div class="text-gray-300 text-[11px]">${escBit(b.ubicacion_texto || 'Sin puntos registrados')}</div>`;

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pl-4 pr-3 whitespace-nowrap">
          <div class="font-mono font-bold text-icps-cyan">${escBit(b.tipo_hito || 'Hito')}</div>
          <div class="font-mono text-[11px] text-gray-300">${escBit(b.fecha || '')} ${b.hora_evento ? `· ${escBit(String(b.hora_evento).slice(0, 5))}` : ''}</div>
          <div class="text-[10px] text-gray-400 mt-0.5">${escBit(b.estado_jornada || 'En Curso')} · ${escBit(b.origen || 'Escritorio')}</div>
        </td>
        <td class="py-3 px-3">
          <div class="font-mono font-bold text-white">${escBit(codProy)}</div>
          ${nomProy ? `<div class="text-[11px] text-icps-cyan">${escBit(nomProy)}</div>` : ''}
        </td>
        <td class="py-3 px-3">
          <div class="font-mono font-bold text-white">${escBit(normalizarPatenteBit(b.patente))} <span class="font-sans font-normal text-gray-400">(${escBit(b.tipo_vehiculo || 'Camioneta')})</span></div>
          <div class="text-gray-200 mt-0.5">Resp: <strong>${escBit(b.responsable_nombre || '')}</strong> <span class="font-mono text-[10px] text-gray-400">${escBit(formatearRutBit(b.responsable_rut || ''))}</span></div>
          <div class="text-[11px] text-gray-400 mt-0.5">Cuadrilla (${escBit(b.cantidad_cuadrilla || 1)} pers.): ${escBit(acompNombres || 'Solo responsable')}</div>
        </td>
        <td class="py-3 px-3 space-y-1">
          <div class="space-y-1">${puntosHtml}</div>
          ${urlMaps ? `
            <a href="${escBit(urlMaps)}" target="_blank" rel="noopener noreferrer"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40 text-[10px] font-semibold">
              Google Maps
            </a>
          ` : ''}
          ${b.detalle_faena ? `<div class="text-gray-300 text-[11px]">${escBit(b.detalle_faena)}</div>` : ''}
        </td>
        <td class="py-3 px-3 text-right font-mono whitespace-nowrap">
          <div class="text-white font-bold">${c.horas} h</div>
          <div class="text-amber-300 font-bold">${formatearCLPBit(montoMostrar)}</div>
          <div class="text-[10px] text-gray-400">${etiquetaMonto}</div>
        </td>
        <td class="py-3 pl-3 pr-4 text-right whitespace-nowrap">
          <button type="button" data-edit-bit="${escBit(b.id)}"
            class="btn-edit-bit px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 text-[11px] font-semibold">
            Modificar
          </button>
          <button type="button" data-del-bit="${escBit(b.id)}" data-del-lbl="${escBit(`${codProy} · ${b.tipo_hito || ''}`)}"
            class="btn-del-bit ml-1 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-edit-bit').forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = estadoBitacora.registros.find((x) => String(x.id) === String(btn.getAttribute('data-edit-bit')));
      if (found) void abrirModalBitacora(found);
    });
  });

  tbody.querySelectorAll('.btn-del-bit').forEach((btn) => {
    btn.addEventListener('click', () => {
      void eliminarBitacora(btn.getAttribute('data-del-bit'), btn.getAttribute('data-del-lbl') || '');
    });
  });
}

// --- 6. Persistencia directa en Supabase y modal ---
async function cargarBitacoras() {
  const cliente = obtenerClienteDbBit();
  if (!cliente) {
    estadoBitacora.registros = [];
    renderizarBitacoras();
    mostrarAlertaBit('No se pudo conectar con Supabase para leer bitácoras.', true);
    return;
  }

  const { data, error } = await cliente.from('bitacoras').select('*').order('fecha', { ascending: false });
  if (error) {
    estadoBitacora.registros = [];
    renderizarBitacoras();
    mostrarAlertaBit(`Error leyendo bitacoras en Supabase (${error.code || 'error'}): ${error.message}`, true);
    return;
  }

  estadoBitacora.registros = Array.isArray(data) ? data : [];
  renderizarBitacoras();
}

async function eliminarBitacora(id, etiqueta = '') {
  if (!confirm(`¿Eliminar el registro de bitácora ${etiqueta || id}?`)) return;
  const cliente = obtenerClienteDbBit();
  if (!cliente) {
    mostrarAlertaBit('No hay conexión con Supabase para eliminar el registro.', true);
    return;
  }

  const { error } = await cliente.from('bitacoras').delete().eq('id', id);
  if (error) {
    mostrarAlertaBit(`Error al eliminar en Supabase: ${error.message}`, true);
    return;
  }

  await cargarBitacoras();
  mostrarAlertaBit('Registro eliminado en Supabase.', false);
}

async function abrirModalBitacora(fila = null) {
  const modal = document.getElementById('modal-bitacora');
  const errEl = document.getElementById('modal-bit-error');
  if (!modal) return;
  errEl.classList.add('hidden');
  ocultarTodasLasSugerenciasBit();
  estadoBitacora.candidatoCuadrilla = null;
  estadoBitacora.gpsActualCapturado = false;

  if (!estadoBitacora.proyectos.length || !estadoBitacora.vehiculos.length || !estadoBitacora.trabajadores.length) {
    await cargarCatalogosBitacora();
  }

  const hoy = obtenerFechaHoyChileIso();
  const ahora = new Date().toTimeString().slice(0, 5);

  if (fila) {
    const fechaFila = fila.fecha ? normalizarFechaIsoBit(fila.fecha) : hoy;
    document.getElementById('bit-id').value = fila.id;
    document.getElementById('bit-fecha').value = fechaFila;
    document.getElementById('bit-hora').value = fila.hora_evento ? String(fila.hora_evento).slice(0, 5) : ahora;
    document.getElementById('bit-hito').value = fila.tipo_hito || 'Inicio / Asistencia';
    seleccionarProyectoEnModal(fila.codigo_proyecto, '', '', true);

    const patFila = normalizarPatenteBit(fila.patente);
    const vehMatch = estadoBitacora.vehiculos.find((v) => normalizarPatenteBit(v.patente) === patFila) || {
      patente: patFila,
      tipo_vehiculo: fila.tipo_vehiculo || 'Camioneta'
    };
    seleccionarVehiculoEnModal(vehMatch);

    document.getElementById('bit-rut-resp').value = formatearRutBit(fila.responsable_rut || '');
    document.getElementById('bit-nombre-resp').value = fila.responsable_nombre || '';
    document.getElementById('bit-punto-tipo').value = 'Punto de Trabajo';
    const ptoFechaEl = document.getElementById('bit-punto-fecha');
    if (ptoFechaEl) ptoFechaEl.value = hoy;
    document.getElementById('bit-punto-hora').value = ahora;
    document.getElementById('bit-punto-lat').value = '';
    document.getElementById('bit-punto-lng').value = '';
    document.getElementById('bit-punto-lugar').value = '';
    document.getElementById('bit-detalle').value = fila.detalle_faena || '';
    document.getElementById('bit-estado').value = fila.estado_jornada || 'En Curso';
    document.getElementById('bit-modo-hh').value = fila.es_estimativo === false ? 'real' : 'estimativo';
    estadoBitacora.cuadrilla = Array.isArray(fila.cuadrilla_json) ? [...fila.cuadrilla_json] : [];
    estadoBitacora.puntosJornada = Array.isArray(fila.puntos_json) ? [...fila.puntos_json] : [];
    document.getElementById('modal-bit-titulo').textContent = `Modificar Registro / Faena (${normalizarCodigoProyBit(fila.codigo_proyecto)})`;
    document.getElementById('btn-guardar-modal-bit').textContent = 'Guardar Cambios';
  } else {
    document.getElementById('bit-id').value = '';
    document.getElementById('bit-fecha').value = hoy;
    document.getElementById('bit-hora').value = ahora;
    document.getElementById('bit-hito').value = 'Inicio / Asistencia';

    document.getElementById('bit-proyecto').value = '';
    document.getElementById('bit-proyecto-buscar').value = '';
    document.getElementById('bit-proyecto-detalle').textContent = '';

    document.getElementById('bit-vehiculo').value = '';
    document.getElementById('bit-vehiculo-buscar').value = '';
    document.getElementById('bit-vehiculo-detalle').textContent = '';
    document.getElementById('bit-tope-cuadrilla-info')?.setAttribute('data-max-veh', '5');

    document.getElementById('bit-rut-resp').value = '';
    document.getElementById('bit-nombre-resp').value = '';
    document.getElementById('bit-buscar-cuad-rut').value = '';
    document.getElementById('bit-buscar-cuad-nom').value = '';
    document.getElementById('bit-punto-tipo').value = 'Inicio / Asistencia';
    const ptoFechaEl = document.getElementById('bit-punto-fecha');
    if (ptoFechaEl) ptoFechaEl.value = hoy;
    document.getElementById('bit-punto-hora').value = ahora;
    document.getElementById('bit-punto-lat').value = '';
    document.getElementById('bit-punto-lng').value = '';
    document.getElementById('bit-punto-lugar').value = '';
    document.getElementById('bit-detalle').value = '';
    document.getElementById('bit-estado').value = 'En Curso';
    document.getElementById('bit-modo-hh').value = 'estimativo';
    estadoBitacora.cuadrilla = [];
    estadoBitacora.puntosJornada = [];
    document.getElementById('modal-bit-titulo').textContent = 'Crear Faena / Registro en Terreno';
    document.getElementById('btn-guardar-modal-bit').textContent = 'Guardar Registro';
  }

  bloquearCamposGpsEnModal();
  sincronizarResponsableInfo();
  actualizarTopeCuadrillaUI();
  renderizarPuntosJornadaModal();
  actualizarEnlaceMapsModal();
  modal.classList.remove('hidden');
}

function cerrarModalBitacora() {
  ocultarTodasLasSugerenciasBit();
  document.getElementById('modal-bitacora')?.classList.add('hidden');
}

function enlazarEventos() {
  bloquearCamposGpsEnModal();

  ['bit-punto-lat', 'bit-punto-lng'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.readOnly = true;
    ['keydown', 'paste', 'drop', 'contextmenu'].forEach((evName) => {
      el.addEventListener(evName, (ev) => {
        ev.preventDefault();
      });
    });
  });

  document.getElementById('btn-abrir-modal-bitacora')?.addEventListener('click', () => {
    void abrirModalBitacora(null);
  });
  document.getElementById('btn-cerrar-modal-bit')?.addEventListener('click', cerrarModalBitacora);
  document.getElementById('btn-cancelar-modal-bit')?.addEventListener('click', cerrarModalBitacora);

  document.getElementById('btn-refrescar-bitacoras')?.addEventListener('click', async () => {
    await cargarCatalogosBitacora(true);
    await cargarBitacoras();
  });

  document.getElementById('filtro-bit-proyecto')?.addEventListener('change', renderizarBitacoras);
  document.getElementById('filtro-bit-hito')?.addEventListener('change', renderizarBitacoras);
  document.getElementById('filtro-bit-texto')?.addEventListener('input', renderizarBitacoras);
  document.getElementById('bit-hora')?.addEventListener('change', refrescarHorasCalculadasModal);
  document.getElementById('bit-fecha')?.addEventListener('change', renderizarPuntosJornadaModal);

  document.getElementById('bit-punto-tipo')?.addEventListener('change', (e) => {
    const val = String(e.target.value || '').toLowerCase();
    const selEstado = document.getElementById('bit-estado');
    if (selEstado && (val.includes('cierre') || val.includes('término') || val.includes('termino'))) {
      selEstado.value = 'Cerrada';
    }
  });

  const abrirSugerenciaRespPorRut = (e) => {
    if (e && (e.type === 'input' || e.type === 'keyup')) {
      aplicarMascaraRutEnVivo(e.target);
    }
    sincronizarResponsableInfo();
    void mostrarSugerenciasTrabajador('bit-rut-resp', 'bit-nombre-resp', 'sugerencias-bit-resp-rut', true, (tr, iRut, iNom, box) => {
      if (iRut) iRut.value = obtenerRutTrabajadorObj(tr);
      if (iNom) iNom.value = obtenerNombreTrabajadorObj(tr);
      sincronizarResponsableInfo();
      box.classList.add('hidden');
    });
  };

  const abrirSugerenciaRespPorNombre = () => {
    sincronizarResponsableInfo();
    void mostrarSugerenciasTrabajador('bit-rut-resp', 'bit-nombre-resp', 'sugerencias-bit-resp-nom', false, (tr, iRut, iNom, box) => {
      if (iRut) iRut.value = obtenerRutTrabajadorObj(tr);
      if (iNom) iNom.value = obtenerNombreTrabajadorObj(tr);
      sincronizarResponsableInfo();
      box.classList.add('hidden');
    });
  };

  const abrirSugerenciaCuadPorRut = (e) => {
    if (e && (e.type === 'input' || e.type === 'keyup')) {
      aplicarMascaraRutEnVivo(e.target);
    }
    estadoBitacora.candidatoCuadrilla = null;
    void mostrarSugerenciasTrabajador('bit-buscar-cuad-rut', 'bit-buscar-cuad-nom', 'sugerencias-bit-cuadrilla', true, (tr, iRut, iNom, box) => {
      estadoBitacora.candidatoCuadrilla = { rut: obtenerRutTrabajadorObj(tr), nombre: obtenerNombreTrabajadorObj(tr) || 'Trabajador' };
      if (iRut) iRut.value = obtenerRutTrabajadorObj(tr);
      if (iNom) iNom.value = obtenerNombreTrabajadorObj(tr);
      box.classList.add('hidden');
    });
  };

  const abrirSugerenciaCuadPorNombre = () => {
    estadoBitacora.candidatoCuadrilla = null;
    void mostrarSugerenciasTrabajador('bit-buscar-cuad-rut', 'bit-buscar-cuad-nom', 'sugerencias-bit-cuadrilla', false, (tr, iRut, iNom, box) => {
      estadoBitacora.candidatoCuadrilla = { rut: obtenerRutTrabajadorObj(tr), nombre: obtenerNombreTrabajadorObj(tr) || 'Trabajador' };
      if (iRut) iRut.value = obtenerRutTrabajadorObj(tr);
      if (iNom) iNom.value = obtenerNombreTrabajadorObj(tr);
      box.classList.add('hidden');
    });
  };

  const proyInput = document.getElementById('bit-proyecto-buscar');
  ['input', 'keyup', 'focus', 'click'].forEach((evName) => {
    proyInput?.addEventListener(evName, (e) => {
      if (evName === 'input' || evName === 'keyup') {
        const raw = String(e.target.value || '');
        const parteCodigo = raw.split('·')[0];
        document.getElementById('bit-proyecto').value = normalizarCodigoProyBit(parteCodigo);
      }
      void buscarProyectosEnModal();
    });
  });

  const vehInput = document.getElementById('bit-vehiculo-buscar');
  ['input', 'keyup', 'focus', 'click'].forEach((evName) => {
    vehInput?.addEventListener(evName, (e) => {
      if (evName === 'input' || evName === 'keyup') {
        const pat = normalizarPatenteBit(e.target.value);
        e.target.value = pat;
        document.getElementById('bit-vehiculo').value = pat;
        const veh = estadoBitacora.vehiculos.find((v) => normalizarPatenteBit(v.patente) === pat);
        if (veh) {
          document.getElementById('bit-vehiculo-detalle').textContent = [veh.tipo_vehiculo, veh.marca, veh.modelo].filter(Boolean).join(' · ');
          document.getElementById('bit-tope-cuadrilla-info')?.setAttribute('data-max-veh', String(obtenerMaximoPersonasVehiculo(veh.tipo_vehiculo)));
          actualizarTopeCuadrillaUI();
        }
      }
      void buscarVehiculosEnModal();
    });
  });

  const respRutInput = document.getElementById('bit-rut-resp');
  ['input', 'keyup', 'focus', 'click'].forEach((evName) => {
    respRutInput?.addEventListener(evName, abrirSugerenciaRespPorRut);
  });
  respRutInput?.addEventListener('blur', (e) => {
    const fmt = formatearRutBit(e.target.value);
    if (fmt) e.target.value = fmt;
    sincronizarResponsableInfo();
  });

  const respNomInput = document.getElementById('bit-nombre-resp');
  ['input', 'keyup', 'focus', 'click'].forEach((evName) => {
    respNomInput?.addEventListener(evName, abrirSugerenciaRespPorNombre);
  });

  const cuadRutInput = document.getElementById('bit-buscar-cuad-rut');
  ['input', 'keyup', 'focus', 'click'].forEach((evName) => {
    cuadRutInput?.addEventListener(evName, abrirSugerenciaCuadPorRut);
  });
  cuadRutInput?.addEventListener('blur', (e) => {
    const fmt = formatearRutBit(e.target.value);
    if (fmt) e.target.value = fmt;
  });

  const cuadNomInput = document.getElementById('bit-buscar-cuad-nom');
  ['input', 'keyup', 'focus', 'click'].forEach((evName) => {
    cuadNomInput?.addEventListener(evName, abrirSugerenciaCuadPorNombre);
  });

  document.getElementById('btn-agregar-cuadrilla')?.addEventListener('click', () => {
    const maxPersonas = obtenerTopeActualModal();
    const maxAcompanantes = Math.max(0, maxPersonas - 1);
    if (estadoBitacora.cuadrilla.length >= maxAcompanantes) {
      mostrarAlertaBit(`Este vehículo permite máximo ${maxPersonas} personas en total (incluyendo al responsable).`, true);
      return;
    }

    const inputRut = document.getElementById('bit-buscar-cuad-rut');
    const inputNom = document.getElementById('bit-buscar-cuad-nom');
    const rutDigitado = formatearRutBit(inputRut?.value || '');
    const nomDigitado = String(inputNom?.value || '').trim();

    if (rutDigitado && !validarRutBit(rutDigitado)) {
      mostrarAlertaBit(`El RUT del acompañante (${rutDigitado}) no cumple la regla de dígito verificador.`, true);
      return;
    }

    let persona = estadoBitacora.candidatoCuadrilla;
    if (!persona) {
      const match = estadoBitacora.trabajadores.find((t) => {
        const tRut = limpiarRutBit(obtenerRutTrabajadorObj(t));
        const tNom = normalizarTextoBit(obtenerNombreTrabajadorObj(t));
        return (limpiarRutBit(rutDigitado) && tRut === limpiarRutBit(rutDigitado)) ||
          (normalizarTextoBit(nomDigitado) && tNom === normalizarTextoBit(nomDigitado));
      });
      if (match) {
        persona = { rut: obtenerRutTrabajadorObj(match), nombre: obtenerNombreTrabajadorObj(match) || 'Trabajador' };
      } else if (rutDigitado || nomDigitado) {
        persona = { rut: rutDigitado, nombre: nomDigitado || rutDigitado };
      }
    }

    if (!persona || (!persona.rut && !persona.nombre)) return;
    const yaEsta = estadoBitacora.cuadrilla.some(
      (p) => (limpiarRutBit(persona.rut) && limpiarRutBit(p.rut) === limpiarRutBit(persona.rut)) ||
        (persona.nombre && normalizarTextoBit(p.nombre) === normalizarTextoBit(persona.nombre))
    );
    if (yaEsta) return;

    estadoBitacora.cuadrilla.push(persona);
    estadoBitacora.candidatoCuadrilla = null;
    if (inputRut) inputRut.value = '';
    if (inputNom) inputNom.value = '';
    actualizarTopeCuadrillaUI();
  });

  ['input', 'change'].forEach((evName) => {
    document.getElementById('bit-punto-lugar')?.addEventListener(evName, actualizarEnlaceMapsModal);
  });

  document.getElementById('btn-capturar-gps')?.addEventListener('click', () => {
    const errEl = document.getElementById('modal-bit-error');
    errEl?.classList.add('hidden');

    if (!navigator.geolocation) {
      mostrarAlertaBit('El navegador no soporta geolocalización.', true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        bloquearCamposGpsEnModal();
        document.getElementById('bit-punto-lat').value = pos.coords.latitude.toFixed(6);
        document.getElementById('bit-punto-lng').value = pos.coords.longitude.toFixed(6);
        if (!document.getElementById('bit-punto-hora')?.value) {
          document.getElementById('bit-punto-hora').value = new Date().toTimeString().slice(0, 5);
        }
        estadoBitacora.gpsActualCapturado = true;
        actualizarEnlaceMapsModal();
        mostrarAlertaBit('GPS Actual capturado y bloqueado. Ya puedes abrir Google Maps o agregar el punto.', false);
      },
      (err) => {
        estadoBitacora.gpsActualCapturado = false;
        mostrarAlertaBit(`No se pudo obtener GPS Actual: ${err.message}`, true);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });

  document.getElementById('btn-agregar-punto')?.addEventListener('click', () => {
    const errEl = document.getElementById('modal-bit-error');
    errEl?.classList.add('hidden');

    const latVal = document.getElementById('bit-punto-lat')?.value?.trim() || '';
    const lngVal = document.getElementById('bit-punto-lng')?.value?.trim() || '';

    if (!estadoBitacora.gpsActualCapturado || latVal === '' || lngVal === '') {
      const msg = 'Debes actualizar el GPS Actual para este punto antes de agregarlo (la georreferencia no es transable).';
      if (errEl) {
        errEl.textContent = msg;
        errEl.classList.remove('hidden');
      }
      mostrarAlertaBit(msg, true);
      document.getElementById('btn-capturar-gps')?.focus();
      return;
    }

    const tipoSel = document.getElementById('bit-punto-tipo')?.value || 'Punto de Trabajo';
    const tipoFinal = tipoSel === 'Punto de Trabajo' ? siguienteEtiquetaPuntoTrabajo() : tipoSel;
    const fechaBase = normalizarFechaIsoBit(document.getElementById('bit-fecha')?.value || '') || obtenerFechaHoyChileIso();
    const fechaPunto = normalizarFechaIsoBit(document.getElementById('bit-punto-fecha')?.value || '') || fechaBase;
    const hora = document.getElementById('bit-punto-hora')?.value || new Date().toTimeString().slice(0, 5);
    const lugar = document.getElementById('bit-punto-lugar')?.value?.trim() || '';

    estadoBitacora.puntosJornada.push({
      tipo: tipoFinal,
      fecha: fechaPunto,
      hora,
      latitud: Number(latVal),
      longitud: Number(lngVal),
      lugar
    });

    if (tipoSel === 'Inicio / Asistencia' || tipoSel === 'Salida Base') {
      document.getElementById('bit-punto-tipo').value = 'Punto de Trabajo';
    }

    document.getElementById('bit-punto-hora').value = new Date().toTimeString().slice(0, 5);
    document.getElementById('bit-punto-lugar').value = '';
    limpiarCamposGpsParaSiguientePunto();
    renderizarPuntosJornadaModal();
    mostrarAlertaBit(`Punto "${tipoFinal}" agregado con GPS bloqueado. Recuerda marcar GPS Actual para el próximo punto.`, false);
  });

  document.getElementById('form-modal-bitacora')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('modal-bit-error');
    const btn = document.getElementById('btn-guardar-modal-bit');
    errEl.classList.add('hidden');

    const cliente = obtenerClienteDbBit();
    if (!cliente) {
      errEl.textContent = 'No hay conexión con Supabase para guardar el registro.';
      errEl.classList.remove('hidden');
      return;
    }

    const idEdicion = document.getElementById('bit-id').value.trim();
    const fecha = document.getElementById('bit-fecha').value;
    const horaEvento = document.getElementById('bit-hora').value || null;
    const tipoHito = document.getElementById('bit-hito').value;
    const codigoProyecto = normalizarCodigoProyBit(
      document.getElementById('bit-proyecto').value || String(document.getElementById('bit-proyecto-buscar').value || '').split('·')[0]
    );
    const patente = normalizarPatenteBit(
      document.getElementById('bit-vehiculo').value || document.getElementById('bit-vehiculo-buscar').value
    );
    const rutResp = formatearRutBit(document.getElementById('bit-rut-resp').value.trim());
    const nombreResp = document.getElementById('bit-nombre-resp').value.trim();
    const detalleFaena = document.getElementById('bit-detalle').value.trim() || null;
    const estadoJornada = document.getElementById('bit-estado').value;
    const esEstimativo = document.getElementById('bit-modo-hh').value !== 'real';

    const latActual = document.getElementById('bit-punto-lat')?.value?.trim() || '';
    const lngActual = document.getElementById('bit-punto-lng')?.value?.trim() || '';
    const lugarActual = document.getElementById('bit-punto-lugar')?.value?.trim() || '';
    const fechaPuntoActual = normalizarFechaIsoBit(document.getElementById('bit-punto-fecha')?.value || '') || fecha;
    const horaPuntoActual = document.getElementById('bit-punto-hora')?.value || horaEvento || '';
    const tipoPuntoSel = document.getElementById('bit-punto-tipo')?.value || tipoHito;
    const tipoPuntoActual = tipoPuntoSel === 'Punto de Trabajo' ? siguienteEtiquetaPuntoTrabajo() : tipoPuntoSel;

    const puntosFinales = [...estadoBitacora.puntosJornada];
    if (estadoBitacora.gpsActualCapturado && latActual !== '' && lngActual !== '') {
      puntosFinales.push({
        tipo: tipoPuntoActual,
        fecha: fechaPuntoActual,
        hora: horaPuntoActual,
        latitud: Number(latActual),
        longitud: Number(lngActual),
        lugar: lugarActual
      });
    }

    if (!puntosFinales.length) {
      errEl.textContent = 'Debes capturar y agregar al menos un punto con GPS Actual antes de guardar el registro.';
      errEl.classList.remove('hidden');
      return;
    }

    const primerPunto = puntosFinales[0] || {};
    const ultimoPunto = puntosFinales[puntosFinales.length - 1] || {};
    const latFinal = primerPunto.latitud != null ? primerPunto.latitud : null;
    const lngFinal = primerPunto.longitud != null ? primerPunto.longitud : null;
    const ubicacionTexto =
      puntosFinales.map((p) => [p.fecha && p.fecha !== fecha ? `[${p.fecha}]` : '', p.hora, p.tipo, p.lugar].filter(Boolean).join(' ')).join(' | ') ||
      ultimoPunto.lugar ||
      null;

    const horas = calcularHorasAutomaticasDesdePuntos(puntosFinales, horaEvento || '', fecha);

    const veh = estadoBitacora.vehiculos.find((v) => normalizarPatenteBit(v.patente) === patente);
    const tipoVehiculo = veh?.tipo_vehiculo || 'Camioneta';
    const maxPersonas = obtenerTopeActualModal();
    const totalPersonas = 1 + estadoBitacora.cuadrilla.length;

    if (!fecha || !codigoProyecto || !patente || !rutResp || !nombreResp) {
      errEl.textContent = 'Completa fecha, proyecto, vehículo, RUT y nombre del responsable.';
      errEl.classList.remove('hidden');
      return;
    }

    if (!validarRutBit(rutResp)) {
      errEl.textContent = `El RUT del responsable (${rutResp}) no es válido según la regla de dígito verificador.`;
      errEl.classList.remove('hidden');
      return;
    }

    if (totalPersonas > maxPersonas) {
      errEl.textContent = `La cuadrilla supera el límite de ${maxPersonas} personas para ${tipoVehiculo}.`;
      errEl.classList.remove('hidden');
      return;
    }

    const proyObj = estadoBitacora.proyectos.find((p) => obtenerCodigoProyectoObj(p) === codigoProyecto);
    const basePayload = {
      fecha,
      hora_evento: horaEvento,
      tipo_hito: tipoHito,
      codigo_proyecto: codigoProyecto,
      proyecto_id: proyObj?.id ? String(proyObj.id) : null,
      patente,
      tipo_vehiculo: tipoVehiculo,
      responsable_rut: rutResp,
      responsable_nombre: nombreResp,
      cuadrilla_json: estadoBitacora.cuadrilla,
      puntos_json: puntosFinales,
      cantidad_cuadrilla: totalPersonas,
      horas_calculadas: horas,
      horas_imputadas: horas,
      latitud: latFinal,
      longitud: lngFinal,
      ubicacion_texto: ubicacionTexto,
      detalle_faena: detalleFaena,
      ultimo_estado: tipoHito,
      estado_jornada: estadoJornada,
      es_estimativo: esEstimativo,
      origen: 'Escritorio',
      actualizado_en: new Date().toISOString()
    };

    const costos = calcularCostosFilaBitacora(basePayload);
    const payload = {
      ...basePayload,
      monto_estimado_hh: costos.estimado,
      monto_real_hh: costos.real
    };

    btn.disabled = true;
    btn.textContent = 'Guardando...';
    const idRegistro = idEdicion || `bit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const res = idEdicion
      ? await cliente.from('bitacoras').update(payload).eq('id', idRegistro).select().single()
      : await cliente.from('bitacoras').insert({ id: idRegistro, ...payload }).select().single();
    btn.disabled = false;
    btn.textContent = idEdicion ? 'Guardar Cambios' : 'Guardar Registro';

    if (res.error) {
      errEl.textContent = `Error al guardar en Supabase: ${res.error.message}`;
      errEl.classList.remove('hidden');
      return;
    }

    cerrarModalBitacora();
    await cargarBitacoras();
    mostrarAlertaBit('Registro de bitácora guardado directamente en Supabase.', false);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#bit-proyecto-buscar') && !e.target.closest('#sugerencias-bit-proyecto')) {
      document.getElementById('sugerencias-bit-proyecto')?.classList.add('hidden');
    }
    if (!e.target.closest('#bit-vehiculo-buscar') && !e.target.closest('#sugerencias-bit-vehiculo')) {
      document.getElementById('sugerencias-bit-vehiculo')?.classList.add('hidden');
    }
    if (!e.target.closest('#bit-rut-resp') && !e.target.closest('#sugerencias-bit-resp-rut')) {
      document.getElementById('sugerencias-bit-resp-rut')?.classList.add('hidden');
    }
    if (!e.target.closest('#bit-nombre-resp') && !e.target.closest('#sugerencias-bit-resp-nom')) {
      document.getElementById('sugerencias-bit-resp-nom')?.classList.add('hidden');
    }
    if (
      !e.target.closest('#bit-buscar-cuad-rut') &&
      !e.target.closest('#bit-buscar-cuad-nom') &&
      !e.target.closest('#sugerencias-bit-cuadrilla')
    ) {
      document.getElementById('sugerencias-bit-cuadrilla')?.classList.add('hidden');
    }
  });
}

// --- Arranque ---
enlazarEventos();
if (inicializarEncabezadoYPermisos()) {
  (async () => {
    await cargarCatalogosBitacora(true);
    await cargarBitacoras();
  })();
}