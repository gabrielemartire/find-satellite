// ─── Celestrak client (ex server.js) ─────────────────────────────────────────
// Scarica i dati orbitali direttamente da Celestrak (CORS aperto) e li tiene
// in localStorage per 2 ore, per non superare i limiti di richieste di Celestrak.

const TLE_TTL = 2 * 60 * 60 * 1000; // 2 ore
const CELESTRAK = 'https://celestrak.org/NORAD/elements/gp.php';

const SATELLITES = [
  {
    name: 'ISS (ZARYA)',
    norad: 25544,
    freq: '145.800 MHz',
    freqExtra: 'APRS: 144.825 · SSTV: 145.800',
    type: 'iss',
    description: 'Stazione Spaziale Internazionale',
    mode: 'FM Voice / SSTV / APRS',
    icon: '🛸',
  },
  {
    name: 'NOAA 15',
    off: true,
    offNote: 'Dismesso il 19 ago 2025: non trasmette più',
    norad: 25338,
    freq: '137.620 MHz',
    freqExtra: 'APT 137.620 MHz',
    type: 'weather',
    description: 'Satellite meteo NOAA-15',
    mode: 'APT (Automatic Picture Transmission)',
    icon: '🌤',
  },
  {
    name: 'NOAA 18',
    off: true,
    offNote: 'Dismesso il 6 giu 2025: non trasmette più',
    norad: 28654,
    freq: '137.9125 MHz',
    freqExtra: 'APT 137.9125 MHz',
    type: 'weather',
    description: 'Satellite meteo NOAA-18',
    mode: 'APT (Automatic Picture Transmission)',
    icon: '🌤',
  },
  {
    name: 'NOAA 19',
    off: true,
    offNote: 'Dismesso il 13 ago 2025: non trasmette più',
    norad: 33591,
    freq: '137.100 MHz',
    freqExtra: 'APT 137.100 MHz',
    type: 'weather',
    description: 'Satellite meteo NOAA-19',
    mode: 'APT (Automatic Picture Transmission)',
    icon: '🌤',
  },
  {
    name: 'METEOR-M2 3',
    norad: 57166,
    freq: '137.900 MHz',
    freqExtra: 'LRPT 137.900 MHz (a volte 137.100)',
    type: 'weather',
    description: 'Satellite meteo russo METEOR-M2-3',
    mode: 'LRPT (Low-Rate Picture Transmission)',
    icon: '🛰',
  },
  {
    name: 'METEOR-M2 4',
    norad: 59051,
    freq: '137.900 MHz',
    freqExtra: 'LRPT 137.900 MHz (a volte 137.100)',
    type: 'weather',
    description: 'Satellite meteo russo METEOR-M2-4',
    mode: 'LRPT (Low-Rate Picture Transmission)',
    icon: '🛰',
  },
];

