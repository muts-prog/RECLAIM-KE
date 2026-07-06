// ==========================================================================
// dashboard.js — logic for dashboard.html only
// Reads field data from data/timeSeries.js, data/wardData.js, data/regionalData.js
// ==========================================================================

// Global state for this page
let allData = [];
let rawData = [];
let currentData = [];
let activeFilters = { county: 'all', dateRange: 'All time' };
let map = null;
let chartInstances = {};

// generateComprehensiveData: builds rawData from realWardData × realTimeSeries
// so the ward filter dropdown and date filter are populated correctly.
function generateComprehensiveData() {
  const data = [];
  realTimeSeries.forEach(ts => {
    const dateStr = ts.year + '-' + String(ts.month).padStart(2, '0') + '-01';
    realWardData.forEach(w => {
      data.push({
        date: dateStr, year: ts.year, month: ts.month, day: 1,
        county: w.ward, // "county" kept for filter compatibility
        aflatoxin: w.aflatoxin, rainfall: 0, temperature: 0,
      });
    });
  });
  return data;
}

document.addEventListener('DOMContentLoaded', function () {
  allData = generateComprehensiveData();
  rawData = [...allData];

  // Default date range
  const today = new Date();
  document.getElementById('endDate').value = today.toISOString().split('T')[0];
  const startOfYear = new Date(today.getFullYear(), 0, 1);
  document.getElementById('startDate').value = startOfYear.toISOString().split('T')[0];

  populateCountyFilter();
  applyFilters();

  setTimeout(() => {
    refreshDashboard();
  }, 100);
});

// Populate ward/county filter dropdown
function populateCountyFilter() {
  const countyFilter = document.getElementById('countyFilter');
  const counties = [...new Set(rawData.map(d => d.county))].sort();

  countyFilter.innerHTML = '<option value="all">All Wards</option>';
  counties.forEach(county => {
    const option = document.createElement('option');
    option.value = county;
    option.textContent = county;
    countyFilter.appendChild(option);
  });
}

// Apply all filters
function applyFilters() {
  const startDate = new Date(document.getElementById('startDate').value);
  const endDate = new Date(document.getElementById('endDate').value);
  const selectedCounty = document.getElementById('countyFilter').value;

  if (startDate > endDate) {
    alert('Start date must be before end date');
    return;
  }

  const filteredData = rawData.filter(d => {
    const recordDate = new Date(d.date);
    const dateMatch = recordDate >= startDate && recordDate <= endDate;
    const countyMatch = selectedCounty === 'all' || d.county === selectedCounty;
    return dateMatch && countyMatch;
  });

  if (filteredData.length === 0) {
    alert('No data available for the selected filters');
    return;
  }

  activeFilters = {
    county: selectedCounty,
    dateRange: `${startDate.toLocaleDateString()} - ${endDate.toLocaleDateString()}`,
  };

  allData = filteredData;

  showActiveFilter();
  processDataForDisplay();
}

// Reset all filters
function resetFilters() {
  const today = new Date();
  document.getElementById('endDate').value = today.toISOString().split('T')[0];
  const startOfYear = new Date(today.getFullYear(), 0, 1);
  document.getElementById('startDate').value = startOfYear.toISOString().split('T')[0];
  document.getElementById('countyFilter').value = 'all';
  applyFilters();
}

// Show active filter info
function showActiveFilter() {
  const filterInfo = document.getElementById('activeFilterInfo');
  const filterText = document.getElementById('activeFilterText');
  const recordCount = document.getElementById('filteredRecordCount');

  filterInfo.classList.remove('hidden');

  let filterDescription = activeFilters.dateRange;
  if (activeFilters.county !== 'all') {
    filterDescription += ` | Ward: ${activeFilters.county}`;
  }

  filterText.textContent = filterDescription;
  recordCount.textContent = allData.length.toLocaleString();
}

