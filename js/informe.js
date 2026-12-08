iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
if (typeof renderizarNavEscritorio === 'function') {
  renderizarNavEscritorio('informe.html');
}

const INF_CAJA_KEY = 'icps_rendiciones_caja_chica_v1';
const INF_BITACORAS_LOCAL_CLAVES = [
  'icps_terreno_bitacora_v1',
  'icps_bitacora_v1',
  'icps_bitacoras_v1'
];
const INF_TABLAS_COMPRAS = [
  'compras_gastos',
  'facturas_compras',
  'ordenes_compra',
  'gastos_proyecto'
];
const INF_COMPRAS_LOCAL_CLAVES = [
  'icps_compras_gastos_v1',
  'icps_compras_v1',
  'icps_facturas_v1',
  'compras_icps_v1'
];

let infProyectos = [];
let infBitacoras = [];
let infCompras = [];
let infCaja = [];
let infCombustible = [];

function infEsc(txt) {
  if (typeof escaparHtml === 'function') return escaparHtml(txt ?? '');
  return String(txt ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function infNormCod(cod) {
  return String(cod || '').trim().toUpperCase().replace(/\s+/g, '');
}

function infCLP(monto) {
  const n = Number(monto || 0);
  const signo = n < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(n)).toLocaleString('es-CL')}`;
}

function infNum(monto) {
  const n = Number(monto || 0);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

function infFechaISO(reg) {
  const raw = reg?.fecha || reg?.fecha_registro || reg?.fecha_emision || reg?.fecha_carga || reg?.created_at || reg?.creado_en || '';
  const s = String(raw).trim();
  if (!s) return '';
  return s.slice(0, 10);
}

function infExtraerPresupuesto(p) {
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

function infExtraerMonto(r) {
  const claves = ['monto_total', 'valor', 'monto', 'total', 'neto'];
  for (const k of claves) {
    if (r && k in r && r[k] !== undefined && r[k] !== null && r[k] !== '') {
      const n = Number(r[k]);
      if (Number.isFinite(n)) return n;
    }
  }
  return 0;
}

function infExtraerMontoBitacora(b) {
  if (!b || typeof b !== 'object') return 0;
  const preferido = b.es_estimativo === false ? b.monto_real_hh : b.monto_estimado_hh;
  if (preferido !== undefined && preferido !== null && preferido !== '' && Number.isFinite(Number(preferido))) {
    return Number(preferido);
  }
  const fallback = b.es_estimativo === false ? b.monto_estimado_hh : b.monto_real_hh;
  if (fallback !== undefined && fallback !== null && fallback !== '' && Number.isFinite(Number(fallback))) {
    return Number(fallback);
  }
  return infExtraerMonto(b);
}

function infExtraerHorasBitacora(b) {
  if (!b || typeof b !== 'object') return 0;
  const candidatos = [
    b.es_estimativo === false ? b.horas_reales : b.horas_estimadas,
    b.horas_hh,
    b.total_horas,
    b.horas,
    b.hh
  ];
  for (const val of candidatos) {
    if (val !== undefined && val !== null && val !== '' && Number.isFinite(Number(val))) {
      return Number(val);
    }
  }
  return 0;
}

function infLeerLocal(claves) {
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

async function infCargarCompras() {
  if (!db) return infLeerLocal(INF_COMPRAS_LOCAL_CLAVES);
  for (const tabla of INF_TABLAS_COMPRAS) {
    try {
      const res = await db.from(tabla).select('*');
      if (!res.error && Array.isArray(res.data)) return res.data;
    } catch (_) {}
  }
  return infLeerLocal(INF_COMPRAS_LOCAL_CLAVES);
}

async function infCargarCombustible() {
  if (!db) return [];
  try {
    const res = await db.from('cargas_combustible').select('*');
    if (!res.error && Array.isArray(res.data)) return res.data;
  } catch (_) {}
  return [];
}

async function infCargarBitacoras() {
  if (db) {
    try {
      const res = await db.from('bitacoras').select('*');
      if (!res.error && Array.isArray(res.data)) return res.data;
    } catch (_) {}
  }
  return infLeerLocal(INF_BITACORAS_LOCAL_CLAVES);
}

function infObtenerFiltros() {
  return {
    tipo: document.getElementById('inf-filtro-tipo')?.value || 'BITACORA',
    obra: infNormCod(document.getElementById('inf-filtro-obra')?.value || 'TODAS') || 'TODAS',
    desde: (document.getElementById('inf-fecha-desde')?.value || '').trim(),
    hasta: (document.getElementById('inf-fecha-hasta')?.value || '').trim()
  };
}

function infPasaFiltros(reg, filtros, incluirSinFecha = false) {
  const cod = infNormCod(reg?.codigo_proyecto ?? reg?.proyecto_codigo ?? reg?.codigo ?? reg?.obra);
  if (filtros.obra !== 'TODAS' && cod !== filtros.obra) return false;

  const fec = infFechaISO(reg);
  if (!fec) return incluirSinFecha;
  if (filtros.desde && fec < filtros.desde) return false;
  if (filtros.hasta && fec > filtros.hasta) return false;
  return true;
}

function infNombreObra(codNorm) {
  const p = infProyectos.find((x) => infNormCod(x.codigo_proyecto ?? x.codigo) === codNorm);
  return p ? String(p.nombre_proyecto || '').trim() : '';
}

function infPoblarObras() {
  const sel = document.getElementById('inf-filtro-obra');
  if (!sel) return;
  const actual = infNormCod(sel.value || 'TODAS') || 'TODAS';

  sel.innerHTML = `<option value="TODAS">Todas las Obras (Consolidado)</option>`;
  infProyectos.forEach((p) => {
    const cod = String(p.codigo_proyecto || p.codigo || '').trim().toUpperCase();
    const nom = String(p.nombre_proyecto || '').trim();
    const opt = document.createElement('option');
    opt.value = infNormCod(cod);
    opt.textContent = nom ? `${cod} — ${nom}` : cod;
    sel.appendChild(opt);
  });

  const existe = Array.from(sel.options).some((o) => o.value === actual);
  sel.value = existe ? actual : 'TODAS';
}

function infFilasBitacora(filtros) {
  return infBitacoras
    .filter((b) => infPasaFiltros(b, filtros, true))
    .map((b) => {
      const cod = infNormCod(b.codigo_proyecto ?? b.proyecto_codigo ?? b.codigo ?? b.obra) || 'SIN-COD';
      const horas = Number(infExtraerHorasBitacora(b) || 0);
      const monto = infNum(infExtraerMontoBitacora(b));
      const tipoHH = b.es_estimativo === false ? 'Real' : 'Estimativo';
      const detalle = b.detalle || b.actividad || b.observacion || b.observaciones || b.glosa || b.trabajador || b.cuadrilla || '';
      const patente = b.patente || b.vehiculo || b.movil || '';
      return {
        Fecha: infFechaISO(b),
        Codigo_Obra: cod,
        Nombre_Obra: infNombreObra(cod),
        Tipo_HH: tipoHH,
        Horas_HH: horas,
        Monto_CLP: monto,
        Patente_Movil: String(patente || ''),
        Detalle_Actividad: String(detalle || '')
      };
    });
}

function infFilasConsolidado(filtros) {
  const obrasBase = filtros.obra === 'TODAS'
    ? infProyectos
    : infProyectos.filter((p) => infNormCod(p.codigo_proyecto ?? p.codigo) === filtros.obra);

  return obrasBase.map((p) => {
    const cod = infNormCod(p.codigo_proyecto ?? p.codigo);
    const proy = infNum(infExtraerPresupuesto(p));
    const rrhh = infNum(
      infBitacoras
        .filter((b) => infNormCod(b.codigo_proyecto ?? b.proyecto_codigo ?? b.codigo ?? b.obra) === cod && infPasaFiltros(b, { ...filtros, obra: 'TODAS' }, true))
        .reduce((a, b) => a + infExtraerMontoBitacora(b), 0)
    );
    const comb = infNum(
      infCombustible
        .filter((c) => infNormCod(c.codigo_proyecto ?? c.proyecto_codigo ?? c.codigo ?? c.obra) === cod && infPasaFiltros(c, { ...filtros, obra: 'TODAS' }, true))
        .reduce((a, c) => a + infExtraerMonto(c), 0)
    );
    const comp = infNum(
      infCompras
        .filter((x) => infNormCod(x.codigo_proyecto ?? x.proyecto_codigo ?? x.codigo ?? x.obra) === cod && infPasaFiltros(x, { ...filtros, obra: 'TODAS' }, true))
        .reduce((a, x) => a + infExtraerMonto(x), 0)
    );
    const caja = infNum(
      infCaja
        .filter((r) => infNormCod(r.codigo_proyecto ?? r.proyecto_codigo ?? r.codigo ?? r.obra) === cod && infPasaFiltros(r, { ...filtros, obra: 'TODAS' }, true))
        .reduce((a, r) => a + infExtraerMonto(r), 0)
    );

    const imputado = rrhh + comb + comp + caja;
    const saldo = proy - imputado;
    const pct = proy > 0 ? Math.round((imputado / proy) * 100) : (imputado > 0 ? 100 : 0);

    return {
      Codigo_Obra: String(p.codigo_proyecto || cod).trim().toUpperCase(),
      Nombre_Obra: String(p.nombre_proyecto || '').trim(),
      Estado: String(p.estado || 'Activo').trim(),
      Proyectado_CLP: proy,
      RRHH_Bitacora_CLP: rrhh,
      Combustible_CLP: comb,
      Compras_CLP: comp,
      Caja_Chica_CLP: caja,
      Total_Imputado_CLP: imputado,
      Saldo_Disponible_CLP: saldo,
      Porcentaje_Ejecutado: pct
    };
  });
}

function infFilasCompras(filtros) {
  return infCompras
    .filter((x) => infPasaFiltros(x, filtros, true))
    .map((x) => {
      const cod = infNormCod(x.codigo_proyecto ?? x.proyecto_codigo ?? x.codigo ?? x.obra) || 'SIN-COD';
      const desc = x.descripcion || x.detalle || x.glosa || x.item || x.observacion || x.observaciones || '';
      const prov = x.proveedor || x.razon_social || x.rut_proveedor || '';
      const doc = x.numero_documento || x.folio || x.nro_documento || x.tipo_documento || '';
      return {
        Fecha: infFechaISO(x),
        Codigo_Obra: cod,
        Nombre_Obra: infNombreObra(cod),
        Documento: String(doc || ''),
        Proveedor: String(prov || ''),
        Detalle: String(desc || ''),
        Monto_CLP: infNum(infExtraerMonto(x))
      };
    });
}

function infFilasCaja(filtros) {
  return infCaja
    .filter((r) => infPasaFiltros(r, filtros, true))
    .map((r) => {
      const cod = infNormCod(r.codigo_proyecto ?? r.proyecto_codigo ?? r.codigo ?? r.obra) || 'SIN-COD';
      const desc = r.glosa || r.detalle || r.descripcion || r.motivo || r.observacion || r.observaciones || '';
      const resp = r.responsable || r.trabajador || r.nombre_trabajador || '';
      return {
        Fecha: infFechaISO(r),
        Codigo_Obra: cod,
        Nombre_Obra: infNombreObra(cod),
        Responsable: String(resp || ''),
        Detalle: String(desc || ''),
        Monto_CLP: infNum(infExtraerMonto(r))
      };
    });
}

function infFilasCombustible(filtros) {
  return infCombustible
    .filter((c) => infPasaFiltros(c, filtros, true))
    .map((c) => {
      const cod = infNormCod(c.codigo_proyecto ?? c.proyecto_codigo ?? c.codigo ?? c.obra) || 'SIN-COD';
      const litros = Number(c.litros ?? c.cantidad_litros ?? 0) || 0;
      const patente = c.patente || c.vehiculo || c.movil || '';
      const guia = c.guia || c.vale || c.numero_vale || c.observacion || '';
      return {
        Fecha: infFechaISO(c),
        Codigo_Obra: cod,
        Nombre_Obra: infNombreObra(cod),
        Patente: String(patente || ''),
        Litros: litros,
        Detalle_Guia: String(guia || ''),
        Monto_CLP: infNum(infExtraerMonto(c))
      };
    });
}

function infObtenerDatosVista(filtros) {
  switch (filtros.tipo) {
    case 'CONSOLIDADO': {
      const filas = infFilasConsolidado(filtros);
      return {
        tipo: 'CONSOLIDADO',
        titulo: 'Consolidado Contable por Obra',
        subtitulo: 'Proyectado vs. Imputado desglosado en RR. HH., Combustible, Compras y Caja Chica',
        filas
      };
    }
    case 'COMPRAS': {
      const filas = infFilasCompras(filtros);
      return {
        tipo: 'COMPRAS',
        titulo: 'Detalle de Compras y Facturas',
        subtitulo: 'Compras y gastos imputados a proyectos',
        filas
      };
    }
    case 'CAJA': {
      const filas = infFilasCaja(filtros);
      return {
        tipo: 'CAJA',
        titulo: 'Rendiciones de Caja Chica',
        subtitulo: 'Movimientos de caja chica imputados a obra',
        filas
      };
    }
    case 'COMBUSTIBLE': {
      const filas = infFilasCombustible(filtros);
      return {
        tipo: 'COMBUSTIBLE',
        titulo: 'Cargas de Combustible',
        subtitulo: 'Litros y montos de combustible imputados por proyecto',
        filas
      };
    }
    case 'BITACORA':
    default: {
      const filas = infFilasBitacora(filtros);
      return {
        tipo: 'BITACORA',
        titulo: 'Bitácora Completa (RR. HH. / Terreno)',
        subtitulo: 'Registro de horas hombre y montos imputados por obra',
        filas
      };
    }
  }
}

function infRenderizarTablaYMetricas() {
  const filtros = infObtenerFiltros();
  const vista = infObtenerDatosVista(filtros);
  const filas = vista.filas;

  const obrasSet = new Set();
  filas.forEach((f) => {
    const c = infNormCod(f.Codigo_Obra);
    if (c && c !== 'SIN-COD') obrasSet.add(c);
  });

  const setTxt = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };

  setTxt('inf-tabla-titulo', vista.titulo);
  setTxt('inf-tabla-subtitulo', vista.subtitulo);
  setTxt('inf-badge-conteo', `${filas.length} fila${filas.length === 1 ? '' : 's'}`);

  setTxt('print-inf-titulo', `${vista.titulo} · ICPS SpA`);
  const rangoTxt = (filtros.desde || filtros.hasta)
    ? ` · Periodo: ${filtros.desde || 'Inicio'} al ${filtros.hasta || 'Hoy'}`
    : '';
  const obraTxt = filtros.obra === 'TODAS' ? 'Todas las obras' : `Obra ${filtros.obra}`;
  setTxt('print-inf-subtitulo', `${obraTxt}${rangoTxt}`);
  const ahora = new Date();
  setTxt('print-inf-fecha', `Emitido: ${ahora.toLocaleDateString('es-CL')} ${ahora.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}`);

  const headEl = document.getElementById('inf-tabla-head');
  const bodyEl = document.getElementById('inf-tabla-body');
  const footEl = document.getElementById('inf-tabla-foot');

  if (!filas.length) {
    setTxt('inf-kpi-1-label', 'Registros Filtrados');
    setTxt('inf-kpi-1-val', '0');
    setTxt('inf-kpi-2-label', 'Horas / Cantidad');
    setTxt('inf-kpi-2-val', '0');
    setTxt('inf-kpi-3-label', 'Monto Total');
    setTxt('inf-kpi-3-val', '$0');
    setTxt('inf-kpi-4-label', 'Obras Involucradas');
    setTxt('inf-kpi-4-val', filtros.obra === 'TODAS' ? '0' : '1');

    if (headEl) headEl.innerHTML = '';
    if (bodyEl) bodyEl.innerHTML = `<tr><td class="py-6 text-center text-gray-400">No hay registros para los filtros seleccionados.</td></tr>`;
    if (footEl) footEl.innerHTML = '';
    return;
  }

  if (vista.tipo === 'CONSOLIDADO') {
    const totProy = filas.reduce((a, r) => a + infNum(r.Proyectado_CLP), 0);
    const totImp = filas.reduce((a, r) => a + infNum(r.Total_Imputado_CLP), 0);
    const totSaldo = filas.reduce((a, r) => a + infNum(r.Saldo_Disponible_CLP), 0);
    const pctGlobal = totProy > 0 ? Math.round((totImp / totProy) * 100) : (totImp > 0 ? 100 : 0);

    setTxt('inf-kpi-1-label', 'Obras en Informe');
    setTxt('inf-kpi-1-val', String(filas.length));
    setTxt('inf-kpi-2-label', '% Ejecución Global');
    setTxt('inf-kpi-2-val', `${pctGlobal}%`);
    setTxt('inf-kpi-3-label', 'Total Imputado');
    setTxt('inf-kpi-3-val', infCLP(totImp));
    setTxt('inf-kpi-4-label', 'Saldo Disponible');
    setTxt('inf-kpi-4-val', infCLP(totSaldo));

    if (headEl) {
      headEl.innerHTML = `
        <tr>
          <th class="py-2.5 pr-2">Obra</th>
          <th class="py-2.5 px-2">Nombre Proyecto</th>
          <th class="py-2.5 px-2 text-right">Proyectado</th>
          <th class="py-2.5 px-2 text-right">RR. HH.</th>
          <th class="py-2.5 px-2 text-right">Combust.</th>
          <th class="py-2.5 px-2 text-right">Compras</th>
          <th class="py-2.5 px-2 text-right">Caja Chica</th>
          <th class="py-2.5 px-2 text-right">Imputado</th>
          <th class="py-2.5 px-2 text-right">Saldo</th>
          <th class="py-2.5 pl-2 text-right">% Ejec.</th>
        </tr>
      `;
    }

    if (bodyEl) {
      bodyEl.innerHTML = filas.map((r) => `
        <tr class="hover:bg-gray-900/50">
          <td class="py-2 pr-2 font-mono font-bold text-cyan-300 whitespace-nowrap">${infEsc(r.Codigo_Obra)}</td>
          <td class="py-2 px-2 text-white font-semibold">${infEsc(r.Nombre_Obra)}</td>
          <td class="py-2 px-2 text-right font-mono">${infCLP(r.Proyectado_CLP)}</td>
          <td class="py-2 px-2 text-right font-mono text-cyan-200">${infCLP(r.RRHH_Bitacora_CLP)}</td>
          <td class="py-2 px-2 text-right font-mono text-sky-200">${infCLP(r.Combustible_CLP)}</td>
          <td class="py-2 px-2 text-right font-mono text-amber-200">${infCLP(r.Compras_CLP)}</td>
          <td class="py-2 px-2 text-right font-mono text-purple-200">${infCLP(r.Caja_Chica_CLP)}</td>
          <td class="py-2 px-2 text-right font-mono font-bold text-amber-300">${infCLP(r.Total_Imputado_CLP)}</td>
          <td class="py-2 px-2 text-right font-mono font-bold ${r.Saldo_Disponible_CLP < 0 ? 'text-red-400' : 'text-emerald-400'}">${infCLP(r.Saldo_Disponible_CLP)}</td>
          <td class="py-2 pl-2 text-right font-mono font-bold">${r.Porcentaje_Ejecutado}%</td>
        </tr>
      `).join('');
    }

    if (footEl) {
      footEl.innerHTML = `
        <tr>
          <td colspan="2" class="py-2.5 pr-2">TOTALES</td>
          <td class="py-2.5 px-2 text-right">${infCLP(totProy)}</td>
          <td class="py-2.5 px-2 text-right">${infCLP(filas.reduce((a, r) => a + infNum(r.RRHH_Bitacora_CLP), 0))}</td>
          <td class="py-2.5 px-2 text-right">${infCLP(filas.reduce((a, r) => a + infNum(r.Combustible_CLP), 0))}</td>
          <td class="py-2.5 px-2 text-right">${infCLP(filas.reduce((a, r) => a + infNum(r.Compras_CLP), 0))}</td>
          <td class="py-2.5 px-2 text-right">${infCLP(filas.reduce((a, r) => a + infNum(r.Caja_Chica_CLP), 0))}</td>
          <td class="py-2.5 px-2 text-right text-amber-300">${infCLP(totImp)}</td>
          <td class="py-2.5 px-2 text-right ${totSaldo < 0 ? 'text-red-400' : 'text-emerald-400'}">${infCLP(totSaldo)}</td>
          <td class="py-2.5 pl-2 text-right">${pctGlobal}%</td>
        </tr>
      `;
    }
    return;
  }

  const totalMonto = filas.reduce((a, r) => a + infNum(r.Monto_CLP), 0);
  const totalHoras = filas.reduce((a, r) => a + (Number(r.Horas_HH || 0) || 0), 0);
  const totalLitros = filas.reduce((a, r) => a + (Number(r.Litros || 0) || 0), 0);

  setTxt('inf-kpi-1-label', 'Registros Filtrados');
  setTxt('inf-kpi-1-val', String(filas.length));

  if (vista.tipo === 'BITACORA') {
    setTxt('inf-kpi-2-label', 'Total Horas HH');
    setTxt('inf-kpi-2-val', `${totalHoras.toLocaleString('es-CL')} hrs`);
  } else if (vista.tipo === 'COMBUSTIBLE') {
    setTxt('inf-kpi-2-label', 'Total Litros');
    setTxt('inf-kpi-2-val', `${totalLitros.toLocaleString('es-CL')} L`);
  } else {
    setTxt('inf-kpi-2-label', 'Movimientos');
    setTxt('inf-kpi-2-val', String(filas.length));
  }

  setTxt('inf-kpi-3-label', 'Monto Total');
  setTxt('inf-kpi-3-val', infCLP(totalMonto));
  setTxt('inf-kpi-4-label', 'Obras Involucradas');
  setTxt('inf-kpi-4-val', String(obrasSet.size));

  const keys = Object.keys(filas[0]);
  if (headEl) {
    headEl.innerHTML = `
      <tr>
        ${keys.map((k) => {
          const esDer = /monto|horas|litros/i.test(k);
          return `<th class="py-2.5 px-2 ${esDer ? 'text-right' : ''}">${infEsc(k.replace(/_/g, ' '))}</th>`;
        }).join('')}
      </tr>
    `;
  }

  if (bodyEl) {
    bodyEl.innerHTML = filas.map((fila) => `
      <tr class="hover:bg-gray-900/50">
        ${keys.map((k) => {
          const val = fila[k];
          if (/monto/i.test(k)) {
            return `<td class="py-2 px-2 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${infCLP(val)}</td>`;
          }
          if (/horas|litros/i.test(k)) {
            return `<td class="py-2 px-2 text-right font-mono text-cyan-200 whitespace-nowrap">${infEsc(val)}</td>`;
          }
          if (/codigo_obra/i.test(k)) {
            return `<td class="py-2 px-2 font-mono font-bold text-cyan-300 whitespace-nowrap">${infEsc(val)}</td>`;
          }
          return `<td class="py-2 px-2 text-gray-200">${infEsc(val)}</td>`;
        }).join('')}
      </tr>
    `).join('');
  }

  if (footEl) {
    footEl.innerHTML = `
      <tr>
        ${keys.map((k, idx) => {
          if (idx === 0) return `<td class="py-2.5 px-2">TOTAL</td>`;
          if (/monto/i.test(k)) return `<td class="py-2.5 px-2 text-right text-amber-300">${infCLP(totalMonto)}</td>`;
          if (/horas/i.test(k)) return `<td class="py-2.5 px-2 text-right text-cyan-300">${totalHoras.toLocaleString('es-CL')}</td>`;
          if (/litros/i.test(k)) return `<td class="py-2.5 px-2 text-right text-cyan-300">${totalLitros.toLocaleString('es-CL')}</td>`;
          return `<td class="py-2.5 px-2"></td>`;
        }).join('')}
      </tr>
    `;
  }
}

function infAgregarHojaAutoAncho(wb, filas, nombreHoja) {
  const safeName = String(nombreHoja || 'Hoja')
    .replace(/[\\/?*[\]:]/g, '_')
    .slice(0, 31) || 'Hoja';

  const data = filas && filas.length ? filas : [{ Mensaje: 'Sin registros para este criterio' }];
  const ws = XLSX.utils.json_to_sheet(data);
  const headers = Object.keys(data[0]);

  ws['!cols'] = headers.map((h) => {
    const maxLen = data.reduce((max, row) => {
      const v = row[h] === undefined || row[h] === null ? '' : String(row[h]);
      return Math.max(max, v.length);
    }, String(h).length);
    return { wch: Math.min(55, Math.max(12, maxLen + 3)) };
  });

  XLSX.utils.book_append_sheet(wb, ws, safeName);
}

function infDescargarXLSX(wb, nombreBase) {
  if (typeof XLSX === 'undefined') {
    alert('No se cargó la librería Excel (XLSX). Verifica tu conexión a internet y recarga.');
    return;
  }
  const fecha = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${nombreBase}_${fecha}.xlsx`);
}

