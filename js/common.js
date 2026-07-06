// ==========================================================================
// common.js
// Injects the shared header, navigation bar, and footer into every page.
// Edit THIS file (or the HTML strings below) to change the header/nav/footer
// site-wide — you never need to touch the individual page files for that.
// ==========================================================================

(function () {
  const HEADER_HTML = `
    <header>
        <div class="container">
            <div class="header-content">
                <div class="logo-section">
                    <div class="logo-icon">
                        <img src="assets/logo.jpg" alt="RECLAIM-KE Logo" style="height: 60px; width: auto;">
                    </div>
                    <div>
                        <h1>Kenya Aflatoxin Early Warning System</h1>
                        <p class="header-subtitle">Climate-Resilient Farm-to-Flush Surveillance Platform</p>
                    </div>
                </div>
            </div>
        </div>
    </header>`;

  // Each entry: [tab key used for the active-state check, label, icon, target page]
  const NAV_ITEMS = [
    ['home', 'Home', 'fa-home', 'index.html'],
    ['dashboard', 'Dashboard', 'fa-chart-line', 'dashboard.html'],
    ['about', 'About Project', 'fa-info-circle', 'about.html'],
    ['reports', 'Reports & Publications', 'fa-file-alt', 'reports.html'],
    ['news', 'Newsfeed', 'fa-rss', 'news.html'],
    ['data', 'Data Management', 'fa-lock', 'data.html'],
  ];

  function buildNav(activePage) {
    const buttons = NAV_ITEMS.map(([key, label, icon, href]) => {
      const active = key === activePage ? ' active' : '';
      return `
                <a class="nav-btn${active}" href="${href}">
                    <i class="fas ${icon}"></i> ${label}
                </a>`;
    }).join('');

    return `
    <nav>
        <div class="container">
            <div class="nav-container">${buttons}
            </div>
        </div>
    </nav>`;
  }

  const FOOTER_HTML = `
    <footer>
        <div class="container">
            <p>Aflatoxin Early Warning System | Climate-Resilient Farm-to-Flush Surveillance | Kenya</p>
            <p class="footer-subtitle">
                A Collaborative Research Initiative | University of Nairobi & Technical University of Denmark
            </p>
            <p class="footer-subtitle" style="margin-top: 0.5rem;">
                <a href="https://um.dk/en/danida" target="_blank" style="color: #9ca3af; text-decoration: none;">
                    <i class="fas fa-link"></i> DANIDA
                </a> |
                <a href="https://www.uonbi.ac.ke" target="_blank" style="color: #9ca3af; text-decoration: none;">
                    <i class="fas fa-link"></i> University of Nairobi
                </a> |
                <a href="https://www.dtu.dk" target="_blank" style="color: #9ca3af; text-decoration: none;">
                    <i class="fas fa-link"></i> Technical University of Denmark
                </a> |
                <a href="https://www.chuka.ac.ke" target="_blank" style="color: #9ca3af; text-decoration: none;">
                    <i class="fas fa-link"></i> Chuka University
                </a>
            </p>
        </div>
    </footer>`;

  function injectLayout() {
    const activePage = document.body.getAttribute('data-page') || '';
    const headerMount = document.getElementById('site-header');
    const navMount = document.getElementById('site-nav');
    const footerMount = document.getElementById('site-footer');

    if (headerMount) headerMount.innerHTML = HEADER_HTML;
    if (navMount) navMount.innerHTML = buildNav(activePage);
    if (footerMount) footerMount.innerHTML = FOOTER_HTML;
  }

  document.addEventListener('DOMContentLoaded', injectLayout);
})();
