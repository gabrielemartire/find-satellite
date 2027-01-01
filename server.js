// Server locale opzionale: serve solo i file statici di public/.
// Tutta la logica (dati orbitali da Celestrak) gira nel browser,
// quindi lo stesso contenuto di public/ è pubblicabile su GitHub Pages.
const express = require('express');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(express.static(path.join(__dirname, 'public')));

app.listen(PORT, () => {
  console.log(`\n🛰  Find Satellite → http://localhost:${PORT}\n`);
});
