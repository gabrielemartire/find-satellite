// ═══════════════════════════════════════════════════════════════════════════
//  GUIDA — manuale a schede: progetto, satelliti, spesa, antenne, software,
//  puntamento, prima ricezione. Si apre da solo alla prima visita.
// ═══════════════════════════════════════════════════════════════════════════

const GUIDE_SEEN_KEY = 'findsat.guideSeen';
const SHOP_KEY       = 'findsat.shop';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const code = s => `<div class="g-code"><button data-copy="${esc(s)}">copia</button>${esc(s)}</div>`;
const note = (html, kind = '') => `<div class="g-note ${kind}">${html}</div>`;
const it = n => String(n).replace('.', ',');
const link = (url, txt) => `<a href="${url}" target="_blank" rel="noopener">${txt || url.replace(/^https?:\/\//, '')}</a>`;

// ─── Calcolo Yagi 3 elementi ────────────────────────────────────────────────
// Misure di partenza classiche per una Yagi a 3 elementi (~7 dBi):
// riflettore 0.50λ, dipolo 0.47λ, direttore 0.44λ, spaziature 0.2λ.
// In sola ricezione l'adattamento non è critico: ±5 mm non cambiano nulla.
const YAGI_GAP = 2; // cm tra le due metà del dipolo
function yagiDims(mhz) {
  const lambda = 29979.2458 / mhz; // cm
  const r = x => Math.round(x * 10) / 10;
  const de = lambda * 0.47;
  return {
    mhz, lambda: r(lambda),
    refl: r(lambda * 0.50),
    de: r(de),
    deHalf: r((de - YAGI_GAP) / 2),
    dir: r(lambda * 0.44),
    s1: r(lambda * 0.20),
    s2: r(lambda * 0.20),
    margin: 5,
  };
}
let yagiMhz = 137.9;

// ─── Disegno Yagi (vista dall'alto) con parti animabili ───────────────────────
function yagiSvg(d) {
  const k = 2.2;                       // px per cm
  const cy = 150;
  const xR = 150, xD = xR + d.s1 * k, xF = xD + d.s2 * k;
  const bx0 = xR - d.margin * k - 70, bx1 = xF + d.margin * k;
  const el = (x, L, id, col, lbl, anchor, dx) => `
    <g id="${id}" class="part">
      <line x1="${x}" y1="${cy - L * k / 2}" x2="${x}" y2="${cy + L * k / 2}" stroke="${col}" stroke-width="5" stroke-linecap="round"/>
      <text x="${x + dx}" y="${cy - L * k / 2 + 10}" fill="${col}" font-size="11" text-anchor="${anchor}">${lbl}</text>
    </g>`;
  const h = d.deHalf * k, g = YAGI_GAP * k / 2;
  return `
  <svg viewBox="0 0 640 300" xmlns="http://www.w3.org/2000/svg" font-family="monospace">
    <defs>
      <radialGradient id="lobeG" cx="0" cy="0.5" r="1">
        <stop offset="0" stop-color="#00ff88" stop-opacity=".55"/>
        <stop offset="1" stop-color="#00ff88" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g id="y-lobe" class="part">
      <ellipse class="g-lobe" cx="${xF + 120}" cy="${cy}" rx="150" ry="62" fill="url(#lobeG)"/>
      <text x="${Math.min(xF + 150, 560)}" y="${cy + 88}" fill="#00ff88" font-size="12" text-anchor="middle">punta da questa parte →</text>
    </g>
    <g id="y-handle" class="part">
      <rect x="${bx0}" y="${cy - 9}" width="62" height="18" rx="6" fill="#3b2a1a" stroke="#8a6a44"/>
      <text x="${bx0 + 31}" y="${cy + 32}" fill="#8a6a44" font-size="10" text-anchor="middle">impugnatura</text>
    </g>
    <g id="y-boom" class="part">
      <rect x="${bx0}" y="${cy - 5}" width="${bx1 - bx0}" height="10" rx="3" fill="#6b4f33" stroke="#a07a50"/>
      <text x="${(bx0 + bx1) / 2}" y="${cy + 250 / 2 + 20}" fill="#a07a50" font-size="11" text-anchor="middle">boom (legno o PVC) ≈ ${Math.ceil((bx1 - bx0) / k)} cm</text>
    </g>
    <g id="y-marks" class="part">
      ${[xR, xD, xF].map(x => `<line x1="${x}" y1="${cy - 12}" x2="${x}" y2="${cy + 12}" stroke="#ffd35a" stroke-width="1.5" stroke-dasharray="3 2"/>`).join('')}
      <line x1="${xR}" y1="${cy + 40}" x2="${xD}" y2="${cy + 40}" stroke="#ffd35a"/>
      <line x1="${xD}" y1="${cy + 40}" x2="${xF}" y2="${cy + 40}" stroke="#ffd35a"/>
      <text x="${(xR + xD) / 2}" y="${cy + 55}" fill="#ffd35a" font-size="11" text-anchor="middle">${it(d.s1)} cm</text>
      <text x="${(xD + xF) / 2}" y="${cy + 55}" fill="#ffd35a" font-size="11" text-anchor="middle">${it(d.s2)} cm</text>
    </g>
    ${el(xR, d.refl, 'y-refl', '#ff7a59', `riflettore ${it(d.refl)}`, 'end', -8)}
    ${el(xF, d.dir, 'y-dir', '#00d4ff', `direttore ${it(d.dir)}`, 'start', 8)}
    <g id="y-de" class="part">
      <line x1="${xD}" y1="${cy - g - h}" x2="${xD}" y2="${cy - g}" stroke="#c6f" stroke-width="5" stroke-linecap="round"/>
      <line x1="${xD}" y1="${cy + g}" x2="${xD}" y2="${cy + g + h}" stroke="#c6f" stroke-width="5" stroke-linecap="round"/>
      <text x="${xD}" y="${cy - g - h - 8}" fill="#c6f" font-size="11" text-anchor="middle">dipolo 2 × ${it(d.deHalf)}</text>
      <text x="${xD + 10}" y="${cy + 4}" fill="#c6f" font-size="9">gap ${YAGI_GAP} cm</text>
    </g>
    <g id="y-cable" class="part">
      <path class="draw" d="M${xD - 3},${cy - g} C${xD - 30},${cy - 10} ${xD - 40},${cy + 10} ${xD - 60},${cy + 8} L${bx0 + 70},${cy + 8} C${bx0 + 40},${cy + 8} ${bx0 + 30},${cy + 60} ${bx0 + 10},${cy + 100}"
            fill="none" stroke="#222" stroke-width="5"/>
      <path class="draw" d="M${xD - 3},${cy - g} C${xD - 30},${cy - 10} ${xD - 40},${cy + 10} ${xD - 60},${cy + 8} L${bx0 + 70},${cy + 8} C${bx0 + 40},${cy + 8} ${bx0 + 30},${cy + 60} ${bx0 + 10},${cy + 100}"
            fill="none" stroke="#e8e8e8" stroke-width="1.5"/>
      <circle cx="${xD}" cy="${cy - g}" r="3.5" fill="#ffd35a"/><circle cx="${xD}" cy="${cy + g}" r="3.5" fill="#bbb"/>
      <text x="${xD + 12}" y="${cy - g - 12}" fill="#ffd35a" font-size="10">anima</text>
      <text x="${xD + 12}" y="${cy + g + 20}" fill="#bbb" font-size="10">calza</text>
      <text x="${bx0 + 14}" y="${cy + 112}" fill="#aaa" font-size="10">→ SDR</text>
    </g>
    <g id="y-choke" class="part">
      ${[0, 1, 2, 3].map(i => `<rect x="${xD - 30 - i * 14}" y="${cy + 1}" width="10" height="14" rx="2" fill="#333" stroke="#777"/>`).join('')}
      <text x="${xD - 50}" y="${cy + 30}" fill="#999" font-size="10" text-anchor="middle">ferriti (choke)</text>
    </g>
  </svg>`;
}

