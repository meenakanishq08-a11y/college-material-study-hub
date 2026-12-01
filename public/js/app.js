const state = {
  token: localStorage.getItem('studyhub_token') || null,
  user: null,
  departments: [],
  subjects: [],
  materials: [],
  activeView: 'dashboard',
  authMode: 'student-login',
  browse: {
    department: 'CSE',
    semester: 5,
    subjectId: null,
    type: 'ALL'
  },
  previewMaterial: null
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function typeBadgeClass(type) {
  switch (type) {
    case 'Notes': return 'badge-notes';
    case 'PYQ': return 'badge-pyq';
    case 'Assignment': return 'badge-assignment';
    case 'Important Questions': return 'badge-imp';
    case 'Lab Manual': return 'badge-lab';
    default: return 'badge-subject';
  }
}

let toastTimer = null;
function showToast(message, kind = 'info') {
  const el = $('toast');
  el.textContent = message;
  el.className = `toast ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 3200);
}

async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

/* ==================== VIEW NAVIGATION ==================== */
function switchView(viewName) {
  if (viewName === 'admin' && state.user?.role !== 'admin') {
    showToast('Admin access required. Please sign in as Admin.', 'error');
    openAuthModal('admin-login');
    return;
  }

  state.activeView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const target = $(`view-${viewName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });

  if (viewName === 'dashboard') loadDashboard();
  if (viewName === 'browse') renderBrowseView();
  if (viewName === 'materials') loadAllMaterials();
  if (viewName === 'bookmarks') loadBookmarksView();
  if (viewName === 'admin') loadAdminView();
}

/* ==================== AUTHENTICATION ==================== */
function renderAuthHeader() {
  const area = $('authArea');
  const adminBtn = $('adminNavBtn');
  const heroLoginBtn = $('heroLoginBtn');

  if (state.user) {
    const initials = state.user.name
      .split(/\s+/)
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    const roleLabel = state.user.role === 'admin'
      ? 'Admin / Faculty'
      : `${state.user.department_code} • Sem ${state.user.semester}`;

    area.innerHTML = `
      <div class="user-chip">
        <div class="user-avatar">${escapeHtml(initials)}</div>
        <div class="user-meta">
          <span class="user-name">${escapeHtml(state.user.name)}</span>
          <span class="user-role">${escapeHtml(roleLabel)}</span>
        </div>
      </div>
      <button class="btn btn-outline btn-sm" id="logoutBtn">Logout</button>
    `;
    $('logoutBtn').addEventListener('click', logout);
    adminBtn.classList.toggle('hidden', state.user.role !== 'admin');
    if (heroLoginBtn) heroLoginBtn.classList.add('hidden');
  } else {
    area.innerHTML = `<button class="btn btn-outline btn-sm" id="openAuthBtn">Student / Admin Login</button>`;
    $('openAuthBtn').addEventListener('click', () => openAuthModal('student-login'));
    adminBtn.classList.add('hidden');
    if (heroLoginBtn) heroLoginBtn.classList.remove('hidden');
  }
}

function openAuthModal(mode = 'student-login') {
  state.authMode = mode;
  updateAuthModalUI();
  $('authError').classList.add('hidden');
  $('authModal').classList.remove('hidden');
}

function closeModal(id) {
  $(id).classList.add('hidden');
  if (id === 'previewModal') {
    $('previewFrame').src = 'about:blank';
  }
}

function updateAuthModalUI() {
  document.querySelectorAll('.auth-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.authMode === state.authMode);
  });

  const isRegister = state.authMode === 'student-register';
  const isAdmin = state.authMode === 'admin-login';
  $('registerFields').classList.toggle('hidden', !isRegister);
  $('authName').required = isRegister;

  if (isRegister) {
    $('authSubmitBtn').textContent = 'Create Student Account';
    $('authEmail').placeholder = 'yourname@bist.edu.in';
  } else if (isAdmin) {
    $('authSubmitBtn').textContent = 'Sign In as Admin';
    $('authEmail').placeholder = 'admin@bist.edu.in';
  } else {
    $('authSubmitBtn').textContent = 'Student Sign In';
    $('authEmail').placeholder = 'manas@bist.edu.in';
  }
}

function logout() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('studyhub_token');
  renderAuthHeader();
  showToast('Logged out successfully.');
  if (state.activeView === 'admin') {
    switchView('dashboard');
  } else {
    switchView(state.activeView);
  }
}

