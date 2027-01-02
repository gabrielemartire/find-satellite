# 🛰 Find Satellite

Tracker satellitare in tempo reale per chi vuole **ricevere immagini meteo e trasmissioni radio dallo spazio** con un'antenna fatta in casa e un ricevitore SDR.

Mostra su mappa dove si trovano in questo momento la **ISS** e i satelliti meteo **METEOR-M2-3 / M2-4**, ti dice quando passeranno sopra di te, su che frequenza sintonizzarti e dove puntare l'antenna.

Dentro l'app trovi:
- **📘 Guida**: manuale a schede che si apre alla prima visita. Spiega il progetto, cosa si riceve oggi, la lista della spesa da spuntare, come costruire una **Yagi** (con calcolatore delle misure e montaggio animato passo passo) o una **V-dipole**, quale software installare su Windows/macOS/Linux e come fare la prima ricezione.
- **🎯 Punta antenna**: guida in tempo reale durante un passaggio. Mappa del cielo con il percorso, conto alla rovescia, istruzioni a parole ("gira verso Sud-Est, alza a 30°") e, sul telefono, bussola e inclinazione per dirti se l'antenna è allineata. C'è una simulazione 20× per allenarsi.

> ⚠️ **I NOAA-15, 18 e 19 sono stati dismessi nell'estate 2025** e non trasmettono più immagini APT. L'app li mostra in grigio come "dismessi"; le immagini meteo oggi si ricevono dai METEOR (LRPT, 137,9 MHz).

**Avvio rapido:**

```bash
npm install && npm start   # poi apri http://localhost:3000
```

---

## 📋 Indice