const YAGI_STEPS = [
  { show:['y-boom','y-marks'], hl:['y-boom','y-marks'], k:'Passo 1 di 6', h:'Prepara il boom e segna le posizioni',
    t: d => `Taglia il boom (listello di legno 2×2 cm o tubo PVC) lungo circa <b>${Math.ceil(d.s1 + d.s2 + 2 * d.margin + 32)} cm</b>: la parte in più dietro fa da impugnatura. Segna tre punti: riflettore a ${d.margin} cm dall'inizio della zona elementi, poi <b>+${it(d.s1)} cm</b> per il dipolo e <b>+${it(d.s2)} cm</b> per il direttore.` },
  { show:['y-boom','y-marks','y-refl','y-dir'], hl:['y-refl','y-dir'], k:'Passo 2 di 6', h:'Riflettore e direttore',
    t: d => `Taglia il <b>riflettore a ${it(d.refl)} cm</b> (il più lungo) e il <b>direttore a ${it(d.dir)} cm</b> (il più corto). Fissali passanti al centro del boom, metà per lato, con un foro e una goccia di colla o una fascetta. Questi due elementi sono interi e non si collegano a niente.` },
  { show:['y-boom','y-marks','y-refl','y-dir','y-de'], hl:['y-de'], k:'Passo 3 di 6', h:'Il dipolo (l\'unico elemento collegato)',
    t: d => `Il dipolo è fatto da <b>due metà di ${it(d.deHalf)} cm</b> separate da <b>${YAGI_GAP} cm</b> al centro. Le due metà <b>non devono toccarsi</b> tra loro (e se il boom è di metallo non devono toccare neanche quello). Una morsettiera "mammut" al centro le tiene in posizione.` },
  { show:['y-boom','y-marks','y-refl','y-dir','y-de','y-cable'], hl:['y-cable'], k:'Passo 4 di 6', h:'Collega il cavo coassiale',
    t: () => `Spela il cavo: l'<b>anima</b> (il filo centrale) va a una metà del dipolo, la <b>calza</b> (la treccia esterna) all'altra. Salda o stringi nel mammut. Fai correre il cavo lungo il boom verso l'impugnatura, tenendolo perpendicolare al dipolo. All'altro capo c'è il connettore SMA per la chiavetta SDR.` },
  { show:['y-boom','y-marks','y-refl','y-dir','y-de','y-cable','y-choke'], hl:['y-choke'], k:'Passo 5 di 6 · facoltativo', h:'Il choke contro i disturbi',
    t: () => `3–5 <b>ferriti a scatto</b> sul cavo subito dopo il dipolo (oppure 5 spire di cavo larghe 8 cm) impediscono che la calza faccia da antenna e raccolga i disturbi di casa. Non è obbligatorio, ma abbassa il rumore.` },
  { show:['y-boom','y-marks','y-refl','y-dir','y-de','y-cable','y-choke','y-handle','y-lobe'], hl:['y-lobe'], k:'Passo 6 di 6', h:'Impugnatura e verso di puntamento',
    t: () => `La Yagi "guarda" <b>dalla parte del direttore</b> (l'elemento più corto): è lì che punti il satellite. Metti nastro o una manopola sull'impugnatura. Prova: collegala all'SDR, apri SDR++ su 137 MHz e confronta il rumore di fondo con e senza antenna. Poi usa <b>🎯 Punta antenna</b> durante un passaggio.` },
];

// ─── V-dipole (vista dall'alto, i bracci si aprono a 120°) ────────────────────
function vdipoleSvg() {
  return `
  <svg viewBox="0 0 640 300" xmlns="http://www.w3.org/2000/svg" font-family="monospace">
    <text x="320" y="24" fill="#6888a8" font-size="11" text-anchor="middle">vista dall'alto · bracci orizzontali</text>
    <g transform="translate(320,170)">
      <path d="M0,0 m-70,-40 A80,80 0 0 1 70,-40" fill="none" stroke="#ffd35a" stroke-dasharray="3 3" opacity=".8"/>
      <text x="0" y="-92" fill="#ffd35a" font-size="12" text-anchor="middle">120°</text>
      <g>
        <line x1="0" y1="0" x2="-200" y2="0" stroke="#c6f" stroke-width="6" stroke-linecap="round"/>
        <text x="-150" y="22" fill="#c6f" font-size="11" text-anchor="middle">53,4 cm · anima</text>
        <animateTransform attributeName="transform" type="rotate" values="0;0;30;30;0" keyTimes="0;.15;.45;.9;1" dur="6s" repeatCount="indefinite"/>
      </g>
      <g>
        <line x1="0" y1="0" x2="200" y2="0" stroke="#c6f" stroke-width="6" stroke-linecap="round"/>
        <text x="150" y="22" fill="#c6f" font-size="11" text-anchor="middle">calza · 53,4 cm</text>
        <animateTransform attributeName="transform" type="rotate" values="0;0;-30;-30;0" keyTimes="0;.15;.45;.9;1" dur="6s" repeatCount="indefinite"/>
      </g>
      <rect x="-14" y="-10" width="28" height="20" rx="3" fill="#1c2d42" stroke="#6888a8"/>
      <line x1="0" y1="10" x2="0" y2="80" stroke="#aaa" stroke-width="3"/>
      <text x="8" y="80" fill="#aaa" font-size="10">cavo → SDR</text>
    </g>
    <g transform="translate(590,150)">
      <line x1="0" y1="50" x2="0" y2="-50" stroke="#00d4ff" stroke-width="2"/>
      <polygon points="0,-58 -6,-44 6,-44" fill="#00d4ff"/>
      <text x="0" y="-66" fill="#00d4ff" font-size="12" text-anchor="middle">N</text>
      <text x="0" y="70" fill="#00d4ff" font-size="12" text-anchor="middle">S</text>
    </g>
    <text x="320" y="290" fill="#6888a8" font-size="11" text-anchor="middle">bracci allineati Nord–Sud, vertice della V verso Est o Ovest</text>
  </svg>`;
}