function infExportarBitacoraObraFiltrada() {
  const filtros = infObtenerFiltros();
  const bitFiltros = { ...filtros, tipo: 'BITACORA' };
  const filas = infFilasBitacora(bitFiltros);
  const wb = XLSX.utils.book_new();

  const resumen = [{
    Filtro_Obra: filtros.obra,
    Fecha_Desde: filtros.desde || 'Todas',
    Fecha_Hasta: filtros.hasta || 'Todas',
    Total_Registros: filas.length,
    Total_Horas_HH: filas.reduce((a, r) => a + (Number(r.Horas_HH) || 0), 0),
    Total_Monto_CLP: filas.reduce((a, r) => a + infNum(r.Monto_CLP), 0)
  }];

  infAgregarHojaAutoAncho(wb, resumen, 'Resumen');
  infAgregarHojaAutoAncho(wb, filas, filtros.obra === 'TODAS' ? 'Bitacora_General' : `Bitacora_${filtros.obra}`);
  infDescargarXLSX(wb, filtros.obra === 'TODAS' ? 'ICPS_Bitacora_Completa' : `ICPS_Bitacora_${filtros.obra}`);
}

function infExportarBitacoraSeparadaPorObra() {
  const filtros = infObtenerFiltros();
  const baseSinObra = { ...filtros, obra: 'TODAS', tipo: 'BITACORA' };
  const todasFilas = infFilasBitacora(baseSinObra);

  const wb = XLSX.utils.book_new();
  infAgregarHojaAutoAncho(wb, todasFilas, 'Bitacora_General');

  const codigos = Array.from(
    new Set([
      ...infProyectos.map((p) => infNormCod(p.codigo_proyecto ?? p.codigo)).filter(Boolean),
      ...todasFilas.map((r) => infNormCod(r.Codigo_Obra)).filter(Boolean)
    ])
  );

  codigos.forEach((cod) => {
    const porObra = todasFilas.filter((r) => infNormCod(r.Codigo_Obra) === cod);
    infAgregarHojaAutoAncho(wb, porObra, cod);
  });

  infDescargarXLSX(wb, 'ICPS_Bitacora_Por_Obra');
}