async function restoreSession() {
  if (!state.token) {
    renderAuthHeader();
    return;
  }
  try {
    const data = await apiFetch('/api/auth/me');
    state.user = data.user;
    if (state.user.department_code) state.browse.department = state.user.department_code;
    if (state.user.semester) state.browse.semester = state.user.semester;
  } catch {
    state.token = null;
    state.user = null;
    localStorage.removeItem('studyhub_token');
  }
  renderAuthHeader();
}

/* ==================== CATALOG DATA ==================== */
async function loadCatalog() {
  const [deptRes, subRes] = await Promise.all([
    apiFetch('/api/departments'),
    apiFetch('/api/subjects')
  ]);
  state.departments = deptRes.departments || [];
  state.subjects = subRes.subjects || [];
  populateDeptSelects();
}

function populateDeptSelects() {
  const deptSelectIds = ['filterDept', 'upDept', 'subDept', 'editDept', 'authDept'];
  for (const id of deptSelectIds) {
    const el = $(id);
    if (!el) continue;
    const isFilter = id === 'filterDept';
    const current = el.value;
    el.innerHTML = isFilter ? '<option value="ALL">All Departments</option>' : '';
    for (const d of state.departments) {
      const opt = document.createElement('option');
      opt.value = d.code;
      opt.textContent = isFilter ? `${d.code} — ${d.name}` : `${d.code} (${d.name})`;
      el.appendChild(opt);
    }
    if (current && [...el.options].some((o) => o.value === current)) {
      el.value = current;
    }
  }
  populateSubjectDropdown('filterDept', 'filterSem', 'filterSubject', true);
  populateSubjectDropdown('upDept', 'upSem', 'upSubject', false);
  populateSubjectDropdown('editDept', 'editSem', 'editSubject', false);
}

function populateSubjectDropdown(deptElId, semElId, subElId, includeAll) {
  const dept = $(deptElId)?.value;
  const sem = $(semElId)?.value;
  const subEl = $(subElId);
  if (!subEl) return;

  const filtered = state.subjects.filter((s) => {
    const matchDept = !dept || dept === 'ALL' || s.department_code === dept;
    const matchSem = !sem || sem === 'ALL' || s.semester === Number(sem);
    return matchDept && matchSem;
  });

  const prev = subEl.value;
  subEl.innerHTML = includeAll ? '<option value="ALL">All Subjects</option>' : '';
  if (!filtered.length && !includeAll) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'No subjects in this Dept/Sem — Add one on the right';
    subEl.appendChild(opt);
    return;
  }

  for (const s of filtered) {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.code} — ${s.name}`;
    subEl.appendChild(opt);
  }
  if (prev && [...subEl.options].some((o) => o.value === prev)) {
    subEl.value = prev;
  }
}

/* ==================== MATERIAL CARD COMPONENT ==================== */
function renderMaterialsGrid(container, list, emptyTitle = 'No study materials found', emptyBody = 'Try adjusting your search or filter criteria.') {
  if (!list.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>${escapeHtml(emptyTitle)}</h3>
        <p>${escapeHtml(emptyBody)}</p>
      </div>
    `;
    return;
  }

  container.innerHTML = list.map((m) => `
    <article class="material-card" data-id="${m.id}">
      <div>
        <div class="mat-top">
          <div class="mat-badges">
            <span class="badge ${typeBadgeClass(m.material_type)}">${escapeHtml(m.material_type)}</span>
            <span class="badge badge-subject">${escapeHtml(m.subject_code)} • Sem ${m.semester}</span>
          </div>
          <button
            class="bookmark-btn ${m.is_bookmarked ? 'active' : ''}"
            data-action="bookmark"
            data-id="${m.id}"
            title="${m.is_bookmarked ? 'Remove Bookmark' : 'Bookmark Material'}"
            aria-label="Bookmark"
          >${m.is_bookmarked ? '★' : '☆'}</button>
        </div>
        <h3 class="mat-title" style="margin-top:10px;">${escapeHtml(m.title)}</h3>
        <p class="mat-desc" style="margin-top:6px;">${escapeHtml(m.description || `${m.subject_name} (${m.unit || 'All Units'})`)}</p>
      </div>

      <div>
        <div class="mat-meta">
          <span><strong>Dept:</strong> ${escapeHtml(m.department_code)}</span>
          <span><strong>Unit:</strong> ${escapeHtml(m.unit || 'All')}</span>
          <span><strong>Size:</strong> ${formatBytes(m.file_size)}</span>
          <span><strong>Downloads:</strong> ${m.downloads}</span>
        </div>
        <div class="mat-actions" style="margin-top:12px;">
          <button class="btn btn-outline btn-sm" data-action="preview" data-id="${m.id}">Preview PDF</button>
          <button class="btn btn-primary btn-sm" data-action="download" data-id="${m.id}">Download</button>
        </div>
      </div>
    </article>
  `).join('');

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(btn.dataset.id);
      const action = btn.dataset.action;
      if (action === 'preview') openPreviewModal(id);
      if (action === 'download') triggerDownload(id);
      if (action === 'bookmark') toggleBookmark(id, btn);
    });
  });
}