// ─── Catena del segnale (introduzione) ───────────────────────────────────────
function chainSvg() {
  const lbl = (x, n, t1, t2) => `<text x="${x}" y="206" fill="#00d4ff" font-size="11" text-anchor="middle" font-weight="700">${n} ${t1}</text><text x="${x}" y="221" fill="#6888a8" font-size="10" text-anchor="middle">${t2}</text>`;
  const rows = Array.from({ length: 16 }, (_, i) => `<rect x="0" y="${i * 4}" width="96" height="3.6" fill="hsl(${200 + (i * 37) % 40},${30 + (i * 13) % 30}%,${25 + ((i * 29) % 45)}%)"/>`).join('');
  return `
  <svg viewBox="0 0 640 230" xmlns="http://www.w3.org/2000/svg" font-family="monospace">
    <defs><clipPath id="scan"><rect x="0" y="0" width="96" height="0">
      <animate attributeName="height" values="0;64;64" keyTimes="0;.8;1" dur="5s" repeatCount="indefinite"/></rect></clipPath></defs>
    <!-- satellite -->
    <g transform="translate(80,55)">
      <g><animateTransform attributeName="transform" type="translate" values="0 0;6 -3;0 0" dur="4s" repeatCount="indefinite"/>
        <rect x="-10" y="-8" width="20" height="16" rx="2" fill="#c0d0e8"/>
        <rect x="-44" y="-5" width="30" height="10" fill="#1d4f8a" stroke="#4a8ad0"/>
        <rect x="14" y="-5" width="30" height="10" fill="#1d4f8a" stroke="#4a8ad0"/>
      </g>
      ${[0, .8, 1.6].map(dl => `<circle class="g-wave" style="animation-delay:${dl}s" cx="40" cy="40" r="26" fill="none" stroke="#00ff88" stroke-width="2"/>`).join('')}
    </g>
    <!-- antenna yagi -->
    <g transform="translate(225,140) rotate(-35)">
      <line x1="-40" y1="0" x2="40" y2="0" stroke="#a07a50" stroke-width="4"/>
      <line x1="-30" y1="-24" x2="-30" y2="24" stroke="#ff7a59" stroke-width="3"/>
      <line x1="0" y1="-22" x2="0" y2="22" stroke="#c6f" stroke-width="3"/>
      <line x1="30" y1="-20" x2="30" y2="20" stroke="#00d4ff" stroke-width="3"/>
    </g>
    <!-- cavo -->
    <path class="g-flow" d="M225,150 C260,190 320,180 360,170" fill="none" stroke="#00d4ff" stroke-width="2"/>
    <!-- sdr -->
    <rect x="360" y="160" width="46" height="18" rx="4" fill="#1c2d42" stroke="#00d4ff"/>
    <text x="383" y="173" fill="#00d4ff" font-size="9" text-anchor="middle">SDR</text>
    <path class="g-flow" d="M406,169 C430,169 440,140 462,132" fill="none" stroke="#00d4ff" stroke-width="2"/>
    <!-- laptop -->
    <rect x="462" y="70" width="112" height="76" rx="5" fill="#0c1825" stroke="#6888a8"/>
    <g transform="translate(470,78)"><rect width="96" height="64" fill="#050b12"/><g clip-path="url(#scan)">${rows}</g></g>
    <path d="M450,146 L586,146 L596,158 L440,158 Z" fill="#1c2d42" stroke="#6888a8"/>
    ${lbl(80, '1', 'Satellite', '137 MHz dallo spazio')}
    ${lbl(225, '2', 'Antenna', 'Yagi o V-dipole')}
    ${lbl(383, '3', 'Ricevitore', 'chiavetta RTL-SDR')}
    ${lbl(518, '4', 'Computer', 'SatDump → immagine')}
  </svg>`;
}

// ─── Animazione "come si segue un passaggio" (vista di lato) ─────────────────
function trackSvg() {
  return `
  <svg id="trk-svg" viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg" font-family="monospace">
    <path d="M60,240 A260,200 0 0 1 580,240" fill="none" stroke="#1c2d42" stroke-dasharray="4 4"/>
    <line x1="20" y1="240" x2="620" y2="240" stroke="#2a4060" stroke-width="2"/>
    <text x="30" y="262" fill="#6888a8" font-size="11">orizzonte · sorge</text>
    <text x="610" y="262" fill="#6888a8" font-size="11" text-anchor="end">tramonta · orizzonte</text>
    <g id="trk-sat"><rect x="-8" y="-6" width="16" height="12" fill="#00ff88"/><rect x="-24" y="-3" width="14" height="6" fill="#1d4f8a"/><rect x="10" y="-3" width="14" height="6" fill="#1d4f8a"/></g>
    <g transform="translate(320,240)">
      <circle cx="0" cy="-34" r="9" fill="none" stroke="#c0d0e8" stroke-width="2"/>
      <line x1="0" y1="-25" x2="0" y2="0" stroke="#c0d0e8" stroke-width="2"/>
      <line x1="-8" y1="0" x2="8" y2="0" stroke="#c0d0e8" stroke-width="2"/>
      <g id="trk-ant">
        <line x1="0" y1="0" x2="70" y2="0" stroke="#a07a50" stroke-width="4"/>
        <line x1="16" y1="-16" x2="16" y2="16" stroke="#ff7a59" stroke-width="3"/>
        <line x1="40" y1="-14" x2="40" y2="14" stroke="#c6f" stroke-width="3"/>
        <line x1="64" y1="-12" x2="64" y2="12" stroke="#00d4ff" stroke-width="3"/>
        <ellipse class="g-lobe" cx="130" cy="0" rx="62" ry="22" fill="#00ff88" opacity=".3"/>
      </g>
    </g>
    <text id="trk-txt" x="320" y="30" fill="#c0d0e8" font-size="13" text-anchor="middle"></text>
  </svg>`;
}
function runTrackAnim(root) {
  const svg = root.querySelector('#trk-svg'); if (!svg) return;
  const sat = svg.querySelector('#trk-sat'), ant = svg.querySelector('#trk-ant'), txt = svg.querySelector('#trk-txt');
  const t0 = performance.now();
  (function frame(now) {
    if (!svg.isConnected) return;
    const t = ((now - t0) / 9000) % 1;
    const th = 8 + t * 164;                       // angolo da sinistra (gradi)
    const r = th * Math.PI / 180;
    const x = 320 - 260 * Math.cos(r), y = 240 - 200 * Math.sin(r);
    sat.setAttribute('transform', `translate(${x},${y})`);
    const ang = Math.atan2(y - 228, x - 320) * 180 / Math.PI;
    ant.setAttribute('transform', `translate(0,-12) rotate(${ang})`);
    const el = ang < -90 ? 180 + ang : -ang;
    txt.textContent = `elevazione ${el.toFixed(0)}° · ${th < 80 ? 'il satellite sale: alza l\'antenna' : th < 100 ? 'quasi sopra la testa' : 'il satellite scende: abbassa l\'antenna'}`;
    requestAnimationFrame(frame);
  })(t0);
}

