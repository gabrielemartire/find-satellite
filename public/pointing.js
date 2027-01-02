// ═══════════════════════════════════════════════════════════════════════════
//  PUNTAMENTO LIVE — guida l'utente durante un passaggio: dove girarsi,
//  quanto alzare l'antenna, conto alla rovescia, e (su telefono) bussola e
//  inclinazione per dire se l'antenna è allineata. Usa getLook() e passes
//  definiti in index.html.
// ═══════════════════════════════════════════════════════════════════════════

let ptPass = null;      // passaggio scelto, esteso orizzonte→orizzonte
let ptTimer = null;
let ptSim = null;       // { t0, real0, speed } quando si simula
let ptSensor = null;    // { heading, pitch } dal telefono
let ptSensorOn = false;
let ptAligned = false;
let ptWake = null;

const PT_SKY = 150;     // raggio mappa del cielo (px, viewBox 340)
const CARD = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'];
const CARD_LONG = { N:'Nord', E:'Est', S:'Sud', O:'Ovest', NE:'Nord-Est', SE:'Sud-Est', SO:'Sud-Ovest', NO:'Nord-Ovest' };
const card = az => CARD[Math.round(((az % 360) + 360) % 360 / 22.5) % 16];
const cardLong = az => CARD_LONG[CARD[Math.round(((az % 360) + 360) % 360 / 45) * 2 % 16]];
const norm180 = a => ((a + 540) % 360) - 180;
const fmtT = d => d.toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
const fmtCount = ms => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  return (h ? h + 'h ' : '') + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
};

function ptNow() {
  return ptSim ? new Date(ptSim.t0 + (Date.now() - ptSim.real0) * ptSim.speed) : new Date();
}

// Estende un passaggio (calcolato sopra minEl) fino all'orizzonte e campiona il percorso
function ptExpand(p) {
  const sr = p.sat.satrec, el = t => (getLook(sr, new Date(t)) || { elevation: -90 }).elevation;
  let aos = p.start.getTime(), los = p.end.getTime();
  for (let i = 0; i < 120 && el(aos - 5000) >= 0; i++) aos -= 5000;
  for (let i = 0; i < 120 && el(los) >= 0; i++) los += 5000;
  const path = [];
  for (let t = aos; t <= los; t += 5000) {
    const la = getLook(sr, new Date(t));
    if (la) path.push({ t, az: (la.azimuth + 360) % 360, el: la.elevation });
  }
  const max = path.reduce((a, b) => b.el > a.el ? b : a, path[0]);
  return { ...p, aos, los, path, max };
}

function ptCandidates() {
  const now = new Date();
  return passes.filter(p => !p.sat.off && p.end > now).slice(0, 15);
}

// ─── DOM ─────────────────────────────────────────────────────────────────────
function ptBuild() {
  const ov = document.createElement('div');
  ov.id = 'pt-overlay';
  ov.innerHTML = `
  <div id="pt">
    <div id="pt-hdr">
      <h2>🎯 Punta l'antenna</h2>
      <select id="pt-sel" title="Scegli il passaggio"></select>
      <button class="pt-btn" id="pt-simbtn">▶ Simula il passaggio</button>
      <button class="pt-btn" onclick="openGuide('point')">📘 Come si fa</button>
      <button class="g-close" onclick="closePointing()" title="Chiudi">✕</button>
    </div>
    <div id="pt-empty" class="g-card" style="display:none"></div>
    <div id="pt-content">
      <div id="pt-status">
        <span id="pt-phase"></span>
        <span id="pt-count"></span>
        <span id="pt-sim"></span>
        <div id="pt-freq"></div>
      </div>
      <div id="pt-say"></div>
      <div id="pt-main">
        <div class="pt-box">
          <h4>Il cielo sopra di te · percorso del passaggio</h4>
          <svg id="pt-sky" viewBox="0 0 340 340"></svg>
        </div>
        <div class="pt-box">
          <h4>Come tenere l'antenna</h4>
          <svg id="pt-dir" viewBox="0 0 340 170"></svg>
          <svg id="pt-tilt" viewBox="0 0 340 170"></svg>
          <div class="pt-big">
            <div>direzione<b id="pt-az">—</b></div>
            <div>inclinazione<b id="pt-el">—</b></div>
          </div>
        </div>
      </div>
      <div id="pt-timeline"></div>
      <div id="pt-phone">
        <div class="row">
          <button class="pt-btn ok" id="pt-sensbtn">📱 Usa bussola e inclinazione del telefono</button>
          <span class="pt-tips" id="pt-sensmsg">Appoggia il telefono sul boom, schermo verso l'alto, con il lato superiore rivolto verso il direttore (l'elemento corto). Tieni il telefono in verticale (non ruotato).</span>
        </div>
        <div id="pt-aim">
          <svg id="pt-eye" viewBox="0 0 160 160" width="150" height="150"></svg>
          <div class="msg" id="pt-aimmsg"></div>
        </div>
      </div>
      <div class="pt-tips">
        <b>Consigli:</b> il fascio della Yagi è largo ~60°, basta stare entro ±15°. ·
        Se il segnale cala, <b>ruota l'antenna sul suo asse</b> (polarizzazione). ·
        Tieni il corpo dietro l'antenna. · Con la V-dipole fissa non devi puntare: usa solo orari e frequenza.
      </div>
    </div>
  </div>`;
  document.body.appendChild(ov);

  ov.querySelector('#pt-sel').addEventListener('change', e => {
    const c = ptCandidates()[+e.target.value];
    if (c) { ptSim = null; ptSetPass(c); }
  });
  ov.querySelector('#pt-simbtn').onclick = () => {
    if (!ptPass) return;
    ptSim = ptSim ? null : { t0: ptPass.aos - 45000, real0: Date.now(), speed: 20 };
    ptRender();
  };
  ov.querySelector('#pt-sensbtn').onclick = ptEnableSensors;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov.classList.contains('open')) closePointing(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && ov.classList.contains('open')) ptKeepAwake();
  });
}