// Process data for display (aggregate by time period)
function processDataForDisplay() {
  const monthlyData = {};

  allData.forEach(row => {
    const key = `${row.year}-${row.month}`;

    if (!monthlyData[key]) {
      monthlyData[key] = {
        year: row.year,
        month: row.month,
        monthName: getMonthName(row.month),
        aflatoxin: [],
        rainfall: [],
        temperature: [],
      };
    }

    monthlyData[key].aflatoxin.push(row.aflatoxin);
    monthlyData[key].rainfall.push(row.rainfall);
    monthlyData[key].temperature.push(row.temperature);
  });

  currentData = Object.values(monthlyData).map(item => ({
    year: item.year,
    month: item.month,
    monthName: item.monthName,
    aflatoxin: average(item.aflatoxin),
    rainfall: average(item.rainfall),
    temperature: average(item.temperature),
    date: `${item.year}-${String(item.month).padStart(2, '0')}-01`,
  })).sort((a, b) => new Date(a.date) - new Date(b.date));
}

// Refresh entire dashboard (charts + map + stat cards)
function refreshDashboard() {
  updateStats();
  destroyAllCharts();
  createAflatoxinTrendChart();
  createRiskPieChart();
  initializeMap();
}

function destroyAllCharts() {
  Object.values(chartInstances).forEach(chart => {
    if (chart) chart.destroy();
  });
  chartInstances = {};
}

// Download filtered data as CSV
function downloadFilteredData() {
  if (currentData.length === 0) {
    alert('No data available to download. Please apply filters first.');
    return;
  }

  let csvContent = 'date,ward,aflatoxin,rainfall,temperature\n';
  currentData.forEach(row => {
    csvContent += `${row.date},${row.county || ''},${row.aflatoxin},${row.rainfall},${row.temperature}\n`;
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);

  link.setAttribute('href', url);
  link.setAttribute('download', `aflatoxin_data_${new Date().toISOString().split('T')[0]}.csv`);
  link.style.visibility = 'hidden';

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Utility functions
function average(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function getMonthName(month) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months[month - 1];
}

function getRiskLevel(aflatoxin) {
  if (aflatoxin <= 10) return 'Low';
  if (aflatoxin <= 30) return 'Medium';
  return 'High';
}

// Stats updates
function updateStats() {
  const ts = realTimeSeries;
  const maxEntry = ts.reduce((mx, d) => (d.aflatoxin > mx.aflatoxin ? d : mx), ts[0]);
  const latest = ts[ts.length - 1];
  const dist = (typeof riskDistribution !== 'undefined') ? riskDistribution : { safe: 92.3 };
  function setEl(id, v) { const e = document.getElementById(id); if (e) e.textContent = v; }
  setEl('peakAflatoxin', maxEntry.aflatoxin.toFixed(1) + ' ppb');
  setEl('peakPeriod', maxEntry.label);
  setEl('currentRiskLevel', getRiskLevel(latest.aflatoxin));
  setEl('currentPeriod', latest.label);
  setEl('safeSamples', dist.safe + '%');
  if (dist.total) setEl('safeSamplesDesc', `Below 10 ppb (${dist.total.toLocaleString()} samples)`);
}

// ── Aflatoxin trend + forecast line chart ────────────────────────────────
function createAflatoxinTrendChart() {
  const ctx = document.getElementById('aflatoxinChart');
  if (!ctx) return;
  if (chartInstances.aflatoxinChart) chartInstances.aflatoxinChart.destroy();

  const obs = realTimeSeries;
  const pred = predTimeSeries;
  const allLabels = [...obs.map(d => d.label), ...pred.map(d => d.label)];
  const obsData = [...obs.map(d => d.aflatoxin), ...new Array(pred.length).fill(null)];
  const predData = [...new Array(obs.length - 1).fill(null),
    obs[obs.length - 1].aflatoxin, ...pred.map(d => d.aflatoxin)];

  chartInstances.aflatoxinChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: allLabels,
      datasets: [
        {
          label: 'Field Measurements (ppb)',
          data: obsData,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16,185,129,0.08)',
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#10b981',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          pointHoverRadius: 8,
          tension: 0.35,
          fill: true, order: 1,
        },
        {
          label: 'EWM + Seasonal Forecast (ppb)',
          data: predData,
          borderColor: '#7c3aed',
          backgroundColor: 'rgba(124,58,237,0.06)',
          borderWidth: 2.5,
          borderDash: [7, 4],
          pointRadius: predData.map(v => (v !== null ? 5 : 0)),
          pointBackgroundColor: '#7c3aed',
          pointBorderColor: '#fff',
          pointBorderWidth: 1.5,
          pointHoverRadius: 8,
          tension: 0.35,
          fill: false, order: 2,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: {
          beginAtZero: true,
          title: { display: true, text: 'Aflatoxin (ppb)', font: { size: 12, weight: '600' }, color: '#374151' },
          grid: { color: 'rgba(0,0,0,0.04)' },
          ticks: { color: '#6b7280', font: { size: 11 } },
        },
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 22, maxRotation: 45, color: '#6b7280', font: { size: 10 } },
        },
      },
      plugins: {
        legend: { display: true, position: 'top', labels: { usePointStyle: true, padding: 16, font: { size: 11 } } },
        tooltip: {
          backgroundColor: 'rgba(15,23,42,0.92)',
          titleColor: '#f8fafc', bodyColor: '#bbf7d0',
          padding: 12, cornerRadius: 8,
          callbacks: {
            label(c) {
              if (c.parsed.y === null) return null;
              const idx = c.dataIndex;
              const isForecast = idx >= obs.length;
              const note = isForecast ? ' (forecast)' : ' — n=' + obs[idx].count + ' samples';
              return ' ' + c.parsed.y.toFixed(2) + ' ppb' + note;
            },
          },
        },
      },
    },
  });
}

