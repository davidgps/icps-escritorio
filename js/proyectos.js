iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');

const STORAGE_RENDICIONES_CAJA_KEY = 'icps_rendiciones_caja_chica_v1';
const STORAGE_BITACORAS_PROY_CLAVES = [
  'icps_terreno_bitacora_v1',
  'icps_bitacora_v1',
  'icps_bitacoras_v1'
];
const TABLAS_COMPRAS_CANDIDATAS = [
  'compras_gastos',
  'facturas_compras',
  'ordenes_compra',
  'gastos_proyecto'
];
const CLAVES_COMPRAS_LOCAL_CANDIDATAS = [
  'icps_compras_gastos_v1',
  'icps_compras_v1',
  'icps_facturas_v1',
  'compras_icps_v1'
];

let todosLosProyectos = [];
let comprasPorProyecto = {};
let cajaChicaPorProyecto = {};
let combustiblePorProyecto = {};
let bitacorasPorProyecto = {};
let filtroTextoObra = '';

function obtenerPaginaActual() {
  const archivo = (window.location.pathname.split('/').pop() || 'index.html').toLowerCase();
  return archivo === '' ? 'index.html' : archivo;
}

function esPaginaLogin() {
  return obtenerPaginaActual() === 'index.html';
}

function irAProyectos() {
  if (!esPaginaLogin()) return;
  window.location.replace('proyectos.html');
}

function irALogin() {
  if (esPaginaLogin()) return;
  window.location.replace('index.html');
}