function ptFillSelect() {
  const sel = document.getElementById('pt-sel');
  const cands = ptCandidates();
  sel.innerHTML = cands.map((p, i) => {
    const lbl = p.sat.name.replace(' (ZARYA)', '');
    const day = p.start.toDateString() === new Date().toDateString() ? '' : 'domani ';
    return `<option value="${i}">${day}${p.start.toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' })} · ${lbl} · max ${p.maxEl.toFixed(0)}°</option>`;
  }).join('');
  if (ptPass) {
    const i = cands.findIndex(p => p.sat.norad === ptPass.sat.norad && Math.abs(p.start - ptPass.start) < 60000);
    if (i >= 0) sel.value = i;
  }
  return cands;
}

function openPointing(norad) {
  if (!document.getElementById('pt-overlay')) ptBuild();
  document.getElementById('pt-overlay').classList.add('open');
  const cands = ptFillSelect();
  const empty = document.getElementById('pt-empty'), content = document.getElementById('pt-content');
  if (!cands.length) {
    empty.style.display = ''; content.style.display = 'none';
    empty.innerHTML = passes.length || !satellites.length
      ? 'Nessun passaggio nelle prossime 24 ore per i satelliti attivi. Controlla la posizione in ⚙ Impostazioni.'
      : '⏳ Sto ancora calcolando i passaggi… riprova tra qualche secondo.';
    return;
  }
  empty.style.display = 'none'; content.style.display = '';
  const want = norad ?? selectedId;
  const pick = cands.find(p => p.sat.norad === want) || cands[0];
  ptSim = null;
  ptSetPass(pick);
  document.getElementById('pt-sel').value = cands.indexOf(pick);
  clearInterval(ptTimer);
  ptTimer = setInterval(ptRender, 250);
  ptKeepAwake();
}

function closePointing() {
  document.getElementById('pt-overlay')?.classList.remove('open');
  clearInterval(ptTimer); ptTimer = null; ptSim = null;
  if (ptWake) { ptWake.release().catch(() => {}); ptWake = null; }
}

async function ptKeepAwake() {
  try { if ('wakeLock' in navigator) ptWake = await navigator.wakeLock.request('screen'); } catch {}
}

function ptSetPass(p) {
  ptPass = ptExpand(p);
  ptDrawSky();
  ptRender();
}

// ─── Mappa del cielo (proiezione polare: centro = zenit, bordo = orizzonte) ───
function skyXY(az, el) {
  const r = (90 - Math.max(0, el)) / 90 * PT_SKY;
  const a = az * Math.PI / 180;
  return [170 + r * Math.sin(a), 170 - r * Math.cos(a)];
}

