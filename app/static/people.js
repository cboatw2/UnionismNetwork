// Unionism Network — People Workbench
// Single-page CRUD for people: browse, search, create (with live dedupe),
// edit, delete (with cascade confirmation), inline alias add/remove.
// Positions / relationships are read-only here for Phase 1; add forms come later.

const statusEl = document.getElementById('status');
const listEl = document.getElementById('peopleList');
const listMeta = document.getElementById('listMeta');
const listSearch = document.getElementById('listSearch');
const filterCoded = document.getElementById('filterCoded');
const filterConnected = document.getElementById('filterConnected');
const newPersonBtn = document.getElementById('newPersonBtn');

const editorEmpty = document.getElementById('editorEmpty');
const editorContent = document.getElementById('editorContent');
const editorPersonName = document.getElementById('editorPersonName');
const editorPersonId = document.getElementById('editorPersonId');

const bioForm = document.getElementById('bioForm');
const bioDirtyFlag = document.getElementById('bioDirtyFlag');
const resetBioBtn = document.getElementById('resetBioBtn');
const dupeInline = document.getElementById('dupeInline');
const dupeInlineList = document.getElementById('dupeInlineList');

const aliasList = document.getElementById('aliasList');
const aliasCountEl = document.getElementById('aliasCount');
const aliasAddForm = document.getElementById('aliasAddForm');

const positionList = document.getElementById('positionList');
const positionCountEl = document.getElementById('positionCount');
const relationshipList = document.getElementById('relationshipList');
const relationshipCountEl = document.getElementById('relationshipCount');
const membershipList = document.getElementById('membershipList');
const membershipCountEl = document.getElementById('membershipCount');
const residenceList = document.getElementById('residenceList');
const residenceCountEl = document.getElementById('residenceCount');
const personSourcesList = document.getElementById('personSourcesList');
const personSourcesCountEl = document.getElementById('personSourcesCount');

const deleteBtn = document.getElementById('deleteBtn');
const deleteDialog = document.getElementById('deleteDialog');
const deleteWho = document.getElementById('deleteWho');
const deleteCounts = document.getElementById('deleteCounts');
const deleteCancel = document.getElementById('deleteCancel');
const deleteCancelX = document.getElementById('deleteCancelX');
const deleteConfirm = document.getElementById('deleteConfirm');
const findDupesBtn = document.getElementById('findDupesBtn');
const dbStatusEl = document.getElementById('dbStatus');

let people = [];
let lookups = {};
let selectedPerson = null;  // full record from GET /api/people/{id}
let creating = false;       // true after clicking "+ New person", no id yet
let bioInitial = {};        // snapshot for revert + dirty detection
let listSearchTerm = '';
let forceCreateNext = false;

function setStatus(msg, kind) {
  statusEl.textContent = msg || '';
  statusEl.classList.remove('ok', 'err');
  if (kind) statusEl.classList.add(kind);
  if (kind === 'ok') {
    setTimeout(() => { if (statusEl.classList.contains('ok')) setStatus(''); }, 3500);
  }
}

async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) {
    let body = null, detail = res.statusText;
    try {
      body = await res.json();
      detail = (body && body.detail && body.detail.message) || body.detail || detail;
    } catch (_) {}
    const err = new Error(`${res.status} ${detail}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return res.json();
}

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// ---- Lookups ----

function populateLookupSelects() {
  document.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    const cur = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
    if (cur) sel.value = cur;
  });
}

// ---- People list ----

function lifeSpan(p) {
  const b = p.birth_year, d = p.death_year;
  if (!b && !d) return '';
  return `(${b || '?'}–${d || '?'})`;
}

function renderList() {
  const q = listSearchTerm.trim().toLowerCase();
  const wantCoded = filterCoded.checked;
  const wantConnected = filterConnected.checked;

  const filtered = people.filter(p => {
    if (wantCoded && (!p.position_count || p.position_count === 0)) return false;
    if (wantConnected && (!p.relationship_count || p.relationship_count === 0)) return false;
    if (!q) return true;
    const hay = [p.full_name, p.display_name, p.occupation].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });

  listMeta.textContent = `Showing ${filtered.length} of ${people.length} people`;
  listEl.innerHTML = '';

  for (const p of filtered) {
    const row = document.createElement('div');
    row.className = 'listRow';
    row.dataset.personId = p.person_id;
    if (selectedPerson && selectedPerson.person_id === p.person_id) row.classList.add('selected');
    const name = p.display_name || p.full_name || '(unnamed)';
    const meta = [
      `id ${p.person_id}`,
      lifeSpan(p),
      p.occupation,
      p.home_region_sc_code,
    ].filter(Boolean).join(' · ');
    const badges = [];
    if (p.position_count > 0) badges.push(`<span class="rowBadge">${p.position_count} pos</span>`);
    if (p.relationship_count > 0) badges.push(`<span class="rowBadge">${p.relationship_count} rel</span>`);
    if (p.alias_count > 0) badges.push(`<span class="rowBadge">${p.alias_count} alias</span>`);
    row.innerHTML = `
      <div class="rowName">${escapeHtml(name)}</div>
      <div class="rowMeta">${escapeHtml(meta)} ${badges.join(' ')}</div>
    `;
    row.addEventListener('click', () => selectPerson(p.person_id));
    listEl.appendChild(row);
  }
}

async function loadList() {
  people = await fetchJSON('/api/people');
  renderList();
  dbStatusEl.textContent = `${people.length} people loaded`;
}

// ---- Editor: bio ----

function showEmpty() {
  selectedPerson = null;
  creating = false;
  editorContent.classList.add('hidden');
  editorEmpty.classList.remove('hidden');
  document.querySelectorAll('.listRow.selected').forEach(r => r.classList.remove('selected'));
}

function showEditor() {
  editorContent.classList.remove('hidden');
  editorEmpty.classList.add('hidden');
}

function fillBioForm(p) {
  for (const el of bioForm.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      el.checked = Boolean(p[el.name]);
    } else if (p[el.name] != null) {
      el.value = p[el.name];
    } else {
      el.value = '';
    }
  }
  bioInitial = snapshotBio();
  setDirty(false);
}

function snapshotBio() {
  const obj = {};
  for (const el of bioForm.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      obj[el.name] = el.checked ? 1 : 0;
    } else {
      obj[el.name] = el.value;
    }
  }
  return obj;
}

function bioBodyForSubmit() {
  const obj = snapshotBio();
  for (const k of Object.keys(obj)) {
    if (obj[k] === '') delete obj[k];
  }
  for (const numField of ['birth_year', 'death_year']) {
    if (obj[numField] != null) {
      const n = Number(obj[numField]);
      if (!Number.isNaN(n)) obj[numField] = n;
    }
  }
  return obj;
}

function setDirty(isDirty) {
  bioDirtyFlag.textContent = isDirty ? 'Unsaved changes' : '';
}

bioForm.addEventListener('input', () => {
  const cur = snapshotBio();
  const dirty = Object.keys(cur).some(k => String(cur[k]) !== String(bioInitial[k] ?? ''));
  setDirty(dirty);
  if (creating) scheduleDupeCheck();
  forceCreateNext = false; // any edit resets the force-create state
});

resetBioBtn.addEventListener('click', () => {
  if (creating) {
    bioForm.reset();
    bioInitial = snapshotBio();
    setDirty(false);
    dupeInline.classList.add('hidden');
  } else if (selectedPerson) {
    fillBioForm(selectedPerson);
  }
});

// ---- Live dedupe (only while creating) ----

let dupeTimer = null;
function scheduleDupeCheck() {
  clearTimeout(dupeTimer);
  dupeTimer = setTimeout(runDupeCheck, 300);
}

async function runDupeCheck() {
  const body = bioBodyForSubmit();
  if (!body.full_name && !body.display_name) {
    dupeInline.classList.add('hidden');
    return;
  }
  try {
    const res = await fetchJSON('/api/people/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    renderInlineDupes(res.candidates || []);
  } catch (_) {
    /* silent */
  }
}

function renderInlineDupes(cands) {
  if (!cands.length) {
    dupeInline.classList.add('hidden');
    dupeInlineList.innerHTML = '';
    return;
  }
  dupeInline.classList.remove('hidden');
  dupeInlineList.innerHTML = cands.map(c => {
    const name = c.display_name || c.full_name || '(unnamed)';
    const years = lifeSpan(c);
    const match = c.match_kind === 'alias'
      ? `via alias "${escapeHtml(c.matched_on || '')}"`
      : `via ${escapeHtml(c.matched_on || 'name')}`;
    return `
      <div class="dupeCandRow">
        <span>${escapeHtml(name)} ${escapeHtml(years)} <span class="muted">— ${match}, id ${c.person_id}</span></span>
        <button type="button" class="smallBtn" data-pick="${c.person_id}">Use this one</button>
      </div>
    `;
  }).join('');
  dupeInlineList.querySelectorAll('button[data-pick]').forEach(b => {
    b.addEventListener('click', () => selectPerson(Number(b.dataset.pick)));
  });
}

// ---- Bio save ----

bioForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const body = bioBodyForSubmit();
  if (!body.full_name && !body.display_name) {
    setStatus('Full name or display name is required.', 'err');
    return;
  }
  try {
    if (creating) {
      let res;
      try {
        const url = forceCreateNext ? '/api/people?force=true' : '/api/people';
        res = await fetchJSON(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
      } catch (e) {
        if (e.status === 409) {
          const cands = (e.body && e.body.detail && e.body.detail.candidates) || [];
          renderInlineDupes(cands);
          setStatus('Possible duplicates above. Pick one, edit the name, or click Save again to create anyway.', 'err');
          forceCreateNext = true;
          return;
        }
        throw e;
      }
      forceCreateNext = false;
      setStatus(`Created person ${res.person_id}: ${res.display_name || res.full_name}`, 'ok');
      await loadList();
      await selectPerson(res.person_id);
    } else if (selectedPerson) {
      const res = await fetchJSON(`/api/people/${selectedPerson.person_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus(`Saved person ${res.person_id}.`, 'ok');
      await loadList();
      await selectPerson(res.person_id);
    }
  } catch (e) {
    setStatus(`Save failed: ${e.message}`, 'err');
  }
});