// ─── Costellazione QPSK animata (aggancio del segnale METEOR) ────────────────
function runConstellation(root) {
  const cv = root.querySelector('#qpsk'); if (!cv) return;
  const ctx = cv.getContext('2d');
  const t0 = performance.now();
  (function frame(now) {
    if (!cv.isConnected) return;
    const t = ((now - t0) / 7000) % 1;
    const lock = Math.min(1, Math.max(0, (t - .25) / .35));      // 0 = rumore, 1 = agganciato
    const spin = (1 - lock) * now / 400;
    ctx.fillStyle = 'rgba(5,11,18,.35)'; ctx.fillRect(0, 0, cv.width, cv.height);
    const c = cv.width / 2, R = cv.width * .27;
    for (let i = 0; i < 70; i++) {
      const q = (Math.random() * 4) | 0;
      const a = Math.PI / 4 + q * Math.PI / 2 + spin;
      const noise = (1 - lock) * 46 + 9;
      const x = c + R * Math.cos(a) * (lock * .9 + .1 + (1 - lock) * Math.random()) + (Math.random() - .5) * noise;
      const y = c + R * Math.sin(a) * (lock * .9 + .1 + (1 - lock) * Math.random()) + (Math.random() - .5) * noise;
      ctx.fillStyle = lock > .95 ? '#00ff88' : '#00d4ff';
      ctx.fillRect(x, y, 2, 2);
    }
    const lbl = root.querySelector('#qpsk-lbl');
    if (lbl) lbl.innerHTML = lock > .95 ? '<b style="color:var(--c-now)">4 nuvolette = segnale agganciato, l\'immagine arriva</b>' : 'nuvola confusa = segnale debole o non ancora agganciato';
    requestAnimationFrame(frame);
  })(t0);
}

// ─── Lista della spesa ───────────────────────────────────────────────────────
const SHOP = [
  { g:'Essenziali', items:[
    ['sdr',    'RTL-SDR Blog V4 (kit con dipolo)', 'Il ricevitore: chiavetta USB da 500 kHz a 1,7 GHz. Il kit comprende un dipolo telescopico che puoi usare subito come V-dipole.', 45],
    ['coax',   'Cavo coassiale 3–5 m con SMA maschio', 'RG-58 o RG-174. Corto è meglio: ogni metro perde un po\' di segnale.', 10],
    ['pc',     'Computer', 'Windows, Mac, Linux o Raspberry Pi 4/5. Va bene anche un portatile vecchio.', 0],
  ]},
  { g:'Per la Yagi', items:[
    ['boom',   'Boom: listello di legno 2×2 cm o tubo PVC Ø20 mm, 1,3 m', 'Fa da struttura e da impugnatura.', 4],
    ['elem',   'Elementi: 3,1 m di tondino o tubetto di alluminio Ø4–6 mm', 'In alternativa un metro a nastro d\'acciaio da 5 m (largo 2,5 cm): si piega senza rompersi.', 8],
    ['mammut', 'Morsettiera "mammut" o basetta', 'Tiene le due metà del dipolo e il cavo al centro.', 2],
    ['fix',    'Fascette, viti, colla a caldo, nastro isolante', '', 5],
    ['solder', 'Saldatore e stagno', 'Facoltativo se usi il mammut, ma il collegamento viene migliore.', 20],
    ['ferr',   '3–5 ferriti a scatto per cavo (choke)', 'Facoltative: riducono i disturbi raccolti dal cavo.', 6],
  ]},
  { g:'Per la V-dipole', items:[
    ['vdip',   'Dipolo del kit RTL-SDR Blog oppure 2 tondini da 55 cm + scatola di derivazione', 'Se hai comprato il kit V4 ce l\'hai già.', 0],
    ['mast',   'Palo, treppiede o staffa da balcone', 'Per tenerla all\'aperto e in alto.', 15],
  ]},
  { g:'Facoltativi', items:[
    ['lna',    'LNA per 137 MHz con filtro (es. Nooelec SAWbird+ NOAA)', 'Amplificatore vicino all\'antenna: alimentato dal bias-tee del V4. Utile con cavi lunghi.', 40],
    ['fm',     'Filtro elimina-banda FM 88–108 MHz', 'Solo se abiti vicino a ripetitori radio FM e vedi lo spettro "sporco".', 20],
    ['phone',  'Smartphone con bussola', 'Per la guida di puntamento con i sensori del telefono.', 0],
    ['head',   'Cuffie', 'Per sentire il "fruscio" digitale del satellite.', 0],
  ]},
];
function shopState() { try { return JSON.parse(localStorage.getItem(SHOP_KEY)) || {}; } catch { return {}; } }

// ═══════════════════════════════════════════════
//  SCHEDE
// ═══════════════════════════════════════════════
let guideOS = /Win/.test(navigator.platform) ? 'win' : /Mac/.test(navigator.platform) ? 'mac' : 'linux';