function formatearCLP(monto) {
  const num = Number(monto || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function normalizarCodigoProyecto(cod) {
  return String(cod || '').trim().toUpperCase().replace(/\s+/g, '');
}

function extraerMontoPresupuesto(p) {
  if (!p || typeof p !== 'object') return 0;

  const clavesConocidas = [
    'proyeccion_gasto',
    'presupuesto_inicial',
    'proyeccion_presupuesto',
    'proyeccion_obra',
    'proyeccion',
    'presupuesto',
    'monto_proyectado',
    'monto_presupuesto',
    'monto'
  ];

  for (const k of clavesConocidas) {
    if (k in p && p[k] !== undefined && p[k] !== null && p[k] !== '') {
      const n = Number(p[k]);
      if (Number.isFinite(n)) return n;
    }
  }

  for (const [k, v] of Object.entries(p)) {
    const lk = String(k).toLowerCase();
    if (lk === 'id' || lk.includes('fecha') || lk.includes('created') || lk.includes('updated')) continue;
    if (lk.includes('proy') || lk.includes('presup') || lk.includes('monto') || lk.includes('total')) {
      if (v !== undefined && v !== null && v !== '' && !Number.isNaN(Number(v))) {
        return Number(v);
      }
    }
  }

  return 0;
}

function extraerMontoRegistro(r) {
  const candidatos = [r?.monto_total, r?.valor, r?.monto, r?.total, r?.neto];
  for (const val of candidatos) {
    if (val !== undefined && val !== null && val !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return 0;
}

function extraerMontoBitacora(b) {
  if (!b || typeof b !== 'object') return 0;
  const preferido = b.es_estimativo === false ? b.monto_real_hh : b.monto_estimado_hh;
  if (preferido !== undefined && preferido !== null && preferido !== '' && Number.isFinite(Number(preferido))) {
    return Number(preferido);
  }
  const fallback = b.es_estimativo === false ? b.monto_estimado_hh : b.monto_real_hh;
  if (fallback !== undefined && fallback !== null && fallback !== '' && Number.isFinite(Number(fallback))) {
    return Number(fallback);
  }
  return extraerMontoRegistro(b);
}

function leerArregloLocal(claves) {
  for (const clave of claves) {
    try {
      const raw = localStorage.getItem(clave);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') {
        for (const v of Object.values(parsed)) {
          if (Array.isArray(v)) return v;
        }
      }
    } catch (_) {}
  }
  return [];
}

function leerRendicionesCajaLocalRespaldo() {
  return leerArregloLocal([STORAGE_RENDICIONES_CAJA_KEY]);
}

async function obtenerComprasFuente() {
  if (!db) return leerArregloLocal(CLAVES_COMPRAS_LOCAL_CANDIDATAS);
  for (const tabla of TABLAS_COMPRAS_CANDIDATAS) {
    try {
      const res = await db.from(tabla).select('*');
      if (!res.error && Array.isArray(res.data)) {
        return res.data;
      }
    } catch (_) {}
  }
  return leerArregloLocal(CLAVES_COMPRAS_LOCAL_CANDIDATAS);
}

async function obtenerCombustibleFuente() {
  if (!db) return [];
  try {
    const res = await db.from('cargas_combustible').select('*');
    if (!res.error && Array.isArray(res.data)) {
      return res.data;
    }
  } catch (_) {}
  return [];
}

async function obtenerBitacorasFuente() {
  if (db) {
    try {
      const res = await db.from('bitacoras').select('*');
      if (!res.error && Array.isArray(res.data)) {
        return res.data;
      }
    } catch (_) {}
  }
  return leerArregloLocal(STORAGE_BITACORAS_PROY_CLAVES);
}

function mostrarErrorLogin(msg) {
  const errEl = document.getElementById('login-error');
  if (!errEl) return;
  errEl.textContent = msg;
  errEl.classList.remove('hidden');
}

function limpiarErrorLogin() {
  const errEl = document.getElementById('login-error');
  if (!errEl) return;
  errEl.textContent = '';
  errEl.classList.add('hidden');
}

function mostrarVistaSegunSesion() {
  const sesion = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
  const bloqueAcceso = document.getElementById('bloque-acceso');
  const bloquePanel = document.getElementById('bloque-panel');
  const nav = document.getElementById('desktop-nav');
  const btnSalir = document.getElementById('btn-cerrar-sesion');

  const tieneSesionValida = Boolean(sesion && sesion.rut && sesion.acceso_escritorio !== false);

  if (esPaginaLogin()) {
    if (tieneSesionValida) {
      irAProyectos();
      return;
    }
    bloquePanel?.classList.add('hidden');
    bloqueAcceso?.classList.remove('hidden');
    nav?.classList.add('hidden');
    btnSalir?.classList.add('hidden');
    aplicarEncabezadoUsuario('header-user-name');
    return;
  }

  if (!tieneSesionValida) {
    irALogin();
    return;
  }

  bloqueAcceso?.classList.add('hidden');
  bloquePanel?.classList.remove('hidden');
  nav?.classList.remove('hidden');
  btnSalir?.classList.remove('hidden');
  aplicarEncabezadoUsuario('header-user-name');
  renderizarNavEscritorio(obtenerPaginaActual());
  cargarProyectosYSaldos();
}

async function autenticarUsuarioEscritorio(rutIngresado, claveIngresada) {
  const rutLimpio = String(rutIngresado || '').replace(/[^0-9kK]/g, '').toUpperCase();
  const rutGuion = rutLimpio.replace(/^(\d+)([0-9K])$/, '$1-$2');
  const pinLimpio = String(claveIngresada || '').trim();

  if (!rutLimpio || !pinLimpio) {
    return { ok: false, mensaje: 'Completa el RUT y la clave / PIN.' };
  }

  if (!db) {
    return { ok: false, mensaje: 'No hay conexión inicializada con Supabase.' };
  }

  const { data, error } = await db.from('trabajadores').select('*');
  if (error) {
    return { ok: false, mensaje: `Error al consultar trabajadores: ${error.message}` };
  }

  const lista = Array.isArray(data) ? data : [];
  const usuario = lista.find((u) => {
    const rutFila = String(u.rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
    return rutFila === rutLimpio;
  }) || null;

  if (!usuario) {
    return { ok: false, mensaje: `RUT ${rutGuion} no encontrado en trabajadores.` };
  }

  if (usuario.activo === false) {
    return { ok: false, mensaje: 'El trabajador está inactivo.' };
  }

  if (usuario.acceso_escritorio === false) {
    return { ok: false, mensaje: 'Este trabajador no tiene habilitado el acceso de escritorio.' };
  }

  const claveGuardada = String(
    usuario.pin_acceso ?? usuario.pin ?? usuario.clave ?? ''
  ).trim();

  if (!claveGuardada || claveGuardada !== pinLimpio) {
    return { ok: false, mensaje: 'Clave / PIN incorrecto.' };
  }

  const sesion = {
    id: usuario.id,
    rut: usuario.rut || rutGuion,
    nombre_completo: usuario.nombre_completo || usuario.nombre || 'Trabajador ICPS',
    rol: usuario.rol || 'Operador',
    acceso_escritorio: true,
    acceso_movil: Boolean(usuario.acceso_movil),
    permisos: usuario.permisos
  };

  if (typeof guardarSesionUsuario === 'function') {
    guardarSesionUsuario(sesion);
  }

  return { ok: true, sesion };
}

document.getElementById('form-acceso')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  limpiarErrorLogin();

  const inputRut = document.getElementById('login-rut');
  const inputClave = document.getElementById('login-clave');
  const btnSubmit = e.currentTarget.querySelector('button[type="submit"]');

  const rutValor = inputRut?.value || '';
  const claveValor = inputClave?.value || '';

  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Validando...';
  }

  const res = await autenticarUsuarioEscritorio(rutValor, claveValor);

  if (btnSubmit) {
    btnSubmit.disabled = false;
    btnSubmit.textContent = 'Ingresar al Escritorio';
  }

  if (!res.ok) {
    mostrarErrorLogin(res.mensaje);
    return;
  }

  if (inputClave) inputClave.value = '';
  if (esPaginaLogin()) {
    irAProyectos();
  } else {
    mostrarVistaSegunSesion();
  }
});

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  irALogin();
});