// ---- Selection ----

newPersonBtn.addEventListener('click', () => {
  creating = true;
  selectedPerson = null;
  forceCreateNext = false;
  document.querySelectorAll('.listRow.selected').forEach(r => r.classList.remove('selected'));
  editorPersonName.textContent = 'New person';
  editorPersonId.textContent = '(unsaved)';
  bioForm.reset();
  bioInitial = snapshotBio();
  setDirty(false);
  dupeInline.classList.add('hidden');
  aliasList.innerHTML = '<div class="muted">Save the person first to add aliases.</div>';
  aliasCountEl.textContent = '(0)';
  positionList.innerHTML = '<div class="muted">Save the person first to add positions.</div>';
  positionCountEl.textContent = '(0)';
  relationshipList.innerHTML = '<div class="muted">Save the person first to add relationships.</div>';
  relationshipCountEl.textContent = '(0)';
  membershipList.innerHTML = '<div class="muted">Save the person first to add memberships.</div>';
  membershipCountEl.textContent = '(0)';
  residenceList.innerHTML = '<div class="muted">Save the person first to add residences.</div>';
  residenceCountEl.textContent = '(0)';
  personSourcesList.innerHTML = '<div class="muted">Save the person first to associate sources.</div>';
  personSourcesCountEl.textContent = '(0)';
  showEditor();
  bioForm.querySelector('input[name="full_name"]').focus();
});

async function selectPerson(personId) {
  try {
    const p = await fetchJSON(`/api/people/${personId}`);
    creating = false;
    forceCreateNext = false;
    selectedPerson = p;
    editorPersonName.textContent = p.display_name || p.full_name || '(unnamed)';
    editorPersonId.textContent = `id ${p.person_id}`;
    fillBioForm(p);
    dupeInline.classList.add('hidden');
    renderAliases(p.aliases || []);
    renderPositions(p.positions || []);
    renderRelationships(p.relationships || []);
    renderMemberships(p.memberships || []);
    renderResidences(p.residences || []);
    renderPersonSources(p.person_sources || []);
    document.querySelectorAll('.listRow.selected').forEach(r => r.classList.remove('selected'));
    const row = listEl.querySelector(`.listRow[data-person-id="${personId}"]`);
    if (row) {
      row.classList.add('selected');
      row.scrollIntoView({ block: 'nearest' });
    }
    showEditor();
  } catch (e) {
    setStatus(`Load failed: ${e.message}`, 'err');
  }
}

// ---- Aliases ----

function renderAliases(aliases) {
  aliasCountEl.textContent = `(${aliases.length})`;
  if (!aliases.length) {
    aliasList.innerHTML = '<div class="muted">No aliases yet.</div>';
    return;
  }
  aliasList.innerHTML = aliases.map(a => `
    <div class="rowItem" data-alias-id="${a.alias_id}">
      <div class="rowItemMain">${escapeHtml(a.alias_name)} <span class="rowItemMeta">id ${a.alias_id}</span></div>
    </div>
  `).join('');
}

aliasAddForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!selectedPerson) return;
  const fd = new FormData(aliasAddForm);
  const alias_name = String(fd.get('alias_name') || '').trim();
  if (!alias_name) return;
  try {
    await fetchJSON('/api/aliases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ person_id: selectedPerson.person_id, alias_name }),
    });
    aliasAddForm.reset();
    setStatus('Alias added.', 'ok');
    await selectPerson(selectedPerson.person_id);
    await loadList();
  } catch (e) {
    setStatus(`Add alias failed: ${e.message}`, 'err');
  }
});

// ---- Positions (read-only Phase 1) ----

function renderPositions(positions) {
  positionCountEl.textContent = `(${positions.length})`;
  if (!positions.length) {
    positionList.innerHTML = '<div class="muted">No positions yet.</div>';
    return;
  }
  positionList.innerHTML = positions.map(po => {
    const src = po.source_id ? allSources.find(s => s.source_id === po.source_id) : null;
    const srcLabel = src ? escapeHtml(src.title.slice(0, 50) + (src.title.length > 50 ? '…' : '')) : (po.source_id ? `src ${po.source_id}` : '');
    const stancePill = po.stance_code
      ? `<span class="stancePill stance-${escapeHtml(po.stance_code)}">${escapeHtml(po.stance_code)}</span>`
      : '';
    const eventBadge = po.event_name
      ? ` · <span class="eventBadge" title="Anchor event">⚑ ${escapeHtml(po.event_name)}</span>`
      : '';
    const notes = po.position_notes
      ? `<div class="rowItemMeta" style="margin-top:4px; white-space:normal;">${escapeHtml(po.position_notes)}</div>`
      : '';
    return `
    <div class="rowItem">
      <div class="rowItemMain">
        <strong>${escapeHtml(po.position_label_code || '')}</strong>
        on ${escapeHtml(po.issue_category_code || '')}
        ${stancePill}
        <span class="rowItemMeta">
          ${escapeHtml(po.date_start || '')}${po.date_end ? '–' + escapeHtml(po.date_end) : ''}
          · scale ${escapeHtml(po.scale_level_code || '')}
          ${srcLabel ? ' · ' + srcLabel : ''}${eventBadge}
        </span>
        ${notes}
      </div>
      <div class="rowItemActions">
        <button type="button" class="smallBtn" data-action="edit-pos" data-pos-id="${po.position_id}">✎</button>
        <button type="button" class="smallBtn danger" data-action="delete-pos" data-pos-id="${po.position_id}">×</button>
      </div>
    </div>
  `;
  }).join('');

  positionList.querySelectorAll('button[data-action="edit-pos"]').forEach(b => {
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openPosEditDialog(Number(b.dataset.posId));
    });
  });
  positionList.querySelectorAll('button[data-action="delete-pos"]').forEach(b => {
    b.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const posId = Number(b.dataset.posId);
      if (!confirm('Delete this position? This also removes any position_sources rows linked to it.')) return;
      try {
        await fetchJSON(`/api/positions/${posId}`, { method: 'DELETE' });
        setStatus(`Deleted position ${posId}.`, 'ok');
        if (selectedPerson) await selectPerson(selectedPerson.person_id);
      } catch (e) {
        setStatus(`Delete failed: ${e.message}`, 'err');
      }
    });
  });
}

// ---- Relationships (expandable, per-event timeline) ----