function ptDrawSky() {
  const p = ptPass;
  let s = '';
  [0, 30, 60].forEach(e => s += `<circle cx="170" cy="170" r="${(90 - e) / 90 * PT_SKY}" fill="${e ? 'none' : '#0a1522'}" stroke="#1c2d42"/>`);
  s += `<line x1="20" y1="170" x2="320" y2="170" stroke="#14233a"/><line x1="170" y1="20" x2="170" y2="320" stroke="#14233a"/>`;
  [['N', 0], ['E', 90], ['S', 180], ['O', 270]].forEach(([t, az]) => {
    const [x, y] = skyXY(az, -8);
    s += `<text x="${x}" y="${y}" fill="${t === 'N' ? '#c0d0e8' : '#6888a8'}" font-size="13" font-weight="700" text-anchor="middle" dominant-baseline="central">${t}</text>`;
  });
  s += `<text x="174" y="${170 - 60 / 90 * PT_SKY + 12}" fill="#2a4060" font-size="9">60°</text><text x="174" y="${170 - 30 / 90 * PT_SKY + 12}" fill="#2a4060" font-size="9">30°</text>`;
  const pts = p.path.filter(q => q.el >= 0).map(q => skyXY(q.az, q.el).map(v => v.toFixed(1)).join(',')).join(' ');
  s += `<polyline points="${pts}" fill="none" stroke="#00d4ff" stroke-width="3" stroke-linecap="round" opacity=".55"/>`;
  s += `<polyline id="pt-done" points="" fill="none" stroke="#00ff88" stroke-width="3" stroke-linecap="round"/>`;
  const a = p.path[0], l = p.path[p.path.length - 1], m = p.max;
  const [ax, ay] = skyXY(a.az, 0), [lx, ly] = skyXY(l.az, 0), [mx, my] = skyXY(m.az, m.el);
  s += `<circle cx="${ax}" cy="${ay}" r="6" fill="#f5c400"/><text x="${ax}" y="${ay - 11}" fill="#f5c400" font-size="11" text-anchor="middle">sorge</text>`;
  s += `<circle cx="${lx}" cy="${ly}" r="6" fill="#ff5a70"/><text x="${lx}" y="${ly - 11}" fill="#ff5a70" font-size="11" text-anchor="middle">tramonta</text>`;
  s += `<circle cx="${mx}" cy="${my}" r="4" fill="#fff"/><text x="${mx + 8}" y="${my + 4}" fill="#fff" font-size="11">max ${m.el.toFixed(0)}°</text>`;
  s += `<circle cx="170" cy="170" r="3" fill="#00d4ff"/><text x="170" y="186" fill="#00d4ff" font-size="9" text-anchor="middle">sopra di te</text>`;
  s += `<g id="pt-phonedot" style="display:none"><circle r="9" fill="none" stroke="#ffd35a" stroke-width="2.5"/><circle r="2.5" fill="#ffd35a"/></g>`;
  s += `<g id="pt-satdot"><circle r="13" fill="#00ff88" opacity=".25"><animate attributeName="r" values="9;16;9" dur="1.4s" repeatCount="indefinite"/></circle><circle r="7" fill="#00ff88"/></g>`;
  document.getElementById('pt-sky').innerHTML = s;

  // bussola di direzione (vista dall'alto) e inclinazione (vista di lato): parti fisse
  document.getElementById('pt-dir').innerHTML = `
    <circle cx="85" cy="85" r="70" fill="#0a1522" stroke="#1c2d42"/>
    ${['N','E','S','O'].map((t, i) => { const [x, y] = [85 + 58 * Math.sin(i * Math.PI / 2), 85 - 58 * Math.cos(i * Math.PI / 2)]; return `<text x="${x}" y="${y}" fill="${t === 'N' ? '#c0d0e8' : '#6888a8'}" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="central">${t}</text>`; }).join('')}
    <g id="pt-dirarrow" style="transition:transform .4s;transform-origin:85px 85px">
      <line x1="85" y1="110" x2="85" y2="40" stroke="#00ff88" stroke-width="6" stroke-linecap="round"/>
      <polygon points="85,26 74,46 96,46" fill="#00ff88"/>
    </g>
    <circle cx="85" cy="85" r="6" fill="#08101a" stroke="#00ff88" stroke-width="2"/>
    <text x="175" y="60" fill="#6888a8" font-size="11">GIRATI VERSO</text>
    <text id="pt-dirtxt" x="175" y="92" fill="#c0d0e8" font-size="24" font-weight="700">—</text>
    <text id="pt-dirsub" x="175" y="116" fill="#6888a8" font-size="12"></text>`;
  document.getElementById('pt-tilt').innerHTML = `
    <line x1="20" y1="140" x2="320" y2="140" stroke="#2a4060" stroke-width="2"/>
    <path d="M150,140 m-110,0 A110,110 0 0 1 150,30" fill="none" stroke="#14233a"/>
    <text x="32" y="158" fill="#6888a8" font-size="10">0° orizzonte</text>
    <text x="158" y="40" fill="#6888a8" font-size="10">90° su</text>
    <path id="pt-tiltarc" fill="none" stroke="#ffd35a" stroke-width="2"/>
    <g id="pt-tiltant" style="transition:transform .4s;transform-origin:150px 140px">
      <line x1="150" y1="140" x2="40" y2="140" stroke="#a07a50" stroke-width="6" stroke-linecap="round"/>
      <line x1="135" y1="124" x2="135" y2="156" stroke="#ff7a59" stroke-width="4"/>
      <line x1="95" y1="126" x2="95" y2="154" stroke="#c6f" stroke-width="4"/>
      <line x1="55" y1="128" x2="55" y2="152" stroke="#00d4ff" stroke-width="4"/>
    </g>
    <text x="190" y="70" fill="#6888a8" font-size="11">ALZA L'ANTENNA A</text>
    <text id="pt-tilttxt" x="190" y="102" fill="#c0d0e8" font-size="24" font-weight="700">—</text>
    <text x="190" y="124" fill="#6888a8" font-size="11">(direttore in alto)</text>`;
}

