// Menyalin client ke folder dist/ untuk hosting statis (GitHub Pages, Netlify, dll).
// Hosting statis hanya mendukung mode SOLO; multiplayer butuh `node server.js`.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
fs.cpSync(path.join(root, 'shared'), path.join(dist, 'shared'), { recursive: true });
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log('Selesai: dist/ siap di-deploy (mode solo).');