1. [Come si avvia](#-come-si-avvia)
2. [Come funziona l'app](#-come-funziona-lapp)
3. [Cosa ti serve per ricevere davvero le foto](#-cosa-ti-serve-per-ricevere-davvero-le-foto)
4. [Costruire l'antenna passo-passo](#-costruire-lantenna-passo-passo)
5. [Software per decodificare le immagini](#-software-per-decodificare-le-immagini)
6. [Workflow completo di una ricezione](#-workflow-completo-di-una-ricezione)
7. [Risoluzione problemi](#-risoluzione-problemi)

---

## 🚀 Come si avvia

### Requisiti
- **Node.js** ≥ 16 ([nodejs.org](https://nodejs.org))
- Connessione a internet (per scaricare i dati orbitali da Celestrak)
- Un browser moderno

### Installazione
```bash
# 1. Entra nella cartella del progetto
cd find-satellite

# 2. Installa le dipendenze (solo Express)
npm install

# 3. Avvia il server
npm start
```

Vedrai in console:
```
🛰  Find Satellite → http://localhost:3000
```

### Apri l'interfaccia
Vai sul browser a → **http://localhost:3000**

### Fermare il server
`Ctrl+C` nel terminale in cui hai lanciato `npm start`.

### Note
- **Porta 3000**: è fissa in `server.js` (`const PORT = 3000`). Se all'avvio vedi
  `EADDRINUSE`, un altro programma la sta già usando: chiudilo oppure cambia il valore.
- **Serve internet** anche nel browser: la mappa (Leaflet) e il calcolo delle orbite
  (satellite.js) vengono caricati da CDN, e il browser scarica i TLE da Celestrak.
- **Nessun database né build**: il sito è tutto statico in `public/`. Node serve solo
  per provarlo in locale; qualsiasi server di file statici va bene.

### Online su GitHub Pages
Ad ogni push su `main` il workflow `.github/workflows/pages.yml` pubblica la cartella
`public/` su GitHub Pages. Va attivato una volta sola: **Settings → Pages → Source:
GitHub Actions**.

Al primo avvio:
1. Clicca **⚙ Impostazioni** in alto a destra.
2. Inserisci la tua **latitudine, longitudine e altitudine** (le trovi cercando "le mie coordinate" su Google o aprendo Google Maps su un punto).
3. Scegli l'**elevazione minima** (di solito 10°: sotto questa soglia il segnale è troppo disturbato da palazzi e alberi).
4. Salva. La pagina ricalcola tutti i passaggi futuri sulla tua posizione.

---

## ⚙ Come funziona l'app

### Architettura in due righe
- **Dati orbitali (`public/celestrak.js`)**: il browser scarica direttamente da [Celestrak](https://celestrak.org) i **TLE** (Two-Line Elements: i parametri orbitali ufficiali di ogni satellite) in formato JSON, li riconverte nel formato testuale standard e li salva in `localStorage` per 2 ore (se Celestrak non risponde usa l'ultimo dato salvato). Scarica due cose:
  - i 5 satelliti tracciati con i loro TLE aggiornati;
  - ~100 satelliti "visibili" extra, usati solo come scenografia di sfondo sulla mappa.
- **Frontend (`public/index.html`)**: pagina singola che usa **Leaflet** (mappa) + **satellite.js** (propagazione orbitale SGP4) per calcolare in browser, ogni secondo, la posizione di ciascun satellite, l'elevazione e l'azimut rispetto a te, e i prossimi passaggi nelle prossime 24h.

### Cosa vedi sullo schermo

| Elemento | Significato |
|---|---|
| **Pannello sinistro** | Lista dei satelliti tracciati con freq. radio, elevazione attuale e tempo al prossimo passaggio |
| **Mappa al centro** | Posizione live del satellite + traccia orbitale + cerchio della "zona di visibilità" |
| **Pannello passaggi** in basso | I prossimi passaggi sopra di te ordinati per orario |
| **Colore** del satellite | 🟢 verde = **in vista ADESSO**, accendi l'SDR · 🟡 giallo = passaggio entro 2h · ⚪ bianco = lontano |

### Concetti chiave

- **Elevazione**: angolo verticale tra l'orizzonte e il satellite. 90° = sopra la testa (ricezione perfetta), 0° = sull'orizzonte (impossibile ricevere).
- **Azimut**: direzione orizzontale, come una bussola (0° = Nord, 90° = Est, 180° = Sud, 270° = Ovest). Ti dice **dove puntare l'antenna**.
- **TLE**: i due righi di numeri che descrivono l'orbita. Si "consumano" (l'accuratezza degrada dopo ~1 settimana), per questo l'app li ri-scarica ogni 2 ore.

---

## 📡 Cosa ti serve per ricevere davvero le foto

L'app **non riceve nulla**: ti dice **quando e dove** ricevere. Per catturare effettivamente i segnali serve hardware:

### Hardware minimo (~40–60 €)

| Componente | Modello consigliato | Prezzo indicativo |
|---|---|---|
| **Ricevitore SDR** | RTL-SDR Blog V4 (chiavetta USB) | ~30 € |
| **Antenna** | Autocostruita (vedi sotto) — V-Dipole o QFH | 5–15 € di materiale |
| **Cavo coassiale** | RG-58 o RG-174, 3–5 m, con connettore SMA | ~10 € |
| **Computer** | Qualsiasi PC/Mac/Raspberry Pi con USB | — |

> ⚠️ Le chiavette "DVB-T economiche" da 10€ funzionano ma sono rumorose. La RTL-SDR Blog V4 è lo standard de facto: filtri integrati e bias-tee per LNA.

### Frequenze da memorizzare

| Satellite | Frequenza | Cosa trasmette |
|---|---|---|
| 🛸 **ISS** | 145.800 MHz (FM) | Voce, **SSTV** (foto astronauti), APRS |
| 🛰 **METEOR-M2-3** | 137.900 MHz (QPSK) | **LRPT** — foto meteo a colori HD |
| 🛰 **METEOR-M2-4** | 137.900 MHz, a volte 137.100 (QPSK) | **LRPT** — foto meteo a colori HD |
| ~~NOAA-15 / 18 / 19~~ | ~~137.1–137.9 MHz~~ | Dismessi nel 2025, non trasmettono più |

---

## 🔧 Costruire l'antenna passo-passo

L'antenna più semplice ed efficace per la banda 137 MHz (NOAA / METEOR) è una **V-Dipole**. Si fa in mezz'ora con materiali da ferramenta.

### Materiale (costo totale ~10 €)
- 2 bacchette/tondini di **rame o alluminio**, diametro 4–6 mm
- 1 cavo **RG-58** da 3–5 m con un connettore **SMA-maschio** su un lato (per la chiavetta SDR) e l'altro lato spelato
- Una **morsettiera** o **scatola di derivazione** in plastica
- Nastro isolante, viti, un supporto (asta di legno o PVC)

### Tagli (lunghezza critica!)
Per i NOAA a **137.5 MHz** ogni braccio del dipolo deve essere **λ/4 = 54.5 cm**.

```
Lunghezza braccio = 75000 / 137.5 / 2 ≈ 54.5 cm
```
Taglia entrambi i tondini esattamente a **54.5 cm** (puoi limare di 1–2 mm in fase di taratura).

### Assemblaggio

```
        \           /
         \  120°   /
          \       /
           \     /          ← due bracci a "V" con apertura di 120°
            \   /
             \ /
              X             ← punto di alimentazione: qui salda il cavo
             / \
            /   \
           /     \
   anima cavo ───┘
   calza cavo ───┐
                 X (altro braccio)
```

Passi:
1. Fissa i due bracci alla scatoletta con **apertura 120°** (fondamentale: la V-Dipole funziona così, non in linea).
2. **Salda** l'**anima centrale** del cavo coassiale a un braccio e la **calza/schermo** all'altro.
3. Chiudi la scatola con silicone per evitare che entri umidità.
4. Monta la V con il **vertice in basso** e i bracci che salgono "a V rovesciata", **orientata Est-Ovest** (i satelliti polari passano da N a S o viceversa).
5. Posiziona l'antenna **all'aperto** (terrazzo, balcone, tetto), più in alto possibile, lontana da metalli grandi.

### Alternativa: antenna QFH (Quadrifilar Helix)
Migliore qualità (riceve la polarizzazione circolare RHCP dei NOAA), ma più complessa. Cerca i template stampabili di "QFH antenna calculator" online.

---

## 🖥 Software per decodificare le immagini

Una volta che hai antenna + SDR + Find Satellite aperto, ti serve software per **trasformare il segnale audio in immagini**.

### Per ricevere il segnale (tutti i sistemi)
- **SDR++** (multipiattaforma, gratis) → [sdrpp.org](https://www.sdrpp.org)
- **SDR#** (solo Windows, gratis) → [airspy.com](https://airspy.com/download/)
- **Gqrx** (Linux/Mac, gratis)

Configurazione tipica per NOAA APT:
- Modo: **WFM** (Wide FM) oppure **FM** con banda 40 kHz
- Sample rate: 2.4 Msps
- Registra l'audio in **WAV 11025 Hz, mono** durante tutto il passaggio.

### Per decodificare le immagini

| Trasmissione | Software | Note |
|---|---|---|
| **NOAA APT** (B/N + falsi colori) | **WXtoImg** (classico, gratis-restored) o **NOAA-APT** ([noaa-apt.mbernardi.com.ar](https://noaa-apt.mbernardi.com.ar)) | Cross-platform, dai in input il WAV registrato |
| **METEOR LRPT** (colori HD) | **SatDump** ([satdump.org](https://www.satdump.org)) | Decodifica in tempo reale dal SDR, output PNG/JPG |
| **ISS SSTV** (foto astronauti) | **MMSSTV** (Windows) o **Robot36** (Android) | Solo durante eventi SSTV programmati ARISS |

---

## 🎯 Workflow completo di una ricezione

> La versione aggiornata e animata di questa sezione è nella **📘 Guida** dell'app (scheda "Prima ricezione"), con SatDump per i METEOR.

Scenario (storico, con un NOAA — oggi dismesso): domani mattina passa NOAA-19 sopra di te.

1. **Sera prima** — Apri Find Satellite, controlla il **pannello passaggi**. Vedi che NOAA-19 passa alle 09:42 con elevazione massima 67° (ottimo!).
2. **5 minuti prima del passaggio**:
   - Collega SDR e antenna. Punta l'antenna correttamente (V-Dipole = orientamento fisso E-O, va bene così).
   - Apri SDR++ e sintonizzati su **137.100 MHz** in **WFM** con bandwidth ~40 kHz.
   - Apri **Find Satellite** in un'altra finestra: il satellite sta diventando **giallo**.
3. **All'AOS** (Acquisition Of Signal — primo orario nella lista passaggi):
   - Il pallino sulla mappa diventa **verde**. Inizia a sentire un **"tick-tick-tick"** caratteristico (è il segnale APT).
   - **Clicca REC** in SDR++ → registra in WAV 11025 Hz mono.
4. **Durante il passaggio** (~10–15 minuti):
   - Tieni d'occhio l'elevazione: salirà fino al massimo poi ridiscenderà.
   - Non toccare niente. Lascia registrare.
5. **Al LOS** (Loss Of Signal):
   - Il segnale sparisce → stop registrazione.
6. **Decodifica**:
   - Apri WXtoImg → File → Open Audio File → seleziona il WAV.
   - In 30 secondi vedi la tua **foto meteo della Terra** ripresa pochi minuti fa. 🌍

---

## 🐛 Risoluzione problemi

| Sintomo | Causa probabile | Soluzione |
|---|---|---|
| `npm start` dà errore "EADDRINUSE" | Porta 3000 occupata | Cambia `PORT` in `server.js` (es. 3001) |
| La mappa non mostra niente | TLE non scaricati | Guarda la console: se vedi `[TLE] FAIL`, c'è un problema rete/firewall verso celestrak.org |
| I passaggi sembrano sbagliati di ore | Coordinate sbagliate o fuso | Verifica lat/lon nelle Impostazioni; l'app usa UTC internamente, gli orari sono nel fuso locale del browser |
| Ricevo solo rumore bianco | Antenna o frequenza sbagliata | Ricontrolla freq esatta, modo WFM, e che l'antenna sia all'aperto |
| Immagine APT "obliqua" | Sample rate sbagliato | Il WAV **deve** essere a 11025 Hz mono per WXtoImg |
| ISS = green ma niente segnale | Trasmissione spenta | L'ISS trasmette solo a tratti: SSTV solo durante eventi ARISS, voice solo se l'equipaggio attiva la radio |

---

## 📁 Struttura del progetto

```
find-satellite/
├── server.js              # Server locale opzionale (solo file statici)
├── package.json
├── .github/workflows/
│   └── pages.yml          # Pubblicazione su GitHub Pages
├── public/
│   ├── index.html         # Frontend single-page (Leaflet + satellite.js)
│   ├── celestrak.js       # Lista satelliti, download TLE da Celestrak + cache
│   ├── guide.js           # 📘 Guida a schede (antenne animate, software, spesa)
│   ├── pointing.js        # 🎯 Puntamento live (cielo, istruzioni, sensori telefono)
│   └── guide.css          # Stile di guida e puntamento
└── README.md
```

---

## 📜 Licenza & crediti

- Dati orbitali: **[Celestrak](https://celestrak.org)** (CC BY 4.0)
- Mappe: **Esri** (World Dark Gray Canvas)
- Librerie JS: Leaflet, satellite.js (entrambe MIT)

Buona ricezione, e che il prossimo passaggio sia a 80° di elevazione. 🛰📸