let expandedRelId = null;       // currently-expanded relationship_id
let allEvents = [];             // cached list for the char-dialog event picker
let pendingCharRelId = null;    // relationship the char dialog is targeting

function renderRelationships(rels) {
  relationshipCountEl.textContent = `(${rels.length})`;
  if (!rels.length) {
    relationshipList.innerHTML = '<div class="muted">No relationships yet.</div>';
    return;
  }
  relationshipList.innerHTML = rels.map(r => {
    const other = r.other_person_name || `id ${r.other_person_id}`;
    const align = r.alignment_status_code || '';
    return `
      <div class="rowItem relItem" data-rel-id="${r.relationship_id}">
        <div class="rowItemMain">
          ↔ <strong>${escapeHtml(other)}</strong>
          <span class="rowItemMeta">
            ${escapeHtml(r.relationship_type_code || '')}
            ${align ? ' · <span class="alignBadge ' + escapeHtml(align) + '">' + escapeHtml(align) + '</span>' : ''}
            ${r.start_date ? ' · ' + escapeHtml(r.start_date) : ''}${r.end_date ? '–' + escapeHtml(r.end_date) : ''}
            ${r.strength != null ? ' · strength ' + r.strength : ''}
          </span>
          <div class="relTimeline hidden" data-timeline-for="${r.relationship_id}"></div>
        </div>
        <div class="rowItemActions">
          <button type="button" class="smallBtn" data-action="edit-rel" data-rel-id="${r.relationship_id}">✎</button>
          <button type="button" class="smallBtn" data-action="add-char" data-rel-id="${r.relationship_id}">+ Char</button>
          <button type="button" class="smallBtn danger" data-action="delete-rel" data-rel-id="${r.relationship_id}">×</button>
        </div>
      </div>
    `;
  }).join('');

  relationshipList.querySelectorAll('.relItem').forEach(item => {
    item.addEventListener('click', (ev) => {
      // Ignore clicks on the action buttons themselves.
      if (ev.target.closest('button')) return;
      const relId = Number(item.dataset.relId);
      toggleTimeline(relId, item);
    });
  });
  relationshipList.querySelectorAll('button[data-action="edit-rel"]').forEach(b => {
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openRelEditDialog(Number(b.dataset.relId));
    });
  });
  relationshipList.querySelectorAll('button[data-action="add-char"]').forEach(b => {
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openCharDialog(Number(b.dataset.relId));
    });
  });
  relationshipList.querySelectorAll('button[data-action="delete-rel"]').forEach(b => {
    b.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const relId = Number(b.dataset.relId);
      if (!confirm('Delete this relationship and all its characterizations?')) return;
      try {
        await fetchJSON(`/api/relationships/${relId}`, { method: 'DELETE' });
        setStatus(`Deleted relationship ${relId}.`, 'ok');
        if (selectedPerson) await selectPerson(selectedPerson.person_id);
      } catch (e) {
        setStatus(`Delete failed: ${e.message}`, 'err');
      }
    });
  });

  // Re-expand the previously expanded relationship if still present.
  if (expandedRelId) {
    const item = relationshipList.querySelector(`.relItem[data-rel-id="${expandedRelId}"]`);
    if (item) toggleTimeline(expandedRelId, item, /*forceOpen=*/true);
  }
}

async function toggleTimeline(relId, itemEl, forceOpen) {
  const tl = itemEl.querySelector(`.relTimeline[data-timeline-for="${relId}"]`);
  if (!tl) return;
  if (!forceOpen && !tl.classList.contains('hidden') && expandedRelId === relId) {
    tl.classList.add('hidden');
    itemEl.classList.remove('expanded');
    expandedRelId = null;
    return;
  }
  // Collapse any other open one
  relationshipList.querySelectorAll('.relTimeline').forEach(el => el.classList.add('hidden'));
  relationshipList.querySelectorAll('.relItem').forEach(el => el.classList.remove('expanded'));

  try {
    const r = await fetchJSON(`/api/relationships/${relId}`);
    const chars = r.characterizations || [];
    if (!chars.length) {
      tl.innerHTML = '<div class="muted">No characterizations yet. Click "+ Char" to add one tied to an event.</div>';
    } else {
      tl.innerHTML = chars.map(c => {
        const dates = [c.date_start, c.date_end].filter(Boolean).join('–');
        const align = c.alignment_status_code || '';
        return `
          <div class="charRow" data-char-id="${c.relationship_characterization_id}">
            <span>
              <strong>${escapeHtml(c.event_name || '(no event)')}</strong>
              ${dates ? ' · ' + escapeHtml(dates) : ''} ·
              ${escapeHtml(c.issue_category_code || '')} ·
              <span class="alignBadge ${escapeHtml(align)}">${escapeHtml(align)}</span>
              ${c.justification_note ? ' — <span class="muted">' + escapeHtml(c.justification_note.slice(0,80)) + '</span>' : ''}
            </span>
            <button type="button" class="smallBtn danger" data-action="delete-char" data-char-id="${c.relationship_characterization_id}">×</button>
          </div>
        `;
      }).join('');
      tl.querySelectorAll('button[data-action="delete-char"]').forEach(b => {
        b.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const cid = Number(b.dataset.charId);
          if (!confirm('Delete this characterization?')) return;
          try {
            await fetchJSON(`/api/characterizations/${cid}`, { method: 'DELETE' });
            setStatus(`Deleted characterization ${cid}.`, 'ok');
            if (selectedPerson) await selectPerson(selectedPerson.person_id);
          } catch (e) {
            setStatus(`Delete failed: ${e.message}`, 'err');
          }
        });
      });
    }
    tl.classList.remove('hidden');
    itemEl.classList.add('expanded');
    expandedRelId = relId;
  } catch (e) {
    setStatus(`Could not load characterizations: ${e.message}`, 'err');
  }
}

// ---- Relationship add form (with other-person autocomplete) ----

const relAddForm = document.getElementById('relAddForm');
const relOtherSearch = document.getElementById('relOtherSearch');
const relOtherId = document.getElementById('relOtherId');
const relOtherAuto = document.getElementById('relOtherAuto');

function renderAuto(matches) {
  if (!matches.length) {
    relOtherAuto.classList.remove('open');
    relOtherAuto.innerHTML = '';
    return;
  }
  relOtherAuto.classList.add('open');
  relOtherAuto.innerHTML = matches.slice(0, 20).map(p => {
    const name = p.display_name || p.full_name || '(unnamed)';
    return `<div class="acItem" data-id="${p.person_id}">${escapeHtml(name)} <span class="muted">(id ${p.person_id})</span></div>`;
  }).join('');
  relOtherAuto.querySelectorAll('.acItem').forEach(it => {
    it.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const pid = Number(it.dataset.id);
      const found = people.find(p => p.person_id === pid);
      relOtherId.value = pid;
      relOtherSearch.value = found ? (found.display_name || found.full_name) : `id ${pid}`;
      relOtherAuto.classList.remove('open');
    });
  });
}

if (relOtherSearch) {
  relOtherSearch.addEventListener('input', () => {
    const q = relOtherSearch.value.trim().toLowerCase();
    relOtherId.value = '';
    if (!q || q.length < 2) { renderAuto([]); return; }
    const me = selectedPerson ? selectedPerson.person_id : null;
    const hits = people.filter(p => {
      if (p.person_id === me) return false;
      const hay = (p.full_name || '') + ' ' + (p.display_name || '');
      return hay.toLowerCase().includes(q);
    });
    renderAuto(hits);
  });
  relOtherSearch.addEventListener('blur', () => {
    setTimeout(() => relOtherAuto.classList.remove('open'), 150);
  });
}

