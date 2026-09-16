const express = require('express');
const path = require('path');
const https = require('https');

const app = express();
const PORT = 3000;

let tleCache = null;
let lastTleFetch = 0;
const TLE_TTL = 2 * 60 * 60 * 1000; // 2 hours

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
    freqExtra: 'LRPT 137.900 MHz',
    type: 'weather',
    description: 'Satellite meteo russo METEOR-M2-3',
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
    const d = new Date(iso);
    const yr = d.getUTCFullYear();
    const yy = String(yr).slice(-2);
    const jan1 = Date.UTC(yr, 0, 1);
    const dayFrac = (d.getTime() - jan1) / 86400000 + 1; // 1-based day of year
    const doy = String(Math.floor(dayFrac)).padStart(3, '0');
    const frac = (dayFrac % 1).toFixed(8).slice(1); // ".NNNNNNNN"
    return yy + doy + frac; // 2+3+9 = 14 chars
  }

  // NDOT: " .00005471" (10 chars, space-or-minus, then .NNNNNNNN)
  function fmtNdot(v) {
    const sign = v < 0 ? '-' : ' ';
    const s = Math.abs(v).toFixed(8); // "0.00005471"
    return sign + s.replace('0.', '.'); // " .00005471"
  }

  // NDDOT / BSTAR: " 10765-4" or " 00000-0" (8 chars: sign + 5digits + sign + 1digit)
  function fmtExp(v) {
    if (v === 0) return ' 00000-0';
    const sign = v < 0 ? '-' : ' ';
    const absV = Math.abs(v);
    const e = Math.floor(Math.log10(absV));
    const mantissa = Math.round(absV / Math.pow(10, e) * 10000); // 5 sig digits
    const expSign = e < 0 ? '-' : '+';
    const expAbs = Math.abs(e);
    if (expAbs > 9) return sign + '00000-0'; // safety clamp
    return sign + String(mantissa).padStart(5, '0') + expSign + String(expAbs);
  }

  // Angle: "NNN.NNNN" (8 chars)
  function fmtAngle(v) {
    const n = ((v % 360) + 360) % 360;
    return n.toFixed(4).padStart(8, ' ');
  }

  // Eccentricity: "NNNNNNN" (7 chars, implied 0.)
  function fmtEcc(v) {
    return String(Math.round(v * 1e7)).padStart(7, '0');
  }

  // Mean motion: "NN.NNNNNNNN" (11 chars)
  function fmtMm(v) {
    return v.toFixed(8).padStart(11, ' ');
  }

  // "1998-067A" → "98067A  " (8 chars)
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

  // Line 1: 68 chars + 1 checksum = 69 total
  const l1 = `1 ${satNum}${cls} ${intl} ${epoch} ${ndot} ${nddot} ${bstar} ${etype} ${elset}`;
  const line1 = l1 + chksum(l1);

  const incl = fmtAngle(orb.INCLINATION);
  const raan = fmtAngle(orb.RA_OF_ASC_NODE);
  const ecc  = fmtEcc(orb.ECCENTRICITY);
  const aop  = fmtAngle(orb.ARG_OF_PERICENTER);
  const ma   = fmtAngle(orb.MEAN_ANOMALY);
  const mm   = fmtMm(orb.MEAN_MOTION);
  const rev  = String(orb.REV_AT_EPOCH || 0).padStart(5, ' ');

  // Line 2: 68 chars + 1 checksum = 69 total
  const l2 = `2 ${satNum} ${incl} ${raan} ${ecc} ${aop} ${ma} ${mm}${rev}`;
  const line2 = l2 + chksum(l2);

  return { tle1: line1, tle2: line2 };
}

// ─── Fetch helpers ────────────────────────────────────────────────────────────
function fetchUrl(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'find-satellite/1.0' } }, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        return resolve(fetchUrl(res.headers.location));
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error(`Parse error for ${url}: ${e.message}`)); }
      });
    }).on('error', reject);
  });
}

async function fetchTLEs() {
  const now = Date.now();
  if (tleCache && (now - lastTleFetch) < TLE_TTL) return tleCache;

  console.log('[TLE] Fetching from Celestrak...');
  const results = [];

  for (const sat of SATELLITES) {
    try {
      const url = `https://celestrak.org/NORAD/elements/gp.php?CATNR=${sat.norad}&FORMAT=JSON`;
      const data = await fetchUrl(url);
      if (data && data.length > 0) {
        const orb = data[0];
        const { tle1, tle2 } = jsonToTle(orb);
        results.push({ ...sat, tle1, tle2, epoch: orb.EPOCH });
        console.log(`[TLE] OK: ${sat.name}  line1[${tle1.length}]="${tle1}"`);
      }
    } catch (err) {
      console.warn(`[TLE] FAIL: ${sat.name}: ${err.message}`);
    }
  }

  if (results.length > 0) {
    tleCache = results;
    lastTleFetch = now;
  }
  return results;
}

// ─── Background satellites (visual group = ~100 brightest objects) ────────────
let bgCache = null, lastBgFetch = 0;

app.get('/api/background', async (req, res) => {
  const now = Date.now();
  if (bgCache && (now - lastBgFetch) < TLE_TTL) return res.json(bgCache);
  try {
    const data = await fetchUrl('https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=JSON');
    const tracked = new Set(SATELLITES.map(s => s.norad));
    const sats = data
      .filter(o => !tracked.has(o.NORAD_CAT_ID))
      .map(o => {
        try {
          const { tle1, tle2 } = jsonToTle(o);
          return { name: o.OBJECT_NAME, norad: o.NORAD_CAT_ID, tle1, tle2 };
        } catch { return null; }
      })
      .filter(Boolean);
    bgCache = { satellites: sats };
    lastBgFetch = now;
    console.log(`[BG] Loaded ${sats.length} background satellites`);
    res.json(bgCache);
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// ─── Express ──────────────────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/satellites', async (req, res) => {
  try {
    const data = await fetchTLEs();
    res.json({ satellites: data, fetchedAt: new Date(lastTleFetch).toISOString() });
  } catch (err) {
    console.error('[API] Error:', err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n🛰  Find Satellite → http://localhost:${PORT}\n`);
  fetchTLEs().catch(e => console.warn('Pre-fetch failed:', e.message));
});