// ─── Reconstruct TLE lines from Celestrak JSON orbital elements ───────────────
function jsonToTle(orb) {
  function chksum(line) {
    let n = 0;
    for (let i = 0; i < 68; i++) {
      const c = line.charAt(i);
      if (c >= '0' && c <= '9') n += +c;
      else if (c === '-') n++;
    }
    return String(n % 10);
  }

  // "2026-04-15T21:02:24.611136" → "26105.87667376" (14 chars)
  function epochFmt(iso) {
    // Celestrak manda l'epoca senza "Z": è UTC, va forzato
    const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + 'Z');
    const yr = d.getUTCFullYear();
    const yy = String(yr).slice(-2);
    const jan1 = Date.UTC(yr, 0, 1);
    const dayFrac = (d.getTime() - jan1) / 86400000 + 1; // 1-based day of year
    const doy = String(Math.floor(dayFrac)).padStart(3, '0');
    const frac = (dayFrac % 1).toFixed(8).slice(1); // ".NNNNNNNN"
    return yy + doy + frac;
  }

  function fmtNdot(v) {
    const sign = v < 0 ? '-' : ' ';
    return sign + Math.abs(v).toFixed(8).replace('0.', '.');
  }

  function fmtExp(v) {
    if (v === 0) return ' 00000+0';
    const sign = v < 0 ? '-' : ' ';
    const absV = Math.abs(v);
    // Formato TLE: 0.MMMMM × 10^exp (punto decimale implicito prima della mantissa)
    let e = Math.floor(Math.log10(absV)) + 1;
    let mantissa = Math.round(absV / Math.pow(10, e) * 100000);
    if (mantissa >= 100000) { mantissa = 10000; e++; }
    const expSign = e < 0 ? '-' : '+';
    const expAbs = Math.abs(e);
    if (expAbs > 9) return sign + '00000-0';
    return sign + String(mantissa).padStart(5, '0') + expSign + String(expAbs);
  }

  function fmtAngle(v) {
    const n = ((v % 360) + 360) % 360;
    return n.toFixed(4).padStart(8, ' ');
  }

  function fmtEcc(v) { return String(Math.round(v * 1e7)).padStart(7, '0'); }
  function fmtMm(v)  { return v.toFixed(8).padStart(11, ' '); }

  function fmtIntl(id) {
    if (!id || !id.includes('-')) return '        ';
    const [yr, rest] = id.split('-');
    return (yr.slice(-2) + rest).padEnd(8).slice(0, 8);
  }

  const satNum = String(orb.NORAD_CAT_ID).padStart(5, ' ');
  const cls    = (orb.CLASSIFICATION_TYPE || 'U').charAt(0);
  const intl   = fmtIntl(orb.OBJECT_ID);
  const epoch  = epochFmt(orb.EPOCH);
  const ndot   = fmtNdot(orb.MEAN_MOTION_DOT || 0);
  const nddot  = fmtExp(orb.MEAN_MOTION_DDOT || 0);
  const bstar  = fmtExp(orb.BSTAR || 0);
  const etype  = String(orb.EPHEMERIS_TYPE || 0);
  const elset  = String(orb.ELEMENT_SET_NO || 999).padStart(4, ' ');

  const l1 = `1 ${satNum}${cls} ${intl} ${epoch} ${ndot} ${nddot} ${bstar} ${etype} ${elset}`;
  const line1 = l1 + chksum(l1);

  const incl = fmtAngle(orb.INCLINATION);
  const raan = fmtAngle(orb.RA_OF_ASC_NODE);
  const ecc  = fmtEcc(orb.ECCENTRICITY);
  const aop  = fmtAngle(orb.ARG_OF_PERICENTER);
  const ma   = fmtAngle(orb.MEAN_ANOMALY);
  const mm   = fmtMm(orb.MEAN_MOTION);
  const rev  = String(orb.REV_AT_EPOCH || 0).padStart(5, ' ');

  const l2 = `2 ${satNum} ${incl} ${raan} ${ecc} ${aop} ${ma} ${mm}${rev}`;
  const line2 = l2 + chksum(l2);

  return { tle1: line1, tle2: line2 };
}

// ─── Cache in localStorage ────────────────────────────────────────────────────
// Se Celestrak non risponde, si usa l'ultimo dato salvato anche se scaduto.
async function cached(key, loader) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  if (saved && Date.now() - saved.at < TLE_TTL) return saved;
  try {
    const value = await loader();
    const entry = { at: Date.now(), value };
    try { localStorage.setItem(key, JSON.stringify(entry)); } catch {}
    return entry;
  } catch (e) {
    if (saved) { console.warn(`[TLE] ${key}: uso dati salvati`, e); return saved; }
    throw e;
  }
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} per ${url}`);
  return res.json();
}

// Stessa forma della vecchia /api/satellites.
// In cache vanno solo i TLE (per NORAD): nomi, frequenze e stato arrivano
// sempre da SATELLITES, così una modifica alla lista vale subito.
async function fetchSatellites() {
  const entry = await cached('findsat.tle.v2', async () => {
    const tles = {};
    await Promise.all(SATELLITES.map(async sat => {
      try {
        const data = await getJson(`${CELESTRAK}?CATNR=${sat.norad}&FORMAT=JSON`);
        if (data && data.length) tles[sat.norad] = { ...jsonToTle(data[0]), epoch: data[0].EPOCH };
      } catch (e) { console.warn(`[TLE] FAIL: ${sat.name}`, e); }
    }));
    if (!Object.keys(tles).length) throw new Error('Nessun TLE scaricato da Celestrak');
    return tles;
  });
  const satellites = SATELLITES
    .filter(sat => entry.value[sat.norad])
    .map(sat => ({ ...sat, ...entry.value[sat.norad] }));
  return { satellites, fetchedAt: new Date(entry.at).toISOString() };
}

// Stessa forma della vecchia /api/background
async function fetchBackground() {
  const entry = await cached('findsat.bg.v2', async () => {
    const data = await getJson(`${CELESTRAK}?GROUP=visual&FORMAT=JSON`);
    const tracked = new Set(SATELLITES.map(s => s.norad));
    return data
      .filter(o => !tracked.has(o.NORAD_CAT_ID))
      .map(o => {
        try { return { name: o.OBJECT_NAME, norad: o.NORAD_CAT_ID, ...jsonToTle(o) }; }
        catch { return null; }
      })
      .filter(Boolean);
  });
  return { satellites: entry.value };
}
