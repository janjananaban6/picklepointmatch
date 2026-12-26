/* Standalone Start Screen controller. The queueing workspace lives in queueing.html. */
(function () {
  'use strict';
  const ORGANIZER_STORAGE_SUFFIX = String(window.PPM_ORGANIZER_ID || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const STATE_KEY = `pickleq_v11_state${ORGANIZER_STORAGE_SUFFIX ? `_${ORGANIZER_STORAGE_SUFFIX}` : ''}`;
  const LEGACY_STATE_KEYS = ORGANIZER_STORAGE_SUFFIX ? [] : ['pickleq_v10_state', 'pickleq_v9_state', 'pickleq_v8_state', 'pickleq_v7_state', 'pickleq_v6_state'];
  const SAVED_AT_KEY = `${STATE_KEY}_saved_at`;
  const PENDING_SYNC_KEY = `${STATE_KEY}_pending_sync`;
  const PENDING_START_CONFIG_KEY = 'picklepoint.pending-live-queue-start-config';
  const $ = id => document.getElementById(id);

  let currentState = null;
  let activeSessions = [];
  let sharedStateRevision = 0;
  let stateCheckComplete = false;
  let isNavigating = false;
  let sharedStateSource = null;
  let locationSuggestTimer = 0;
  let locationSuggestController = null;
  let locationSuggestRequestId = 0;
  let locationSuggestFeatures = [];
  let locationSuggestActiveIndex = -1;
  let locationSuggestLastRequestAt = 0;
  let registeredCourtLocationCache = null;
  let registeredCourtLocationCacheAt = 0;

  const PH_LOCATION_BOUNDS = { minLat: 4.0, maxLat: 22.4, minLon: 115.5, maxLon: 128.6 };
  function readLocalState() {
    for (const key of [STATE_KEY, ...LEGACY_STATE_KEYS]) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      } catch (_) {}
    }
    return null;
  }

  function sessionId(state) { return String(state && state.sessionId || '').trim(); }

  function sessionIdentityDiffers(a, b) {
    const first = sessionId(a);
    const second = sessionId(b);
    return (!!first || !!second) && first !== second;
  }

  function isEndedSession(state) {
    return !!(state && state.sessionActive === false && state.sessionEndedAt);
  }

  function persistRemoteState(state, updatedAt) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      const timestamp = Date.parse(updatedAt || '') || Date.now();
      localStorage.setItem(SAVED_AT_KEY, String(timestamp));
      localStorage.removeItem(PENDING_SYNC_KEY);
    } catch (_) {}
  }

  function readLocalPendingIsNewer(remoteUpdatedAt) {
    try {
      const savedAt = Number(localStorage.getItem(SAVED_AT_KEY)) || 0;
      const pendingAt = Number(localStorage.getItem(PENDING_SYNC_KEY)) || 0;
      const remoteAt = Date.parse(remoteUpdatedAt || '') || 0;
      return pendingAt > 0 && pendingAt === savedAt && savedAt > remoteAt;
    } catch (_) {
      return false;
    }
  }

  function hasExistingQueue(state) {
    if (!state || typeof state !== 'object') return false;
    if (isEndedSession(state)) return false;
    return !!(state.sessionActive ||
      (Array.isArray(state.players) && state.players.length) ||
      (Array.isArray(state.left) && state.left.length) ||
      (Array.isArray(state.queue) && state.queue.length) ||
      (Array.isArray(state.courts) && state.courts.length) ||
      (Array.isArray(state.logs) && state.logs.length));
  }

  function getPrefix(dupr) {
    return dupr ? '(DUPR MATCH)' : '(NON DUPR MATCH)';
  }

  function escapeSessionNamePreviewText(value) {
    return String(value).replace(/[&<>\"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;', "'": '&#39;'
    }[character]));
  }

  function renderSessionNamePreview() {
    const input = $('liveQueueSessionName');
    const preview = $('liveQueueSessionNamePreview');
    if (!input || !preview) return;

    const value = String(input.value || '');
    const match = value.match(/^(\s*)(\((?:NON\s+)?DUPR\s+(?:RATED|MATCH)\))/i);
    const content = match
      ? `${escapeSessionNamePreviewText(match[1])}<span class="live-queue-session-name-prefix">${escapeSessionNamePreviewText(match[2])}</span>${escapeSessionNamePreviewText(value.slice(match[0].length))}`
      : escapeSessionNamePreviewText(value);
    preview.innerHTML = `<span class="live-queue-session-name-preview-content">${content}</span>`;

    const inputStyle = window.getComputedStyle(input);
    preview.style.font = inputStyle.font;
    preview.style.letterSpacing = inputStyle.letterSpacing;
    preview.style.textTransform = inputStyle.textTransform;
    preview.style.color = "#18383e";
    preview.style.paddingLeft = inputStyle.paddingLeft;
    preview.style.paddingRight = inputStyle.paddingRight;
    const previewContent = preview.firstElementChild;
    if (previewContent) previewContent.style.transform = `translateX(${-input.scrollLeft}px)`;
  }

  function syncSessionName() {
    const input = $('liveQueueSessionName');
    if (!input) return;
    const prefix = getPrefix(!!$('liveQueueDupr')?.checked);
    const current = String(input.value || '').trim();
    const suffix = current.replace(/^\((?:NON )?DUPR MATCH\)\s*/i, '').trim();
    const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    const autoName = !suffix || /^Open Play(?:\s*[—-]\s*[A-Za-z]{3}\s+\d{1,2},?\s+\d{4})?$/i.test(suffix);
    const nextSuffix = autoName ? `Open Play — ${today}` : suffix;
    input.value = `${prefix} ${nextSuffix}`;
    input.dataset.lastValidSuffix = nextSuffix;
    renderSessionNamePreview();
  }

  function enforceSessionPrefix() {
    const input = $('liveQueueSessionName');
    if (!input) return;
    const prefix = `${getPrefix(!!$('liveQueueDupr')?.checked)} `;
    const raw = String(input.value || '');
    let suffix = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw.replace(/^\s*\([^)]*\)\s*/, '');
    suffix = suffix.replace(/\s*\((?:NON )?DUPR MATCH\)\s*/ig, ' ').replace(/^\s+/, '');
    const next = suffix ? `${prefix}${suffix}` : prefix;
    if (raw !== next) {
      const oldStart = input.selectionStart ?? raw.length;
      input.value = next;
      try {
        const caret = Math.max(prefix.length, Math.min(next.length, oldStart));
        input.setSelectionRange(caret, caret);
      } catch (_) {}
    }
    input.dataset.lastValidSuffix = suffix || input.dataset.lastValidSuffix || 'Open Play';
    renderSessionNamePreview();
  }

  function setGroupActive(selector, button) {
    document.querySelectorAll(selector).forEach(item => {
      const active = item === button;
      item.classList.toggle('active', active);
      item.setAttribute('aria-pressed', String(active));
    });
  }

  function normalizeSelectedLocationCoordinates(value) {
    let source = value;
    if (typeof source === 'string') {
      try { source = JSON.parse(source); } catch (_) { return null; }
    }
    if (!source || typeof source !== 'object') return null;
    const lat = Number(source.lat ?? source.latitude);
    const lon = Number(source.lon ?? source.lng ?? source.longitude);
    const insidePhilippines = Number.isFinite(lat) && Number.isFinite(lon) &&
      lat >= PH_LOCATION_BOUNDS.minLat && lat <= PH_LOCATION_BOUNDS.maxLat &&
      lon >= PH_LOCATION_BOUNDS.minLon && lon <= PH_LOCATION_BOUNDS.maxLon;
    if (!insidePhilippines) return null;
    const countrycode = String(source.countrycode || source.countryCode || 'PH').toUpperCase();
    if (countrycode !== 'PH') return null;
    return {
      lat,
      lon,
      label: String(source.label || source.name || '').trim(),
      name: String(source.name || '').trim(),
      countrycode: 'PH',
      source: String(source.source || 'photon')
    };
  }

  function getSelectedLocationCoordinates() {
    return normalizeSelectedLocationCoordinates($('liveQueueDuprLocationCoordinates')?.value || '');
  }

  function setSelectedLocationCoordinates(value) {
    const hidden = $('liveQueueDuprLocationCoordinates');
    if (!hidden) return;
    const normalized = normalizeSelectedLocationCoordinates(value);
    hidden.value = normalized ? JSON.stringify(normalized) : '';
  }

  function hideLocationSuggestions() {
    const list = $('liveQueueDuprLocationSuggestions');
    const input = $('liveQueueDuprLocation');
    if (list) {
      list.hidden = true;
      list.innerHTML = '';
    }
    if (input) input.setAttribute('aria-expanded', 'false');
    locationSuggestFeatures = [];
    locationSuggestActiveIndex = -1;
  }

  function showLocationMessage(title, message) {
    const list = $('liveQueueDuprLocationSuggestions');
    const input = $('liveQueueDuprLocation');
    if (!list || !input) return;
    list.innerHTML = `<div class="live-queue-location-message"><strong>${escapeLocationText(title)}</strong>${escapeLocationText(message)}</div>`;
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    locationSuggestFeatures = [];
    locationSuggestActiveIndex = -1;
  }

  function escapeLocationText(value) {
    return String(value || '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  }

  function normalizeLocationSearchText(value) {
    return String(value || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  }

  function renderLocationSuggestions(features) {
    const list = $('liveQueueDuprLocationSuggestions');
    const input = $('liveQueueDuprLocation');
    if (!list || !input) return;
    const pinReadyFeatures = (Array.isArray(features) ? features : []).filter(feature => !!normalizeSelectedLocationCoordinates(feature));
    locationSuggestFeatures = pinReadyFeatures;
    locationSuggestActiveIndex = -1;
    if (!pinReadyFeatures.length) {
      showLocationMessage('No registered court matched', 'Try the registered court name or part of its dashboard location.');
      return;
    }
    list.innerHTML = pinReadyFeatures.map((feature, index) => `
      <button type="button" class="live-queue-location-option" role="option" aria-selected="false" data-location-option="${index}">
        <strong>${escapeLocationText(feature.name)}</strong>
        <small>${escapeLocationText(feature.address || feature.label)}</small>
        <em>Dashboard registered court · Map pin</em>
      </button>`).join('');
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function registeredCourtLocationFeature(court) {
    if (!court || typeof court !== 'object') return null;
    const coordinates = normalizeSelectedLocationCoordinates(court.locationCoordinates || court.coordinates || court);
    if (!coordinates) return null;
    const name = String(court.name || '').trim();
    const address = String(court.location || court.address || '').trim();
    if (!name || !address) return null;
    const normalizedName = normalizeLocationSearchText(name);
    const normalizedAddress = normalizeLocationSearchText(address);
    const label = normalizedAddress.startsWith(normalizedName) ? address : `${name}, ${address}`;
    return {
      ...coordinates,
      name,
      address,
      label,
      countrycode: 'PH',
      source: 'registered-dashboard-court',
      courtId: String(court.id || '')
    };
  }

  async function loadRegisteredCourtLocationFeatures(signal) {
    const cacheIsFresh = Array.isArray(registeredCourtLocationCache) && Date.now() - registeredCourtLocationCacheAt < 15000;
    if (cacheIsFresh) return registeredCourtLocationCache;

    const response = await fetch(`/api/organizer-dashboard/courts?_=${Date.now()}`, {
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      signal,
      cache: 'no-store'
    });
    if (!response.ok) throw new Error(`Registered court lookup failed (${response.status}).`);
    const payload = await response.json();
    if (!Array.isArray(payload?.registeredCourts)) throw new Error('Registered court directory response is invalid.');

    registeredCourtLocationCache = payload.registeredCourts
      .map(registeredCourtLocationFeature)
      .filter(Boolean);
    registeredCourtLocationCacheAt = Date.now();
    return registeredCourtLocationCache;
  }

  async function searchRegisteredCourtLocations(query, requestId) {
    const input = $('liveQueueDuprLocation');
    if (!input || input.disabled) return;
    if (locationSuggestController) locationSuggestController.abort();
    const controller = new AbortController();
    locationSuggestController = controller;
    const delay = Math.max(0, 350 - (Date.now() - locationSuggestLastRequestAt));
    if (delay) await new Promise(resolve => window.setTimeout(resolve, delay));
    if (controller.signal.aborted || requestId !== locationSuggestRequestId || String(input.value || '').trim() !== query) return;

    locationSuggestLastRequestAt = Date.now();
    try {
      const registeredCourts = await loadRegisteredCourtLocationFeatures(controller.signal);
      if (controller.signal.aborted || requestId !== locationSuggestRequestId || String(input.value || '').trim() !== query) return;
      if (!registeredCourts.length) {
        showLocationMessage('No registered courts with map pins yet', 'Register a court and save its location pin in Dashboard → Courts & Locations.');
        return;
      }

      const normalizedQuery = normalizeLocationSearchText(query);
      const terms = normalizedQuery.split(' ').filter(term => term.length > 1 && !['the', 'and', 'for', 'philippines', 'pickleball', 'court', 'courts', 'venue', 'venues', 'club', 'clubs'].includes(term));
      const requiredMatches = terms.length <= 1 ? 1 : Math.max(1, Math.ceil(terms.length * 0.5));
      const matches = registeredCourts.filter(feature => {
        if (!normalizedQuery) return true;
        const searchable = normalizeLocationSearchText(`${feature.name} ${feature.address}`);
        if (searchable.includes(normalizedQuery)) return true;
        if (!terms.length) return true;
        return terms.filter(term => searchable.includes(term)).length >= requiredMatches;
      });
      renderLocationSuggestions(matches);
    } catch (error) {
      if (error?.name === 'AbortError' || requestId !== locationSuggestRequestId) return;
      showLocationMessage('Registered courts unavailable', 'Refresh the session page or check your organizer connection, then try again.');
    }
  }

  function queueRegisteredCourtLocationSearch(rawQuery) {
    const input = $('liveQueueDuprLocation');
    const query = String(rawQuery || '').trim();
    locationSuggestRequestId += 1;
    const requestId = locationSuggestRequestId;
    window.clearTimeout(locationSuggestTimer);
    if (locationSuggestController) locationSuggestController.abort();
    if (!input || input.disabled) {
      hideLocationSuggestions();
      return;
    }
    showLocationMessage('Loading registered courts…', 'Only courts registered in Dashboard → Courts & Locations are available.');
    locationSuggestTimer = window.setTimeout(() => searchRegisteredCourtLocations(query, requestId), 250);
  }

  function chooseRegisteredCourtLocation(index) {
    const feature = locationSuggestFeatures[index];
    const input = $('liveQueueDuprLocation');
    if (!feature || !input || input.disabled) return;
    input.value = feature.label;
    setSelectedLocationCoordinates(feature);
    input.dataset.locationSelected = 'true';
    input.setCustomValidity('');
    hideLocationSuggestions();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function bindRegisteredCourtAutocomplete() {
    const picker = $('liveQueueLocationPicker');
    const input = $('liveQueueDuprLocation');
    const list = $('liveQueueDuprLocationSuggestions');
    if (!picker || !input || !list || picker.dataset.autocompleteBound === 'true') return;
    picker.dataset.autocompleteBound = 'true';

    input.addEventListener('input', () => {
      setSelectedLocationCoordinates(null);
      input.dataset.locationSelected = 'false';
      input.setCustomValidity('');
      queueRegisteredCourtLocationSearch(input.value);
    });
    input.addEventListener('focus', () => {
      if (!getSelectedLocationCoordinates()) queueRegisteredCourtLocationSearch(input.value);
    });
    input.addEventListener('keydown', event => {
      if (list.hidden) return;
      const options = [...list.querySelectorAll('[data-location-option]')];
      if (event.key === 'ArrowDown' && options.length) {
        event.preventDefault();
        locationSuggestActiveIndex = Math.min(options.length - 1, locationSuggestActiveIndex + 1);
      } else if (event.key === 'ArrowUp' && options.length) {
        event.preventDefault();
        locationSuggestActiveIndex = Math.max(0, locationSuggestActiveIndex - 1);
      } else if (event.key === 'Enter' && locationSuggestActiveIndex >= 0) {
        event.preventDefault();
        chooseRegisteredCourtLocation(locationSuggestActiveIndex);
      } else if (event.key === 'Escape') {
        hideLocationSuggestions();
        return;
      } else {
        return;
      }
      options.forEach((option, index) => {
        const active = index === locationSuggestActiveIndex;
        option.setAttribute('aria-selected', String(active));
        if (active) option.scrollIntoView({ block: 'nearest' });
      });
    });
    list.addEventListener('pointerdown', event => {
      if (event.target.closest('[data-location-option]')) event.preventDefault();
    });
    list.addEventListener('click', event => {
      const option = event.target.closest('[data-location-option]');
      if (option) chooseRegisteredCourtLocation(Number(option.dataset.locationOption));
    });
    document.addEventListener('click', event => {
      if (!picker.contains(event.target)) hideLocationSuggestions();
    });
  }

  function syncDuprLocationVisibility() {
    const field = $('liveQueueDuprLocationField');
    const input = $('liveQueueDuprLocation');
    if (field) {
      field.classList.remove('hidden');
      field.classList.add('is-required');
    }
    if (input) {
      input.disabled = activeSessions.length >= 2;
      input.required = true;
      input.setAttribute('aria-required', 'true');
      if (getSelectedLocationCoordinates()) input.setCustomValidity('');
    }
  }

  function syncDuprRecordingResults() {
    const duprToggle = $('liveQueueDupr');
    const recordToggle = $('liveQueueRecordResults');
    if (!recordToggle) return;

    const duprEnabled = !!duprToggle?.checked;
    const atSessionLimit = activeSessions.length >= 2;
    if (duprEnabled) recordToggle.checked = true;

    recordToggle.required = duprEnabled;
    recordToggle.setAttribute('aria-required', String(duprEnabled));
    recordToggle.setAttribute('aria-label', duprEnabled
      ? 'Record game scores (required for DUPR matches)'
      : 'Record game scores');
    recordToggle.disabled = atSessionLimit || duprEnabled || recordToggle.dataset.originallyDisabled === 'true';
    recordToggle.setAttribute('aria-disabled', String(recordToggle.disabled));

    const row = recordToggle.closest('.record-results-toggle-row');
    if (row) {
      row.classList.toggle('is-required-by-dupr', duprEnabled);
      row.title = duprEnabled
        ? 'Recording results is required for DUPR matches'
        : 'Choose whether to record numeric game scores';
    }
  }

  function syncDuprLabelToggleText() {
    const toggle = $('liveQueueDuprLabels');
    const row = toggle?.closest('.dupr-labels-toggle-row');
    const status = $('liveQueueDuprLabelsStatus');
    const enabled = toggle ? !!toggle.checked : true;
    if (status) status.textContent = enabled ? 'DUPR ON · Show labels in Queueing' : 'DUPR OFF · Hide labels in Queueing';
    row?.classList.toggle('is-dupr-off', !enabled);
    if (toggle) toggle.setAttribute('aria-label', enabled ? 'DUPR ON — show labels in Queueing' : 'DUPR OFF — hide labels in Queueing');
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
      '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
    }[character]));
  }

  function renderActiveSessions() {
    const card = $('existingLiveQueueCard');
    const list = $('existingLiveQueueSessionsList');
    const count = $('activeLiveSessionCount');
    const sessions = Array.isArray(activeSessions) ? activeSessions.slice(0, 2) : [];
    card?.classList.toggle('hidden', sessions.length === 0);
    if (count) count.textContent = `${sessions.length} of 2 active`;
    if (!list) return;
    list.innerHTML = sessions.map((session, index) => {
      const sessionId = String(session.sessionId || '').trim();
      const name = escapeHtml(session.sessionName || `Live Queue ${index + 1}`);
      const players = Math.max(0, Number(session.playerCount) || 0);
      const courts = Math.max(0, Number(session.courtCount) || 0);
      const matches = Math.max(0, Number(session.matchCount) || 0);
      return `<div class="active-live-session-row">
        <div class="active-live-session-copy">
          <strong>${name}</strong>
          <span>${players} players in queue · ${courts} courts · ${matches} matches</span>
        </div>
        <button type="button" class="active-live-session-continue" data-session-id="${escapeHtml(sessionId)}" ${!sessionId || isNavigating ? 'disabled' : ''}>Continue</button>
      </div>`;
    }).join('');
  }

  function applyQueueAvailability() {
    const activeCount = activeSessions.length;
    const atSessionLimit = activeCount >= 2;
    const sessionsCard = $('existingLiveQueueCard');
    $('liveQueueStartScreen')?.classList.toggle('has-existing-live-queue', false);
    $('liveQueueStartScreen')?.classList.toggle('has-active-live-sessions', activeCount > 0);
    $('liveQueueStartScreen')?.classList.toggle('at-session-limit', atSessionLimit);
    if (sessionsCard) sessionsCard.classList.toggle('hidden', activeCount === 0);
    renderActiveSessions();

    if (atSessionLimit) {
      $('liveQueueStartSubtitle').textContent = 'Maximum reached: 2 live sessions are active. Continue either session below, or end one before creating another.';
    } else if (activeCount === 1) {
      $('liveQueueStartSubtitle').textContent = 'One live session is active. You can create one more session without affecting the existing one.';
    } else {
      $('liveQueueStartSubtitle').textContent = 'Create a live queue session before entering the queueing workspace.';
    }

    if ($('liveQueueSessionName')) $('liveQueueSessionName').disabled = atSessionLimit;
    syncDuprLabelToggleText();
    syncDuprLocationVisibility();
    document.querySelectorAll('#liveQueueMatchType button, #liveQueueWinBy button, #liveQueueGameMode button, #liveQueueMatchingMode button, #liveQueueStartScreen .live-queue-toggle-row input').forEach(control => {
      control.disabled = atSessionLimit || control.dataset.originallyDisabled === 'true';
      control.setAttribute('aria-disabled', control.disabled ? 'true' : 'false');
    });
    syncDuprRecordingResults();
    const recordResults = $('liveQueueRecordResults');
    if (recordResults) recordResults.setAttribute('aria-disabled', recordResults.disabled ? 'true' : 'false');
    const create = $('createLiveQueueBtn');
    if (create) {
      create.disabled = !stateCheckComplete || atSessionLimit || isNavigating;
      create.setAttribute('aria-disabled', create.disabled ? 'true' : 'false');
      create.title = atSessionLimit ? 'Two live sessions are already active' : '';
    }
    renderActiveSessions();
  }

  async function refreshSharedState() {
    const localState = readLocalState();
    currentState = localState;
    applyQueueAvailability();

    if (location.protocol === 'http:' || location.protocol === 'https:') {
      try {
        const [sessionsResponse, stateResponse] = await Promise.all([
          fetch(`/api/active-sessions?_=${Date.now()}`, { cache: 'no-store' }),
          fetch(`/api/app-state?_=${Date.now()}`, { cache: 'no-store' })
        ]);
        if (sessionsResponse.ok) {
          const sessionsPayload = await sessionsResponse.json();
          activeSessions = Array.isArray(sessionsPayload.sessions) ? sessionsPayload.sessions.slice(0, 2) : [];
        }
        if (stateResponse.ok) {
          const payload = await stateResponse.json();
          if (Number(payload && payload.revision) > sharedStateRevision) sharedStateRevision = Number(payload.revision) || sharedStateRevision;
          if (payload && payload.state && typeof payload.state === 'object') {
            const sessionChanged = sessionIdentityDiffers(payload.state, localState);
            const remoteIsTerminal = isEndedSession(payload.state);
            const localIsTerminal = isEndedSession(localState);
            if (sessionChanged || remoteIsTerminal || localIsTerminal || !readLocalPendingIsNewer(payload.updatedAt)) {
              currentState = payload.state;
              if (sessionChanged || remoteIsTerminal || localIsTerminal) persistRemoteState(currentState, payload.updatedAt);
            } else {
              currentState = localState;
            }
          } else if (!localState) {
            currentState = null;
          }
        }
      } catch (_) {
        // Retain cached state and the most recent active-session list if offline.
      }
    } else if (hasExistingQueue(localState)) {
      const localSessionId = sessionId(localState);
      activeSessions = localSessionId ? [{
        sessionId:localSessionId,
        sessionName:String(localState.sessionName || 'Live Queue'),
        playerCount:Array.isArray(localState.queue) ? localState.queue.length : 0,
        courtCount:Array.isArray(localState.courts) ? localState.courts.filter(court => !court.waitingOnly).length : 0,
        matchCount:Array.isArray(localState.logs) ? localState.logs.length : 0
      }] : [];
    }

    stateCheckComplete = true;
    applyQueueAvailability();
    if (!activeSessions.length) syncSessionName();
  }

  function startSharedStateStream() {
    if (!(location.protocol === 'http:' || location.protocol === 'https:') || typeof EventSource === 'undefined') return;
    try {
      sharedStateSource = new EventSource('/api/shared-events');
      sharedStateSource.addEventListener('app-state', () => {
        refreshSharedState().catch(() => {});
      });
      sharedStateSource.addEventListener('cloud-records', () => {});
      sharedStateSource.addEventListener('registered-courts', () => {
        registeredCourtLocationCache = null;
        registeredCourtLocationCacheAt = 0;
        const locationInput = $('liveQueueDuprLocation');
        if (locationInput && document.activeElement === locationInput) queueRegisteredCourtLocationSearch(locationInput.value);
      });
      sharedStateSource.onerror = () => {
        // EventSource reconnects automatically; polling remains as fallback.
      };
    } catch (_) {}
  }

  function collectStartConfig() {
    enforceSessionPrefix();
    return {
      sessionName: String($('liveQueueSessionName')?.value || '').trim() || getPrefix(!!$('liveQueueDupr')?.checked) + ' Open Play',
      duprMatch: !!$('liveQueueDupr')?.checked,
      type: document.querySelector('#liveQueueMatchType .live-queue-choice.active')?.dataset.value || 'Doubles',
      target: Number(document.querySelector('#liveQueueGameMode .live-queue-game.active')?.dataset.target) || 11,
      winBy: Number(document.querySelector('#liveQueueWinBy .live-queue-choice.active')?.dataset.value) || 1,
      matchingMode: document.querySelector('#liveQueueMatchingMode .live-queue-matching-option.active')?.dataset.mode || 'balanced',
      recordScores: !!$('liveQueueDupr')?.checked || !!$('liveQueueRecordResults')?.checked,
      duprLocation: String($('liveQueueDuprLocation')?.value || '').trim(),
      duprLocationCoordinates: getSelectedLocationCoordinates(),
      duprLabelsEnabled: $('liveQueueDuprLabels') ? !!$('liveQueueDuprLabels').checked : true
    };
  }

  function createStartSessionId() {
    const unique = window.crypto && typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : `${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    return `session-${Date.now()}-${unique}`;
  }

  async function createQueue() {
    if (isNavigating || !stateCheckComplete || activeSessions.length >= 2) return;

    // Every session needs a selected Philippines map pin, whether DUPR is on or off.
    const duprLocationInput = $('liveQueueDuprLocation');
    const duprLocation = String(duprLocationInput?.value || '').trim();
    const locationCoordinates = getSelectedLocationCoordinates();
    if (!duprLocationInput || !duprLocation || !locationCoordinates) {
      if (duprLocationInput) {
        duprLocationInput.required = true;
        duprLocationInput.setAttribute('aria-required', 'true');
        duprLocationInput.setCustomValidity('Choose a registered court from the suggestions to save its map pin.');
        duprLocationInput.reportValidity();
        duprLocationInput.focus();
        if (duprLocation.length >= 3 && !locationCoordinates) queueRegisteredCourtLocationSearch(duprLocation);
      }
      return;
    }
    duprLocationInput.setCustomValidity('');

    isNavigating = true;
    applyQueueAvailability();

    // Recheck the server's active-session count before opening a new isolated queue.
    await refreshSharedState();
    if (activeSessions.length >= 2) {
      isNavigating = false;
      applyQueueAvailability();
      return;
    }

    const config = collectStartConfig();
    config.sessionId = createStartSessionId();
    try {
      sessionStorage.setItem(PENDING_START_CONFIG_KEY, JSON.stringify(config));
      sessionStorage.setItem('liveQueueView', 'workspace');
    } catch (_) {
      isNavigating = false;
      applyQueueAvailability();
      window.alert('Your browser blocked session storage, so the queue could not be opened. Please allow site storage and try again.');
      return;
    }
    window.location.assign(`/queueing?create=1&session=${encodeURIComponent(config.sessionId)}`);
  }

  document.querySelectorAll('#liveQueueMatchType .live-queue-choice').forEach(button => button.addEventListener('click', () => {
    if (!button.disabled) setGroupActive('#liveQueueMatchType .live-queue-choice', button);
  }));
  document.querySelectorAll('#liveQueueWinBy .live-queue-choice').forEach(button => button.addEventListener('click', () => {
    if (!button.disabled) setGroupActive('#liveQueueWinBy .live-queue-choice', button);
  }));
  document.querySelectorAll('#liveQueueGameMode .live-queue-game').forEach(button => button.addEventListener('click', () => {
    if (!button.disabled) setGroupActive('#liveQueueGameMode .live-queue-game', button);
  }));
  document.querySelectorAll('#liveQueueMatchingMode .live-queue-matching-option').forEach(button => button.addEventListener('click', () => {
    if (button.disabled) return;
    document.querySelectorAll('#liveQueueMatchingMode .live-queue-matching-option').forEach(option => {
      const active = option === button;
      option.classList.toggle('active', active);
      option.setAttribute('aria-pressed', String(active));
    });
  }));
  $('liveQueueDupr')?.addEventListener('change', () => { syncSessionName(); syncDuprLocationVisibility(); syncDuprRecordingResults(); });
  $('liveQueueDuprLocation')?.addEventListener('change', event => {
    const input = event.currentTarget;
    if (!$('liveQueueDupr')?.checked || String(input.value || '').trim()) input.setCustomValidity('');
  });
  bindRegisteredCourtAutocomplete();
  $('liveQueueDuprLabels')?.addEventListener('change', syncDuprLabelToggleText);
  $('liveQueueSessionName')?.addEventListener('input', enforceSessionPrefix);
  $('liveQueueSessionName')?.addEventListener('focus', enforceSessionPrefix);
  $('liveQueueSessionName')?.addEventListener('scroll', renderSessionNamePreview);
  $('liveQueueSessionName')?.addEventListener('keydown', event => {
    const input = event.currentTarget;
    const raw = String(input.value || '');
    const prefix = `${getPrefix(!!$('liveQueueDupr')?.checked)} `;
    const prefixLength = prefix.length;
    const selectionStart = input.selectionStart ?? 0;
    const selectionEnd = input.selectionEnd ?? selectionStart;

    // Ctrl/Cmd+A selects only the editable session title, never the match prefix.
    if ((event.ctrlKey || event.metaKey) && String(event.key || '').toLowerCase() === 'a') {
      event.preventDefault();
      try { input.setSelectionRange(prefixLength, raw.length); } catch (_) {}
      return;
    }

    // If the prefix is included in a mouse/touch selection, delete only the title.
    if ((event.key === 'Backspace' || event.key === 'Delete') && selectionStart < prefixLength) {
      event.preventDefault();
      if (selectionEnd > selectionStart) {
        const suffix = selectionEnd > prefixLength ? raw.slice(selectionEnd) : raw.slice(prefixLength);
        input.value = `${prefix}${suffix}`;
        enforceSessionPrefix();
      }
      try { input.setSelectionRange(prefixLength, prefixLength); } catch (_) {}
      return;
    }

    if (selectionStart < prefixLength && !['Tab', 'Shift', 'Control', 'Alt', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      try { input.setSelectionRange(prefixLength, prefixLength); } catch (_) {}
    }
  });
  $('createLiveQueueBtn')?.addEventListener('click', createQueue);
  $('existingLiveQueueSessionsList')?.addEventListener('click', event => {
    const button = event.target.closest('[data-session-id]');
    const targetSessionId = String(button?.dataset.sessionId || '').trim();
    if (!targetSessionId || button.disabled || isNavigating) return;
    isNavigating = true;
    applyQueueAvailability();
    window.location.assign(`/queueing?session=${encodeURIComponent(targetSessionId)}`);
  });

  syncSessionName();
  syncDuprLabelToggleText();
  syncDuprLocationVisibility();
  applyQueueAvailability();
  refreshSharedState().catch(() => {
    stateCheckComplete = true;
    currentState = readLocalState();
    if (hasExistingQueue(currentState) && !activeSessions.length && sessionId(currentState)) {
      activeSessions = [{sessionId:sessionId(currentState),sessionName:currentState.sessionName,playerCount:Array.isArray(currentState.queue)?currentState.queue.length:0,courtCount:Array.isArray(currentState.courts)?currentState.courts.filter(court=>!court.waitingOnly).length:0,matchCount:Array.isArray(currentState.logs)?currentState.logs.length:0}];
    }
    applyQueueAvailability();
    if (!activeSessions.length) syncSessionName();
  });

  startSharedStateStream();

  // Keep this Start Screen's Existing Live Queue indicator fresh if the queue changes on another device.
  window.addEventListener('focus', () => { refreshSharedState(); });
  window.setInterval(() => { if (document.visibilityState !== 'hidden') refreshSharedState(); }, 15000);
})();
