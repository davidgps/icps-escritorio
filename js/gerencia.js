iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');

const STORAGE_GER_CAJA_KEY = 'icps_rendiciones_caja_chica_v1';
const STORAGE_GER_BITACORAS_CLAVES = [
  'icps_terreno_bitacora_v1',
  'icps_bitacora_v1',
  'icps_bitacoras_v1'
];
const TABLAS_GER_COMPRAS = [
  'compras_gastos',
  'facturas_compras',
  'ordenes_compra',
  'gastos_proyecto'
];
const CLAVES_GER_COMPRAS_LOCAL = [
  'icps_compras_gastos_v1',
  'icps_compras_v1',
  'icps_facturas_v1',
  'compras_icps_v1'
];

let gerProyectos = [];
let gerCompras = [];
let gerCaja = [];
let gerCombustible = [];
let gerBitacoras = [];
let proyectoSeleccionado = 'TODAS';

function gerAsegurarBarraNavegacion() {
  const nav = document.getElementById('desktop-nav');
  const cont = document.getElementById('desktop-nav-links');

  if (typeof renderizarNavEscritorio === 'function') {
    renderizarNavEscritorio('gerencia.html');
  }

  if (nav && cont && (!cont.innerHTML.trim() || nav.classList.contains('hidden'))) {
    const modulosFallback = typeof MODULOS_ESCRITORIO_ICPS !== 'undefined' && Array.isArray(MODULOS_ESCRITORIO_ICPS)
      ? MODULOS_ESCRITORIO_ICPS
      : [
          { href: 'gerencia.html', label: 'Resumen para Gerencia' },
          { href: 'proyectos.html', label: 'Proyectos y Obras' },
          { href: 'terreno_bitacora.html', label: 'Bitácoras' },
          { href: 'informe.html', label: 'Informe' }
        ];

    nav.classList.remove('hidden');
    cont.innerHTML = modulosFallback.map((mod) => {
      const activa = String(mod.href || '').toLowerCase() === 'gerencia.html';
      const clases = activa
        ? 'px-3.5 py-2 rounded-lg bg-icps-cyan/20 text-icps-cyan border border-icps-cyan/40 whitespace-nowrap'
        : 'px-3.5 py-2 rounded-lg text-gray-300 hover:text-white hover:bg-gray-800/80 whitespace-nowrap transition';
      return `<a href="${mod.href}" class="${clases}">${gerEsc(mod.label)}</a>`;
    }).join('');
  }
}

