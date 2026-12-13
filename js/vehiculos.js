const VEHICULOS_RESPALDO_ICPS = [
  {
    id: 'local-hkpl41',
    patente: 'HKPL41',
    tipo_vehiculo: 'Camión Pluma',
    marca: 'Mercedes-Benz',
    modelo: 'Atego 1828',
    equipo_levante: 'Grúa Palfinger PK 17001',
    ano: 2019,
    color: 'Blanco',
    numero_chasis: '9BM958068KB148210',
    numero_motor: '90696400841920',
    odometro_actual: 184520,
    capacidad_estanque_lt: 300,
    revision_tecnica_vence: '2027-06-30',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: '2027-05-15',
    estado: 'Operativo',
    observaciones: 'Unidad 01 · Grúa articulada PK 17001 con estabilizadores hidráulicos y toma de fuerza.'
  },
  {
    id: 'local-jtrm82',
    patente: 'JTRM82',
    tipo_vehiculo: 'Camión Pluma',
    marca: 'Mercedes-Benz',
    modelo: 'Atego 1828',
    equipo_levante: 'Grúa Palfinger PK 17001',
    ano: 2021,
    color: 'Blanco',
    numero_chasis: '9BM958068MB219405',
    numero_motor: '90696400912784',
    odometro_actual: 112340,
    capacidad_estanque_lt: 300,
    revision_tecnica_vence: '2027-08-31',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: '2027-07-20',
    estado: 'Operativo',
    observaciones: 'Unidad 02 · Grúa Palfinger PK 17001 operativa para faenas MT/BT y traslado de postes.'
  },
  {
    id: 'local-lfdx19',
    patente: 'LFDX19',
    tipo_vehiculo: 'Camioneta',
    marca: 'Toyota',
    modelo: 'Hilux 2.8 4x4',
    equipo_levante: null,
    ano: 2022,
    color: 'Gris Plata',
    numero_chasis: 'MR0HA3CD7N0194821',
    numero_motor: '1GD0482910',
    odometro_actual: 78450,
    capacidad_estanque_lt: 80,
    revision_tecnica_vence: '2027-04-30',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: null,
    estado: 'Operativo',
    observaciones: 'Camioneta de apoyo técnico y supervisión de obra.'
  },
  {
    id: 'local-pgtw55',
    patente: 'PGTW55',
    tipo_vehiculo: 'Camioneta',
    marca: 'Toyota',
    modelo: 'Hilux 2.4 4x4',
    equipo_levante: null,
    ano: 2023,
    color: 'Blanco',
    numero_chasis: 'MR0HA3CD6P0258194',
    numero_motor: '2GD0917345',
    odometro_actual: 52190,
    capacidad_estanque_lt: 80,
    revision_tecnica_vence: '2027-09-30',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: null,
    estado: 'Operativo',
    observaciones: 'Camioneta asignada a cuadrilla y traslado de materiales menores.'
  },
  {
    id: 'local-rkln27',
    patente: 'RKLN27',
    tipo_vehiculo: 'Camioneta',
    marca: 'Nissan',
    modelo: 'NP300 Navara 2.3 4x4',
    equipo_levante: null,
    ano: 2021,
    color: 'Plateado',
    numero_chasis: '3N6CD33B4MK410982',
    numero_motor: 'YS230148921',
    odometro_actual: 96800,
    capacidad_estanque_lt: 80,
    revision_tecnica_vence: '2026-10-15',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: null,
    estado: 'Observada',
    observaciones: 'Revisión técnica vencida el 15-10-2026; programar renovación en planta PRT.'
  },
  {
    id: 'local-shbv63',
    patente: 'SHBV63',
    tipo_vehiculo: 'Camioneta',
    marca: 'Nissan',
    modelo: 'NP300 Frontier 2.3 4x2',
    equipo_levante: null,
    ano: 2022,
    color: 'Blanco',
    numero_chasis: '3N6CD33B8NK528319',
    numero_motor: 'YS230195408',
    odometro_actual: 68210,
    capacidad_estanque_lt: 80,
    revision_tecnica_vence: '2027-05-31',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: null,
    estado: 'Operativo',
    observaciones: 'Documentación al día y en ruta operativa.'
  },
  {
    id: 'local-tvmp91',
    patente: 'TVMP91',
    tipo_vehiculo: 'Camioneta',
    marca: 'Mitsubishi',
    modelo: 'L200 Katana 2.4 4x4',
    equipo_levante: null,
    ano: 2020,
    color: 'Negro',
    numero_chasis: 'MMCJNKL10LH034912',
    numero_motor: '4N15U982341',
    odometro_actual: 134600,
    capacidad_estanque_lt: 75,
    revision_tecnica_vence: '2026-12-22',
    permiso_circulacion_vence: '2027-03-31',
    soap_vence: '2027-03-31',
    certificacion_grua_vence: null,
    estado: 'Por Vencer',
    observaciones: 'Revisión técnica por vencer el 22-12-2026; agendar revisión antes de fin de año.'
  }
];