const TABS = [
{ id:'intro', ic:'🛰', t:'Il progetto', html: () => `
  <h3>Ricevere immagini dallo spazio con un'antenna fatta in casa</h3>
  <p class="g-lead">Find Satellite ti dice <b>quando</b> passa un satellite, <b>su che frequenza</b> trasmette e <b>dove puntare l'antenna</b>. Il resto lo fanno un'antenna costruita da te, una chiavetta SDR da 45 € e un programma gratuito che trasforma il segnale in una foto della Terra.</p>
  <div class="g-stepper"><div class="g-stage">${chainSvg()}</div></div>
  <h4>Come funziona, in quattro pezzi</h4>
  <div class="g-grid">
    <div class="g-card"><div class="t">🛰 Il satellite</div><div class="d">I satelliti meteo METEOR trasmettono in continuo le foto che scattano, su 137,9 MHz. Passano sopra l'Italia più volte al giorno, per 10–15 minuti.</div></div>
    <div class="g-card"><div class="t">📡 L'antenna</div><div class="d">Una <b>Yagi</b> tenuta in mano e puntata verso il satellite (più segnale) o una <b>V-dipole</b> fissa sul balcone (più comoda). Le costruisci con 20 €.</div></div>
    <div class="g-card"><div class="t">🔌 Il ricevitore SDR</div><div class="d">Una chiavetta USB che trasforma il computer in una radio. Riceve il segnale e lo passa al software.</div></div>
    <div class="g-card"><div class="t">💻 Il software</div><div class="d"><b>SatDump</b> decodifica il segnale e produce l'immagine. <b>SDR++</b> serve per ascoltare e guardare lo spettro. Sono programmi da installare, non serve programmare.</div></div>
  </div>
  <h4>Percorso consigliato</h4>
  <ol>
    <li><a href="#" data-tab="sats">Guarda cosa si riceve oggi</a>: alcuni satelliti storici sono stati spenti.</li>
    <li><a href="#" data-tab="shop">Compra i componenti</a> (c'è una lista da spuntare).</li>
    <li>Costruisci la <a href="#" data-tab="yagi">Yagi</a> o la <a href="#" data-tab="vdip">V-dipole</a>.</li>
    <li><a href="#" data-tab="soft">Installa il software</a> e prova la chiavetta.</li>
    <li>Impara <a href="#" data-tab="point">come si punta</a>, poi segui la <a href="#" data-tab="first">prima ricezione</a> passo passo.</li>
  </ol>
  ${note('Questa guida si riapre quando vuoi dal bottone <b>📘 Guida</b> in alto.', 'ok')}
`},

{ id:'sats', ic:'📻', t:'Cosa si riceve oggi', html: () => `
  <h3>Cosa si riceve davvero oggi</h3>
  <p class="g-lead">L'app traccia questi satelliti. I colori e i tempi sulla mappa sono calcolati per la tua posizione.</p>
  <table class="g-tbl">
    <tr><th>Satellite</th><th>Stato</th><th>Frequenza</th><th>Cosa ricevi</th></tr>
    ${SATELLITES.map(s => `<tr class="${s.off ? 'off' : ''}">
      <td>${s.icon} ${s.name.replace(' (ZARYA)', '')}</td>
      <td>${s.off ? '<span class="pill off">DISMESSO</span>' : s.type === 'iss' ? '<span class="pill mid">A TRATTI</span>' : '<span class="pill on">ATTIVO</span>'}</td>
      <td>${s.freqExtra}</td>
      <td>${s.off ? s.offNote : s.type === 'iss' ? 'Foto SSTV durante gli eventi ARISS, pacchetti APRS, voce degli astronauti' : 'Foto meteo a colori LRPT, decodificate da SatDump'}</td></tr>`).join('')}
  </table>
  ${note('<b>I NOAA-15, 18 e 19 sono stati spenti nell\'estate 2025</b> (NOAA-18 il 6 giugno, NOAA-19 il 13 agosto, NOAA-15 il 19 agosto). Erano i satelliti "classici" per le immagini APT: molte guide online li citano ancora, ma oggi non trasmettono più. Sulla mappa restano in grigio per riferimento.', 'bad')}
  <h4>METEOR-M2-3 e M2-4: i satelliti da cui partire</h4>
  <p>Trasmettono in digitale (<b>LRPT</b>, modulazione QPSK a 72 kbit/s) immagini a colori di buona qualità. Il segnale è più "delicato" dell'analogico: serve un'antenna decente e un passaggio sopra i 25–30° di elevazione. Con una Yagi puntata bene si ottengono immagini anche da passaggi bassi.</p>
  ${note('Le frequenze dei METEOR cambiano ogni tanto senza preavviso (137,900 o 137,100 MHz). Prima di un passaggio controlla lo stato attuale su ' + link('https://usradioguy.com', 'usradioguy.com') + ' o ' + link('https://db.satnogs.org/satellite/59051', 'SatNOGS') + '.')}
  <h4>ISS</h4>
  <p>La ISS trasmette foto <b>SSTV</b> su 145,800 MHz FM solo durante eventi programmati (annunciati su ${link('https://www.ariss.org', 'ariss.org')}), e pacchetti <b>APRS</b> su 145,825 MHz quando il ripetitore è acceso. Il segnale FM è forte: basta anche la V-dipole.</p>
`},

{ id:'shop', ic:'🛒', t:'Lista della spesa', html: () => {
  const st = shopState();
  return `
  <h3>Lista della spesa</h3>
  <p class="g-lead">Spunta quello che hai già o che hai comprato: la lista si salva in questo browser. Prezzi indicativi.</p>
  ${SHOP.map(grp => {
    const tot = grp.items.reduce((a, i) => a + i[3], 0);
    return `<h4>${grp.g}</h4>
      ${grp.items.map(([id, nm, ds, pr]) => `
        <label class="shop-row ${st[id] ? 'done' : ''}">
          <input type="checkbox" data-shop="${id}" ${st[id] ? 'checked' : ''}>
          <div><div class="nm">${nm}</div>${ds ? `<div class="ds">${ds}</div>` : ''}</div>
          <div class="pr">${pr ? '~' + pr + ' €' : '—'}</div>
        </label>`).join('')}
      <div class="shop-tot"><span>Totale indicativo</span><b>~${tot} €</b></div>`;
  }).join('')}
  ${note('Spesa minima per partire: <b>kit RTL-SDR Blog V4 + cavo ≈ 55 €</b>, usando il dipolo del kit come V-dipole. La Yagi aggiunge circa 20 € di ferramenta.', 'ok')}
`; }},

{ id:'yagi', ic:'📐', t:'Costruisci la Yagi', html: () => `
  <h3>Costruisci una Yagi a 3 elementi</h3>
  <p class="g-lead">La Yagi è l'antenna "a pettine": un elemento collegato (il <b>dipolo</b>) e due elementi passivi che concentrano il segnale in una direzione. Si tiene in mano e si punta verso il satellite: guadagna circa 7 dBi, più del doppio del segnale di una V-dipole.</p>
  <h4>Per quale frequenza?</h4>
  <div class="g-seg" id="yagi-seg">
    <button data-mhz="137.9">137,9 MHz · METEOR</button>
    <button data-mhz="145.8">145,8 MHz · ISS</button>
    <input type="number" id="yagi-mhz" step="0.1" min="100" max="450" title="Frequenza personalizzata (MHz)">
  </div>
  <div id="yagi-dims"></div>
  <div class="g-stepper">
    <div class="g-stage" id="yagi-stage"></div>
    <div class="g-steptext" id="yagi-text"></div>
    <div class="g-stepnav">
      <button id="yagi-prev">← Indietro</button>
      <div class="g-dots" id="yagi-dots"></div>
      <button class="ok" id="yagi-next">Avanti →</button>
    </div>
  </div>
  ${note('In sola ricezione le misure non sono critiche: ±5 mm non cambiano nulla, e una Yagi tagliata per 137,9 MHz riceve bene anche la ISS a 145,8 MHz. Se vuoi affinare, un calcolatore Yagi online (cerca "DL6WU yagi calculator") dà misure ottimizzate.', 'ok')}
  <h4>Polarizzazione</h4>
  <p>I METEOR trasmettono in polarizzazione circolare, la Yagi è lineare: perdi metà del segnale, ma il guadagno lo compensa abbondantemente. Se durante il passaggio il segnale cala, <b>ruota l'antenna sul suo asse</b> di 45–90°: spesso torna.</p>
`, mount: root => {
  let step = 0;
  const render = () => {
    const d = yagiDims(yagiMhz);
    root.querySelectorAll('#yagi-seg button').forEach(b => b.classList.toggle('active', +b.dataset.mhz === yagiMhz));
    root.querySelector('#yagi-mhz').value = yagiMhz;
    root.querySelector('#yagi-dims').innerHTML = `
      <table class="g-tbl">
        <tr><th>Pezzo</th><th style="text-align:right">Misura</th><th>Note</th></tr>
        <tr><td>🟠 Riflettore</td><td class="num">${it(d.refl)} cm</td><td>1 pezzo intero, il più lungo, dietro</td></tr>
        <tr><td>🟣 Dipolo</td><td class="num">2 × ${it(d.deHalf)} cm</td><td>2 metà isolate, ${YAGI_GAP} cm di spazio al centro (totale ${it(d.de)} cm)</td></tr>
        <tr><td>🔵 Direttore</td><td class="num">${it(d.dir)} cm</td><td>1 pezzo intero, il più corto, davanti</td></tr>
        <tr><td>Riflettore → dipolo</td><td class="num">${it(d.s1)} cm</td><td>distanza sul boom</td></tr>
        <tr><td>Dipolo → direttore</td><td class="num">${it(d.s2)} cm</td><td>distanza sul boom</td></tr>
      </table>`;
    const s = YAGI_STEPS[step];
    root.querySelector('#yagi-stage').innerHTML = yagiSvg(d);
    root.querySelectorAll('#yagi-stage .part').forEach(p => {
      p.classList.toggle('hide', !s.show.includes(p.id));
      p.classList.toggle('hl', s.hl.includes(p.id));
    });
    if (s.show.includes('y-cable')) requestAnimationFrame(() => root.querySelectorAll('#yagi-stage .draw').forEach(x => x.classList.add('go')));
    else root.querySelectorAll('#yagi-stage .draw').forEach(x => x.style.strokeDashoffset = 0);
    root.querySelector('#yagi-text').innerHTML = `<div class="k">${s.k}</div><div class="h">${s.h}</div><div>${s.t(d)}</div>`;
    root.querySelector('#yagi-dots').innerHTML = YAGI_STEPS.map((_, i) => `<i class="${i === step ? 'on' : ''}" data-i="${i}"></i>`).join('');
    root.querySelector('#yagi-prev').disabled = step === 0;
    root.querySelector('#yagi-next').disabled = step === YAGI_STEPS.length - 1;
  };
  root.querySelector('#yagi-seg').addEventListener('click', e => { if (e.target.dataset.mhz) { yagiMhz = +e.target.dataset.mhz; render(); } });
  root.querySelector('#yagi-mhz').addEventListener('change', e => { const v = +e.target.value; if (v >= 100 && v <= 450) { yagiMhz = v; render(); } });
  root.querySelector('#yagi-prev').onclick = () => { step = Math.max(0, step - 1); render(); };
  root.querySelector('#yagi-next').onclick = () => { step = Math.min(YAGI_STEPS.length - 1, step + 1); render(); };
  root.querySelector('#yagi-dots').addEventListener('click', e => { if (e.target.dataset.i) { step = +e.target.dataset.i; render(); } });
  render();
}},

{ id:'vdip', ic:'🔱', t:'V-dipole (fissa)', html: () => `
  <h3>V-dipole: l'antenna fissa per il balcone</h3>
  <p class="g-lead">Due bracci da 53,4 cm aperti a V. Non si punta: la monti all'aperto e "vede" tutto il cielo. Riceve meno della Yagi, ma puoi lasciarla lì e registrare i passaggi in automatico.</p>
  <div class="g-stepper"><div class="g-stage">${vdipoleSvg()}</div></div>
  <ol>
    <li>Allunga i due bracci a <b>53,4 cm</b> ciascuno (con il dipolo del kit RTL-SDR Blog: circa 2 sezioni e mezzo dei bracci grandi).</li>
    <li>Aprili a <b>120°</b>, tenendoli <b>orizzontali</b>, paralleli al terreno.</li>
    <li>Allinea i bracci <b>Nord–Sud</b>: i METEOR viaggiano da nord a sud (o viceversa).</li>
    <li>Un braccio va all'anima del cavo, l'altro alla calza (col kit è già così).</li>
    <li>Montala <b>all'aperto</b>, più in alto che puoi, lontana da grondaie e ringhiere di metallo.</li>
  </ol>
  <h4>Yagi o V-dipole?</h4>
  <table class="g-tbl">
    <tr><th></th><th>Yagi a mano</th><th>V-dipole fissa</th></tr>
    <tr><td>Segnale</td><td>Alto (~7 dBi)</td><td>Basso (~2 dBi)</td></tr>
    <tr><td>Durante il passaggio</td><td>La punti tu per 10–15 minuti</td><td>Niente da fare</td></tr>
    <tr><td>Passaggi bassi (&lt; 25°)</td><td>Spesso ricevibili</td><td>Quasi mai</td></tr>
    <tr><td>Registrazione automatica</td><td>No</td><td>Sì (SatDump)</td></tr>
    <tr><td>Costo</td><td>~20 € di ferramenta</td><td>0 € col kit V4</td></tr>
  </table>
  ${note('Consiglio: comincia con la V-dipole del kit per provare che tutto funziona, poi costruisci la Yagi per avere immagini migliori.', 'ok')}
`},

{ id:'soft', ic:'💻', t:'Software', html: () => `
  <h3>Software: cosa installare e perché</h3>
  <p class="g-lead"><b>Serve Python? No.</b> Tutti i programmi che servono sono applicazioni già pronte (scritte in C++), con installer per Windows, Mac e Linux. Si scaricano e si aprono, come qualsiasi programma.</p>
  <table class="g-tbl">
    <tr><th>Programma</th><th>A cosa serve</th><th>Serve?</th></tr>
    <tr><td><b>SatDump</b></td><td>Riceve il segnale METEOR dalla chiavetta e lo trasforma in immagini. Fa tutto da solo.</td><td><span class="pill on">SÌ</span></td></tr>
    <tr><td><b>SDR++</b></td><td>Radio "universale": vedi lo spettro, ascolti la ISS in FM, controlli che l'antenna funzioni.</td><td><span class="pill on">SÌ</span></td></tr>
    <tr><td><b>Find Satellite</b></td><td>Questa app: quando passa, dove puntare.</td><td><span class="pill on">SÌ</span></td></tr>
    <tr><td>Robot36 / MMSSTV / QSSTV</td><td>Decodifica le foto SSTV della ISS dall'audio.</td><td><span class="pill mid">ISS</span></td></tr>
    <tr><td>Dire Wolf</td><td>Decodifica i pacchetti APRS della ISS.</td><td><span class="pill mid">ISS</span></td></tr>
    <tr><td>Python + pyrtlsdr</td><td>Solo se vuoi scrivere programmi tuoi che leggono la chiavetta.</td><td><span class="pill off">NO</span></td></tr>
  </table>
  <h4>Il tuo sistema</h4>
  <div class="g-seg" id="os-seg">
    <button data-os="win">Windows</button><button data-os="mac">macOS</button><button data-os="linux">Linux / Raspberry Pi</button>
  </div>
  <div id="os-body"></div>
  <h4>Se vuoi usare Python (facoltativo)</h4>
  <p>Per esperimenti tuoi, per esempio misurare il segnale o automatizzare registrazioni:</p>
  ${code('pip install pyrtlsdr numpy')}
  ${code('python3 -c "from rtlsdr import RtlSdr; s = RtlSdr(); print(s.get_tuner_type()); s.close()"')}
  <p>Richiede la libreria librtlsdr installata nel sistema (vedi sopra). Per ricevere immagini non serve.</p>
`, mount: root => {
  const OS = {
    win: `
      <ol>
        <li><b>Driver della chiavetta</b>: collega la RTL-SDR, scarica ${link('https://zadig.akeo.ie', 'Zadig')} e aprilo. Menu <i>Options → List All Devices</i>, scegli <b>Bulk-In, Interface (Interface 0)</b>, driver <b>WinUSB</b>, premi <b>Replace Driver</b>. Si fa una volta sola.</li>
        <li><b>SatDump</b>: dalla ${link('https://github.com/SatDump/SatDump/releases', 'pagina releases')} scarica il pacchetto Windows, estrailo e apri <code>satdump-ui.exe</code>.</li>
        <li><b>SDR++</b>: dalla ${link('https://github.com/AlexandreRouma/SDRPlusPlus/releases', 'pagina releases')} scarica la build <b>nightly</b> per Windows (zip), estrai e apri <code>sdrpp.exe</code>.</li>
        <li>Per la SSTV della ISS: ${link('https://hamsoft.ca/pages/mmsstv.php', 'MMSSTV')} e un cavo audio virtuale come ${link('https://vb-audio.com/Cable/', 'VB-Cable')} per passare l'audio da SDR++.</li>
      </ol>
      ${note('La RTL-SDR Blog <b>V4</b> richiede versioni recenti dei programmi: usa sempre l\'ultima release di SatDump e la nightly di SDR++. Guida ufficiale: ' + link('https://www.rtl-sdr.com/V4/', 'rtl-sdr.com/V4') + '.')}`,
    mac: `
      <ol>
        <li><b>SatDump</b>: dalla ${link('https://github.com/SatDump/SatDump/releases', 'pagina releases')} scarica il <code>.dmg</code> per macOS (Apple Silicon o Intel), trascinalo in Applicazioni. Al primo avvio: tasto destro → <b>Apri</b> (macOS blocca le app non firmate).</li>
        <li><b>SDR++</b>: dalla ${link('https://github.com/AlexandreRouma/SDRPlusPlus/releases', 'pagina releases')} scarica la build <b>nightly</b> macOS, stessa procedura.</li>
        <li><b>Prova la chiavetta</b> (facoltativo, con ${link('https://brew.sh', 'Homebrew')}):</li>
      </ol>
      ${code('brew install librtlsdr')}
      ${code('rtl_test -t')}
      <p>Se vedi <i>Found 1 device(s)</i> e il nome del tuner, la chiavetta funziona. Su Mac non serve nessun driver.</p>
      ${note('Per la SSTV della ISS: ' + link('https://existential.audio/blackhole/', 'BlackHole') + ' crea un cavo audio virtuale tra SDR++ e un decoder SSTV. In alternativa usa Robot36 su un telefono Android vicino all\'altoparlante.')}`,
    linux: `
      <ol><li><b>Driver e strumenti della chiavetta</b> (Ubuntu, Debian, Raspberry Pi OS):</li></ol>
      ${code('sudo apt update && sudo apt install rtl-sdr')}
      <ol start="2"><li><b>Disattiva il driver TV</b> che altrimenti "ruba" la chiavetta, poi riavvia:</li></ol>
      ${code("echo 'blacklist dvb_usb_rtl28xxu' | sudo tee /etc/modprobe.d/blacklist-rtl.conf")}
      <ol start="3"><li><b>Prova</b>: deve comparire <i>Found 1 device(s)</i>.</li></ol>
      ${code('rtl_test -t')}
      <ol start="4">
        <li><b>SDR++</b>: dalla ${link('https://github.com/AlexandreRouma/SDRPlusPlus/releases', 'pagina releases')} scarica il <code>.deb</code> nightly per la tua distribuzione e installalo con <code>sudo apt install ./sdrpp_*.deb</code>.</li>
        <li><b>SatDump</b>: pacchetti dalla ${link('https://github.com/SatDump/SatDump/releases', 'pagina releases')} oppure compila seguendo il README del progetto.</li>
        <li>ISS: <code>sudo apt install qsstv direwolf</code> per SSTV e APRS.</li>
      </ol>
      ${note('Con la RTL-SDR Blog <b>V4</b> su distribuzioni vecchie il pacchetto <code>rtl-sdr</code> può non riconoscerla: segui le istruzioni per i driver aggiornati su ' + link('https://www.rtl-sdr.com/V4/', 'rtl-sdr.com/V4') + '.')}`,
  };
  const render = () => {
    root.querySelectorAll('#os-seg button').forEach(b => b.classList.toggle('active', b.dataset.os === guideOS));
    root.querySelector('#os-body').innerHTML = OS[guideOS];
  };
  root.querySelector('#os-seg').addEventListener('click', e => { if (e.target.dataset.os) { guideOS = e.target.dataset.os; render(); } });
  render();
}},

{ id:'point', ic:'🎯', t:'Come puntare', html: () => `
  <h3>Come si punta l'antenna</h3>
  <p class="g-lead">Il satellite sorge da un punto dell'orizzonte, sale nel cielo e tramonta dalla parte opposta in 10–15 minuti. Con la Yagi lo segui come se lo "inseguissi" con una torcia.</p>
  <div class="g-stepper"><div class="g-stage">${trackSvg()}</div></div>
  <h4>Due numeri: azimut ed elevazione</h4>
  <div class="g-grid">
    <div class="g-card"><div class="t">🧭 Azimut</div><div class="d">La direzione sulla bussola: 0° Nord, 90° Est, 180° Sud, 270° Ovest. È <b>dove ti giri</b>.</div></div>
    <div class="g-card"><div class="t">📐 Elevazione</div><div class="d">Quanto è alto sopra l'orizzonte: 0° orizzonte, 90° sopra la testa. È <b>quanto alzi l'antenna</b>.</div></div>
  </div>
  <h4>Durante il passaggio</h4>
  <ol>
    <li><b>2 minuti prima</b>: mettiti all'aperto, rivolto verso l'azimut di arrivo, antenna quasi orizzontale. Avvia la registrazione in SatDump.</li>
    <li><b>All'arrivo</b> (AOS): il satellite spunta all'orizzonte. Tieni il direttore (l'elemento corto) verso di lui.</li>
    <li><b>Seguilo lentamente</b>: la guida 🎯 ti dice ogni secondo dove girarti e quanto alzare. La Yagi ha un fascio largo circa 60°, quindi non serve precisione: ±15° va benissimo.</li>
    <li><b>Vicino al punto più alto</b> il satellite "corre" in azimut: se passa quasi sopra la testa, punta l'antenna dritta in alto e poi girati dall'altra parte.</li>
    <li>Se il segnale cala, <b>ruota l'antenna sul suo asse</b> (polarizzazione) prima di cambiare direzione.</li>
    <li>Tieni il corpo <b>dietro</b> l'antenna, non davanti, e il cavo lontano dagli elementi.</li>
  </ol>
  <div class="g-card" style="text-align:center">
    <p style="margin-bottom:10px">La guida live mostra il percorso nel cielo, il conto alla rovescia e, sul telefono, usa bussola e inclinazione per dirti se sei allineato. Ha anche una <b>simulazione</b> per allenarti prima.</p>
    <button class="pt-btn ok" onclick="closeGuide(); openPointing()">🎯 Apri la guida di puntamento</button>
  </div>
`, mount: runTrackAnim },

{ id:'first', ic:'🖼', t:'Prima ricezione', html: () => `
  <h3>La tua prima immagine METEOR, passo passo</h3>
  <p class="g-lead">Scegli un passaggio con elevazione massima sopra i 30° (numero rosso o arancione nella lista passaggi). Prepara tutto 10 minuti prima.</p>
  <h4>1 · Prepara SatDump</h4>
  <ol>
    <li>Apri SatDump → scheda <b>Recorder</b>. Come sorgente scegli la <b>RTL-SDR</b> e premi Start: deve comparire lo spettro.</li>
    <li>Frequenza <b>137,900 MHz</b> (o quella indicata sui siti di stato), samplerate <b>1,024 Msps</b>.</li>
    <li>Guadagno (gain) intorno a <b>35–40 dB</b>, AGC spento. Bias-tee acceso <b>solo</b> se usi un LNA.</li>
    <li>In <b>Processing</b> scegli la pipeline <b>METEOR M2-x LRPT 72k</b> e avviala.</li>
  </ol>
  <h4>2 · Durante il passaggio</h4>
  <div class="g-grid">
    <div class="g-card" style="display:flex;flex-direction:column;align-items:center">
      <canvas id="qpsk" width="200" height="200" style="border-radius:8px;background:#050b12"></canvas>
      <div id="qpsk-lbl" class="d" style="margin-top:8px;text-align:center;min-height:36px"></div>
    </div>
    <div class="g-card"><div class="t">Cosa guardare</div><div class="d">
      SatDump mostra la <b>costellazione</b>: quando l'antenna è puntata bene i puntini si raccolgono in <b>4 nuvolette</b> e l'immagine comincia a comparire riga per riga.<br><br>
      Se restano una nuvola confusa: punta meglio, ruota l'antenna sul suo asse, aspetta che il satellite salga.<br><br>
      Sullo spettro il segnale METEOR è una "collinetta" larga ~120 kHz, non un picco sottile.</div></div>
  </div>
  <h4>3 · Dopo il passaggio</h4>
  <p>Ferma la pipeline. SatDump salva nella cartella di output le immagini dei vari canali e i <b>composti a colori</b> (in falsi colori e "naturali"). La prima volta controlla la cartella indicata nelle impostazioni.</p>
  <h4>ISS: foto SSTV</h4>
  <ol>
    <li>Controlla su ${link('https://www.ariss.org', 'ariss.org')} se c'è un evento SSTV in corso.</li>
    <li>In SDR++: modo <b>NFM</b>, frequenza <b>145,800 MHz</b>, banda 12,5 kHz.</li>
    <li>Manda l'audio al decoder (Robot36, MMSSTV, QSSTV) e punta la ISS: ogni foto dura circa 2 minuti.</li>
  </ol>
`, mount: runConstellation },

{ id:'map', ic:'🗺', t:'Leggere la mappa', html: () => `
  <h3>Leggere la mappa</h3>
  <div class="g-grid">
    <div class="g-card"><div class="t" style="color:var(--c-now)">● Verde</div><div class="d">In vista adesso: è il momento di ricevere.</div></div>
    <div class="g-card"><div class="t" style="color:var(--c-soon)">● Giallo</div><div class="d">Passa entro 2 ore: prepara antenna e software.</div></div>
    <div class="g-card"><div class="t">● Bianco</div><div class="d">Nessun passaggio imminente.</div></div>
    <div class="g-card"><div class="t" style="color:#6a7c94">● Grigio</div><div class="d">Dismesso: non trasmette più (NOAA).</div></div>
  </div>
  <ul>
    <li><b>Linea</b>: la traccia a terra del satellite nei prossimi 95 minuti (un'orbita).</li>
    <li><b>Cerchio</b>: la zona da cui il satellite è visibile sopra l'elevazione minima. Se ci sei dentro, lo ricevi.</li>
    <li><b>Bussola in alto a destra</b>: azimut ed elevazione del satellite selezionato rispetto a te.</li>
    <li><b>Lista passaggi</b>: orario, elevazione massima (giallo &lt; 30°, arancione 30–60°, rosso &gt; 60°) e durata.</li>
  </ul>
  ${note('La posizione arriva dal GPS del browser. Se è sbagliata, correggila da <b>⚙ Impostazioni</b>: tutti i calcoli dipendono da lì.')}
`},

{ id:'help', ic:'🛠', t:'Problemi', html: () => `
  <h3>Problemi comuni</h3>
  <table class="g-tbl">
    <tr><th>Sintomo</th><th>Cosa fare</th></tr>
    <tr><td>La chiavetta non viene vista</td><td>Windows: rifai Zadig. Linux: blacklist del driver TV e riavvio. Prova <code>rtl_test -t</code>. Cambia porta USB.</td></tr>
    <tr><td>Spettro pieno di picchi ovunque</td><td>Gain troppo alto o radio FM vicine: abbassa il gain, prova un filtro FM.</td></tr>
    <tr><td>Nessun segnale durante il passaggio</td><td>Controlla la frequenza attuale sui siti di stato, l'orario (sincronizza l'orologio del PC) e che l'antenna sia all'aperto.</td></tr>
    <tr><td>Costellazione sempre confusa</td><td>Segnale debole: passaggio più alto, punta meglio, ruota l'antenna, accorcia il cavo o aggiungi un LNA.</td></tr>
    <tr><td>Immagine a strisce o con buchi</td><td>Hai perso il segnale a tratti: succede ai bordi del passaggio o se ti sei girato troppo tardi.</td></tr>
    <tr><td>La bussola del telefono è sbagliata</td><td>Calibrala muovendo il telefono a "8"; stai lontano da auto, ringhiere e altoparlanti.</td></tr>
    <tr><td>I NOAA non si ricevono</td><td>È normale: sono stati spenti nel 2025.</td></tr>
  </table>
`},
];