function mostrarEstadoEnTabla(mensaje, esError = false) {
  const clase = esError ? 'text-red-400' : 'text-gray-400';
  const tbody = document.getElementById('tabla-proyectos') || document.getElementById('dash-tabla-obras');
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs ${clase}">${escaparHtml(mensaje)}</td></tr>`;
  }
  const monitor = document.getElementById('monitor-alertas') || document.getElementById('dash-lista-alertas');
  if (monitor) {
    monitor.innerHTML = `<p class="${clase}">${escaparHtml(mensaje)}</p>`;
  }
}

async function cargarProyectosYSaldos() {
  if (!db) {
    mostrarEstadoEnTabla('No hay conexión con Supabase (revisa js/config.js).', true);
    return;
  }

  try {
    const resProy = await db.from('proyectos').select('*');
    if (resProy.error) {
      mostrarEstadoEnTabla(`Error al cargar proyectos: ${resProy.error.message}`, true);
      return;
    }

    todosLosProyectos = Array.isArray(resProy.data) ? resProy.data : [];

    comprasPorProyecto = {};
    const comprasFuente = await obtenerComprasFuente();
    comprasFuente.forEach((c) => {
      const cod = normalizarCodigoProyecto(c.codigo_proyecto ?? c.proyecto_codigo ?? c.codigo ?? c.obra);
      if (!cod || cod === 'MULTI') return;
      comprasPorProyecto[cod] = (comprasPorProyecto[cod] || 0) + extraerMontoRegistro(c);
    });

    cajaChicaPorProyecto = {};
    let rendicionesFuente = leerRendicionesCajaLocalRespaldo();
    try {
      const resCaja = await db.from('rendiciones_caja_chica').select('*');
      if (!resCaja.error && Array.isArray(resCaja.data) && resCaja.data.length > 0) {
        rendicionesFuente = resCaja.data;
      }
    } catch (_) {}

    rendicionesFuente.forEach((r) => {
      const cod = normalizarCodigoProyecto(r.codigo_proyecto ?? r.proyecto_codigo ?? r.codigo ?? r.obra);
      if (!cod || cod === 'MULTI') return;
      cajaChicaPorProyecto[cod] = (cajaChicaPorProyecto[cod] || 0) + extraerMontoRegistro(r);
    });

    combustiblePorProyecto = {};
    const combustibleFuente = await obtenerCombustibleFuente();
    combustibleFuente.forEach((cb) => {
      const cod = normalizarCodigoProyecto(cb.codigo_proyecto ?? cb.proyecto_codigo ?? cb.codigo ?? cb.obra);
      if (!cod || cod === 'MULTI') return;
      combustiblePorProyecto[cod] = (combustiblePorProyecto[cod] || 0) + extraerMontoRegistro(cb);
    });

    bitacorasPorProyecto = {};
    const bitacorasFuente = await obtenerBitacorasFuente();
    bitacorasFuente.forEach((b) => {
      const cod = normalizarCodigoProyecto(b.codigo_proyecto ?? b.proyecto_codigo ?? b.codigo ?? b.obra);
      if (!cod || cod === 'MULTI') return;
      bitacorasPorProyecto[cod] = (bitacorasPorProyecto[cod] || 0) + extraerMontoBitacora(b);
    });

    renderizarProyectos();
  } catch (err) {
    mostrarEstadoEnTabla(`Error al cargar obras: ${err?.message || String(err)}`, true);
  }
}