function infExportarContableMaestro() {
  const filtros = infObtenerFiltros();
  const wb = XLSX.utils.book_new();

  infAgregarHojaAutoAncho(wb, infFilasConsolidado({ ...filtros, obra: 'TODAS' }), 'Resumen_Obras');
  infAgregarHojaAutoAncho(wb, infFilasBitacora({ ...filtros, obra: 'TODAS' }), 'Bitacoras_HH');
  infAgregarHojaAutoAncho(wb, infFilasCompras({ ...filtros, obra: 'TODAS' }), 'Compras_Facturas');
  infAgregarHojaAutoAncho(wb, infFilasCaja({ ...filtros, obra: 'TODAS' }), 'Caja_Chica');
  infAgregarHojaAutoAncho(wb, infFilasCombustible({ ...filtros, obra: 'TODAS' }), 'Combustible');

  infDescargarXLSX(wb, 'ICPS_Informe_Contable_Maestro');
}

function infExportarVistaActual() {
  const filtros = infObtenerFiltros();
  const vista = infObtenerDatosVista(filtros);
  const wb = XLSX.utils.book_new();
  const hoja = filtros.obra === 'TODAS' ? vista.tipo : `${vista.tipo}_${filtros.obra}`;
  infAgregarHojaAutoAncho(wb, vista.filas, hoja);
  infDescargarXLSX(wb, `ICPS_${vista.tipo.toLowerCase()}${filtros.obra === 'TODAS' ? '' : '_' + filtros.obra}`);
}