async function toggleBookmark(materialId, btnEl) {
  if (!state.user) {
    showToast('Please sign in to bookmark study materials.', 'info');
    openAuthModal('student-login');
    return;
  }
  try {
    const res = await apiFetch(`/api/materials/${materialId}/bookmark`, { method: 'POST' });
    if (btnEl) {
      btnEl.classList.toggle('active', res.bookmarked);
      btnEl.textContent = res.bookmarked ? '★' : '☆';
    }
    if (state.previewMaterial && state.previewMaterial.id === materialId) {
      state.previewMaterial.is_bookmarked = res.bookmarked;
      $('previewBookmarkBtn').textContent = res.bookmarked ? '★ Bookmarked' : '☆ Bookmark';
    }
    showToast(res.bookmarked ? 'Added to your bookmarks.' : 'Removed from bookmarks.', 'success');
    if (state.activeView === 'bookmarks') loadBookmarksView();
    if (state.activeView === 'dashboard') loadDashboardStatsOnly();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function openPreviewModal(materialId) {
  try {
    const { material } = await apiFetch(`/api/materials/${materialId}`);
    state.previewMaterial = material;

    $('previewBadges').innerHTML = `
      <span class="badge ${typeBadgeClass(material.material_type)}">${escapeHtml(material.material_type)}</span>
      <span class="badge badge-subject">${escapeHtml(material.department_code)} • Sem ${material.semester} • ${escapeHtml(material.subject_code)}</span>
    `;
    $('previewTitle').textContent = material.title;
    $('previewMeta').textContent = `${material.subject_name} | ${material.unit || 'All Units'} | ${formatBytes(material.file_size)} | ${material.downloads} downloads`;
    $('previewDescription').textContent = material.description || 'Verified academic study resource.';
    $('previewBookmarkBtn').textContent = material.is_bookmarked ? '★ Bookmarked' : '☆ Bookmark';

    const previewUrl = `/api/materials/${material.id}/preview`;
    $('previewFrame').src = previewUrl;
    $('previewNewTabBtn').href = previewUrl;
    $('previewDownloadBtn').href = `/api/materials/${material.id}/download`;
    $('previewDownloadBtn').onclick = () => {
      setTimeout(() => refreshCurrentViewCounts(), 600);
    };

    $('previewModal').classList.remove('hidden');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function triggerDownload(materialId) {
  window.location.href = `/api/materials/${materialId}/download`;
  setTimeout(() => refreshCurrentViewCounts(), 600);
}

function refreshCurrentViewCounts() {
  if (state.activeView === 'dashboard') loadDashboard();
  if (state.activeView === 'browse') loadBrowseMaterials();
  if (state.activeView === 'materials') loadAllMaterials();
  if (state.activeView === 'admin') loadAdminMaterials();
}

/* ==================== DASHBOARD VIEW ==================== */
async function loadDashboardStatsOnly() {
  const stats = await apiFetch('/api/stats');
  $('statMaterials').textContent = stats.total_materials;
  $('statSubjects').textContent = stats.total_subjects;
  $('statDownloads').textContent = stats.total_downloads;

  if (state.user && stats.user_stats) {
    $('statThirdLabel').textContent = 'My Bookmarks';
    $('statThirdValue').textContent = stats.user_stats.bookmark_count;
    $('statThirdMeta').textContent = `${stats.user_stats.my_semester_materials} in Sem ${state.user.semester}`;
  } else {
    $('statThirdLabel').textContent = 'Departments';
    $('statThirdValue').textContent = stats.total_departments;
    $('statThirdMeta').textContent = 'Semesters 1 to 8';
  }
}

async function loadDashboard() {
  try {
    const targetDept = state.user?.department_code || 'CSE';
    const targetSem = state.user?.semester || 5;

    if (state.user) {
      $('heroGreeting').textContent = `Welcome back, ${state.user.name}!`;
      $('heroSubtext').textContent = state.user.role === 'admin'
        ? 'You are signed in as Admin. Upload, categorize, and manage academic resources across all departments.'
        : `Department: ${targetDept} • Semester ${targetSem} ${state.user.enrollment_no ? '• Enrollment: ' + state.user.enrollment_no : ''}. Jump straight into your semester subjects or search across all resources.`;
    } else {
      $('heroGreeting').textContent = 'Welcome to College Material Study Hub';
      $('heroSubtext').textContent = 'Access organized subject-wise notes, assignments, previous year question papers (PYQs), important questions, and lab manuals — all in one centralized platform.';
    }

    await loadDashboardStatsOnly();

    $('dashSubjectsTitle').textContent = `Featured Semester Subjects (${targetDept} • Semester ${targetSem})`;
    const semSubjects = state.subjects.filter(
      (s) => s.department_code === targetDept && s.semester === Number(targetSem)
    );
    const subContainer = $('dashSubjectCards');
    if (!semSubjects.length) {
      subContainer.innerHTML = `<div class="empty-state"><p>No subjects listed yet for ${escapeHtml(targetDept)} Semester ${targetSem}.</p></div>`;
    } else {
      subContainer.innerHTML = semSubjects.map((s) => `
        <div class="subject-card" data-dept="${escapeHtml(s.department_code)}" data-sem="${s.semester}" data-sub="${s.id}">
          <span class="subject-code">${escapeHtml(s.code)}</span>
          <div class="subject-name">${escapeHtml(s.name)}</div>
          <div class="subject-footer">
            <span>Semester ${s.semester}</span>
            <span>${s.material_count} resource${s.material_count === 1 ? '' : 's'} &rarr;</span>
          </div>
        </div>
      `).join('');

      subContainer.querySelectorAll('.subject-card').forEach((card) => {
        card.addEventListener('click', () => {
          state.browse.department = card.dataset.dept;
          state.browse.semester = Number(card.dataset.sem);
          state.browse.subjectId = Number(card.dataset.sub);
          state.browse.type = 'ALL';
          switchView('browse');
        });
      });
    }

    const { materials } = await apiFetch('/api/materials?sort=latest');
    renderMaterialsGrid($('dashRecentMaterials'), materials.slice(0, 6));
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ==================== BROWSE VIEW (DEPT -> SEM -> SUBJECT) ==================== */
function renderBrowseView() {
  const deptGrid = $('deptCards');
  deptGrid.innerHTML = state.departments.map((d) => `
    <button class="dept-card ${state.browse.department === d.code ? 'selected' : ''}" data-dept="${escapeHtml(d.code)}">
      <div class="dept-code">${escapeHtml(d.code)}</div>
      <div class="dept-name">${escapeHtml(d.name)}</div>
      <div class="dept-meta">${d.subject_count} subjects • ${d.material_count} files</div>
    </button>
  `).join('');

  deptGrid.querySelectorAll('.dept-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.browse.department = btn.dataset.dept;
      state.browse.subjectId = null;
      renderBrowseView();
    });
  });

  const semPills = $('semPills');
  semPills.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map((sem) => `
    <button class="sem-pill ${state.browse.semester === sem ? 'selected' : ''}" data-sem="${sem}">
      Semester ${sem}
    </button>
  `).join('');

  semPills.querySelectorAll('.sem-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.browse.semester = Number(btn.dataset.sem);
      state.browse.subjectId = null;
      renderBrowseView();
    });
  });

  const filteredSubjects = state.subjects.filter(
    (s) => s.department_code === state.browse.department && s.semester === state.browse.semester
  );

  $('browseSubjectsHeading').textContent = `Subjects in ${state.browse.department} — Semester ${state.browse.semester}`;
  $('browseSubjectCount').textContent = `${filteredSubjects.length} subject${filteredSubjects.length === 1 ? '' : 's'}`;

  if (state.browse.subjectId && !filteredSubjects.some((s) => s.id === state.browse.subjectId)) {
    state.browse.subjectId = null;
  }

  const subGrid = $('browseSubjectCards');
  if (!filteredSubjects.length) {
    subGrid.innerHTML = `
      <div class="empty-state">
        <h3>No subjects added for ${escapeHtml(state.browse.department)} Semester ${state.browse.semester}</h3>
        <p>Try selecting another semester (e.g. Semester 3, 4, 5, or 6) or add subjects via Admin Panel.</p>
      </div>
    `;
  } else {
    subGrid.innerHTML = filteredSubjects.map((s) => `
      <div class="subject-card ${state.browse.subjectId === s.id ? 'selected' : ''}" data-sub="${s.id}">
        <span class="subject-code">${escapeHtml(s.code)}</span>
        <div class="subject-name">${escapeHtml(s.name)}</div>
        <div class="subject-footer">
          <span>${escapeHtml(s.department_code)} • Sem ${s.semester}</span>
          <span>${s.material_count} material${s.material_count === 1 ? '' : 's'}</span>
        </div>
      </div>
    `).join('');

    subGrid.querySelectorAll('.subject-card').forEach((card) => {
      card.addEventListener('click', () => {
        const clickedId = Number(card.dataset.sub);
        state.browse.subjectId = state.browse.subjectId === clickedId ? null : clickedId;
        renderBrowseView();
      });
    });
  }

  document.querySelectorAll('#browseTypeTabs .type-tab').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.btype === state.browse.type);
  });

  loadBrowseMaterials();
}

