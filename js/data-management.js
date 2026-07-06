// ==========================================================================
// data-management.js — logic for data.html only
// NOTE: This is a demo-grade client-side login gate (username/password are
// checked in the browser), matching the behaviour of the original single
// page app. It is NOT secure and should not be relied on to protect
// sensitive data — a real deployment needs a server-side login.
// ==========================================================================

let uploadedData = [];
let isAuthenticated = false;

document.addEventListener('DOMContentLoaded', function () {
  updateDataManagementStats();
});

// Authentication
function handleLogin(event) {
  event.preventDefault();
  const username = document.getElementById('username').value;
  const password = document.getElementById('password').value;

  if (username === 'admin' && password === 'admin123') {
    isAuthenticated = true;
    document.getElementById('loginForm').classList.add('hidden');
    document.getElementById('dataManagement').classList.remove('hidden');
    ensureLogoutButton();
    updateDataManagementStats();
  } else {
    alert('Invalid credentials. Please Contact: Kelvin Mutua <murungimutua@gmail.com>');
  }
}

function handleLogout() {
  isAuthenticated = false;
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('dataManagement').classList.add('hidden');
  document.getElementById('username').value = '';
  document.getElementById('password').value = '';
}

// Adds a small logout button to the top of the Data Management card the
// first time a user logs in (keeps data.html markup simpler).
function ensureLogoutButton() {
  if (document.getElementById('logoutBtn')) return;
  const card = document.querySelector('#dataManagement .card');
  if (!card) return;
  const btn = document.createElement('button');
  btn.id = 'logoutBtn';
  btn.className = 'btn btn-outline';
  btn.style.float = 'right';
  btn.innerHTML = '<i class="fas fa-sign-out-alt"></i> Logout';
  btn.onclick = handleLogout;
  card.prepend(btn);
}

// File upload handling — validates the CSV locally, then publishes it to
// the GitHub repo. That commit is what triggers the R analysis workflow
// (.github/workflows/process-data.yml), which regenerates the dashboard
// data and pushes it back — GitHub Pages then redeploys automatically.
function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const repo = document.getElementById('githubRepo').value.trim();
  const token = document.getElementById('githubToken').value.trim();

  if (!repo || !repo.includes('/')) {
    alert('Enter the repository as "owner/name" (e.g. reclaim-ke/dashboard) before uploading.');
    return;
  }
  if (!token) {
    alert('Enter a GitHub Personal Access Token before uploading (see instructions above).');
    return;
  }

  const reader = new FileReader();
  reader.onload = async function (e) {
    const text = e.target.result;
    const data = parseCSV(text);

    if (!data || data.length === 0) {
      alert('No valid rows were found in that file. Please check the CSV format and try again.');
      return;
    }

    uploadedData = data;
    showUploadStatus('Publishing to GitHub…', 'info');

    try {
      const path = buildUploadPath(file.name);
      await commitFileToGitHub({ repo, token, path, content: text, message: `Add surveillance upload: ${file.name}` });

      const allColumns = Object.keys(data[0]);
      const requiredColumns = ['date', 'county', 'aflatoxin', 'rainfall', 'temperature', 'year', 'month', 'day'];
      const additionalColumns = allColumns.filter(col => !requiredColumns.includes(col));

      let successMessage = `<p><strong>Published to GitHub:</strong> ${path}</p>
                <p style="font-size: 0.875rem; margin-top: 0.5rem;">
                <strong>${data.length.toLocaleString()} records</strong> committed successfully.</p>
                <p style="font-size: 0.875rem; margin-top: 0.5rem; color: #059669;">
                <i class="fas fa-cogs"></i> The R analysis workflow is now running automatically — check the
                <a href="https://github.com/${repo}/actions" target="_blank" style="color:#059669;font-weight:600;">Actions tab</a>
                for progress. The Dashboard will show the updated figures once it finishes (usually under a minute).</p>`;

      if (additionalColumns.length > 0) {
        successMessage += `<p style="font-size: 0.875rem; margin-top: 0.5rem; color: #059669;">
                <i class="fas fa-plus-circle"></i> <strong>Additional columns detected (ignored by the analysis):</strong> ${additionalColumns.join(', ')}</p>`;
      }

      showUploadStatus(successMessage, 'success');
      updateDataManagementStats();
    } catch (err) {
      console.error(err);
      showUploadStatus(`<p><strong>Upload failed:</strong> ${err.message}</p>
                <p style="font-size:0.85rem;margin-top:0.4rem;">Double-check the repository name and that your token
                has "Contents: Read and write" access to it.</p>`, 'error');
    }
  };
  reader.readAsText(file);
}

function buildUploadPath(filename) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `data-uploads/${stamp}_${safeName}`;
}

function showUploadStatus(html, kind) {
  const box = document.getElementById('uploadSuccess');
  box.classList.remove('hidden');
  box.classList.remove('alert-success', 'alert-warning');
  box.classList.add(kind === 'error' ? 'alert-warning' : 'alert-success');
  box.innerHTML = html;
}

// Commits a text file to a GitHub repo using the Contents API.
// https://docs.github.com/en/rest/repos/contents
async function commitFileToGitHub({ repo, token, path, content, message }) {
  const url = `https://api.github.com/repos/${repo}/contents/${path}`;
  const body = {
    message,
    content: btoa(unescape(encodeURIComponent(content))), // base64-encode UTF-8 text
  };

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `GitHub API returned ${res.status}`);
  }

  return res.json();
}

function parseCSV(text) {
  const lines = text.trim().split('\n');
  if (lines.length < 2) {
    alert('The CSV file must include a header row and at least one data row.');
    return [];
  }

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const data = [];

  // Required columns must be the first 5 columns in this exact order
  const requiredColumns = ['date', 'county', 'aflatoxin', 'rainfall', 'temperature'];

  for (let i = 0; i < requiredColumns.length; i++) {
    if (!headers[i] || headers[i] !== requiredColumns[i]) {
      alert(`Error: Column ${i + 1} must be "${requiredColumns[i]}" but found "${headers[i] || 'missing'}".

Required column order (first 5 columns):
1. date
2. county
3. aflatoxin
4. rainfall
5. temperature

Additional columns are allowed after these required columns.`);
      return [];
    }
  }

  const additionalColumns = headers.slice(5);
  if (additionalColumns.length > 0) {
    console.log(`Found ${additionalColumns.length} additional columns:`, additionalColumns);
  }

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim());
    if (values.length >= requiredColumns.length) {
      const row = {};
      headers.forEach((header, index) => {
        row[header] = values[index];
      });

      const date = new Date(row.date);
      row.year = date.getFullYear();
      row.month = date.getMonth() + 1;
      row.day = date.getDate();

      row.aflatoxin = parseFloat(row.aflatoxin);
      row.rainfall = parseFloat(row.rainfall);
      row.temperature = parseFloat(row.temperature);

      data.push(row);
    }
  }

  return data;
}

function updateDataManagementStats() {
  const totalRecords = uploadedData.length;
  const uniqueCounties = uploadedData.length > 0
    ? new Set(uploadedData.map(d => d.county)).size
    : 0;

  document.getElementById('totalRecords').textContent = totalRecords.toLocaleString();
  document.getElementById('countiesCount').textContent = uniqueCounties;

  if (uploadedData.length > 0) {
    const now = new Date();
    document.getElementById('lastUpdateTime').textContent = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('lastUpdateDate').textContent = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } else {
    document.getElementById('lastUpdateTime').textContent = '--';
    document.getElementById('lastUpdateDate').textContent = 'Never';
  }
}