// ═══════════════════════════════════════════════
//  MONTAGGIO
// ═══════════════════════════════════════════════
let guideTab = 'intro';

function buildGuide() {
  const ov = document.createElement('div');
  ov.id = 'guide-overlay';
  ov.innerHTML = `
    <div id="guide" role="dialog" aria-label="Guida">
      <div id="guide-hdr"><h2>📘 Guida al progetto</h2><button class="g-close" onclick="closeGuide()" title="Chiudi">✕</button></div>
      <nav id="guide-nav">${TABS.map((t, i) => `<button class="g-tab" data-tab="${t.id}"><span class="n">${i + 1}</span><span class="ic">${t.ic}</span>${t.t}</button>`).join('')}</nav>
      <div id="guide-body"></div>
    </div>`;
  document.body.appendChild(ov);

  ov.addEventListener('click', e => {
    if (e.target === ov) return closeGuide();
    const tab = e.target.closest('[data-tab]');
    if (tab) { e.preventDefault(); return showGuideTab(tab.dataset.tab); }
    const cp = e.target.closest('[data-copy]');
    if (cp) {
      navigator.clipboard?.writeText(cp.dataset.copy).then(() => { cp.textContent = 'copiato ✓'; setTimeout(() => cp.textContent = 'copia', 1500); });
    }
  });
  ov.addEventListener('change', e => {
    const id = e.target.dataset.shop; if (!id) return;
    const st = shopState(); st[id] = e.target.checked;
    try { localStorage.setItem(SHOP_KEY, JSON.stringify(st)); } catch {}
    e.target.closest('.shop-row').classList.toggle('done', e.target.checked);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('open')) closeGuide(); });
}

function showGuideTab(id) {
  const tab = TABS.find(t => t.id === id) || TABS[0];
  guideTab = tab.id;
  document.querySelectorAll('.g-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab.id));
  const body = document.getElementById('guide-body');
  body.innerHTML = tab.html();
  body.scrollTop = 0;
  if (tab.mount) tab.mount(body);
}

function openGuide(tab) {
  if (!document.getElementById('guide-overlay')) buildGuide();
  document.getElementById('guide-overlay').classList.add('open');
  showGuideTab(tab || guideTab);
  try { localStorage.setItem(GUIDE_SEEN_KEY, '1'); } catch {}
}
function closeGuide() {
  const ov = document.getElementById('guide-overlay');
  if (ov) { ov.classList.remove('open'); document.getElementById('guide-body').innerHTML = ''; }
}
function guideFirstVisit() {
  let seen = false;
  try { seen = !!localStorage.getItem(GUIDE_SEEN_KEY); } catch {}
  if (!seen) openGuide('intro');
}