if (relAddForm) {
  relAddForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!selectedPerson) return;
    const otherId = Number(relOtherId.value || 0);
    if (!otherId) { setStatus('Pick the other person from the suggestions.', 'err'); return; }

    const fd = new FormData(relAddForm);
    const body = {
      person_a_id: selectedPerson.person_id,
      person_b_id: otherId,
      relationship_type_code: fd.get('relationship_type_code'),
      alignment_status_code: fd.get('alignment_status_code') || null,
      start_date: fd.get('start_date') || null,
      end_date: fd.get('end_date') || null,
      strength: fd.get('strength') ? Number(fd.get('strength')) : null,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : null,
      notes: fd.get('notes') || null,
    };
    if (!body.relationship_type_code) { setStatus('Pick a relationship type.', 'err'); return; }
    try {
      const res = await fetchJSON('/api/relationships', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus(`Created relationship ${res.relationship.relationship_id}.`, 'ok');
      relAddForm.reset();
      relOtherId.value = '';
      const detailsEl = relAddForm.closest('details');
      if (detailsEl) detailsEl.open = false;
      await selectPerson(selectedPerson.person_id);
      await loadList();
    } catch (e) {
      setStatus(`Create failed: ${e.message}`, 'err');
    }
  });
}

// ---- + Add position (inline) ----
const positionAddForm = document.getElementById('positionAddForm');
if (positionAddForm) {
  positionAddForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!selectedPerson) return;
    const fd = new FormData(positionAddForm);
    const body = {
      person_id: selectedPerson.person_id,
      issue_category_code: fd.get('issue_category_code'),
      position_label_code: fd.get('position_label_code'),
      stance_code: fd.get('stance_code') || null,
      scale_level_code: fd.get('scale_level_code'),
      region_relevance_code: fd.get('region_relevance_code') || null,
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      claim_type_code: fd.get('claim_type_code'),
      evidence_type_code: fd.get('evidence_type_code'),
      confidence_score: fd.get('confidence_score') ? Number(fd.get('confidence_score')) : 0,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : 0,
      counterevidence_present: fd.get('counterevidence_present') ? 1 : 0,
      justification_note: (fd.get('justification_note') || '').toString().trim(),
      position_notes: fd.get('position_notes') || null,
      event_id: fd.get('event_id') ? Number(fd.get('event_id')) : null,
    };
    const missing = [];
    if (!body.issue_category_code) missing.push('issue');
    if (!body.position_label_code) missing.push('position label');
    if (!body.scale_level_code) missing.push('scale');
    if (!body.claim_type_code) missing.push('claim type');
    if (!body.evidence_type_code) missing.push('evidence type');
    if (!body.confidence_score) missing.push('confidence');
    if (!body.source_id) missing.push('source');
    if (!body.justification_note) missing.push('justification');
    if (missing.length) {
      setStatus(`Missing: ${missing.join(', ')}.`, 'err');
      return;
    }
    try {
      const res = await fetchJSON('/api/positions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus(`Created position ${res.position_id}.`, 'ok');
      positionAddForm.reset();
      const det = positionAddForm.closest('details');
      if (det) det.open = false;
      await selectPerson(selectedPerson.person_id);
      await loadList();
    } catch (e) {
      setStatus(`Create failed: ${e.message}`, 'err');
    }
  });
}

// ---- Position edit dialog ----

const posEditDialog = document.getElementById('posEditDialog');
const posEditForm = document.getElementById('posEditForm');
const posEditWho = document.getElementById('posEditWho');

function closePosEditDialog() { if (posEditDialog) posEditDialog.classList.add('hidden'); }

async function openPosEditDialog(positionId) {
  let pos;
  try { pos = await fetchJSON(`/api/positions/${positionId}`); }
  catch (e) { setStatus(`Could not load position: ${e.message}`, 'err'); return; }

  // Header label: who + brief identifier.
  const who = selectedPerson ? (selectedPerson.full_name || `id ${selectedPerson.person_id}`) : '';
  posEditWho.textContent = `${who} — position ${positionId}: ${pos.position_label_code || ''} on ${pos.issue_category_code || ''}`;

  posEditForm.querySelector('[name="position_id"]').value = positionId;

  // Populate lookup selects from the global lookups cache, then set values.
  posEditForm.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
    sel.value = pos[sel.name] != null ? String(pos[sel.name]) : '';
  });

  // Sources select.
  await ensureSourcesLoaded();
  populateSourceSelects(posEditForm);
  const srcSel = posEditForm.querySelector('.sourceSelect');
  if (srcSel) srcSel.value = pos.source_id != null ? String(pos.source_id) : '';

  // Anchor-event select (mirror posEventSelect population).
  await ensureEventsLoaded();
  const evSel = posEditForm.querySelector('#posEditEventSelect');
  if (evSel) {
    while (evSel.options.length > 1) evSel.remove(1);
    for (const e of allEvents) {
      const o = document.createElement('option');
      o.value = e.event_id;
      const dates = [e.start_date, e.end_date].filter(Boolean).join('–');
      o.textContent = `${e.event_name}${dates ? ' (' + dates + ')' : ''}`;
      evSel.appendChild(o);
    }
    evSel.value = pos.event_id != null ? String(pos.event_id) : '';
  }

  posEditForm.querySelector('[name="date_start"]').value = pos.date_start || '';
  posEditForm.querySelector('[name="date_end"]').value = pos.date_end || '';
  posEditForm.querySelector('[name="justification_note"]').value = pos.justification_note || '';
  posEditForm.querySelector('[name="position_notes"]').value = pos.position_notes || '';
  posEditForm.querySelector('[name="counterevidence_present"]').checked = !!pos.counterevidence_present;

  posEditDialog.classList.remove('hidden');
}

if (posEditForm) {
  document.getElementById('posEditCancel').addEventListener('click', closePosEditDialog);
  document.getElementById('posEditCancelX').addEventListener('click', closePosEditDialog);

  posEditForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(posEditForm);
    const positionId = Number(fd.get('position_id'));
    const payload = {
      issue_category_code: fd.get('issue_category_code'),
      position_label_code: fd.get('position_label_code'),
      stance_code: fd.get('stance_code') || null,
      scale_level_code: fd.get('scale_level_code'),
      region_relevance_code: fd.get('region_relevance_code') || null,
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      claim_type_code: fd.get('claim_type_code'),
      evidence_type_code: fd.get('evidence_type_code'),
      confidence_score: fd.get('confidence_score') ? Number(fd.get('confidence_score')) : 0,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : 0,
      counterevidence_present: fd.get('counterevidence_present') ? 1 : 0,
      justification_note: (fd.get('justification_note') || '').toString().trim(),
      position_notes: fd.get('position_notes') || null,
      event_id: fd.get('event_id') ? Number(fd.get('event_id')) : null,
    };
    const missing = [];
    if (!payload.issue_category_code) missing.push('issue');
    if (!payload.position_label_code) missing.push('position label');
    if (!payload.scale_level_code) missing.push('scale');
    if (!payload.claim_type_code) missing.push('claim type');
    if (!payload.evidence_type_code) missing.push('evidence type');
    if (!payload.confidence_score) missing.push('confidence');
    if (!payload.source_id) missing.push('source');
    if (!payload.justification_note) missing.push('justification');
    if (missing.length) {
      setStatus(`Missing: ${missing.join(', ')}.`, 'err');
      return;
    }
    try {
      await fetchJSON(`/api/positions/${positionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      closePosEditDialog();
      setStatus(`Updated position ${positionId}.`, 'ok');
      if (selectedPerson) await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Update failed: ${e.message}`, 'err');
    }
  });
}

// ---- Characterization dialog ----

const charDialog = document.getElementById('charDialog');
const charDialogWho = document.getElementById('charDialogWho');
const charEventSelect = document.getElementById('charEventSelect');
const charForm = document.getElementById('charForm');
const charCancel = document.getElementById('charCancel');
const charCancelX = document.getElementById('charCancelX');

async function ensureEventsLoaded() {
  if (allEvents.length) return;
  try {
    allEvents = await fetchJSON('/api/events');
  } catch (_) {
    allEvents = [];
  }
}

async function openCharDialog(relId) {
  pendingCharRelId = relId;
  await ensureEventsLoaded();
  // Populate event select
  while (charEventSelect.options.length > 1) charEventSelect.remove(1);
  for (const e of allEvents) {
    const o = document.createElement('option');
    o.value = e.event_id;
    const dates = [e.start_date, e.end_date].filter(Boolean).join('–');
    o.textContent = `${e.event_name}${dates ? ' (' + dates + ')' : ''}`;
    charEventSelect.appendChild(o);
  }
  // Populate other lookup-driven selects inside the dialog
  charDialog.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
  });
  // Identify the pair
  let label = `relationship ${relId}`;
  if (selectedPerson) {
    const rel = (selectedPerson.relationships || []).find(r => r.relationship_id === relId);
    if (rel) {
      const other = rel.other_person_name || `id ${rel.other_person_id}`;
      label = `${selectedPerson.display_name || selectedPerson.full_name} ↔ ${other}`;
    }
  }
  charDialogWho.textContent = label;
  charForm.reset();
  populateSourceSelects(charForm.closest('div') || document);
  charDialog.classList.remove('hidden');
}