async function infCargarTodo() {
  if (!db) {
    const bodyEl = document.getElementById('inf-tabla-body');
    if (bodyEl) {
      bodyEl.innerHTML = `<tr><td class="py-6 text-center text-red-400">No hay conexión inicializada con Supabase.</td></tr>`;
    }
    return;
  }

  try {
    const resProy = await db.from('proyectos').select('*');
    infProyectos = !resProy.error && Array.isArray(resProy.data) ? resProy.data : [];

    infBitacoras = await infCargarBitacoras();
    infCompras = await infCargarCompras();
    infCombustible = await infCargarCombustible();

    infCaja = infLeerLocal([INF_CAJA_KEY]);
    try {
      const resCaja = await db.from('rendiciones_caja_chica').select('*');
      if (!resCaja.error && Array.isArray(resCaja.data) && resCaja.data.length > 0) {
        infCaja = resCaja.data;
      }
    } catch (_) {}

    infPoblarObras();
    infRenderizarTablaYMetricas();
  } catch (err) {
    const bodyEl = document.getElementById('inf-tabla-body');
    if (bodyEl) {
      bodyEl.innerHTML = `<tr><td class="py-6 text-center text-red-400">Error al cargar informes: ${infEsc(err?.message || String(err))}</td></tr>`;
    }
  }
}

['inf-filtro-tipo', 'inf-filtro-obra', 'inf-fecha-desde', 'inf-fecha-hasta'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', infRenderizarTablaYMetricas);
});

document.getElementById('btn-recargar-informes')?.addEventListener('click', infCargarTodo);
document.getElementById('btn-imprimir-informe-pdf')?.addEventListener('click', () => {
  infRenderizarTablaYMetricas();
  window.print();
});

document.getElementById('btn-xlsx-bitacora-obra')?.addEventListener('click', infExportarBitacoraObraFiltrada);
document.getElementById('btn-xlsx-bitacora-separada')?.addEventListener('click', infExportarBitacoraSeparadaPorObra);
document.getElementById('btn-xlsx-contable-completo')?.addEventListener('click', infExportarContableMaestro);
document.getElementById('btn-xlsx-vista-actual')?.addEventListener('click', infExportarVistaActual);

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  window.location.replace('index.html');
});

infCargarTodo();