function obtenerDesgloseProyecto(p) {
  const cod = normalizarCodigoProyecto(p.codigo_proyecto ?? p.codigo);
  const proyeccion = extraerMontoPresupuesto(p);
  const compras = comprasPorProyecto[cod] || 0;
  const cajaChica = cajaChicaPorProyecto[cod] || 0;
  const combustible = combustiblePorProyecto[cod] || 0;
  const bitacoras = bitacorasPorProyecto[cod] || 0;
  const imputado = compras + cajaChica + combustible + bitacoras;
  const disponible = proyeccion - imputado;
  const porcentajeReal = proyeccion > 0 ? Math.round((imputado / proyeccion) * 100) : (imputado > 0 ? 100 : 0);
  const avance = Math.max(0, Math.min(100, porcentajeReal));
  return {
    cod: String(p.codigo_proyecto || cod).trim().toUpperCase(),
    proyeccion,
    compras,
    cajaChica,
    combustible,
    bitacoras,
    imputado,
    disponible,
    porcentajeReal,
    avance
  };
}

function asegurarContenedorGerencial() {
  let host = document.getElementById('vista-gerencial-proyectos');
  if (host) return host;

  const panel = document.getElementById('bloque-panel');
  if (!panel) return null;

  host = document.createElement('section');
  host.id = 'vista-gerencial-proyectos';
  host.className = 'mb-6 space-y-4';

  const tablaRef = document.getElementById('tabla-proyectos')?.closest('div') ||
    document.getElementById('dash-tabla-obras')?.closest('div');

  if (tablaRef && tablaRef.parentNode === panel) {
    panel.insertBefore(host, tablaRef);
  } else {
    panel.prepend(host);
  }
  return host;
}