// ── Risk distribution doughnut ───────────────────────────────────────────
function createRiskPieChart() {
  const ctx = document.getElementById('riskPieChart');
  if (!ctx) return;
  if (chartInstances.riskPie) chartInstances.riskPie.destroy();

  // riskDistribution comes from data/riskDistribution.js, which
  // analysis/process_data.R regenerates from real uploaded samples.
  const dist = (typeof riskDistribution !== 'undefined')
    ? riskDistribution
    : { safe: 92.3, moderate: 4.8, high: 1.4, critical: 1.5 };

  updateRiskLegend(dist);

  chartInstances.riskPie = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Safe (<10 ppb)', 'Moderate (10–50 ppb)', 'High (50–150 ppb)', 'Critical (>150 ppb)'],
      datasets: [{
        data: [dist.safe, dist.moderate, dist.high, dist.critical],
        backgroundColor: ['rgba(16,185,129,0.82)', 'rgba(251,191,36,0.82)', 'rgba(249,115,22,0.82)', 'rgba(239,68,68,0.82)'],
        borderColor: ['#059669', '#d97706', '#ea580c', '#dc2626'],
        borderWidth: 2, hoverOffset: 8,
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '60%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => ' ' + c.label + ': ' + c.parsed + '% of samples' } },
      },
    },
  });
}

// Keeps the little percentage list under the doughnut chart in sync with
// whatever riskDistribution.js currently holds.
function updateRiskLegend(dist) {
  function setEl(id, v) { const e = document.getElementById(id); if (e) e.textContent = v + '%'; }
  setEl('legendSafePct', dist.safe);
  setEl('legendModeratePct', dist.moderate);
  setEl('legendHighPct', dist.high);
  setEl('legendCriticalPct', dist.critical);
  if (dist.total) {
    const caption = document.getElementById('riskPieCaption');
    if (caption) caption.textContent = `All ${dist.total.toLocaleString()} individual samples by risk tier (Kenya 10 ppb safety threshold).`;
  }
}

