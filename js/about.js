// ==========================================================================
// about.js — logic for about.html only
// Reads team data from data/team.js (researchers, mscStudents)
// ==========================================================================

function renderResearchers() {
  const allStudents = [
    ...researchers.map(r => ({ ...r, degree: 'PhD' })),
    ...mscStudents.map(s => ({ ...s, degree: 'MSc' })),
  ];

  const grid = document.getElementById('allStudentsGrid');
  if (!grid) return;

  grid.innerHTML = allStudents.map(student => {
    const badgeColor = student.degree === 'PhD' ? '#10b981' : '#3b82f6';
    const badgeBg = student.degree === 'PhD' ? '#dcfce7' : '#dbeafe';

    return `
        <div class="researcher-card" style="position: relative;">
            <div style="position: absolute; top: 1rem; right: 1rem; background: ${badgeBg}; color: ${badgeColor}; padding: 0.25rem 0.75rem; border-radius: 1rem; font-size: 0.75rem; font-weight: 700; border: 2px solid ${badgeColor};">
                ${student.degree}
            </div>
            <img src="${student.image}" alt="${student.name}" class="researcher-image" onerror="this.src='https://via.placeholder.com/120'">
            <h3 class="researcher-name">${student.name}</h3>
            <p class="researcher-university">${student.university}</p>
            <p class="researcher-research">${student.research}</p>
        </div>
    `;
  }).join('');
}

document.addEventListener('DOMContentLoaded', renderResearchers);
