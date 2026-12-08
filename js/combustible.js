iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
renderizarNavEscritorio('combustible.html');

const FLOTA_RESPALDO_COMBUSTIBLE = [
  { patente: 'HKPL41', tipo_vehiculo: 'Camión Pluma', marca: 'Mercedes-Benz', modelo: 'Atego 1828', numero_chasis: '9BM958068KB148210', odometro_actual: 184520 },
  { patente: 'JTRM82', tipo_vehiculo: 'Camión Pluma', marca: 'Mercedes-Benz', modelo: 'Atego 1828', numero_chasis: '9BM958068MB219405', odometro_actual: 112340 },
  { patente: 'LFDX19', tipo_vehiculo: 'Camioneta', marca: 'Toyota', modelo: 'Hilux 2.8 4x4', numero_chasis: 'MR0HA3CD7N0194821', odometro_actual: 78450 },
  { patente: 'PGTW55', tipo_vehiculo: 'Camioneta', marca: 'Toyota', modelo: 'Hilux 2.4 4x4', numero_chasis: 'MR0HA3CD6P0258194', odometro_actual: 52190 },
  { patente: 'RKLN27', tipo_vehiculo: 'Camioneta', marca: 'Nissan', modelo: 'NP300 Navara 2.3 4x4', numero_chasis: '3N6CD33B4MK410982', odometro_actual: 96800 },
  { patente: 'SHBV63', tipo_vehiculo: 'Camioneta', marca: 'Nissan', modelo: 'NP300 Frontier 2.3 4x2', numero_chasis: '3N6CD33B8NK528319', odometro_actual: 68210 },
  { patente: 'TVMP91', tipo_vehiculo: 'Camioneta', marca: 'Mitsubishi', modelo: 'L200 Katana 2.4 4x4', numero_chasis: 'MMCJNKL10LH034912', odometro_actual: 134600 }
];

let flotaVehiculos = [];
let servicentros = [];
let cargas = [];
let filtroCombustible = '';

function formatearCLP(monto) {
  const num = Number(monto || 0);
  const signo = num < 0 ? '-' : '';
  return `${signo}$${Math.abs(Math.round(num)).toLocaleString('es-CL')}`;
}

function limpiarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function formatearRut(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return limpio;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  const cuerpoFormateado = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${cuerpoFormateado}-${dv}`;
}

function validarRutChileno(rut) {
  const limpio = limpiarRut(rut);
  if (!/^\d{7,8}[0-9K]$/.test(limpio)) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);

  let suma = 0;
  let mult = 2;
  for (let i = cuerpo.length - 1; i >= 0; i -= 1) {
    suma += Number(cuerpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);
  return dv === dvEsperado;
}

function normalizarPatente(patente) {
  return String(patente || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
}

function mostrarError(msg) {
  const el = document.getElementById('comb-error');
  const ok = document.getElementById('comb-ok');
  ok?.classList.add('hidden');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function mostrarOk(msg) {
  const el = document.getElementById('comb-ok');
  const err = document.getElementById('comb-error');
  err?.classList.add('hidden');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function limpiarMensajes() {
  document.getElementById('comb-error')?.classList.add('hidden');
  document.getElementById('comb-ok')?.classList.add('hidden');
}

function establecerFechaHoy() {
  const el = document.getElementById('comb-fecha');
  if (!el || el.value) return;
  const hoy = new Date();
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  el.value = `${y}-${m}-${d}`;
}

async function cargarFlotaDesdeSupabase() {
  const mapa = new Map();

  FLOTA_RESPALDO_COMBUSTIBLE.forEach((v) => {
    const pat = normalizarPatente(v.patente);
    if (pat) {
      mapa.set(pat, {
        patente: pat,
        tipo_vehiculo: String(v.tipo_vehiculo || '').trim(),
        marca: String(v.marca || '').trim(),
        modelo: String(v.modelo || '').trim(),
        numero_chasis: String(v.numero_chasis || '').trim(),
        odometro_actual: Number(v.odometro_actual || 0) || null
      });
    }
  });

  if (db) {
    const { data, error } = await db
      .from('vehiculos')
      .select('*')
      .order('patente', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      data.forEach((v) => {
        const pat = normalizarPatente(v.patente);
        if (!pat) return;
        const prev = mapa.get(pat) || {};
        mapa.set(pat, {
          patente: pat,
          tipo_vehiculo: String(v.tipo_vehiculo || prev.tipo_vehiculo || '').trim(),
          marca: String(v.marca || prev.marca || '').trim(),
          modelo: String(v.modelo || prev.modelo || '').trim(),
          numero_chasis: String(v.numero_chasis || prev.numero_chasis || '').trim(),
          odometro_actual: Number(v.odometro_actual ?? prev.odometro_actual ?? 0) || null
        });
      });
    }
  }

  flotaVehiculos = Array.from(mapa.values());
  buscarEnFlota(false);
}

function buscarEnFlota(ocultarDespuesDeElegir = false) {
  const inputPat = document.getElementById('comb-patente');
  const boxSug = document.getElementById('sugerencias-flota');
  const pat = normalizarPatente(inputPat?.value || '');
  if (inputPat && inputPat.value !== pat) {
    inputPat.value = pat;
  }

  actualizarInfoKmPatente();
  verificarSecuenciaKm();

  if (!boxSug) return;

  if (ocultarDespuesDeElegir || !pat) {
    boxSug.classList.add('hidden');
    boxSug.innerHTML = '';
    return;
  }

  const coincidencias = flotaVehiculos.filter((v) =>
    v.patente.includes(pat) ||
    v.tipo_vehiculo.toLowerCase().includes(pat.toLowerCase()) ||
    v.marca.toLowerCase().includes(pat.toLowerCase()) ||
    v.modelo.toLowerCase().includes(pat.toLowerCase()) ||
    v.numero_chasis.toLowerCase().includes(pat.toLowerCase())
  ).slice(0, 8);

  if (!coincidencias.length) {
    boxSug.classList.add('hidden');
    boxSug.innerHTML = '';
    return;
  }

  boxSug.innerHTML = coincidencias.map((v) => {
    const detalle = [v.tipo_vehiculo, v.marca, v.modelo].filter(Boolean).join(' · ');
    return `
      <button type="button" data-pat-flota="${escaparHtml(v.patente)}"
        class="btn-sel-flota w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2 text-xs">
        <span class="font-mono font-bold text-icps-cyan shrink-0">${escaparHtml(v.patente)}</span>
        <span class="text-gray-200 truncate">${escaparHtml(detalle || 'Vehículo flota')}</span>
      </button>
    `;
  }).join('');
  boxSug.classList.remove('hidden');

  boxSug.querySelectorAll('.btn-sel-flota').forEach((btn) => {
    btn.addEventListener('click', () => {
      const selPat = btn.getAttribute('data-pat-flota') || '';
      if (inputPat) inputPat.value = selPat;
      buscarEnFlota(true);
    });
  });
}

function buscarServicentro(ocultarDespuesDeElegir = false) {
  const inputNom = document.getElementById('comb-nombre-servicentro');
  const inputRut = document.getElementById('comb-rut-servicentro');
  const sel = document.getElementById('select-servicentro');
  const boxSug = document.getElementById('sugerencias-servicentro');
  const texto = String(inputNom?.value || '').trim().toLowerCase();

  if (!boxSug) return;

  if (ocultarDespuesDeElegir || !texto) {
    boxSug.classList.add('hidden');
    boxSug.innerHTML = '';
    return;
  }

  const coincidencias = servicentros.filter((s) =>
    s.nombre.toLowerCase().includes(texto) ||
    limpiarRut(s.rut).toLowerCase().includes(limpiarRut(texto).toLowerCase())
  ).slice(0, 8);

  if (!coincidencias.length) {
    boxSug.classList.add('hidden');
    boxSug.innerHTML = '';
    return;
  }

  boxSug.innerHTML = coincidencias.map((s) => {
    const idxReal = servicentros.findIndex((item) => item.rut === s.rut && item.nombre === s.nombre);
    return `
      <button type="button" data-serv-idx="${idxReal}"
        class="btn-sel-serv w-full text-left px-3 py-2 hover:bg-gray-800 flex items-center justify-between gap-2 text-xs">
        <span class="font-bold text-white truncate">${escaparHtml(s.nombre)}</span>
        <span class="font-mono text-icps-cyan shrink-0">${escaparHtml(s.rut)}</span>
      </button>
    `;
  }).join('');
  boxSug.classList.remove('hidden');

  boxSug.querySelectorAll('.btn-sel-serv').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-serv-idx'));
      const s = servicentros[idx];
      if (!s) return;
      if (inputNom) inputNom.value = s.nombre;
      if (inputRut) inputRut.value = s.rut;
      if (sel && idx >= 0) sel.value = String(idx);
      buscarServicentro(true);
    });
  });
}

async function cargarProyectosSelect() {
  const sel = document.getElementById('comb-proyecto');
  if (!sel || !db) return;

  const { data, error } = await db.from('proyectos').select('*');
  if (error) {
    mostrarError(`No se pudieron cargar proyectos: ${error.message}`);
    return;
  }

  const actual = sel.value;
  sel.innerHTML = '<option value="">General / Sin imputar</option>' + (data || []).map((p) => {
    const cod = String(p.codigo_proyecto || p.codigo || '').trim().toUpperCase();
    const nom = String(p.nombre_proyecto || p.nombre || '').trim();
    return `<option value="${escaparHtml(cod)}">${escaparHtml(cod)}${nom ? ` · ${escaparHtml(nom)}` : ''}</option>`;
  }).join('');
  if (actual) sel.value = actual;
}

async function cargarDatosCombustible() {
  if (!db) {
    mostrarError('No hay conexión inicializada con Supabase (revisa js/config.js).');
    return;
  }

  const resServ = await db.from('servicentros_combustible').select('*');
  if (resServ.error) {
    mostrarError(`Error al leer servicentros_combustible: ${resServ.error.message}`);
  } else {
    servicentros = (resServ.data || []).map((s) => ({
      id: s.id,
      rut: formatearRut(s.rut || s.rut_servicentro || ''),
      nombre: String(s.nombre || s.nombre_servicentro || '').trim()
    })).filter((s) => s.rut && s.nombre);
  }

  const resCargas = await db.from('cargas_combustible').select('*');
  if (resCargas.error) {
    mostrarError(`Error al leer cargas_combustible: ${resCargas.error.message}`);
  } else {
    cargas = Array.isArray(resCargas.data) ? resCargas.data : [];
  }

  renderizarSelectServicentros();
  renderizarCargas();
  actualizarInfoKmPatente();
}

function renderizarSelectServicentros() {
  const sel = document.getElementById('select-servicentro');
  const countEl = document.getElementById('count-servicentros');
  if (countEl) countEl.textContent = String(servicentros.length);

  if (sel) {
    sel.innerHTML = '<option value="">-- Seleccionar servicentro --</option>' +
      servicentros.map((s, idx) => `<option value="${idx}">${escaparHtml(s.nombre)} (${escaparHtml(s.rut)})</option>`).join('');
  }
}

document.getElementById('select-servicentro')?.addEventListener('change', (e) => {
  const idx = Number(e.target.value);
  if (Number.isNaN(idx) || !servicentros[idx]) return;
  document.getElementById('comb-rut-servicentro').value = servicentros[idx].rut;
  document.getElementById('comb-nombre-servicentro').value = servicentros[idx].nombre;
  buscarServicentro(true);
});

document.getElementById('comb-nombre-servicentro')?.addEventListener('input', () => buscarServicentro(false));

document.getElementById('comb-rut-servicentro')?.addEventListener('blur', (e) => {
  const limpio = limpiarRut(e.target.value);
  if (limpio.length >= 2) {
    e.target.value = formatearRut(limpio);
  }
});

async function registrarOActualizarServicentro(rutRaw, nombreRaw) {
  if (!db) {
    return { ok: false, mensaje: 'No hay conexión con Supabase.' };
  }

  const rutFmt = formatearRut(rutRaw);
  const nombre = String(nombreRaw || '').trim();

  if (!validarRutChileno(rutFmt)) {
    return { ok: false, mensaje: 'El RUT del servicentro no es válido según regla chilena.' };
  }
  if (!nombre) {
    return { ok: false, mensaje: 'Ingresa el nombre del servicentro (ej: Copec Norte).' };
  }

  const { error } = await db
    .from('servicentros_combustible')
    .upsert({ rut: rutFmt, nombre }, { onConflict: 'rut' });

  if (error) {
    return { ok: false, mensaje: `Error al guardar servicentro en Supabase: ${error.message}` };
  }

  const resServ = await db.from('servicentros_combustible').select('*');
  if (!resServ.error && Array.isArray(resServ.data)) {
    servicentros = resServ.data.map((s) => ({
      id: s.id,
      rut: formatearRut(s.rut || s.rut_servicentro || ''),
      nombre: String(s.nombre || s.nombre_servicentro || '').trim()
    })).filter((s) => s.rut && s.nombre);
  }

  renderizarSelectServicentros();
  return { ok: true, registro: { rut: rutFmt, nombre } };
}

document.getElementById('btn-guardar-solo-servicentro')?.addEventListener('click', async () => {
  limpiarMensajes();
  const rut = document.getElementById('comb-rut-servicentro')?.value || '';
  const nombre = document.getElementById('comb-nombre-servicentro')?.value || '';
  const res = await registrarOActualizarServicentro(rut, nombre);
  if (!res.ok) {
    mostrarError(res.mensaje);
    return;
  }
  document.getElementById('comb-rut-servicentro').value = res.registro.rut;
  mostrarOk(`Servicentro "${res.registro.nombre}" (${res.registro.rut}) guardado en Supabase.`);
});

function obtenerUltimoKmDePatente(patente) {
  const pat = normalizarPatente(patente);
  if (!pat) return null;

  let maxKm = null;

  cargas
    .filter((c) => normalizarPatente(c.patente) === pat && Number(c.km) > 0)
    .forEach((c) => {
      const k = Number(c.km);
      if (maxKm === null || k > maxKm) maxKm = k;
    });

  const ficha = flotaVehiculos.find((v) => v.patente === pat);
  if (ficha && typeof ficha.odometro_actual === 'number' && ficha.odometro_actual > 0) {
    if (maxKm === null || ficha.odometro_actual > maxKm) maxKm = ficha.odometro_actual;
  }

  return maxKm;
}

function actualizarInfoKmPatente() {
  const pat = normalizarPatente(document.getElementById('comb-patente')?.value || '');
  const infoEl = document.getElementById('info-ultimo-km-patente');
  if (!infoEl) return;
  if (!pat) {
    infoEl.textContent = 'Último km: —';
    return;
  }
  const ultimoKm = obtenerUltimoKmDePatente(pat);
  infoEl.textContent = ultimoKm !== null
    ? `Último km registrado para ${pat}: ${ultimoKm.toLocaleString('es-CL')} km`
    : `Sin registros previos de km para ${pat}`;
}

function verificarSecuenciaKm() {
  const pat = normalizarPatente(document.getElementById('comb-patente')?.value || '');
  const kmActual = Number(document.getElementById('comb-km')?.value || 0);
  const bloque = document.getElementById('alerta-km-bloque');
  const texto = document.getElementById('alerta-km-texto');
  const check = document.getElementById('confirmar-km-excepcion');

  if (!pat || !kmActual) {
    bloque?.classList.add('hidden');
    return true;
  }

  const ultimoKm = obtenerUltimoKmDePatente(pat);
  if (ultimoKm !== null && kmActual < ultimoKm) {
    if (bloque && texto) {
      texto.textContent = `Atención: el kilometraje ingresado (${kmActual.toLocaleString('es-CL')} km) es menor al último registrado para ${pat} (${ultimoKm.toLocaleString('es-CL')} km).`;
      bloque.classList.remove('hidden');
    }
    return Boolean(check?.checked);
  }

  bloque?.classList.add('hidden');
  if (check) check.checked = false;
  return true;
}

document.getElementById('comb-patente')?.addEventListener('input', () => buscarEnFlota(false));
document.getElementById('comb-km')?.addEventListener('input', verificarSecuenciaKm);
document.getElementById('confirmar-km-excepcion')?.addEventListener('change', verificarSecuenciaKm);

document.getElementById('form-combustible')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  limpiarMensajes();

  if (!db) {
    mostrarError('No hay conexión con Supabase.');
    return;
  }

  const fecha = document.getElementById('comb-fecha')?.value || '';
  const patente = normalizarPatente(document.getElementById('comb-patente')?.value || '');
  const codigoProyecto = String(document.getElementById('comb-proyecto')?.value || '').trim().toUpperCase();
  const rutServ = formatearRut(document.getElementById('comb-rut-servicentro')?.value || '');
  const nombreServ = String(document.getElementById('comb-nombre-servicentro')?.value || '').trim();
  const guardarCatalogo = Boolean(document.getElementById('guardar-servicentro-catalogo')?.checked);
  const tipoCombustible = String(document.getElementById('comb-tipo')?.value || 'Diesel').trim();
  const litros = Number(document.getElementById('comb-litros')?.value || 0);
  const valor = Number(document.getElementById('comb-valor')?.value || 0);
  const km = Number(document.getElementById('comb-km')?.value || 0);
  const documento = String(document.getElementById('comb-documento')?.value || '').trim();
  const observacion = String(document.getElementById('comb-observacion')?.value || '').trim();

  if (!fecha) {
    mostrarError('Selecciona la fecha de la carga.');
    return;
  }
  if (patente.length < 4) {
    mostrarError('Ingresa una patente válida (máximo 6 caracteres).');
    return;
  }
  if (!validarRutChileno(rutServ)) {
    mostrarError('El RUT del servicentro no es válido según regla chilena.');
    return;
  }
  if (!nombreServ) {
    mostrarError('Ingresa el nombre del servicentro.');
    return;
  }
  if (!Number.isFinite(litros) || litros <= 0) {
    mostrarError('Ingresa los litros cargados (obligatorio para calcular rendimientos).');
    return;
  }
  if (!Number.isFinite(valor) || valor <= 0) {
    mostrarError('Ingresa un valor cargado mayor a $0.');
    return;
  }
  if (!Number.isFinite(km) || km < 0) {
    mostrarError('Ingresa un kilometraje válido.');
    return;
  }
  if (!verificarSecuenciaKm()) {
    mostrarError('El kilometraje es menor al último registrado para esa patente. Marca la casilla de confirmación si corresponde.');
    return;
  }

  const btn = document.getElementById('btn-guardar-comb');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';
  }

  if (guardarCatalogo) {
    const resServ = await registrarOActualizarServicentro(rutServ, nombreServ);
    if (!resServ.ok) {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Registrar Carga';
      }
      mostrarError(resServ.mensaje);
      return;
    }
  }

  const nuevaCarga = {
    id: `comb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fecha,
    patente,
    codigo_proyecto: codigoProyecto || null,
    rut_servicentro: rutServ,
    nombre_servicentro: nombreServ,
    tipo_combustible: tipoCombustible,
    litros: Number(litros.toFixed(2)),
    valor: Math.round(valor),
    km: Math.round(km),
    documento: documento || null,
    observacion: observacion || null
  };

  const { error } = await db.from('cargas_combustible').insert(nuevaCarga);

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Registrar Carga';
  }

  if (error) {
    mostrarError(`Error al guardar en cargas_combustible: ${error.message}`);
    return;
  }

  await cargarDatosCombustible();
  document.getElementById('comb-litros').value = '';
  document.getElementById('comb-valor').value = '';
  document.getElementById('comb-km').value = '';
  document.getElementById('comb-documento').value = '';
  document.getElementById('comb-observacion').value = '';
  if (document.getElementById('confirmar-km-excepcion')) {
    document.getElementById('confirmar-km-excepcion').checked = false;
  }
  document.getElementById('alerta-km-bloque')?.classList.add('hidden');

  mostrarOk(`Carga registrada en Supabase para ${patente} (${nuevaCarga.litros} L) en ${nombreServ} por ${formatearCLP(nuevaCarga.valor)}.`);
});