// ─── Render ogni 250 ms ─────────────────────────────────────────────────────
function ptLookAt(t) {
  const la = getLook(ptPass.sat.satrec, new Date(t));
  return la ? { az: (la.azimuth + 360) % 360, el: la.elevation } : null;
}

function ptRender() {
  const p = ptPass; if (!p) return;
  const now = ptNow(), t = now.getTime();
  if (ptSim && t > p.los + 20000) ptSim = null;

  const phase = t < p.aos ? 'wait' : t <= p.los ? 'live' : 'done';
  const cur = ptLookAt(t);
  const aosPt = p.path[0];
  // durante l'attesa si punta il punto di arrivo, a pochi gradi sull'orizzonte
  const target = phase === 'live' && cur ? { az: cur.az, el: Math.max(0, cur.el) }
               : phase === 'wait' ? { az: aosPt.az, el: 5 } : null;

  // stato e conto alla rovescia
  const ph = document.getElementById('pt-phase');
  ph.className = phase;
  ph.textContent = phase === 'wait' ? 'IN ARRIVO' : phase === 'live' ? 'IN VISTA' : 'FINITO';
  document.getElementById('pt-count').textContent =
    phase === 'wait' ? 'sorge tra ' + fmtCount(p.aos - t) : phase === 'live' ? 'tramonta tra ' + fmtCount(p.los - t) : '';
  document.getElementById('pt-sim').textContent = ptSim ? `SIMULAZIONE ${ptSim.speed}× · ${fmtT(now)}` : '';
  document.getElementById('pt-simbtn').textContent = ptSim ? '⏹ Torna al tempo reale' : '▶ Simula il passaggio';
  document.getElementById('pt-freq').innerHTML = `${p.sat.icon} ${p.sat.name.replace(' (ZARYA)', '')}<br><b>${p.sat.freq}</b><br>${p.sat.mode.split(' (')[0]}`;

  // istruzioni a parole
  const say = document.getElementById('pt-say');
  if (phase === 'wait') {
    const ms = p.aos - t;
    const prep = ms < 120000 ? '<b style="color:var(--c-now)">Avvia ora la registrazione</b> in SatDump.'
               : ms < 600000 ? 'Prepara SatDump e avvia la registrazione 1–2 minuti prima.'
               : 'Hai tempo: prepara antenna, cavo e software.';
    say.innerHTML = `Il satellite sorge a <b>${cardLong(aosPt.az)} (${aosPt.az.toFixed(0)}°)</b>. Mettiti all'aperto rivolto da quella parte, con l'antenna quasi orizzontale. Sintonizza <b>${p.sat.freq}</b>. ${prep}
      <div class="next">Salirà fino a <b>${p.max.el.toFixed(0)}°</b> verso ${cardLong(p.max.az)} alle ${fmtT(new Date(p.max.t))} e tramonterà a ${cardLong(p.path[p.path.length - 1].az)} alle ${fmtT(new Date(p.los))}.</div>`;
  } else if (phase === 'live' && cur) {
    const nx = ptLookAt(t + 30000);
    let next = '';
    if (nx && t + 30000 < p.los) {
      const dAz = norm180(nx.az - cur.az);
      const turn = Math.abs(dAz) < 3 ? 'resta su questa direzione' : dAz > 0 ? `gira lentamente a <b>destra</b> di ${Math.abs(dAz).toFixed(0)}°` : `gira lentamente a <b>sinistra</b> di ${Math.abs(dAz).toFixed(0)}°`;
      const tilt = nx.el - cur.el > 1 ? `e <b>alza</b> a ${nx.el.toFixed(0)}°` : nx.el - cur.el < -1 ? `e <b>abbassa</b> a ${nx.el.toFixed(0)}°` : '';
      next = `Nei prossimi 30 s: ${turn} ${tilt}.`;
    } else next = 'Sta per tramontare: tieni l\'antenna bassa sull\'orizzonte fino alla fine.';
    const zen = p.max.el > 70 && Math.abs(t - p.max.t) < 90000
      ? '<br><b style="color:var(--c-soon)">Passa quasi sopra di te:</b> punta l\'antenna dritta in alto, poi girati dall\'altra parte.' : '';
    say.innerHTML = `Punta verso <b>${cardLong(cur.az)} · ${cur.az.toFixed(0)}°</b> e alza l'antenna a <b>${Math.max(0, cur.el).toFixed(0)}°</b>.${zen}<div class="next">${next}</div>`;
  } else {
    say.innerHTML = `Passaggio finito. Ferma la registrazione: SatDump salva le immagini nella cartella di output.
      <div class="next">Scegli il prossimo passaggio dal menu in alto.</div>`;
  }

  // mappa del cielo: parte già percorsa + posizione attuale
  const done = p.path.filter(q => q.t <= t && q.el >= 0).map(q => skyXY(q.az, q.el).map(v => v.toFixed(1)).join(',')).join(' ');
  document.getElementById('pt-done').setAttribute('points', done);
  const sd = document.getElementById('pt-satdot');
  const spot = phase === 'live' && cur ? cur : phase === 'wait' ? { az: aosPt.az, el: 0 } : null;
  sd.style.display = spot ? '' : 'none';
  if (spot) { const [x, y] = skyXY(spot.az, spot.el); sd.setAttribute('transform', `translate(${x},${y})`); }
  sd.style.opacity = phase === 'live' ? 1 : .45;

  // direzione e inclinazione
  document.getElementById('pt-az').innerHTML = target ? `${target.az.toFixed(0)}<small>°</small>` : '—';
  document.getElementById('pt-el').innerHTML = target ? `${target.el.toFixed(0)}<small>°</small>` : '—';
  document.getElementById('pt-dirtxt').textContent = target ? card(target.az) + ' ' + target.az.toFixed(0) + '°' : '—';
  document.getElementById('pt-dirsub').textContent = target ? cardLong(target.az) : '';
  document.getElementById('pt-tilttxt').textContent = target ? target.el.toFixed(0) + '°' : '—';
  if (target) {
    document.getElementById('pt-dirarrow').style.transform = `rotate(${target.az}deg)`;
    document.getElementById('pt-tiltant').style.transform = `rotate(${target.el}deg)`;
    const r = 60, a = target.el * Math.PI / 180;
    document.getElementById('pt-tiltarc').setAttribute('d', `M${150 - r},140 A${r},${r} 0 0 1 ${150 - r * Math.cos(a)},${140 - r * Math.sin(a)}`);
  }

  // linea del tempo
  const span = p.los - p.aos, pos = x => Math.min(100, Math.max(0, (x - p.aos) / span * 100));
  const hm = ms => new Date(ms).toLocaleTimeString('it-IT', { hour:'2-digit', minute:'2-digit' });
  document.getElementById('pt-timeline').innerHTML = `
    <div class="pt-bar">
      <div class="fill" style="width:${pos(t)}%"></div>
      <span class="mk" style="left:0;transform:none">sorge ${hm(p.aos)}</span>
      <span class="mk" style="left:${pos(p.max.t)}%">max ${p.max.el.toFixed(0)}° · ${hm(p.max.t)}</span>
      <span class="mk" style="left:100%;transform:translateX(-100%)">tramonta ${hm(p.los)}</span>
      <span class="mk b" style="left:50%">durata ${fmtCount(span)}</span>
      ${phase === 'live' ? `<span class="cur" style="left:${pos(t)}%"></span>` : ''}
    </div>`;

  ptRenderAim(target);
}