function closeCharDialog() {
  charDialog.classList.add('hidden');
  pendingCharRelId = null;
}
if (charCancel) charCancel.addEventListener('click', closeCharDialog);
if (charCancelX) charCancelX.addEventListener('click', closeCharDialog);

// ---- Relationship edit dialog ----

const relEditDialog = document.getElementById('relEditDialog');
const relEditWho = document.getElementById('relEditWho');
const relEditForm = document.getElementById('relEditForm');

async function openRelEditDialog(relId) {
  let rel;
  try { rel = await fetchJSON(`/api/relationships/${relId}`); }
  catch(e) { setStatus(`Could not load relationship: ${e.message}`, 'err'); return; }

  const low = rel.person_low_name || `id ${rel.person_low_id}`;
  const high = rel.person_high_name || `id ${rel.person_high_id}`;
  relEditWho.textContent = `${low} ↔ ${high}`;
  relEditForm.querySelector('[name="relationship_id"]').value = relId;

  relEditForm.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
    sel.value = rel[sel.name] || '';
  });

  await ensureSourcesLoaded();
  populateSourceSelects(relEditForm.closest('.modalBody') || relEditForm);
  const srcSel = relEditForm.querySelector('.sourceSelect');
  if (srcSel) srcSel.value = rel.source_id || '';

  relEditForm.querySelector('[name="start_date"]').value = rel.start_date || '';
  relEditForm.querySelector('[name="end_date"]').value = rel.end_date || '';
  relEditForm.querySelector('[name="strength"]').value = rel.strength ?? '';
  relEditForm.querySelector('[name="notes"]').value = rel.notes || '';

  relEditDialog.classList.remove('hidden');
}

function closeRelEditDialog() { relEditDialog.classList.add('hidden'); }
document.getElementById('relEditCancel').addEventListener('click', closeRelEditDialog);
document.getElementById('relEditCancelX').addEventListener('click', closeRelEditDialog);

relEditForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const fd = new FormData(relEditForm);
  const relId = Number(fd.get('relationship_id'));
  const payload = {
    relationship_type_code: fd.get('relationship_type_code'),
    start_date: fd.get('start_date') || null,
    end_date: fd.get('end_date') || null,
    strength: fd.get('strength') ? Number(fd.get('strength')) : null,
    alignment_status_code: fd.get('alignment_status_code') || null,
    source_id: fd.get('source_id') ? Number(fd.get('source_id')) : null,
    notes: fd.get('notes') || null,
  };
  try {
    await fetchJSON(`/api/relationships/${relId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    closeRelEditDialog();
    setStatus('Relationship updated.', 'ok');
    if (selectedPerson) await selectPerson(selectedPerson.person_id);
  } catch(e) {
    setStatus(`Update failed: ${e.message}`, 'err');
  }
});

if (charForm) {
  charForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!pendingCharRelId) return;
    const fd = new FormData(charForm);
    const body = {
      event_id: fd.get('event_id') ? Number(fd.get('event_id')) : null,
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      issue_category_code: fd.get('issue_category_code'),
      scale_level_code: fd.get('scale_level_code') || null,
      alignment_status_code: fd.get('alignment_status_code'),
      strength: fd.get('strength') ? Number(fd.get('strength')) : null,
      claim_type_code: fd.get('claim_type_code'),
      confidence_score: Number(fd.get('confidence_score')),
      evidence_type_code: fd.get('evidence_type_code'),
      counterevidence_present: fd.get('counterevidence_present') ? 1 : 0,
      source_id: Number(fd.get('source_id')),
      justification_note: fd.get('justification_note'),
      notes: fd.get('notes') || null,
    };
    try {
      await fetchJSON(`/api/relationships/${pendingCharRelId}/characterizations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus('Characterization added.', 'ok');
      const relId = pendingCharRelId;
      closeCharDialog();
      // Refresh and re-expand
      expandedRelId = relId;
      if (selectedPerson) await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Save failed: ${e.message}`, 'err');
    }
  });
}

// ---- Delete person ----

deleteBtn.addEventListener('click', async () => {
  if (!selectedPerson) return;
  try {
    const counts = await fetchJSON(`/api/people/${selectedPerson.person_id}/dependents`);
    deleteWho.textContent = `${selectedPerson.display_name || selectedPerson.full_name} (id ${selectedPerson.person_id})`;
    deleteCounts.innerHTML = [
      `${counts.aliases} alias(es)`,
      `${counts.positions} position(s)`,
      `${counts.relationships} relationship(s)`,
      `${counts.organization_memberships} organization membership(s)`,
      `${counts.residences} residence(s)`,
    ].map(s => `<li>${s}</li>`).join('');
    deleteDialog.classList.remove('hidden');
  } catch (e) {
    setStatus(`Could not fetch dependents: ${e.message}`, 'err');
  }
});

function closeDeleteDialog() { deleteDialog.classList.add('hidden'); }
deleteCancel.addEventListener('click', closeDeleteDialog);
deleteCancelX.addEventListener('click', closeDeleteDialog);

deleteConfirm.addEventListener('click', async () => {
  if (!selectedPerson) return;
  const pid = selectedPerson.person_id;
  try {
    await fetchJSON(`/api/people/${pid}`, { method: 'DELETE' });
    closeDeleteDialog();
    setStatus(`Deleted person ${pid}.`, 'ok');
    showEmpty();
    await loadList();
  } catch (e) {
    setStatus(`Delete failed: ${e.message}`, 'err');
  }
});

// ---- Find duplicates manually ----

findDupesBtn.addEventListener('click', async () => {
  if (!selectedPerson) return;
  try {
    const res = await fetchJSON('/api/people/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: selectedPerson.full_name,
        display_name: selectedPerson.display_name,
        birth_year: selectedPerson.birth_year,
        death_year: selectedPerson.death_year,
      }),
    });
    const cands = (res.candidates || []).filter(c => c.person_id !== selectedPerson.person_id);
    if (!cands.length) {
      setStatus('No duplicates found.', 'ok');
      dupeInline.classList.add('hidden');
      return;
    }
    renderInlineDupes(cands);
    dupeInline.classList.remove('hidden');
    setStatus(`Found ${cands.length} possible duplicate(s).`, 'ok');
  } catch (e) {
    setStatus(`Match failed: ${e.message}`, 'err');
  }
});

// ---- Search / filters ----

listSearch.addEventListener('input', () => {
  listSearchTerm = listSearch.value;
  renderList();
});
filterCoded.addEventListener('change', renderList);
filterConnected.addEventListener('change', renderList);

// ---- Init ----

(async function init() {
  try {
    lookups = await fetchJSON('/api/lookups');
    populateLookupSelects();
    await Promise.all([loadList(), ensureSourcesLoaded(), ensurePlacesLoaded(), ensureEventsLoaded()]);
    populateSourceSelects();
    populatePositionEventSelect();
    setStatus(`Ready. ${people.length} people loaded.`, 'ok');
    // Deep link from other pages: /people?person=<id>
    const linked = Number(new URLSearchParams(window.location.search).get('person'));
    if (Number.isInteger(linked) && linked > 0) await selectPerson(linked);
  } catch (e) {
    setStatus(`Init failed: ${e.message}`, 'err');
  }
})();

function populatePositionEventSelect() {
  const sel = document.getElementById('posEventSelect');
  if (!sel) return;
  while (sel.options.length > 1) sel.remove(1);
  for (const e of allEvents) {
    const o = document.createElement('option');
    o.value = e.event_id;
    const dates = [e.start_date, e.end_date].filter(Boolean).join('–');
    o.textContent = `${e.event_name}${dates ? ' (' + dates + ')' : ''}`;
    sel.appendChild(o);
  }
}


// ============================================================================
// Memberships (organizations: civic, religious, political clubs)
// ============================================================================

let allOrgs = [];
let allPlaces = [];

async function ensureOrgsLoaded(force=false) {
  if (!force && allOrgs.length) return;
  try { allOrgs = await fetchJSON('/api/organizations'); }
  catch (_) { allOrgs = []; }
}

async function ensurePlacesLoaded(force=false) {
  if (!force && allPlaces.length) return;
  try { allPlaces = await fetchJSON('/api/places'); }
  catch (_) { allPlaces = []; }
  // Populate any place selects that have already been rendered.
  for (const selId of ['membershipPlace', 'orgDialogPlace', 'residencePlace']) {
    const sel = document.getElementById(selId);
    if (!sel) continue;
    // Preserve current selection and the first "(none)" option.
    const currentVal = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    for (const p of allPlaces) {
      const o = document.createElement('option');
      o.value = p.place_id;
      o.textContent = `${p.place_name}${p.place_type_code ? ' (' + p.place_type_code + ')' : ''}`;
      sel.appendChild(o);
    }
    if (currentVal) sel.value = currentVal;
  }
}

// ---- Sources ----

let allSources = [];
let pendingSourceTarget = null; // the <select> element that triggered the source dialog

async function ensureSourcesLoaded(force=false) {
  if (!force && allSources.length) return;
  try { allSources = await fetchJSON('/api/sources'); }
  catch (_) { allSources = []; }
}

function sourceLabel(s) {
  const parts = [s.title];
  if (s.creator) parts.push(s.creator);
  if (s.date_created) parts.push(s.date_created.slice(0, 4));
  return `[${s.source_id}] ${parts.join(' — ')}`;
}

function populateSourceSelects(context=document) {
  context.querySelectorAll('select.sourceSelect').forEach(sel => {
    const cur = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    for (const s of allSources) {
      const o = document.createElement('option');
      o.value = s.source_id;
      o.textContent = sourceLabel(s);
      sel.appendChild(o);
    }
    if (cur) sel.value = cur;
  });
}

function renderMemberships(rows) {
  membershipCountEl.textContent = `(${rows.length})`;
  if (!rows.length) {
    membershipList.innerHTML = '<div class="muted">No memberships yet.</div>';
    return;
  }
  membershipList.innerHTML = rows.map(m => {
    const dates = [m.date_start, m.date_end].filter(Boolean).join('–');
    const src = m.source_id ? allSources.find(s => s.source_id === m.source_id) : null;
    const srcLabel = src ? src.title.slice(0, 50) + (src.title.length > 50 ? '…' : '') : '';
    return `
      <div class="rowItem">
        <div class="rowItemMain">
          <strong>${escapeHtml(m.organization_name || '(unnamed)')}</strong>
          <span class="rowItemMeta">
            ${escapeHtml(m.org_type_code || '')}
            ${m.role ? ' · ' + escapeHtml(m.role) : ''}
            ${dates ? ' · ' + escapeHtml(dates) : ''}
            ${m.place_name ? ' · 📍 ' + escapeHtml(m.place_name) : ''}
            ${srcLabel ? ' · 📄 ' + escapeHtml(srcLabel) : ''}
          </span>
          ${m.notes ? `<div class="rowItemMeta">${escapeHtml(m.notes)}</div>` : ''}
        </div>
        <div class="rowItemActions">
          <button type="button" class="smallBtn" data-action="edit-membership" data-id="${m.person_org_id}">✎</button>
          <button type="button" class="smallBtn danger" data-action="delete-membership" data-id="${m.person_org_id}">×</button>
        </div>
      </div>
    `;
  }).join('');
  // ... rest of the function (delete listeners) stays the same

  membershipList.querySelectorAll('button[data-action="edit-membership"]').forEach(b => {
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openMembershipEditDialog(Number(b.dataset.id));
    });
  });
  membershipList.querySelectorAll('button[data-action="delete-membership"]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = Number(b.dataset.id);
      if (!confirm('Remove this membership?')) return;
      try {
        await fetchJSON(`/api/memberships/${id}`, { method: 'DELETE' });
        setStatus(`Membership ${id} removed.`, 'ok');
        if (selectedPerson) await selectPerson(selectedPerson.person_id);
      } catch (e) {
        setStatus(`Delete failed: ${e.message}`, 'err');
      }
    });
  });
}

// ---- Person Sources ----

function renderPersonSources(rows) {
  personSourcesCountEl.textContent = `(${rows.length})`;
  if (!rows.length) {
    personSourcesList.innerHTML = '<div class="muted">No sources associated yet.</div>';
    return;
  }
  personSourcesList.innerHTML = rows.map(ps => {
    const year = ps.date_created ? ps.date_created.slice(0, 4) : '';
    const meta = [ps.creator, year].filter(Boolean).join(', ');
    return `
      <div class="rowItem">
        <div class="rowItemMain">
          <strong>📄 ${escapeHtml(ps.title || '(untitled)')}</strong>
          ${meta ? `<span class="rowItemMeta">${escapeHtml(meta)}</span>` : ''}
          ${ps.notes ? `<div class="rowItemMeta">${escapeHtml(ps.notes)}</div>` : ''}
        </div>
        <div class="rowItemActions">
          <button type="button" class="smallBtn danger" data-action="delete-person-source" data-id="${ps.person_source_id}">×</button>
        </div>
      </div>
    `;
  }).join('');
  personSourcesList.querySelectorAll('button[data-action="delete-person-source"]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = Number(b.dataset.id);
      if (!confirm('Remove this source association?')) return;
      try {
        await fetchJSON(`/api/person_sources/${id}`, { method: 'DELETE' });
        setStatus('Source association removed.', 'ok');
        if (selectedPerson) await selectPerson(selectedPerson.person_id);
      } catch (e) {
        setStatus(`Delete failed: ${e.message}`, 'err');
      }
    });
  });
}

const personSourcesAddForm = document.getElementById('personSourcesAddForm');
if (personSourcesAddForm) {
  personSourcesAddForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!selectedPerson) return;
    const fd = new FormData(personSourcesAddForm);
    const sourceId = fd.get('source_id');
    if (!sourceId) { setStatus('Select a source.', 'err'); return; }
    const body = {
      source_id: Number(sourceId),
      notes: fd.get('notes') || null,
    };
    try {
      await fetchJSON(`/api/people/${selectedPerson.person_id}/sources`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus('Source associated.', 'ok');
      personSourcesAddForm.reset();
      const det = personSourcesAddForm.closest('details');
      if (det) det.open = false;
      await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Save failed: ${e.message}`, 'err');
    }
  });
}

// ---- Residences ----

function renderResidences(rows) {
  residenceCountEl.textContent = `(${rows.length})`;
  if (!rows.length) {
    residenceList.innerHTML = '<div class="muted">No residences yet.</div>';
    return;
  }
  residenceList.innerHTML = rows.map(r => {
    const dates = [r.date_start, r.date_end].filter(Boolean).join('–');
    return `
      <div class="rowItem">
        <div class="rowItemMain">
          <strong>📍 ${escapeHtml(r.place_name || '(unknown place)')}</strong>
          <span class="rowItemMeta">
            ${escapeHtml(r.residence_type_code || '')}
            ${dates ? ' · ' + escapeHtml(dates) : ''}
          </span>
          ${r.notes ? `<div class="rowItemMeta">${escapeHtml(r.notes)}</div>` : ''}
        </div>
        <div class="rowItemActions">
          <button type="button" class="smallBtn" data-action="edit-residence" data-id="${r.residence_id}">✎</button>
          <button type="button" class="smallBtn danger" data-action="delete-residence" data-id="${r.residence_id}">×</button>
        </div>
      </div>
    `;
  }).join('');
  residenceList.querySelectorAll('button[data-action="edit-residence"]').forEach(b => {
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openResidenceEditDialog(Number(b.dataset.id));
    });
  });
  residenceList.querySelectorAll('button[data-action="delete-residence"]').forEach(b => {
    b.addEventListener('click', async () => {
      const id = Number(b.dataset.id);
      if (!confirm('Remove this residence record?')) return;
      try {
        await fetchJSON(`/api/residences/${id}`, { method: 'DELETE' });
        setStatus('Residence removed.', 'ok');
        if (selectedPerson) await selectPerson(selectedPerson.person_id);
      } catch (e) {
        setStatus(`Delete failed: ${e.message}`, 'err');
      }
    });
  });
}

