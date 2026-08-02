const subdomainRouter = require('./subdomain-router');

class PageGenerator {
  constructor() {
    this.router = subdomainRouter;
  }

  generateBreadcrumbHTML(breadcrumbs) {
    if (!breadcrumbs || breadcrumbs.length === 0) return '';

    let html = '<div class="breadcrumb">';
    
    breadcrumbs.forEach((crumb, index) => {
      const isLast = index === breadcrumbs.length - 1;
      
      if (!isLast) {
        const href = crumb.isRoot ? '/' : `/${crumb.path}`;
        html += `<a href="${href}">${crumb.name}</a>`;
        html += '<span>›</span>';
      } else {
        html += `<span class="current">${crumb.name}</span>`;
      }
    });

    html += '</div>';
    return html;
  }

  generateChildLinksHTML(children, rootDomain) {
    if (!children || children.length === 0) {
      return '<p class="no-children">Bu domain altında başka subdomain bulunmuyor.</p>';
    }

    let html = '<div class="subdomain-grid">';

    children.forEach(child => {
      const icon = this.getIconForSubdomain(child.name);
      html += `
        <a href="/${child.path}" class="subdomain-card">
          <span class="icon">${icon}</span>
          <div class="info">
            <div class="name">${this.formatName(child.name)}</div>
            <div class="path">${child.fullDomain}</div>
            ${child.hasChildren ? `<div class="child-count">${child.childCount} alt domain</div>` : ''}
          </div>
          <span class="arrow">→</span>
        </a>
      `;
    });

    html += '</div>';
    return html;
  }

  getIconForSubdomain(name) {
    const icons = {
      'api': '🔌', 'v1': '1️⃣', 'v2': '2️⃣', 'v3': '3️⃣',
      'dev': '🛠️', 'staging': '🧪', 'beta': '🐛', 'prod': '🚀',
      'test': '🧪', 'unit': '🔬', 'integration': '🔗', 'sandbox': '🏖️',
      'mail': '📧', 'vpn': '🔒', 'monitor': '📊', 'git': '📦', 'db': '💾',
      'aws': '☁️', 'azure': '☁️', 'kubernetes': '☸️', 'k8s': '☸️',
      'python': '🐍', 'javascript': '📜', 'js': '📜', 'go': '🐹', 'rust': '🦀',
      'mobile': '📱', 'web': '🌐', 'desktop': '🖥️',
      'admin': '⚙️', 'management': '📋', 'dashboard': '📊',
      'auth': '🔑', 'login': '🔐', 'register': '📝',
      'docs': '📚', 'documentation': '📚', 'help': '❓',
      'api': '🔌', 'rest': '🔗', 'graphql': '◈',
      'prod': '🚀', 'production': '🚀', 'production': '🚀',
      'soc': '🛡️', 'pentest': '🔍', 'security': '🛡️',
      'hr': '👥', 'insan-kaynaklari': '👥', 'human-resources': '👥',
      'sales': '💰', 'pazarlama': '📢', 'marketing': '📢',
      'finance': '💵', 'muhasebe': '💵', 'accounting': '💵',
      'default': '📁'
    };

    return icons[name.toLowerCase()] || icons['default'];
  }

