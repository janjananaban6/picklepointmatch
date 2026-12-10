(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const registrationParams = new URLSearchParams(window.location.search);
  const registrationPathMatch = window.location.pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/registration$/i);
  const registrationPathSlug = registrationPathMatch ? decodeURIComponent(registrationPathMatch[1]) : '';
  const organizerScope = String(registrationParams.get('organizer') || registrationPathSlug).trim();
  const registrationSessionId = String(registrationParams.get('session') || '').trim();
  // The URL flag enables the fields immediately for current dashboard/QR
  // links. The organizer's active app-state response below remains the
  // authority, so older links without this flag still detect DUPR sessions.
  let registrationDuprSession = ['1', 'true', 'dupr'].includes(String(registrationParams.get('dupr') || '').trim().toLowerCase());
  let organizerValidated = false;
  let registrationSessionAvailable = false;
  let registrationSessionBlockReason = 'No active live session. Registration is closed until the organizer starts a new session.';
  let registrationLinkInvalid = false;
  let registrationValidationPromise = null;
  let cloudRetryTimer = null;
  let cloudLoadPromise = null;
  const CLOUD_RETRY_DELAY_MS = 5000;
  let organizerLogoEdgeAnimationFrame = 0;
  let organizerLogoEdgeLastFrameTime = 0;
  let organizerLogoEdgeAngle = 0;

  function stopRegistrationOrganizerLogoEdgeAnimation() {
    if (organizerLogoEdgeAnimationFrame) {
      window.cancelAnimationFrame(organizerLogoEdgeAnimationFrame);
      organizerLogoEdgeAnimationFrame = 0;
    }
    organizerLogoEdgeLastFrameTime = 0;
  }

  function startRegistrationOrganizerLogoEdgeAnimation(frame) {
    stopRegistrationOrganizerLogoEdgeAnimation();
    if (!frame || !frame.classList.contains('has-organizer-edge-mask')) return;

    // Respect the device accessibility preference. The CSS keeps a steady glow
    // visible, while browsers with normal motion preferences get the full sweep.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      frame.style.setProperty('--registration-organizer-edge-angle', '0deg');
      return;
    }

    const animate = timestamp => {
      if (!frame.isConnected || !frame.classList.contains('has-organizer-edge-mask')) {
        stopRegistrationOrganizerLogoEdgeAnimation();
        return;
      }
      if (document.hidden) {
        organizerLogoEdgeAnimationFrame = 0;
        organizerLogoEdgeLastFrameTime = 0;
        return;
      }
      if (!organizerLogoEdgeLastFrameTime) organizerLogoEdgeLastFrameTime = timestamp;
      const elapsed = Math.min(64, Math.max(0, timestamp - organizerLogoEdgeLastFrameTime));
      organizerLogoEdgeLastFrameTime = timestamp;
      organizerLogoEdgeAngle = (organizerLogoEdgeAngle + elapsed * (360 / 3200)) % 360;
      frame.style.setProperty('--registration-organizer-edge-angle', `${organizerLogoEdgeAngle.toFixed(2)}deg`);
      organizerLogoEdgeAnimationFrame = window.requestAnimationFrame(animate);
    };
    organizerLogoEdgeAnimationFrame = window.requestAnimationFrame(animate);
  }

  function scopedApiUrl(path, params = {}) {
    const url = new URL(path, window.location.origin);
    if (organizerScope) url.searchParams.set('organizer', organizerScope);
    if (registrationSessionId) url.searchParams.set('session', registrationSessionId);
    Object.entries(params).forEach(([key,value]) => url.searchParams.set(key, String(value)));
    return url.pathname + url.search;
  }

  function createRegistrationLogoEdgeMask(image) {
    // Build a thin alpha mask from the actual visible PNG/logo silhouette.
    // This lets the animated light follow the logo's own outline instead of
    // drawing a rotating rectangle around the image element.
    try {
      if (!image || !image.naturalWidth || !image.naturalHeight) return '';
      const maxDimension = 360;
      const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(2, Math.round(image.naturalWidth * scale));
      const height = Math.max(2, Math.round(image.naturalHeight * scale));
      const sourceCanvas = document.createElement('canvas');
      sourceCanvas.width = width;
      sourceCanvas.height = height;
      const sourceContext = sourceCanvas.getContext('2d', {willReadFrequently:true});
      if (!sourceContext) return '';
      sourceContext.clearRect(0, 0, width, height);
      sourceContext.drawImage(image, 0, 0, width, height);
      const source = sourceContext.getImageData(0, 0, width, height);
      const pixels = source.data;
      const total = width * height;
      const visible = new Uint8Array(total);
      let visibleCount = 0;
      let transparentCount = 0;
      for (let i = 0; i < total; i++) {
        const alpha = pixels[i * 4 + 3];
        if (alpha > 18) { visible[i] = 1; visibleCount++; }
        else transparentCount++;
      }

      // Some organizers upload a PNG with a flat white/solid background rather
      // than transparency. When all four corners agree, remove only that
      // border-connected background for outline tracing; the displayed logo
      // itself is never altered.
      if (transparentCount < total * 0.015 && visibleCount > total * 0.8) {
        const cornerSamples = [];
        const patch = Math.max(2, Math.min(12, Math.floor(Math.min(width, height) / 12)));
        const cornerStarts = [[0,0],[width-patch,0],[0,height-patch],[width-patch,height-patch]];
        for (const [sx, sy] of cornerStarts) {
          let r = 0, g = 0, b = 0, n = 0;
          for (let y = sy; y < sy + patch; y++) for (let x = sx; x < sx + patch; x++) {
            const at = (y * width + x) * 4;
            if (pixels[at + 3] > 18) { r += pixels[at]; g += pixels[at + 1]; b += pixels[at + 2]; n++; }
          }
          cornerSamples.push(n ? [r/n,g/n,b/n] : null);
        }
        const validCorners = cornerSamples.filter(Boolean);
        if (validCorners.length === 4) {
          const mean = [0,1,2].map(channel => validCorners.reduce((sum, color) => sum + color[channel], 0) / 4);
          const cornerSpread = Math.max(...validCorners.map(color => Math.hypot(color[0]-mean[0], color[1]-mean[1], color[2]-mean[2])));
          if (cornerSpread < 42) {
            const backgroundLike = index => {
              const at = index * 4;
              return Math.hypot(pixels[at]-mean[0], pixels[at+1]-mean[1], pixels[at+2]-mean[2]) < 54;
            };
            const queue = new Int32Array(total);
            let head = 0, tail = 0;
            const enqueue = index => {
              if (index < 0 || index >= total || !visible[index] || !backgroundLike(index)) return;
              visible[index] = 0;
              queue[tail++] = index;
            };
            for (let x = 0; x < width; x++) { enqueue(x); enqueue((height-1)*width+x); }
            for (let y = 1; y < height-1; y++) { enqueue(y*width); enqueue(y*width+width-1); }
            while (head < tail) {
              const index = queue[head++];
              const x = index % width;
              if (x > 0) enqueue(index-1);
              if (x+1 < width) enqueue(index+1);
              if (index >= width) enqueue(index-width);
              if (index + width < total) enqueue(index+width);
            }
          }
        }
      }

      const edgeCanvas = document.createElement('canvas');
      edgeCanvas.width = width;
      edgeCanvas.height = height;
      const edgeContext = edgeCanvas.getContext('2d');
      if (!edgeContext) return '';
      const edgeImage = edgeContext.createImageData(width, height);
      const radius = Math.max(3, Math.round(Math.min(width, height) * 0.027));
      const directions = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
      let edgePixels = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const index = y * width + x;
          if (!visible[index]) continue;
          let isEdge = false;
          for (const [dx,dy] of directions) {
            const nx = x + dx * radius;
            const ny = y + dy * radius;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height || !visible[ny * width + nx]) {
              isEdge = true;
              break;
            }
          }
          if (isEdge) {
            const sourceAlpha = pixels[index * 4 + 3];
            const output = index * 4;
            edgeImage.data[output] = 255;
            edgeImage.data[output+1] = 255;
            edgeImage.data[output+2] = 255;
            edgeImage.data[output+3] = sourceAlpha;
            edgePixels++;
          }
        }
      }
      if (!edgePixels) return '';
      edgeContext.putImageData(edgeImage, 0, 0);
      return edgeCanvas.toDataURL('image/png');
    } catch (_) {
      // Keep registration usable on browsers that restrict canvas pixel access.
      return '';
    }
  }

  function normalizeRegistrationOrganizerLogoToPng(image) {
    try {
      if (!image || !image.naturalWidth || !image.naturalHeight) return '';
      const maxSide = 1024;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', {willReadFrequently:true});
      if (!context) return '';
      context.clearRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      const source = context.getImageData(0, 0, width, height);
      const pixels = source.data;
      const total = width * height;
      let transparentCount = 0;
      let visibleCount = 0;
      for (let index = 0; index < total; index++) {
        if (pixels[index * 4 + 3] <= 18) transparentCount++;
        else visibleCount++;
      }

      // Convert opaque logos with a flat white/solid border background into
      // transparent PNGs. Only border-connected background pixels are removed,
      // so enclosed white details inside the actual logo remain untouched.
      if (transparentCount < total * 0.015 && visibleCount > total * 0.8) {
        const patch = Math.max(2, Math.min(12, Math.floor(Math.min(width, height) / 12)));
        const cornerStarts = [[0,0],[width-patch,0],[0,height-patch],[width-patch,height-patch]];
        const cornerSamples = [];
        for (const [startX, startY] of cornerStarts) {
          let red = 0, green = 0, blue = 0, count = 0;
          for (let y = startY; y < startY + patch; y++) {
            for (let x = startX; x < startX + patch; x++) {
              const at = (y * width + x) * 4;
              if (pixels[at + 3] <= 18) continue;
              red += pixels[at];
              green += pixels[at + 1];
              blue += pixels[at + 2];
              count++;
            }
          }
          cornerSamples.push(count ? [red / count, green / count, blue / count] : null);
        }
        const validCorners = cornerSamples.filter(Boolean);
        if (validCorners.length === 4) {
          const background = [0,1,2].map(channel => validCorners.reduce((sum, color) => sum + color[channel], 0) / 4);
          const cornerSpread = Math.max(...validCorners.map(color => Math.hypot(
            color[0] - background[0], color[1] - background[1], color[2] - background[2]
          )));
          if (cornerSpread < 42) {
            const visited = new Uint8Array(total);
            const queue = new Int32Array(total);
            let head = 0;
            let tail = 0;
            const backgroundTolerance = 84;
            const enqueue = index => {
              if (index < 0 || index >= total || visited[index]) return;
              const at = index * 4;
              if (pixels[at + 3] <= 18) return;
              const distance = Math.hypot(
                pixels[at] - background[0],
                pixels[at + 1] - background[1],
                pixels[at + 2] - background[2]
              );
              if (distance > backgroundTolerance) return;
              visited[index] = 1;
              queue[tail++] = index;
            };
            for (let x = 0; x < width; x++) {
              enqueue(x);
              enqueue((height - 1) * width + x);
            }
            for (let y = 1; y < height - 1; y++) {
              enqueue(y * width);
              enqueue(y * width + width - 1);
            }
            while (head < tail) {
              const index = queue[head++];
              const x = index % width;
              if (x > 0) enqueue(index - 1);
              if (x + 1 < width) enqueue(index + 1);
              if (index >= width) enqueue(index - width);
              if (index + width < total) enqueue(index + width);
            }

            for (let index = 0; index < total; index++) {
              if (!visited[index]) continue;
              const at = index * 4;
              const red = pixels[at];
              const green = pixels[at + 1];
              const blue = pixels[at + 2];
              // Estimate edge opacity from the strongest difference to the
              // sampled background, then unblend the original background tint.
              const alpha = Math.max(
                Math.abs(red - background[0]),
                Math.abs(green - background[1]),
                Math.abs(blue - background[2])
              );
              if (alpha < 8) {
                pixels[at] = 0;
                pixels[at + 1] = 0;
                pixels[at + 2] = 0;
                pixels[at + 3] = 0;
                continue;
              }
              const opacity = Math.max(1, Math.min(255, alpha)) / 255;
              pixels[at] = Math.max(0, Math.min(255, Math.round((red - (1 - opacity) * background[0]) / opacity)));
              pixels[at + 1] = Math.max(0, Math.min(255, Math.round((green - (1 - opacity) * background[1]) / opacity)));
              pixels[at + 2] = Math.max(0, Math.min(255, Math.round((blue - (1 - opacity) * background[2]) / opacity)));
              pixels[at + 3] = Math.round(opacity * 255);
            }
            context.putImageData(source, 0, 0);
          }
        }
      }
      return canvas.toDataURL('image/png');
    } catch (_) {
      // The original logo still works when a browser blocks canvas processing.
      return '';
    }
  }

  function applyRegistrationOrganizerLogo(value) {
    const image = $('registrationOrganizerLogo');
    const frame = $('registrationOrganizerLogoFrame');
    if (!image) return;

    const clearLogoEffects = () => {
      stopRegistrationOrganizerLogoEdgeAnimation();
      if (!frame) return;
      frame.classList.remove('has-organizer-logo', 'has-organizer-edge-mask');
      frame.style.removeProperty('--registration-organizer-edge-mask');
      frame.style.removeProperty('--registration-organizer-edge-angle');
    };
    const activateLogoEffects = () => {
      if (!frame || !image.complete || !image.naturalWidth) return;
      const edgeMask = createRegistrationLogoEdgeMask(image);
      clearLogoEffects();
      if (edgeMask) {
        frame.style.setProperty('--registration-organizer-edge-mask', `url("${edgeMask}")`);
        frame.style.setProperty('--registration-organizer-edge-angle', `${organizerLogoEdgeAngle.toFixed(2)}deg`);
        frame.classList.add('has-organizer-edge-mask');
      }
      frame.classList.add('has-organizer-logo');
      if (edgeMask) startRegistrationOrganizerLogoEdgeAnimation(frame);
    };
    const useFallback = () => {
      clearLogoEffects();
      image.dataset.registrationNormalizedLogo = '';
      image.onerror = null;
      image.onload = () => activateLogoEffects();
      const fallback = '/pickleball-p-emblem.png';
      if (image.getAttribute('src') !== fallback) image.src = fallback;
      else if (image.complete && image.naturalWidth > 0) activateLogoEffects();
    };

    const logo = typeof value === 'string' ? value.trim() : '';
    // The server exposes only validated, public organizer profile images.
    // Keep the app emblem as a safe fallback for legacy accounts without a logo.
    if (!/^data:image\/(?:png|jpeg|webp);base64,/i.test(logo)) {
      useFallback();
      return;
    }

    clearLogoEffects();
    image.onerror = useFallback;
    const normalizeAndActivate = () => {
      if (image.getAttribute('src') !== logo) return;
      if (image.dataset.registrationNormalizedLogo === logo) {
        activateLogoEffects();
        return;
      }
      const normalizedPng = normalizeRegistrationOrganizerLogoToPng(image);
      image.dataset.registrationNormalizedLogo = logo;
      if (normalizedPng && normalizedPng !== image.getAttribute('src')) {
        image.onload = () => {
          if (image.dataset.registrationNormalizedLogo === logo) activateLogoEffects();
        };
        image.src = normalizedPng;
        return;
      }
      activateLogoEffects();
    };
    image.onload = normalizeAndActivate;
    if (image.getAttribute('src') !== logo) image.src = logo;
    else if (image.complete && image.naturalWidth > 0) normalizeAndActivate();
  }

  function showRegistrationLinkNotice(message) {
    registrationLinkInvalid = true;
    const notice = $('registrationLinkNotice');
    if (notice) { notice.textContent = message; notice.hidden = false; }
    const panel = $('registrationPagePanel');
    if (panel) panel.hidden = true;
    setConnection(false, 'Organizer link required');
    updateSubmitButton();
  }

  function showRegistrationFormWhileConnecting(_message) {
    if (!organizerScope || registrationLinkInvalid) return;
    const panel = $('registrationPagePanel');
    const notice = $('registrationLinkNotice');
    if (panel) panel.hidden = false;
    // Keep transient connection messages out of the document flow. The
    // connection indicator already reports Offline/Reconnecting, and adding
    // then removing a banner above the form makes the panel jump on refresh.
    if (notice) {
      notice.textContent = '';
      notice.hidden = true;
    }
    setConnection(false, navigator.onLine === false ? 'Offline' : 'Reconnecting');
    updateSubmitButton();
  }

  async function validateOrganizerRegistrationLink() {
    if (!organizerScope) {
      showRegistrationLinkNotice('This registration page is organizer-specific. Please scan the registration QR code or open the link provided by your organizer.');
      return false;
    }
    if (registrationLinkInvalid) return false;
    if (organizerValidated) return true;
    if (registrationValidationPromise) return registrationValidationPromise;

    registrationValidationPromise = (async () => {
      try {
        const response = await fetch(scopedApiUrl('/api/app-state',{_:Date.now()}), {cache:'no-store',credentials:'same-origin'});
        if (response.status === 400 || response.status === 401 || response.status === 403 || response.status === 404) {
          const data = await response.json().catch(() => ({}));
          showRegistrationLinkNotice(data.error || 'This organizer registration link is invalid or inactive. Please ask the organizer for an updated QR code or link.');
          return false;
        }
        if (!response.ok) {
          showRegistrationFormWhileConnecting('The organizer server is temporarily unavailable. Complete the form and try Save again; the server will verify the live session before adding the player.');
          return false;
        }
        const data = await response.json();
        if (!data || (String(data.organizerId || '') !== organizerScope && String(data.organizerSlug || '').toLowerCase() !== organizerScope.toLowerCase())) {
          showRegistrationLinkNotice('This organizer registration link is invalid or inactive. Please ask the organizer for an updated QR code or link.');
          return false;
        }
        registrationLinkInvalid = false;
        applyRegistrationOrganizerLogo(data.organizerLogo);
        organizerValidated = true;
        // Load the organizer's current queue before rendering cloud suggestions,
        // so players already checked in on another device show as completed.
        updateAppPlayers(data.state);
        updateRegistrationSessionState(data.state);
        const searchInput = $('registerFullname');
        if (!selectedCloudPlayer && searchInput?.value.trim()) renderPlayerSuggestions(searchInput.value);
        return true;
      } catch (_) {
        showRegistrationFormWhileConnecting('Unable to reach the organizer server right now. You may complete the form; Save will verify the live session directly with the server.');
        return false;
      } finally {
        registrationValidationPromise = null;
      }
    })();
    return registrationValidationPromise;
  }

  function syncDuprRegistrationFields() {
    const extras = $('registrationExtraFields');
    const duprId = $('registerDuprId');
    const rating = $('registerSelfRating');
    if (extras) extras.hidden = !registrationDuprSession;
    if (duprId) {
      duprId.required = registrationDuprSession;
      duprId.disabled = !registrationDuprSession;
      duprId.setAttribute('aria-required', String(registrationDuprSession));
    }
    if (rating) rating.disabled = !registrationDuprSession;
    const duprMessage = $('registrationDuprDuplicateMessage');
    if (duprMessage && !registrationDuprSession) { duprMessage.hidden = true; duprMessage.textContent = ''; }
  }
  const SKILLS = new Set(['BEG', 'NOV', 'INT', 'ADV', 'EXP']);
  const SKILL_VALUES = {
    BEG: 'BEG', BEGINNER: 'BEG', BEGINNERS: 'BEG',
    NOV: 'NOV', NOVICE: 'NOV', NOVICES: 'NOV',
    INT: 'INT', INTERMEDIATE: 'INT',
    ADV: 'ADV', ADVANCE: 'ADV', ADVANCED: 'ADV',
    EXP: 'EXP', EXPERT: 'EXP', EXPERTS: 'EXP'
  };
  // Labels match the Registered Player Cloud list exactly.
  const SKILL_LABELS = {BEG:'BEGINNERS', NOV:'NOVICE', INT:'INTERMEDIATE', ADV:'ADVANCE', EXP:'EXPERT'};

  function normalizeSkillCategory(value) {
    // Match queueing.html's cloudCategoryCode(): accept category names and
    // legacy labels even when a cloud record has extra text after the label.
    const token = String(value || '').trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (/^(BEG|BEGINNER|BEGINNERS)/.test(token)) return 'BEG';
    if (/^(NOV|NOVICE|NOVICES)/.test(token)) return 'NOV';
    if (/^(INT|INTERMEDIATE)/.test(token)) return 'INT';
    if (/^(ADV|ADVANCE|ADVANCED)/.test(token)) return 'ADV';
    if (/^(EXP|EXPERT|EXPERTS)/.test(token)) return 'EXP';
    return SKILL_VALUES[token] || '';
  }

  function normalizePlayerSkill(player) {
    const candidates = [player?.category, player?.skill, player?.level, player?.skillLevel, player?.skill_level, player?.playerCategory, player?.player_category];
    for (const value of candidates) {
      const normalized = normalizeSkillCategory(value);
      if (normalized) return normalized;
    }
    return '';
  }

  function getCloudPlayerDuprId(player) {
    const value = [player?.duprId, player?.duprID, player?.dupr_id, player?.dupr]
      .find(candidate => candidate !== undefined && candidate !== null
        && String(candidate).trim() !== '' && !['0','NR'].includes(String(candidate).trim().toUpperCase())) || '';
    return String(value).trim().replace(/^DUPR\s*:\s*/i, '').replace(/\s+/g, '').toUpperCase();
  }

  function normalizePlayerGender(player) {
    const candidates = [player?.gender, player?.sex, player?.playerGender, player?.player_gender];
    for (const value of candidates) {
      const token = String(value || '').trim().toLowerCase();
      if (['male', 'm', 'man', 'men'].includes(token)) return 'Male';
      if (['female', 'f', 'woman', 'women'].includes(token)) return 'Female';
    }
    return '';
  }
  let selectedGender = '';
  let selectedSkill = '';
  let selectedAvatarId = '';
  let selectedCloudPlayer = null;
  let cloudPlayers = [];
  let appPlayers = [];
  let submitting = false;
  let cloudEvents = null;
  let feedbackTimer = null;
  let feedbackHideTimer = null;

  function isDuprRegistrationSessionState(appState) {
    const sessionName = String(appState?.sessionName || '').trim();
    // Keep this in sync with the server's registration validation rule.
    if (/^\(NON\s+DUPR\s+MATCH\)/i.test(sessionName)) return false;
    return appState?.duprMatch === true || /^\(DUPR\s+MATCH\)/i.test(sessionName);
  }

  function updateRegistrationSessionState(appState) {
    const sessionId = String(appState?.sessionId || '').trim();
    const active = appState?.sessionActive === true && !!sessionId && !appState?.sessionEndedAt;
    const sessionMismatch = active && !!registrationSessionId && registrationSessionId !== sessionId;
    registrationSessionAvailable = active && !sessionMismatch;

    // Determine the actual session type from the server. This fixes older
    // dashboard/QR links that omitted ?dupr=1 and prevents a stale URL flag
    // from keeping DUPR-only fields enabled for a Non-DUPR session.
    if (registrationSessionAvailable) {
      const nextDuprMode = isDuprRegistrationSessionState(appState);
      if (registrationDuprSession && !nextDuprMode) {
        const duprIdInput = $('registerDuprId');
        const ratingInput = $('registerSelfRating');
        if (duprIdInput) duprIdInput.value = '';
        if (ratingInput) ratingInput.value = '';
      }
      registrationDuprSession = nextDuprMode;
      syncDuprRegistrationFields();
    } else if (!active) {
      registrationDuprSession = false;
      syncDuprRegistrationFields();
    }

    if (sessionMismatch) {
      registrationSessionBlockReason = 'This registration QR belongs to a previous session. Please scan the current Register QR code from the organizer.';
    } else if (!active) {
      registrationSessionBlockReason = 'No active live session. The organizer has ended the session. Registration is unavailable until a new session starts.';
    } else {
      registrationSessionBlockReason = '';
    }

    const panel = $('registrationPagePanel');
    const notice = $('registrationLinkNotice');
    if (!organizerValidated) {
      if (panel) panel.hidden = !organizerScope || registrationLinkInvalid;
      if (organizerScope && !registrationLinkInvalid) {
        // Keep the panel at a stable document position while initial session
        // validation is pending. Only show the notice for a real invalid or
        // expired link, not for the normal connecting state.
        if (notice) {
          notice.textContent = '';
          notice.hidden = true;
        }
        setConnection(false, navigator.onLine === false ? 'Offline' : 'Reconnecting');
      }
      updateSubmitButton();
      return;
    }
    if (!registrationSessionAvailable) {
      if (panel) panel.hidden = true;
      if (notice) {
        notice.textContent = registrationSessionBlockReason;
        notice.hidden = false;
      }
      setConnection(false, sessionMismatch ? 'Old QR code' : 'No live session');
    } else {
      if (panel) panel.hidden = false;
      if (notice) notice.hidden = true;
      setConnection(true, 'Live session active');
    }
    updateSubmitButton();
  }

  const LIVE_THEME_STORAGE_KEY = 'picklepoint_live_view_theme_v1';

  function applyRegistrationEyebrowTheme(theme) {
    const eyebrow = document.querySelector('.registration-page-intro .eyebrow');
    if (!eyebrow || !['light', 'night'].includes(theme)) return;
    eyebrow.dataset.liveTheme = theme;
  }

  async function syncRegistrationEyebrowTheme() {
    // Registration.html currently has no live-theme eyebrow. Do not open a
    // second, long-lived EventSource for an element that is not on this page:
    // the cloud/session EventSource below is the only stream registration needs.
    const eyebrow = document.querySelector('.registration-page-intro .eyebrow');
    if (!eyebrow) return;

    try {
      applyRegistrationEyebrowTheme(localStorage.getItem(LIVE_THEME_STORAGE_KEY));
    } catch (_) {}

    // A one-time theme read is sufficient here. Avoid a separate /api/live-events
    // connection so registration cannot consume another browser connection slot.
    try {
      const response = await fetch(`/api/live-theme?_=${Date.now()}`, {cache: 'no-store'});
      if (response.ok) {
        const data = await response.json();
        applyRegistrationEyebrowTheme(data?.theme);
      }
    } catch (_) {}
  }

  window.addEventListener('storage', event => {
    if (event.key === LIVE_THEME_STORAGE_KEY) {
      applyRegistrationEyebrowTheme(event.newValue);
    }
  });

  function normalizedName(value) {
    return String(value || '').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
  }

  function playerNameKeys(player) {
    const aliases = Array.isArray(player?.nameAliases) ? player.nameAliases : (typeof player?.nameAliases === 'string' ? [player.nameAliases] : []);
    return [...new Set([player?.name, ...aliases].map(normalizedName).filter(Boolean))];
  }

  function playerMatchesName(player, name) {
    const target = normalizedName(name);
    return !!target && playerNameKeys(player).includes(target);
  }

  function formatName(value) {
    return String(value || '').replace(/\S+/g, word => {
      const chars = Array.from(word);
      if (!chars.length) return word;
      const first = chars[0];
      const formatted = (first === 'ñ' || first === 'Ñ') ? 'Ñ' : first.toUpperCase();
      return formatted + chars.slice(1).join('').toLowerCase();
    });
  }

  function setConnection(connected, label) {
    const status = $('registrationConnectionStatus');
    if (!status) return;
    status.classList.toggle('connected', !!connected);
    status.classList.toggle('local', !connected);
    const text = status.querySelector('span');
    if (text) text.textContent = label || (connected ? 'Connected' : 'Offline');
  }

  function showRegistrationError(message) {
    showFeedback('Please check your registration', message, true);
  }

  function updateAppPlayers(state) {
    const players = Array.isArray(state?.players) ? state.players : [];
    const left = Array.isArray(state?.left) ? state.left : [];
    appPlayers = players.concat(left).filter(player => player && player.name);
  }

  function hideFeedback() {
    const toast = $('registrationFeedbackToast');
    if (!toast) return;
    window.clearTimeout(feedbackTimer);
    window.clearTimeout(feedbackHideTimer);
    toast.classList.remove('is-visible');
    feedbackHideTimer = window.setTimeout(() => {
      toast.hidden = true;
      feedbackHideTimer = null;
    }, 260);
  }

  function showFeedback(title, detail, error = false) {
    const toast = $('registrationFeedbackToast');
    const titleNode = $('registrationFeedbackTitle');
    const detailNode = $('registrationFeedbackMessage');
    if (!toast || !titleNode || !detailNode) return;
    window.clearTimeout(feedbackTimer);
    window.clearTimeout(feedbackHideTimer);
    feedbackHideTimer = null;
    titleNode.textContent = title;
    detailNode.textContent = detail;
    toast.classList.toggle('is-error', error);
    toast.hidden = false;
    toast.classList.remove('is-visible');
    window.requestAnimationFrame(() => toast.classList.add('is-visible'));
    feedbackTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
      feedbackHideTimer = window.setTimeout(() => {
        toast.hidden = true;
        feedbackHideTimer = null;
      }, 260);
    }, 4200);
  }

  function duplicatePlayer(name) {
    const normalized = normalizedName(name);
    if (!normalized) return null;
    return cloudPlayers.find(player => playerMatchesName(player, normalized))
      || appPlayers.find(player => playerMatchesName(player, normalized))
      || null;
  }

  function isSelectedCloudPlayer(player = selectedCloudPlayer) {
    const fullname = String($('registerFullname')?.value || '').trim();
    return !!(player && String(player.cloudId ?? '').trim() && normalizedName(fullname) === normalizedName(player.name));
  }

  function queueDuplicateForCloudPlayer(player) {
    if (!player) return null;
    const cloudId = String(player.cloudId ?? '').trim();
    const names = new Set(playerNameKeys(player));
    if (!cloudId && !names.size) return null;
    return appPlayers.find(candidate =>
      (cloudId && String(candidate?.registeredCloudId || candidate?.registrationCloudId || '').trim() === cloudId)
      || names.has(normalizedName(candidate?.name))
    ) || null;
  }

  function queueDuplicateForSelectedPlayer() {
    if (!isSelectedCloudPlayer()) return null;
    return queueDuplicateForCloudPlayer(selectedCloudPlayer);
  }

  function updateDuplicateMessage() {
    const input = $('registerFullname');
    const message = $('registrationDuplicateMessage');
    if (!input || !message) return null;
    const fullname = input.value.trim();
    let duplicate = null;
    if (isSelectedCloudPlayer()) {
      duplicate = queueDuplicateForSelectedPlayer();
      if (duplicate) {
        message.textContent = `${selectedCloudPlayer.name} is already in this organizer’s live session.`;
        message.hidden = false;
      } else {
        message.textContent = '';
        message.hidden = true;
      }
      return duplicate;
    }
    duplicate = duplicatePlayer(fullname);
    if (duplicate) {
      message.textContent = `This player is already registered: ${duplicate.name}. Select the player from the suggestions to check in.`;
      message.hidden = false;
    } else {
      message.textContent = '';
      message.hidden = true;
    }
    return duplicate;
  }

  function duplicateDuprPlayer(duprId) {
    const normalizedId = String(duprId || '').trim().toUpperCase();
    if (!normalizedId) return null;
    return cloudPlayers.find(player => {
      return getCloudPlayerDuprId(player) === normalizedId;
    }) || null;
  }

  function updateDuprDuplicateMessage() {
    const input = $('registerDuprId');
    if (!registrationDuprSession) {
      const hiddenMessage = $('registrationDuprDuplicateMessage');
      if (hiddenMessage) { hiddenMessage.textContent = ''; hiddenMessage.hidden = true; }
      return null;
    }
    const message = $('registrationDuprDuplicateMessage');
    if (!input || !message) return null;
    const duprId = input.value.trim().toUpperCase();
    const duplicate = duplicateDuprPlayer(duprId);
    if (isSelectedCloudPlayer() && duplicate && String(duplicate.cloudId ?? '') === String(selectedCloudPlayer.cloudId ?? '')) {
      message.textContent = '';
      message.hidden = true;
      return null;
    }
    if (duplicate) {
      message.textContent = `This DUPR ID: ${duprId} is already registered under the name: ${duplicate.name}.`;
      message.hidden = false;
    } else {
      message.textContent = '';
      message.hidden = true;
    }
    return duplicate;
  }

  function registrationGenderSvgIcon(gender) {
    const value = String(gender || '').trim().toLowerCase();
    const isFemale = ['female', 'f', 'woman', 'women'].includes(value);
    return isFemale
      ? '<svg class="gender-symbol gender-symbol-female" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="4.8" r="3.55" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 8.4v5.9M5.25 11.35h5.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
      : '<svg class="gender-symbol gender-symbol-male" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="5.35" cy="10.65" r="3.45" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M7.8 8.2 14.1 1.9M9.35 1.9h4.75v4.75" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function updateSubmitButton() {
    const fullname = String($('registerFullname')?.value || '').trim();
    const isCloudCheckIn = isSelectedCloudPlayer();
    const duplicate = updateDuplicateMessage();
    const duprId = String($('registerDuprId')?.value || '').trim().toUpperCase();
    const duplicateDupr = registrationDuprSession && !isCloudCheckIn ? updateDuprDuplicateMessage() : null;
    // DUPR ID is mandatory and must be six alphanumeric characters in a DUPR
    // session. The server enforces the same rule for both check-ins and new profiles.
    const duprComplete = !registrationDuprSession || /^[A-Z0-9]{6}$/.test(duprId);
    // A selected cloud profile pre-fills the form, but its editable profile
    // details (including DUPR ID) are saved back to the cloud on successful check-in.
    const complete = isCloudCheckIn
      ? !!(fullname && selectedCloudPlayer?.cloudId && isSelectedCloudPlayer()
          && duprComplete && ['Male','Female'].includes(selectedGender) && SKILLS.has(selectedSkill))
      : fullname.length > 0 && duprComplete && !!selectedGender && SKILLS.has(selectedSkill);
    const button = $('registerSaveBtn');
    if (button) {
      button.textContent = submitting
        ? (isCloudCheckIn ? 'Checking In…' : 'Registering…')
        : (isCloudCheckIn ? 'Check In' : 'Register as a Player');
      button.disabled = !(!!organizerScope && !registrationLinkInvalid && (!organizerValidated || registrationSessionAvailable) && complete && !duplicate && !duplicateDupr && !submitting);
      button.dataset.action = isCloudCheckIn ? 'check-in' : 'register';
    }
    return {fullname, duplicate, duplicateDupr, complete, isCloudCheckIn};
  }

  function hidePlayerSuggestions() {
    const list = $('registeredPlayerSuggestions');
    const input = $('registerFullname');
    if (list) { list.hidden = true; list.replaceChildren(); }
    if (input) input.setAttribute('aria-expanded', 'false');
  }

  async function attachSelectedCloudPlayerDuprDetails(player) {
    const cloudId = String(player?.cloudId ?? '').trim();
    if (!registrationDuprSession || !cloudId) return;
    const requestParams = {dupr:'1',cloudId};
    if (registrationSessionId) requestParams.session = registrationSessionId;
    try {
      const response = await fetch(scopedApiUrl('/api/registration-player-details', requestParams), {
        cache:'no-store', credentials:'same-origin', headers:{'Accept':'application/json'}
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => ({}));
      if (!data.ok || String(selectedCloudPlayer?.cloudId ?? '').trim() !== cloudId || !isSelectedCloudPlayer()) return;
      const duprId = getCloudPlayerDuprId(data.player);
      const selfRating = String(data.player?.selfRating ?? data.player?.self_rating ?? '').trim();
      const duprInput = $('registerDuprId');
      const ratingInput = $('registerSelfRating');
      if (duprInput) duprInput.value = duprId;
      if (ratingInput) ratingInput.value = selfRating;
      selectedCloudPlayer = {...selectedCloudPlayer,duprId,selfRating};
      updateSubmitButton();
    } catch (_) {
      // Check-in remains available from the selected cloud profile even if the
      // optional DUPR detail lookup is temporarily unavailable.
    }
  }

  function chooseCloudPlayer(player) {
    if (!player || !String(player.cloudId ?? '').trim()) return;
    selectedCloudPlayer = player;
    const fullname = $('registerFullname');
    const nickname = $('registerNickname');
    const duprId = $('registerDuprId');
    const selfRating = $('registerSelfRating');
    if (fullname) fullname.value = String(player.name || '');
    if (nickname) nickname.value = String(player.nickname || '');
    if (duprId) duprId.value = getCloudPlayerDuprId(player);
    if (selfRating) selfRating.value = String(player.selfRating ?? player.self_rating ?? '').trim();
    selectedGender = normalizePlayerGender(player);
    document.querySelectorAll('.gender-choice').forEach(button => {
      const selected = !!selectedGender && button.dataset.gender === selectedGender;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    const category = normalizePlayerSkill(player);
    selectedSkill = category;
    document.querySelectorAll('.registration-skill-btn').forEach(button => {
      const selected = !!selectedSkill && button.dataset.skill === selectedSkill;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    selectedAvatarId = String(player.avatarId ?? player.avatarID ?? player.avatar_id ?? '').trim();
    hidePlayerSuggestions();
    updateSubmitButton();
    hideFeedback();
    attachSelectedCloudPlayerDuprDetails(player);
  }

  function renderPlayerSuggestions(query) {
    const list = $('registeredPlayerSuggestions');
    const input = $('registerFullname');
    if (!list || !input) return;
    if (isSelectedCloudPlayer()) { hidePlayerSuggestions(); return; }
    const normalizedQuery = normalizedName(query);
    if (!normalizedQuery) { hidePlayerSuggestions(); return; }

    const matches = cloudPlayers
      .filter(player => {
        if (!String(player?.cloudId ?? '').trim()) return false;
        const names = playerNameKeys(player);
        const nickname = normalizedName(player?.nickname);
        return names.some(name => name.includes(normalizedQuery)) || nickname.includes(normalizedQuery);
      })
      .sort((a, b) => {
        const aNames = playerNameKeys(a);
        const bNames = playerNameKeys(b);
        const aRank = aNames.some(name => name === normalizedQuery) ? 0 : aNames.some(name => name.startsWith(normalizedQuery)) ? 1 : 2;
        const bRank = bNames.some(name => name === normalizedQuery) ? 0 : bNames.some(name => name.startsWith(normalizedQuery)) ? 1 : 2;
        return aRank - bRank || String(a?.name || '').localeCompare(String(b?.name || ''));
      })
      .slice(0, 8);

    // No match means this is a new registration. Keep the suggestion panel
    // completely hidden rather than showing an empty-state warning.
    if (!matches.length) { hidePlayerSuggestions(); return; }

    list.replaceChildren();
    matches.forEach(player => {
      const alreadyCheckedIn = !!queueDuplicateForCloudPlayer(player);
      const option = document.createElement('button');
      option.type = 'button';
      option.className = `registration-player-suggestion${alreadyCheckedIn ? ' is-checked-in' : ''}`;
      option.dataset.cloudId = String(player.cloudId ?? '');
      option.disabled = alreadyCheckedIn;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', String(alreadyCheckedIn));
      option.setAttribute('aria-disabled', String(alreadyCheckedIn));

      const copy = document.createElement('span');
      copy.className = 'registration-player-suggestion-copy';

      const nameLine = document.createElement('span');
      nameLine.className = 'registration-player-suggestion-name-line';
      const name = document.createElement('span');
      name.className = 'registration-player-suggestion-name';
      name.textContent = String(player.name || 'Player');
      nameLine.appendChild(name);

      const nicknameValue = String(player.nickname || '').trim();
      if (nicknameValue) {
        const nickname = document.createElement('span');
        nickname.className = 'registration-player-suggestion-nickname';
        nickname.textContent = `(${nicknameValue})`;
        nameLine.appendChild(nickname);
      }

      const normalizedGender = normalizePlayerGender(player);
      const gender = normalizedGender === 'Male' ? 'male' : normalizedGender === 'Female' ? 'female' : '';
      if (gender) {
        const genderIcon = document.createElement('span');
        genderIcon.className = `registration-player-suggestion-gender is-${gender}`;
        genderIcon.innerHTML = registrationGenderSvgIcon(gender);
        genderIcon.setAttribute('role', 'img');
        genderIcon.setAttribute('aria-label', gender === 'male' ? 'Male' : 'Female');
        nameLine.appendChild(genderIcon);
      }

      const details = document.createElement('span');
      details.className = 'registration-player-suggestion-details';
      const category = normalizePlayerSkill(player);
      if (category) {
        const skillBadge = document.createElement('span');
        skillBadge.className = `registration-player-suggestion-badge registration-player-suggestion-skill cloud-category-badge skill-${category.toLowerCase()}`;
        skillBadge.textContent = SKILL_LABELS[category] || category;
        details.appendChild(skillBadge);
      }
      const duprValue = getCloudPlayerDuprId(player);
      if (duprValue) {
        const duprBadge = document.createElement('span');
        duprBadge.className = 'registration-player-suggestion-badge registration-player-suggestion-dupr cloud-dupr-badge';
        duprBadge.textContent = `DUPR: ${duprValue}`;
        details.appendChild(duprBadge);
      }

      copy.append(nameLine);
      if (details.childElementCount) copy.append(details);

      const plus = document.createElement('span');
      plus.className = `registration-player-suggestion-arrow${alreadyCheckedIn ? ' is-checked-in' : ''}`;
      plus.setAttribute('aria-hidden', 'true');
      plus.textContent = alreadyCheckedIn ? '✓' : '+';
      option.append(copy, plus);
      if (!alreadyCheckedIn) option.addEventListener('click', () => chooseCloudPlayer(player));
      list.appendChild(option);
    });
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function clearSelectedCloudPlayerDetails() {
    selectedCloudPlayer = null;
    const nickname = $('registerNickname');
    const duprId = $('registerDuprId');
    const selfRating = $('registerSelfRating');
    if (nickname) nickname.value = '';
    if (duprId) duprId.value = '';
    if (selfRating) selfRating.value = '';
    selectedGender = '';
    selectedSkill = '';
    selectAvatar('');
    document.querySelectorAll('.gender-choice').forEach(button => {
      button.classList.remove('selected');
      button.setAttribute('aria-pressed', 'false');
    });
    document.querySelectorAll('.registration-skill-btn').forEach(button => {
      button.classList.remove('selected');
      button.setAttribute('aria-pressed', 'false');
    });
    const duprMessage = $('registrationDuprDuplicateMessage');
    if (duprMessage) { duprMessage.textContent = ''; duprMessage.hidden = true; }
    const duplicateMessage = $('registrationDuplicateMessage');
    if (duplicateMessage) { duplicateMessage.textContent = ''; duplicateMessage.hidden = true; }
  }

  function bindPlayerSuggestions() {
    const input = $('registerFullname');
    const list = $('registeredPlayerSuggestions');
    if (!input || !list) return;
    input.addEventListener('input', () => {
      renderPlayerSuggestions(input.value);
      updateSubmitButton();
    });
    input.addEventListener('focus', () => {
      if (!selectedCloudPlayer && input.value.trim()) renderPlayerSuggestions(input.value);
    });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape') { hidePlayerSuggestions(); return; }
      if (event.key === 'Enter' && !list.hidden) {
        const first = list.querySelector('.registration-player-suggestion:not(:disabled)');
        if (first) {
          event.preventDefault();
          const match = cloudPlayers.find(player => String(player.cloudId ?? '') === String(first.dataset.cloudId ?? ''));
          if (match) chooseCloudPlayer(match);
        }
      }
    });
    document.addEventListener('pointerdown', event => {
      if (!list.contains(event.target) && !input.closest('.registration-text-wrap')?.contains(event.target)) hidePlayerSuggestions();
    });
  }

  function selectAvatar(avatarId) {
    const value = String(avatarId || '').trim();
    if (value && !/^avatar-(?:0[1-9]|1[0-9]|2[01])$/.test(value)) return;
    selectedAvatarId = value;
    document.querySelectorAll('.registration-avatar-option').forEach(button => {
      const selected = !!value && button.dataset.avatarId === value;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    const selectedLabel = $('registrationAvatarSelectedLabel');
    const selectedLine = document.querySelector('.registration-avatar-selected-line');
    if (selectedLabel) selectedLabel.textContent = value
      ? `Avatar ${value.slice(-2)} selected`
      : 'No avatar selected · System will assign one automatically';
    if (selectedLine) {
      selectedLine.classList.toggle('is-auto-assigned', !value);
      const marker = selectedLine.querySelector('.registration-avatar-selected-check');
      if (marker) marker.textContent = value ? '✓' : '✦';
    }
  }

  function bindAvatarPicker() {
    const carousel = $('registrationAvatarCarousel');
    if (!carousel) return;
    const options = Array.from(carousel.querySelectorAll('.registration-avatar-option'));
    const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    function centerAvatar(button, behavior = 'smooth') {
      if (!button) return;
      const carouselRect = carousel.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      const buttonCenter = buttonRect.left + buttonRect.width / 2;
      const carouselCenter = carouselRect.left + carousel.clientWidth / 2;
      const maxScroll = Math.max(0, carousel.scrollWidth - carousel.clientWidth);
      const targetLeft = Math.max(0, Math.min(maxScroll, carousel.scrollLeft + buttonCenter - carouselCenter));
      carousel.scrollTo({ left: targetLeft, behavior: reducedMotion ? 'auto' : behavior });
    }

    function nearestAvatarToCenter() {
      const center = carousel.getBoundingClientRect().left + carousel.clientWidth / 2;
      let nearest = null;
      let nearestDistance = Infinity;
      options.forEach(button => {
        const rect = button.getBoundingClientRect();
        const distance = Math.abs((rect.left + rect.width / 2) - center);
        if (distance < nearestDistance) {
          nearest = button;
          nearestDistance = distance;
        }
      });
      return nearest;
    }

    let suppressClickUntil = 0;
    options.forEach((button, index) => {
      button.addEventListener('click', event => {
        if (performance.now() < suppressClickUntil) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        selectAvatar(button.dataset.avatarId);
        centerAvatar(button);
      });
      button.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        let nextIndex = index;
        if (event.key === 'ArrowRight') nextIndex = Math.min(options.length - 1, index + 1);
        if (event.key === 'ArrowLeft') nextIndex = Math.max(0, index - 1);
        if (event.key === 'Home') nextIndex = 0;
        if (event.key === 'End') nextIndex = options.length - 1;
        const next = options[nextIndex];
        if (!next) return;
        next.focus({ preventScroll: true });
        selectAvatar(next.dataset.avatarId);
        centerAvatar(next);
      });
    });

    // Native touch scrolling keeps mobile momentum; desktop mouse dragging is handled here.
    let pointerStartX = 0;
    let pointerStartY = 0;
    let scrollStartX = 0;
    let draggingMouse = false;
    let dragMoved = false;
    let trackingTouchSwipe = false;
    let touchSwipeMoved = false;

    carousel.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') {
        if (event.button !== 0) return;
        draggingMouse = true;
        dragMoved = false;
        pointerStartX = event.clientX;
        scrollStartX = carousel.scrollLeft;
        carousel.classList.add('is-dragging');
      } else {
        trackingTouchSwipe = true;
        touchSwipeMoved = false;
        pointerStartX = event.clientX;
        pointerStartY = event.clientY;
      }
    });

    window.addEventListener('pointermove', event => {
      if (draggingMouse) {
        const delta = event.clientX - pointerStartX;
        if (Math.abs(delta) > 5) dragMoved = true;
        if (dragMoved) {
          carousel.scrollLeft = scrollStartX - delta;
          if (event.cancelable) event.preventDefault();
        }
        return;
      }
      if (trackingTouchSwipe) {
        const deltaX = event.clientX - pointerStartX;
        const deltaY = event.clientY - pointerStartY;
        if (Math.abs(deltaX) > 9 && Math.abs(deltaX) > Math.abs(deltaY) * 1.15) {
          touchSwipeMoved = true;
        }
      }
    }, { passive: false });

    function finishPointerInteraction() {
      if (draggingMouse) {
        draggingMouse = false;
        carousel.classList.remove('is-dragging');
        if (dragMoved) {
          suppressClickUntil = performance.now() + 120;
          const nearest = nearestAvatarToCenter();
          if (nearest) {
            selectAvatar(nearest.dataset.avatarId);
            centerAvatar(nearest);
          }
        }
      }
      if (trackingTouchSwipe) {
        trackingTouchSwipe = false;
        if (touchSwipeMoved) suppressClickUntil = performance.now() + 120;
      }
      dragMoved = false;
      touchSwipeMoved = false;
    }

    window.addEventListener('pointerup', finishPointerInteraction);
    window.addEventListener('pointercancel', finishPointerInteraction);
  }

  function selectGender(gender) {
    if (!['Male', 'Female'].includes(gender)) return;
    selectedGender = gender;
    document.querySelectorAll('.gender-choice').forEach(button => {
      button.classList.toggle('selected', button.dataset.gender === gender);
      button.setAttribute('aria-pressed', String(button.dataset.gender === gender));
    });
    updateSubmitButton();
  }

  function selectSkill(skill) {
    const value = String(skill || '').toUpperCase();
    if (!SKILLS.has(value)) return;
    selectedSkill = value;
    document.querySelectorAll('.registration-skill-btn').forEach(button => {
      const selected = button.dataset.skill === value;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    updateSubmitButton();
  }

  function scheduleCloudRecordsRetry() {
    if (cloudRetryTimer || !organizerScope || registrationLinkInvalid) return;
    cloudRetryTimer = window.setTimeout(() => {
      cloudRetryTimer = null;
      loadCloudRecords();
    }, CLOUD_RETRY_DELAY_MS);
  }

  async function loadCloudRecords() {
    if (!organizerScope || registrationLinkInvalid) return false;
    if (cloudLoadPromise) return cloudLoadPromise;
    cloudLoadPromise = (async () => {
      const validationTask = organizerValidated ? Promise.resolve(true) : validateOrganizerRegistrationLink();
      try {
        const response = await fetch(scopedApiUrl('/api/cloud-records',{_:Date.now()}), {cache:'no-store',credentials:'same-origin'});
        if (response.status === 400 || response.status === 401 || response.status === 403 || response.status === 404) {
          const data = await response.json().catch(() => ({}));
          if (!organizerValidated) showRegistrationLinkNotice(data.error || 'This organizer registration link is invalid or inactive.');
          return false;
        }
        if (!response.ok) throw new Error('Registered Player Cloud is temporarily unavailable.');
        const data = await response.json();
        cloudPlayers = Array.isArray(data.records?.players) ? data.records.players : [];
        window.clearTimeout(cloudRetryTimer);
        cloudRetryTimer = null;
        bindCloudEvents();
        const searchInput = $('registerFullname');
        if (!selectedCloudPlayer && searchInput?.value.trim()) renderPlayerSuggestions(searchInput.value);
        updateSubmitButton();
        return true;
      } catch (error) {
        showRegistrationFormWhileConnecting('Registered Player Cloud is reconnecting. You can still complete the form; the server will check for duplicate players when you save.');
        scheduleCloudRecordsRetry();
        updateSubmitButton();
        return false;
      } finally {
        // Keep the organizer validation request alive independently. It can
        // confirm an ended or expired session even when the cloud list is slow.
        validationTask.then(valid => {
          if (!valid && !registrationLinkInvalid) scheduleCloudRecordsRetry();
        }).catch(() => scheduleCloudRecordsRetry());
        cloudLoadPromise = null;
      }
    })();
    return cloudLoadPromise;
  }

  function bindCloudEvents() {
    if (cloudEvents || !('EventSource' in window)) return;
    try {
      cloudEvents = new EventSource(scopedApiUrl('/api/shared-events'));
      cloudEvents.addEventListener('cloud-records', event => {
        try {
          const payload = JSON.parse(event.data);
          cloudPlayers = Array.isArray(payload.records?.players) ? payload.records.players : [];
          const searchInput = $('registerFullname');
          if (!selectedCloudPlayer && searchInput?.value.trim()) renderPlayerSuggestions(searchInput.value);
          updateSubmitButton();
        } catch (_) {}
      });
      cloudEvents.addEventListener('app-state', event => {
        try {
          const payload = JSON.parse(event.data);
          updateAppPlayers(payload.state);
          updateRegistrationSessionState(payload.state);
          const searchInput = $('registerFullname');
          if (!selectedCloudPlayer && searchInput?.value.trim()) renderPlayerSuggestions(searchInput.value);
          updateSubmitButton();
        } catch (_) {}
      });
      cloudEvents.onerror = () => setConnection(false, 'Reconnecting');
      cloudEvents.onopen = () => setConnection(registrationSessionAvailable, registrationSessionAvailable ? 'Live session active' : 'No live session');
    } catch (_) {
      cloudEvents = null;
    }
  }

  function resetForm() {
    selectedCloudPlayer = null;
    hidePlayerSuggestions();
    $('registerFullname').value = '';
    $('registerNickname').value = '';
    $('registerDuprId').value = '';
    $('registerSelfRating').value = '';
    selectedGender = '';
    selectedSkill = '';
    selectAvatar('');
    document.querySelectorAll('.gender-choice').forEach(button => {
      button.classList.remove('selected');
      button.setAttribute('aria-pressed', 'false');
    });
    document.querySelectorAll('.registration-skill-btn').forEach(button => {
      button.classList.remove('selected');
      button.setAttribute('aria-pressed', 'false');
    });
    updateSubmitButton();
  }

  async function verifyCloudPlayerCheckIn(player) {
    if (!player) return null;
    try {
      const response = await fetch(scopedApiUrl('/api/app-state', {_ : Date.now()}), {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: {'Accept': 'application/json'}
      });
      if (!response.ok) return null;
      const payload = await response.json().catch(() => null);
      if (!payload || payload.ok !== true || (payload.organizerId && String(payload.organizerId) !== organizerScope)) return null;
      const state = payload.state || {};
      updateAppPlayers(state);
      const cloudId = String(player.cloudId ?? '').trim();
      const name = normalizedName(player.name);
      const found = [...(Array.isArray(state.players) ? state.players : []), ...(Array.isArray(state.left) ? state.left : [])]
        .find(candidate =>
          (cloudId && String(candidate?.registeredCloudId || candidate?.registrationCloudId || '').trim() === cloudId)
          || (name && normalizedName(candidate?.name) === name)
        );
      return found ? {player: found, state} : {player: null, state};
    } catch (_) {
      return null;
    }
  }

  function finishCloudPlayerCheckIn(playerName, title = 'Player Checked In', detailPrefix = 'was added to this organizer’s live waiting queue.', cloudPlayer = null) {
    organizerValidated = true;
    registrationLinkInvalid = false;
    registrationSessionAvailable = true;
    registrationSessionBlockReason = '';
    // Reflect the successful check-in immediately on this device; the live
    // app-state event will reconcile the complete queue snapshot afterward.
    if (cloudPlayer && !queueDuplicateForCloudPlayer(cloudPlayer)) {
      appPlayers.push({name:String(cloudPlayer.name || playerName || ''), registeredCloudId:String(cloudPlayer.cloudId || '')});
    }
    const notice = $('registrationLinkNotice');
    if (notice) notice.hidden = true;
    const panel = $('registrationPagePanel');
    if (panel) panel.hidden = false;
    setConnection(true, 'Live session active');
    showFeedback(title, `${playerName} ${detailPrefix}`);
    resetForm();
    $('registerFullname').focus();
  }

  async function checkInSelectedCloudPlayer() {
    if (submitting) return;
    if (!selectedCloudPlayer || !isSelectedCloudPlayer()) {
      showRegistrationError('Select a player from the Registered Player Cloud suggestions before checking in.');
      return;
    }
    if (!organizerScope || registrationLinkInvalid) {
      showFeedback('Registration link unavailable', 'Please open the organizer-specific registration QR code or link supplied by your organizer.', true);
      return;
    }
    if (organizerValidated && !registrationSessionAvailable) {
      showFeedback(registrationSessionId ? 'Registration QR unavailable' : 'No active live session', registrationSessionBlockReason || 'Registration is closed until the organizer starts a live session.', true);
      return;
    }
    const state = updateSubmitButton();
    // Capture the editable values currently shown in the form. The cloud ID
    // continues to identify the existing profile; the fields below are the
    // requested updates to apply when this player checks in.
    const selectedPlayer = {
      ...selectedCloudPlayer,
      nickname: String($('registerNickname')?.value || '').normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 80),
      gender: selectedGender,
      category: selectedSkill,
      duprId: registrationDuprSession ? String($('registerDuprId')?.value || '').trim().toUpperCase() : '',
      selfRating: registrationDuprSession ? String($('registerSelfRating')?.value || '').trim() : ''
    };
    if (registrationDuprSession && !selectedPlayer.duprId) {
      showRegistrationError('DUPR ID is required for this DUPR session. Enter the player’s 6-character DUPR ID to check in.');
      $('registerDuprId')?.focus();
      return;
    }
    if (registrationDuprSession && !/^[A-Z0-9]{6}$/.test(selectedPlayer.duprId)) {
      showRegistrationError('DUPR ID must contain exactly 6 letters or numbers (for example, 1A2B3C).');
      $('registerDuprId')?.focus();
      return;
    }
    if (registrationDuprSession && selectedPlayer.selfRating && !/^\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?$/.test(selectedPlayer.selfRating)) {
      showRegistrationError('Enter self rating as a number, such as 2.5, or a range such as 2.5/4.0.');
      $('registerSelfRating')?.focus();
      return;
    }
    if (state.duplicate) {
      showFeedback('Player already in this queue', `${selectedPlayer.name} is already in this organizer’s live session.`, true);
      return;
    }
    if (!state.complete) {
      showRegistrationError('Please confirm the player’s gender and skill level before checking in.');
      return;
    }

    submitting = true;
    hideFeedback();
    updateSubmitButton();
    try {
      const requestParams = {dupr:registrationDuprSession ? '1' : '0'};
      if (registrationSessionId) requestParams.session = registrationSessionId;
      const response = await fetch(scopedApiUrl('/api/register-player', requestParams), {
        method: 'POST',
        headers: {'Content-Type':'application/json', 'Accept':'application/json'},
        cache: 'no-store',
        credentials: 'same-origin',
        body: JSON.stringify({
          checkInExisting:true,
          cloudId:String(selectedPlayer.cloudId),
          nickname:selectedPlayer.nickname,
          gender:selectedPlayer.gender,
          category:selectedPlayer.category,
          ...(registrationDuprSession ? {duprId:selectedPlayer.duprId,selfRating:selectedPlayer.selfRating} : {}),
          organizerId:organizerScope,
          sessionId:registrationSessionId
        })
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 409 && data.noActiveSession) {
        organizerValidated = true;
        registrationLinkInvalid = false;
        updateRegistrationSessionState({sessionActive:data.sessionActive===true,sessionId:data.sessionId||null,sessionEndedAt:data.sessionEndedAt||null});
        showFeedback(data.sessionMismatch ? 'Registration QR expired' : 'No active live session', data.error || registrationSessionBlockReason, true);
        return;
      }
      if (response.status === 409 && data.duplicate) {
        if (data.duplicateType === 'duprId') {
          showFeedback('DUPR ID already registered', data.error || 'This DUPR ID is already assigned to another Registered Player Cloud profile.', true);
          return;
        }
        const verification = await verifyCloudPlayerCheckIn(selectedPlayer);
        if (verification?.player) {
          finishCloudPlayerCheckIn(selectedPlayer.name, 'Already Checked In', 'is already in this organizer’s live session.', selectedPlayer);
          return;
        }
        showFeedback('Player already in this queue', data.error || `${selectedPlayer.name} is already in this organizer’s live session.`, true);
        return;
      }
      if (!response.ok || !data.ok || data.queued !== true) {
        // Confirm the organizer state before reporting a failure. The server may
        // have committed the queue write even if the response was interrupted.
        const verification = await verifyCloudPlayerCheckIn(selectedPlayer);
        if (verification?.player) {
          finishCloudPlayerCheckIn(selectedPlayer.name, 'Player Checked In', 'was added to this organizer’s live waiting queue.', selectedPlayer);
          return;
        }
        throw new Error(data.error || `The server rejected check-in (HTTP ${response.status}). Your selection is still on the form; please retry.`);
      }

      finishCloudPlayerCheckIn(data.queuePlayer?.name || data.player?.name || selectedPlayer.name, 'Player Checked In', 'was added to this organizer’s live waiting queue.', selectedPlayer);
    } catch (error) {
      // A dropped connection can happen after a successful server-side commit.
      // Read the organizer queue to distinguish that case from a real failure.
      const verification = await verifyCloudPlayerCheckIn(selectedPlayer);
      if (verification?.player) {
        finishCloudPlayerCheckIn(selectedPlayer.name, 'Player Checked In', 'was added to this organizer’s live waiting queue.', selectedPlayer);
      } else {
        const detail = error instanceof TypeError
          ? 'Unable to reach the check-in service. Your selected player is still on this form. Check your connection, then press Check In again.'
          : (error.message || 'Check-in could not be confirmed. Your selected player is still on this form; please retry.');
        showFeedback('Unable to confirm check-in', detail, true);
      }
    } finally {
      submitting = false;
      updateSubmitButton();
    }
  }

  async function submitRegistration() {
    if (submitting) return;
    if (!organizerScope || registrationLinkInvalid) {
      showFeedback('Registration link unavailable', 'Please open the organizer-specific registration QR code or link supplied by your organizer.', true);
      return;
    }
    // A successful GET may already have confirmed that this QR/session expired.
    // If the GET merely timed out, allow the POST to reach the server: the
    // registration endpoint performs the authoritative organizer/session check.
    if (organizerValidated && !registrationSessionAvailable) {
      showFeedback(registrationSessionId ? 'Registration QR unavailable' : 'No active live session', registrationSessionBlockReason || 'Registration is closed until the organizer starts a live session.', true);
      return;
    }
    const {fullname, duplicate, duplicateDupr, complete, isCloudCheckIn} = updateSubmitButton();
    if (isCloudCheckIn) return checkInSelectedCloudPlayer();
    hideFeedback();
    if (duplicateDupr) {
      const duprId = String($('registerDuprId')?.value || '').trim().toUpperCase();
      showFeedback('DUPR ID already registered', `This DUPR ID: ${duprId} is already registered under the name: ${duplicateDupr.name}.`, true);
      return;
    }
    if (duplicate) {
      showFeedback('This user is already registered', `${duplicate.name} is already saved in Registered Player Cloud. No duplicate profile was created.`, true);
      return;
    }
    if (!fullname) { showRegistrationError('Please enter the player’s full name.'); $('registerFullname').focus(); return; }
    const duprId = registrationDuprSession ? String($('registerDuprId')?.value || '').trim().toUpperCase() : '';
    const selfRating = registrationDuprSession ? String($('registerSelfRating')?.value || '').trim() : '';
    if (registrationDuprSession && !duprId) { showRegistrationError('DUPR ID is required for this DUPR session. Enter the player’s 6-character DUPR ID.'); $('registerDuprId').focus(); return; }
    if (registrationDuprSession && !/^[A-Z0-9]{6}$/.test(duprId)) { showRegistrationError('DUPR ID must contain exactly 6 letters or numbers (for example, 1A2B3C).'); $('registerDuprId').focus(); return; }
    if (registrationDuprSession && selfRating && !/^\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?$/.test(selfRating)) { showRegistrationError('Enter self rating as a number, such as 2.5, or a range such as 2.5/4.0.'); $('registerSelfRating').focus(); return; }
    if (!selectedGender) { showRegistrationError('Please select Male or Female.'); return; }
    if (!SKILLS.has(selectedSkill)) { showRegistrationError('Please select a skill level.'); return; }
    if (!complete) { updateSubmitButton(); return; }

    submitting = true;
    const button = $('registerSaveBtn');
    if (button) button.textContent = 'Registering…';
    updateSubmitButton();
    try {
      const registrationParamsForRequest = {dupr:registrationDuprSession?'1':'0'};
      if (registrationSessionId) registrationParamsForRequest.session = registrationSessionId;
      const response = await fetch(scopedApiUrl('/api/register-player', registrationParamsForRequest), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        cache: 'no-store',
        body: JSON.stringify({name: fullname, nickname: $('registerNickname').value.trim(), gender: selectedGender, category: selectedSkill, avatarId:selectedAvatarId || '', duprId, selfRating, duprMatch:registrationDuprSession, organizerId:organizerScope, sessionId:registrationSessionId})
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409 && data.noActiveSession) {
        organizerValidated = true;
        registrationLinkInvalid = false;
        updateRegistrationSessionState({sessionActive:data.sessionActive===true,sessionId:data.sessionId||null,sessionEndedAt:data.sessionEndedAt||null});
        showFeedback(data.sessionMismatch ? 'Registration QR expired' : 'No active live session', data.error || registrationSessionBlockReason, true);
        return;
      }
      if (response.status === 409 && data.duplicate) {
        const player = data.player || {name: fullname};
        if (data.duplicateType === 'duprId') {
          if (!duplicateDuprPlayer(player.duprId || duprId)) cloudPlayers.push({...player, duprId:player.duprId || duprId});
          updateSubmitButton();
          showFeedback('DUPR ID already registered', `This DUPR ID: ${duprId} is already registered under the name: ${player.name}.`, true);
        } else if (data.duplicateType === 'organizerQueue') {
          showFeedback('Player already in this queue', `${player.name} is already in this organizer’s live session. No duplicate was added.`, true);
        } else {
          if (!duplicatePlayer(player.name)) cloudPlayers.push(player);
          updateDuplicateMessage();
          showFeedback('This user is already registered', `${player.name} is already saved in Registered Player Cloud. No duplicate profile was created.`, true);
        }
        return;
      }
      if (!response.ok || !data.ok) throw new Error(data.error || 'Unable to register this player. Please try again.');
      if (data.queued !== true) throw new Error('The profile was saved, but the organizer queue did not confirm the check-in. Please retry or contact the organizer.');

      organizerValidated = true;
      registrationLinkInvalid = false;
      registrationSessionAvailable = true;
      registrationSessionBlockReason = '';
      if (!cloudPlayers.some(player => normalizedName(player && player.name) === normalizedName(data.player.name))) {
        cloudPlayers.push(data.player);
      }
      const notice = $('registrationLinkNotice');
      if (notice) notice.hidden = true;
      const panel = $('registrationPagePanel');
      if (panel) panel.hidden = false;
      setConnection(true, 'Live session active');
      showFeedback('Registered & Queued', `${data.player.name} was added to this organizer’s live queue.`);
      resetForm();
      $('registerFullname').focus();
    } catch (error) {
      if (error instanceof TypeError) {
        showFeedback('Registration not completed', 'The server did not confirm the save. Please retry before closing this page.', true);
      } else {
        showFeedback('Registration not completed', error.message || 'Please try again.', true);
      }
    } finally {
      submitting = false;
      updateSubmitButton();
    }
  }

  function bindNameHelpers() {
    ['registerFullname', 'registerNickname'].forEach(id => {
      const input = $(id);
      input.addEventListener('input', () => {
        if (id === 'registerFullname' && selectedCloudPlayer
          && normalizedName(input.value) !== normalizedName(selectedCloudPlayer.name)) {
          clearSelectedCloudPlayerDetails();
        }
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        input.value = formatName(input.value);
        try { input.setSelectionRange(start, end); } catch (_) {}
        updateSubmitButton();
        hideFeedback();
      });
    });
    document.querySelectorAll('.registration-enye-btn').forEach(button => {
      button.addEventListener('mousedown', event => event.preventDefault());
      button.addEventListener('click', () => {
        const input = $(button.dataset.target);
        if (!input) return;
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        input.focus();
        input.setRangeText('Ñ', start, end, 'end');
        input.dispatchEvent(new Event('input', {bubbles: true}));
      });
    });
  }

  document.querySelectorAll('.gender-choice').forEach(button => button.addEventListener('click', () => selectGender(button.dataset.gender)));
  document.querySelectorAll('.registration-skill-btn').forEach(button => button.addEventListener('click', () => selectSkill(button.dataset.skill)));
  $('registerSaveBtn').addEventListener('click', submitRegistration);
  $('registerFullname').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.defaultPrevented) submitRegistration(); });
  $('registerDuprId').addEventListener('input', () => {
    const input = $('registerDuprId');
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    try { input.setSelectionRange(Math.min(start, input.value.length), Math.min(end, input.value.length)); } catch (_) {}
    updateSubmitButton();
    hideFeedback();
  });
  $('registerSelfRating').addEventListener('input', () => {
    const input = $('registerSelfRating');
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    input.value = input.value.replace(/[^0-9./]/g, '').slice(0, 20);
    try { input.setSelectionRange(Math.min(start, input.value.length), Math.min(end, input.value.length)); } catch (_) {}
    updateSubmitButton();
    hideFeedback();
  });
  bindNameHelpers();
  bindPlayerSuggestions();
  bindAvatarPicker();
  syncDuprRegistrationFields();
  if ($('registrationPagePanel')) $('registrationPagePanel').hidden = !organizerScope;
  if ($('registrationLinkNotice')) {
    // A valid organizer link starts quietly; showing a temporary banner here
    // and hiding it after the first API response changes the panel's position.
    $('registrationLinkNotice').textContent = '';
    $('registrationLinkNotice').hidden = true;
  }
  if (!organizerScope) showRegistrationLinkNotice('This registration page is organizer-specific. Please scan the registration QR code or open the link provided by your organizer.');
  syncRegistrationEyebrowTheme();
  loadCloudRecords();
  document.addEventListener('visibilitychange', () => {
    const frame = $('registrationOrganizerLogoFrame');
    if (document.hidden) stopRegistrationOrganizerLogoEdgeAnimation();
    else if (frame?.classList.contains('has-organizer-edge-mask')) startRegistrationOrganizerLogoEdgeAnimation(frame);
  });
  window.addEventListener('pagehide', () => {
    stopRegistrationOrganizerLogoEdgeAnimation();
    if (cloudRetryTimer) window.clearTimeout(cloudRetryTimer);
    cloudRetryTimer = null;
    if (cloudEvents) cloudEvents.close();
  }, {once:true});
})();