// ─── Sensori del telefono ────────────────────────────────────────────────────
async function ptEnableSensors() {
  const msg = document.getElementById('pt-sensmsg');
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();   // iOS
      if (r !== 'granted') throw new Error('permesso negato');
    }
  } catch (e) {
    msg.textContent = 'Non ho il permesso di leggere i sensori (' + e.message + ').';
    return;
  }
  if (!ptSensorOn) {
    const ev = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(ev, ptOnOrient);
    ptSensorOn = true;
  }
  document.getElementById('pt-sensbtn').textContent = '📱 Sensori attivi';
  setTimeout(() => {
    if (!ptSensor) msg.textContent = 'Nessun dato dalla bussola: questa funzione richiede uno smartphone o un tablet.';
  }, 3000);
}

function ptOnOrient(e) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;     // iOS: già gradi da Nord
  else if (e.absolute && e.alpha != null) h = (360 - e.alpha) % 360;              // Android
  if (h == null || e.beta == null) return;
  const pitch = Math.max(-90, Math.min(90, e.beta));     // lato superiore alzato = elevazione
  if (!ptSensor) ptSensor = { heading: h, pitch };
  else {
    ptSensor.heading = (ptSensor.heading + norm180(h - ptSensor.heading) * .25 + 360) % 360;
    ptSensor.pitch += (pitch - ptSensor.pitch) * .25;
  }
}