  formatName(name) {
    return name
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  generateMetaTags(subdomain) {
    const title = subdomain.isRoot 
      ? 'Domain+ - Ana Sayfa' 
      : `${this.formatName(subdomain.pathArray[subdomain.pathArray.length - 1])} | Domain+`;
    
    const description = subdomain.isRoot
      ? 'Hibrit Ağ Yönetim ve Proxy Sistemi'
      : `${subdomain.fullPath}.${subdomain.rootDomain} - ${subdomain.node.owner || 'Yönetim'}`;

    return { title, description };
  }

  generatePageHTML(subdomain) {
    const { title, description } = this.generateMetaTags(subdomain);
    const breadcrumbHTML = this.generateBreadcrumbHTML(subdomain.breadcrumbs);
    const childrenHTML = this.generateChildLinksHTML(subdomain.children, subdomain.rootDomain);

    const pageName = subdomain.isRoot 
      ? 'Ana Panel' 
      : this.formatName(subdomain.pathArray[subdomain.pathArray.length - 1]);
    
    const domainBadge = subdomain.isRoot
      ? subdomain.rootDomain
      : `${subdomain.fullPath}.${subdomain.rootDomain}`;

    const headerIcon = subdomain.isRoot ? '🌐' : this.getIconForSubdomain(subdomain.pathArray[subdomain.pathArray.length - 1]);

    const depthIndicator = subdomain.isRoot 
      ? '' 
      : `<div class="depth-badge">Seviye ${subdomain.depth} / 6</div>`;

    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="stylesheet" href="/static/style.css">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;700&family=Outfit:wght@300;500;700&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg-dark: #0a0a0f;
      --bg-card: #12121a;
      --bg-card-hover: #1a1a25;
      --accent-cyan: #00f5ff;
      --accent-purple: #a855f7;
      --accent-green: #10b981;
      --accent-orange: #f97316;
      --text-primary: #f0f0f5;
      --text-secondary: #8888a0;
      --border-color: #2a2a3a;
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    body {
      font-family: 'Outfit', sans-serif;
      background: var(--bg-dark);
      color: var(--text-primary);
      min-height: 100vh;
      overflow-x: hidden;
    }

    body::before {
      content: '';
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: 
        radial-gradient(ellipse at 20% 20%, rgba(0, 245, 255, 0.08) 0%, transparent 50%),
        radial-gradient(ellipse at 80% 80%, rgba(168, 85, 247, 0.08) 0%, transparent 50%);
      pointer-events: none;
      z-index: -1;
    }

    .container { max-width: 1200px; margin: 0 auto; padding: 40px 20px; }

    .breadcrumb {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 40px;
      font-size: 0.9rem;
      color: var(--text-secondary);
    }

    .breadcrumb a {
      color: var(--accent-cyan);
      text-decoration: none;
      transition: color 0.3s;
    }

    .breadcrumb a:hover { color: var(--accent-purple); }
    .breadcrumb span { color: var(--accent-purple); }
    .breadcrumb .current { color: var(--text-primary); font-weight: 500; }

    .header {
      text-align: center;
      margin-bottom: 50px;
    }

    .header-icon { font-size: 4rem; margin-bottom: 15px; }
    
    .header h1 {
      font-size: 2.5rem;
      font-weight: 700;
      background: linear-gradient(135deg, var(--accent-cyan), var(--accent-purple));
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      margin-bottom: 10px;
    }

    .header p { color: var(--text-secondary); font-size: 1.1rem; margin-bottom: 15px; }

    .domain-badge {
      display: inline-block;
      background: var(--bg-card);
      border: 1px solid var(--accent-purple);
      padding: 8px 16px;
      border-radius: 20px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.9rem;
      color: var(--accent-purple);
    }

    .depth-badge {
      display: inline-block;
      background: rgba(0, 245, 255, 0.1);
      border: 1px solid rgba(0, 245, 255, 0.3);
      color: var(--accent-cyan);
      padding: 4px 12px;
      border-radius: 12px;
      font-size: 0.8rem;
      margin-left: 10px;
    }

    .info-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 40px;
    }

    .info-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 12px;
      padding: 20px;
      text-align: center;
    }

    .info-card .label { color: var(--text-secondary); font-size: 0.85rem; margin-bottom: 8px; }
    .info-card .value { font-size: 1.5rem; font-weight: 700; color: var(--accent-cyan); }

    .subdomains { margin-bottom: 40px; }

    .subdomains h2 {
      font-size: 1.5rem;
      margin-bottom: 20px;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .subdomains h2 span { color: var(--accent-cyan); }

    .subdomain-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 16px;
    }