function renderizarVistaGerencial(filtrados, proyeccionTotal, imputadoTotal, saldoGlobal) {
  const host = asegurarContenedorGerencial();
  if (!host) return;

  const pctGlobal = proyeccionTotal > 0 ? Math.round((imputadoTotal / proyeccionTotal) * 100) : (imputadoTotal > 0 ? 100 : 0);
  const pctBarraGlobal = Math.max(0, Math.min(100, pctGlobal));

  const sumComp = filtrados.reduce((acc, p) => acc + obtenerDesgloseProyecto(p).compras, 0);
  const sumCaja = filtrados.reduce((acc, p) => acc + obtenerDesgloseProyecto(p).cajaChica, 0);
  const sumComb = filtrados.reduce((acc, p) => acc + obtenerDesgloseProyecto(p).combustible, 0);
  const sumBit = filtrados.reduce((acc, p) => acc + obtenerDesgloseProyecto(p).bitacoras, 0);
  const totalDesglose = Math.max(1, sumComp + sumCaja + sumComb + sumBit);

  const pctComp = Math.round((sumComp / totalDesglose) * 100);
  const pctCaja = Math.round((sumCaja / totalDesglose) * 100);
  const pctComb = Math.round((sumComb / totalDesglose) * 100);
  const pctBit = Math.max(0, 100 - pctComp - pctCaja - pctComb);

  const maxMontoEscala = Math.max(
    1,
    ...filtrados.map((p) => {
      const d = obtenerDesgloseProyecto(p);
      return Math.max(d.proyeccion, d.imputado);
    })
  );

  const tarjetasHtml = filtrados.map((p) => {
    const d = obtenerDesgloseProyecto(p);
    const nombre = p.nombre_proyecto || 'Obra sin nombre';
    const estado = p.estado || 'Activo';
    const excedido = d.disponible < 0;

    const anchoProy = Math.max(2, Math.round((d.proyeccion / maxMontoEscala) * 100));
    const anchoImp = d.imputado > 0 ? Math.max(3, Math.min(100, Math.round((d.imputado / maxMontoEscala) * 100))) : 0;

    const colorPct = excedido
      ? 'text-red-400'
      : d.porcentajeReal >= 80
        ? 'text-amber-300'
        : 'text-emerald-400';

    const colorBarraImp = excedido
      ? 'bg-red-500'
      : d.porcentajeReal >= 80
        ? 'bg-amber-400'
        : 'bg-emerald-400';

    const badgeEstado = excedido
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/20 text-red-300 border border-red-500/40">Sobre Presupuesto</span>'
      : d.porcentajeReal >= 80
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-200 border border-amber-500/40">Atención ≥ 80%</span>'
        : '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">En Rango</span>';

    return `
      <div class="rounded-2xl bg-gray-900/90 border border-gray-800 p-4 flex flex-col justify-between gap-3 shadow-sm">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-mono text-xs font-black px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">${escaparHtml(d.cod)}</span>
                <span class="text-[11px] text-gray-400">${escaparHtml(estado)}</span>
                ${badgeEstado}
              </div>
              <h3 class="text-sm font-extrabold text-white mt-1.5 truncate" title="${escaparHtml(nombre)}">${escaparHtml(nombre)}</h3>
            </div>
            <div class="text-right shrink-0">
              <div class="text-xl font-black font-mono ${colorPct}">${d.porcentajeReal}%</div>
              <div class="text-[10px] text-gray-400 uppercase tracking-wide">Imputado</div>
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2 mt-3 rounded-xl bg-gray-950/80 border border-gray-800/80 p-2.5 text-xs">
            <div>
              <div class="text-[10px] text-gray-400">Proyectado</div>
              <div class="font-mono font-bold text-gray-100 mt-0.5">${formatearCLP(d.proyeccion)}</div>
            </div>
            <div>
              <div class="text-[10px] text-gray-400">Imputado</div>
              <div class="font-mono font-bold text-amber-300 mt-0.5">${formatearCLP(d.imputado)}</div>
            </div>
            <div class="text-right">
              <div class="text-[10px] text-gray-400">${excedido ? 'Exceso' : 'Saldo'}</div>
              <div class="font-mono font-bold mt-0.5 ${excedido ? 'text-red-400' : 'text-emerald-400'}">${formatearCLP(excedido ? Math.abs(d.disponible) : d.disponible)}</div>
            </div>
          </div>

          <!-- Gráfico comparativo visual Proyectado vs Imputado -->
          <div class="mt-3 space-y-2">
            <div>
              <div class="flex justify-between text-[10px] text-gray-400 mb-1">
                <span>Proyección</span>
                <span class="font-mono">${formatearCLP(d.proyeccion)}</span>
              </div>
              <div class="w-full h-2 rounded-full bg-gray-800 overflow-hidden">
                <div class="h-full bg-sky-500/80 rounded-full" style="width: ${anchoProy}%"></div>
              </div>
            </div>
            <div>
              <div class="flex justify-between text-[10px] text-gray-400 mb-1">
                <span>Gasto Imputado (${d.porcentajeReal}%)</span>
                <span class="font-mono ${colorPct}">${formatearCLP(d.imputado)}</span>
              </div>
              <div class="w-full h-2.5 rounded-full bg-gray-800 overflow-hidden">
                <div class="h-full ${colorBarraImp} rounded-full transition-all duration-300" style="width: ${anchoImp}%"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="pt-2 border-t border-gray-800/80 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-gray-400">
          <span>Comp: <strong class="text-gray-200">${formatearCLP(d.compras)}</strong></span>
          <span>Caja: <strong class="text-gray-200">${formatearCLP(d.cajaChica)}</strong></span>
          <span>Comb: <strong class="text-gray-200">${formatearCLP(d.combustible)}</strong></span>
          <span>Bit: <strong class="text-cyan-300">${formatearCLP(d.bitacoras)}</strong></span>
        </div>

        <div class="flex items-center justify-end gap-1.5 pt-1">
          <button type="button" data-edit-id="${p.id}"
            class="btn-editar-proyecto px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-[11px] font-semibold text-gray-200 border border-gray-700">
            Modificar
          </button>
          <button type="button" data-del-id="${p.id}" data-del-cod="${escaparHtml(d.cod)}"
            class="btn-eliminar-proyecto px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-semibold text-red-300 border border-red-500/40">
            Eliminar
          </button>
        </div>
      </div>
    `;
  }).join('');

  host.innerHTML = `
    <div class="rounded-2xl bg-gray-900/70 border border-gray-800 p-4 sm:p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-[11px] font-bold uppercase tracking-wider text-cyan-400">Vista Gerencial de Obras</span>
          <h2 class="text-lg font-extrabold text-white">Proyectado vs. Imputado por Proyecto</h2>
        </div>
        <div class="flex items-center gap-4 text-xs">
          <div class="text-right">
            <div class="text-[10px] text-gray-400">Ejecución Global</div>
            <div class="font-mono font-black text-base ${saldoGlobal < 0 ? 'text-red-400' : 'text-emerald-400'}">${pctGlobal}%</div>
          </div>
          <div class="w-28 sm:w-36 h-3 rounded-full bg-gray-800 overflow-hidden border border-gray-700">
            <div class="h-full ${saldoGlobal < 0 ? 'bg-red-500' : 'bg-emerald-400'}" style="width: ${pctBarraGlobal}%"></div>
          </div>
        </div>
      </div>

      <!-- Gráfico de composición del gasto imputado -->
      <div class="rounded-xl bg-gray-950/75 border border-gray-800/90 p-3.5 space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-bold text-gray-200">Composición del Gasto Imputado</span>
          <div class="flex flex-wrap items-center gap-3 text-[11px] font-mono">
            <span class="text-amber-300">● Compras ${pctComp}% (${formatearCLP(sumComp)})</span>
            <span class="text-purple-300">● Caja Chica ${pctCaja}% (${formatearCLP(sumCaja)})</span>
            <span class="text-sky-300">● Combustible ${pctComb}% (${formatearCLP(sumComb)})</span>
            <span class="text-cyan-300">● Bitácora ${pctBit}% (${formatearCLP(sumBit)})</span>
          </div>
        </div>
        <div class="w-full h-3.5 rounded-full bg-gray-800 overflow-hidden flex">
          <div class="bg-amber-400 h-full" style="width: ${pctComp}%" title="Compras: ${pctComp}%"></div>
          <div class="bg-purple-400 h-full" style="width: ${pctCaja}%" title="Caja Chica: ${pctCaja}%"></div>
          <div class="bg-sky-400 h-full" style="width: ${pctComb}%" title="Combustible: ${pctComb}%"></div>
          <div class="bg-cyan-400 h-full" style="width: ${pctBit}%" title="Bitácora: ${pctBit}%"></div>
        </div>
      </div>

      ${
        filtrados.length
          ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">${tarjetasHtml}</div>`
          : `<div class="rounded-xl bg-gray-950/60 border border-gray-800 p-6 text-center text-xs text-gray-400">
              ${todosLosProyectos.length ? 'No hay obras que coincidan con el filtro.' : 'No hay obras registradas todavía. Usa "+ Nueva Obra / Proyecto" para crear una.'}
            </div>`
      }
    </div>
  `;
}

function enlazarBotonesFilaProyecto() {
  document.querySelectorAll('.btn-editar-proyecto').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-id');
      const proy = todosLosProyectos.find((x) => String(x.id) === String(id));
      if (proy) abrirModalProyecto(proy);
    });
  });

  document.querySelectorAll('.btn-eliminar-proyecto').forEach((btn) => {
    if (btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-id');
      const cod = btn.getAttribute('data-del-cod') || 'este proyecto';
      if (!confirm(`¿Seguro que deseas eliminar la obra ${cod}?`)) return;
      const { error } = await db.from('proyectos').delete().eq('id', id);
      if (error) {
        alert(`Error al eliminar obra: ${error.message}`);
        return;
      }
      await cargarProyectosYSaldos();
    });
  });
}

function renderizarProyectos() {
  const inputFiltro = document.getElementById('filtro-obras') || document.getElementById('dash-filtro-obras');
  const q = (filtroTextoObra || inputFiltro?.value || '').trim().toLowerCase();

  let activasCount = 0;
  let proyeccionTotal = 0;
  let imputadoTotal = 0;

  todosLosProyectos.forEach((p) => {
    const estado = String(p.estado || 'Activo');
    const d = obtenerDesgloseProyecto(p);
    if (estado.toLowerCase() !== 'cerrado') {
      activasCount += 1;
      proyeccionTotal += d.proyeccion;
      imputadoTotal += d.imputado;
    }
  });

  const saldoGlobal = proyeccionTotal - imputadoTotal;

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt('kpi-obras-activas', String(activasCount));
  setTxt('kpi-total-registradas', `${todosLosProyectos.length} registradas en total`);
  setTxt('kpi-proyeccion-total', formatearCLP(proyeccionTotal));
  setTxt('kpi-gasto-imputado', formatearCLP(imputadoTotal));

  const saldoEl = document.getElementById('kpi-saldo-global');
  if (saldoEl) {
    saldoEl.textContent = formatearCLP(saldoGlobal);
    saldoEl.className = `text-2xl font-black font-mono mt-1 ${saldoGlobal < 0 ? 'text-red-400' : 'text-icps-green'}`;
  }

  const filtrados = todosLosProyectos.filter((p) => {
    if (!q) return true;
    return (
      String(p.codigo_proyecto || '').toLowerCase().includes(q) ||
      String(p.nombre_proyecto || '').toLowerCase().includes(q) ||
      String(p.direccion_proyecto || p.ubicacion || p.direccion || p.cliente || '').toLowerCase().includes(q) ||
      String(p.observaciones || p.observacion || '').toLowerCase().includes(q)
    );
  });

  renderizarVistaGerencial(filtrados, proyeccionTotal, imputadoTotal, saldoGlobal);

  const tbody = document.getElementById('tabla-proyectos') || document.getElementById('dash-tabla-obras');
  if (tbody) {
    if (!filtrados.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs text-gray-400">${todosLosProyectos.length ? 'No hay obras que coincidan con el filtro.' : 'No hay obras registradas todavía. Usa "+ Nueva Obra / Proyecto" para crear una.'}</td></tr>`;
    } else {
      tbody.innerHTML = filtrados.map((p) => {
        const d = obtenerDesgloseProyecto(p);
        const dir = p.direccion_proyecto || p.ubicacion || p.direccion || p.cliente || '';
        const obs = p.observaciones || p.observacion || '';
        const creada = p.creado_en || p.created_at ? String(p.creado_en || p.created_at).slice(0, 10) : '';
        const barraColor = d.disponible < 0 ? 'bg-red-500' : d.avance >= 80 ? 'bg-amber-400' : 'bg-icps-green';
        return `
          <tr class="hover:bg-gray-900/60 align-top">
            <td class="py-3 pr-3 font-mono font-bold text-icps-cyan whitespace-nowrap">
              <div>${escaparHtml(d.cod)}</div>
              <div class="text-[10px] font-sans font-normal text-gray-400 mt-0.5">${escaparHtml(p.estado || 'Activo')}</div>
            </td>
            <td class="py-3 px-3">
              <div class="font-bold text-white">${escaparHtml(p.nombre_proyecto || '')}</div>
              ${dir ? `<div class="text-[11px] text-gray-400">${escaparHtml(dir)}</div>` : ''}
              ${obs ? `<div class="text-[11px] text-gray-300 mt-0.5">${escaparHtml(obs)}</div>` : ''}
              ${creada ? `<div class="text-[10px] text-gray-500 mt-0.5">Creada: ${escaparHtml(creada)}</div>` : ''}
            </td>
            <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">${formatearCLP(d.proyeccion)}</td>
            <td class="py-3 px-3 text-right font-mono whitespace-nowrap">
              <div class="font-bold text-amber-300">${formatearCLP(d.imputado)}</div>
              <div class="text-[10px] text-gray-400">Comp: ${formatearCLP(d.compras)} · Caja: ${formatearCLP(d.cajaChica)} · Comb: ${formatearCLP(d.combustible)} · Bit: ${formatearCLP(d.bitacoras)}</div>
            </td>
            <td class="py-3 px-3 text-right font-mono font-bold whitespace-nowrap ${d.disponible < 0 ? 'text-red-400' : 'text-icps-green'}">${formatearCLP(d.disponible)}</td>
            <td class="py-3 px-3 whitespace-nowrap">
              <div class="flex items-center gap-2">
                <div class="w-16 h-2 rounded-full bg-gray-800 overflow-hidden">
                  <div class="h-full ${barraColor}" style="width: ${d.avance}%"></div>
                </div>
                <span class="font-mono text-[11px] text-gray-300">${d.porcentajeReal}%</span>
              </div>
            </td>
            <td class="py-3 pl-3 text-right whitespace-nowrap">
              <button type="button" data-edit-id="${p.id}"
                class="btn-editar-proyecto px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-[11px] font-semibold text-gray-200 border border-gray-700">
                Modificar
              </button>
              <button type="button" data-del-id="${p.id}" data-del-cod="${escaparHtml(d.cod)}"
                class="btn-eliminar-proyecto ml-1 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-semibold text-red-300 border border-red-500/40">
                Eliminar
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  const monitor = document.getElementById('monitor-alertas') || document.getElementById('dash-lista-alertas');
  if (monitor) {
    const sobregiradas = todosLosProyectos.filter((p) => obtenerDesgloseProyecto(p).disponible < 0);
    if (!todosLosProyectos.length) {
      monitor.innerHTML = '<p class="text-gray-400">Sin obras registradas actualmente. Crea una obra para iniciar el control presupuestario.</p>';
    } else if (sobregiradas.length) {
      monitor.innerHTML = sobregiradas.map((p) => {
        const d = obtenerDesgloseProyecto(p);
        return `<div class="text-red-300 bg-red-950/40 border border-red-800/50 rounded-lg p-2.5 mb-2"><strong>${escaparHtml(d.cod)}</strong> excedido en <strong>${formatearCLP(Math.abs(d.disponible))}</strong>.</div>`;
      }).join('');
    } else {
      monitor.innerHTML = '<p class="text-icps-green">Operación normal. Todas las obras registradas están dentro de su proyección presupuestaria.</p>';
    }
  }

  enlazarBotonesFilaProyecto();
}

function abrirModalProyecto(proyecto = null) {
  const modal = document.getElementById('modal-proyecto') || document.getElementById('modal-obra');
  if (!modal) return;
  const errEl = document.getElementById('modal-error');
  errEl?.classList.add('hidden');

  if (proyecto) {
    const d = obtenerDesgloseProyecto(proyecto);
    const titulo = document.getElementById('modal-proyecto-titulo');
    if (titulo) titulo.textContent = `Modificar Obra (${d.cod})`;
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    setVal('modal-proy-id', proyecto.id);
    setVal('modal-codigo', proyecto.codigo_proyecto || '');
    setVal('modal-nombre', proyecto.nombre_proyecto || '');
    setVal('modal-cliente', proyecto.cliente || '');
    setVal('modal-ubicacion', proyecto.direccion_proyecto || proyecto.ubicacion || proyecto.direccion || '');
    setVal('modal-presupuesto', d.proyeccion);
    setVal('modal-estado', proyecto.estado || 'Activo');
  } else {
    const titulo = document.getElementById('modal-proyecto-titulo');
    if (titulo) titulo.textContent = 'Nueva Obra / Proyecto';
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    setVal('modal-proy-id', '');
    setVal('modal-codigo', '');
    setVal('modal-nombre', '');
    setVal('modal-cliente', '');
    setVal('modal-ubicacion', '');
    setVal('modal-presupuesto', '');
    setVal('modal-estado', 'Activo');
  }

  modal.classList.remove('hidden');
  (document.getElementById('modal-codigo') || document.getElementById('obra-codigo'))?.focus();
}

function cerrarModalProyecto() {
  document.getElementById('modal-proyecto')?.classList.add('hidden');
  document.getElementById('modal-obra')?.classList.add('hidden');
}

document.getElementById('btn-abrir-modal-proyecto')?.addEventListener('click', () => abrirModalProyecto(null));
document.getElementById('btn-abrir-modal-obra')?.addEventListener('click', () => abrirModalProyecto(null));
document.getElementById('btn-cerrar-modal')?.addEventListener('click', cerrarModalProyecto);
document.getElementById('btn-cancelar-modal')?.addEventListener('click', cerrarModalProyecto);

const formModalProy = document.getElementById('form-modal-proyecto') || document.getElementById('form-modal-obra');
formModalProy?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-error');
  const btn = document.getElementById('btn-guardar-modal-proyecto') || e.currentTarget.querySelector('button[type="submit"]');
  errEl?.classList.add('hidden');

  const idEdicion = (document.getElementById('modal-proy-id')?.value || '').trim();
  const codigo = (document.getElementById('modal-codigo')?.value || document.getElementById('obra-codigo')?.value || '').trim().toUpperCase();
  const nombre = (document.getElementById('modal-nombre')?.value || document.getElementById('obra-nombre')?.value || '').trim();
  const ubicacion = (document.getElementById('modal-ubicacion')?.value || document.getElementById('obra-direccion')?.value || '').trim();
  const presupuesto = Number(document.getElementById('modal-presupuesto')?.value || document.getElementById('obra-proyeccion')?.value || 0);
  const estado = document.getElementById('modal-estado')?.value || document.getElementById('obra-estado')?.value || 'Activo';

  if (!codigo || !nombre || !Number.isFinite(presupuesto) || presupuesto < 0) {
    if (errEl) {
      errEl.textContent = 'Completa código, nombre y proyección/presupuesto válido.';
      errEl.classList.remove('hidden');
    }
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
  }

  const payload = {
    codigo_proyecto: codigo,
    nombre_proyecto: nombre,
    direccion_proyecto: ubicacion || 'Por definir',
    proyeccion_gasto: Math.round(presupuesto),
    estado
  };

  const resultado = idEdicion
    ? await db.from('proyectos').update(payload).eq('id', idEdicion).select().single()
    : await db.from('proyectos').insert(payload).select().single();

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Guardar';
  }

  if (resultado.error) {
    if (errEl) {
      errEl.textContent = `No se pudo guardar: ${resultado.error.message}`;
      errEl.classList.remove('hidden');
    }
    return;
  }

  cerrarModalProyecto();
  await cargarProyectosYSaldos();
});

document.getElementById('filtro-obras')?.addEventListener('input', (e) => {
  filtroTextoObra = e.target.value || '';
  renderizarProyectos();
});
document.getElementById('dash-filtro-obras')?.addEventListener('input', (e) => {
  filtroTextoObra = e.target.value || '';
  renderizarProyectos();
});

mostrarVistaSegunSesion();