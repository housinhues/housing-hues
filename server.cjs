const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const handler = require('./lib/enquiries.cjs');
const root = process.env.HH_STATIC_ROOT ? path.resolve(__dirname,process.env.HH_STATIC_ROOT) : __dirname;
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml'};
http.createServer(async (req,res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/enquiries') return handler(req,res);
  if (url.pathname === '/api/health') {res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({ok:true}));}
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405);return res.end('Method not allowed');}
  let name;
  try {name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);} catch {res.writeHead(400);return res.end('Bad request');}
  const file = path.resolve(root,'.'+name);
  if (!file.startsWith(root+path.sep) || name.split('/').some(p=>p.startsWith('.')) || /\.(cjs|md|sql|py|ts)$/.test(name) || /^\/(api|lib|tests|scripts)\//.test(name) || ['/package.json','/vercel.json'].includes(name)) {res.writeHead(404);return res.end('Not found');}
  try {
    const stat=fs.statSync(file);if(!stat.isFile()) throw new Error('not-file');
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    if(req.method==='HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  } catch {res.writeHead(404,{'Content-Type':'text/html; charset=utf-8'});res.end(fs.existsSync(path.join(root,'404.html'))?fs.readFileSync(path.join(root,'404.html')):'Not found');}
}).listen(process.env.PORT || 3000, '0.0.0.0',()=>console.log('Housing Hues preview listening on port '+(process.env.PORT||3000)));