async function loadBrowseMaterials() {
  const params = new URLSearchParams({
    department: state.browse.department,
    semester: String(state.browse.semester),
    type: state.browse.type
  });
  if (state.browse.subjectId) {
    params.set('subject_id', String(state.browse.subjectId));
  }

  const activeSub = state.subjects.find((s) => s.id === state.browse.subjectId);
  $('browseMaterialsHeading').textContent = activeSub
    ? `${activeSub.code} — ${activeSub.name}`
    : `${state.browse.department} • Semester ${state.browse.semester} Materials`;

  const { materials } = await apiFetch(`/api/materials?${params.toString()}`);
  $('browseMaterialsSub').textContent = `Showing ${materials.length} resource${materials.length === 1 ? '' : 's'}`;
  renderMaterialsGrid(
    $('browseMaterialsGrid'),
    materials,
    'No materials uploaded for this selection yet',
    'Select a different subject, semester, or category.'
  );
}

/* ==================== SEARCH & FILTER VIEW ==================== */
async function loadAllMaterials() {
  const params = new URLSearchParams();
  const q = $('searchQuery').value.trim();
  const dept = $('filterDept').value;
  const sem = $('filterSem').value;
  const sub = $('filterSubject').value;
  const type = $('filterType').value;
  const sort = $('filterSort').value;

  if (q) params.set('q', q);
  if (dept !== 'ALL') params.set('department', dept);
  if (sem !== 'ALL') params.set('semester', sem);
  if (sub !== 'ALL') params.set('subject_id', sub);
  if (type !== 'ALL') params.set('type', type);
  if (sort) params.set('sort', sort);

  try {
    const { materials } = await apiFetch(`/api/materials?${params.toString()}`);
    $('materialsResultCount').textContent = `Showing ${materials.length} study resource${materials.length === 1 ? '' : 's'}`;
    renderMaterialsGrid($('allMaterialsGrid'), materials);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ==================== BOOKMARKS VIEW ==================== */
async function loadBookmarksView() {
  const container = $('bookmarksContainer');
  if (!state.user) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>Sign in to access your bookmarks</h3>
        <p style="margin-bottom:14px;">Save important notes, assignments, and PYQs for quick revision before exams.</p>
        <button class="btn btn-primary" id="bookmarkLoginCta">Student Login</button>
      </div>
    `;
    $('bookmarkLoginCta').addEventListener('click', () => openAuthModal('student-login'));
    return;
  }

  try {
    const { materials } = await apiFetch('/api/materials?bookmarked=true');
    renderMaterialsGrid(
      container,
      materials,
      'No bookmarked materials yet',
      'Click the star (☆) icon on any note, assignment, or PYQ card to save it here.'
    );
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ==================== ADMIN PANEL VIEW ==================== */
async function loadAdminView() {
  populateSubjectDropdown('upDept', 'upSem', 'upSubject', false);
  await loadAdminMaterials();
}

async function loadAdminMaterials() {
  try {
    const q = $('adminTableSearch').value.trim();
    const url = q ? `/api/materials?q=${encodeURIComponent(q)}` : '/api/materials';
    const { materials } = await apiFetch(url);
    state.materials = materials;

    const tbody = $('adminMaterialsTbody');
    if (!materials.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No materials found.</td></tr>`;
      return;
    }

    tbody.innerHTML = materials.map((m) => `
      <tr>
        <td>
          <strong>${escapeHtml(m.title)}</strong>
          <div class="muted-text">${escapeHtml(m.original_name)} (${formatBytes(m.file_size)})</div>
        </td>
        <td>${escapeHtml(m.department_code)} • Sem ${m.semester}</td>
        <td><strong>${escapeHtml(m.subject_code)}</strong><div class="muted-text">${escapeHtml(m.subject_name)}</div></td>
        <td><span class="badge ${typeBadgeClass(m.material_type)}">${escapeHtml(m.material_type)}</span></td>
        <td>${m.downloads}</td>
        <td>
          <div class="table-actions">
            <button class="btn btn-outline btn-sm" data-adm="preview" data-id="${m.id}">View</button>
            <button class="btn btn-outline btn-sm" data-adm="edit" data-id="${m.id}">Edit</button>
            <button class="btn btn-danger btn-sm" data-adm="delete" data-id="${m.id}">Delete</button>
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-adm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        const act = btn.dataset.adm;
        if (act === 'preview') openPreviewModal(id);
        if (act === 'edit') openEditModal(id);
        if (act === 'delete') deleteMaterial(id);
      });
    });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openEditModal(id) {
  const m = state.materials.find((x) => x.id === id);
  if (!m) return;
  $('editId').value = m.id;
  $('editTitle').value = m.title;
  $('editDept').value = m.department_code;
  $('editSem').value = String(m.semester);
  populateSubjectDropdown('editDept', 'editSem', 'editSubject', false);
  $('editSubject').value = String(m.subject_id);
  $('editType').value = m.material_type;
  $('editUnit').value = m.unit || '';
  $('editDesc').value = m.description || '';
  $('editModal').classList.remove('hidden');
}

async function deleteMaterial(id) {
  const m = state.materials.find((x) => x.id === id);
  if (!confirm(`Delete "${m?.title || 'this material'}" permanently?`)) return;
  try {
    await apiFetch(`/api/materials/${id}`, { method: 'DELETE' });
    showToast('Material deleted.', 'success');
    await loadCatalog();
    await loadAdminMaterials();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* ==================== EVENT WIRING ==================== */
function bindEvents() {
  $('brandHome').addEventListener('click', () => switchView('dashboard'));
  $('heroLoginBtn').addEventListener('click', () => openAuthModal('student-login'));

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jump));
  });

  document.querySelectorAll('.quick-cat-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('filterType').value = btn.dataset.type;
      switchView('materials');
    });
  });

  document.querySelectorAll('[data-close]').forEach((el) => {
    el.addEventListener('click', () => closeModal(el.dataset.close));
  });

  // Auth tabs & demo buttons
  document.querySelectorAll('.auth-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.authMode = tab.dataset.authMode;
      updateAuthModalUI();
    });
  });

  $('fillDemoStudent').addEventListener('click', () => {
    state.authMode = 'student-login';
    updateAuthModalUI();
    $('authEmail').value = 'manas@bist.edu.in';
    $('authPassword').value = 'student123';
  });

  $('fillDemoAdmin').addEventListener('click', () => {
    state.authMode = 'admin-login';
    updateAuthModalUI();
    $('authEmail').value = 'admin@bist.edu.in';
    $('authPassword').value = 'admin123';
  });

  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('authError').classList.add('hidden');
    const email = $('authEmail').value.trim();
    const password = $('authPassword').value;

    try {
      let data;
      if (state.authMode === 'student-register') {
        data = await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: $('authName').value.trim(),
            email,
            password,
            enrollment_no: $('authEnroll').value.trim(),
            department_code: $('authDept').value,
            semester: Number($('authSem').value)
          })
        });
      } else {
        data = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            expected_role: state.authMode === 'admin-login' ? 'admin' : 'student'
          })
        });
      }

      state.token = data.token;
      state.user = data.user;
      localStorage.setItem('studyhub_token', data.token);
      if (data.user.department_code) state.browse.department = data.user.department_code;
      if (data.user.semester) state.browse.semester = data.user.semester;

      closeModal('authModal');
      renderAuthHeader();
      showToast(`Signed in as ${data.user.name}`, 'success');
      switchView(data.user.role === 'admin' ? 'admin' : 'dashboard');
    } catch (err) {
      $('authError').textContent = err.message;
      $('authError').classList.remove('hidden');
    }
  });

  // Browse category tabs
  document.querySelectorAll('#browseTypeTabs .type-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.browse.type = tab.dataset.btype;
      document.querySelectorAll('#browseTypeTabs .type-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      loadBrowseMaterials();
    });
  });

  // Search & Filter listeners
  let searchDebounce = null;
  $('searchQuery').addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(loadAllMaterials, 220);
  });

  $('filterDept').addEventListener('change', () => {
    populateSubjectDropdown('filterDept', 'filterSem', 'filterSubject', true);
    loadAllMaterials();
  });
  $('filterSem').addEventListener('change', () => {
    populateSubjectDropdown('filterDept', 'filterSem', 'filterSubject', true);
    loadAllMaterials();
  });
  $('filterSubject').addEventListener('change', loadAllMaterials);
  $('filterType').addEventListener('change', loadAllMaterials);
  $('filterSort').addEventListener('change', loadAllMaterials);
  $('resetFiltersBtn').addEventListener('click', () => {
    $('searchQuery').value = '';
    $('filterDept').value = 'ALL';
    $('filterSem').value = 'ALL';
    populateSubjectDropdown('filterDept', 'filterSem', 'filterSubject', true);
    $('filterSubject').value = 'ALL';
    $('filterType').value = 'ALL';
    $('filterSort').value = 'latest';
    loadAllMaterials();
  });

  // Preview Bookmark button
  $('previewBookmarkBtn').addEventListener('click', () => {
    if (state.previewMaterial) {
      toggleBookmark(state.previewMaterial.id);
    }
  });

  // Admin cascading dropdowns & forms
  $('upDept').addEventListener('change', () => populateSubjectDropdown('upDept', 'upSem', 'upSubject', false));
  $('upSem').addEventListener('change', () => populateSubjectDropdown('upDept', 'upSem', 'upSubject', false));
  $('editDept').addEventListener('change', () => populateSubjectDropdown('editDept', 'editSem', 'editSubject', false));
  $('editSem').addEventListener('change', () => populateSubjectDropdown('editDept', 'editSem', 'editSubject', false));

  $('adminUploadForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = $('upFile');
    if (!fileInput.files.length) {
      showToast('Please attach a study file.', 'error');
      return;
    }
    const fd = new FormData();
    fd.append('department_code', $('upDept').value);
    fd.append('semester', $('upSem').value);
    fd.append('subject_id', $('upSubject').value);
    fd.append('material_type', $('upType').value);
    fd.append('title', $('upTitle').value.trim());
    fd.append('unit', $('upUnit').value.trim());
    fd.append('description', $('upDesc').value.trim());
    fd.append('file', fileInput.files[0]);

    try {
      await apiFetch('/api/materials', { method: 'POST', body: fd });
      showToast('Study material uploaded and published!', 'success');
      $('adminUploadForm').reset();
      populateSubjectDropdown('upDept', 'upSem', 'upSubject', false);
      await loadCatalog();
      await loadAdminMaterials();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('adminSubjectForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/subjects', {
        method: 'POST',
        body: JSON.stringify({
          department_code: $('subDept').value,
          semester: Number($('subSem').value),
          code: $('subCode').value.trim(),
          name: $('subName').value.trim()
        })
      });
      showToast('Subject added successfully!', 'success');
      $('adminSubjectForm').reset();
      await loadCatalog();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  $('editMaterialForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number($('editId').value);
    try {
      await apiFetch(`/api/materials/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: $('editTitle').value.trim(),
          department_code: $('editDept').value,
          semester: Number($('editSem').value),
          subject_id: Number($('editSubject').value),
          material_type: $('editType').value,
          unit: $('editUnit').value.trim(),
          description: $('editDesc').value.trim()
        })
      });
      closeModal('editModal');
      showToast('Material updated successfully!', 'success');
      await loadCatalog();
      await loadAdminMaterials();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  let adminDebounce = null;
  $('adminTableSearch').addEventListener('input', () => {
    clearTimeout(adminDebounce);
    adminDebounce = setTimeout(loadAdminMaterials, 220);
  });
}

/* ==================== INIT ==================== */
async function init() {
  bindEvents();
  await restoreSession();
  await loadCatalog();
  await loadDashboard();
}

init();
