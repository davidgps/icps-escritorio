iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
if (typeof renderizarNavEscritorio === 'function') {
  renderizarNavEscritorio('informe.html');
}

const TABLA_PROYECTOS = 'proyectos';
const TABLA_BITACORAS = 'bitacoras';
const TABLA_COMPRAS = 'compras_gastos';
const TABLA_RENDICIONES = 'rendiciones_caja_chica';
const TABLA_CAJAS = 'caja_chica';
const TABLA_COMBUSTIBLE = 'cargas_combustible';

let infProyectos = [];
let infBitacoras = [];
let infCompras = [];
let infRendiciones = [];
let infCajas = [];
let infCombustible = [];
let infErrorCarga = '';

function infEsc(v) {
  if (typeof escaparHtml === 'function') return escaparHtml(v ?? '');
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function infFormatearCLP(n) {
  const num = Number(n || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function infFormatearNum(n, dec = 0) {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return '0';
  return num.toLocaleString('es-CL', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec
  });
}

function infNormalizarCodigo(c) {
  return String(c || '').trim().toUpperCase().replace(/\s+/g, '');
}

function infFormatearFecha(iso) {
  if (!iso) return '—';
  const str = String(iso).slice(0, 10);
  const parts = str.split('-');
  if (parts.length === 3) return `${parts[2]}-${parts[1]}-${parts[0]}`;
  return str;
}

function infNombreObra(codigo) {
  const cod = infNormalizarCodigo(codigo);
  if (!cod || cod === 'GENERAL') return 'Gasto General / Sin Obra';
  const p = infProyectos.find((x) => infNormalizarCodigo(x.codigo_proyecto) === cod);
  return p?.nombre_proyecto ? String(p.nombre_proyecto).trim() : cod;
}

function infPresupuestoObra(codigo) {
  const cod = infNormalizarCodigo(codigo);
  const p = infProyectos.find((x) => infNormalizarCodigo(x.codigo_proyecto) === cod);
  return Number(p?.proyeccion_gasto ?? p?.presupuesto_inicial ?? 0) || 0;
}

function infPoblarFiltroObras() {
  const sel = document.getElementById('inf-filtro-obra');
  if (!sel) return;

  const actual = sel.value || 'TODAS';
  const codigos = new Set();

  infProyectos.forEach((p) => {
    const c = infNormalizarCodigo(p.codigo_proyecto);
    if (c) codigos.add(c);
  });
  infBitacoras.forEach((b) => {
    const c = infNormalizarCodigo(b.codigo_proyecto);
    if (c) codigos.add(c);
  });
  infCompras.forEach((x) => {
    const c = infNormalizarCodigo(x.codigo_proyecto);
    if (c) codigos.add(c);
  });
  infRendiciones.forEach((x) => {
    const c = infNormalizarCodigo(x.codigo_proyecto);
    if (c) codigos.add(c);
  });
  infCombustible.forEach((x) => {
    const c = infNormalizarCodigo(x.codigo_proyecto);
    if (c) codigos.add(c);
  });

  const ordenados = Array.from(codigos).sort((a, b) => a.localeCompare(b, 'es'));

  sel.innerHTML = '<option value="TODAS">Todas las Obras</option>';
  ordenados.forEach((cod) => {
    const opt = document.createElement('option');
    opt.value = cod;
    const nom = infNombreObra(cod);
    opt.textContent = nom && nom !== cod ? `${cod} — ${nom}` : cod;
    sel.appendChild(opt);
  });

  if (Array.from(sel.options).some((o) => o.value === actual)) {
    sel.value = actual;
  } else {
    sel.value = 'TODAS';
  }
}

function infDentroRangoFecha(fechaISO, desde, hasta) {
  const f = String(fechaISO || '').slice(0, 10);
  if (!f) return !desde && !hasta;
  if (desde && f < desde) return false;
  if (hasta && f > hasta) return false;
  return true;
}

function infMontoBitacora(b) {
  const pref = b.es_estimativo === false ? b.monto_real_hh : b.monto_estimado_hh;
  if (pref !== undefined && pref !== null && pref !== '' && Number.isFinite(Number(pref))) {
    return Number(pref);
  }
  const alt = b.es_estimativo === false ? b.monto_estimado_hh : b.monto_real_hh;
  if (alt !== undefined && alt !== null && alt !== '' && Number.isFinite(Number(alt))) {
    return Number(alt);
  }
  return 0;
}

function infHorasBitacora(b) {
  const h = b.horas_imputadas ?? b.horas_calculadas ?? 0;
  return Number.isFinite(Number(h)) ? Number(h) : 0;
}

async function infCargarDatos() {
  if (!db) {
    infErrorCarga = 'No hay conexión inicializada con Supabase.';
    infRenderizar();
    return;
  }

  infErrorCarga = '';
  const tbody = document.getElementById('inf-tabla-body');
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-xs text-gray-400">Cargando información desde Supabase...</td></tr>`;
  }

  try {
    const [resProy, resBit, resComp, resRend, resCajas, resComb] = await Promise.all([
      db.from(TABLA_PROYECTOS).select('*'),
      db.from(TABLA_BITACORAS).select('*'),
      db.from(TABLA_COMPRAS).select('*'),
      db.from(TABLA_RENDICIONES).select('*'),
      db.from(TABLA_CAJAS).select('*'),
      db.from(TABLA_COMBUSTIBLE).select('*')
    ]);

    const errores = [resProy.error, resBit.error, resComp.error, resRend.error, resCajas.error, resComb.error]
      .filter(Boolean)
      .map((e) => e.message);

    infProyectos = !resProy.error && Array.isArray(resProy.data) ? resProy.data : [];
    infBitacoras = !resBit.error && Array.isArray(resBit.data) ? resBit.data : [];
    infCompras = !resComp.error && Array.isArray(resComp.data) ? resComp.data : [];
    infRendiciones = !resRend.error && Array.isArray(resRend.data) ? resRend.data : [];
    infCajas = !resCajas.error && Array.isArray(resCajas.data) ? resCajas.data : [];
    infCombustible = !resComb.error && Array.isArray(resComb.data) ? resComb.data : [];

    if (errores.length) {
      infErrorCarga = `Aviso Supabase: ${errores.join(' · ')}`;
    }

    infPoblarFiltroObras();
    infRenderizar();
  } catch (err) {
    infErrorCarga = `Error al consultar Supabase: ${err?.message || String(err)}`;
    infRenderizar();
  }
}

function infObtenerFiltros() {
  return {
    tipo: (document.getElementById('inf-filtro-tipo')?.value || 'BITACORA').toUpperCase(),
    obra: infNormalizarCodigo(document.getElementById('inf-filtro-obra')?.value || 'TODAS') || 'TODAS',
    desde: (document.getElementById('inf-fecha-desde')?.value || '').trim(),
    hasta: (document.getElementById('inf-fecha-hasta')?.value || '').trim()
  };
}

function infConstruirFilas(filtros) {
  const { tipo, obra, desde, hasta } = filtros;
  const pasaObra = (cod) => obra === 'TODAS' || infNormalizarCodigo(cod) === obra;

  if (tipo === 'BITACORA') {
    const filas = infBitacoras
      .filter((b) => pasaObra(b.codigo_proyecto) && infDentroRangoFecha(b.fecha, desde, hasta))
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    return {
      titulo: 'Bitácora Completa (RR. HH.)',
      subtitulo: 'Registro de jornadas, cuadrilla, horas imputadas y costo HH en Supabase',
      columnas: ['Fecha', 'Obra', 'Responsable / Patente', 'Estado / Detalle', 'Horas HH', 'Costo HH'],
      filasExport: filas.map((b) => ({
        Fecha: String(b.fecha || '').slice(0, 10),
        Codigo_Obra: infNormalizarCodigo(b.codigo_proyecto) || 'GENERAL',
        Nombre_Obra: infNombreObra(b.codigo_proyecto),
        Responsable: b.responsable_nombre || '',
        Patente: b.patente || '',
        Cuadrilla: Number(b.cantidad_cuadrilla || 1),
        Estado: b.estado_jornada || '',
        Horas_HH: Number(infHorasBitacora(b).toFixed(2)),
        Monto_HH: Math.round(infMontoBitacora(b)),
        Detalle: b.detalle_faena || ''
      })),
      renderHtml: () =>
        filas.map((b) => {
          const cod = infNormalizarCodigo(b.codigo_proyecto) || 'GENERAL';
          const hh = infHorasBitacora(b);
          const monto = infMontoBitacora(b);
          return `
            <tr class="hover:bg-gray-900/60 align-top">
              <td class="py-2.5 pr-3 font-mono text-gray-300 whitespace-nowrap">${infEsc(infFormatearFecha(b.fecha))}</td>
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span class="font-mono font-bold text-icps-cyan">${infEsc(cod)}</span>
                <div class="text-[10px] text-gray-400 truncate max-w-[170px]">${infEsc(infNombreObra(cod))}</div>
              </td>
              <td class="py-2.5 px-3">
                <div class="font-semibold text-white">${infEsc(b.responsable_nombre || '—')}</div>
                <div class="font-mono text-[10px] text-gray-400">${infEsc(b.patente || '')} ${b.cantidad_cuadrilla ? `· ${b.cantidad_cuadrilla} pers.` : ''}</div>
              </td>
              <td class="py-2.5 px-3">
                <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-gray-800 text-gray-200">${infEsc(b.estado_jornada || 'Registrada')}</span>
                <div class="text-gray-300 mt-0.5">${infEsc(b.detalle_faena || b.ubicacion_texto || '—')}</div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono text-icps-cyan whitespace-nowrap">${infFormatearNum(hh, 1)} h</td>
              <td class="py-2.5 pl-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${infFormatearCLP(monto)}</td>
            </tr>
          `;
        }).join(''),
      footHtml: () => {
        const sumHH = filas.reduce((a, b) => a + infHorasBitacora(b), 0);
        const sumMonto = filas.reduce((a, b) => a + infMontoBitacora(b), 0);
        return `
          <tr>
            <td colspan="4" class="py-2.5 px-3 text-right">TOTAL (${filas.length} registros)</td>
            <td class="py-2.5 px-3 text-right text-icps-cyan">${infFormatearNum(sumHH, 1)} h</td>
            <td class="py-2.5 pl-3 text-right text-amber-300">${infFormatearCLP(sumMonto)}</td>
          </tr>
        `;
      },
      kpis: () => {
        const obrasSet = new Set(filas.map((b) => infNormalizarCodigo(b.codigo_proyecto)).filter(Boolean));
        const sumHH = filas.reduce((a, b) => a + infHorasBitacora(b), 0);
        const sumMonto = filas.reduce((a, b) => a + infMontoBitacora(b), 0);
        return {
          l1: 'Registros Bitácora', v1: String(filas.length),
          l2: 'Total Horas Hombre', v2: `${infFormatearNum(sumHH, 1)} h`,
          l3: 'Costo HH Imputado', v3: infFormatearCLP(sumMonto),
          l4: 'Obras Involucradas', v4: String(obrasSet.size)
        };
      }
    };
  }

  if (tipo === 'COMPRAS') {
    const filas = infCompras
      .filter((c) => pasaObra(c.codigo_proyecto) && infDentroRangoFecha(c.fecha_factura || c.fecha, desde, hasta))
      .sort((a, b) => String(b.fecha_factura || b.fecha || '').localeCompare(String(a.fecha_factura || a.fecha || '')));

    return {
      titulo: 'Compras y Facturas',
      subtitulo: 'Facturas de proveedores imputadas por proyecto en Supabase',
      columnas: ['Fecha', 'N° Factura', 'Obra', 'Proveedor / Detalle', 'Neto', 'Total'],
      filasExport: filas.map((c) => ({
        Fecha: String(c.fecha_factura || c.fecha || '').slice(0, 10),
        Numero_Factura: c.numero_factura || '',
        Codigo_Obra: infNormalizarCodigo(c.codigo_proyecto) || 'GENERAL',
        Nombre_Obra: infNombreObra(c.codigo_proyecto),
        Proveedor: c.proveedor_nombre || '',
        Categoria: c.categoria || '',
        Detalle: c.detalle_producto || c.detalle || '',
        Neto: Math.round(Number(c.monto_neto || 0)),
        IVA: Math.round(Number(c.iva || 0)),
        Total: Math.round(Number(c.monto_total || 0))
      })),
      renderHtml: () =>
        filas.map((c) => {
          const cod = infNormalizarCodigo(c.codigo_proyecto) || 'GENERAL';
          const fecha = c.fecha_factura || c.fecha;
          return `
            <tr class="hover:bg-gray-900/60 align-top">
              <td class="py-2.5 pr-3 font-mono text-gray-300 whitespace-nowrap">${infEsc(infFormatearFecha(fecha))}</td>
              <td class="py-2.5 px-3 font-mono font-bold text-white whitespace-nowrap">#${infEsc(c.numero_factura || '—')}</td>
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span class="font-mono font-bold text-icps-cyan">${infEsc(cod)}</span>
                <div class="text-[10px] text-gray-400 truncate max-w-[160px]">${infEsc(infNombreObra(cod))}</div>
              </td>
              <td class="py-2.5 px-3">
                <div class="font-bold text-gray-100">${infEsc(c.proveedor_nombre || '—')}</div>
                <div class="text-gray-300">${infEsc(c.detalle_producto || c.detalle || '—')}</div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono text-gray-300 whitespace-nowrap">${infFormatearCLP(c.monto_neto || 0)}</td>
              <td class="py-2.5 pl-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${infFormatearCLP(c.monto_total || 0)}</td>
            </tr>
          `;
        }).join(''),
      footHtml: () => {
        const sumNeto = filas.reduce((a, c) => a + Number(c.monto_neto || 0), 0);
        const sumTot = filas.reduce((a, c) => a + Number(c.monto_total || 0), 0);
        return `
          <tr>
            <td colspan="4" class="py-2.5 px-3 text-right">TOTAL (${filas.length} facturas)</td>
            <td class="py-2.5 px-3 text-right text-gray-200">${infFormatearCLP(sumNeto)}</td>
            <td class="py-2.5 pl-3 text-right text-amber-300">${infFormatearCLP(sumTot)}</td>
          </tr>
        `;
      },
      kpis: () => {
        const obrasSet = new Set(filas.map((c) => infNormalizarCodigo(c.codigo_proyecto)).filter(Boolean));
        const sumNeto = filas.reduce((a, c) => a + Number(c.monto_neto || 0), 0);
        const sumTot = filas.reduce((a, c) => a + Number(c.monto_total || 0), 0);
        return {
          l1: 'Facturas Listadas', v1: String(filas.length),
          l2: 'Total Neto', v2: infFormatearCLP(sumNeto),
          l3: 'Total Con IVA', v3: infFormatearCLP(sumTot),
          l4: 'Obras Involucradas', v4: String(obrasSet.size)
        };
      }
    };
  }

  if (tipo === 'CAJA') {
    const filas = infRendiciones
      .filter((r) => pasaObra(r.codigo_proyecto) && infDentroRangoFecha(r.fecha_boleta || r.fecha, desde, hasta))
      .sort((a, b) => String(b.fecha_boleta || b.fecha || '').localeCompare(String(a.fecha_boleta || a.fecha || '')));

    return {
      titulo: 'Caja Chica · Rendiciones y Boletas',
      subtitulo: 'Vales, boletas y facturas de caja chica imputadas por obra',
      columnas: ['Fecha', 'Responsable', 'Obra', 'Documento / Detalle', 'Combustible', 'Monto'],
      filasExport: filas.map((r) => ({
        Fecha: String(r.fecha_boleta || r.fecha || '').slice(0, 10),
        Responsable: r.responsable_nombre || '',
        Codigo_Obra: infNormalizarCodigo(r.codigo_proyecto) || 'GENERAL',
        Nombre_Obra: infNombreObra(r.codigo_proyecto),
        Tipo_Documento: r.tipo_documento || 'Boleta',
        Numero_Documento: r.numero_documento || '',
        Detalle: r.detalle_gasto || r.detalle || '',
        Origen_Combustible: r.origen_combustible ? 'Sí' : 'No',
        Monto: Math.round(Number(r.monto || 0))
      })),
      renderHtml: () =>
        filas.map((r) => {
          const cod = infNormalizarCodigo(r.codigo_proyecto) || 'GENERAL';
          const fecha = r.fecha_boleta || r.fecha;
          return `
            <tr class="hover:bg-gray-900/60 align-top">
              <td class="py-2.5 pr-3 font-mono text-gray-300 whitespace-nowrap">${infEsc(infFormatearFecha(fecha))}</td>
              <td class="py-2.5 px-3 font-semibold text-white whitespace-nowrap">${infEsc(r.responsable_nombre || '—')}</td>
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span class="font-mono font-bold text-icps-cyan">${infEsc(cod)}</span>
                <div class="text-[10px] text-gray-400 truncate max-w-[160px]">${infEsc(infNombreObra(cod))}</div>
              </td>
              <td class="py-2.5 px-3">
                <div class="font-bold text-gray-100">${infEsc(r.tipo_documento || 'Boleta')} ${r.numero_documento ? `#${infEsc(r.numero_documento)}` : ''}</div>
                <div class="text-gray-300">${infEsc(r.detalle_gasto || r.detalle || '—')}</div>
              </td>
              <td class="py-2.5 px-3 whitespace-nowrap">${r.origen_combustible ? '<span class="text-icps-cyan font-bold">Sí</span>' : '<span class="text-gray-400">No</span>'}</td>
              <td class="py-2.5 pl-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${infFormatearCLP(r.monto || 0)}</td>
            </tr>
          `;
        }).join(''),
      footHtml: () => {
        const sumM = filas.reduce((a, r) => a + Number(r.monto || 0), 0);
        return `
          <tr>
            <td colspan="5" class="py-2.5 px-3 text-right">TOTAL (${filas.length} rendiciones)</td>
            <td class="py-2.5 pl-3 text-right text-amber-300">${infFormatearCLP(sumM)}</td>
          </tr>
        `;
      },
      kpis: () => {
        const obrasSet = new Set(filas.map((r) => infNormalizarCodigo(r.codigo_proyecto)).filter(Boolean));
        const sumM = filas.reduce((a, r) => a + Number(r.monto || 0), 0);
        const sumComb = filas.filter((r) => Boolean(r.origen_combustible)).reduce((a, r) => a + Number(r.monto || 0), 0);
        return {
          l1: 'Rendiciones Listadas', v1: String(filas.length),
          l2: 'Combustible en Caja', v2: infFormatearCLP(sumComb),
          l3: 'Total Rendido', v3: infFormatearCLP(sumM),
          l4: 'Obras Involucradas', v4: String(obrasSet.size)
        };
      }
    };
  }

  if (tipo === 'COMBUSTIBLE') {
    const filas = infCombustible
      .filter((x) => pasaObra(x.codigo_proyecto) && infDentroRangoFecha(x.fecha, desde, hasta))
      .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    return {
      titulo: 'Combustible',
      subtitulo: 'Cargas de combustible registradas por patente y proyecto',
      columnas: ['Fecha', 'Patente', 'Obra', 'Servicentro / Tipo', 'Litros', 'Monto'],
      filasExport: filas.map((x) => ({
        Fecha: String(x.fecha || '').slice(0, 10),
        Patente: x.patente || '',
        Codigo_Obra: infNormalizarCodigo(x.codigo_proyecto) || 'GENERAL',
        Nombre_Obra: infNombreObra(x.codigo_proyecto),
        Servicentro: x.nombre_servicentro || '',
        Tipo_Combustible: x.tipo_combustible || '',
        Litros: Number(x.litros || 0),
        Valor: Math.round(Number(x.valor || 0))
      })),
      renderHtml: () =>
        filas.map((x) => {
          const cod = infNormalizarCodigo(x.codigo_proyecto) || 'GENERAL';
          return `
            <tr class="hover:bg-gray-900/60 align-top">
              <td class="py-2.5 pr-3 font-mono text-gray-300 whitespace-nowrap">${infEsc(infFormatearFecha(x.fecha))}</td>
              <td class="py-2.5 px-3 font-mono font-bold text-white whitespace-nowrap">${infEsc(x.patente || '—')}</td>
              <td class="py-2.5 px-3 whitespace-nowrap">
                <span class="font-mono font-bold text-icps-cyan">${infEsc(cod)}</span>
                <div class="text-[10px] text-gray-400 truncate max-w-[160px]">${infEsc(infNombreObra(cod))}</div>
              </td>
              <td class="py-2.5 px-3">
                <div class="font-semibold text-gray-100">${infEsc(x.nombre_servicentro || '—')}</div>
                <div class="text-[10px] text-gray-400">${infEsc(x.tipo_combustible || '')}</div>
              </td>
              <td class="py-2.5 px-3 text-right font-mono text-icps-cyan whitespace-nowrap">${infFormatearNum(x.litros || 0, 1)} L</td>
              <td class="py-2.5 pl-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${infFormatearCLP(x.valor || 0)}</td>
            </tr>
          `;
        }).join(''),
      footHtml: () => {
        const sumL = filas.reduce((a, x) => a + Number(x.litros || 0), 0);
        const sumV = filas.reduce((a, x) => a + Number(x.valor || 0), 0);
        return `
          <tr>
            <td colspan="4" class="py-2.5 px-3 text-right">TOTAL (${filas.length} cargas)</td>
            <td class="py-2.5 px-3 text-right text-icps-cyan">${infFormatearNum(sumL, 1)} L</td>
            <td class="py-2.5 pl-3 text-right text-amber-300">${infFormatearCLP(sumV)}</td>
          </tr>
        `;
      },
      kpis: () => {
        const obrasSet = new Set(filas.map((x) => infNormalizarCodigo(x.codigo_proyecto)).filter(Boolean));
        const sumL = filas.reduce((a, x) => a + Number(x.litros || 0), 0);
        const sumV = filas.reduce((a, x) => a + Number(x.valor || 0), 0);
        return {
          l1: 'Cargas Listadas', v1: String(filas.length),
          l2: 'Total Litros', v2: `${infFormatearNum(sumL, 1)} L`,
          l3: 'Monto Combustible', v3: infFormatearCLP(sumV),
          l4: 'Obras Involucradas', v4: String(obrasSet.size)
        };
      }
    };
  }

  // CONSOLIDADO CONTABLE POR OBRA
  const codigos = new Set();
  infProyectos.forEach((p) => { if (p.codigo_proyecto) codigos.add(infNormalizarCodigo(p.codigo_proyecto)); });
  infBitacoras.forEach((b) => { if (b.codigo_proyecto) codigos.add(infNormalizarCodigo(b.codigo_proyecto)); });
  infCompras.forEach((c) => { if (c.codigo_proyecto) codigos.add(infNormalizarCodigo(c.codigo_proyecto)); });
  infRendiciones.forEach((r) => { if (r.codigo_proyecto) codigos.add(infNormalizarCodigo(r.codigo_proyecto)); });
  infCombustible.forEach((x) => { if (x.codigo_proyecto) codigos.add(infNormalizarCodigo(x.codigo_proyecto)); });

  const filasCons = Array.from(codigos)
    .filter((cod) => pasaObra(cod))
    .sort((a, b) => a.localeCompare(b, 'es'))
    .map((cod) => {
      const proy = infPresupuestoObra(cod);
      const hh = infBitacoras
        .filter((b) => infNormalizarCodigo(b.codigo_proyecto) === cod && infDentroRangoFecha(b.fecha, desde, hasta))
        .reduce((a, b) => a + infMontoBitacora(b), 0);
      const comp = infCompras
        .filter((c) => infNormalizarCodigo(c.codigo_proyecto) === cod && infDentroRangoFecha(c.fecha_factura || c.fecha, desde, hasta))
        .reduce((a, c) => a + Number(c.monto_total || 0), 0);
      const caja = infRendiciones
        .filter((r) => infNormalizarCodigo(r.codigo_proyecto) === cod && !r.origen_combustible && infDentroRangoFecha(r.fecha_boleta || r.fecha, desde, hasta))
        .reduce((a, r) => a + Number(r.monto || 0), 0);
      const comb = infCombustible
        .filter((x) => infNormalizarCodigo(x.codigo_proyecto) === cod && infDentroRangoFecha(x.fecha, desde, hasta))
        .reduce((a, x) => a + Number(x.valor || 0), 0);
      const totalImputado = hh + comp + caja + comb;
      const saldo = proy - totalImputado;

      return {
        cod,
        nombre: infNombreObra(cod),
        proy,
        hh,
        comp,
        caja,
        comb,
        totalImputado,
        saldo
      };
    });

  return {
    titulo: 'Consolidado Contable por Obra',
    subtitulo: 'Proyección vs. Bitácora HH, Compras, Caja Chica y Combustible (sin doble conteo)',
    columnas: ['Obra', 'Proyección', 'HH / Compras', 'Caja / Comb.', 'Total Imputado', 'Saldo'],
    filasExport: filasCons.map((f) => ({
      Codigo_Obra: f.cod,
      Nombre_Obra: f.nombre,
      Proyeccion: Math.round(f.proy),
      Bitacora_HH: Math.round(f.hh),
      Compras: Math.round(f.comp),
      Caja_Chica: Math.round(f.caja),
      Combustible: Math.round(f.comb),
      Total_Imputado: Math.round(f.totalImputado),
      Saldo: Math.round(f.saldo)
    })),
    renderHtml: () =>
      filasCons.map((f) => `
        <tr class="hover:bg-gray-900/60 align-top">
          <td class="py-2.5 pr-3">
            <span class="font-mono font-bold text-icps-cyan">${infEsc(f.cod)}</span>
            <div class="text-[11px] text-gray-300">${infEsc(f.nombre)}</div>
          </td>
          <td class="py-2.5 px-3 text-right font-mono text-gray-200 whitespace-nowrap">${infFormatearCLP(f.proy)}</td>
          <td class="py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap">
            <div>HH: <span class="text-icps-cyan">${infFormatearCLP(f.hh)}</span></div>
            <div>Comp: <span class="text-amber-300">${infFormatearCLP(f.comp)}</span></div>
          </td>
          <td class="py-2.5 px-3 text-right font-mono text-xs whitespace-nowrap">
            <div>Caja: <span class="text-gray-200">${infFormatearCLP(f.caja)}</span></div>
            <div>Comb: <span class="text-gray-200">${infFormatearCLP(f.comb)}</span></div>
          </td>
          <td class="py-2.5 px-3 text-right font-mono font-bold text-amber-300 whitespace-nowrap">${infFormatearCLP(f.totalImputado)}</td>
          <td class="py-2.5 pl-3 text-right font-mono font-bold whitespace-nowrap ${f.saldo < 0 ? 'text-red-400' : 'text-icps-green'}">${infFormatearCLP(f.saldo)}</td>
        </tr>
      `).join(''),
    footHtml: () => {
      const sProy = filasCons.reduce((a, f) => a + f.proy, 0);
      const sImp = filasCons.reduce((a, f) => a + f.totalImputado, 0);
      const sSal = filasCons.reduce((a, f) => a + f.saldo, 0);
      return `
        <tr>
          <td class="py-2.5 pr-3">TOTAL (${filasCons.length} obras)</td>
          <td class="py-2.5 px-3 text-right">${infFormatearCLP(sProy)}</td>
          <td colspan="2"></td>
          <td class="py-2.5 px-3 text-right text-amber-300">${infFormatearCLP(sImp)}</td>
          <td class="py-2.5 pl-3 text-right ${sSal < 0 ? 'text-red-400' : 'text-icps-green'}">${infFormatearCLP(sSal)}</td>
        </tr>
      `;
    },
    kpis: () => {
      const sProy = filasCons.reduce((a, f) => a + f.proy, 0);
      const sImp = filasCons.reduce((a, f) => a + f.totalImputado, 0);
      return {
        l1: 'Obras Listadas', v1: String(filasCons.length),
        l2: 'Proyección Total', v2: infFormatearCLP(sProy),
        l3: 'Total Imputado', v3: infFormatearCLP(sImp),
        l4: 'Cajas Registradas', v4: String(infCajas.length)
      };
    }
  };
}

function infRenderizar() {
  const filtros = infObtenerFiltros();
  const cfg = infConstruirFilas(filtros);

  const k = cfg.kpis();
  const setTxt = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };

  setTxt('inf-kpi-1-label', k.l1);
  setTxt('inf-kpi-1-val', k.v1);
  setTxt('inf-kpi-2-label', k.l2);
  setTxt('inf-kpi-2-val', k.v2);
  setTxt('inf-kpi-3-label', k.l3);
  setTxt('inf-kpi-3-val', k.v3);
  setTxt('inf-kpi-4-label', k.l4);
  setTxt('inf-kpi-4-val', k.v4);

  setTxt('inf-tabla-titulo', cfg.titulo);
  setTxt('inf-tabla-subtitulo', infErrorCarga || cfg.subtitulo);
  setTxt('inf-badge-conteo', `${cfg.filasExport.length} ${cfg.filasExport.length === 1 ? 'fila' : 'filas'}`);

  setTxt('print-inf-titulo', `${cfg.titulo} · ICPS SpA`);
  setTxt(
    'print-inf-subtitulo',
    `Obra: ${filtros.obra === 'TODAS' ? 'Todas las obras' : `${filtros.obra} — ${infNombreObra(filtros.obra)}`} · Desde: ${filtros.desde || 'Inicio'} · Hasta: ${filtros.hasta || 'Hoy'}`
  );
  setTxt('print-inf-fecha', `Emitido: ${new Date().toLocaleString('es-CL')}`);

  const thead = document.getElementById('inf-tabla-head');
  if (thead) {
    thead.innerHTML = `<tr>${cfg.columnas.map((c, i) => `<th class="py-2.5 ${i === 0 ? 'pr-3' : i === cfg.columnas.length - 1 ? 'pl-3 text-right' : 'px-3'}">${infEsc(c)}</th>`).join('')}</tr>`;
  }

  const tbody = document.getElementById('inf-tabla-body');
  const tfoot = document.getElementById('inf-tabla-foot');

  if (!cfg.filasExport.length) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="${cfg.columnas.length}" class="py-6 text-center text-xs ${infErrorCarga ? 'text-red-400' : 'text-gray-400'}">${infEsc(infErrorCarga || 'No hay registros en Supabase para los filtros seleccionados.')}</td></tr>`;
    }
    if (tfoot) tfoot.innerHTML = '';
    return;
  }

  if (tbody) tbody.innerHTML = cfg.renderHtml();
  if (tfoot) tfoot.innerHTML = cfg.footHtml();
}

function infDescargarXLSX(hojas, nombreArchivo) {
  if (typeof XLSX === 'undefined') {
    alert('No se cargó la librería XLSX para generar el archivo Excel.');
    return;
  }
  const wb = XLSX.utils.book_new();
  hojas.forEach(({ nombre, datos }) => {
    const seguro = String(nombre || 'Hoja').replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Hoja';
    const ws = XLSX.utils.json_to_sheet(datos && datos.length ? datos : [{ Info: 'Sin registros en Supabase' }]);
    XLSX.utils.book_append_sheet(wb, ws, seguro);
  });
  XLSX.writeFile(wb, nombreArchivo);
}

function infExportarBitacoraObraFiltrada() {
  const { obra, desde, hasta } = infObtenerFiltros();
  const filas = infBitacoras
    .filter((b) => (obra === 'TODAS' || infNormalizarCodigo(b.codigo_proyecto) === obra) && infDentroRangoFecha(b.fecha, desde, hasta))
    .map((b) => ({
      Fecha: String(b.fecha || '').slice(0, 10),
      Codigo_Obra: infNormalizarCodigo(b.codigo_proyecto) || 'GENERAL',
      Nombre_Obra: infNombreObra(b.codigo_proyecto),
      Responsable: b.responsable_nombre || '',
      Patente: b.patente || '',
      Cuadrilla: Number(b.cantidad_cuadrilla || 1),
      Estado: b.estado_jornada || '',
      Horas_HH: Number(infHorasBitacora(b).toFixed(2)),
      Monto_HH: Math.round(infMontoBitacora(b)),
      Detalle: b.detalle_faena || ''
    }));

  infDescargarXLSX(
    [{ nombre: 'Bitacora_Obra', datos: filas }],
    `Bitacora_${obra}_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

function infExportarBitacoraSeparadaPorObra() {
  const { obra, desde, hasta } = infObtenerFiltros();
  const filtradas = infBitacoras.filter(
    (b) => (obra === 'TODAS' || infNormalizarCodigo(b.codigo_proyecto) === obra) && infDentroRangoFecha(b.fecha, desde, hasta)
  );
  const grupos = new Map();
  filtradas.forEach((b) => {
    const cod = infNormalizarCodigo(b.codigo_proyecto) || 'GENERAL';
    if (!grupos.has(cod)) grupos.set(cod, []);
    grupos.get(cod).push({
      Fecha: String(b.fecha || '').slice(0, 10),
      Codigo_Obra: cod,
      Nombre_Obra: infNombreObra(cod),
      Responsable: b.responsable_nombre || '',
      Patente: b.patente || '',
      Cuadrilla: Number(b.cantidad_cuadrilla || 1),
      Estado: b.estado_jornada || '',
      Horas_HH: Number(infHorasBitacora(b).toFixed(2)),
      Monto_HH: Math.round(infMontoBitacora(b)),
      Detalle: b.detalle_faena || ''
    });
  });

  const hojas = Array.from(grupos.entries()).map(([cod, datos]) => ({ nombre: cod, datos }));
  if (!hojas.length) hojas.push({ nombre: 'Bitacora', datos: [] });
  infDescargarXLSX(hojas, `Bitacoras_Por_Obra_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

function infExportarContableCompleto() {
  const cons = infConstruirFilas({ ...infObtenerFiltros(), tipo: 'CONSOLIDADO' }).filasExport;
  const hh = infConstruirFilas({ ...infObtenerFiltros(), tipo: 'BITACORA' }).filasExport;
  const comp = infConstruirFilas({ ...infObtenerFiltros(), tipo: 'COMPRAS' }).filasExport;
  const caja = infConstruirFilas({ ...infObtenerFiltros(), tipo: 'CAJA' }).filasExport;
  const comb = infConstruirFilas({ ...infObtenerFiltros(), tipo: 'COMBUSTIBLE' }).filasExport;

  infDescargarXLSX(
    [
      { nombre: 'Obras_Consolidado', datos: cons },
      { nombre: 'Bitacora_HH', datos: hh },
      { nombre: 'Compras', datos: comp },
      { nombre: 'Caja_Chica', datos: caja },
      { nombre: 'Combustible', datos: comb }
    ],
    `Contable_Completo_ICPS_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

function infExportarVistaActual() {
  const filtros = infObtenerFiltros();
  const cfg = infConstruirFilas(filtros);
  infDescargarXLSX(
    [{ nombre: filtros.tipo, datos: cfg.filasExport }],
    `Informe_${filtros.tipo}_${new Date().toISOString().slice(0, 10)}.xlsx`
  );
}

['inf-filtro-tipo', 'inf-filtro-obra', 'inf-fecha-desde', 'inf-fecha-hasta'].forEach((id) => {
  document.getElementById(id)?.addEventListener('change', infRenderizar);
});

document.getElementById('btn-recargar-informes')?.addEventListener('click', infCargarDatos);
document.getElementById('btn-imprimir-informe-pdf')?.addEventListener('click', () => {
  infRenderizar();
  window.print();
});

document.getElementById('btn-xlsx-bitacora-obra')?.addEventListener('click', infExportarBitacoraObraFiltrada);
document.getElementById('btn-xlsx-bitacora-separada')?.addEventListener('click', infExportarBitacoraSeparadaPorObra);
document.getElementById('btn-xlsx-contable-completo')?.addEventListener('click', infExportarContableCompleto);
document.getElementById('btn-xlsx-vista-actual')?.addEventListener('click', infExportarVistaActual);

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  if (typeof cerrarSesionUsuario === 'function') cerrarSesionUsuario();
  window.location.replace('index.html');
});

infCargarDatos();