let vehiculosCache = [];
let usandoRespaldoVehiculos = false;

iniciarRelojChile('live-clock');
aplicarEncabezadoUsuario('header-user-name');
renderizarNavEscritorio('vehiculos.html');

function formatearFechaCL(isoDate) {
  if (!isoDate) return '—';
  const partes = String(isoDate).slice(0, 10).split('-');
  if (partes.length !== 3) return String(isoDate);
  return `${partes[2]}-${partes[1]}-${partes[0]}`;
}

function diasHastaFecha(isoDate) {
  if (!isoDate) return null;
  const [y, m, d] = String(isoDate).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  const hoy = new Date();
  const hoyUtc = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const metaUtc = Date.UTC(y, m - 1, d);
  return Math.round((metaUtc - hoyUtc) / (1000 * 60 * 60 * 24));
}

function badgeRevisionTecnica(fechaIso) {
  const dias = diasHastaFecha(fechaIso);
  const textoFecha = formatearFechaCL(fechaIso);
  if (dias === null) {
    return `<span class="font-mono text-gray-400">${escaparHtml(textoFecha)}</span>`;
  }
  if (dias < 0) {
    return `
      <div class="space-y-1">
        <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950/70 text-red-300 border border-red-700/70">VENCIDA (${Math.abs(dias)}d)</span>
        <div class="font-mono text-[11px] text-red-300">${escaparHtml(textoFecha)}</div>
      </div>
    `;
  }
  if (dias <= 30) {
    return `
      <div class="space-y-1">
        <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">POR VENCER (${dias}d)</span>
        <div class="font-mono text-[11px] text-amber-200">${escaparHtml(textoFecha)}</div>
      </div>
    `;
  }
  return `
    <div class="space-y-1">
      <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-icps-green/15 text-icps-green border border-icps-green/30">VIGENTE (${dias}d)</span>
      <div class="font-mono text-[11px] text-gray-300">${escaparHtml(textoFecha)}</div>
    </div>
  `;
}

function abrirModalVehiculo(veh = null) {
  const modal = document.getElementById('modal-vehiculo');
  const errEl = document.getElementById('modal-veh-error');
  if (!modal) return;
  errEl.classList.add('hidden');

  if (veh) {
    document.getElementById('veh-id').value = veh.id;
    document.getElementById('veh-patente').value = veh.patente || '';
    document.getElementById('veh-tipo').value = veh.tipo_vehiculo || 'Camioneta';
    document.getElementById('veh-estado').value = veh.estado || 'Operativo';
    document.getElementById('veh-marca').value = veh.marca || '';
    document.getElementById('veh-modelo').value = veh.modelo || '';
    document.getElementById('veh-ano').value = veh.ano || '';
    document.getElementById('veh-color').value = veh.color || '';
    document.getElementById('veh-grua').value = veh.equipo_levante || '';
    document.getElementById('veh-cert-grua').value = veh.certificacion_grua_vence ? String(veh.certificacion_grua_vence).slice(0, 10) : '';
    document.getElementById('veh-chasis').value = veh.numero_chasis || '';
    document.getElementById('veh-motor').value = veh.numero_motor || '';
    document.getElementById('veh-odometro').value = Number(veh.odometro_actual || 0);
    document.getElementById('veh-estanque').value = Number(veh.capacidad_estanque_lt || 80);
    document.getElementById('veh-rt').value = veh.revision_tecnica_vence ? String(veh.revision_tecnica_vence).slice(0, 10) : '';
    document.getElementById('veh-pc').value = veh.permiso_circulacion_vence ? String(veh.permiso_circulacion_vence).slice(0, 10) : '';
    document.getElementById('veh-soap').value = veh.soap_vence ? String(veh.soap_vence).slice(0, 10) : '';
    document.getElementById('veh-obs').value = veh.observaciones || '';
    document.getElementById('modal-veh-titulo').textContent = `Modificar Vehículo (${veh.patente || ''})`;
    document.getElementById('btn-guardar-modal-veh').textContent = 'Guardar Cambios';
  } else {
    document.getElementById('veh-id').value = '';
    document.getElementById('veh-patente').value = '';
    document.getElementById('veh-tipo').value = 'Camioneta';
    document.getElementById('veh-estado').value = 'Operativo';
    document.getElementById('veh-marca').value = '';
    document.getElementById('veh-modelo').value = '';
    document.getElementById('veh-ano').value = '2024';
    document.getElementById('veh-color').value = '';
    document.getElementById('veh-grua').value = '';
    document.getElementById('veh-cert-grua').value = '';
    document.getElementById('veh-chasis').value = '';
    document.getElementById('veh-motor').value = '';
    document.getElementById('veh-odometro').value = '0';
    document.getElementById('veh-estanque').value = '80';
    document.getElementById('veh-rt').value = '';
    document.getElementById('veh-pc').value = '';
    document.getElementById('veh-soap').value = '';
    document.getElementById('veh-obs').value = '';
    document.getElementById('modal-veh-titulo').textContent = 'Nuevo Vehículo';
    document.getElementById('btn-guardar-modal-veh').textContent = 'Guardar Vehículo';
  }

  modal.classList.remove('hidden');
  document.getElementById('veh-patente').focus();
}

