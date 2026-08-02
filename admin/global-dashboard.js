const http = require('http');
const { GlobalRegistry } = require('../core/global-registry');

http.createServer(async (req, res) => {
  if (req.url === '/dashboard') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`
      <h1>🌐 DOMAIN+ v26.0 GLOBAL DASHBOARD</h1>
      <pre>Active Nodes: ${await GlobalRegistry.count()}</pre>
    `);
  } else if (req.url === '/health') {
    res.end('OK');
  }
}).listen(3000, () => {
  console.log('🖥️  Dashboard: http://localhost:3000/dashboard');
});