// --- Residences add form ---

const residenceAddForm = document.getElementById('residenceAddForm');
if (residenceAddForm) {
  residenceAddForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!selectedPerson) return;
    const fd = new FormData(residenceAddForm);
    const placeId = fd.get('place_id');
    if (!placeId) { setStatus('Select a place.', 'err'); return; }
    const body = {
      place_id: Number(placeId),
      residence_type_code: fd.get('residence_type_code') || 'household',
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : null,
      notes: fd.get('notes') || null,
    };
    try {
      await fetchJSON(`/api/people/${selectedPerson.person_id}/residences`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus('Residence added.', 'ok');
      residenceAddForm.reset();
      const det = residenceAddForm.closest('details');
      if (det) det.open = false;
      await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Save failed: ${e.message}`, 'err');
    }
  });
}

// --- "+  New organization…" inline dialog ---

const membershipAddForm = document.getElementById('membershipAddForm');
const orgSearch = document.getElementById('orgSearch');
const orgIdInput = document.getElementById('orgId');
const orgAuto = document.getElementById('orgAuto');

function renderOrgAuto(matches) {
  if (!matches.length) {
    orgAuto.classList.remove('open');
    orgAuto.innerHTML = '';
    return;
  }
  orgAuto.classList.add('open');
  orgAuto.innerHTML = matches.slice(0, 20).map(o => `
    <div class="acItem" data-id="${o.organization_id}">
      ${escapeHtml(o.name)}
      <span class="muted">(${escapeHtml(o.org_type_code || '—')}; ${o.member_count || 0} members)</span>
    </div>
  `).join('');
  orgAuto.querySelectorAll('.acItem').forEach(it => {
    it.addEventListener('mousedown', ev => {
      ev.preventDefault();
      const oid = Number(it.dataset.id);
      const found = allOrgs.find(o => o.organization_id === oid);
      orgIdInput.value = oid;
      orgSearch.value = found ? found.name : `id ${oid}`;
      orgAuto.classList.remove('open');
    });
  });
}

if (orgSearch) {
  orgSearch.addEventListener('focus', () => { ensureOrgsLoaded(); ensurePlacesLoaded(); });
  orgSearch.addEventListener('input', () => {
    const q = orgSearch.value.trim().toLowerCase();
    orgIdInput.value = '';
    if (!q) { renderOrgAuto([]); return; }
    const hits = allOrgs.filter(o => (o.name || '').toLowerCase().includes(q));
    renderOrgAuto(hits);
  });
  orgSearch.addEventListener('blur', () => {
    setTimeout(() => orgAuto.classList.remove('open'), 150);
  });
}

if (membershipAddForm) {
  membershipAddForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (!selectedPerson) return;
    const oid = Number(orgIdInput.value || 0);
    if (!oid) { setStatus('Pick an organization (or create a new one).', 'err'); return; }
    const fd = new FormData(membershipAddForm);
    const body = {
      organization_id: oid,
      role: fd.get('role') || null,
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : null,
      notes: fd.get('notes') || null,
      place_id: fd.get('place_id') ? Number(fd.get('place_id')) : null,
    };
    try {
      await fetchJSON(`/api/people/${selectedPerson.person_id}/memberships`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus('Membership added.', 'ok');
      membershipAddForm.reset();
      orgIdInput.value = '';
      const det = membershipAddForm.closest('details');
      if (det) det.open = false;
      await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Save failed: ${e.message}`, 'err');
    }
  });
}

// --- "+ New organization…" inline dialog ---

const newOrgBtn = document.getElementById('newOrgBtn');
const orgDialog = document.getElementById('orgDialog');
const orgCreateForm = document.getElementById('orgCreateForm');
const orgCancel = document.getElementById('orgCancel');
const orgCancelX = document.getElementById('orgCancelX');

function openOrgDialog() {
  ensurePlacesLoaded();
  // Populate org_type select from lookups (only first time / each open is fine)
  orgDialog.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
  });
  orgCreateForm.reset();
  orgDialog.classList.remove('hidden');
  setTimeout(() => orgCreateForm.querySelector('input[name="name"]').focus(), 50);
}
function closeOrgDialog() { orgDialog.classList.add('hidden'); }
if (newOrgBtn) newOrgBtn.addEventListener('click', openOrgDialog);
if (orgCancel) orgCancel.addEventListener('click', closeOrgDialog);
if (orgCancelX) orgCancelX.addEventListener('click', closeOrgDialog);

if (orgCreateForm) {
  orgCreateForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    const fd = new FormData(orgCreateForm);
    const body = {
      name: (fd.get('name') || '').toString().trim(),
      org_type_code: fd.get('org_type_code') || null,
      place_id: fd.get('place_id') ? Number(fd.get('place_id')) : null,
      start_date: fd.get('start_date') || null,
      end_date: fd.get('end_date') || null,
      notes: fd.get('notes') || null,
    };
    if (!body.name) { setStatus('Name is required.', 'err'); return; }
    try {
      const created = await fetchJSON('/api/organizations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus(`Created organization "${created.name}" (id ${created.organization_id}).`, 'ok');
      await ensureOrgsLoaded(true);
      // Auto-pick it in the membership form.
      orgIdInput.value = created.organization_id;
      orgSearch.value = created.name;
      closeOrgDialog();
      // Make sure the membership add panel is open.
      const det = membershipAddForm.closest('details');
      if (det) det.open = true;
    } catch (e) {
      setStatus(`Create failed: ${e.message}`, 'err');
    }
  });
}

// ============================================================================
// Source creation dialog
// ============================================================================

const sourceDialog = document.getElementById('sourceDialog');
const sourceCreateForm = document.getElementById('sourceCreateForm');
const sourceCancel = document.getElementById('sourceCancel');
const sourceCancelX = document.getElementById('sourceCancelX');

function openSourceDialog(targetSelect) {
  pendingSourceTarget = targetSelect || null;
  // Populate source_type lookup inside the dialog
  sourceDialog.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
  });
  sourceCreateForm.reset();
  sourceDialog.classList.remove('hidden');
  setTimeout(() => sourceCreateForm.querySelector('input[name="title"]').focus(), 50);
}

function closeSourceDialog() { sourceDialog.classList.add('hidden'); }
if (sourceCancel)  sourceCancel.addEventListener('click', closeSourceDialog);
if (sourceCancelX) sourceCancelX.addEventListener('click', closeSourceDialog);

// Wire up every "+ New source…" button (both now and when new ones appear)
document.addEventListener('click', ev => {
  if (ev.target.classList.contains('sourcePickBtn')) {
    const form = ev.target.closest('form');
    const sel = form ? form.querySelector('select.sourceSelect') : null;
    openSourceDialog(sel);
  }
});

if (sourceCreateForm) {
  sourceCreateForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    const fd = new FormData(sourceCreateForm);
    const body = {
      title: (fd.get('title') || '').toString().trim(),
      source_type_code: fd.get('source_type_code') || null,
      creator: fd.get('creator') || null,
      date_created: fd.get('date_created') || null,
      archive: fd.get('archive') || null,
      collection: fd.get('collection') || null,
      box_folder: fd.get('box_folder') || null,
      url: fd.get('url') || null,
      citation_full: fd.get('citation_full') || null,
      notes: fd.get('notes') || null,
    };
    if (!body.title) { setStatus('Title is required.', 'err'); return; }
    if (!body.source_type_code) { setStatus('Source type is required.', 'err'); return; }
    try {
      const created = await fetchJSON('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setStatus(`Created source "${created.title}" (id ${created.source_id}).`, 'ok');
      await ensureSourcesLoaded(true);
      populateSourceSelects();
      // Auto-select the new source in whichever form triggered the dialog
      if (pendingSourceTarget) {
        pendingSourceTarget.value = created.source_id;
      }
      closeSourceDialog();
    } catch (e) {
      setStatus(`Create source failed: ${e.message}`, 'err');
    }
  });
}

// ---- Membership edit dialog ----

const membershipEditDialog = document.getElementById('membershipEditDialog');
const membershipEditForm = document.getElementById('membershipEditForm');
const membershipEditWho = document.getElementById('membershipEditWho');
const membershipEditOrgSearch = document.getElementById('membershipEditOrgSearch');
const membershipEditOrgIdInput = document.getElementById('membershipEditOrgId');
const membershipEditOrgAuto = document.getElementById('membershipEditOrgAuto');