function gerFormatearCLP(monto) {
  const num = Number(monto || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function gerNormalizarCodigo(cod) {
  return String(cod || '').trim().toUpperCase().replace(/\s+/g, '');
}

function gerEsc(texto) {
  if (typeof escaparHtml === 'function') return escaparHtml(texto ?? '');
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function gerExtraerPresupuesto(p) {
  if (!p || typeof p !== 'object') return 0;
  const claves = [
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
  for (const k of claves) {
    if (k in p && p[k] !== undefined && p[k] !== null && p[k] !== '') {
      const n = Number(p[k]);
      if (Number.isFinite(n)) return n;
    }
  }
  return 0;
}

function gerExtraerMonto(r) {
  const candidatos = [r?.monto_total, r?.valor, r?.monto, r?.total, r?.neto];
  for (const val of candidatos) {
    if (val !== undefined && val !== null && val !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return 0;
}

function gerExtraerMontoBitacora(b) {
  if (!b || typeof b !== 'object') return 0;
  const preferido = b.es_estimativo === false ? b.monto_real_hh : b.monto_estimado_hh;
  if (preferido !== undefined && preferido !== null && preferido !== '' && Number.isFinite(Number(preferido))) {
    return Number(preferido);
  }
  const fallback = b.es_estimativo === false ? b.monto_estimado_hh : b.monto_real_hh;
  if (fallback !== undefined && fallback !== null && fallback !== '' && Number.isFinite(Number(fallback))) {
    return Number(fallback);
  }
  return gerExtraerMonto(b);
}

function gerEsHerramienta(item) {
  const texto = [
    item?.tipo,
    item?.categoria,
    item?.rubro,
    item?.detalle,
    item?.descripcion,
    item?.observacion,
    item?.observaciones,
    item?.glosa
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return /herramient|taladro|esmeril|sierra|winche|tecle|epp|equipo|maquinaria/.test(texto);
}

function gerLeerLocal(claves) {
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

async function gerCargarCompras() {
  if (!db) return gerLeerLocal(CLAVES_GER_COMPRAS_LOCAL);
  for (const tabla of TABLAS_GER_COMPRAS) {
    try {
      const res = await db.from(tabla).select('*');
      if (!res.error && Array.isArray(res.data)) return res.data;
    } catch (_) {}
  }
  return gerLeerLocal(CLAVES_GER_COMPRAS_LOCAL);
}

async function gerCargarCombustible() {
  if (!db) return [];
  try {
    const res = await db.from('cargas_combustible').select('*');
    if (!res.error && Array.isArray(res.data)) return res.data;
  } catch (_) {}
  return [];
}

async function gerCargarBitacoras() {
  if (db) {
    try {
      const res = await db.from('bitacoras').select('*');
      if (!res.error && Array.isArray(res.data)) return res.data;
    } catch (_) {}
  }
  return gerLeerLocal(STORAGE_GER_BITACORAS_CLAVES);
}

function gerCalcularObra(p) {
  const codNorm = gerNormalizarCodigo(p.codigo_proyecto ?? p.codigo);
  const coincide = (reg) => {
    const c = gerNormalizarCodigo(reg?.codigo_proyecto ?? reg?.proyecto_codigo ?? reg?.codigo ?? reg?.obra);
    return Boolean(codNorm) && c === codNorm;
  };

  const proyeccion = gerExtraerPresupuesto(p);

  const itemsRRHH = gerBitacoras.filter(coincide);
  const rrhh = itemsRRHH.reduce((acc, b) => acc + gerExtraerMontoBitacora(b), 0);

  const itemsComb = gerCombustible.filter(coincide);
  const combustible = itemsComb.reduce((acc, c) => acc + gerExtraerMonto(c), 0);

  const itemsComprasAll = [
    ...gerCompras.filter(coincide).map((x) => ({ ...x, _origen: 'Compra' })),
    ...gerCaja.filter(coincide).map((x) => ({ ...x, _origen: 'Caja Chica' }))
  ];

  const herramientas = itemsComprasAll
    .filter((x) => gerEsHerramienta(x))
    .reduce((acc, x) => acc + gerExtraerMonto(x), 0);

  const materialesYOtrasCompras = itemsComprasAll
    .filter((x) => !gerEsHerramienta(x))
    .reduce((acc, x) => acc + gerExtraerMonto(x), 0);

  const comprasTotal = herramientas + materialesYOtrasCompras;
  const imputado = rrhh + combustible + comprasTotal;
  const saldo = proyeccion - imputado;
  const porcentajeReal = proyeccion > 0 ? Math.round((imputado / proyeccion) * 100) : (imputado > 0 ? 100 : 0);
  const porcentajeBarra = Math.max(0, Math.min(100, porcentajeReal));

  return {
    id: p.id,
    codigo: String(p.codigo_proyecto || codNorm).trim().toUpperCase(),
    nombre: String(p.nombre_proyecto || 'Obra sin nombre').trim(),
    ubicacion: String(p.direccion_proyecto || p.ubicacion || p.direccion || p.cliente || '').trim(),
    estado: String(p.estado || 'Activo').trim(),
    proyeccion,
    rrhh,
    combustible,
    herramientas,
    materialesYOtrasCompras,
    comprasTotal,
    imputado,
    saldo,
    porcentajeReal,
    porcentajeBarra,
    cantBitacoras: itemsRRHH.length,
    cantCombustible: itemsComb.length,
    cantCompras: itemsComprasAll.length
  };
}

function gerPoblarSelector() {
  const sel = document.getElementById('filtro-proyecto-gerencia');
  if (!sel) return;

  const valorActual = proyectoSeleccionado || 'TODAS';
  sel.innerHTML = `<option value="TODAS">Todas las obras (${gerProyectos.length} registradas)</option>`;

  gerProyectos.forEach((p) => {
    const cod = String(p.codigo_proyecto || p.codigo || '').trim().toUpperCase();
    const nom = String(p.nombre_proyecto || '').trim();
    const opt = document.createElement('option');
    opt.value = gerNormalizarCodigo(cod);
    opt.textContent = nom ? `${cod} — ${nom}` : cod;
    sel.appendChild(opt);
  });

  const existe = Array.from(sel.options).some((o) => o.value === valorActual);
  proyectoSeleccionado = existe ? valorActual : 'TODAS';
  sel.value = proyectoSeleccionado;
}

function gerRenderizarColumnaIzquierda(obrasCalculadas) {
  const colIzq = document.getElementById('gerencia-columna-izquierda');
  if (!colIzq) return;

  if (!obrasCalculadas.length) {
    colIzq.innerHTML = `
      <div class="rounded-2xl bg-gray-900/80 border border-gray-800 p-6 text-center text-xs text-gray-400">
        No hay proyectos disponibles para el filtro seleccionado.
      </div>
    `;
    return;
  }

  colIzq.innerHTML = obrasCalculadas.map((o) => {
    const excedido = o.saldo < 0;
    const pctColor = excedido
      ? 'text-red-400'
      : o.porcentajeReal >= 80
        ? 'text-amber-300'
        : 'text-emerald-400';

    const badge = excedido
      ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/20 text-red-300 border border-red-500/40">Sobregirado</span>'
      : o.porcentajeReal >= 80
        ? '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-200 border border-amber-500/40">Alerta ≥ 80%</span>'
        : '<span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Normal</span>';

    return `
      <article class="rounded-2xl bg-gray-900/90 border border-gray-800 p-5 space-y-4">
        <div class="border-b border-gray-800 pb-3.5 flex items-start justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-mono text-xs font-black px-2.5 py-1 rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                ${gerEsc(o.codigo)}
              </span>
              <span class="text-xs text-gray-400 font-medium">${gerEsc(o.estado)}</span>
              ${badge}
            </div>
            <h2 class="text-lg sm:text-xl font-black text-white mt-2 leading-snug">
              ${gerEsc(o.nombre)}
            </h2>
            ${o.ubicacion ? `<p class="text-xs text-gray-400 mt-0.5">${gerEsc(o.ubicacion)}</p>` : ''}
          </div>
          <div class="text-right shrink-0">
            <div class="text-2xl font-black font-mono ${pctColor}">${o.porcentajeReal}%</div>
            <div class="text-[10px] text-gray-400 uppercase">Ejecutado</div>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-2.5 rounded-xl bg-gray-950/85 border border-gray-800 p-3">
          <div>
            <div class="text-[10px] text-gray-400">Proyectado</div>
            <div class="font-mono text-sm font-bold text-white mt-0.5">${gerFormatearCLP(o.proyeccion)}</div>
          </div>
          <div>
            <div class="text-[10px] text-gray-400">Imputado</div>
            <div class="font-mono text-sm font-bold text-amber-300 mt-0.5">${gerFormatearCLP(o.imputado)}</div>
          </div>
          <div class="text-right">
            <div class="text-[10px] text-gray-400">${excedido ? 'Exceso' : 'Saldo'}</div>
            <div class="font-mono text-sm font-bold mt-0.5 ${excedido ? 'text-red-400' : 'text-emerald-400'}">
              ${gerFormatearCLP(excedido ? Math.abs(o.saldo) : o.saldo)}
            </div>
          </div>
        </div>

        <div class="space-y-2.5">
          <div class="text-[11px] font-bold uppercase tracking-wider text-gray-400">
            Detalle de Gastos Imputados
          </div>

          <div class="rounded-xl bg-gray-950/65 border border-gray-800/90 p-3 flex items-center justify-between gap-3">
            <div>
              <div class="text-xs font-bold text-cyan-300">Recursos Humanos (Bitácoras HH)</div>
              <div class="text-[11px] text-gray-400">${o.cantBitacoras} registro(s) de bitácora</div>
            </div>
            <div class="font-mono text-sm font-extrabold text-cyan-300">${gerFormatearCLP(o.rrhh)}</div>
          </div>

          <div class="rounded-xl bg-gray-950/65 border border-gray-800/90 p-3 flex items-center justify-between gap-3">
            <div>
              <div class="text-xs font-bold text-sky-300">Combustible</div>
              <div class="text-[11px] text-gray-400">${o.cantCombustible} carga(s) registrada(s)</div>
            </div>
            <div class="font-mono text-sm font-extrabold text-sky-300">${gerFormatearCLP(o.combustible)}</div>
          </div>

          <div class="rounded-xl bg-gray-950/65 border border-gray-800/90 p-3 space-y-2">
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="text-xs font-bold text-amber-300">Compras / Herramientas y Caja Chica</div>
                <div class="text-[11px] text-gray-400">${o.cantCompras} movimiento(s)</div>
              </div>
              <div class="font-mono text-sm font-extrabold text-amber-300">${gerFormatearCLP(o.comprasTotal)}</div>
            </div>
            <div class="pl-3 border-l-2 border-gray-800 space-y-1 text-[11px] text-gray-300">
              <div class="flex justify-between">
                <span class="text-gray-400">· Herramientas / Equipos</span>
                <span class="font-mono font-semibold text-amber-200">${gerFormatearCLP(o.herramientas)}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-400">· Materiales / Otras Compras y Caja</span>
                <span class="font-mono font-semibold text-gray-200">${gerFormatearCLP(o.materialesYOtrasCompras)}</span>
              </div>
            </div>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function gerRenderizarColumnaDerecha(obrasCalculadas) {
  const colDer = document.getElementById('gerencia-columna-derecha');
  if (!colDer) return;

  if (!obrasCalculadas.length) {
    colDer.innerHTML = `
      <div class="rounded-2xl bg-gray-900/80 border border-gray-800 p-6 text-center text-xs text-gray-400">
        Sin datos para graficar.
      </div>
    `;
    return;
  }

  const totProy = obrasCalculadas.reduce((a, o) => a + o.proyeccion, 0);
  const totImp = obrasCalculadas.reduce((a, o) => a + o.imputado, 0);
  const totRRHH = obrasCalculadas.reduce((a, o) => a + o.rrhh, 0);
  const totComb = obrasCalculadas.reduce((a, o) => a + o.combustible, 0);
  const totHerr = obrasCalculadas.reduce((a, o) => a + o.herramientas, 0);
  const totMat = obrasCalculadas.reduce((a, o) => a + o.materialesYOtrasCompras, 0);

  const sumaRubros = Math.max(1, totRRHH + totComb + totHerr + totMat);
  const pRRHH = Math.round((totRRHH / sumaRubros) * 100);
  const pComb = Math.round((totComb / sumaRubros) * 100);
  const pHerr = Math.round((totHerr / sumaRubros) * 100);
  const pMat = Math.max(0, 100 - pRRHH - pComb - pHerr);

  const maxEscala = Math.max(
    1,
    ...obrasCalculadas.map((o) => Math.max(o.proyeccion, o.imputado))
  );

  const barrasObrasHtml = obrasCalculadas.map((o) => {
    const wProy = Math.max(2, Math.round((o.proyeccion / maxEscala) * 100));
    const wImp = o.imputado > 0 ? Math.max(3, Math.min(100, Math.round((o.imputado / maxEscala) * 100))) : 0;
    const excedido = o.saldo < 0;
    const colorImp = excedido ? 'bg-red-500' : o.porcentajeReal >= 80 ? 'bg-amber-400' : 'bg-emerald-400';
    const colorTxt = excedido ? 'text-red-400' : o.porcentajeReal >= 80 ? 'text-amber-300' : 'text-emerald-400';

    return `
      <div class="rounded-xl bg-gray-950/75 border border-gray-800/90 p-3 space-y-2 break-inside-avoid">
        <div class="flex items-center justify-between gap-2 text-xs">
          <div class="truncate">
            <span class="font-mono font-bold text-cyan-300">${gerEsc(o.codigo)}</span>
            <span class="text-gray-300 ml-1">${gerEsc(o.nombre)}</span>
          </div>
          <span class="font-mono font-black shrink-0 ${colorTxt}">${o.porcentajeReal}%</span>
        </div>

        <div class="space-y-1.5">
          <div>
            <div class="flex justify-between text-[10px] text-gray-400 mb-0.5">
              <span>Proyectado</span>
              <span class="font-mono">${gerFormatearCLP(o.proyeccion)}</span>
            </div>
            <div class="w-full h-2 rounded-full bg-gray-800 overflow-hidden">
              <div class="h-full bg-sky-500/80 rounded-full" style="width: ${wProy}%"></div>
            </div>
          </div>

          <div>
            <div class="flex justify-between text-[10px] text-gray-400 mb-0.5">
              <span>Imputado</span>
              <span class="font-mono ${colorTxt}">${gerFormatearCLP(o.imputado)}</span>
            </div>
            <div class="w-full h-2.5 rounded-full bg-gray-800 overflow-hidden">
              <div class="h-full ${colorImp} rounded-full" style="width: ${wImp}%"></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  colDer.innerHTML = `
    <div class="rounded-2xl bg-gray-900/90 border border-gray-800 p-5 space-y-4 break-inside-avoid">
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-[11px] font-bold uppercase tracking-wider text-cyan-400">Gráfico de Distribución</div>
          <h3 class="text-base font-extrabold text-white">Composición del Gasto Imputado</h3>
        </div>
        <span class="font-mono text-xs font-bold text-amber-300">${gerFormatearCLP(totImp)}</span>
      </div>

      <div class="w-full h-4 rounded-full bg-gray-800 overflow-hidden flex border border-gray-700/70">
        <div class="bg-cyan-400 h-full" style="width: ${pRRHH}%" title="RR. HH.: ${pRRHH}%"></div>
        <div class="bg-sky-400 h-full" style="width: ${pComb}%" title="Combustible: ${pComb}%"></div>
        <div class="bg-amber-400 h-full" style="width: ${pHerr}%" title="Herramientas: ${pHerr}%"></div>
        <div class="bg-purple-400 h-full" style="width: ${pMat}%" title="Materiales / Compras / Caja: ${pMat}%"></div>
      </div>

      <div class="grid grid-cols-2 gap-2.5 text-xs">
        <div class="rounded-xl bg-gray-950/75 border border-gray-800 p-2.5">
          <div class="flex items-center justify-between">
            <span class="text-cyan-300 font-semibold">● RR. HH.</span>
            <span class="font-mono font-bold text-white">${pRRHH}%</span>
          </div>
          <div class="font-mono text-[11px] text-gray-300 mt-1">${gerFormatearCLP(totRRHH)}</div>
        </div>

        <div class="rounded-xl bg-gray-950/75 border border-gray-800 p-2.5">
          <div class="flex items-center justify-between">
            <span class="text-sky-300 font-semibold">● Combustible</span>
            <span class="font-mono font-bold text-white">${pComb}%</span>
          </div>
          <div class="font-mono text-[11px] text-gray-300 mt-1">${gerFormatearCLP(totComb)}</div>
        </div>

        <div class="rounded-xl bg-gray-950/75 border border-gray-800 p-2.5">
          <div class="flex items-center justify-between">
            <span class="text-amber-300 font-semibold">● Herramientas</span>
            <span class="font-mono font-bold text-white">${pHerr}%</span>
          </div>
          <div class="font-mono text-[11px] text-gray-300 mt-1">${gerFormatearCLP(totHerr)}</div>
        </div>

        <div class="rounded-xl bg-gray-950/75 border border-gray-800 p-2.5">
          <div class="flex items-center justify-between">
            <span class="text-purple-300 font-semibold">● Compras / Caja</span>
            <span class="font-mono font-bold text-white">${pMat}%</span>
          </div>
          <div class="font-mono text-[11px] text-gray-300 mt-1">${gerFormatearCLP(totMat)}</div>
        </div>
      </div>
    </div>

    <div class="rounded-2xl bg-gray-900/90 border border-gray-800 p-5 space-y-3.5">
      <div class="flex items-center justify-between gap-2">
        <div>
          <div class="text-[11px] font-bold uppercase tracking-wider text-emerald-400">Gráfico de Avance</div>
          <h3 class="text-base font-extrabold text-white">Proyectado vs. Imputado por Obra</h3>
        </div>
        <span class="text-[11px] text-gray-400 font-mono">Proy: ${gerFormatearCLP(totProy)}</span>
      </div>

      <div class="space-y-3 max-h-[540px] overflow-y-auto pr-1">
        ${barrasObrasHtml}
      </div>
    </div>
  `;
}

function gerActualizarEncabezadoImpresion(obrasCalculadas) {
  const subEl = document.getElementById('print-subtitulo-obra');
  const fecEl = document.getElementById('print-fecha-emision');

  if (subEl) {
    if (proyectoSeleccionado === 'TODAS') {
      subEl.textContent = `Portafolio Completo (${obrasCalculadas.length} obra${obrasCalculadas.length === 1 ? '' : 's'})`;
    } else if (obrasCalculadas.length === 1) {
      subEl.textContent = `Obra: ${obrasCalculadas[0].codigo} — ${obrasCalculadas[0].nombre}`;
    } else {
      subEl.textContent = `Obra seleccionada: ${proyectoSeleccionado}`;
    }
  }

  if (fecEl) {
    const ahora = new Date();
    fecEl.textContent = `Emitido: ${ahora.toLocaleDateString('es-CL')} · ${ahora.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`;
  }
}

function gerRenderizarTodo() {
  gerAsegurarBarraNavegacion();

  const filtrados = proyectoSeleccionado === 'TODAS'
    ? gerProyectos
    : gerProyectos.filter((p) => gerNormalizarCodigo(p.codigo_proyecto ?? p.codigo) === proyectoSeleccionado);

  const obrasCalculadas = filtrados.map(gerCalcularObra);

  const totProy = obrasCalculadas.reduce((a, o) => a + o.proyeccion, 0);
  const totImp = obrasCalculadas.reduce((a, o) => a + o.imputado, 0);
  const totSaldo = totProy - totImp;
  const pctGlobal = totProy > 0 ? Math.round((totImp / totProy) * 100) : (totImp > 0 ? 100 : 0);

  const setTxt = (id, txt) => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  };

  setTxt('ger-kpi-proyectado', gerFormatearCLP(totProy));
  setTxt('ger-kpi-imputado', gerFormatearCLP(totImp));

  const saldoEl = document.getElementById('ger-kpi-saldo');
  if (saldoEl) {
    saldoEl.textContent = gerFormatearCLP(totSaldo);
    saldoEl.className = `text-xl font-black font-mono mt-1 ${totSaldo < 0 ? 'text-red-400' : 'text-emerald-400'}`;
  }

  const pctEl = document.getElementById('ger-kpi-porcentaje');
  if (pctEl) {
    pctEl.textContent = `${pctGlobal}%`;
    pctEl.className = `text-xl font-black font-mono mt-1 ${totSaldo < 0 ? 'text-red-400' : 'text-cyan-300'}`;
  }

  gerRenderizarColumnaIzquierda(obrasCalculadas);
  gerRenderizarColumnaDerecha(obrasCalculadas);
  gerActualizarEncabezadoImpresion(obrasCalculadas);
}

async function gerCargarDatos() {
  gerAsegurarBarraNavegacion();

  if (!db) {
    const colIzq = document.getElementById('gerencia-columna-izquierda');
    if (colIzq) {
      colIzq.innerHTML = `<div class="rounded-2xl bg-red-950/40 border border-red-800/50 p-5 text-xs text-red-300">No hay conexión con Supabase (revisa js/config.js).</div>`;
    }
    return;
  }

  try {
    const resProy = await db.from('proyectos').select('*');
    gerProyectos = !resProy.error && Array.isArray(resProy.data) ? resProy.data : [];

    gerCompras = await gerCargarCompras();
    gerCombustible = await gerCargarCombustible();
    gerBitacoras = await gerCargarBitacoras();

    gerCaja = gerLeerLocal([STORAGE_GER_CAJA_KEY]);
    try {
      const resCaja = await db.from('rendiciones_caja_chica').select('*');
      if (!resCaja.error && Array.isArray(resCaja.data) && resCaja.data.length > 0) {
        gerCaja = resCaja.data;
      }
    } catch (_) {}

    gerPoblarSelector();
    gerRenderizarTodo();
  } catch (err) {
    const colIzq = document.getElementById('gerencia-columna-izquierda');
    if (colIzq) {
      colIzq.innerHTML = `<div class="rounded-2xl bg-red-950/40 border border-red-800/50 p-5 text-xs text-red-300">Error al cargar informe: ${gerEsc(err?.message || String(err))}</div>`;
    }
  }
}

document.getElementById('filtro-proyecto-gerencia')?.addEventListener('change', (e) => {
  proyectoSeleccionado = e.target.value || 'TODAS';
  gerRenderizarTodo();
});

document.getElementById('btn-refrescar-gerencia')?.addEventListener('click', () => {
  gerCargarDatos();
});

document.getElementById('btn-imprimir-pdf-gerencia')?.addEventListener('click', () => {
  gerRenderizarTodo();
  window.print();
});

window.addEventListener('beforeprint', () => {
  const filtrados = proyectoSeleccionado === 'TODAS'
    ? gerProyectos
    : gerProyectos.filter((p) => gerNormalizarCodigo(p.codigo_proyecto ?? p.codigo) === proyectoSeleccionado);
  gerActualizarEncabezadoImpresion(filtrados.map(gerCalcularObra));
});

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  window.location.replace('index.html');
});

gerAsegurarBarraNavegacion();
gerCargarDatos();