function ptRenderAim(target) {
  const aim = document.getElementById('pt-aim');
  const pd = document.getElementById('pt-phonedot');
  if (!ptSensor) { aim.classList.remove('on'); if (pd) pd.style.display = 'none'; return; }
  aim.classList.add('on');
  const [px, py] = skyXY(ptSensor.heading, ptSensor.pitch);
  pd.style.display = ''; pd.setAttribute('transform', `translate(${px},${py})`);

  const m = document.getElementById('pt-aimmsg');
  if (!target) { m.innerHTML = `Antenna: ${ptSensor.heading.toFixed(0)}° · ${ptSensor.pitch.toFixed(0)}°`; return; }
  const dAz = norm180(target.az - ptSensor.heading), dEl = target.el - ptSensor.pitch;
  const ok = Math.abs(dAz) < 12 && Math.abs(dEl) < 10;
  if (ok && !ptAligned) navigator.vibrate?.(80);
  ptAligned = ok;
  const s = 2.2, cx = 80 + Math.max(-70, Math.min(70, -dAz * s)), cy = 80 + Math.max(-70, Math.min(70, dEl * s));
  document.getElementById('pt-eye').innerHTML = `
    <circle cx="80" cy="80" r="72" fill="#0a1522" stroke="#1c2d42"/>
    <circle cx="80" cy="80" r="${12 * s}" fill="${ok ? 'rgba(0,255,136,.15)' : 'none'}" stroke="${ok ? '#00ff88' : '#2a4060'}" stroke-dasharray="4 3"/>
    <line x1="80" y1="8" x2="80" y2="152" stroke="#14233a"/><line x1="8" y1="80" x2="152" y2="80" stroke="#14233a"/>
    <circle cx="80" cy="80" r="6" fill="#00ff88"/>
    <circle cx="${cx}" cy="${cy}" r="9" fill="none" stroke="#ffd35a" stroke-width="3"/>`;
  const turn = Math.abs(dAz) < 12 ? 'direzione giusta' : dAz > 0 ? `↻ gira a <b>destra</b> di ${Math.abs(dAz).toFixed(0)}°` : `↺ gira a <b>sinistra</b> di ${Math.abs(dAz).toFixed(0)}°`;
  const tilt = Math.abs(dEl) < 10 ? 'inclinazione giusta' : dEl > 0 ? `↑ <b>alza</b> di ${dEl.toFixed(0)}°` : `↓ <b>abbassa</b> di ${(-dEl).toFixed(0)}°`;
  m.innerHTML = ok ? `<span class="ok">✓ ALLINEATO</span><br><span class="pt-tips">tieni così e segui il satellite</span>`
                   : `${turn}<br>${tilt}<br><span class="pt-tips">cerchio giallo = dove punti · punto verde = satellite</span>`;
}