function closeMembershipEditDialog() {
  if (membershipEditDialog) membershipEditDialog.classList.add('hidden');
  if (membershipEditOrgAuto) membershipEditOrgAuto.classList.remove('open');
}

function renderMembershipEditOrgAuto(matches) {
  if (!membershipEditOrgAuto) return;
  if (!matches.length) {
    membershipEditOrgAuto.classList.remove('open');
    membershipEditOrgAuto.innerHTML = '';
    return;
  }
  membershipEditOrgAuto.classList.add('open');
  membershipEditOrgAuto.innerHTML = matches.slice(0, 20).map(o => `
    <div class="acItem" data-id="${o.organization_id}">
      ${escapeHtml(o.name)}
      <span class="muted">(${escapeHtml(o.org_type_code || '—')})</span>
    </div>
  `).join('');
  membershipEditOrgAuto.querySelectorAll('.acItem').forEach(it => {
    it.addEventListener('mousedown', ev => {
      ev.preventDefault();
      const oid = Number(it.dataset.id);
      const found = allOrgs.find(o => o.organization_id === oid);
      membershipEditOrgIdInput.value = oid;
      membershipEditOrgSearch.value = found ? found.name : `id ${oid}`;
      membershipEditOrgAuto.classList.remove('open');
    });
  });
}

if (membershipEditOrgSearch) {
  membershipEditOrgSearch.addEventListener('focus', () => { ensureOrgsLoaded(); });
  membershipEditOrgSearch.addEventListener('input', () => {
    const q = membershipEditOrgSearch.value.trim().toLowerCase();
    membershipEditOrgIdInput.value = '';
    if (!q) { renderMembershipEditOrgAuto([]); return; }
    const hits = allOrgs.filter(o => (o.name || '').toLowerCase().includes(q));
    renderMembershipEditOrgAuto(hits);
  });
  membershipEditOrgSearch.addEventListener('blur', () => {
    setTimeout(() => membershipEditOrgAuto && membershipEditOrgAuto.classList.remove('open'), 150);
  });
}

async function openMembershipEditDialog(personOrgId) {
  let m;
  try { m = await fetchJSON(`/api/memberships/${personOrgId}`); }
  catch (e) { setStatus(`Could not load membership: ${e.message}`, 'err'); return; }

  await ensureOrgsLoaded();
  await ensureSourcesLoaded();

  const who = selectedPerson ? (selectedPerson.full_name || `id ${selectedPerson.person_id}`) : (m.person_name || '');
  membershipEditWho.textContent = `${who} — membership ${personOrgId}`;

  membershipEditForm.querySelector('[name="person_org_id"]').value = personOrgId;
  membershipEditOrgIdInput.value = m.organization_id != null ? String(m.organization_id) : '';
  membershipEditOrgSearch.value = m.organization_name || (m.organization_id ? `id ${m.organization_id}` : '');
  membershipEditOrgAuto.classList.remove('open');
  membershipEditOrgAuto.innerHTML = '';

  membershipEditForm.querySelector('[name="role"]').value = m.role || '';
  membershipEditForm.querySelector('[name="date_start"]').value = m.date_start || '';
  membershipEditForm.querySelector('[name="date_end"]').value = m.date_end || '';
  membershipEditForm.querySelector('[name="notes"]').value = m.notes || '';

  populateSourceSelects(membershipEditForm);
  const srcSel = membershipEditForm.querySelector('.sourceSelect');
  if (srcSel) srcSel.value = m.source_id != null ? String(m.source_id) : '';

  membershipEditDialog.classList.remove('hidden');
}

if (membershipEditForm) {
  document.getElementById('membershipEditCancel').addEventListener('click', closeMembershipEditDialog);
  document.getElementById('membershipEditCancelX').addEventListener('click', closeMembershipEditDialog);

  membershipEditForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(membershipEditForm);
    const personOrgId = Number(fd.get('person_org_id'));
    const oid = Number(membershipEditOrgIdInput.value || 0);
    if (!oid) { setStatus('Pick an organization.', 'err'); return; }
    const payload = {
      organization_id: oid,
      role: fd.get('role') || null,
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : null,
      notes: fd.get('notes') || null,
    };
    try {
      await fetchJSON(`/api/memberships/${personOrgId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      closeMembershipEditDialog();
      setStatus(`Updated membership ${personOrgId}.`, 'ok');
      if (selectedPerson) await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Update failed: ${e.message}`, 'err');
    }
  });
}

// ---- Residence edit dialog ----

const residenceEditDialog = document.getElementById('residenceEditDialog');
const residenceEditForm = document.getElementById('residenceEditForm');
const residenceEditWho = document.getElementById('residenceEditWho');
const residenceEditPlaceSel = document.getElementById('residenceEditPlace');

function closeResidenceEditDialog() {
  if (residenceEditDialog) residenceEditDialog.classList.add('hidden');
}

function populateResidenceEditPlaceSelect(currentPlaceId) {
  if (!residenceEditPlaceSel) return;
  while (residenceEditPlaceSel.options.length > 1) residenceEditPlaceSel.remove(1);
  for (const p of allPlaces) {
    const o = document.createElement('option');
    o.value = p.place_id;
    o.textContent = p.place_name || `id ${p.place_id}`;
    residenceEditPlaceSel.appendChild(o);
  }
  residenceEditPlaceSel.value = currentPlaceId != null ? String(currentPlaceId) : '';
}

async function openResidenceEditDialog(residenceId) {
  let r;
  try { r = await fetchJSON(`/api/residences/${residenceId}`); }
  catch (e) { setStatus(`Could not load residence: ${e.message}`, 'err'); return; }

  await ensurePlacesLoaded();
  await ensureSourcesLoaded();

  const who = selectedPerson ? (selectedPerson.full_name || `id ${selectedPerson.person_id}`) : (r.person_name || '');
  residenceEditWho.textContent = `${who} — residence ${residenceId}`;

  residenceEditForm.querySelector('[name="residence_id"]').value = residenceId;
  populateResidenceEditPlaceSelect(r.place_id);

  // Lookups (residence_type)
  residenceEditForm.querySelectorAll('select[data-lookup]').forEach(sel => {
    const key = sel.getAttribute('data-lookup');
    const items = lookups[key] || [];
    while (sel.options.length > 1) sel.remove(1);
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.code;
      o.textContent = `${it.label} (${it.code})`;
      sel.appendChild(o);
    }
    sel.value = r[sel.name] != null ? String(r[sel.name]) : '';
  });

  residenceEditForm.querySelector('[name="date_start"]').value = r.date_start || '';
  residenceEditForm.querySelector('[name="date_end"]').value = r.date_end || '';
  residenceEditForm.querySelector('[name="notes"]').value = r.notes || '';

  populateSourceSelects(residenceEditForm);
  const srcSel = residenceEditForm.querySelector('.sourceSelect');
  if (srcSel) srcSel.value = r.source_id != null ? String(r.source_id) : '';

  residenceEditDialog.classList.remove('hidden');
}

if (residenceEditForm) {
  document.getElementById('residenceEditCancel').addEventListener('click', closeResidenceEditDialog);
  document.getElementById('residenceEditCancelX').addEventListener('click', closeResidenceEditDialog);

  residenceEditForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(residenceEditForm);
    const residenceId = Number(fd.get('residence_id'));
    const placeId = fd.get('place_id');
    if (!placeId) { setStatus('Select a place.', 'err'); return; }
    const payload = {
      place_id: Number(placeId),
      residence_type_code: fd.get('residence_type_code') || 'household',
      date_start: fd.get('date_start') || null,
      date_end: fd.get('date_end') || null,
      source_id: fd.get('source_id') ? Number(fd.get('source_id')) : null,
      notes: fd.get('notes') || null,
    };
    try {
      await fetchJSON(`/api/residences/${residenceId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      closeResidenceEditDialog();
      setStatus(`Updated residence ${residenceId}.`, 'ok');
      if (selectedPerson) await selectPerson(selectedPerson.person_id);
    } catch (e) {
      setStatus(`Update failed: ${e.message}`, 'err');
    }
  });
}

