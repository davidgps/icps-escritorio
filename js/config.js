// Configuración base para Sistema_Proyecto_ICPS (ICPS SpA - RUT 77.274.394-7).
// Reglas operativas:
// - 'proyectos' es el eje de imputación de gastos.
// - Sin doble conteo: combustible pagado o rendido con caja chica no se descuenta dos veces.
// - Caja Chica / Fondo a Rendir: asignado al trabajador; si queda abierto al cierre mensual,
//   se traspasa automáticamente al día 01 del mes siguiente y cada boleta conserva su fecha real.
// - Horas hombre: estimación referencial durante el mes y cálculo con sueldo imponible definitivo
//   (sin descontar AFP ni Fonasa) tras el cierre mensual (después del día 10), prorrateado por proyecto.

const SUPABASE_URL = 'https://chutydbypxaqillqedbk.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_CLEdiIJNx-du5P6dZtuMnQ_sWunfB-7';

const CLAVE_SESION_ICPS = 'icps_escritorio_sesion_v1';

const db = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mostrarToast(mensaje) {
  console.log('[ICPS SpA]', mensaje);
}

function limpiarPatente6(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function formatearPatente(raw) {
  const limpia = limpiarPatente6(raw);
  if (limpia.length <= 4) return limpia;
  return `${limpia.slice(0, 4)}-${limpia.slice(4)}`;
}

function validarPatenteChilena(raw) {
  const limpia = limpiarPatente6(raw);
  return /^[A-Z]{2}[A-Z0-9]{2}[0-9]{2}$/.test(limpia) || /^[A-Z]{4}[0-9]{2}$/.test(limpia);
}

function limpiarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function normalizarRutGuion(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return '';
  return `${limpio.slice(0, -1)}-${limpio.slice(-1)}`;
}

function formatearRutPuntos(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return String(rut || '').trim();
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  let rev = '';
  let cont = 0;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    rev += cuerpo[i];
    cont++;
    if (cont === 3 && i > 0) {
      rev += '.';
      cont = 0;
    }
  }
  const cuerpoFormateado = rev.split('').reverse().join('');
  return `${cuerpoFormateado}-${dv}`;
}

function validarRutChileno(rut) {
  const limpio = limpiarRut(rut);
  if (limpio.length < 2) return false;
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) return false;

  let suma = 0;
  let multiplo = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * multiplo;
    multiplo = multiplo === 7 ? 2 : multiplo + 1;
  }
  const resto = 11 - (suma % 11);
  const dvEsperado = resto === 11 ? '0' : resto === 10 ? 'K' : String(resto);
  return dv === dvEsperado;
}

function guardarSesionUsuario(usuario) {
  try {
    sessionStorage.setItem(CLAVE_SESION_ICPS, JSON.stringify(usuario));
  } catch (_) {}
}

function obtenerSesionUsuario() {
  try {
    const raw = sessionStorage.getItem(CLAVE_SESION_ICPS);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

function cerrarSesionUsuario() {
  try {
    sessionStorage.removeItem(CLAVE_SESION_ICPS);
  } catch (_) {}
}

function aplicarEncabezadoUsuario(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const sesion = obtenerSesionUsuario();
  if (sesion && sesion.nombre_completo) {
    el.textContent = `${sesion.nombre_completo} · RUT ${formatearRutPuntos(sesion.rut)} (${sesion.rol || 'Usuario'})`;
  } else {
    el.textContent = 'ICPS SpA · RUT 77.274.394-7';
  }
}

function iniciarRelojChile(elementId) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const tick = () => {
    el.textContent = new Date().toLocaleString('es-CL', {
      timeZone: 'America/Santiago',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };
  tick();
  setInterval(tick, 1000);
}