function cerrarModalVehiculo() {
  const modal = document.getElementById('modal-vehiculo');
  if (modal) modal.classList.add('hidden');
}

async function eliminarVehiculo(idVeh, patenteVeh = '') {
  const etiqueta = patenteVeh ? `el vehículo patente ${patenteVeh}` : 'este vehículo';
  const confirmado = confirm(`¿Seguro que deseas eliminar ${etiqueta}? Esta acción no se puede deshacer.`);
  if (!confirmado) return;

  if (db && !usandoRespaldoVehiculos && !String(idVeh).startsWith('local-')) {
    const { error } = await db
      .from('vehiculos')
      .delete()
      .eq('id', idVeh);

    if (error) {
      alert(`Error al eliminar vehículo: ${error.message}`);
      return;
    }
  } else {
    vehiculosCache = vehiculosCache.filter((v) => String(v.id) !== String(idVeh));
    aplicarKpisYTabla();
    return;
  }

  await cargarVehiculos();
}

function renderizarTablaVehiculos() {
  const filtro = (document.getElementById('filtro-vehiculos')?.value || '').trim().toLowerCase();
  const tbody = document.getElementById('tabla-vehiculos');
  if (!tbody) return;

  const lista = vehiculosCache.filter((v) => {
    if (!filtro) return true;
    return (
      String(v.patente || '').toLowerCase().includes(filtro) ||
      String(v.tipo_vehiculo || '').toLowerCase().includes(filtro) ||
      String(v.marca || '').toLowerCase().includes(filtro) ||
      String(v.modelo || '').toLowerCase().includes(filtro) ||
      String(v.equipo_levante || '').toLowerCase().includes(filtro) ||
      String(v.numero_chasis || '').toLowerCase().includes(filtro) ||
      String(v.numero_motor || '').toLowerCase().includes(filtro) ||
      String(v.estado || '').toLowerCase().includes(filtro)
    );
  });

  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="py-6 text-center text-gray-400">No hay vehículos que coincidan con el filtro.</td></tr>';
    return;
  }

  tbody.innerHTML = lista.map((v) => {
    const odometro = `${Number(v.odometro_actual || 0).toLocaleString('es-CL')} km`;
    const estanque = `${Number(v.capacidad_estanque_lt || 0).toLocaleString('es-CL')} L`;
    const gruaHtml = v.equipo_levante
      ? `<div class="text-[11px] text-icps-cyan font-semibold mt-0.5">${escaparHtml(v.equipo_levante)}</div>`
      : '';
    const certGruaHtml = v.certificacion_grua_vence
      ? `<div>Grúa: <span class="font-mono text-gray-200">${escaparHtml(formatearFechaCL(v.certificacion_grua_vence))}</span></div>`
      : '';

    return `
      <tr class="hover:bg-gray-900/60 align-top">
        <td class="py-3 pr-3 font-mono font-bold text-icps-cyan whitespace-nowrap">${escaparHtml(v.patente)}</td>
        <td class="py-3 px-3">
          <div class="font-bold text-white">${escaparHtml(v.marca)} ${escaparHtml(v.modelo)} <span class="text-gray-400 font-normal">(${escaparHtml(v.ano)})</span></div>
          <div class="text-[11px] text-gray-400">${escaparHtml(v.tipo_vehiculo)} · ${escaparHtml(v.color)} · <span class="text-gray-300">${escaparHtml(v.estado || 'Operativo')}</span></div>
          ${gruaHtml}
          ${v.observaciones ? `<p class="text-[11px] text-gray-400 mt-1">${escaparHtml(v.observaciones)}</p>` : ''}
        </td>
        <td class="py-3 px-3 font-mono text-[11px] text-gray-300">
          <div>CH: ${escaparHtml(v.numero_chasis)}</div>
          <div>MT: ${escaparHtml(v.numero_motor)}</div>
        </td>
        <td class="py-3 px-3 text-right font-mono text-gray-200 whitespace-nowrap">
          <div>${escaparHtml(odometro)}</div>
          <div class="text-[11px] text-gray-400">Est. ${escaparHtml(estanque)}</div>
        </td>
        <td class="py-3 px-3 whitespace-nowrap">${badgeRevisionTecnica(v.revision_tecnica_vence)}</td>
        <td class="py-3 px-3 text-[11px] text-gray-300 whitespace-nowrap">
          <div>PC: <span class="font-mono text-gray-200">${escaparHtml(formatearFechaCL(v.permiso_circulacion_vence))}</span></div>
          <div>SOAP: <span class="font-mono text-gray-200">${escaparHtml(formatearFechaCL(v.soap_vence))}</span></div>
          ${certGruaHtml}
        </td>
        <td class="py-3 pl-3 text-right whitespace-nowrap">
          <button type="button" data-editar-veh-id="${escaparHtml(v.id)}"
            class="btn-editar-veh px-2.5 py-1 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-700 text-[11px] font-semibold">
            Modificar
          </button>
          <button type="button" data-eliminar-veh-id="${escaparHtml(v.id)}" data-eliminar-veh-patente="${escaparHtml(v.patente || '')}"
            class="btn-eliminar-veh ml-1.5 px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 text-red-300 border border-red-500/40 text-[11px] font-semibold">
            Eliminar
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.querySelectorAll('.btn-editar-veh').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-editar-veh-id');
      const found = vehiculosCache.find((x) => String(x.id) === String(id));
      if (found) abrirModalVehiculo(found);
    });
  });

  tbody.querySelectorAll('.btn-eliminar-veh').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-eliminar-veh-id');
      const patente = btn.getAttribute('data-eliminar-veh-patente') || '';
      eliminarVehiculo(id, patente);
    });
  });
}

function aplicarKpisYTabla() {
  const total = vehiculosCache.length;
  const plumas = vehiculosCache.filter((v) => String(v.tipo_vehiculo || '').toLowerCase().includes('pluma')).length;
  const camionetas = vehiculosCache.filter((v) => String(v.tipo_vehiculo || '').toLowerCase().includes('camioneta')).length;

  let rtVencida = 0;
  let rtPorVencer = 0;
  let rtVigente = 0;

  vehiculosCache.forEach((v) => {
    const dias = diasHastaFecha(v.revision_tecnica_vence);
    if (dias === null) return;
    if (dias < 0) rtVencida += 1;
    else if (dias <= 30) rtPorVencer += 1;
    else rtVigente += 1;
  });

  document.getElementById('kpi-flota-total').textContent = String(total);
  document.getElementById('kpi-flota-desglose').textContent = `${plumas} camión pluma · ${camionetas} camioneta${camionetas === 1 ? '' : 's'}`;
  document.getElementById('kpi-rt-vencida').textContent = String(rtVencida);
  document.getElementById('kpi-rt-por-vencer').textContent = String(rtPorVencer);
  document.getElementById('kpi-rt-vigente').textContent = String(rtVigente);

  renderizarTablaVehiculos();
}

async function cargarVehiculos() {
  const tbody = document.getElementById('tabla-vehiculos');
  if (!tbody) return;

  if (db) {
    const { data, error } = await db
      .from('vehiculos')
      .select('*')
      .order('patente', { ascending: true });

    if (!error && Array.isArray(data) && data.length > 0) {
      vehiculosCache = data;
      usandoRespaldoVehiculos = false;
      aplicarKpisYTabla();
      return;
    }

    if (!error && Array.isArray(data) && data.length === 0) {
      const insertRes = await db.from('vehiculos').insert(
        VEHICULOS_RESPALDO_ICPS.map(({ id, ...rest }) => rest)
      ).select();

      if (!insertRes.error && Array.isArray(insertRes.data) && insertRes.data.length > 0) {
        vehiculosCache = insertRes.data;
        usandoRespaldoVehiculos = false;
        aplicarKpisYTabla();
        return;
      }
    }
  }

  vehiculosCache = VEHICULOS_RESPALDO_ICPS.map((v) => ({ ...v }));
  usandoRespaldoVehiculos = true;
  aplicarKpisYTabla();
}

document.getElementById('btn-cerrar-sesion')?.addEventListener('click', () => {
  cerrarSesionUsuario();
  window.location.href = 'index.html';
});

document.getElementById('btn-abrir-modal-vehiculo')?.addEventListener('click', () => abrirModalVehiculo(null));
document.getElementById('btn-cerrar-modal-veh')?.addEventListener('click', cerrarModalVehiculo);
document.getElementById('btn-cancelar-modal-veh')?.addEventListener('click', cerrarModalVehiculo);
document.getElementById('filtro-vehiculos')?.addEventListener('input', renderizarTablaVehiculos);

document.getElementById('form-modal-vehiculo')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('modal-veh-error');
  const btn = document.getElementById('btn-guardar-modal-veh');
  errEl.classList.add('hidden');

  const idEdicion = document.getElementById('veh-id').value.trim();
  const patente = document.getElementById('veh-patente').value.trim().toUpperCase();
  const tipo = document.getElementById('veh-tipo').value;
  const estado = document.getElementById('veh-estado').value;
  const marca = document.getElementById('veh-marca').value.trim();
  const modelo = document.getElementById('veh-modelo').value.trim();
  const ano = Number(document.getElementById('veh-ano').value);
  const color = document.getElementById('veh-color').value.trim();
  const grua = document.getElementById('veh-grua').value.trim() || null;
  const certGrua = document.getElementById('veh-cert-grua').value || null;
  const chasis = document.getElementById('veh-chasis').value.trim().toUpperCase();
  const motor = document.getElementById('veh-motor').value.trim().toUpperCase();
  const odometro = Number(document.getElementById('veh-odometro').value);
  const estanque = Number(document.getElementById('veh-estanque').value);
  const rt = document.getElementById('veh-rt').value;
  const pc = document.getElementById('veh-pc').value;
  const soap = document.getElementById('veh-soap').value;
  const obs = document.getElementById('veh-obs').value.trim() || null;

  if (!/^[A-Z0-9]{6}$/.test(patente)) {
    errEl.textContent = 'La patente debe tener exactamente 6 caracteres alfanuméricos (ej: HKPL41).';
    errEl.classList.remove('hidden');
    return;
  }

  if (!marca || !modelo || !color || !chasis || !motor || !rt || !pc || !soap) {
    errEl.textContent = 'Completa marca, modelo, color, chasis, motor y vencimientos de revisión técnica, permiso y SOAP.';
    errEl.classList.remove('hidden');
    return;
  }

  if (!Number.isFinite(ano) || ano < 1980 || ano > 2030 || !Number.isFinite(odometro) || odometro < 0 || !Number.isFinite(estanque) || estanque <= 0) {
    errEl.textContent = 'Verifica el año, odómetro y capacidad de estanque.';
    errEl.classList.remove('hidden');
    return;
  }

  const payload = {
    patente,
    tipo_vehiculo: tipo,
    estado,
    marca,
    modelo,
    ano,
    color,
    equipo_levante: grua,
    certificacion_grua_vence: certGrua,
    numero_chasis: chasis,
    numero_motor: motor,
    odometro_actual: Math.round(odometro),
    capacidad_estanque_lt: Math.round(estanque),
    revision_tecnica_vence: rt,
    permiso_circulacion_vence: pc,
    soap_vence: soap,
    observaciones: obs
  };

  if (db && !usandoRespaldoVehiculos && !idEdicion.startsWith('local-')) {
    btn.disabled = true;
    btn.textContent = 'Guardando...';

    const res = idEdicion
      ? await db.from('vehiculos').update(payload).eq('id', idEdicion).select().single()
      : await db.from('vehiculos').insert(payload).select().single();

    btn.disabled = false;
    btn.textContent = idEdicion ? 'Guardar Cambios' : 'Guardar Vehículo';

    if (res.error) {
      errEl.textContent = `Error al guardar: ${res.error.message}`;
      errEl.classList.remove('hidden');
      return;
    }

    cerrarModalVehiculo();
    await cargarVehiculos();
    return;
  }

  if (idEdicion) {
    vehiculosCache = vehiculosCache.map((v) => (String(v.id) === String(idEdicion) ? { ...v, ...payload } : v));
  } else {
    vehiculosCache.push({ id: `local-${Date.now()}`, ...payload });
  }
  cerrarModalVehiculo();
  aplicarKpisYTabla();
});

const sesionActiva = typeof obtenerSesionUsuario === 'function' ? obtenerSesionUsuario() : null;
if (!sesionActiva || !sesionActiva.rut || sesionActiva.acceso_escritorio === false || !tienePermisoEscritorio('flota')) {
  document.getElementById('bloque-sin-permiso')?.classList.remove('hidden');
} else {
  document.getElementById('bloque-vehiculos')?.classList.remove('hidden');
  cargarVehiculos();
}