function renderizarCargas() {
  const q = (filtroCombustible || document.getElementById('filtro-combustible')?.value || '').trim().toLowerCase();

  let totalPesos = 0;
  let totalLitros = 0;
  cargas.forEach((c) => {
    totalPesos += Number(c.valor ?? c.monto ?? c.monto_total ?? 0);
    totalLitros += Number(c.litros ?? 0);
  });

  const ordenadas = [...cargas].sort((a, b) => {
    const fCmp = String(b.fecha || '').localeCompare(String(a.fecha || ''));
    if (fCmp !== 0) return fCmp;
    return Number(b.km || 0) - Number(a.km || 0);
  });

  const ultima = ordenadas[0];

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  setTxt('count-cargas', String(cargas.length));
  setTxt('kpi-total-pesos', formatearCLP(totalPesos));
  setTxt('kpi-total-litros', `${totalLitros.toLocaleString('es-CL', { maximumFractionDigits: 2 })} L`);
  setTxt('kpi-num-cargas', String(cargas.length));
  setTxt('kpi-ultimo-km', ultima ? `${Number(ultima.km || 0).toLocaleString('es-CL')} km` : '0 km');
  setTxt('kpi-ultima-patente', ultima ? `${ultima.patente} · ${ultima.nombre_servicentro || ''}` : 'Sin cargas aún');

  const filtradas = ordenadas.filter((c) => {
    if (!q) return true;
    return (
      String(c.patente || '').toLowerCase().includes(q) ||
      String(c.nombre_servicentro || '').toLowerCase().includes(q) ||
      String(c.rut_servicentro || '').toLowerCase().includes(q) ||
      String(c.tipo_combustible || '').toLowerCase().includes(q) ||
      String(c.codigo_proyecto || '').toLowerCase().includes(q)
    );
  });

  const tbody = document.getElementById('tabla-combustible');
  if (!tbody) return;

  if (!filtradas.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-xs text-gray-400">${cargas.length ? 'No hay cargas que coincidan con el filtro.' : 'Aún no hay cargas de combustible registradas en Supabase.'}</td></tr>`;
    return;
  }

  tbody.innerHTML = filtradas.map((c) => {
    const monto = Number(c.valor ?? c.monto ?? c.monto_total ?? 0);
    const kmVal = Number(c.km || 0);
    const litrosVal = Number(c.litros || 0);
    return `
      <tr class="hover:bg-gray-900/60 align-middle">
        <td class="py-3 pr-3 font-mono whitespace-nowrap text-gray-200">${escaparHtml(c.fecha || '')}</td>
        <td class="py-3 px-3 whitespace-nowrap">
          <div class="font-mono font-bold text-icps-cyan">${escaparHtml(c.patente || '')}</div>
          ${c.codigo_proyecto ? `<div class="text-[10px] text-gray-400">${escaparHtml(c.codigo_proyecto)}</div>` : ''}
        </td>
        <td class="py-3 px-3">
          <div class="font-bold text-white">${escaparHtml(c.nombre_servicentro || '')}</div>
          <div class="text-[10px] font-mono text-gray-400">${escaparHtml(c.rut_servicentro || '')}</div>
        </td>
        <td class="py-3 px-3 whitespace-nowrap">
          <span class="px-2 py-0.5 rounded bg-gray-800 border border-gray-700 text-[11px] font-semibold text-gray-200">
            ${escaparHtml(c.tipo_combustible || 'Diesel')}
          </span>
        </td>
        <td class="py-3 px-3 text-right font-mono whitespace-nowrap text-gray-200">${kmVal.toLocaleString('es-CL')} km</td>
        <td class="py-3 px-3 text-right font-mono whitespace-nowrap text-gray-200">${litrosVal.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L</td>
        <td class="py-3 px-3 text-right font-mono font-bold whitespace-nowrap text-amber-300">${formatearCLP(monto)}</td>
        <td class="py-3 pl-3 text-right whitespace-nowrap">
          <button type="button" data-del-comb="${escaparHtml(c.id)}"
            class="btn-eliminar-comb px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-[11px] font-semibold text-red-300 border border-red-500/40">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-eliminar-comb').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-comb');
      if (!confirm('¿Eliminar este registro de combustible en Supabase?')) return;
      const { error } = await db.from('cargas_combustible').delete().eq('id', id);
      if (error) {
        mostrarError(`Error al eliminar en Supabase: ${error.message}`);
        return;
      }
      await cargarDatosCombustible();
    });
  });
}

document.getElementById('filtro-combustible')?.addEventListener('input', (e) => {
  filtroCombustible = e.target.value || '';
  renderizarCargas();
});

establecerFechaHoy();
cargarFlotaDesdeSupabase();
cargarProyectosSelect();
cargarDatosCombustible();