    .subdomain-card {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 16px 20px;
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 12px;
      text-decoration: none;
      color: var(--text-primary);
      transition: all 0.3s;
    }

    .subdomain-card:hover {
      background: var(--bg-card-hover);
      border-color: var(--accent-purple);
      transform: translateX(5px);
      box-shadow: 0 10px 30px rgba(168, 85, 247, 0.2);
    }

    .subdomain-card .icon { font-size: 1.5rem; }

    .subdomain-card .info { flex: 1; }
    .subdomain-card .name { font-weight: 500; margin-bottom: 4px; }
    .subdomain-card .path { font-size: 0.8rem; color: var(--text-secondary); }
    .subdomain-card .child-count { 
      font-size: 0.75rem; 
      color: var(--accent-orange); 
      margin-top: 4px;
    }

    .subdomain-card .arrow { 
      color: var(--accent-cyan); 
      opacity: 0; 
      transition: opacity 0.3s;
    }
    .subdomain-card:hover .arrow { opacity: 1; }

    .no-children {
      text-align: center;
      padding: 40px;
      color: var(--text-secondary);
      background: var(--bg-card);
      border-radius: 12px;
      border: 1px dashed var(--border-color);
    }

    .back-link {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      margin-top: 20px;
      padding: 12px 24px;
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 8px;
      color: var(--text-secondary);
      text-decoration: none;
      transition: all 0.3s;
    }

    .back-link:hover {
      border-color: var(--accent-cyan);
      color: var(--accent-cyan);
    }

    footer {
      text-align: center;
      padding: 40px 0;
      color: var(--text-secondary);
      font-size: 0.9rem;
    }

    footer a { color: var(--accent-cyan); text-decoration: none; }

    @media (max-width: 768px) {
      .header h1 { font-size: 2rem; }
      .subdomain-grid { grid-template-columns: 1fr; }
      .info-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="container">
    ${breadcrumbHTML}

    <div class="header">
      <div class="header-icon">${headerIcon}</div>
      <h1>${pageName}</h1>
      <p>${description}</p>
      <div class="domain-badge">${domainBadge}</div>
      ${depthIndicator}
    </div>

    ${!subdomain.isRoot ? `
    <div class="info-grid">
      <div class="info-card">
        <div class="label">Owner</div>
        <div class="value">${subdomain.node.owner || 'root'}</div>
      </div>
      <div class="info-card">
        <div class="label">İzinli Portlar</div>
        <div class="value">${subdomain.node.allowed_ports?.join(', ') || '8080'}</div>
      </div>
      <div class="info-card">
        <div class="label">Alt Domain Sayısı</div>
        <div class="value">${subdomain.children.length}</div>
      </div>
      <div class="info-card">
        <div class="label">Maksimum Derinlik</div>
        <div class="value">6</div>
      </div>
    </div>
    ` : ''}

    <div class="subdomains">
      <h2><span>▸</span> Alt Domainler</h2>
      ${childrenHTML}
    </div>

    <a href="${subdomain.breadcrumbs.length > 1 ? '/' + subdomain.breadcrumbs[subdomain.breadcrumbs.length - 2].path : '/'}" class="back-link">
      ← ${subdomain.breadcrumbs.length > 1 ? 'Üst Düzeye Dön' : 'Ana Sayfaya Dön'}
    </a>

    <footer>
      <p>Domain+ © 2026 | v26.2.0 | <a href="/api/domains/stats">API Stats</a></p>
    </footer>
  </div>
</body>
</html>`;
  }

  handleSubdomainRequest(req, res) {
    if (!req.subdomain) {
      return res.status(404).json({ 
        success: false, 
        error: 'Subdomain not found',
        hint: 'Use /api/domains/create to register a new subdomain'
      });
    }

    const html = this.generatePageHTML(req.subdomain);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  }
}

const pageGenerator = new PageGenerator();
module.exports = pageGenerator;
module.exports.default = pageGenerator;
