// ==========================================================================
// reports.js — logic for reports.html only
// Reads report data from data/reports.js (reports)
// ==========================================================================

let currentReportFilters = { year: 'all', category: 'all' };

function renderReports() {
  const grid = document.getElementById('reportsGrid');
  if (!grid) return;

  const filteredReports = reports.filter(report => {
    const yearMatch = currentReportFilters.year === 'all' || report.year === currentReportFilters.year;
    const categoryMatch = currentReportFilters.category === 'all' || report.category === currentReportFilters.category;
    return yearMatch && categoryMatch;
  });

  grid.innerHTML = filteredReports.map(report => `
        <div class="report-card">
            <span class="report-category">${getCategoryLabel(report.category)}</span>
            <h3 class="report-title">${report.title}</h3>
            <div class="report-meta">
                <span><i class="far fa-calendar"></i> ${report.date}</span>
                <span><i class="far fa-file"></i> ${report.size}</span>
            </div>
            <p class="report-description">${report.description}</p>
            <button class="btn btn-primary" onclick="downloadReport(${report.id})">
                <i class="fas fa-download"></i> Download PDF
            </button>
        </div>
    `).join('');
}

function filterReports() {
  currentReportFilters.year = document.getElementById('reportYearFilter').value;
  currentReportFilters.category = document.getElementById('reportCategoryFilter').value;
  renderReports();
}

function resetReportFilters() {
  document.getElementById('reportYearFilter').value = 'all';
  document.getElementById('reportCategoryFilter').value = 'all';
  currentReportFilters = { year: 'all', category: 'all' };
  renderReports();
}

function getCategoryLabel(category) {
  const labels = {
    technical: 'Technical Report',
    research: 'Research Paper',
    policy: 'Policy Brief',
    quarterly: 'Quarterly Update',
  };
  return labels[category] || category;
}

function downloadReport(reportId) {
  alert(`Report ${reportId} download would start here. In production, this would link to actual PDF files.`);
}

function exportReportsPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.text('Aflatoxin Early Warning System', 14, 15);

  const tableData = reports.map(r => [r.title, r.category, r.year, r.description]);

  doc.autoTable({
    head: [['Title', 'Category', 'Year', 'Description']],
    body: tableData,
    startY: 25,
    styles: { fontSize: 8 },
  });

  doc.save('Aflatoxin_Reports.pdf');
}

document.addEventListener('DOMContentLoaded', renderReports);