// ── Spatial map — CARTO basemap, ward-level log-scaled bubbles ──────────
function initializeMap() {
  const mapEl = document.getElementById('map');
  if (!mapEl) return;

  if (!map) {
    map = L.map('map', { center: [0.5, 37.8], zoom: 6, zoomControl: true, scrollWheelZoom: true });
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/">CARTO</a>',
      subdomains: 'abcd', maxZoom: 18,
    }).addTo(map);
    setTimeout(() => { map.invalidateSize(); }, 200);
  } else {
    setTimeout(() => { map.invalidateSize(); }, 200);
  }

  if (window._wardLayers) window._wardLayers.forEach(l => map.removeLayer(l));
  window._wardLayers = [];

  const maxAfla = Math.max.apply(null, realWardData.map(w => w.aflatoxin));
  const MIN_R = 3500, MAX_R = 65000;

  realWardData.forEach(w => {
    let fill, stroke, tier;
    if (w.aflatoxin <= 10) { fill = '#10b981'; stroke = '#059669'; tier = 'Safe'; }
    else if (w.aflatoxin <= 50) { fill = '#fbbf24'; stroke = '#d97706'; tier = 'Moderate'; }
    else if (w.aflatoxin <= 150) { fill = '#f97316'; stroke = '#ea580c'; tier = 'High'; }
    else { fill = '#ef4444'; stroke = '#dc2626'; tier = 'Critical'; }

    const r = MIN_R + (MAX_R - MIN_R) * (Math.log1p(w.aflatoxin) / Math.log1p(maxAfla));

    const circle = L.circle([w.lat, w.lon], {
      radius: r, color: stroke, weight: 1.5, fillColor: fill, fillOpacity: 0.70,
    });

    const overLimit = w.aflatoxin > 10
      ? '<div style="margin-top:0.4rem;font-size:0.77rem;font-weight:700;color:#dc2626;">&#9888; Exceeds Kenya 10 ppb safety limit</div>'
      : '<div style="margin-top:0.4rem;font-size:0.77rem;font-weight:700;color:#059669;">&#10003; Within safe limit</div>';

    const popup =
      '<div style="font-family:system-ui,sans-serif;min-width:195px;">' +
      '<div style="font-weight:700;font-size:0.94rem;color:#111;padding-bottom:0.4rem;margin-bottom:0.5rem;border-bottom:2.5px solid ' + fill + ';">' + w.ward + '</div>' +
      '<table style="width:100%;font-size:0.82rem;border-collapse:collapse;">' +
      '<tr><td style="color:#6b7280;padding:0.15rem 0;">Aflatoxin</td>' +
      '<td style="text-align:right;font-weight:800;color:' + stroke + ';font-size:1rem;">' + w.aflatoxin.toFixed(2) + '&nbsp;ppb</td></tr>' +
      '<tr><td style="color:#6b7280;padding:0.15rem 0;">Samples (n)</td>' +
      '<td style="text-align:right;font-weight:600;">' + w.n.toLocaleString() + '</td></tr>' +
      '<tr><td style="color:#6b7280;padding:0.15rem 0;">Risk tier</td>' +
      '<td style="text-align:right;"><span style="background:' + fill + '22;border:1.5px solid ' + fill + ';color:' + stroke + ';border-radius:999px;padding:0.1rem 0.6rem;font-size:0.73rem;font-weight:700;">' + tier + '</span></td></tr>' +
      '</table>' + overLimit + '</div>';

    circle.bindPopup(popup, { maxWidth: 260 });
    circle.on('mouseover', function () { this.setStyle({ fillOpacity: 0.92, weight: 2.5 }); this.openPopup(); });
    circle.on('mouseout', function () { this.setStyle({ fillOpacity: 0.70, weight: 1.5 }); });
    circle.addTo(map);
    window._wardLayers.push(circle);
  });

  const safe = realWardData.filter(d => d.aflatoxin <= 10).length;
  const mod = realWardData.filter(d => d.aflatoxin > 10 && d.aflatoxin <= 50).length;
  const high = realWardData.filter(d => d.aflatoxin > 50 && d.aflatoxin <= 150).length;
  const crit = realWardData.filter(d => d.aflatoxin > 150).length;
  function setEl(id, v) { const e = document.getElementById(id); if (e) e.textContent = v; }
  setEl('lowRiskCount', safe);
  setEl('mediumRiskCount', mod);
  setEl('highRiskCount', high);
  setEl('critRiskCount', crit);
}
