const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const ROOT = __dirname;
const APP_BUILD_VERSION = 'ppm-player-id-import-merge-20261230-v2';
const SESSION_IMPORT_API_PATH = '/api/organizer-dashboard/sessions/import';
const DATA_DIR = process.env.PICKLE_DATA_DIR ? path.resolve(process.env.PICKLE_DATA_DIR) : path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'live-state.json');
const THEME_FILE = path.join(DATA_DIR, 'live-theme.json');
const APP_STATE_FILE = path.join(DATA_DIR, 'app-state.json');
const CLOUD_RECORDS_FILE = path.join(DATA_DIR, 'registered-player-cloud.json');
const REGISTERED_PLAYERS_CSV_FILE = path.join(DATA_DIR, 'registered-players.csv');
const ORGANIZERS_FILE = path.join(DATA_DIR, 'organizer-accounts.json');
const REGISTERED_COURTS_FILE = path.join(DATA_DIR, 'registered-courts-directory.json');
const CLUB_ID_SEQUENCE_FILE = path.join(DATA_DIR, 'club-id-sequence.json');
const PORT = Math.max(1, Number(process.env.PORT) || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const MIME = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'};

const ORGANIZER_MENU_ACTION_KEYS = Object.freeze([
  'sessionsImportCsv', 'sessionsExportCsv',
  'playersImportCsv', 'playersExportCsv', 'playersEdit', 'playersDelete',
  'matchesExportDuprCsv', 'rankingsExport',
  'courtsImportCsv', 'courtsExportCsv', 'courtsEdit', 'courtsDelete',
  'reportsFullBackup'
]);
function organizerMenuActionFlagEnabled(value) {
  if (value === true || value === 1) return true;
  return ['true', '1', 'yes', 'on', 'enabled'].includes(String(value ?? '').trim().toLowerCase());
}
function organizerMenuActionVisibilityFor(account) {
  const saved = account?.menuActionVisibility && typeof account.menuActionVisibility === 'object'
    ? account.menuActionVisibility
    : {};
  return Object.fromEntries(ORGANIZER_MENU_ACTION_KEYS.map(key => [key, organizerMenuActionFlagEnabled(saved[key])]));
}
const allowedFiles = new Set(['index.html','panel.html','session.html','queueing.html','pickleball-p-emblem.png','live-session-indicator.png','team-player-empty-icon.png','live.html','Registration.html','registration-page-panel-icon.png','dashboard.html']);
// Browser assets are deliberately kept at the repository root for deployment.
for (const jsFile of ['auth-session.js','dashboard.js','live-view.js','login.js','network-skeleton.js','network-validation.js','panel.js','queueing-app-loader.js','queueing-service-worker.js','registration-app.js','script.js','start-page.js','tab-auth.js']) {
  allowedFiles.add(jsFile);
}
for (let avatarNumber = 1; avatarNumber <= 21; avatarNumber += 1) {
  allowedFiles.add(`registration-avatar-${String(avatarNumber).padStart(2, '0')}.png`);
}
for (const cssFile of ['dashboard.css','live-view.css','login.css','network-skeleton.css','panel.css','queueing-premium-fonts.css','queueing-refresh.css','registration-page.css','searchbar-device-fix.css','session-brand.css','session-settings-polish.css','style.css']) {
  allowedFiles.add(cssFile);
}
let latestState = null;
let sharedAppState = null;
let sharedAppRevision = 0;
let sharedAppUpdatedAt = null;
let sharedAppClientId = null;
let sharedCloudRecords = null;
let sharedCloudRevision = 0;
let sharedCloudUpdatedAt = null;
let sharedCloudClientId = null;
let sharedCloudPersistenceQueue = Promise.resolve();
let liveTheme = 'light';
const subscribers = new Set();
const liveSubscriberScopes = new Map();
const liveSubscriberSessionScopes = new Map();
const sharedSubscribers = new Set();
const sharedSubscriberScopes = new Map();
const sharedSubscriberSessionScopes = new Map();
const sharedSubscriberPublic = new Map();
const requestRateBuckets = new Map();
let rateLimiterOperations = 0;
let dbPool = null;
let organizerAccounts = [];
let registeredCourtsDirectory = [];
let nextClubIdSequence = 1;
const organizerAppStates = new Map();
const organizerLiveStates = new Map();
const MAX_ACTIVE_LIVE_SESSIONS = 2;
const organizerAttendanceRecords = new Map();
// A deleted completed session must not be recreated by the legacy recovery path
// or re-uploaded by a Queueing tab that was left open on another device.
const organizerDeletedSessions = new Map();
// Keep a complete, organizer-scoped copy of every deleted Open Play session.
// Backups are shown only on the Dashboard's Open Play Sessions page.
const organizerSessionBackups = new Map();
// Serialize queue-state writes per organizer. Registration-page commits and
// normal queue autosaves must not both read the same revision and overwrite
// each other's state before either write becomes visible.
const organizerAppStateWriteQueues = new Map();
let registeredPlayerCommitQueue = Promise.resolve();
function withOrganizerAppStateWriteLock(organizerId, task) {
  const key = String(organizerId || '');
  const previous = organizerAppStateWriteQueues.get(key) || Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  organizerAppStateWriteQueues.set(key, next);
  return next.finally(() => {
    if (organizerAppStateWriteQueues.get(key) === next) organizerAppStateWriteQueues.delete(key);
  });
}
function withRegisteredPlayerCommitLock(task) {
  const next = registeredPlayerCommitQueue.catch(() => {}).then(task);
  registeredPlayerCommitQueue = next.catch(() => {});
  return next;
}

// Signed organizer and panel sessions. Credentials and the signing secret stay server-side.
const AUTH_USERNAME = String(process.env.ORGANIZER_USERNAME || '').trim();
const AUTH_PASSWORD = String(process.env.ORGANIZER_PASSWORD || '');
const PANEL_USERNAME = String(process.env.PANEL_USERNAME || 'admin').trim();
const PANEL_PASSWORD = String(process.env.PANEL_PASSWORD || '');
const SESSION_SECRET = String(process.env.SESSION_SECRET || '');
const AUTH_COOKIE = 'ppm_organizer_session';
const PANEL_AUTH_COOKIE = 'ppm_panel_session';
const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
// Organizer approval was enabled at 2026-10-26 00:00 Asia/Manila (2026-10-25 16:00 UTC).
// This cutoff lets us safely migrate applications created by an older deployment while
// preserving organizer accounts that already existed before approval was introduced.
const ORGANIZER_APPROVAL_CUTOVER_MS = Date.parse('2026-10-25T16:00:00.000Z');
function organizerCreatedBy(account) {
  return String(account?.createdBy || 'registration').trim().toLowerCase();
}
function isAdminCreatedAccount(account) {
  const source = organizerCreatedBy(account);
  return source === 'panel' || source === 'legacy-environment';
}
function isLegacyPreApprovalAccount(account) {
  if (!account || isAdminCreatedAccount(account) || account.applicationSubmittedAt) return false;
  const createdAt = Date.parse(account.createdAt || '');
  return Number.isFinite(createdAt) && createdAt < ORGANIZER_APPROVAL_CUTOVER_MS;
}
function isRecentUnapprovedSelfRegistration(account) {
  if (!account || String(account.approvalStatus || '').trim().toLowerCase() === 'rejected') return false;
  if (isAdminCreatedAccount(account) || account.adminApproved === true) return false;
  const status = String(account.approvalStatus || '').trim().toLowerCase();
  // Keep legitimate approvals from the previous build, whose confirmation
  // action recorded approvedAt. Startup migration turns this into adminApproved.
  if (status === 'approved' && account.approvedAt) return false;
  // New application records remain pending regardless of active=true or a stale
  // default approvalStatus value written by an older deployment.
  if (account.applicationSubmittedAt) return true;
  const createdAt = Date.parse(account.createdAt || '');
  // Missing timestamps are ambiguous: fail closed and require admin approval.
  return !Number.isFinite(createdAt) || createdAt >= ORGANIZER_APPROVAL_CUTOVER_MS;
}
function effectiveApprovalStatus(account) {
  const status = String(account?.approvalStatus || '').trim().toLowerCase();
  if (status === 'rejected') return 'rejected';
  if (status === 'pending') return 'pending';
  if (isAdminCreatedAccount(account)) return 'approved';
  if (account?.adminApproved === true) return 'approved';
  // A timestamp created by the previous admin-confirmation endpoint is a valid
  // legacy confirmation. Startup migration persists it as adminApproved=true.
  if (status === 'approved' && account?.approvedAt) return 'approved';
  if (isLegacyPreApprovalAccount(account)) return 'approved';
  // Crucially, unknown/new self-registrations fail closed; they never become
  // approved merely because active=true or approvalStatus was omitted.
  if (isRecentUnapprovedSelfRegistration(account)) return 'pending';
  return 'pending';
}
function authIsConfigured() {
  return !!(SESSION_SECRET && ((PANEL_USERNAME && PANEL_PASSWORD) || organizerAccounts.some(a => a.active === true && effectiveApprovalStatus(a) === 'approved')));
}
function panelIsConfigured() { return !!(PANEL_USERNAME && PANEL_PASSWORD && SESSION_SECRET); }
function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
function signSessionPayload(encodedPayload) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(encodedPayload).digest('base64url');
}
function getCookieValue(req, name) {
  const raw = String(req.headers.cookie || '');
  for (const item of raw.split(';')) {
    const index = item.indexOf('=');
    if (index < 0) continue;
    if (item.slice(0, index).trim() === name) return item.slice(index + 1).trim();
  }
  return '';
}
function accountById(id) {
  return organizerAccounts.find(account => account && account.id === String(id || '') && account.active === true && effectiveApprovalStatus(account) === 'approved') || null;
}
function publicRegisteredCourtsFor(organizerId) {
  return registeredCourtsDirectory
    .filter(court => court && court.id && court.name && court.location)
    .map(court => {
      const ownerId = String(court.ownerId || '');
      const owner = organizerAccounts.find(account => account && String(account.id) === ownerId) || null;
      const { ownerId: _privateOwnerId, ...publicCourt } = court;
      return {
        ...publicCourt,
        ownerName: String(court.ownerName || owner?.displayName || owner?.username || 'Organizer'),
        ownerSlug: String(owner?.slug || court.ownerSlug || ''),
        isOwner: !!organizerId && ownerId === String(organizerId)
      };
    })
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')) || String(a.location || '').localeCompare(String(b.location || '')));
}
async function persistRegisteredCourtsDirectory() {
  await saveStoredBatch([{key:'registered-courts-directory',filePath:REGISTERED_COURTS_FILE,value:registeredCourtsDirectory}]);
}
function accountByUsername(username) {
  const normalized = String(username || '').trim().toLocaleLowerCase();
  return organizerAccounts.find(account => account && String(account.username || '').trim().toLocaleLowerCase() === normalized) || null;
}
function accountByLoginIdentifier(identifier) {
  const normalized = String(identifier || '').trim().toLocaleLowerCase();
  if (!normalized) return null;
  // Prefer the unique account username; otherwise allow an exact club / organizer name.
  const usernameMatch = accountByUsername(normalized);
  if (usernameMatch) return usernameMatch;
  return organizerAccounts.find(account => account
    && String(account.displayName || '').trim().toLocaleLowerCase() === normalized
    && account.active === true
    && effectiveApprovalStatus(account) === 'approved')
    || organizerAccounts.find(account => account
      && String(account.displayName || '').trim().toLocaleLowerCase() === normalized)
    || null;
}
function slugifyOrganizerName(value) {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
}
function uniqueOrganizerSlug(displayName, username, excludeId = '') {
  const base = slugifyOrganizerName(displayName) || slugifyOrganizerName(username) || 'organizer';
  const used = new Set(organizerAccounts
    .filter(account => account && account.id !== excludeId)
    .map(account => String(account.slug || '').trim().toLowerCase())
    .filter(Boolean));
  if (!used.has(base)) return base;
  const owner = organizerAccounts.find(account => account && account.id === excludeId);
  const clubSuffix = String(owner?.clubId || '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  const suffix = clubSuffix || slugifyOrganizerName(username) || 'club';
  let candidate = `${base}-${suffix}`.slice(0, 70).replace(/-+$/g, '');
  let sequence = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${suffix}-${sequence++}`.slice(0, 70).replace(/-+$/g, '');
  }
  return candidate;
}
function ensureOrganizerSlug(account) {
  if (!account || typeof account !== 'object') return false;
  const current = String(account.slug || '').trim().toLowerCase();
  const safeCurrent = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(current) ? current : '';
  const duplicate = safeCurrent && organizerAccounts.some(other => other && other !== account && String(other.slug || '').trim().toLowerCase() === safeCurrent);
  if (safeCurrent && !duplicate) {
    if (account.slug !== safeCurrent) { account.slug = safeCurrent; return true; }
    return false;
  }
  account.slug = uniqueOrganizerSlug(account.displayName, account.username, account.id);
  return true;
}
function accountBySlug(slug) {
  const normalized = String(slug || '').trim().toLowerCase();
  if (!normalized) return null;
  return organizerAccounts.find(account => account && String(account.slug || '').trim().toLowerCase() === normalized && account.active === true && effectiveApprovalStatus(account) === 'approved') || null;
}
function accountByPublicIdentifier(value) {
  const identifier = String(value || '').trim();
  return accountById(identifier) || accountBySlug(identifier);
}
function getAuthSession(req, requestedRole = 'organizer') {
  if (!SESSION_SECRET) return null;
  const role = requestedRole === 'panel' ? 'panel' : 'organizer';
  // A successful login creates a signed HttpOnly cookie scoped to this role.
  // Browsers automatically send it to every same-origin page in this browser
  // profile, so Dashboard -> Session -> Queueing works without a second login.
  // A different device/browser has no cookie and must sign in independently.
  // The fallback to the old shared cookie for Panel accepts pre-update admin
  // sessions until they expire or are replaced by a new login.
  const token = role === 'panel'
    ? (getCookieValue(req, PANEL_AUTH_COOKIE) || getCookieValue(req, AUTH_COOKIE))
    : getCookieValue(req, AUTH_COOKIE);
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, suppliedSignature] = parts;
  const expectedSignature = signSessionPayload(encodedPayload);
  if (!safeEqual(suppliedSignature, expectedSignature)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (!payload || Number(payload.exp) <= Date.now()) return null;
    if (role === 'panel') {
      if (payload.role === 'panel' && panelIsConfigured() && payload.u === PANEL_USERNAME) {
        return {role:'panel', username:PANEL_USERNAME, organizerId:null, exp:Number(payload.exp)};
      }
      return null;
    }
    if (payload.role === 'panel') return null;
    const account = payload.role === 'organizer' && payload.id ? accountById(payload.id) : (payload.role ? null : accountByUsername(payload.u));
    // A token from the previous single-organizer build remains valid until it expires,
    // provided the matching legacy account still exists and is active.
    if (account && String(payload.u || '').toLocaleLowerCase() === String(account.username).toLocaleLowerCase()) {
      return {role:'organizer', username:account.username, displayName:account.displayName || account.username, organizerId:account.id, exp:Number(payload.exp)};
    }
    return null;
  } catch (_) { return null; }
}
function isAuthenticated(req) { return getAuthSession(req, 'organizer')?.role === 'organizer'; }
function isPanelAuthenticated(req) { return getAuthSession(req, 'panel')?.role === 'panel'; }
function hasRoleSession(req, role) {
  // Cookie-based role verification is shared across pages in the same browser,
  // but is not shared with a separate device or browser profile.
  return getAuthSession(req, role)?.role === role;
}
function makeSessionToken(username, role = 'organizer', organizerId = null) {
  const now = Date.now();
  const payload = Buffer.from(JSON.stringify({
    u: username,
    role,
    ...(organizerId ? {id:organizerId} : {}),
    iat: now,
    exp: now + SESSION_MAX_AGE_SECONDS * 1000,
    nonce: crypto.randomBytes(16).toString('hex')
  })).toString('base64url');
  return `${payload}.${signSessionPayload(payload)}`;
}
function cookieOptions(req, maxAge) {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const secure = process.env.NODE_ENV === 'production' || forwardedProto === 'https';
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
function setRedirect(res, location) {
  res.writeHead(302, {'Location':location,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end();
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}
function verifyPassword(password, storedHash) {
  const [scheme, salt, expectedHex] = String(storedHash || '').split('$');
  if (scheme !== 'scrypt' || !salt || !expectedHex) return false;
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    const actual = crypto.scryptSync(String(password), salt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (_) { return false; }
}

// The login hash remains the source of truth for authentication. An encrypted
// copy is kept only so an authenticated panel administrator can view/reset the
// organizer password. Older hash-only accounts cannot be decrypted and must
// have their password reset once before it can be shown in the panel.
function organizerPasswordVaultKey() {
  if (!SESSION_SECRET) return null;
  return crypto.createHash('sha256').update(`pick-point-match:organizer-password-vault:v1:${SESSION_SECRET}`).digest();
}
function encryptOrganizerPassword(password) {
  const key = organizerPasswordVaultKey();
  if (!key) return null;
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(String(password), 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
  } catch (_) { return null; }
}
function decryptOrganizerPassword(envelope) {
  const key = organizerPasswordVaultKey();
  if (!key || typeof envelope !== 'string') return null;
  const parts = envelope.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  try {
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ciphertext = Buffer.from(parts[3], 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch (_) { return null; }
}
function normalizeOrganizerDuprId(value) {
  return String(value || '').trim().replace(/^DUPR\s*:\s*/i, '').replace(/\s+/g, '').toUpperCase();
}
function organizerDuprIdFor(account) {
  const candidates = [account?.duprId, account?.personalDuprId, account?.duprID, account?.dupr_id, account?.organizerDuprId, account?.organizer_dupr_id, account?.dupr];
  for (const candidate of candidates) {
    const normalized = normalizeOrganizerDuprId(candidate);
    if (normalized) return normalized;
  }
  return '';
}
function formatClubId(sequence) {
  return String(sequence).padStart(4, '0');
}
function numericClubId(value) {
  const text = String(value || '').trim();
  return /^\d{4,}$/.test(text) ? Number(text) : null;
}
function allocateClubId() {
  const used = new Set(organizerAccounts.map(account => String(account?.clubId || '').trim()).filter(Boolean));
  let sequence = Math.max(1, Number(nextClubIdSequence) || 1);
  let clubId = formatClubId(sequence);
  while (used.has(clubId)) {
    sequence += 1;
    clubId = formatClubId(sequence);
  }
  nextClubIdSequence = sequence + 1;
  return clubId;
}
function ensureOrganizerClubIds() {
  let changed = false;
  const seen = new Set();
  // Preserve the first occurrence of each valid generated ID; repair blanks,
  // malformed IDs, and duplicates without allowing admin edits to override IDs.
  for (const account of organizerAccounts) {
    const clubId = String(account?.clubId || '').trim();
    if (numericClubId(clubId) !== null && !seen.has(clubId)) {
      account.clubId = clubId;
      seen.add(clubId);
    } else {
      if (clubId) changed = true;
      account.clubId = null;
    }
  }
  const largest = [...seen].map(numericClubId).filter(Number.isSafeInteger).reduce((max, value) => Math.max(max, value), 0);
  nextClubIdSequence = Math.max(1, Number(nextClubIdSequence) || 1, largest + 1);
  for (const account of organizerAccounts) {
    if (account.clubId) continue;
    let clubId = formatClubId(nextClubIdSequence);
    while (seen.has(clubId)) {
      nextClubIdSequence += 1;
      clubId = formatClubId(nextClubIdSequence);
    }
    account.clubId = clubId;
    seen.add(clubId);
    nextClubIdSequence += 1;
    changed = true;
  }
  return changed;
}
function clubIdSequenceRecord() {
  return {next:Math.max(1, Number(nextClubIdSequence) || 1)};
}
function safeOrganizerLogo(value) {
  return typeof value === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value.trim()) ? value.trim() : null;
}
function organizerLogoFor(account) {
  return safeOrganizerLogo(account?.profileImage) || safeOrganizerLogo(account?.organizerLogo) || safeOrganizerLogo(account?.logoData) || safeOrganizerLogo(account?.logo);
}
function safeOrganizerProfileImage(value) {
  const image = typeof value === 'string' ? value.trim() : '';
  if (!image || image.length > 5 * 1024 * 1024) return null;
  if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(image)) return image;
  try {
    const parsed = new URL(image);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch (_) {
    return null;
  }
}
function safeOrganizerProfileLink(value) {
  const link = typeof value === 'string' ? value.trim() : '';
  if (!link || link.length > 1000) return null;
  try {
    const parsed = new URL(link);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.href;
  } catch (_) {
    return null;
  }
}
function organizerProfileDetailsFor(account) {
  return {
    background: safeOrganizerProfileImage(account?.profileBackground || account?.backgroundImage || account?.coverImage || account?.profileBanner),
    notes: String(account?.organizerNotes || account?.profileNotes || account?.notes || account?.description || '').normalize('NFC').trim().slice(0, 100),
    reclubUrl: safeOrganizerProfileLink(account?.reclubUrl || account?.reclubLink),
    facebookUrl: safeOrganizerProfileLink(account?.facebookUrl || account?.facebookLink)
  };
}
function organizerLiveProfileStatsFor(organizerId) {
  const records = sharedCloudRecords || {players:[],logs:[],sessions:[]};
  const allPlayers = Array.isArray(records.players) ? records.players : [];
  const registeredPlayerCount = allPlayers.filter(player => player && player.historicalOnly !== true).length;
  const allSessions = Array.isArray(records.sessions) ? records.sessions : [];
  const activeOrganizers = organizerAccounts
    .filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved')
    .sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  const legacyOwnerId = activeOrganizers[0]?.id || null;
  const sessions = allSessions.filter(session =>
    String(session?.organizerId || '') === organizerId || (!session?.organizerId && legacyOwnerId === organizerId)
  );
  const sessionIds = new Set(sessions.map(session => String(session?.id || '')).filter(Boolean));
  const allLogs = Array.isArray(records.logs) ? records.logs : [];
  const recordedMatchCount = allLogs.filter(log =>
    String(log?.organizerId || '') === organizerId || (log?.sessionId && sessionIds.has(String(log.sessionId)))
  ).length;
  const activeLiveEntries = activeOrganizerAppSessions(organizerId);
  const liveSessionIds = activeLiveEntries.map(entry => getSessionId(entry.state)).filter(Boolean);
  const sessionCount = sessions.length + liveSessionIds.filter(sessionId => !sessionIds.has(sessionId)).length;
  return {registeredPlayerCount, recordedMatchCount, sessionCount};
}
function organizerPublicRecord(account) {
  const approvalStatus = effectiveApprovalStatus(account);
  const active = account.active !== false && approvalStatus === 'approved';
  return {
    id:account.id,
    clubId:String(account.clubId || '').trim() || null,
    slug:String(account.slug || '').trim() || null,
    username:account.username,
    displayName:account.displayName || account.username,
    profileImage:organizerLogoFor(account),
    duprId:organizerDuprIdFor(account) || null,
    active,
    approvalStatus,
    adminApproved:account.adminApproved === true,
    createdAt:account.createdAt || null,
    applicationSubmittedAt:account.applicationSubmittedAt || null,
    approvedAt:account.approvedAt || null,
    lastLoginAt:account.lastLoginAt || null,
    createdBy:account.createdBy || 'registration'
  };
}
function organizerPanelRecord(account) {
  const passwordDisplay = decryptOrganizerPassword(account.passwordEncrypted);
  return {
    ...organizerPublicRecord(account),
    duprId:organizerDuprIdFor(account) || null,
    duprOrganizerId:String(account.duprOrganizerId || account.dupr_organizer_id || '').trim() || null,
    passwordDisplay,
    passwordAvailable:typeof passwordDisplay === 'string' && passwordDisplay.length > 0
  };
}
function makeOrganizerRecord(username, password, displayName, createdBy = 'registration') {
  const now = new Date().toISOString();
  const requiresApproval = !['panel','legacy-environment'].includes(String(createdBy || '').trim().toLowerCase());
  return {
    id:crypto.randomUUID(), clubId:allocateClubId(), username, displayName:displayName || username, profileImage:null,
    passwordHash:hashPassword(password), passwordEncrypted:encryptOrganizerPassword(password), active:!requiresApproval,
    approvalStatus:requiresApproval ? 'pending' : 'approved',
    adminApproved:!requiresApproval,
    ...(requiresApproval ? {applicationSubmittedAt:now} : {approvedAt:now, approvalConfirmedBy:'panel'}),
    createdAt:now, lastLoginAt:null, createdBy
  };
}
function getDefaultOrganizer() {
  return organizerAccounts.find(account => account && account.active === true && effectiveApprovalStatus(account) === 'approved') || null;
}
function resolveOrganizerId(req, url, body = null, allowDefault = false) {
  const auth = getAuthSession(req);
  if (auth?.role === 'organizer') return auth.organizerId;
  const requested = String(url?.searchParams?.get('organizer') || body?.organizerId || '').trim();
  if (requested) return accountByPublicIdentifier(requested)?.id || null;
  if (allowDefault) return getDefaultOrganizer()?.id || null;
  return null;
}
function defaultAppEntry() { return {revision:0,updatedAt:null,clientId:null,state:null}; }
function getOrganizerAppEntry(id, requestedSessionId = '') {
  if (!id) return {revision:sharedAppRevision,updatedAt:sharedAppUpdatedAt,clientId:sharedAppClientId,state:sharedAppState};
  const primary = organizerAppStates.get(id) || defaultAppEntry();
  const sessionId = String(requestedSessionId || '').trim();
  if (!sessionId || getSessionId(primary.state) === sessionId) return primary;
  const scoped = primary.sessionEntries && primary.sessionEntries[sessionId];
  return scoped && typeof scoped === 'object' ? scoped : defaultAppEntry();
}
function buildOrganizerAppStorageEntry(id, entry, requestedSessionId = '') {
  const primary = organizerAppStates.get(id) || defaultAppEntry();
  const sessionId = String(requestedSessionId || getSessionId(entry?.state) || '').trim();
  if (!primary.state || !sessionId || getSessionId(primary.state) === sessionId) {
    return {...entry,sessionEntries:primary.sessionEntries && typeof primary.sessionEntries === 'object' ? primary.sessionEntries : {}};
  }
  return {...primary,sessionEntries:{...(primary.sessionEntries || {}),[sessionId]:entry}};
}
function activeOrganizerAppSessions(id) {
  const primary = organizerAppStates.get(id) || defaultAppEntry();
  const entries = [];
  if (primary.state?.sessionActive === true && !isEndedSessionState(primary.state) && getSessionId(primary.state)) entries.push(primary);
  for (const entry of Object.values(primary.sessionEntries || {})) {
    if (entry?.state?.sessionActive === true && !isEndedSessionState(entry.state) && getSessionId(entry.state)) entries.push(entry);
  }
  return entries.sort((a,b) => String(a.updatedAt || '').localeCompare(String(b.updatedAt || '')));
}
function getOrganizerLiveState(id, requestedSessionId = '') {
  if (!id) return latestState;
  const primary = organizerLiveStates.get(id) || null;
  const sessionId = String(requestedSessionId || '').trim();
  if (!sessionId || String(primary?.sessionId || '') === sessionId) return primary;
  const scoped = primary?.sessionEntries && primary.sessionEntries[sessionId];
  return scoped && typeof scoped === 'object' ? scoped : null;
}
function publicLiveStateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return snapshot;
  if (!Object.prototype.hasOwnProperty.call(snapshot,'sessionEntries')) return snapshot;
  const {sessionEntries: _sessionEntries, ...publicSnapshot} = snapshot;
  return publicSnapshot;
}
function buildOrganizerLiveStorageEntry(id, snapshot, requestedSessionId = '') {
  const primary = organizerLiveStates.get(id) || null;
  const sessionId = String(requestedSessionId || getSessionId(snapshot) || '').trim();
  if (!primary || !sessionId || String(primary.sessionId || '') === sessionId) {
    return {...snapshot,sessionEntries:primary?.sessionEntries && typeof primary.sessionEntries === 'object' ? primary.sessionEntries : {}};
  }
  return {...primary,sessionEntries:{...(primary.sessionEntries || {}),[sessionId]:snapshot}};
}
function organizerDataPath(prefix, id) { return path.join(DATA_DIR, `${prefix}-${String(id).replace(/[^a-zA-Z0-9_-]/g, '')}.json`); }
function getOrganizerDeletedSessions(id) {
  const saved = organizerDeletedSessions.get(String(id || ''));
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}
function isOrganizerSessionDeleted(organizerId, sessionId) {
  const id = String(sessionId || '').trim();
  return !!id && Object.prototype.hasOwnProperty.call(getOrganizerDeletedSessions(organizerId), id);
}
function getOrganizerSessionBackups(organizerId) {
  const saved = organizerSessionBackups.get(String(organizerId || ''));
  return Array.isArray(saved) ? saved : [];
}
function organizerSessionBackupSummaries(organizerId) {
  return getOrganizerSessionBackups(organizerId)
    .slice()
    .sort((a,b) => String(b?.createdAt || '').localeCompare(String(a?.createdAt || '')))
    .map(backup => {
      const session = backup?.session && typeof backup.session === 'object' ? backup.session : {};
      const attendance = backup?.attendance && typeof backup.attendance === 'object' ? backup.attendance : {};
      return {
        id:String(backup?.id || ''),
        originalSessionId:String(backup?.originalSessionId || session.id || ''),
        createdAt:backup?.createdAt || null,
        session:{
          sessionName:String(session.sessionName || session.title || 'Open Play Session'),
          startedAt:session.startedAt || null,
          endedAt:session.endedAt || null,
          duprLocation:String(session.duprLocation || session.location || ''),
          duprLocationCoordinates:session.duprLocationCoordinates || session.locationCoordinates || null,
          playerCount:Number(session.playerCount) || (Array.isArray(attendance.participants) ? attendance.participants.length : 0)
        },
        attendanceCount:Array.isArray(attendance.participants) ? attendance.participants.length : 0,
        matchCount:Array.isArray(backup?.logs) ? backup.logs.length : 0,
        restoredAt:backup?.restoredAt || null,
        restoredSessionId:String(backup?.restoredSessionId || ''),
        // Older backups predate this explicit marker. They were created only
        // from non-live sessions, so preserve that meaning when listing them.
        resolved:backup?.resolved === true || (backup?.resolved !== false && session.isLive !== true),
        resolvedAt:backup?.resolvedAt || session.endedAt || null
      };
    })
    .filter(backup => backup.id);
}
async function writeOrganizerSessionBackupsMirror(organizerId, backups) {
  try {
    await writeFileAtomic(organizerDataPath('session-backups',organizerId),JSON.stringify(Array.isArray(backups) ? backups : []));
  } catch (err) {
    // PostgreSQL remains the durable source of truth on hosted deployments.
    // Keep a readable JSON mirror whenever the instance filesystem permits it.
    console.warn('Could not refresh organizer session-backup JSON mirror:',err?.message || err);
  }
}
function defaultOrganizerAttendance() { return {sessions:{}}; }
function getOrganizerAttendance(id) {
  if (!organizerAttendanceRecords.has(id)) organizerAttendanceRecords.set(id, defaultOrganizerAttendance());
  return organizerAttendanceRecords.get(id);
}
async function saveOrganizerAttendance(id, entry) {
  organizerAttendanceRecords.set(id, entry);
  await saveStoredBatch([{key:`dashboard-attendance:${id}`,filePath:organizerDataPath('dashboard-attendance',id),value:entry}]);
  // Publish only a lightweight, organizer-scoped notice. The dashboard fetches
  // the authoritative attendance snapshot over its authenticated API.
  broadcastNamedEvent('session-attendance', {
    updatedAt:new Date().toISOString(),
    sessionIds:Object.keys(entry?.sessions || {})
  }, id);
}
function attendanceIdentity(person) {
  if (person && person._attendanceKey) return String(person._attendanceKey);
  if (person && person.id !== undefined && person.id !== null && String(person.id).trim() !== '') return `id:${String(person.id)}`;
  const name = String(person?.name || person?.displayName || '').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase();
  return `name:${name}`;
}
function attendanceExplicitCheckInTimestamp(person) {
  const candidates = [
    person?.checkInTimestamp, person?.check_in_timestamp,
    person?.checkedInAt, person?.checked_in_at,
    person?.checkInAt, person?.check_in_at,
    person?.checkinAt, person?.checkin_at,
    person?.checkInTime, person?.check_in_time,
    person?.checkinTime, person?.checkin_time,
    person?.queuedAt, person?.queued_at
  ];
  return candidates.find(value => value !== null && value !== undefined && String(value).trim() !== '') ?? null;
}
function attendanceCheckInTimestamp(person) {
  return attendanceExplicitCheckInTimestamp(person)
    ?? person?.waitingSince
    ?? person?.waiting_since
    ?? null;
}
function attendancePersonSnapshot(person, index = 0) {
  const name = String(person?.name || person?.displayName || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,100);
  if (!name) return null;
  const clone = JSON.parse(JSON.stringify(person || {}));
  clone.name = name;
  clone.nickname = String(person?.nickname || '').trim().slice(0,60);
  clone.gender = String(person?.gender || '').trim();
  clone.category = String(person?.category || '').trim();
  const checkInTimestamp = attendanceExplicitCheckInTimestamp(person);
  if (checkInTimestamp !== null && checkInTimestamp !== '') {
    clone.checkInTimestamp = checkInTimestamp;
    if (clone.queuedAt === undefined || clone.queuedAt === null || clone.queuedAt === '') clone.queuedAt = checkInTimestamp;
  }
  clone.registeredCloudId = String(person?.registeredCloudId || person?.registrationCloudId || person?.cloudId || clone.registeredCloudId || '').trim();
  clone._attendanceKey = attendanceIdentity({...person,name}) || `attendance:${index}`;
  return clone;
}
function appStateAttendanceRoster(appState) {
  const people = [...(Array.isArray(appState?.players) ? appState.players : []), ...(Array.isArray(appState?.left) ? appState.left : [])];
  const seen = new Set();
  return people.map((person,index)=>attendancePersonSnapshot(person,index)).filter(person=>{
    if (!person) return false;
    const key = attendanceIdentity(person);
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}
function getAttendanceBucket(attendance, sessionId, seedParticipants = []) {
  attendance.sessions = attendance.sessions && typeof attendance.sessions === 'object' ? attendance.sessions : {};
  let bucket = attendance.sessions[sessionId];
  if (!bucket || typeof bucket !== 'object') {
    bucket = {participants:[],removed:[]};
    attendance.sessions[sessionId] = bucket;
  }
  bucket.participants = Array.isArray(bucket.participants) ? bucket.participants : [];
  bucket.removed = Array.isArray(bucket.removed) ? bucket.removed : [];
  if (!bucket.participants.length && seedParticipants.length) {
    const removed = new Set(bucket.removed.map(String));
    bucket.participants = seedParticipants.map(attendancePersonSnapshot).filter(person=>person && !removed.has(attendanceIdentity(person)));
  }
  return bucket;
}
function mergeAttendanceRoster(bucket, incoming) {
  const removed = new Set(bucket.removed.map(String));
  const present = new Map(bucket.participants.map((person,index) => [attendanceIdentity(person), {person,index}]));
  let changed = false;
  for (const raw of incoming) {
    const person = attendancePersonSnapshot(raw);
    if (!person) continue;
    const key = attendanceIdentity(person);
    if (removed.has(key)) continue;
    const existingEntry = present.get(key);
    if (existingEntry) {
      // Attendance rows are created as soon as someone appears in the session.
      // Queue timestamps can arrive in a later shared-state save, so enrich an
      // older row instead of skipping it merely because the player is known.
      const current = existingEntry.person;
      const currentCheckIn = attendanceCheckInTimestamp(current);
      const incomingCheckIn = attendanceCheckInTimestamp(person);
      const currentExplicitCheckIn = attendanceExplicitCheckInTimestamp(current);
      const incomingExplicitCheckIn = attendanceExplicitCheckInTimestamp(person);
      // Prefer a real check-in/queue timestamp over waitingSince. Some older
      // tablet clients saved only waitingSince, while newer clients send
      // queuedAt or checkInTimestamp. Enrich the existing attendance row rather
      // than losing the more reliable timestamp during a cross-device merge.
      const shouldEnrichCheckIn = (!currentExplicitCheckIn && incomingExplicitCheckIn !== null && incomingExplicitCheckIn !== '')
        || ((currentCheckIn === null || currentCheckIn === '') && incomingCheckIn !== null && incomingCheckIn !== '');
      if (shouldEnrichCheckIn) {
        current.checkInTimestamp = incomingExplicitCheckIn ?? incomingCheckIn;
        if (current.queuedAt === undefined || current.queuedAt === null || current.queuedAt === '') {
          current.queuedAt = person.queuedAt ?? person.queued_at ?? incomingExplicitCheckIn ?? incomingCheckIn;
        }
        changed = true;
      }
      if (!String(current.registeredCloudId || '').trim() && String(person.registeredCloudId || '').trim()) {
        current.registeredCloudId = person.registeredCloudId;
        changed = true;
      }
      if (!String(current.ppmId || '').trim() && String(person.ppmId || person.registeredPlayerId || '').trim()) {
        current.ppmId = String(person.ppmId || person.registeredPlayerId).trim();
        changed = true;
      }
      continue;
    }
    bucket.participants.push(person);
    present.set(key, {person,index:bucket.participants.length - 1});
    changed = true;
  }
  return changed;
}
// A player can leave both Queue List and Left Players before the session ends.
// Their recorded match snapshot is still reliable evidence that they attended.
// Use only matches from the same session, and preserve the queue-local player ID
// so the log-derived player merges with an existing attendance row instead of
// creating a duplicate. The caller's attendance bucket continues to enforce
// organizer removals through its `removed` identities.
function sessionLogAttendanceRoster(logs, sessionId) {
  const roster = [];
  const seen = new Set();
  const wantedSessionId = String(sessionId || '').trim();
  if (!wantedSessionId) return roster;
  for (const log of (Array.isArray(logs) ? logs : [])) {
    if (String(log?.sessionId || '').trim() !== wantedSessionId) continue;
    for (const side of ['team1', 'team2']) {
      const snapshots = Array.isArray(log?.[`${side}Players`]) ? log[`${side}Players`] : [];
      const ids = Array.isArray(log?.[`${side}Ids`]) ? log[`${side}Ids`] : [];
      const names = Array.isArray(log?.[`${side}Names`]) ? log[`${side}Names`] : [];
      const count = Math.max(snapshots.length, ids.length, names.length);
      for (let index = 0; index < count; index += 1) {
        const source = snapshots[index] && typeof snapshots[index] === 'object' && !Array.isArray(snapshots[index])
          ? snapshots[index]
          : {};
        const name = String(source.name || names[index] || '').normalize('NFC').trim().replace(/\s+/g, ' ');
        if (!name) continue;
        const person = attendancePersonSnapshot({
          ...source,
          id: source.id ?? ids[index] ?? null,
          name,
          nickname: source.nickname || '',
          gender: source.gender || '',
          category: source.category || '',
          duprId: source.duprId || source.duprID || source.dupr_id || source.dupr || ''
        });
        if (!person) continue;
        const key = attendanceIdentity(person);
        if (seen.has(key)) continue;
        seen.add(key);
        roster.push(person);
      }
    }
  }
  return roster;
}

// The End Session request is the authoritative completion boundary. Persist the
// session and its match rows from the server's latest queue snapshot so the
// Dashboard does not depend on a browser-side Registered Player Cloud upload
// finishing before the terminal queue state is written.
async function archiveCompletedOrganizerSession(organizerId, appState, endedAtValue) {
  const sessionId = getSessionId(appState);
  if (!organizerId || !sessionId) throw new Error('The completed session could not be identified for archival.');
  const endedDate = new Date(endedAtValue || Date.now());
  if (!Number.isFinite(endedDate.getTime())) throw new Error('The completed session has an invalid end time.');
  const endedAt = endedDate.toISOString();

  return withRegisteredPlayerCommitLock(async () => {
    const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[],nextPpmSequence:1};
    const currentLogs = Array.isArray(currentRecords.logs) ? currentRecords.logs : [];
    const currentSessions = Array.isArray(currentRecords.sessions) ? currentRecords.sessions : [];
    const existingSession = currentSessions.find(session => String(session?.id || '') === sessionId) || null;
    const rawSessionLogs = Array.isArray(appState?.logs) ? appState.logs : [];

    const incomingLogs = rawSessionLogs.map((rawLog, index) => {
      const log = withoutOpgFields(rawLog && typeof rawLog === 'object' && !Array.isArray(rawLog) ? rawLog : {});
      const logId = log.id ?? `log-${index + 1}`;
      return {
        ...log,
        id:logId,
        sessionId,
        organizerId,
        sessionName:String(log.sessionName || appState?.sessionName || 'Open Play Session'),
        endedAt:log.endedAt || endedAt
      };
    });

    // Keep any previously uploaded detail for this session while overlaying the
    // latest server snapshot. Match IDs are stable within a queue session.
    const mergedLogsById = new Map();
    for (const rawLog of currentLogs) {
      if (String(rawLog?.sessionId || '') !== sessionId) continue;
      const key = String(rawLog?.id ?? `log-${mergedLogsById.size + 1}`);
      mergedLogsById.set(key, {...rawLog});
    }
    for (const log of incomingLogs) {
      const key = String(log.id);
      mergedLogsById.set(key, {...(mergedLogsById.get(key) || {}),...log});
    }
    const archivedLogs = [...mergedLogsById.values()];
    const nextLogs = currentLogs.filter(log => String(log?.sessionId || '') !== sessionId).concat(archivedLogs);

    // Attendance is cumulative. Include the current Queue + Left lists and all
    // players from recorded match snapshots before the live arrays are reset.
    const attendance = getOrganizerAttendance(organizerId);
    const bucket = getAttendanceBucket(attendance,sessionId,[]);
    if (Array.isArray(existingSession?.participants)) mergeAttendanceRoster(bucket,existingSession.participants);
    mergeAttendanceRoster(bucket,appStateAttendanceRoster(appState));
    mergeAttendanceRoster(bucket,sessionLogAttendanceRoster(archivedLogs,sessionId));
    try {
      await saveOrganizerAttendance(organizerId,attendance);
    } catch (attendanceError) {
      // The session record below also contains the attendee snapshot, so a
      // transient attendance-mirror failure must not discard the archive.
      console.warn('End Session: separate attendance mirror could not be refreshed:',attendanceError?.message || attendanceError);
    }

    const sessionIdTimestamp = String(sessionId).match(/^session-(\d{13})-/);
    const idStartedAt = sessionIdTimestamp ? new Date(Number(sessionIdTimestamp[1])).toISOString() : null;
    const logStartTimes = archivedLogs.map(log => log.startedAt).filter(value => {
      const time = new Date(value).getTime();
      return Number.isFinite(time);
    }).sort((a,b) => new Date(a).getTime() - new Date(b).getTime());
    const startedAt = existingSession?.startedAt || idStartedAt || logStartTimes[0] || null;
    const sessionName = String(appState?.sessionName || existingSession?.sessionName || 'Open Play Session').trim() || 'Open Play Session';
    const participants = bucket.participants.map(person => ({...person}));
    const nextSession = {
      ...(existingSession || {}),
      id:sessionId,
      organizerId,
      sessionName,
      startedAt,
      endedAt,
      duprMatch:typeof appState?.duprMatch === 'boolean' ? appState.duprMatch : (typeof existingSession?.duprMatch === 'boolean' ? existingSession.duprMatch : false),
      duprLocation:String(appState?.duprLocation || existingSession?.duprLocation || '').trim(),
      duprLocationCoordinates:appState?.duprLocationCoordinates || existingSession?.duprLocationCoordinates || null,
      playerCount:participants.length,
      matchCount:archivedLogs.length,
      matchingMode:String(appState?.matchingMode || existingSession?.matchingMode || 'balanced'),
      tournamentResults:appState?.tournamentResults && typeof appState.tournamentResults==='object'
        ? withoutOpgFields(JSON.parse(JSON.stringify(appState.tournamentResults)))
        : (appState?.matchingMode==='team-bracket' ? null : (existingSession?.tournamentResults || null)),
      participants
    };
    const nextSessions = currentSessions.filter(session => String(session?.id || '') !== sessionId);
    nextSessions.push(nextSession);

    const nextRecords = {
      ...currentRecords,
      players:Array.isArray(currentRecords.players) ? currentRecords.players : [],
      logs:nextLogs,
      sessions:nextSessions
    };
    if (JSON.stringify(currentRecords) !== JSON.stringify(nextRecords)) {
      const previousRevision = sharedCloudRevision;
      const previousUpdatedAt = sharedCloudUpdatedAt;
      const previousClientId = sharedCloudClientId;
      sharedCloudRecords = nextRecords;
      sharedCloudRevision += 1;
      sharedCloudUpdatedAt = new Date().toISOString();
      sharedCloudClientId = 'server-end-session-archive';
      try {
        await persistSharedCloudRecords();
      } catch (error) {
        sharedCloudRecords = currentRecords;
        sharedCloudRevision = previousRevision;
        sharedCloudUpdatedAt = previousUpdatedAt;
        sharedCloudClientId = previousClientId;
        throw error;
      }
      broadcastNamedEvent('cloud-records',{
        revision:sharedCloudRevision,
        updatedAt:sharedCloudUpdatedAt,
        clientId:sharedCloudClientId,
        records:sharedCloudRecords
      });
    }
    return nextSession;
  });
}

// Repair ended sessions left by older Queueing builds. Those builds could save
// the terminal app-state and attendance roster even when the separate cloud
// archive upload was missed. Recreate a minimal completed-session row so it
// appears in Open Play Sessions and can be opened from the Dashboard.
async function recoverEndedOrganizerSessions(organizerId) {
  return withRegisteredPlayerCommitLock(async () => {
    const appStorage = organizerAppStates.get(organizerId);
    if (!appStorage) return false;
    const candidates = [appStorage,...Object.values(appStorage.sessionEntries || {})];
    const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[],nextPpmSequence:1};
    const currentSessions = Array.isArray(currentRecords.sessions) ? currentRecords.sessions : [];
    const currentLogs = Array.isArray(currentRecords.logs) ? currentRecords.logs : [];
    const sessionIndexById = new Map();
    currentSessions.forEach((session,index) => {
      const id = String(session?.id || '').trim();
      if (id && !sessionIndexById.has(id)) sessionIndexById.set(id,index);
    });
    const attendance = getOrganizerAttendance(organizerId);
    let attendanceChanged = false;
    let recordsChanged = false;
    const nextSessions = currentSessions.map(session => ({...session}));
    const nextLogs = currentLogs.map(log => ({...log}));
    const handledSessionIds = new Set();

    for (const entry of candidates) {
      const endedState = entry?.state;
      const sessionId = getSessionId(endedState);
      if (!sessionId || !isEndedSessionState(endedState) || handledSessionIds.has(sessionId) || isOrganizerSessionDeleted(organizerId,sessionId)) continue;
      handledSessionIds.add(sessionId);

      const archiveMeta = endedState.completedSessionArchive && typeof endedState.completedSessionArchive === 'object'
        ? endedState.completedSessionArchive
        : {};
      const existingIndex = sessionIndexById.get(sessionId);
      const existingSession = Number.isInteger(existingIndex) ? nextSessions[existingIndex] : null;
      const timestampMatch = sessionId.match(/^session-(\d{13})-/);
      const idStartedAt = timestampMatch ? new Date(Number(timestampMatch[1])).toISOString() : null;
      const priorSessionLogs = nextLogs.filter(log => String(log?.sessionId || '') === sessionId);

      // Some older builds uploaded a partial session row before writing the
      // terminal app-state. Merge any match snapshots still present in that
      // final state, preserving stable match IDs and avoiding duplicate logs.
      const incomingLogs = (Array.isArray(endedState.logs) ? endedState.logs : []).map((rawLog,index) => {
        const log = withoutOpgFields(rawLog && typeof rawLog === 'object' && !Array.isArray(rawLog) ? rawLog : {});
        return {
          ...log,
          id:log.id ?? `log-${index + 1}`,
          sessionId,
          organizerId,
          sessionName:String(log.sessionName || archiveMeta.sessionName || existingSession?.sessionName || endedState.sessionName || 'Open Play Session'),
          endedAt:log.endedAt || endedState.sessionEndedAt
        };
      });
      const logsById = new Map(priorSessionLogs.map((log,index) => [String(log?.id ?? `log-${index + 1}`),log]));
      for (const log of incomingLogs) {
        const key = String(log.id);
        logsById.set(key,{...(logsById.get(key) || {}),...log});
      }
      const mergedSessionLogs = [...logsById.values()];
      if (mergedSessionLogs.length !== priorSessionLogs.length || incomingLogs.some(log => {
        const prior = priorSessionLogs.find(item => String(item?.id ?? '') === String(log.id));
        return !prior || JSON.stringify(prior) !== JSON.stringify(log);
      })) {
        const otherLogs = nextLogs.filter(log => String(log?.sessionId || '') !== sessionId);
        nextLogs.splice(0,nextLogs.length,...otherLogs,...mergedSessionLogs);
        recordsChanged = true;
      }

      const attendanceBucket = getAttendanceBucket(attendance,sessionId,[]);
      const priorAttendanceCount = attendanceBucket.participants.length;
      if (Array.isArray(existingSession?.participants)) {
        if (mergeAttendanceRoster(attendanceBucket,existingSession.participants)) attendanceChanged = true;
      }
      const savedParticipants = Array.isArray(attendance.sessions?.[sessionId]?.participants)
        ? attendance.sessions[sessionId].participants
        : [];
      if (mergeAttendanceRoster(attendanceBucket,savedParticipants)) attendanceChanged = true;
      if (mergeAttendanceRoster(attendanceBucket,appStateAttendanceRoster(endedState))) attendanceChanged = true;
      if (mergeAttendanceRoster(attendanceBucket,sessionLogAttendanceRoster(mergedSessionLogs,sessionId))) attendanceChanged = true;
      const participants = attendanceBucket.participants.map(person => ({...person}));
      if (participants.length !== priorAttendanceCount) attendanceChanged = true;

      const logStartTimes = mergedSessionLogs.map(log => log.startedAt).filter(value => Number.isFinite(new Date(value).getTime())).sort((a,b) => new Date(a).getTime() - new Date(b).getTime());
      const savedName = String(archiveMeta.sessionName || '').trim();
      const existingName = String(existingSession?.sessionName || '').trim();
      const legacyName = String(endedState.sessionName || '').trim();
      const isOldDefaultName = legacyName === 'Open Play — Oct 6, 2026';
      const sessionName = savedName || existingName || (legacyName && !isOldDefaultName ? legacyName : (() => {
        const startedAt = existingSession?.startedAt || archiveMeta.startedAt || idStartedAt || logStartTimes[0] || null;
        const formattedDate = startedAt
          ? new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(new Date(startedAt))
          : '';
        return `Recovered Open Play${formattedDate ? ` — ${formattedDate}` : ''}`;
      })());
      const repairedSession = {
        ...(existingSession || {}),
        id:sessionId,
        organizerId:existingSession?.organizerId || organizerId,
        sessionName,
        startedAt:existingSession?.startedAt || archiveMeta.startedAt || idStartedAt || logStartTimes[0] || null,
        endedAt:existingSession?.endedAt || archiveMeta.endedAt || endedState.sessionEndedAt || null,
        duprMatch:typeof existingSession?.duprMatch === 'boolean' ? existingSession.duprMatch : (typeof archiveMeta.duprMatch === 'boolean' ? archiveMeta.duprMatch : (typeof endedState.duprMatch === 'boolean' ? endedState.duprMatch : null)),
        duprLocation:String(existingSession?.duprLocation || archiveMeta.duprLocation || endedState.duprLocation || '').trim(),
        duprLocationCoordinates:existingSession?.duprLocationCoordinates || archiveMeta.duprLocationCoordinates || endedState.duprLocationCoordinates || null,
        playerCount:Math.max(Number(existingSession?.playerCount) || 0,Number(archiveMeta.playerCount) || 0,participants.length),
        matchCount:Math.max(Number(existingSession?.matchCount) || 0,Number(archiveMeta.matchCount) || 0,mergedSessionLogs.length),
        participants,
        status:'Completed',
        isLive:false
      };
      const currentSessionJson = existingSession ? JSON.stringify(existingSession) : '';
      if (!existingSession || currentSessionJson !== JSON.stringify(repairedSession)) {
        if (Number.isInteger(existingIndex)) nextSessions[existingIndex] = repairedSession;
        else {
          sessionIndexById.set(sessionId,nextSessions.length);
          nextSessions.push(repairedSession);
        }
        recordsChanged = true;
      }
    }

    if (attendanceChanged) await saveOrganizerAttendance(organizerId,attendance);
    if (!recordsChanged) return attendanceChanged;

    const nextRecords = {
      ...currentRecords,
      players:Array.isArray(currentRecords.players) ? currentRecords.players : [],
      logs:nextLogs,
      sessions:nextSessions
    };
    const previousRevision = sharedCloudRevision;
    const previousUpdatedAt = sharedCloudUpdatedAt;
    const previousClientId = sharedCloudClientId;
    sharedCloudRecords = nextRecords;
    sharedCloudRevision += 1;
    sharedCloudUpdatedAt = new Date().toISOString();
    sharedCloudClientId = 'dashboard-ended-session-recovery';
    try {
      await persistSharedCloudRecords();
    } catch (error) {
      sharedCloudRecords = currentRecords;
      sharedCloudRevision = previousRevision;
      sharedCloudUpdatedAt = previousUpdatedAt;
      sharedCloudClientId = previousClientId;
      throw error;
    }
    broadcastNamedEvent('cloud-records',{
      revision:sharedCloudRevision,
      updatedAt:sharedCloudUpdatedAt,
      clientId:sharedCloudClientId,
      records:sharedCloudRecords
    });
    return true;
  });
}
async function saveOrganizerAppState(id, entry, requestedSessionId = '') {
  const storedEntry = buildOrganizerAppStorageEntry(id, entry, requestedSessionId);
  organizerAppStates.set(id, storedEntry);
  await saveStoredBatch([{key:`app-state:${id}`,filePath:organizerDataPath('app-state',id),value:storedEntry}]);
  return getOrganizerAppEntry(id, requestedSessionId || getSessionId(entry?.state));
}
function registeredCloudIdOf(player) {
  return String(player?.registeredCloudId || player?.registrationCloudId || '').trim();
}
function mergeRegisteredQueuePlayersIntoSnapshot(incomingState, currentState) {
  if (!incomingState || !currentState || incomingState.sessionActive !== true || currentState.sessionActive !== true) return null;
  const sessionId = getSessionId(currentState);
  if (!sessionId || getSessionId(incomingState) !== sessionId) return null;

  const merged = JSON.parse(JSON.stringify(incomingState));
  merged.players = Array.isArray(merged.players) ? merged.players : [];
  merged.left = Array.isArray(merged.left) ? merged.left : [];
  merged.queue = Array.isArray(merged.queue) ? merged.queue : [];
  merged.courts = Array.isArray(merged.courts) ? merged.courts : [];
  merged.sessionMetrics = merged.sessionMetrics && typeof merged.sessionMetrics === 'object'
    ? merged.sessionMetrics : {cloudCheckins:0,newRegistered:0};

  const currentPlayers = Array.isArray(currentState.players) ? currentState.players : [];
  const currentLeft = Array.isArray(currentState.left) ? currentState.left : [];
  const currentQueue = new Set((Array.isArray(currentState.queue) ? currentState.queue : []).map(String));
  const currentCourts = Array.isArray(currentState.courts) ? currentState.courts : [];
  const registeredPlayers = [...currentPlayers, ...currentLeft].filter(player => registeredCloudIdOf(player));
  if (!registeredPlayers.length) return null;

  const allMergedPeople = () => [...merged.players, ...merged.left];
  const samePerson = (a, b) => {
    const markerA = registeredCloudIdOf(a);
    const markerB = registeredCloudIdOf(b);
    if (markerA && markerB && markerA === markerB) return true;
    const nameA = normalizePlayerName(a?.name);
    const nameB = normalizePlayerName(b?.name);
    return !!nameA && nameA === nameB;
  };
  const hasIdCollision = (id, name) => allMergedPeople().some(person =>
    String(person?.id) === String(id) && normalizePlayerName(person?.name) !== normalizePlayerName(name)
  );
  const findCourtForPlayer = id => currentCourts.find(court =>
    Array.isArray(court?.players) && court.players.some(playerId => String(playerId) === String(id))
  );
  let changed = false;

  for (const serverPlayer of registeredPlayers) {
    const marker = registeredCloudIdOf(serverPlayer);
    const serverId = serverPlayer?.id;
    // If the snapshot already contains this person (including in Left Players),
    // keep its current location. Only restore registrations that the stale
    // snapshot omitted entirely; this must not undo a deliberate move to Left.
    const existing = allMergedPeople().find(person => samePerson(person, serverPlayer));
    if (existing) {
      if (!registeredCloudIdOf(existing)) {
        existing.registeredCloudId = marker;
        changed = true;
      }
      const existingCheckIn = attendanceExplicitCheckInTimestamp(existing);
      const serverCheckIn = attendanceExplicitCheckInTimestamp(serverPlayer);
      if ((existingCheckIn === null || existingCheckIn === '') && serverCheckIn !== null && serverCheckIn !== '') {
        existing.checkInTimestamp = serverCheckIn;
        if (existing.queuedAt === undefined || existing.queuedAt === null || existing.queuedAt === '') {
          existing.queuedAt = serverPlayer.queuedAt ?? serverPlayer.queued_at ?? serverCheckIn;
        }
        changed = true;
      } else if (!existing.waitingSince && (serverPlayer?.waitingSince || serverPlayer?.waiting_since)) {
        existing.waitingSince = serverPlayer.waitingSince ?? serverPlayer.waiting_since;
        changed = true;
      }
      continue;
    }

    let assignedId = serverId;
    if (assignedId === undefined || assignedId === null || String(assignedId).trim() === '' || hasIdCollision(assignedId, serverPlayer.name)) {
      let nextId = Math.max(1, Math.floor(Number(merged.nextPlayer) || 1));
      while (allMergedPeople().some(person => String(person?.id) === String(nextId))) nextId += 1;
      assignedId = nextId;
    }
    const restoredPlayer = {...JSON.parse(JSON.stringify(serverPlayer)), id:assignedId, registeredCloudId:marker};
    const isInLeft = currentLeft.some(player => samePerson(player, serverPlayer) || String(player?.id) === String(serverId));
    if (isInLeft) {
      merged.left.push(restoredPlayer);
    } else {
      merged.players.push(restoredPlayer);
      const serverCourt = findCourtForPlayer(serverId);
      if (currentQueue.has(String(serverId))) {
        if (!merged.queue.some(id => String(id) === String(assignedId))) merged.queue.push(assignedId);
      } else if (serverCourt) {
        const matchingCourt = merged.courts.find(court => String(court?.id) === String(serverCourt.id));
        const sourceSlot = serverCourt.players.findIndex(id => String(id) === String(serverId));
        if (matchingCourt && sourceSlot >= 0) {
          matchingCourt.players = Array.isArray(matchingCourt.players) ? matchingCourt.players : [];
          while (matchingCourt.players.length <= sourceSlot) matchingCourt.players.push(null);
          if (!matchingCourt.players[sourceSlot] || String(matchingCourt.players[sourceSlot]) === String(serverId)) {
            matchingCourt.players[sourceSlot] = assignedId;
            restoredPlayer.court = matchingCourt.id;
          } else if (!merged.queue.some(id => String(id) === String(assignedId))) {
            merged.queue.push(assignedId);
          }
        } else if (!merged.queue.some(id => String(id) === String(assignedId))) {
          merged.queue.push(assignedId);
        }
      }
    }
    changed = true;
  }

  const currentNewRegistered = Number(currentState.sessionMetrics?.newRegistered) || 0;
  const incomingNewRegistered = Number(merged.sessionMetrics?.newRegistered) || 0;
  if (currentNewRegistered > incomingNewRegistered) {
    merged.sessionMetrics.newRegistered = currentNewRegistered;
    changed = true;
  }
  const currentCloudCheckins = Number(currentState.sessionMetrics?.cloudCheckins) || 0;
  const incomingCloudCheckins = Number(merged.sessionMetrics?.cloudCheckins) || 0;
  if (currentCloudCheckins > incomingCloudCheckins) {
    merged.sessionMetrics.cloudCheckins = currentCloudCheckins;
    changed = true;
  }
  const maxPlayerId = allMergedPeople().reduce((max, person) => Math.max(max, Number(person?.id) || 0), 0);
  merged.nextPlayer = Math.max(Number(merged.nextPlayer) || 1, Number(currentState.nextPlayer) || 1, maxPlayerId + 1);
  return changed ? merged : null;
}
async function saveOrganizerLiveState(id, snapshot, requestedSessionId = '') {
  const storedSnapshot = buildOrganizerLiveStorageEntry(id, snapshot, requestedSessionId);
  organizerLiveStates.set(id, storedSnapshot);
  await saveStoredBatch([{key:`live-state:${id}`,filePath:organizerDataPath('live-state',id),value:storedSnapshot}]);
  return getOrganizerLiveState(id, requestedSessionId || getSessionId(snapshot));
}
async function deleteStoredKey(key, filePath) {
  if (dbPool) await dbPool.query('DELETE FROM pickle_point_storage WHERE storage_key = $1', [key]);
  else { try { await fs.promises.unlink(filePath); } catch (_) {} }
}
// Use PostgreSQL when DATABASE_URL is configured (Render), while keeping the
// original JSON-file storage for local development and offline testing.
async function initializeStorage() {
  if (!process.env.DATABASE_URL) return;
  const { Pool } = require('pg');
  dbPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  });
  dbPool.on('error', err => console.error('Unexpected PostgreSQL pool error:', err.message));
  await dbPool.query(`
    CREATE TABLE IF NOT EXISTS pickle_point_storage (
      storage_key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await dbPool.query('SELECT 1');
  console.log('Persistent storage: PostgreSQL');
}

async function saveStoredBatch(entries) {
  if (dbPool) {
    const client = await dbPool.connect();
    try {
      await client.query('BEGIN');
      for (const entry of entries) {
        await client.query(
          `INSERT INTO pickle_point_storage (storage_key, payload, updated_at)
           VALUES ($1, $2::jsonb, NOW())
           ON CONFLICT (storage_key) DO UPDATE
           SET payload = EXCLUDED.payload, updated_at = NOW()`,
          [entry.key, JSON.stringify(entry.value)]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      throw err;
    } finally {
      client.release();
    }
    return;
  }

  await fs.promises.mkdir(DATA_DIR, {recursive:true});
  await Promise.all(entries.map(entry =>
    fs.promises.writeFile(entry.filePath, JSON.stringify(entry.value), 'utf8')
  ));
}

async function loadStored(key, filePath) {
  if (dbPool) {
    const result = await dbPool.query(
      'SELECT payload FROM pickle_point_storage WHERE storage_key = $1', [key]
    );
    if (result.rows.length) return result.rows[0].payload;

    // One-time best-effort import from the old JSON file store, if those files
    // are still present on the instance during the first database-backed boot.
    let legacy;
    try {
      legacy = JSON.parse(await fs.promises.readFile(filePath, 'utf8'));
    } catch (_) {
      return null;
    }
    if (legacy !== null && typeof legacy === 'object') {
      await saveStoredBatch([{key, filePath, value:legacy}]);
      console.log(`Imported legacy JSON data into PostgreSQL: ${key}`);
      return legacy;
    }
    return null;
  }

  try {
    const saved = JSON.parse(await fs.promises.readFile(filePath, 'utf8'));
    return saved && typeof saved === 'object' ? saved : null;
  } catch (_) {
    return null;
  }
}

const REGISTERED_PLAYER_CSV_FIELDS = ['cloudId','ppmId','name','nickname','gender','category','avatarId','duprId','selfRating','matches','wins','losses'];
function isRemovedOpgField(key) {
  const normalized = String(key || '').replace(/[ _-]/g, '').toLowerCase();
  return normalized === 'opg' || normalized === 'opgid';
}
function withoutOpgFields(value) {
  if (Array.isArray(value)) return value.map(withoutOpgFields);
  if (!value || typeof value !== 'object') return value;
  const clean = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (isRemovedOpgField(key)) continue;
    clean[key] = withoutOpgFields(nestedValue);
  }
  return clean;
}
const REGISTERED_PLAYER_NUMBER_FIELDS = new Set(['cloudId','matches','wins','losses']);

function csvEscape(value) {
  let text;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'object') text = JSON.stringify(value);
  else text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parseCsvRows(input) {
  const text = String(input || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field.length === 0) {
      quoted = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some(value => value !== '')) rows.push(row);
  }
  return rows;
}

function serializeRegisteredPlayersCsv(players) {
  const safePlayers = (Array.isArray(players) ? players : []).filter(player => player && typeof player === 'object' && !Array.isArray(player));
  const seen = new Set(REGISTERED_PLAYER_CSV_FIELDS);
  const extraFields = [];
  safePlayers.forEach(player => Object.keys(player).forEach(key => {
    if (isRemovedOpgField(key)) return;
    if (!seen.has(key)) { seen.add(key); extraFields.push(key); }
  }));
  const fields = [...REGISTERED_PLAYER_CSV_FIELDS, ...extraFields];
  const lines = [fields.map(csvEscape).join(',')];
  for (const player of safePlayers) {
    lines.push(fields.map(field => csvEscape(player[field])).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

function parseRegisteredPlayersCsv(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) return null;
  const rows = parseCsvRows(csvText);
  if (!rows.length) return null;
  const canonicalField = value => {
    const raw = String(value || '').trim();
    const key = raw.toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
    const aliases = {
      cloudid:'cloudId', registeredcloudid:'cloudId', registrationcloudid:'cloudId', cloudplayerid:'cloudId',
      ppmid:'ppmId', ppmplayerid:'ppmId', playerppmid:'ppmId', ppmregisteredid:'ppmId', registeredplayerid:'ppmId', registeredppmplayerid:'ppmId', permanentplayerid:'ppmId', picklepoinplayerid:'ppmId',
      playerid:'playerId', registeredid:'playerId', playeridentifier:'playerId', permanentid:'playerId', id:'id',
      name:'name', fullname:'name', playername:'name', playerfullname:'name', playersfullname:'name', displayname:'name',
      nickname:'nickname', nick:'nickname', playernickname:'nickname',
      gender:'gender', sex:'gender', category:'category', skillcategory:'category', skilllevel:'category', level:'category',
      duprid:'duprId', dupridentifier:'duprId', duprplayerid:'duprId', duprmemberid:'duprId',
      selfrating:'selfRating', selfrate:'selfRating', avatarid:'avatarId',
      matches:'matches', matchrecords:'matches', wins:'wins', win:'wins', losses:'losses', loss:'losses',
      registeredat:'registeredAt', registered_at:'registeredAt', createdat:'createdAt', created_at:'createdAt'
    };
    return aliases[key] || (raw || '');
  };
  const fields = rows.shift().map(canonicalField);
  if (!fields.includes('name')) return null;
  return rows.map(row => {
    const player = {};
    fields.forEach((field, index) => {
      if (!field || isRemovedOpgField(field)) return;
      const value = row[index] === undefined ? '' : row[index];
      if (REGISTERED_PLAYER_NUMBER_FIELDS.has(field) && value.trim() !== '' && Number.isFinite(Number(value))) {
        player[field] = Number(value);
      } else if (value && (value[0] === '{' || value[0] === '[')) {
        try { player[field] = JSON.parse(value); } catch (_) { player[field] = value; }
      } else {
        player[field] = value;
      }
    });
    const explicitPpmId = normalizeRegisteredPlayerId(player.ppmId ?? player.registeredPlayerId);
    const genericId = player.playerId ?? player.id ?? '';
    const normalizedPpmId = explicitPpmId || normalizeRegisteredPlayerId(genericId);
    if (normalizedPpmId) player.ppmId = normalizedPpmId;
    else if (!player.cloudId && genericId) player.cloudId = String(genericId).trim();
    return player;
  }).filter(player => String(player.name || '').trim());
}

const REGISTERED_PLAYER_ID_PATTERN = /^PPM-?(\d+)$/i;
function normalizeRegisteredPlayerId(value) {
  const match = REGISTERED_PLAYER_ID_PATTERN.exec(String(value || '').trim().toUpperCase().replace(/\s+/g,''));
  if (!match) return '';
  const sequence = Number(match[1]);
  return Number.isSafeInteger(sequence) && sequence > 0 ? `PPM-${String(sequence).padStart(4,'0')}` : '';
}
function registeredPlayerCreatedAtMs(player) {
  const value = player?.registeredAt ?? player?.registered_at ?? player?.createdAt ?? player?.created_at ?? '';
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value < 100000000000 ? value * 1000 : value;
  const raw = String(value || '').trim();
  if (raw) {
    const numeric = /^\d{10,13}$/.test(raw) ? Number(raw) : 0;
    if (numeric > 0) return numeric < 100000000000 ? numeric * 1000 : numeric;
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const cloudId = Number(player?.cloudId ?? player?.id);
  return Number.isFinite(cloudId) && cloudId >= 1577836800000 && cloudId <= Date.now() + 600000 ? cloudId : Number.MAX_SAFE_INTEGER;
}
function ensureRegisteredPlayerIds(players, nextSequenceHint = 1) {
  const list = Array.isArray(players) ? players : [];
  const seen = new Set();
  let maximum = 0;
  const missing = [];
  list.forEach((player, index) => {
    if (!player || typeof player !== 'object' || Array.isArray(player)) return;
    const canonicalId = [player.ppmId,player.registeredPlayerId,player.playerId,player.id].map(normalizeRegisteredPlayerId).find(Boolean) || '';
    const sequence = canonicalId ? Number(canonicalId.match(/(\d+)$/)?.[1] || 0) : 0;
    if (canonicalId && !seen.has(canonicalId)) {
      player.ppmId = canonicalId;
      seen.add(canonicalId);
      maximum = Math.max(maximum, sequence);
    } else {
      player.ppmId = '';
      missing.push({player,index});
    }
  });
  // First migration: order by saved registration time; CSV order breaks ties.
  // After IDs exist, never renumber them when records are added or removed.
  const validPlayerCount = list.filter(player => player && typeof player === 'object' && !Array.isArray(player)).length;
  if (maximum === 0 && missing.length === validPlayerCount) {
    missing.sort((a,b) => registeredPlayerCreatedAtMs(a.player) - registeredPlayerCreatedAtMs(b.player) || a.index - b.index);
  }
  let next = Math.max(maximum + 1, Math.floor(Number(nextSequenceHint) || 1), 1);
  for (const entry of missing) {
    entry.player.ppmId = `PPM-${String(next).padStart(4, '0')}`;
    next += 1;
  }
  return Math.max(next, maximum + 1);
}
function registeredPlayerIdOf(player) {
  if (!player || typeof player !== 'object') return '';
  const sources = [player,player.raw,player.playerData,player.profile].filter(value => value && typeof value === 'object');
  const keys = ['ppmId','ppmID','ppm_id','registeredPlayerId','registered_player_id','playerPpmId','playerPPMId','player_ppm_id','playerId','player_id','id'];
  for (const source of sources) {
    for (const key of keys) {
      const normalized = normalizeRegisteredPlayerId(source[key]);
      if (normalized) return normalized;
    }
  }
  return '';
}
function registeredPlayerCloudIdOf(player) {
  const explicit = player?.cloudId ?? player?.registeredCloudId ?? player?.registrationCloudId;
  if (explicit !== undefined && explicit !== null && String(explicit).trim()) return String(explicit).trim();
  const fallback = player?.playerId ?? player?.id ?? '';
  return normalizeRegisteredPlayerId(fallback) ? '' : String(fallback).trim();
}

async function writeFileAtomic(filePath, contents) {
  await fs.promises.mkdir(path.dirname(filePath), {recursive:true});
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    await fs.promises.writeFile(tempPath, contents, 'utf8');
    await fs.promises.rename(tempPath, filePath);
  } catch (err) {
    try { await fs.promises.unlink(tempPath); } catch (_) {}
    throw err;
  }
}

async function loadRegisteredPlayersCsv() {
  if (dbPool) {
    const result = await dbPool.query('SELECT payload FROM pickle_point_storage WHERE storage_key = $1', ['registered-player-csv']);
    if (result.rows.length) {
      const payload = result.rows[0].payload;
      if (payload && typeof payload.csv === 'string') return parseRegisteredPlayersCsv(payload.csv);
      if (typeof payload === 'string') return parseRegisteredPlayersCsv(payload);
    }
    // On a database-backed host, prefer importing legacy cloud records during
    // startup instead of seeding from a possibly stale CSV shipped in the code.
    return null;
  }
  try {
    return parseRegisteredPlayersCsv(await fs.promises.readFile(REGISTERED_PLAYERS_CSV_FILE, 'utf8'));
  } catch (_) {
    return null;
  }
}

function persistSharedCloudRecords(additionalEntries = []) {
  const current = sharedCloudRecords || {players:[],logs:[],sessions:[],nextPpmSequence:1};
  current.players = Array.isArray(current.players) ? current.players : [];
  current.nextPpmSequence = ensureRegisteredPlayerIds(current.players, current.nextPpmSequence);
  const snapshot = JSON.parse(JSON.stringify({
    players:current.players,
    logs:Array.isArray(current.logs) ? current.logs : [],
    sessions:Array.isArray(current.sessions) ? current.sessions : [],
    nextPpmSequence:current.nextPpmSequence
  }));
  const csv = serializeRegisteredPlayersCsv(snapshot.players);
  const snapshotUpdatedAt = sharedCloudUpdatedAt;
  const cloudEnvelope = {
    revision:sharedCloudRevision,
    updatedAt:snapshotUpdatedAt,
    clientId:sharedCloudClientId,
    // Player profile details live in registered-players.csv. Keep the legacy
    // cloud envelope for match logs/session history and sync metadata only.
    records:{players:[],logs:snapshot.logs,sessions:snapshot.sessions,nextPpmSequence:snapshot.nextPpmSequence}
  };
  const extraEntries = Array.isArray(additionalEntries) ? additionalEntries.filter(entry => entry && entry.key && entry.filePath) : [];
  const job = async () => {
    await fs.promises.mkdir(DATA_DIR, {recursive:true});
    if (dbPool) {
      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');
        for (const entry of [
          {key:'registered-player-csv', value:{csv,updatedAt:snapshotUpdatedAt}},
          {key:'cloud-records', value:cloudEnvelope},
          ...extraEntries
        ]) {
          await client.query(
            `INSERT INTO pickle_point_storage (storage_key, payload, updated_at)
             VALUES ($1, $2::jsonb, NOW())
             ON CONFLICT (storage_key) DO UPDATE
             SET payload = EXCLUDED.payload, updated_at = NOW()`,
            [entry.key, JSON.stringify(entry.value)]
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        try { await client.query('ROLLBACK'); } catch (_) {}
        throw err;
      } finally {
        client.release();
      }
      // The database rows above are durable on hosted deployments. Keep a real
      // CSV file on the instance as an easy-to-inspect/export mirror.
      try { await writeFileAtomic(REGISTERED_PLAYERS_CSV_FILE, csv); }
      catch (err) { console.warn('Could not refresh registered-players.csv mirror:', err.message); }
      return;
    }
    await Promise.all([
      writeFileAtomic(REGISTERED_PLAYERS_CSV_FILE, csv),
      writeFileAtomic(CLOUD_RECORDS_FILE, JSON.stringify(cloudEnvelope)),
      ...extraEntries.map(entry => writeFileAtomic(entry.filePath, JSON.stringify(entry.value)))
    ]);
  };
  sharedCloudPersistenceQueue = sharedCloudPersistenceQueue.catch(() => {}).then(job);
  return sharedCloudPersistenceQueue;
}

function sendJson(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(data));
}
function sendDashboardJson(req, res, status, data) {
  const body = JSON.stringify(data);
  const acceptsGzip = String(req.headers['accept-encoding'] || '').split(',').some(entry => {
    const [name, ...parameters] = entry.trim().toLowerCase().split(';');
    if (name !== 'gzip') return false;
    const quality = parameters.map(parameter => parameter.trim()).find(parameter => parameter.startsWith('q='));
    return quality === undefined || Number(quality.slice(2)) > 0;
  });
  if (!acceptsGzip || Buffer.byteLength(body, 'utf8') < 1024) {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Accept-Encoding'});
    return res.end(body);
  }
  const compressed = zlib.gzipSync(body, {level:zlib.constants.Z_BEST_SPEED});
  res.writeHead(status, {
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    'Content-Encoding':'gzip',
    'Vary':'Accept-Encoding',
    'Content-Length':compressed.length
  });
  res.end(compressed);
}
function setSecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-PPM-Build', APP_BUILD_VERSION);
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (process.env.NODE_ENV === 'production' || forwardedProto === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
}
function requestClientIp(req) {
  // Render's Cloudflare edge overwrites CF-Connecting-IP with the visitor IP.
  // Prefer it over X-Forwarded-For, which may contain caller-supplied values.
  const cloudflareIp = String(req.headers['cf-connecting-ip'] || '').trim();
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const candidate = cloudflareIp || forwarded || String(req.socket?.remoteAddress || 'unknown');
  return candidate.slice(0, 100) || 'unknown';
}
function rateLimitRecord(key, limit, windowMs, increment = true) {
  const now = Date.now();
  let entry = requestRateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (!increment) return {allowed:true, count:0, retryAfter:0};
    entry = {count:0, resetAt:now + windowMs};
  }
  if (increment) entry.count += 1;
  requestRateBuckets.set(key, entry);
  rateLimiterOperations += 1;
  if (rateLimiterOperations % 500 === 0 || requestRateBuckets.size > 12000) {
    for (const [bucketKey, bucket] of requestRateBuckets) {
      if (!bucket || bucket.resetAt <= now) requestRateBuckets.delete(bucketKey);
    }
    // Bound memory use if attackers rotate usernames or other limiter keys.
    while (requestRateBuckets.size > 20000) {
      const oldestKey = requestRateBuckets.keys().next().value;
      if (oldestKey === undefined) break;
      requestRateBuckets.delete(oldestKey);
    }
  }
  const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  return {allowed:entry.count <= limit, count:entry.count, retryAfter};
}
function clearRateLimit(key) { requestRateBuckets.delete(key); }
function sendRateLimited(res, retryAfter, message = 'Too many attempts. Please try again later.') {
  res.setHeader('Retry-After', String(Math.max(1, retryAfter || 60)));
  res.setHeader('Cache-Control', 'no-store');
  return sendJson(res, 429, {ok:false,error:message,retryAfter:Math.max(1, retryAfter || 60)});
}
function sameOriginRequest(req) {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return String(req.headers['sec-fetch-site'] || '').toLowerCase() !== 'cross-site';
  let parsed;
  try { parsed = new URL(origin); } catch (_) { return false; }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const requestHost = String(forwardedHost || req.headers.host || '').trim();
  if (!requestHost || parsed.host.toLowerCase() !== requestHost.toLowerCase()) return false;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const expectedProtocol = forwardedProto || (req.socket?.encrypted ? 'https' : 'http');
  return parsed.protocol === `${expectedProtocol}:`;
}
// Public DUPR registration lookup is needed by the QR check-in flow, but it
// must only be callable by a page loaded from this exact origin. Prefer browser
// Fetch Metadata, then fall back to Origin or Referer for older mobile browsers.
// This is a cross-site request defense, not proof of the player's identity.
function sameOriginBrowserRequest(req) {
  const fetchSite = String(req.headers['sec-fetch-site'] || '').trim().toLowerCase();
  const origin = String(req.headers.origin || '').trim();
  if (fetchSite) return fetchSite === 'same-origin' && (!origin || sameOriginRequest(req));
  if (origin) return sameOriginRequest(req);
  const referer = String(req.headers.referer || '').trim();
  if (!referer) return false;
  let parsed;
  try { parsed = new URL(referer); } catch (_) { return false; }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const requestHost = String(forwardedHost || req.headers.host || '').trim();
  if (!requestHost || parsed.host.toLowerCase() !== requestHost.toLowerCase()) return false;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const expectedProtocol = forwardedProto || (req.socket?.encrypted ? 'https' : 'http');
  return parsed.protocol === `${expectedProtocol}:`;
}
function isDuprRegistrationSessionState(state) {
  const sessionName = String(state?.sessionName || '').trim();
  // The explicit NON DUPR marker must override an older saved DUPR flag.
  if (/^\(NON\s+DUPR\s+MATCH\)/i.test(sessionName)) return false;
  return state?.duprMatch === true || /^\(DUPR\s+MATCH\)/i.test(sessionName);
}
function canExposeRegistrationDuprDetails(organizerId, requestedSessionId) {
  if (!organizerId || !requestedSessionId) return false;
  const status = getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId);
  if (!status.active) return false;
  return isDuprRegistrationSessionState(getOrganizerAppEntry(organizerId, requestedSessionId)?.state);
}
function registeredCloudDuprId(player) {
  const value = [player?.duprId, player?.duprID, player?.dupr_id, player?.dupr]
    .find(candidate => candidate !== undefined && candidate !== null
      && String(candidate).trim() !== '' && !['0','NR'].includes(String(candidate).trim().toUpperCase())) || '';
  return String(value).trim().replace(/^DUPR\s*:\s*/i, '').replace(/\s+/g, '').toUpperCase();
}
function registeredCloudSelfRating(player) {
  const value = [player?.selfRating, player?.self_rating]
    .find(candidate => candidate !== undefined && candidate !== null && String(candidate).trim() !== '') || '';
  return String(value).trim();
}
function publicCloudPlayer(player) {
  if (!player || typeof player !== 'object') return null;
  return {
    cloudId: player.cloudId ?? null,
    ppmId: registeredPlayerIdOf(player) || null,
    name: String(player.name || '').slice(0, 120),
    nameAliases: registeredPlayerNameKeys(player).filter(name => name !== normalizePlayerName(player.name)).slice(0,20),
    nickname: String(player.nickname || '').slice(0, 80),
    gender: String(player.gender || '').slice(0, 20),
    category: String(player.category || '').slice(0, 10),
    avatarId: normalizeAvatarId(player.avatarId ?? player.avatarID ?? player.avatar_id) || null
  };
}
function publicCloudRecords(records) {
  return {
    players: (Array.isArray(records?.players) ? records.players : []).map(publicCloudPlayer).filter(Boolean),
    // Match logs, attendance, archived sessions, DUPR IDs, ratings, and player statistics
    // are private organizer data and are never sent to the public registration QR page.
    logs: [],
    sessions: []
  };
}
function publicRegistrationAppState(state) {
  if (!state || typeof state !== 'object') return null;
  const publicPlayer = player => ({
    id: player?.id ?? null,
    name: String(player?.name || '').slice(0, 120),
    registeredCloudId: String(player?.registeredCloudId || player?.registrationCloudId || '').slice(0, 80)
  });
  return {
    sessionId: getSessionId(state) || null,
    sessionName: String(state.sessionName || '').slice(0, 120),
    sessionActive: state.sessionActive === true,
    sessionEndedAt: state.sessionEndedAt || null,
    players: (Array.isArray(state.players) ? state.players : []).map(publicPlayer),
    left: (Array.isArray(state.left) ? state.left : []).map(publicPlayer)
  };
}
function publicSharedEventPayload(eventName, payload) {
  if (eventName === 'cloud-records') {
    return {...payload, records:publicCloudRecords(payload?.records)};
  }
  if (eventName === 'app-state') {
    const state = publicRegistrationAppState(payload?.state);
    if (state) state.matchCount = Array.isArray(payload?.state?.logs) ? payload.state.logs.length : 0;
    return {...payload, state};
  }
  return payload;
}
function normalizePlayerName(value) {
  return String(value || '').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}
function registeredPlayerNameKeys(playerOrName) {
  const player = playerOrName && typeof playerOrName === 'object' ? playerOrName : {name:playerOrName};
  const aliases = Array.isArray(player.nameAliases) ? player.nameAliases : (typeof player.nameAliases === 'string' ? [player.nameAliases] : []);
  return [...new Set([player.name, ...aliases].map(normalizePlayerName).filter(Boolean))];
}
function registeredPlayerNameMatches(player, nameOrPlayer) {
  const targetKeys = new Set(registeredPlayerNameKeys(nameOrPlayer));
  return targetKeys.size > 0 && registeredPlayerNameKeys(player).some(key => targetKeys.has(key));
}
function addRegisteredPlayerNameAlias(player, previousName) {
  if (!player || typeof player !== 'object') return;
  const cleanName = String(previousName || '').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim().replace(/\s+/g, ' ').slice(0,120);
  const key = normalizePlayerName(cleanName);
  if (!key || key === normalizePlayerName(player.name)) return;
  const aliases = Array.isArray(player.nameAliases) ? player.nameAliases.slice() : [];
  if (!aliases.some(alias => normalizePlayerName(alias) === key)) aliases.push(cleanName);
  player.nameAliases = aliases.filter(alias => normalizePlayerName(alias) !== normalizePlayerName(player.name)).slice(-20);
}
function mergeImportedRegisteredPlayerFields(existing, source, name, sourcePpmId = '') {
  const before = JSON.stringify(existing);
  const previousName = String(existing.name || '').trim();

  const protectedFields = new Set([
    'id','cloudId','registeredCloudId','registrationCloudId','playerId',
    'ppmId','registeredPlayerId','registeredAt','registered_at','createdAt','created_at',
    'password','passwordHash','passwordEncrypted','name','playerName','displayName','nameAliases',
    'sex','skillCategory','duprID','dupr_id','dupr','self_rating'
  ]);
  // Empty CSV cells are not instructions to erase an existing DUPR ID.
  // Many player exports contain a DUPR ID column with blanks for players whose
  // IDs were not supplied; preserve the current ID unless a non-empty value is
  // explicitly imported. Other explicitly-clearable fields retain their prior
  // behavior.
  const explicitlyClearable = new Set(['nickname','gender','category','selfRating']);
  for (const [key,value] of Object.entries(source || {})) {
    if (protectedFields.has(key) || value === undefined || value === null) continue;
    if (typeof value === 'string' && !value.trim() && !explicitlyClearable.has(key)) continue;
    existing[key] = JSON.parse(JSON.stringify(value));
  }

  existing.name = name;
  if (previousName && normalizePlayerName(previousName) !== normalizePlayerName(name)) {
    addRegisteredPlayerNameAlias(existing,previousName);
  }
  const targetPpmId = registeredPlayerIdOf(existing) || sourcePpmId;
  if (targetPpmId) existing.ppmId = targetPpmId;
  if (Object.prototype.hasOwnProperty.call(source,'nickname')) {
    existing.nickname = String(source.nickname ?? '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80);
  }
  if (Object.prototype.hasOwnProperty.call(source,'gender') || Object.prototype.hasOwnProperty.call(source,'sex')) {
    existing.gender = String(source.gender ?? source.sex ?? '').trim().slice(0,20);
  }
  if (Object.prototype.hasOwnProperty.call(source,'category') || Object.prototype.hasOwnProperty.call(source,'skillCategory')) {
    const category = String(source.category ?? source.skillCategory ?? '').trim();
    existing.category = (category || 'Unspecified').slice(0,30);
  }
  const avatarValue = source.avatarId ?? source.avatarID ?? source.avatar_id;
  if (avatarValue !== undefined && avatarValue !== null && String(avatarValue).trim()) {
    existing.avatarId = normalizeAvatarId(avatarValue) || existing.avatarId || fallbackAvatarIdForPlayer({name,gender:existing.gender});
  }
  const hasDuprField = ['duprId','duprID','dupr_id','dupr'].some(key => Object.prototype.hasOwnProperty.call(source,key));
  const duprValue = source.duprId ?? source.duprID ?? source.dupr_id ?? source.dupr ?? '';
  const importedDuprId = String(duprValue).trim().replace(/^DUPR\s*:\s*/i,'').replace(/\s+/g,'').toUpperCase().slice(0,40);
  if (hasDuprField && importedDuprId) {
    existing.duprId = importedDuprId;
  }
  const hasRatingField = Object.prototype.hasOwnProperty.call(source,'selfRating') || Object.prototype.hasOwnProperty.call(source,'self_rating');
  const ratingValue = source.selfRating ?? source.self_rating ?? '';
  if (hasRatingField) existing.selfRating = String(ratingValue).trim().slice(0,40);
  for (const key of ['matches','wins','losses']) {
    if (source[key] !== undefined && source[key] !== null && String(source[key]).trim() !== '' && Number.isFinite(Number(source[key]))) {
      existing[key] = Math.max(0,Math.floor(Number(source[key])));
    }
  }
  return JSON.stringify(existing) !== before;
}

function collectSessionImportPlayerProfiles(incomingPlayers, incomingSessions, incomingMatches) {
  const profiles = [];
  const seenCloudIds = new Set();
  const seenPpmIds = new Set();
  const add = (raw, isRegisteredProfile = false) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const name = String(raw.name || raw.playerName || raw.displayName || '').normalize('NFC').trim();
    if (!name) return;
    const profile = JSON.parse(JSON.stringify(raw));
    const ppmId = registeredPlayerIdOf(profile);
    const explicitCloudId = String(profile.cloudId ?? profile.registeredCloudId ?? profile.registrationCloudId ?? '').trim();
    const playerId = String(profile.playerId ?? '').trim();
    const playerIdIsPpm = Boolean(normalizeRegisteredPlayerId(playerId));
    const cloudId = explicitCloudId || (playerId && !playerIdIsPpm ? playerId : '');
    // Participant/match `id` is often a queue-local ID, not a registered Cloud ID.
    // Only treat `id` as a profile identity in the dedicated registered-player table.
    if (!isRegisteredProfile && !cloudId && !ppmId) delete profile.id;
    if (!isRegisteredProfile && !cloudId && !ppmId) return;
    if (cloudId && seenCloudIds.has(cloudId)) return;
    if (ppmId && seenPpmIds.has(ppmId)) return;
    if (cloudId) seenCloudIds.add(cloudId);
    if (ppmId) seenPpmIds.add(ppmId);
    profiles.push(profile);
  };
  for (const player of (Array.isArray(incomingPlayers) ? incomingPlayers : [])) add(player,true);
  for (const session of (Array.isArray(incomingSessions) ? incomingSessions : [])) {
    if (!session || typeof session !== 'object') continue;
    const participants = Array.isArray(session.participants) ? session.participants : (Array.isArray(session.attendees) ? session.attendees : []);
    participants.forEach(person => add(person,false));
  }
  for (const match of (Array.isArray(incomingMatches) ? incomingMatches : [])) {
    if (!match || typeof match !== 'object') continue;
    for (const side of ['team1','team2']) {
      const players = Array.isArray(match[`${side}Players`]) ? match[`${side}Players`] : [];
      players.forEach(person => add(person,false));
    }
  }
  return profiles;
}

function mergeSessionImportPlayerProfiles(existingPlayers, incomingPlayers, options = {}) {
  const ppmIdOnly = options?.ppmIdOnly === true;
  const players = JSON.parse(JSON.stringify(Array.isArray(existingPlayers) ? existingPlayers : []));
  const cloudIndex = new Map();
  const ppmIndex = new Map();
  const nameIndex = new Map();
  const duprIndex = new Map();
  const usedCloudIds = new Set();
  const usedPpmIds = new Set();
  let nextPpmSequence = 1;
  const remember = player => {
    const cloudId = registeredPlayerCloudIdOf(player);
    const ppmId = registeredPlayerIdOf(player);
    if (cloudId) { cloudIndex.set(cloudId,player); usedCloudIds.add(cloudId); }
    if (ppmId) { player.ppmId = ppmId; ppmIndex.set(ppmId,player); usedPpmIds.add(ppmId); nextPpmSequence = Math.max(nextPpmSequence,Number(ppmId.match(/(\d+)$/)?.[1] || 0) + 1); }
    for (const name of registeredPlayerNameKeys(player)) nameIndex.set(name,player);
    const dupr = registeredCloudDuprId(player);
    if (dupr) duprIndex.set(dupr,player);
  };
  players.forEach(remember);
  const cloudIdRemap = {};
  const ppmIdRemap = {};
  const profileByCloudId = {};
  const profileByPpmId = {};
  let importedCount = 0;
  let updatedCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;
  let ppmIdMatchedCount = 0;
  let cloudIdMatchedCount = 0;
  const allocatePpmId = () => {
    while (usedPpmIds.has(`PPM-${String(nextPpmSequence).padStart(4,'0')}`)) nextPpmSequence += 1;
    const id = `PPM-${String(nextPpmSequence).padStart(4,'0')}`;
    nextPpmSequence += 1;
    usedPpmIds.add(id);
    return id;
  };
  for (const raw of (Array.isArray(incomingPlayers) ? incomingPlayers : [])) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) { invalidCount += 1; continue; }
    const source = withoutOpgFields(raw);
    delete source.password;
    delete source.passwordHash;
    delete source.passwordEncrypted;
    const name = String(source.name || source.playerName || source.displayName || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,120);
    if (!name) { invalidCount += 1; continue; }
    const genericId = source.playerId ?? source.id ?? '';
    const sourcePpmId = registeredPlayerIdOf(source) || normalizeRegisteredPlayerId(genericId);
    const explicitCloudId = [source.cloudId,source.registeredCloudId,source.registrationCloudId].map(value => String(value ?? '').trim()).find(Boolean) || '';
    const sourceCloudId = explicitCloudId || (normalizeRegisteredPlayerId(genericId) ? '' : String(genericId ?? '').trim());
    const sourceDuprId = registeredCloudDuprId(source);
    const gender = String(source.gender || '').trim().slice(0,20);
    const nameKey = normalizePlayerName(name);

    const cloudExisting = sourceCloudId ? cloudIndex.get(sourceCloudId) : null;
    const ppmExisting = sourcePpmId ? ppmIndex.get(sourcePpmId) : null;
    // PPM ID is the primary registered-player key. A mismatching/stale Cloud
    // ID must never block an otherwise exact PPM ID match. Cloud ID is used
    // only when the incoming row has no PPM ID at all.
    let existing = sourcePpmId ? (ppmExisting || null) : (cloudExisting || null);
    // Session imports retain legacy DUPR/name matching for historical bundles.
    // Direct Registered Player CSV imports set ppmIdOnly=true so a changed name
    // or DUPR ID can never prevent a PPM match, and cannot merge by guesswork
    // when the CSV omitted the permanent ID.
    if (!ppmIdOnly && !existing && !sourceCloudId && !sourcePpmId && sourceDuprId) existing = duprIndex.get(sourceDuprId) || null;
    if (!ppmIdOnly && !existing && !sourceCloudId && !sourcePpmId && nameKey) {
      const candidate = nameIndex.get(nameKey);
      const candidateDupr = registeredCloudDuprId(candidate);
      const genderMatches = !gender || !candidate?.gender || normalizePlayerName(gender) === normalizePlayerName(candidate.gender);
      const duprCompatible = !sourceDuprId || !candidateDupr || sourceDuprId === candidateDupr;
      if (candidate && genderMatches && duprCompatible) existing = candidate;
    }
    if (ppmIdOnly && !existing && !sourceCloudId && !sourcePpmId) {
      const possibleDuplicate = (sourceDuprId && duprIndex.get(sourceDuprId)) || (nameKey && nameIndex.get(nameKey));
      if (possibleDuplicate) { duplicateCount += 1; continue; }
    }

    if (existing) {
      duplicateCount += 1;
      if (sourcePpmId && ppmExisting === existing) ppmIdMatchedCount += 1;
      else if (sourceCloudId && cloudExisting === existing) cloudIdMatchedCount += 1;
      const changed = mergeImportedRegisteredPlayerFields(existing,source,name,sourcePpmId);
      if (changed) updatedCount += 1;
      const targetCloudId = registeredPlayerCloudIdOf(existing);
      const targetPpmId = registeredPlayerIdOf(existing);
      if (sourceCloudId && targetCloudId) cloudIdRemap[sourceCloudId] = targetCloudId;
      if (sourcePpmId && targetPpmId) ppmIdRemap[sourcePpmId] = targetPpmId;
      if (targetCloudId) profileByCloudId[targetCloudId] = existing;
      if (targetPpmId) profileByPpmId[targetPpmId] = existing;
      remember(existing);
      continue;
    }

    let cloudIdNumber = Number(sourceCloudId);
    let cloudId = Number.isSafeInteger(cloudIdNumber) && cloudIdNumber > 0 && !usedCloudIds.has(String(cloudIdNumber))
      ? cloudIdNumber
      : Date.now() + Math.floor(Math.random() * 100000);
    while (usedCloudIds.has(String(cloudId))) cloudId += 1;
    const ppmId = sourcePpmId && !usedPpmIds.has(sourcePpmId) ? sourcePpmId : allocatePpmId();
    if (sourcePpmId && !usedPpmIds.has(sourcePpmId)) usedPpmIds.add(sourcePpmId);
    const registeredAtValue = source.registeredAt ?? source.registered_at ?? source.createdAt ?? source.created_at;
    const registeredAtDate = registeredAtValue ? new Date(registeredAtValue) : null;
    const registeredAt = registeredAtDate && Number.isFinite(registeredAtDate.getTime()) ? registeredAtDate.toISOString() : new Date().toISOString();
    const imported = {
      ...source,
      cloudId,
      ppmId,
      registeredAt,
      name,
      nickname:String(source.nickname || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80),
      gender,
      category:String(source.category || 'Unspecified').trim().slice(0,30),
      avatarId:normalizeAvatarId(source.avatarId ?? source.avatarID ?? source.avatar_id) || fallbackAvatarIdForPlayer({name,gender}),
      duprId:String(source.duprId ?? source.duprID ?? source.dupr_id ?? source.dupr ?? '').trim().replace(/^DUPR\s*:\s*/i,'').replace(/\s+/g,'').toUpperCase().slice(0,40),
      selfRating:String(source.selfRating ?? source.self_rating ?? '').trim().slice(0,40),
      matches:Math.max(0,Math.floor(Number(source.matches) || 0)),
      wins:Math.max(0,Math.floor(Number(source.wins) || 0)),
      losses:Math.max(0,Math.floor(Number(source.losses) || 0))
    };
    players.push(imported);
    importedCount += 1;
    if (sourceCloudId) cloudIdRemap[sourceCloudId] = String(cloudId);
    if (sourcePpmId) ppmIdRemap[sourcePpmId] = ppmId;
    profileByCloudId[String(cloudId)] = imported;
    profileByPpmId[ppmId] = imported;
    remember(imported);
  }
  return {players,cloudIdRemap,ppmIdRemap,profileByCloudId,profileByPpmId,importedCount,updatedCount,duplicateCount,invalidCount,ppmIdMatchedCount,cloudIdMatchedCount,nextPpmSequence};
}
function remapSessionImportPerson(person, profileMerge) {
  if (!person || typeof person !== 'object' || Array.isArray(person)) return person;
  const clone = JSON.parse(JSON.stringify(person));
  const cloudMap = profileMerge?.cloudIdRemap || {};
  const ppmMap = profileMerge?.ppmIdRemap || {};
  const incomingCloudIds = [clone.registeredCloudId,clone.registrationCloudId,clone.cloudId,
    normalizeRegisteredPlayerId(clone.playerId) ? '' : clone.playerId]
    .map(value => String(value ?? '').trim()).filter(Boolean);
  const incomingPpmIds = [clone.ppmId,clone.registeredPlayerId,clone.playerId,clone.id]
    .map(normalizeRegisteredPlayerId).filter(Boolean);
  for (const key of ['registeredCloudId','registrationCloudId','cloudId','playerId']) {
    const value = String(clone[key] ?? '').trim();
    if (value && cloudMap[value]) clone[key] = cloudMap[value];
  }
  for (const key of ['ppmId','registeredPlayerId']) {
    const value = normalizeRegisteredPlayerId(clone[key]);
    if (value && ppmMap[value]) clone[key] = ppmMap[value];
  }
  const profilesByCloudId = profileMerge?.profileByCloudId || {};
  const profilesByPpmId = profileMerge?.profileByPpmId || {};
  let profile = null;
  for (const id of incomingCloudIds) {
    profile = profilesByCloudId[cloudMap[id] || id] || profilesByCloudId[id] || profile;
    if (profile) break;
  }
  if (!profile) {
    for (const id of incomingPpmIds) {
      profile = profilesByPpmId[ppmMap[id] || id] || profilesByPpmId[id] || profile;
      if (profile) break;
    }
  }
  if (profile) {
    if (profile.ppmId) clone.ppmId = profile.ppmId;
    if (profile.cloudId) clone.registeredCloudId = String(profile.cloudId);
    if (profile.name) {
      clone.name = profile.name;
      if (Object.prototype.hasOwnProperty.call(clone,'playerName')) clone.playerName = profile.name;
      if (Object.prototype.hasOwnProperty.call(clone,'displayName')) clone.displayName = profile.name;
    }
    for (const key of ['nickname','gender','category','duprId','selfRating','avatarId']) {
      if (profile[key] !== undefined && profile[key] !== null && String(profile[key]).trim() !== '') clone[key] = profile[key];
    }
  }
  return clone;
}
function importedPlayerCloudIdOf(person) {
  const explicit = person?.registeredCloudId || person?.registrationCloudId || person?.cloudId;
  if (explicit !== undefined && explicit !== null && String(explicit).trim()) return String(explicit).trim();
  const fallback = person?.playerId || '';
  return normalizeRegisteredPlayerId(fallback) ? '' : String(fallback).trim();
}
function importedPlayerPpmIdOf(person) {
  return [person?.ppmId,person?.registeredPlayerId,person?.playerId,person?.id].map(normalizeRegisteredPlayerId).find(Boolean) || '';
}
function sameImportedRegisteredPlayer(left, right) {
  const leftCloud = importedPlayerCloudIdOf(left);
  const rightCloud = importedPlayerCloudIdOf(right);
  if (leftCloud && rightCloud && leftCloud === rightCloud) return true;
  const leftPpm = importedPlayerPpmIdOf(left);
  const rightPpm = importedPlayerPpmIdOf(right);
  return Boolean(leftPpm && rightPpm && leftPpm === rightPpm);
}
function mergeImportedPersonProfileSnapshot(target, source) {
  if (!target || !source || !sameImportedRegisteredPlayer(target,source)) return false;
  let changed = false;
  for (const key of ['name','nickname','gender','category','duprId','selfRating','avatarId']) {
    const value = source[key];
    if (value === undefined || value === null || String(value).trim() === '') continue;
    if (String(target[key] ?? '') === String(value)) continue;
    target[key] = value;
    changed = true;
  }
  for (const key of ['registeredCloudId','ppmId']) {
    const value = key === 'ppmId' ? importedPlayerPpmIdOf(source) : importedPlayerCloudIdOf(source);
    if (!value || String(target[key] ?? '') === value) continue;
    target[key] = value;
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(target,'playerName') && source.name && target.playerName !== source.name) {
    target.playerName = source.name;
    changed = true;
  }
  if (Object.prototype.hasOwnProperty.call(target,'displayName') && source.name && target.displayName !== source.name) {
    target.displayName = source.name;
    changed = true;
  }
  return changed;
}
function mergeImportedMatchPlayerSnapshots(existingMatch, importedMatch) {
  if (!existingMatch || !importedMatch) return false;
  let changed = false;
  for (const side of ['team1','team2']) {
    let sideChanged = false;
    const key = `${side}Players`;
    const current = Array.isArray(existingMatch[key]) ? existingMatch[key] : [];
    const incoming = Array.isArray(importedMatch[key]) ? importedMatch[key] : [];
    for (const importedPlayer of incoming) {
      const target = current.find(player => sameImportedRegisteredPlayer(player,importedPlayer));
      if (target && mergeImportedPersonProfileSnapshot(target,importedPlayer)) sideChanged = true;
    }
    if (sideChanged && current.length) {
      const namesKey = `${side}Names`;
      const nextNames = current.map(player => String(player?.name || '')).filter(Boolean);
      if (JSON.stringify(existingMatch[namesKey] || []) !== JSON.stringify(nextNames)) {
        existingMatch[namesKey] = nextNames;
      }
    }
    if (sideChanged) changed = true;
  }
  return changed;
}

function removeRegisteredPlayerNameAlias(player, previousName) {
  if (!player || typeof player !== 'object' || !Array.isArray(player.nameAliases)) return false;
  const key = normalizePlayerName(previousName);
  if (!key) return false;
  const before = player.nameAliases.length;
  player.nameAliases = player.nameAliases.filter(alias => normalizePlayerName(alias) !== key);
  return player.nameAliases.length !== before;
}

// Older Queueing snapshots sometimes contain only a short name entered at
// check-in. Angie was confirmed by the organizer; Prince is linked to the
// registered profile whose DUPR ID appears in the historical logs, and Yetbo
// is a unique one-to-one historical name. Keep verified aliases without
// locking a profile to any one display name.
const HISTORICAL_PLAYER_ALIAS_MIGRATIONS = Object.freeze([
  Object.freeze({cloudId:'1795855052617',ppmId:'PPM-0076',currentName:'Angie Espida',aliases:['Angie']}),
  Object.freeze({cloudId:'1795855028882',ppmId:'PPM-0336',currentName:'Prince Kuda',aliases:['Prince']}),
  Object.freeze({cloudId:'1795855020381',ppmId:'PPM-0346',currentName:'Boyet Fernando',aliases:['Yetbo']}),
  // Historical Queueing names for players whose current registered profile
  // now has a permanent PPM ID. These aliases are exact old display names,
  // not nickname-only guesses.
  Object.freeze({cloudId:'1795855011747',ppmId:'PPM-0123',currentName:'Judy Ann Lacap',aliases:['Judy Ann']}),
  Object.freeze({cloudId:'1795855059436',ppmId:'PPM-0261',currentName:'Jessiebelle Taguiwalo',aliases:['Jessiebelle T']}),
  Object.freeze({cloudId:'1795855063553',ppmId:'PPM-0047',currentName:'Judelyn Galapin',aliases:['Jud Galapin']}),
  Object.freeze({cloudId:'1795855012735',ppmId:'PPM-0051',currentName:'Ressan Lawan',aliases:['Ressan']}),
  // Additional verified historical names are backed by the same unique DUPR
  // identity on the saved match snapshots.
  Object.freeze({cloudId:'1795855016775',ppmId:'PPM-0349',currentName:'Phi Jay Igot',aliases:['Phijay Igot']}),
  Object.freeze({cloudId:'1795855034420',ppmId:'PPM-0353',currentName:'Kent Aj Tapan',aliases:['Kent']})
]);
const HISTORICAL_PLAYER_ALIAS_REMOVALS = Object.freeze([
  // Remove aliases introduced by earlier matching attempts that collided with
  // another registered profile's actual name or permanent identity.
  Object.freeze({ppmId:'PPM-0001',aliases:['Xyra Salaga']}),
  Object.freeze({ppmId:'PPM-0002',aliases:['Habel']}),
  Object.freeze({ppmId:'PPM-0005',aliases:['Harenz Ferrer']}),
  Object.freeze({ppmId:'PPM-0228',aliases:['Prince']}),
  Object.freeze({ppmId:'PPM-0334',aliases:['Mitch Empinado']})
]);
function ensureHistoricalPlayerAliases(players) {
  let changed = false;
  const list = Array.isArray(players) ? players : [];
  for (const rule of HISTORICAL_PLAYER_ALIAS_REMOVALS) {
    const profile = list.find(player => String(player?.ppmId || '').trim().toUpperCase() === rule.ppmId);
    if (!profile) continue;
    for (const alias of rule.aliases) {
      if (removeRegisteredPlayerNameAlias(profile, alias)) changed = true;
    }
  }
  for (const rule of HISTORICAL_PLAYER_ALIAS_MIGRATIONS) {
    const profile = list.find(player => String(player?.cloudId ?? player?.id ?? '').trim() === rule.cloudId)
      || list.find(player => String(player?.ppmId || '').trim().toUpperCase() === rule.ppmId);
    if (!profile) continue;
    // PPM ID / cloud ID is the durable profile identity. Keep these original
    // aliases even if the organizer has renamed the profile again since this
    // migration was introduced.
    for (const alias of rule.aliases) {
      const before = Array.isArray(profile.nameAliases) ? profile.nameAliases.length : 0;
      addRegisteredPlayerNameAlias(profile, alias);
      if ((profile.nameAliases || []).length !== before) changed = true;
    }
  }
  return changed;
}

function buildHistoricalPlayerProfileIndex(players) {
  const index = {byCloudId:new Map(),byPpmId:new Map(),byDuprId:new Map(),byName:new Map()};
  for (const profile of (Array.isArray(players) ? players : [])) {
    if (!profile || typeof profile !== 'object') continue;
    const cloudId = String(profile.cloudId ?? profile.id ?? '').trim();
    const ppmId = registeredPlayerIdOf(profile);
    const duprId = registeredCloudDuprId(profile);
    if (cloudId) index.byCloudId.set(cloudId,profile);
    if (ppmId) index.byPpmId.set(ppmId,profile);
    if (duprId && !index.byDuprId.has(duprId)) index.byDuprId.set(duprId,profile);
    for (const key of registeredPlayerNameKeys(profile)) {
      if (!index.byName.has(key)) index.byName.set(key,[]);
      index.byName.get(key).push(profile);
    }
  }
  return index;
}
function historicalProfileForRecord(record, index) {
  if (!record || typeof record !== 'object') return null;
  const ppmId = registeredPlayerIdOf(record);
  if (ppmId && index.byPpmId.has(ppmId)) return index.byPpmId.get(ppmId);
  const cloudIds = [record.registeredCloudId,record.registrationCloudId,record.playerCloudId,record.cloudId]
    .map(value=>String(value ?? '').trim()).filter(Boolean);
  for (const id of cloudIds) if (index.byCloudId.has(id)) return index.byCloudId.get(id);
  const duprId = registeredCloudDuprId(record);
  if (duprId && index.byDuprId.has(duprId)) {
    const duprProfile = index.byDuprId.get(duprId);
    const recordGender = normalizePlayerName(record.gender || record.sex);
    const profileGender = normalizePlayerName(duprProfile?.gender || duprProfile?.sex);
    // A legacy/imported DUPR value can be wrong. Do not let it override a
    // conflicting registered gender; fall back to an unambiguous exact name.
    if (!recordGender || !profileGender || recordGender === profileGender) return duprProfile;
  }
  const names = [record.name,record.playerName,record.displayName,record.fullName]
    .map(normalizePlayerName).filter(Boolean);
  for (const name of names) {
    const matches = index.byName.get(name) || [];
    if (matches.length === 1) return matches[0];
  }
  return null;
}
function linkHistoricalRecordToProfile(record, profile) {
  if (!record || !profile) return false;
  let changed = false;
  const canonicalName = String(profile.name || '').trim();
  for (const key of ['name','playerName','displayName','fullName']) {
    if (!(key in record) || !canonicalName) continue;
    if (String(record[key] || '').trim() !== canonicalName) { record[key] = canonicalName; changed = true; }
  }
  const ppmId = registeredPlayerIdOf(profile);
  if (ppmId && String(record.ppmId || '').trim().toUpperCase() !== ppmId) { record.ppmId = ppmId; changed = true; }
  const cloudId = String(profile.cloudId ?? profile.id ?? '').trim();
  if (cloudId && String(record.registeredCloudId || '').trim() !== cloudId) { record.registeredCloudId = cloudId; changed = true; }
  const duprId = registeredCloudDuprId(profile);
  if (duprId && !registeredCloudDuprId(record)) { record.duprId = duprId; changed = true; }
  return changed;
}
function repairHistoricalPlayerLinksInCloudRecords() {
  if (!sharedCloudRecords || typeof sharedCloudRecords !== 'object') return false;
  const index = buildHistoricalPlayerProfileIndex(sharedCloudRecords.players);
  let changed = false;
  for (const log of (Array.isArray(sharedCloudRecords.logs) ? sharedCloudRecords.logs : [])) {
    if (!log || typeof log !== 'object') continue;
    for (const side of ['team1','team2']) {
      const snapshotKey = `${side}Players`;
      const namesKey = `${side}Names`;
      const snapshots = Array.isArray(log[snapshotKey]) ? log[snapshotKey] : [];
      const names = Array.isArray(log[namesKey]) ? log[namesKey] : [];
      snapshots.forEach(snapshot => {
        const profile = historicalProfileForRecord(snapshot,index);
        if (profile && linkHistoricalRecordToProfile(snapshot,profile)) changed = true;
      });
      const count = Math.max(names.length,snapshots.length);
      const canonicalNames = [];
      for (let i=0;i<count;i+=1) {
        const snapshot = snapshots[i] || null;
        const profile = historicalProfileForRecord(snapshot,index)
          || historicalProfileForRecord({name:names[i] || snapshot?.name || ''},index);
        const nextName = String(profile?.name || names[i] || snapshot?.name || '').trim();
        if (nextName) canonicalNames.push(nextName);
      }
      if ((Array.isArray(log[namesKey]) || canonicalNames.length) && JSON.stringify(names) !== JSON.stringify(canonicalNames)) {
        log[namesKey] = canonicalNames;
        changed = true;
      }
    }
    const winnerTeam = Number(log.winnerTeam);
    if (winnerTeam === 1 || winnerTeam === 2) {
      const team1 = Array.isArray(log.team1Names) ? log.team1Names : [];
      const team2 = Array.isArray(log.team2Names) ? log.team2Names : [];
      const winner = (winnerTeam === 1 ? team1 : team2).join(' & ');
      const loser = (winnerTeam === 1 ? team2 : team1).join(' & ');
      if (winner && log.winner !== winner) { log.winner = winner; changed = true; }
      if (loser && log.loser !== loser) { log.loser = loser; changed = true; }
    }
  }
  for (const session of (Array.isArray(sharedCloudRecords.sessions) ? sharedCloudRecords.sessions : [])) {
    for (const person of (Array.isArray(session?.participants) ? session.participants : [])) {
      const profile = historicalProfileForRecord(person,index);
      if (profile && linkHistoricalRecordToProfile(person,profile)) changed = true;
    }
  }
  return changed;
}
function repairHistoricalPlayerLinksInAttendance(attendance) {
  if (!attendance || typeof attendance !== 'object' || !attendance.sessions || typeof attendance.sessions !== 'object') return false;
  const index = buildHistoricalPlayerProfileIndex(sharedCloudRecords?.players);
  let changed = false;
  for (const bucket of Object.values(attendance.sessions)) {
    for (const person of (Array.isArray(bucket?.participants) ? bucket.participants : [])) {
      const profile = historicalProfileForRecord(person,index);
      if (profile && linkHistoricalRecordToProfile(person,profile)) changed = true;
    }
  }
  return changed;
}

// Explicitly repair the two historical identities supplied by the organizer.
// These links are based on the Registered Player profile/DUPR identity and
// known previous spellings; queue-local player IDs alone are never used.
const KNOWN_PLAYER_NAME_REPAIR_RULES = Object.freeze([
  Object.freeze({
    key:'dexter-castellano',
    canonicalName:'Dexter Castellano',
    nickname:null,
    cloudIds:['1795854965182'],
    duprIds:['077D22'],
    aliases:['Dextecastillano','Dextercastillano','Dexter Castillano','Dexter Castellano']
  }),
  Object.freeze({
    key:'justin-kate-tapia',
    canonicalName:'Justin Kate Tapia',
    nickname:'HenaBenz',
    cloudIds:['1795855015043'],
    duprIds:['EPPO5J','EPP05J'],
    aliases:['Hena Benz','HenaBenz','Justin Kate Tapia']
  })
]);
function knownPlayerNameRepairRule(record) {
  if (!record || typeof record !== 'object') return null;
  const names = [record.name,record.displayName,record.playerName,record.fullName,record.nickname,
    ...(Array.isArray(record.nameAliases) ? record.nameAliases : [])]
    .map(normalizePlayerName).filter(Boolean);
  const cloudIds = [record.cloudId,record.registeredCloudId,record.registrationCloudId,record.playerCloudId]
    .map(value=>String(value ?? '').trim()).filter(Boolean);
  const duprIds = [record.duprId,record.duprID,record.dupr_id,record.dupr]
    .map(value=>String(value ?? '').replace(/^DUPR\s*:\s*/i,'').replace(/\s+/g,'').toUpperCase()).filter(Boolean);
  return KNOWN_PLAYER_NAME_REPAIR_RULES.find(rule =>
    cloudIds.some(id=>rule.cloudIds.includes(id)) ||
    duprIds.some(id=>rule.duprIds.includes(id)) ||
    names.some(name=>rule.aliases.some(alias=>normalizePlayerName(alias)===name))
  ) || null;
}
function findKnownPlayerProfile(rule, players) {
  const list = Array.isArray(players) ? players : [];
  return list.find(player=>rule.cloudIds.includes(String(player?.cloudId ?? '').trim())) ||
    list.find(player=>rule.duprIds.includes(registeredCloudDuprId(player))) ||
    list.find(player=>normalizePlayerName(player?.name)===normalizePlayerName(rule.canonicalName)) ||
    (rule.nickname ? list.find(player=>normalizePlayerName(player?.nickname)===normalizePlayerName(rule.nickname)) : null) || null;
}
function repairKnownPlayerRecord(record, profileByRule) {
  if (!record || typeof record !== 'object') return false;
  const rule = knownPlayerNameRepairRule(record);
  if (!rule) return false;
  const profile = profileByRule.get(rule.key) || null;
  const canonicalName = String(profile?.name || rule.canonicalName);
  const cloudId = String(profile?.cloudId || rule.cloudIds[0] || '');
  const duprId = registeredCloudDuprId(profile) || rule.duprIds[0] || '';
  let changed = false;
  for (const key of ['name','displayName','playerName','fullName']) {
    if (key in record && String(record[key] || '') !== canonicalName) { record[key] = canonicalName; changed = true; }
  }
  if (!('name' in record) && ('id' in record || 'duprId' in record || 'registeredCloudId' in record)) {
    record.name = canonicalName;
    changed = true;
  }
  if (rule.nickname && String(record.nickname || '') !== rule.nickname) { record.nickname = rule.nickname; changed = true; }
  if (duprId) {
    for (const key of ['duprId','duprID','dupr_id']) {
      if (key in record && String(record[key] || '') !== duprId) { record[key] = duprId; changed = true; }
    }
  }
  if (cloudId) {
    for (const key of ['registeredCloudId','registrationCloudId','cloudId','playerCloudId']) {
      if (key in record && String(record[key] || '') !== cloudId) { record[key] = cloudId; changed = true; }
    }
    if (!('registeredCloudId' in record) && (record.id !== undefined || record.duprId !== undefined || record.duprID !== undefined)) {
      record.registeredCloudId = cloudId;
      changed = true;
    }
  }
  return changed;
}
function replaceKnownHistoricalNames(text) {
  let output = String(text || '');
  for (const rule of KNOWN_PLAYER_NAME_REPAIR_RULES) {
    for (const alias of rule.aliases) {
      if (normalizePlayerName(alias) === normalizePlayerName(rule.canonicalName)) continue;
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const pattern = new RegExp(`(^|[^A-Za-z0-9])${escaped}(?=$|[^A-Za-z0-9])`,'gi');
      output = output.replace(pattern,(_match,prefix)=>`${prefix}${rule.canonicalName}`);
    }
  }
  return output;
}
function repairKnownPlayerNamesInCloudRecords() {
  if (!sharedCloudRecords || typeof sharedCloudRecords !== 'object') return false;
  const players = Array.isArray(sharedCloudRecords.players) ? sharedCloudRecords.players : [];
  const profileByRule = new Map();
  let changed = false;
  for (const rule of KNOWN_PLAYER_NAME_REPAIR_RULES) {
    const profile = findKnownPlayerProfile(rule,players);
    if (!profile) continue;
    profileByRule.set(rule.key,profile);
    if (String(profile.name || '') !== rule.canonicalName) { addRegisteredPlayerNameAlias(profile,profile.name); profile.name = rule.canonicalName; changed = true; }
    for (const alias of rule.aliases) {
      const before = Array.isArray(profile.nameAliases) ? profile.nameAliases.length : 0;
      addRegisteredPlayerNameAlias(profile,alias);
      if ((profile.nameAliases || []).length !== before) changed = true;
    }
    if (rule.nickname && String(profile.nickname || '') !== rule.nickname) { profile.nickname = rule.nickname; changed = true; }
  }

  const logs = Array.isArray(sharedCloudRecords.logs) ? sharedCloudRecords.logs : [];
  for (const log of logs) {
    if (!log || typeof log !== 'object') continue;
    for (const side of ['team1','team2']) {
      const playersKey = `${side}Players`;
      const namesKey = `${side}Names`;
      const snapshots = Array.isArray(log[playersKey]) ? log[playersKey] : [];
      const sourceNames = Array.isArray(log[namesKey]) ? log[namesKey] : [];
      const count = Math.max(snapshots.length,sourceNames.length);
      const nextNames = [];
      for (let index=0; index<count; index+=1) {
        const snapshot = snapshots[index];
        if (snapshot && repairKnownPlayerRecord(snapshot,profileByRule)) changed = true;
        const sourceName = String(sourceNames[index] || snapshot?.name || '').trim();
        const rule = knownPlayerNameRepairRule({...snapshot,name:sourceName || snapshot?.name || ''});
        const nextName = rule ? (profileByRule.get(rule.key)?.name || rule.canonicalName) : sourceName;
        if (nextName && nextName !== sourceName) changed = true;
        if (nextName) nextNames.push(nextName);
      }
      if (Array.isArray(log[namesKey]) || nextNames.length) {
        if (JSON.stringify(log[namesKey] || []) !== JSON.stringify(nextNames)) { log[namesKey] = nextNames; changed = true; }
      }
    }
    for (const key of ['winner','loser']) {
      if (typeof log[key] === 'string') {
        const next = replaceKnownHistoricalNames(log[key]);
        if (next !== log[key]) { log[key] = next; changed = true; }
      }
    }
    const winnerTeam = Number(log.winnerTeam);
    if (winnerTeam === 1 || winnerTeam === 2) {
      const team1 = Array.isArray(log.team1Names) ? log.team1Names : [];
      const team2 = Array.isArray(log.team2Names) ? log.team2Names : [];
      const winner = (winnerTeam === 1 ? team1 : team2).join(' & ');
      const loser = (winnerTeam === 1 ? team2 : team1).join(' & ');
      if (winner && log.winner !== winner) { log.winner = winner; changed = true; }
      if (loser && log.loser !== loser) { log.loser = loser; changed = true; }
    }
  }

  for (const session of (Array.isArray(sharedCloudRecords.sessions) ? sharedCloudRecords.sessions : [])) {
    for (const person of (Array.isArray(session?.participants) ? session.participants : [])) {
      if (repairKnownPlayerRecord(person,profileByRule)) changed = true;
    }
  }
  return changed;
}
function repairKnownPlayerNamesInAttendance(attendance) {
  if (!attendance || typeof attendance !== 'object' || !attendance.sessions || typeof attendance.sessions !== 'object') return false;
  let changed = false;
  const profileByRule = new Map();
  for (const rule of KNOWN_PLAYER_NAME_REPAIR_RULES) {
    profileByRule.set(rule.key,findKnownPlayerProfile(rule,sharedCloudRecords?.players || []));
  }
  for (const bucket of Object.values(attendance.sessions)) {
    for (const person of (Array.isArray(bucket?.participants) ? bucket.participants : [])) {
      if (repairKnownPlayerRecord(person,profileByRule)) changed = true;
    }
  }
  return changed;
}
function isRecordedMatchScore(log) {
  if (String(log?.recordingMode || '').trim().toLowerCase() === 'win-only') return false;
  const match = String(log?.score || '').trim().match(/^(\d+)\s*-\s*(\d+)$/);
  return !!match && Number(match[1]) !== Number(match[2]);
}
function isNonDuprMatchRecord(log, session = {}) {
  const nonDuprMarker = /^\(\s*NON[\s-]+DUPR[\s-]+MATCH\s*\)/i;
  const duprMarker = /^\(\s*DUPR[\s-]+MATCH\s*\)/i;
  const logName = String(log?.sessionName || '').trim();
  const sessionName = String(session?.sessionName || session?.name || session?.title || '').trim();
  // Match-level flags take priority so mixed sessions retain each match's type.
  if (typeof log?.duprMatch === 'boolean') return log.duprMatch === false;
  if (nonDuprMarker.test(logName) || nonDuprMarker.test(sessionName)) return true;
  if (typeof session?.duprMatch === 'boolean') return session.duprMatch === false;
  if (duprMarker.test(logName) || duprMarker.test(sessionName)) return false;
  // Match Records labels an unflagged legacy record as NON-DUPR.
  return true;
}
function getSessionId(state) {
  return String(state && state.sessionId || '').trim();
}
function isEndedSessionState(state) {
  return !!(state && state.sessionActive === false && state.sessionEndedAt);
}
function getOrganizerRegistrationSessionStatus(organizerId, expectedSessionId = '') {
  const appState = getOrganizerAppEntry(organizerId, expectedSessionId).state;
  const sessionId = getSessionId(appState);
  const sessionActive = !!(appState && appState.sessionActive === true && sessionId && !isEndedSessionState(appState));
  const sessionMismatch = sessionActive && !!expectedSessionId && String(expectedSessionId) !== sessionId;
  return {
    active: sessionActive && !sessionMismatch,
    sessionActive,
    sessionMismatch,
    sessionId: sessionId || null,
    sessionEndedAt: appState && appState.sessionEndedAt || null
  };
}
function registrationSessionUnavailableResponse(status) {
  return {
    ok:false,
    noActiveSession:true,
    sessionMismatch:!!status.sessionMismatch,
    sessionActive:!!status.sessionActive,
    sessionId:status.sessionId || null,
    sessionEndedAt:status.sessionEndedAt || null,
    error:status.sessionMismatch
      ? 'This registration QR code belongs to a previous session. Please scan the current Register QR code from the organizer.'
      : 'No active live session. The organizer has ended the session. Registration is closed until a new session starts.'
  };
}
function isStaleSessionWrite(currentEntry, incoming, body) {
  const current = currentEntry && currentEntry.state;
  if (!current || !incoming) return false;
  const currentId = getSessionId(current);
  const incomingId = getSessionId(incoming);
  const currentActive = current.sessionActive === true;
  const incomingActive = incoming.sessionActive === true;

  // An ended session can only be followed by a newly identified session. A late
  // heartbeat/write from the old session must never resurrect it.
  if (isEndedSessionState(current)) {
    // The only active write allowed after an end is a new session with a new ID.
    if (incomingActive) return !incomingId || incomingId === currentId;
    // A same-session inactive snapshot is not enough to prove that it is the
    // terminal state. Reject it unless it carries the explicit end marker;
    // otherwise a late tab with an old/partial snapshot can erase the marker.
    if (incomingId === currentId) return !isEndedSessionState(incoming);
    return true;
  }

  if (currentActive) {
    if (currentId) return incomingId !== currentId;
    // Do not let a new session replace a legacy active session that has not ended.
    if (incomingId) return true;
    return false;
  }

  // Inactive initial/legacy state may be replaced by a newly created session.
  return false;
}
function makeSessionTransitionLiveSnapshot(appState, previous = null, updatedAt = new Date().toISOString()) {
  return {
    sessionName: String(appState && appState.sessionName || 'Pickle Point Match').slice(0, 200),
    sessionId: getSessionId(appState) || null,
    active: appState && appState.sessionActive === true,
    recordScores: appState && appState.recordScores === true,
    liveRankingEnabled: !!(appState && appState.sessionActive === true && appState.liveRankingEnabled === true),
    liveMatchesEnabled: !!(appState && appState.sessionActive === true && appState.liveMatchesEnabled === true),
    updatedAt,
    playerCount: 0,
    queue: [],
    courts: [],
    activeCourtCount: 0,
    readyCourtCount: 0,
    courtCount: 0,
    waitingCourtCount: 0,
    matchCount: 0,
    ranking: [],
    eventRules: appState && appState.eventRules || {target:11,winBy:1,type:'Doubles'},
    recentMatches: []
  };
}
function normalizeAvatarId(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  // Accept the canonical avatar-01 form plus older/imported forms such as
  // avatar-1, avatar_01, 01, or 1, and always return the canonical ID.
  const match = /^(?:avatar[-_ ]?)?0?(\d{1,2})$/.exec(raw);
  if (!match) return null;
  const number = Number(match[1]);
  return Number.isInteger(number) && number >= 1 && number <= 21
    ? `avatar-${String(number).padStart(2, '0')}`
    : null;
}
function avatarIdFromProfile(record) {
  return normalizeAvatarId(record?.avatarId ?? record?.avatarID ?? record?.avatar_id ?? record?.selectedAvatarId ?? record?.profileAvatarId);
}
function normalizeAvatarPlayerName(value) {
  return String(value ?? '').normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g, ' ');
}
// Only profiles with NO saved avatar receive this display fallback. Pick from
// gender-matching avatars deterministically so the same legacy player shows the
// same profile in queueing and Live View without writing it as a saved choice.
const MALE_FALLBACK_AVATAR_NUMBERS = [1, 3, 7, 12, 13, 16, 17, 18, 21];
const FEMALE_FALLBACK_AVATAR_NUMBERS = [2, 4, 5, 6, 8, 9, 10, 11, 14, 15, 19, 20];
function fallbackAvatarIdForPlayer(player) {
  const name = normalizeAvatarPlayerName(player?.name);
  const gender = String(player?.gender ?? '').trim().toLowerCase();
  const female = ['female', 'f', 'woman', 'women'].includes(gender);
  const male = ['male', 'm', 'man', 'men'].includes(gender);
  const pool = female ? FEMALE_FALLBACK_AVATAR_NUMBERS
    : male ? MALE_FALLBACK_AVATAR_NUMBERS
    : Array.from({length: 21}, (_, index) => index + 1);
  if (!name) return `avatar-${String(pool[0] || 1).padStart(2, '0')}`;
  let hash = 2166136261;
  for (const character of name) {
    hash ^= character.codePointAt(0);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const avatarNumber = pool[hash % pool.length] || pool[0] || 1;
  return `avatar-${String(avatarNumber).padStart(2, '0')}`;
}
// Older queue/app snapshots were created before avatarId was copied into the
// active player object. Resolve those players against Registered Player Cloud.
// Prefer an exact name + nickname match and only use a name-only match when it
// is unambiguous, so one player's avatar is not assigned to someone else.
function resolveLiveAvatarId(player) {
  const direct = avatarIdFromProfile(player);
  if (direct) return direct;
  const name = normalizeAvatarPlayerName(player?.name);
  if (!name) return fallbackAvatarIdForPlayer(player);
  const playerRecords = Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : [];
  const namedRecords = playerRecords.filter(record => normalizeAvatarPlayerName(record?.name) === name);
  const nickname = normalizeAvatarPlayerName(player?.nickname);
  const matchingNickname = nickname
    ? namedRecords.find(record => normalizeAvatarPlayerName(record?.nickname) === nickname && avatarIdFromProfile(record))
    : null;
  if (matchingNickname) return avatarIdFromProfile(matchingNickname);
  const candidates = namedRecords.map(record => ({record, avatarId: avatarIdFromProfile(record)})).filter(item => item.avatarId);
  if (candidates.length === 1) return candidates[0].avatarId;
  if (candidates.length > 1 && nickname) {
    const matched = candidates.find(item => normalizeAvatarPlayerName(item.record?.nickname) === nickname);
    if (matched) return matched.avatarId;
  }
  // Even if an old queue player never had an avatar saved, don't leave the
  // public diagram or waitlist blank: use a repeatable fallback that matches gender.
  return fallbackAvatarIdForPlayer(player);
}
function enrichLivePlayerAvatar(player) {
  if (!player || typeof player !== 'object') return player;
  const avatarId = resolveLiveAvatarId(player);
  return avatarId && player.avatarId !== avatarId ? { ...player, avatarId } : player;
}
function enrichLiveStateAvatars(state) {
  if (!state || typeof state !== 'object') return state;
  return {
    ...state,
    queue: Array.isArray(state.queue) ? state.queue.map(enrichLivePlayerAvatar) : [],
    courts: Array.isArray(state.courts) ? state.courts.map(court => ({
      ...court,
      players: Array.isArray(court.players) ? court.players.map(enrichLivePlayerAvatar) : [],
      team1: Array.isArray(court.team1) ? court.team1.map(enrichLivePlayerAvatar) : [],
      team2: Array.isArray(court.team2) ? court.team2.map(enrichLivePlayerAvatar) : []
    })) : [],
    ranking: Array.isArray(state.ranking) ? state.ranking.map(enrichLivePlayerAvatar) : []
  };
}
// The organizer app state is the source of truth for lock-in pairs. Rebuild
// partner labels for both the public queue and ranking instead of relying on
// the browser's published snapshot, whose allowlisted queue fields omit them.
function enrichLiveStateLockedPartners(liveState, organizerId, requestedSessionId = '') {
  if (!liveState || typeof liveState !== 'object') return liveState;
  const appState = getOrganizerAppEntry(organizerId, requestedSessionId || getSessionId(liveState))?.state;
  if (!appState || !Array.isArray(appState.lockedPartners)) return liveState;

  const roster = [
    ...(Array.isArray(appState.players) ? appState.players : []),
    ...(Array.isArray(appState.left) ? appState.left : [])
  ];
  const playersById = new Map(roster.map(player => [String(player?.id), player]));
  const partnerByPlayerId = new Map();
  for (const pair of appState.lockedPartners) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const firstId = String(pair[0] ?? '').trim();
    const secondId = String(pair[1] ?? '').trim();
    if (!firstId || !secondId || firstId === secondId) continue;
    partnerByPlayerId.set(firstId, secondId);
    partnerByPlayerId.set(secondId, firstId);
  }

  // The public live-state publisher intentionally allowlists queue fields and
  // drops lock-in metadata. Rebuild that metadata from the organizer's
  // authoritative app state for BOTH queue rows and ranking rows so it remains
  // present on the initial GET, the initial SSE packet, and every later update.
  const enrichPlayer = player => {
    if (!player || typeof player !== 'object') return player;
    const playerId = String(player.id ?? '').trim();
    const partnerId = partnerByPlayerId.get(playerId);
    if (partnerId == null) {
      return {
        ...player,
        lockedIn: false,
        lockedPartnerId: null,
        lockedPartnerName: '',
        lockedPartnerFullName: ''
      };
    }

    const partner = playersById.get(String(partnerId));
    const existingPartnerName = String(player.lockedPartnerName || '').trim();
    const existingPartnerFullName = String(player.lockedPartnerFullName || '').trim();
    const partnerName = String(partner?.name || existingPartnerName || existingPartnerFullName).trim();
    const partnerNickname = String(partner?.nickname || '').trim();
    const partnerFullName = partnerName && partnerNickname &&
      partnerNickname.toLocaleLowerCase() !== partnerName.toLocaleLowerCase()
      ? `${partnerName} (${partnerNickname})`
      : (partnerName || existingPartnerFullName);
    const partnerFirstName = partnerName.split(/\s+/)[0] || 'Locked';

    return {
      ...player,
      lockedIn: true,
      lockedPartnerId: String(partnerId),
      lockedPartnerName: partnerFirstName,
      lockedPartnerFullName: partnerFullName || 'Locked-in partner'
    };
  };

  return {
    ...liveState,
    queue: Array.isArray(liveState.queue) ? liveState.queue.map(enrichPlayer) : liveState.queue,
    ranking: Array.isArray(liveState.ranking) ? liveState.ranking.map(enrichPlayer) : liveState.ranking
  };
}
function normalizeTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
}
function broadcast(snapshot = latestState, organizerId = null, requestedSessionId = '') {
  if (!snapshot) return;
  // The initial GET endpoint already enriched old snapshots. Keep the SSE path
  // identical; otherwise a raw event arriving after the GET strips avatarId and
  // makes Live View revert from profile images to initials.
  const sessionId = String(requestedSessionId || getSessionId(snapshot) || '').trim();
  const publishedSnapshot = enrichLiveStateAvatars(enrichLiveStateLockedPartners(publicLiveStateSnapshot(snapshot), organizerId, sessionId));
  const packet = `event: live-state\ndata: ${JSON.stringify(publishedSnapshot)}\n\n`;
  for (const res of subscribers) {
    if ((liveSubscriberScopes.get(res) || null) !== (organizerId || null)) continue;
    const subscribedSessionId = String(liveSubscriberSessionScopes.get(res) || '').trim();
    if (subscribedSessionId && subscribedSessionId !== sessionId) continue;
    try { res.write(packet); } catch (_) { subscribers.delete(res); liveSubscriberScopes.delete(res); liveSubscriberSessionScopes.delete(res); }
  }
}
function broadcastNamedEvent(eventName, payload, organizerId = null, requestedSessionId = '') {
  const sessionId = String(requestedSessionId || payload?.state?.sessionId || '').trim();
  for (const res of sharedSubscribers) {
    if (['app-state','organizer-profile','session-attendance'].includes(eventName) && (sharedSubscriberScopes.get(res) || null) !== (organizerId || null)) continue;
    if (eventName === 'app-state') {
      const subscribedSessionId = String(sharedSubscriberSessionScopes.get(res) || '').trim();
      if (subscribedSessionId && subscribedSessionId !== sessionId) continue;
    }
    // Attendance-change notices contain no player data and are only relevant to
    // the authenticated organizer dashboard, never public registration pages.
    if (eventName === 'session-attendance' && sharedSubscriberPublic.get(res) === true) continue;
    const outgoing = sharedSubscriberPublic.get(res) === true ? publicSharedEventPayload(eventName, payload) : payload;
    const packet = `event: ${eventName}\ndata: ${JSON.stringify(outgoing)}\n\n`;
    try { res.write(packet); } catch (_) {
      sharedSubscribers.delete(res);
      sharedSubscriberScopes.delete(res);
      sharedSubscriberSessionScopes.delete(res);
      sharedSubscriberPublic.delete(res);
    }
  }
}
function broadcastTheme() {
  const packet = `event: live-theme\ndata: ${liveTheme}\n\n`;
  for (const res of subscribers) { try { res.write(packet); } catch (_) { subscribers.delete(res); liveSubscriberScopes.delete(res); liveSubscriberSessionScopes.delete(res); } }
}
function broadcastOrganizerProfileUpdate(organizerId) {
  if (!organizerId) return;
  const packet = `event: organizer-profile\ndata: ${JSON.stringify({updatedAt:new Date().toISOString()})}\n\n`;
  for (const res of subscribers) {
    if ((liveSubscriberScopes.get(res) || null) !== organizerId) continue;
    try { res.write(packet); } catch (_) { subscribers.delete(res); liveSubscriberScopes.delete(res); liveSubscriberSessionScopes.delete(res); }
  }
  broadcastNamedEvent('organizer-profile',{updatedAt:new Date().toISOString()},organizerId);
}
async function persistState(snapshot) {
  latestState = snapshot;
  await saveStoredBatch([{key:'live-state', filePath:DATA_FILE, value:snapshot}]);
  broadcast(snapshot, null);
}

async function readBody(req, limit = 2 * 1024 * 1024) {
  let size = 0; const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) { const err = new Error('Payload too large'); err.statusCode = 413; throw err; }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  try { return JSON.parse(raw); } catch (_) { const err = new Error('Invalid JSON'); err.statusCode = 400; throw err; }
}
async function handle(req, res) {
  setSecurityHeaders(req, res);
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  // Normalize the session-import path before route matching. This tolerates
  // a trailing slash and percent-encoded path segments preserved by a proxy.
  let decodedRequestPath = url.pathname;
  try { decodedRequestPath = decodeURIComponent(url.pathname); } catch (_) {}
  const normalizedRequestPath = (decodedRequestPath.length > 1 ? decodedRequestPath.replace(/\/+$/, '') : decodedRequestPath).toLowerCase();
  const isSessionImportApi = normalizedRequestPath === SESSION_IMPORT_API_PATH;
  if (isSessionImportApi && req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.writeHead(204, {'Cache-Control':'no-store'});
    return res.end();
  }
  const isPrivilegedMutation = !['GET','HEAD','OPTIONS'].includes(req.method) && (
    url.pathname.startsWith('/api/panel/') ||
    url.pathname.startsWith('/api/organizer-dashboard') ||
    url.pathname === '/api/organizer-settings' ||
    ['/api/login','/api/logout','/api/register-organizer','/api/register-player','/api/app-state','/api/end-session','/api/cloud-records','/api/live-state','/api/live-theme'].includes(url.pathname)
  );
  if (isPrivilegedMutation && !sameOriginRequest(req)) {
    return sendJson(res, 403, {ok:false,error:'Cross-origin request blocked.'});
  }

  if (url.pathname.startsWith('/api/panel/') && !hasRoleSession(req, 'panel')) {
    return sendJson(res, 401, {ok:false,error:'Panel Administrator login required.'});
  }
  const isOrganizerDashboardApi = url.pathname === '/api/organizer-dashboard'
    || url.pathname.startsWith('/api/organizer-dashboard/')
    || url.pathname === '/api/organizer-settings';
  if (isOrganizerDashboardApi && !hasRoleSession(req, 'organizer')) {
    return sendJson(res, 401, {ok:false,error:'Organizer login required.'});
  }

  if (url.pathname === '/api/auth-status' && req.method === 'GET') {
    const requestedRole = String(req.headers['x-ppm-auth-role'] || '').trim().toLowerCase();
    const auth = requestedRole === 'panel' || requestedRole === 'organizer'
      ? getAuthSession(req, requestedRole)
      : null;
    return sendJson(res, 200, {
      ok:true,
      configured:authIsConfigured(),
      panelConfigured:panelIsConfigured(),
      authenticated:!!auth,
      role:auth?.role || null,
      username:auth?.username || null,
      displayName:auth?.displayName || null,
      organizerId:auth?.organizerId || null,
      organizerSlug:auth?.role === 'organizer' ? String(accountById(auth.organizerId)?.slug || '') : null,
      organizerLogo:auth?.role === 'organizer' ? organizerLogoFor(accountById(auth.organizerId)) : null
    });
  }

  if (url.pathname === '/api/organizers/public' && req.method === 'GET') {
    // This endpoint intentionally exposes only what the public sign-in picker needs.
    // Never include password hashes, login timestamps, or admin-only account metadata.
    const organizers = organizerAccounts
      .filter(account => account && account.active === true && effectiveApprovalStatus(account) === 'approved' && account.username)
      .map(account => ({
        id: String(account.id),
        slug: String(account.slug || ''),
        username: String(account.username),
        displayName: String(account.displayName || account.username),
        profileImage: organizerLogoFor(account),
        active: account.active === true,
        approvalStatus: effectiveApprovalStatus(account),
        adminApproved: account.adminApproved === true
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, {sensitivity:'base'}));
    const panelAccount = panelIsConfigured()
      ? {username:PANEL_USERNAME,displayName:'Panel Administrator',profileImage:null}
      : null;
    return sendJson(res, 200, {ok:true,organizers,panelAccount});
  }

  if (url.pathname === '/api/login' && req.method === 'POST') {
    const ip = requestClientIp(req);
    const burst = rateLimitRecord(`login-burst:${ip}`, 30, 60 * 1000, true);
    if (!burst.allowed) return sendRateLimited(res, burst.retryAfter, 'Too many sign-in requests. Please wait before trying again.');
    if (!SESSION_SECRET || (!panelIsConfigured() && !organizerAccounts.some(account => account.active === true && effectiveApprovalStatus(account) === 'approved'))) {
      return sendJson(res, 503, {ok:false,error:'Login is not configured yet. Configure PANEL_USERNAME, PANEL_PASSWORD, SESSION_SECRET, or register an organizer after setup.'});
    }
    // Failed attempts are counted per username/IP and per IP to slow brute-force attacks.
    try {
      const body = await readBody(req, 16 * 1024);
      const username = String(body?.username || '').trim().slice(0, 80);
      const password = String(body?.password || '');
      const identityRateKey = `login-failed:${ip}:${username.toLowerCase()}`;
      const ipFailureRateKey = `login-failed-ip:${ip}`;
      const identityStatus = rateLimitRecord(identityRateKey, 5, 15 * 60 * 1000, false);
      const ipFailureStatus = rateLimitRecord(ipFailureRateKey, 20, 15 * 60 * 1000, false);
      if (identityStatus.count >= 5 || ipFailureStatus.count >= 20) {
        return sendRateLimited(res, Math.max(identityStatus.retryAfter, ipFailureStatus.retryAfter), 'Too many failed sign-in attempts. Please wait 15 minutes before trying again.');
      }
      let role = null;
      let account = null;
      const panelIdentifierMatches = panelIsConfigured() && String(username).toLocaleLowerCase() === String(PANEL_USERNAME).toLocaleLowerCase();
      if (panelIdentifierMatches && safeEqual(username, PANEL_USERNAME) && safeEqual(password, PANEL_PASSWORD)) {
        role = 'panel';
      } else {
        account = accountByLoginIdentifier(username);
        if (account && account.active === true && effectiveApprovalStatus(account) === 'approved' && verifyPassword(password, account.passwordHash)) role = 'organizer';
      }
      if (!role) {
        const identityFailure = rateLimitRecord(identityRateKey, 5, 15 * 60 * 1000, true);
        const ipFailure = rateLimitRecord(ipFailureRateKey, 20, 15 * 60 * 1000, true);
        if (identityFailure.count >= 5 || ipFailure.count >= 20) {
          return sendRateLimited(res, Math.max(identityFailure.retryAfter, ipFailure.retryAfter), 'Too many failed sign-in attempts. Please wait before trying again.');
        }
        const identifierExists = panelIdentifierMatches || !!account;
        return sendJson(res, 401, identifierExists
          ? {ok:false,error:'Incorrect password. Please try again.',code:'INVALID_CREDENTIALS'}
          : {ok:false,error:'Enter a correct username or select your club on list.',code:'USERNAME_NOT_FOUND'});
      }
      clearRateLimit(identityRateKey);
      if (role === 'organizer') {
        account.lastLoginAt = new Date().toISOString();
        if (!account.passwordEncrypted) account.passwordEncrypted = encryptOrganizerPassword(password);
        await saveStoredBatch([{key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}]);
      }
      const authUsername = role === 'panel' ? PANEL_USERNAME : account.username;
      const authId = role === 'organizer' ? account.id : null;
      const legacyPanelToken = !getCookieValue(req, PANEL_AUTH_COOKIE) && getAuthSession(req, 'panel')?.role === 'panel'
        ? getCookieValue(req, AUTH_COOKIE)
        : '';
      const sessionCookies = [];
      if (role === 'organizer' && legacyPanelToken) {
        // Promote a pre-update Panel session before replacing the old shared
        // cookie with the new Organizer session.
        sessionCookies.push(`${PANEL_AUTH_COOKIE}=${legacyPanelToken}; ${cookieOptions(req, SESSION_MAX_AGE_SECONDS)}`);
      }
      if (role === 'panel' && legacyPanelToken) {
        // The shared cookie currently contains the legacy Panel session, not
        // an Organizer session, so retire it after issuing the role cookie.
        sessionCookies.push(`${AUTH_COOKIE}=; ${cookieOptions(req, 0)}`);
      }
      const sessionCookieName = role === 'panel' ? PANEL_AUTH_COOKIE : AUTH_COOKIE;
      const sessionToken = makeSessionToken(authUsername,role,authId);
      sessionCookies.push(`${sessionCookieName}=${sessionToken}; ${cookieOptions(req, SESSION_MAX_AGE_SECONDS)}`);
      res.writeHead(200, {
        'Content-Type':'application/json; charset=utf-8',
        'Cache-Control':'no-store',
        'Set-Cookie':sessionCookies,
        'X-Content-Type-Options':'nosniff'
      });
      return res.end(JSON.stringify({ok:true,role,username:authUsername,displayName:role === 'organizer' ? (account.displayName || account.username) : null,organizerId:authId,expiresIn:SESSION_MAX_AGE_SECONDS}));
    } catch (err) {
      const statusCode = err.statusCode || 503;
      const errorText = err.statusCode === 413
        ? 'Login request is too large.'
        : err.statusCode === 400
          ? 'Invalid login request. Please check the submitted fields and try again.'
          : 'The login service could not access account storage. Please try again shortly.';
      if (!err.statusCode) console.error('Unable to complete login request:', err.message);
      return sendJson(res, statusCode, {ok:false,error:errorText});
    }
  }

  if (url.pathname === '/api/register-organizer' && req.method === 'POST') {
    const registrationLimit = rateLimitRecord(`organizer-application:${requestClientIp(req)}`, 5, 60 * 60 * 1000, true);
    if (!registrationLimit.allowed) return sendRateLimited(res, registrationLimit.retryAfter, 'Too many organizer applications from this network. Please try again later.');
    if (!SESSION_SECRET) return sendJson(res, 503, {ok:false,error:'Organizer registration is not configured. Set SESSION_SECRET on the server and redeploy.'});
    // Logos are compressed in the browser; cap the request to limit abuse.
    try {
      const body = await readBody(req, 4 * 1024 * 1024);
      const username = String(body?.username || '').trim();
      const displayName = String(body?.displayName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const duprId = String(body?.duprId || '').trim().replace(/^DUPR\s*:\s*/i, '').replace(/\s+/g, '').toUpperCase().slice(0, 40);
      const password = String(body?.password || '');
      if (!/^[A-Z0-9]{6}$/.test(duprId)) return sendJson(res, 400, {ok:false,error:'DUPR ID is required and must contain exactly 6 letters or numbers.'});
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,39}$/.test(username)) return sendJson(res, 400, {ok:false,error:'Username must be 3–40 characters and use letters, numbers, dot, underscore, or hyphen.'});
      if (password.length < 8 || password.length > 200) return sendJson(res, 400, {ok:false,error:'Password must be at least 8 characters long.'});
      if (!displayName) return sendJson(res, 400, {ok:false,error:'Enter the organizer or venue name.'});
      if (username.toLocaleLowerCase() === PANEL_USERNAME.toLocaleLowerCase() || (AUTH_USERNAME && username.toLocaleLowerCase() === AUTH_USERNAME.toLocaleLowerCase()) || accountByUsername(username)) {
        return sendJson(res, 409, {ok:false,error:'That username is already in use.'});
      }
      const profileImage = String(body?.profileImage || '').trim();
      if (profileImage && (profileImage.length > 12_000_000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(profileImage))) {
        return sendJson(res, 400, {ok:false,error:'Please choose a valid PNG, JPG, or WebP logo. Large logos are compressed automatically before saving.'});
      }
      const account = makeOrganizerRecord(username,password,displayName,'self-registration');
      account.slug = uniqueOrganizerSlug(displayName, username, account.id);
      account.profileImage = profileImage || null;
      account.duprId = duprId;
      account.active = false;
      account.approvalStatus = 'pending';
      account.adminApproved = false;
      account.approvedAt = null;
      account.approvalConfirmedBy = null;
      account.applicationSubmittedAt = new Date().toISOString();
      organizerAccounts.push(account);
      await saveStoredBatch([{key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts},{key:'club-id-sequence',filePath:CLUB_ID_SEQUENCE_FILE,value:clubIdSequenceRecord()}]);
      return sendJson(res, 201, {
        ok:true,
        status:'pending',
        message:'Your organizer application has been submitted and is awaiting review. You can sign in after Pickle Point Match approves your account.',
        username:account.username,
        organizerId:account.id
      });
    } catch (err) {
      const statusCode = err.statusCode || 503;
      const errorText = err.statusCode === 413
        ? 'This registration request is still too large. Refresh the page so logo compression can update, then try again.'
        : err.statusCode === 400
          ? 'Invalid registration request. Please check the required fields.'
          : 'Unable to save the organizer account. Check the database connection and try again.';
      if (!err.statusCode) console.error('Unable to register organizer:', err.message);
      return sendJson(res, statusCode, {ok:false,error:errorText});
    }
  }

  if (url.pathname === '/api/panel/registered-players' && req.method === 'GET') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    try {
      // Read the canonical CSV payload when available so the modal reflects the durable
      // player store, not the small example CSV shipped with the project files.
      const savedPlayers = await loadRegisteredPlayersCsv();
      const players = Array.isArray(savedPlayers)
        ? savedPlayers
        : (Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : []);
      if (url.searchParams.get('summary') === '1') {
        return sendJson(res, 200, {ok:true,count:players.length,updatedAt:sharedCloudUpdatedAt});
      }
      return sendJson(res, 200, {ok:true,count:players.length,players,updatedAt:sharedCloudUpdatedAt});
    } catch (err) {
      console.error('Unable to load registered players for panel:', err.message);
      return sendJson(res, 500, {ok:false,error:'Unable to load registered players from storage.'});
    }
  }
  if (url.pathname === '/api/panel/registered-players.csv' && req.method === 'GET') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    try {
      const savedPlayers = await loadRegisteredPlayersCsv();
      const players = Array.isArray(savedPlayers)
        ? savedPlayers
        : (Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : []);
      const csv = `\uFEFF${serializeRegisteredPlayersCsv(players)}`;
      const filename = `registered-players-${new Date().toISOString().slice(0,10)}.csv`;
      res.writeHead(200, {
        'Content-Type':'text/csv; charset=utf-8',
        'Content-Disposition':`attachment; filename="${filename}"`,
        'Content-Length':Buffer.byteLength(csv,'utf8'),
        'Cache-Control':'private, no-store, max-age=0',
        'X-Content-Type-Options':'nosniff'
      });
      return res.end(csv);
    } catch (err) {
      console.error('Unable to export registered players CSV:', err.message);
      return sendJson(res, 500, {ok:false,error:'Unable to export registered players. Please check the database connection and try again.'});
    }
  }

  if (url.pathname === '/api/panel/registered-players.csv' && req.method === 'POST') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    try {
      const body = await readBody(req, 8 * 1024 * 1024);
      const csvText = typeof body?.csv === 'string' ? body.csv : '';
      const incomingPlayers = parseRegisteredPlayersCsv(csvText);
      if (!Array.isArray(incomingPlayers)) {
        return sendJson(res, 400, {ok:false,error:'This is not a valid Registered Player Cloud CSV. Please use the downloaded player CSV template.'});
      }
      if (!incomingPlayers.length) {
        return sendJson(res, 400, {ok:false,error:'No player rows with a valid name were found in this CSV.'});
      }

      return await withRegisteredPlayerCommitLock(async () => {
        const savedPlayers = await loadRegisteredPlayersCsv();
        const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
        const currentPlayers = Array.isArray(savedPlayers)
          ? savedPlayers
          : (Array.isArray(currentRecords.players) ? currentRecords.players : []);
        const profileMerge = mergeSessionImportPlayerProfiles(currentPlayers,incomingPlayers,{ppmIdOnly:true});
        const mergedPlayers = profileMerge.players;
        const hasProfileChanges = profileMerge.importedCount > 0 || profileMerge.updatedCount > 0;

        if (hasProfileChanges) {
          const previousCloudRecords = sharedCloudRecords;
          const previousCloudRevision = sharedCloudRevision;
          const previousCloudUpdatedAt = sharedCloudUpdatedAt;
          const previousCloudClientId = sharedCloudClientId;
          sharedCloudRecords = {
            ...currentRecords,
            players:mergedPlayers,
            logs:Array.isArray(currentRecords.logs) ? currentRecords.logs : [],
            sessions:Array.isArray(currentRecords.sessions) ? currentRecords.sessions : []
          };
          sharedCloudRevision += 1;
          sharedCloudUpdatedAt = new Date().toISOString();
          sharedCloudClientId = 'panel-player-csv-import';
          try {
            await persistSharedCloudRecords();
          } catch (error) {
            sharedCloudRecords = previousCloudRecords;
            sharedCloudRevision = previousCloudRevision;
            sharedCloudUpdatedAt = previousCloudUpdatedAt;
            sharedCloudClientId = previousCloudClientId;
            throw error;
          }
          broadcastNamedEvent('cloud-records',{
            revision:sharedCloudRevision,
            updatedAt:sharedCloudUpdatedAt,
            clientId:sharedCloudClientId,
            records:sharedCloudRecords
          });
        }
        return sendJson(res,200,{
          ok:true,
          importedCount:profileMerge.importedCount,
          updatedCount:profileMerge.updatedCount,
          duplicateCount:profileMerge.duplicateCount,
          ppmIdMatchedCount:profileMerge.ppmIdMatchedCount,
          cloudIdMatchedCount:profileMerge.cloudIdMatchedCount,
          invalidCount:profileMerge.invalidCount,
          duplicates:[],
          count:mergedPlayers.length,
          updatedAt:sharedCloudUpdatedAt
        });
      });
    } catch (err) {
      const statusCode = err.statusCode || 500;
      if (statusCode >= 500) console.error('Unable to import registered players CSV:', err.message);
      return sendJson(res, statusCode, {
        ok:false,
        error:statusCode === 413
          ? 'The CSV file is too large. Please upload a file smaller than 8 MB.'
          : (statusCode === 400 ? 'The CSV upload could not be read. Please check the file and try again.' : 'Unable to import registered players. Please check the database connection and try again.')
      });
    }
  }

  if (url.pathname === '/api/panel/organizers' && req.method === 'GET') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    return sendJson(res, 200, {ok:true,organizers:organizerAccounts.map(organizerPanelRecord)});
  }
  if (url.pathname === '/api/panel/organizers' && req.method === 'POST') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    try {
      const body = await readBody(req, 16 * 1024);
      const username = String(body?.username || '').trim();
      const displayName = String(body?.displayName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const password = String(body?.password || '');
      if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,39}$/.test(username)) return sendJson(res, 400, {ok:false,error:'Username must be 3–40 characters and use letters, numbers, dot, underscore, or hyphen.'});
      if (password.length < 8 || password.length > 200) return sendJson(res, 400, {ok:false,error:'Password must be at least 8 characters long.'});
      if (!displayName) return sendJson(res, 400, {ok:false,error:'Enter an organizer or venue name.'});
      if (username.toLocaleLowerCase() === PANEL_USERNAME.toLocaleLowerCase() || accountByUsername(username)) return sendJson(res, 409, {ok:false,error:'That username is already in use.'});
      const account = makeOrganizerRecord(username,password,displayName,'panel');
      account.slug = uniqueOrganizerSlug(displayName, username, account.id);
      organizerAccounts.push(account);
      await saveStoredBatch([{key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts},{key:'club-id-sequence',filePath:CLUB_ID_SEQUENCE_FILE,value:clubIdSequenceRecord()}]);
      return sendJson(res, 201, {ok:true,organizer:organizerPanelRecord(account)});
    } catch (err) { return sendJson(res, err.statusCode || 400, {ok:false,error:err.statusCode === 413 ? 'Payload too large' : 'Unable to create organizer account.'}); }
  }
  const organizerAdminMatch = url.pathname.match(/^\/api\/panel\/organizers\/([a-f0-9-]{20,})$/i);
  if (organizerAdminMatch && req.method === 'PATCH') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    try {
      const body = await readBody(req, 4 * 1024 * 1024);
      const account = organizerAccounts.find(item => item.id === organizerAdminMatch[1]);
      if (!account) return sendJson(res, 404, {ok:false,error:'Organizer account not found.'});
      const requestedApprovalStatus = body.approvalStatus !== undefined
        ? String(body.approvalStatus || '').trim().toLowerCase()
        : effectiveApprovalStatus(account);
      if (body.active === true && requestedApprovalStatus !== 'approved') {
        return sendJson(res, 400, {ok:false,error:'Confirm and approve this organizer application before activating the account.'});
      }
      if (body.displayName !== undefined) {
        const displayName = String(body.displayName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
        if (!displayName) return sendJson(res, 400, {ok:false,error:'Display name cannot be blank.'});
        account.displayName = displayName;
      }
      if (body.username !== undefined) {
        const username = String(body.username || '').trim();
        if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,39}$/.test(username)) return sendJson(res, 400, {ok:false,error:'Username must be 3–40 characters and use letters, numbers, dot, underscore, or hyphen.'});
        const collision = accountByUsername(username);
        if (username.toLocaleLowerCase() === PANEL_USERNAME.toLocaleLowerCase() || (AUTH_USERNAME && username.toLocaleLowerCase() === AUTH_USERNAME.toLocaleLowerCase()) || (collision && collision.id !== account.id)) {
          return sendJson(res, 409, {ok:false,error:'That username is already in use.'});
        }
        account.username = username;
      }
      if (body.duprId !== undefined || body.personalDuprId !== undefined || body.dupr_id !== undefined) {
        const duprId = normalizeOrganizerDuprId(body.duprId ?? body.personalDuprId ?? body.dupr_id);
        if (duprId && !/^[A-Z0-9_-]{1,40}$/.test(duprId)) return sendJson(res, 400, {ok:false,error:'DUPR ID must use letters, numbers, hyphens, or underscores (up to 40 characters), or be left blank.'});
        account.duprId = duprId || null;
        delete account.personalDuprId;
        delete account.duprID;
        delete account.dupr_id;
      }
      if (body.duprOrganizerId !== undefined) {
        const duprOrganizerId = String(body.duprOrganizerId || '').trim();
        if (duprOrganizerId.length > 100) return sendJson(res, 400, {ok:false,error:'DUPR Organizer ID must be 100 characters or fewer.'});
        account.duprOrganizerId = duprOrganizerId || null;
      }
      if (body.approvalStatus !== undefined) {
        const approvalStatus = String(body.approvalStatus || '').trim().toLowerCase();
        if (!['approved','rejected'].includes(approvalStatus)) {
          return sendJson(res, 400, {ok:false,error:'Approval status must be approved or rejected.'});
        }
        account.approvalStatus = approvalStatus;
        account.active = approvalStatus === 'approved';
        account.adminApproved = approvalStatus === 'approved';
        if (approvalStatus === 'approved') {
          account.approvedAt = new Date().toISOString();
          account.approvalConfirmedAt = account.approvedAt;
          account.approvalConfirmedBy = PANEL_USERNAME;
          account.rejectedAt = null;
        } else {
          account.rejectedAt = new Date().toISOString();
          account.approvalConfirmedAt = null;
          account.approvalConfirmedBy = null;
        }
      }
      if (body.active !== undefined) {
        if (body.active === true && effectiveApprovalStatus(account) !== 'approved') {
          return sendJson(res, 400, {ok:false,error:'This organizer is still awaiting administrator confirmation. Use Confirm organizer first.'});
        }
        account.active = !!body.active;
      }
      if (body.password !== undefined && String(body.password)) {
        const password = String(body.password);
        if (password.length < 8 || password.length > 200) return sendJson(res, 400, {ok:false,error:'Password must be 8–200 characters long.'});
        account.passwordHash = hashPassword(password);
        account.passwordEncrypted = encryptOrganizerPassword(password);
      }
      if (body.profileImage !== undefined) {
        const profileImage = String(body.profileImage || '').trim();
        if (profileImage && (profileImage.length > 2500000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(profileImage))) {
          return sendJson(res, 400, {ok:false,error:'Profile photo must be a valid image under 2 MB after processing.'});
        }
        account.profileImage = profileImage || null;
      }
      await saveStoredBatch([{key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}]);
      return sendJson(res, 200, {ok:true,organizer:organizerPanelRecord(account)});
    } catch (err) { return sendJson(res, err.statusCode || 400, {ok:false,error:err.statusCode === 413 ? 'Payload too large' : 'Unable to update organizer account.'}); }
  }
  if (organizerAdminMatch && req.method === 'DELETE') {
    if (!isPanelAuthenticated(req)) return sendJson(res, 401, {ok:false,error:'Panel administrator login required.'});
    const index = organizerAccounts.findIndex(item => item.id === organizerAdminMatch[1]);
    if (index < 0) return sendJson(res, 404, {ok:false,error:'Organizer account not found.'});
    const [account] = organizerAccounts.splice(index,1);
    await saveStoredBatch([{key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}]);
    organizerAppStates.delete(account.id);
    organizerLiveStates.delete(account.id);
    await deleteStoredKey(`app-state:${account.id}`,organizerDataPath('app-state',account.id));
    await deleteStoredKey(`live-state:${account.id}`,organizerDataPath('live-state',account.id));
    return sendJson(res, 200, {ok:true,deletedId:account.id});
  }

  if (url.pathname === '/api/logout' && req.method === 'POST') {
    const requestedRole = String(req.headers['x-ppm-auth-role'] || '').trim().toLowerCase();
    const cookieName = requestedRole === 'panel' ? PANEL_AUTH_COOKIE : AUTH_COOKIE;
    const expiredCookie = `${cookieName}=; ${cookieOptions(req, 0)}`;
    const clearCookies = [expiredCookie];
    // A previous release stored Panel sessions in the organizer cookie. Clear
    // that legacy cookie only when it still contains a valid Panel session,
    // never when it belongs to an Organizer tab.
    if (requestedRole === 'panel' && !getCookieValue(req, PANEL_AUTH_COOKIE) && getAuthSession(req, 'panel')?.role === 'panel') {
      clearCookies.push(`${AUTH_COOKIE}=; ${cookieOptions(req, 0)}`);
    }
    res.writeHead(200, {
      'Content-Type':'application/json; charset=utf-8',
      'Cache-Control':'no-store',
      'Set-Cookie':clearCookies,
      'X-Content-Type-Options':'nosniff'
    });
    return res.end(JSON.stringify({ok:true}));
  }

  // Organizer data mutations require a valid signed HttpOnly organizer cookie.
  // Public player registration is handled separately.
  if (req.method === 'POST' && ['/api/app-state','/api/end-session','/api/cloud-records','/api/live-state'].includes(url.pathname) && !hasRoleSession(req, 'organizer')) {
    return sendJson(res, 401, {ok:false,error:'Organizer login required.'});
  }
  if (req.method === 'POST' && url.pathname === '/api/live-theme' && !isAuthenticated(req)) {
    return sendJson(res, 401, {ok:false,error:'Organizer login required.'});
  }

  // SEO endpoints: generate absolute URLs from the public host that requested them,
  // so the same build works on Render's onrender.com address or a custom domain.
  if ((req.method === 'GET' || req.method === 'HEAD') && (url.pathname === '/robots.txt' || url.pathname === '/sitemap.xml')) {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    if (!/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost)) return sendJson(res, 400, {ok:false,error:'Invalid host'});
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
    const origin = `${isLocal ? 'http' : 'https'}://${rawHost}`;
    let body;
    let contentType;
    if (url.pathname === '/robots.txt') {
      body = `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /registration\nSitemap: ${origin}/sitemap.xml\n`;
      contentType = 'text/plain; charset=utf-8';
    } else {
      const pages = ['/', '/live'];
      const xmlEscape = value => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
      body = `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        pages.map(page => `  <url><loc>${xmlEscape(origin + page)}</loc></url>`).join('\n') +
        `\n</urlset>\n`;
      contentType = 'application/xml; charset=utf-8';
    }
    res.writeHead(200, {'Content-Type':contentType,'Content-Length':Buffer.byteLength(body),'Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff'});
    return req.method === 'HEAD' ? res.end() : res.end(body);
  }
  if (url.pathname === '/api/health' && req.method === 'GET') return sendJson(res, 200, {
    ok:true,
    service:'Pickle Point Match Live View',
    build:APP_BUILD_VERSION,
    capabilities:{sessionImport:true,legacyBackupMergeImport:true},
    sessionImportEndpoint:SESSION_IMPORT_API_PATH,
    legacyBackupMergeCommand:'npm run import:legacy-data',
    storage:dbPool ? 'postgresql' : 'json-file'
  });
  if (url.pathname === '/api/live-theme' && req.method === 'GET') return sendJson(res, 200, {ok:true,theme:liveTheme});

  // List the organizer's currently active queue sessions. The server enforces
  // the same two-session limit during writes, so simultaneous devices cannot
  // create a third session by racing the start screen.
  if (url.pathname === '/api/active-sessions' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
    const sessions = activeOrganizerAppSessions(auth.organizerId).map(entry => {
      const state = entry.state || {};
      return {
        sessionId:getSessionId(state),
        sessionName:String(state.sessionName || 'Live Queue'),
        updatedAt:entry.updatedAt || null,
        playerCount:Array.isArray(state.queue) ? state.queue.length : 0,
        courtCount:Array.isArray(state.courts) ? state.courts.filter(court => !court?.waitingOnly).length : 0,
        matchCount:Array.isArray(state.logs) ? state.logs.length : 0
      };
    });
    return sendJson(res,200,{ok:true,maxSessions:MAX_ACTIVE_LIVE_SESSIONS,activeCount:sessions.length,sessions});
  }

  // Organizer app state is available to the signed-in organizer or through a
  // valid organizer-scoped registration link; generic public reads are blocked.
  if (url.pathname === '/api/app-state' && req.method === 'GET') {
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    const auth = getAuthSession(req);
    // Scoped public registration links receive only the fields needed for
    // duplicate-checking and live-session validation. Full queue state is private.
    const organizerId = requestedScope
      ? (accountByPublicIdentifier(requestedScope)?.id || null)
      : (hasRoleSession(req, 'organizer') ? auth?.organizerId : null);
    if (requestedScope && !organizerId) return sendJson(res,404,{ok:false,error:'Organizer account was not found or is inactive.'});
    if (!organizerId) return sendJson(res,401,{ok:false,error:'An organizer-specific registration link or organizer login is required.'});
    const requestedSessionId = String(url.searchParams.get('session') || '').trim();
    const entry = getOrganizerAppEntry(organizerId,requestedSessionId);
    const organizerAccount = accountById(organizerId);
    const state = requestedScope ? publicRegistrationAppState(entry.state) : entry.state;
    return sendJson(res, 200, {ok:true,revision:entry.revision,state,updatedAt:entry.updatedAt,clientId:entry.clientId||null,organizerId,organizerSlug:String(organizerAccount?.slug || ''),organizerLogo:organizerLogoFor(organizerAccount)});
  }
  if (url.pathname === '/api/app-state' && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer') return sendJson(res, 401, {ok:false,error:'Organizer login required.'});
      const organizerId = auth.organizerId;
      const body = await readBody(req, 8 * 1024 * 1024);
      const incoming = body && body.state;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) ||
          !Array.isArray(incoming.players) || !Array.isArray(incoming.left) ||
          !Array.isArray(incoming.queue) || !Array.isArray(incoming.courts) || !Array.isArray(incoming.logs)) {
        return sendJson(res, 400, {ok:false,error:'Invalid shared application state'});
      }
      const requestedSessionId = String(url.searchParams.get('session') || body.sessionId || getSessionId(incoming) || '').trim().slice(0,160);
      if (!requestedSessionId) return sendJson(res,400,{ok:false,error:'A session ID is required to save this live queue.'});
      if (getSessionId(incoming) && getSessionId(incoming) !== requestedSessionId) {
        return sendJson(res,409,{ok:false,conflict:true,staleSession:true,error:'This update belongs to a different live session.'});
      }
      return await withOrganizerAppStateWriteLock(organizerId, async () => {
        const currentEntry = getOrganizerAppEntry(organizerId,requestedSessionId);
        if (body.onlyIfEmpty && currentEntry.state) {
          return sendJson(res, 200, {ok:true,accepted:false,unchanged:true,revision:currentEntry.revision,state:currentEntry.state,updatedAt:currentEntry.updatedAt});
        }
        let snapshot = withoutOpgFields(JSON.parse(JSON.stringify(incoming)));
        snapshot.sessionId = requestedSessionId;
        const isNewActiveSession = snapshot.sessionActive === true && !isEndedSessionState(snapshot) && currentEntry.state?.sessionActive !== true;
        if (isNewActiveSession && activeOrganizerAppSessions(organizerId).length >= MAX_ACTIVE_LIVE_SESSIONS) {
          return sendJson(res,409,{ok:false,sessionLimit:true,maxSessions:MAX_ACTIVE_LIVE_SESSIONS,error:'Only 2 live sessions can be active at the same time. End one session before creating another.'});
        }
        if (isStaleSessionWrite(currentEntry, snapshot, body)) {
          return sendJson(res, 409, {ok:false,conflict:true,staleSession:true,error:'This update belongs to an older session',revision:currentEntry.revision,state:currentEntry.state,updatedAt:currentEntry.updatedAt,clientId:currentEntry.clientId||null});
        }
        const startsFreshSessionAfterEnd = isEndedSessionState(currentEntry.state) &&
          snapshot.sessionActive === true && !!getSessionId(snapshot) &&
          getSessionId(snapshot) !== getSessionId(currentEntry.state);
        // A registration QR writes directly to the organizer queue. If an older
        // queue autosave arrives after that commit, merge the registration into
        // the stale snapshot instead of returning a conflict that older clients
        // may retry by overwriting the new player.
        let registrationSnapshotProtected = false;
        if (!body.onlyIfEmpty && !startsFreshSessionAfterEnd) {
          if (currentEntry.clientId === 'registration-page' || currentEntry.clientId === 'registration-page-merge') {
            const immediateMerge = mergeRegisteredQueuePlayersIntoSnapshot(snapshot, currentEntry.state);
            if (immediateMerge) {
              snapshot = immediateMerge;
              registrationSnapshotProtected = true;
            }
          }
          if (!registrationSnapshotProtected && Number.isFinite(Number(body.baseRevision)) && Number(body.baseRevision) !== currentEntry.revision) {
            const mergedSnapshot = mergeRegisteredQueuePlayersIntoSnapshot(snapshot, currentEntry.state);
            if (mergedSnapshot) {
              snapshot = mergedSnapshot;
              registrationSnapshotProtected = true;
            } else {
              return sendJson(res, 409, {ok:false,conflict:true,error:'Queue state changed on another device',revision:currentEntry.revision,state:currentEntry.state,updatedAt:currentEntry.updatedAt,clientId:currentEntry.clientId||null});
            }
          }
        }
        // Attendance is cumulative for the whole open-play session, not only
        // the players who remain in the queue. Persist it before terminal cleanup.
        const attendanceSessionId = getSessionId(snapshot);
        if (attendanceSessionId) {
          const attendance = getOrganizerAttendance(organizerId);
          const bucket = getAttendanceBucket(attendance, attendanceSessionId, []);
          const rosterToMerge = [];
          const previousState = currentEntry.state;
          if (getSessionId(previousState) === attendanceSessionId &&
              previousState?.sessionActive === true && !isEndedSessionState(previousState)) {
            rosterToMerge.push(...appStateAttendanceRoster(previousState));
          }
          if (snapshot.sessionActive === true || isEndedSessionState(snapshot)) {
            rosterToMerge.push(...appStateAttendanceRoster(snapshot));
          }
          if (mergeAttendanceRoster(bucket, rosterToMerge)) await saveOrganizerAttendance(organizerId, attendance);
        }

        // A terminal End Session write is authoritative for this session only.
        if (isEndedSessionState(snapshot)) {
          snapshot.players = [];
          snapshot.left = [];
          snapshot.queue = [];
          snapshot.lockedPartners = [];
          snapshot.tournamentResults = null;
          snapshot.courts = [];
          snapshot.logs = [];
          snapshot.nextPlayer = 1;
          snapshot.nextCourt = 1;
          snapshot.nextWaitingCourt = 1;
          snapshot.nextLog = 1;
          snapshot.sessionMetrics = {cloudCheckins:0,newRegistered:0};
        }
        let entry = currentEntry;
        if (JSON.stringify(currentEntry.state) !== JSON.stringify(snapshot)) {
          entry = {revision:(Number(currentEntry.revision)||0)+1,updatedAt:new Date().toISOString(),clientId:registrationSnapshotProtected?'registration-page-merge':(String(body.clientId||'').slice(0,100)||null),state:snapshot};
          await saveOrganizerAppState(organizerId,entry,requestedSessionId);
          const savedEntry = getOrganizerAppEntry(organizerId,requestedSessionId);
          if (savedEntry.revision === entry.revision) {
            const sessionTransition = isEndedSessionState(snapshot) || !currentEntry.state;
            if (sessionTransition) {
              const transitionLiveState = makeSessionTransitionLiveSnapshot(snapshot,getOrganizerLiveState(organizerId,requestedSessionId),entry.updatedAt);
              await saveOrganizerLiveState(organizerId,transitionLiveState,requestedSessionId);
              if (getOrganizerAppEntry(organizerId,requestedSessionId).revision === entry.revision &&
                  getOrganizerLiveState(organizerId,requestedSessionId) === transitionLiveState) {
                broadcast(transitionLiveState,organizerId,requestedSessionId);
              }
            }
            broadcastNamedEvent('app-state',{revision:entry.revision,updatedAt:entry.updatedAt,clientId:entry.clientId,state:entry.state,organizerId},organizerId,requestedSessionId);
          }
        }
        return sendJson(res,200,{ok:true,accepted:true,revision:entry.revision,updatedAt:entry.updatedAt,unchanged:JSON.stringify(entry.state)===JSON.stringify(snapshot)});
      });
    } catch (err) { return sendJson(res, err.statusCode || 500, {ok:false,error:err.statusCode===413?'Payload too large':err.message||'Unable to save organizer queue state'}); }
  }

  // End a live session from the server's latest authoritative queue snapshot.
  // This is deliberately separate from Registered Player Cloud archival so a
  // slow/conflicted cloud-record upload cannot prevent the live queue ending.
  if (url.pathname === '/api/end-session' && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      const organizerId = auth?.role === 'organizer' ? String(auth.organizerId || '') : '';
      if (!organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const body = await readBody(req,16 * 1024);
      const requestedSessionId = String(body?.sessionId || '').trim().slice(0,160);
      if (!requestedSessionId) return sendJson(res,400,{ok:false,error:'A live session ID is required to end this session.'});
      const requestedEnd = body?.endedAt ? new Date(String(body.endedAt)) : new Date();
      if (!Number.isFinite(requestedEnd.getTime())) return sendJson(res,400,{ok:false,error:'Invalid session end time.'});
      const endedAt = requestedEnd.toISOString();

      return await withOrganizerAppStateWriteLock(organizerId, async () => {
        const currentEntry = getOrganizerAppEntry(organizerId,requestedSessionId);
        const currentState = currentEntry?.state;
        const currentSessionId = getSessionId(currentState);

        // Make retries idempotent. A second device may already have ended the
        // same session and received the server event before this request lands.
        if (isEndedSessionState(currentState) && currentSessionId === requestedSessionId) {
          return sendJson(res,200,{ok:true,accepted:true,alreadyEnded:true,revision:currentEntry.revision,updatedAt:currentEntry.updatedAt,state:currentState,clientId:currentEntry.clientId || 'end-session'});
        }

        // Never let a delayed End Session click close a different/newer live
        // session that was started on another device.
        if (!currentState || currentState.sessionActive !== true || (currentSessionId && currentSessionId !== requestedSessionId)) {
          return sendJson(res,409,{ok:false,conflict:true,error:'The live session changed on another device. Refresh Queueing and check the current session.',revision:currentEntry.revision || 0,updatedAt:currentEntry.updatedAt || null,state:currentState || null,clientId:currentEntry.clientId || null});
        }

        // Commit the completed session to the same server-side records that
        // /api/organizer-dashboard reads. This closes the race where the live
        // queue ended successfully but the browser's separate cloud upload was
        // still pending or had conflicted with another device.
        const archivedSession = await archiveCompletedOrganizerSession(organizerId,currentState,endedAt);

        const terminalState = withoutOpgFields(JSON.parse(JSON.stringify(currentState)));
        terminalState.completedSessionArchive = {
          sessionName:archivedSession.sessionName,
          startedAt:archivedSession.startedAt,
          endedAt:archivedSession.endedAt,
          duprMatch:archivedSession.duprMatch,
          duprLocation:archivedSession.duprLocation,
          duprLocationCoordinates:archivedSession.duprLocationCoordinates,
          playerCount:archivedSession.playerCount,
          matchCount:archivedSession.matchCount
        };
        terminalState.sessionId = requestedSessionId;
        terminalState.players = [];
        terminalState.left = [];
        terminalState.queue = [];
        terminalState.lockedPartners = [];
        terminalState.tournamentResults = null;
        terminalState.courts = [];
        terminalState.logs = [];
        terminalState.nextPlayer = 1;
        terminalState.nextCourt = 1;
        terminalState.nextWaitingCourt = 1;
        terminalState.nextLog = 1;
        terminalState.sessionMetrics = {cloudCheckins:0,newRegistered:0};
        terminalState.sessionActive = false;
        terminalState.sessionEndedAt = endedAt;
        terminalState.eventRules = {target:11,winBy:1,type:'Doubles'};
        terminalState.sessionName = 'Open Play — Oct 6, 2026';
        terminalState.duprMatch = false;
        terminalState.duprLocation = '';
        terminalState.duprLocationCoordinates = null;
        terminalState.duprLabelsEnabled = true;
        terminalState.recordScores = false;
        terminalState.matchingMode = 'balanced';
        terminalState.winnersLosersNextGroup = 'winners';

        // Preserve the complete server-known attendee roster before clearing
        // the live arrays. Failure to update the separate attendance mirror is
        // logged but must not leave the live queue stuck in an active state.
        try {
          const attendance = getOrganizerAttendance(organizerId);
          const bucket = getAttendanceBucket(attendance,requestedSessionId,[]);
          if (mergeAttendanceRoster(bucket,appStateAttendanceRoster(currentState))) {
            await saveOrganizerAttendance(organizerId,attendance);
          }
        } catch (attendanceError) {
          console.warn('End Session: attendance archive will need repair:',attendanceError?.message || attendanceError);
        }

        const entry = {
          revision:(Number(currentEntry.revision) || 0) + 1,
          updatedAt:new Date().toISOString(),
          clientId:'end-session',
          state:terminalState
        };
        try {
          await saveOrganizerAppState(organizerId,entry,requestedSessionId);
        } catch (saveError) {
          const restoredStorage = buildOrganizerAppStorageEntry(organizerId,currentEntry,requestedSessionId);
          organizerAppStates.set(organizerId,restoredStorage);
          throw saveError;
        }

        const transitionLiveState = makeSessionTransitionLiveSnapshot(terminalState,getOrganizerLiveState(organizerId,requestedSessionId),entry.updatedAt);
        try {
          await saveOrganizerLiveState(organizerId,transitionLiveState,requestedSessionId);
          broadcast(transitionLiveState,organizerId,requestedSessionId);
        } catch (liveSaveError) {
          console.warn('End Session: Live View snapshot will refresh on its next update:',liveSaveError?.message || liveSaveError);
        }
        if (getOrganizerAppEntry(organizerId,requestedSessionId).revision === entry.revision) {
          broadcastNamedEvent('app-state',{revision:entry.revision,updatedAt:entry.updatedAt,clientId:entry.clientId,state:entry.state,organizerId},organizerId,requestedSessionId);
        }
        return sendJson(res,200,{ok:true,accepted:true,revision:entry.revision,updatedAt:entry.updatedAt,state:terminalState,clientId:entry.clientId});
      });
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.statusCode===413?'Payload too large':err.message || 'Unable to end the live session.'});
    }
  }

  // Registered Player Cloud is stored on the server, not in each browser only.
  if (url.pathname === '/api/cloud-records' && req.method === 'GET') {
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    const auth = getAuthSession(req);
    const organizerId = requestedScope
      ? (accountByPublicIdentifier(requestedScope)?.id || null)
      : (hasRoleSession(req, 'organizer') ? auth?.organizerId : null);
    if (requestedScope && !organizerId) return sendJson(res,404,{ok:false,error:'Organizer account was not found or is inactive.'});
    if (!organizerId) return sendJson(res,401,{ok:false,error:'An organizer-specific registration link or organizer login is required.'});
    const publicScope = !!requestedScope;
    const records = publicScope ? publicCloudRecords(sharedCloudRecords) : sharedCloudRecords;
    return sendJson(res, 200, {ok:true, revision:sharedCloudRevision, records, updatedAt:sharedCloudUpdatedAt});
  }
  // Return one player's DUPR details only after they select that player on a
  // registration page tied to the organizer's currently active DUPR session.
  if (url.pathname === '/api/registration-player-details' && req.method === 'GET') {
    if (!sameOriginBrowserRequest(req)) return sendJson(res,403,{ok:false,error:'Player details are available only from the active registration page.'});
    const detailAttempt = rateLimitRecord(`registration-player-details:${requestClientIp(req)}`, 120, 10 * 60 * 1000, true);
    if (!detailAttempt.allowed) return sendRateLimited(res, detailAttempt.retryAfter, 'Too many player-detail requests. Please wait before trying again.');
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    const organizerId = requestedScope ? (accountByPublicIdentifier(requestedScope)?.id || null) : null;
    if (!organizerId) return sendJson(res,404,{ok:false,error:'Organizer registration link was not found.'});
    const requestedDuprMode = ['1','true','dupr'].includes(String(url.searchParams.get('dupr') || '').trim().toLowerCase());
    const requestedSessionId = String(url.searchParams.get('session') || '').trim();
    const cloudId = String(url.searchParams.get('cloudId') || '').trim();
    if (!requestedDuprMode || !cloudId) return sendJson(res,400,{ok:false,error:'A DUPR session and selected player are required.'});
    if (!canExposeRegistrationDuprDetails(organizerId, requestedSessionId)) {
      return sendJson(res,409,{ok:false,error:'This registration link is not connected to the active DUPR session. Scan the current Register QR code.'});
    }
    const players = Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : [];
    const player = players.find(item => String(item?.cloudId ?? '').trim() === cloudId);
    if (!player) return sendJson(res,404,{ok:false,error:'This player is no longer available in Registered Player Cloud. Refresh and select the player again.'});
    return sendJson(res,200,{ok:true,player:{cloudId:player.cloudId,duprId:registeredCloudDuprId(player),selfRating:registeredCloudSelfRating(player)}});
  }
  if (url.pathname === '/api/organizer-dashboard' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
    const organizerId = auth.organizerId;
    try {
      await recoverEndedOrganizerSessions(organizerId);
    } catch (recoveryError) {
      console.warn('Dashboard: an older ended session could not be recovered automatically:',recoveryError?.message || recoveryError);
    }
    const account = accountById(organizerId);
    const activeOrganizers = organizerAccounts
      .filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved')
      .sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    // Older cloud archives predate organizer scoping. Attribute those legacy
    // archives to the original approved organizer, while all new archives carry
    // an explicit organizerId and remain isolated from other clubs.
    const legacyOwnerId = activeOrganizers[0]?.id || null;
    const allSessions = Array.isArray(sharedCloudRecords?.sessions) ? sharedCloudRecords.sessions : [];
    const sessions = allSessions.filter(session =>
      (String(session?.organizerId || '') === organizerId || (!session?.organizerId && legacyOwnerId === organizerId)) &&
      !isOrganizerSessionDeleted(organizerId,session?.id)
    ).map(session => ({...session}));
    const sessionIds = new Set(sessions.map(session => String(session.id || '')).filter(Boolean));
    const allLogs = Array.isArray(sharedCloudRecords?.logs) ? sharedCloudRecords.logs : [];
    const logs = allLogs.filter(log => {
      const sessionId = String(log?.sessionId || '').trim();
      return !isOrganizerSessionDeleted(organizerId,sessionId) &&
        (String(log?.organizerId || '') === organizerId || (sessionId && sessionIds.has(sessionId)));
    });
    // Group logs once instead of rescanning the full history for every session.
    // Per-session array order remains identical to the original filtered log list.
    const logsBySessionId = new Map();
    for (const log of logs) {
      const sessionId = String(log?.sessionId || '').trim();
      if (!sessionId) continue;
      if (!logsBySessionId.has(sessionId)) logsBySessionId.set(sessionId, []);
      logsBySessionId.get(sessionId).push(log);
    }
    // Preserve Array.find's first-match behavior while avoiding a full search
    // through the archived sessions for each attendance bucket.
    const storedSessionsById = new Map();
    for (const storedSession of (Array.isArray(sharedCloudRecords?.sessions) ? sharedCloudRecords.sessions : [])) {
      const storedId = String(storedSession?.id || '').trim();
      if (storedId && !storedSessionsById.has(storedId)) storedSessionsById.set(storedId, storedSession);
    }
    const appEntry = getOrganizerAppEntry(organizerId);
    const cloudPlayers = await loadRegisteredPlayersCsv();
    const players = Array.isArray(cloudPlayers) ? cloudPlayers : (Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : []);
    const attendance = getOrganizerAttendance(organizerId);
    let attendanceChanged = false;
    let cloudRecordsChanged = false;
    const attendanceBySession = {};
    for (const session of sessions) {
      const id = String(session?.id || '').trim();
      if (!id) continue;
      // Build the complete attendance source from the archived Queue + Left
      // roster AND every unique player snapshot in this session's match logs.
      // The latter repairs older sessions where a player had already moved
      // out of both live lists before the session archive was created.
      const archivedRoster = Array.isArray(session.participants) ? session.participants : [];
      const logRoster = sessionLogAttendanceRoster(logsBySessionId.get(id) || [],id);
      const seed = [...archivedRoster, ...logRoster];
      const existingBucket = attendance.sessions?.[id];
      const previousParticipantCount = Array.isArray(existingBucket?.participants)
        ? existingBucket.participants.length
        : 0;
      const hasSavedAttendance = !!existingBucket;
      const bucket = getAttendanceBucket(attendance,id,[]);
      const mergedArchivedRoster = mergeAttendanceRoster(bucket,seed);
      if (mergedArchivedRoster || bucket.participants.length !== previousParticipantCount) {
        attendanceChanged = true;
      }
      // Keep the archived session's displayed total aligned with the repaired
      // attendance bucket, including organizer removals and duplicate merging.
      const storedSession = storedSessionsById.get(id);
      if (storedSession && bucket.participants.length && Number(storedSession.playerCount) !== bucket.participants.length) {
        storedSession.playerCount = bucket.participants.length;
        session.playerCount = bucket.participants.length;
        cloudRecordsChanged = true;
      }
      if (hasSavedAttendance || bucket.participants.length) attendanceBySession[id] = bucket.participants;
    }
    // Every parallel Live Queue contributes to its own attendance bucket.
    // Keep appState below pointed at the legacy/primary state for older
    // dashboard clients, but do not omit secondary live sessions here.
    for (const activeEntry of activeOrganizerAppSessions(organizerId)) {
      const liveState = activeEntry.state;
      const liveSessionId = getSessionId(liveState);
      if (!liveSessionId) continue;
      const hasSavedAttendance = !!attendance.sessions?.[liveSessionId];
      const bucket = getAttendanceBucket(attendance,liveSessionId,[]);
      if (mergeAttendanceRoster(bucket,appStateAttendanceRoster(liveState))) attendanceChanged = true;
      if (hasSavedAttendance || bucket.participants.length) attendanceBySession[liveSessionId] = bucket.participants;
    }
    if (attendanceChanged) await saveOrganizerAttendance(organizerId,attendance);
    if (cloudRecordsChanged) {
      sharedCloudRevision += 1;
      sharedCloudUpdatedAt = new Date().toISOString();
      sharedCloudClientId = 'organizer-dashboard-attendance-backfill';
      await persistSharedCloudRecords();
      broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
    }
    const organizerProfile = organizerProfileDetailsFor(account);
    return sendDashboardJson(req,res,200,{
      ok:true,
      organizer:{id:organizerId,slug:String(account?.slug || ''),username:auth.username || account?.username || '',displayName:account?.displayName || auth.displayName || auth.username || 'Organizer',logo:organizerLogoFor(account),duprId:organizerDuprIdFor(account),showOnLeaderboard:account?.showOnLeaderboard !== false,organizerBackground:organizerProfile.background,organizerNotes:organizerProfile.notes,organizerReclubUrl:organizerProfile.reclubUrl,organizerFacebookUrl:organizerProfile.facebookUrl,menuActionVisibility:organizerMenuActionVisibilityFor(account),registeredCourts:publicRegisteredCourtsFor(organizerId)},
      appState:appEntry.state || null,
      appRevision:appEntry.revision || 0,
      // Send every active live queue to the organizer dashboard. `appState`
      // remains the primary state for older dashboard builds, while the
      // current dashboard uses this session-scoped list to render both queues.
      activeSessions:activeOrganizerAppSessions(organizerId).map(entry => ({
        revision:entry.revision || 0,
        updatedAt:entry.updatedAt || null,
        state:entry.state
      })),
      records:{players,sessions,logs,attendanceBySession},
      // Summary-only backup metadata keeps the dashboard payload compact. The
      // full session, match and attendance snapshot stays server-side.
      sessionBackups:organizerSessionBackupSummaries(organizerId),
      updatedAt:sharedCloudUpdatedAt
    });
  }
  if (url.pathname === '/api/organizer-dashboard/players/import' && req.method === 'POST') {
    const auth = getAuthSession(req);
    if (auth?.role !== 'organizer' || !auth.organizerId) {
      return sendJson(res,401,{ok:false,error:'Organizer login required.'});
    }
    try {
      const body = await readBody(req,8 * 1024 * 1024);
      const incomingPlayers = Array.isArray(body?.players) ? body.players : null;
      if (!incomingPlayers) return sendJson(res,400,{ok:false,error:'Invalid player import data.'});
      if (!incomingPlayers.length) return sendJson(res,400,{ok:false,error:'No player rows were provided for import.'});
      if (incomingPlayers.length > 5000) return sendJson(res,400,{ok:false,error:'A maximum of 5,000 player rows can be imported at one time.'});

      return await withRegisteredPlayerCommitLock(async () => {
        const savedPlayers = await loadRegisteredPlayersCsv();
        const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
        const currentPlayers = Array.isArray(savedPlayers)
          ? savedPlayers
          : (Array.isArray(currentRecords.players) ? currentRecords.players : []);
        const profileMerge = mergeSessionImportPlayerProfiles(currentPlayers,incomingPlayers,{ppmIdOnly:true});
        const mergedPlayers = profileMerge.players;
        const hasProfileChanges = profileMerge.importedCount > 0 || profileMerge.updatedCount > 0;

        if (hasProfileChanges) {
          const previousCloudRecords = sharedCloudRecords;
          const previousCloudRevision = sharedCloudRevision;
          const previousCloudUpdatedAt = sharedCloudUpdatedAt;
          const previousCloudClientId = sharedCloudClientId;
          sharedCloudRecords = {
            ...currentRecords,
            players:mergedPlayers,
            logs:Array.isArray(currentRecords.logs) ? currentRecords.logs : [],
            sessions:Array.isArray(currentRecords.sessions) ? currentRecords.sessions : []
          };
          sharedCloudRevision += 1;
          sharedCloudUpdatedAt = new Date().toISOString();
          sharedCloudClientId = 'organizer-dashboard-player-import';
          try {
            await persistSharedCloudRecords();
          } catch (error) {
            sharedCloudRecords = previousCloudRecords;
            sharedCloudRevision = previousCloudRevision;
            sharedCloudUpdatedAt = previousCloudUpdatedAt;
            sharedCloudClientId = previousCloudClientId;
            throw error;
          }
          broadcastNamedEvent('cloud-records',{
            revision:sharedCloudRevision,
            updatedAt:sharedCloudUpdatedAt,
            clientId:sharedCloudClientId,
            records:sharedCloudRecords
          });
        }
        return sendJson(res,200,{
          ok:true,
          importedCount:profileMerge.importedCount,
          updatedCount:profileMerge.updatedCount,
          duplicateCount:profileMerge.duplicateCount,
          ppmIdMatchedCount:profileMerge.ppmIdMatchedCount,
          cloudIdMatchedCount:profileMerge.cloudIdMatchedCount,
          invalidCount:profileMerge.invalidCount,
          count:mergedPlayers.length,
          updatedAt:sharedCloudUpdatedAt
        });
      });
    } catch (err) {
      const statusCode = err.statusCode || 500;
      if (statusCode >= 500) console.error('Unable to import organizer dashboard players:',err.message);
      return sendJson(res,statusCode,{
        ok:false,
        error:statusCode === 413
          ? 'The CSV file is too large. Please upload a file smaller than 8 MB.'
          : (statusCode === 400 ? (err.message || 'The player import data could not be read.') : 'Unable to import players. Please check the database connection and try again.')
      });
    }
  }


  const organizerPlayerMutationMatch = url.pathname.match(/^\/api\/organizer-dashboard\/players\/([^/]+)$/);
  if (organizerPlayerMutationMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
    const auth = getAuthSession(req);
    if (auth?.role !== 'organizer' || !auth.organizerId) {
      return sendJson(res,401,{ok:false,error:'Organizer login required.'});
    }

    let cloudId;
    let body = {};
    try {
      cloudId = decodeURIComponent(organizerPlayerMutationMatch[1]);
    } catch (_) {
      return sendJson(res,400,{ok:false,error:'Invalid player reference.'});
    }
    if (!cloudId || cloudId.length > 100) {
      return sendJson(res,400,{ok:false,error:'Invalid player reference.'});
    }

    try {
      if (req.method === 'PATCH') body = await readBody(req,32 * 1024);
      return await withRegisteredPlayerCommitLock(async () => {
        const savedPlayers = await loadRegisteredPlayersCsv();
        const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
        const currentPlayers = Array.isArray(savedPlayers)
          ? savedPlayers
          : (Array.isArray(currentRecords.players) ? currentRecords.players : []);
        const playerIndex = currentPlayers.findIndex(player =>
          String(player?.cloudId ?? player?.id ?? '').trim() === cloudId
        );
        if (playerIndex < 0) return sendJson(res,404,{ok:false,error:'This player is no longer in Registered Player Cloud. Refresh the page and try again.'});

        const nextPlayers = currentPlayers.slice();
        let changedPlayer = null;
        if (req.method === 'PATCH') {
          const existing = currentPlayers[playerIndex];
          const name = String(body?.name || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,120);
          const nickname = String(body?.nickname || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80);
          const genderValue = String(body?.gender || '').trim();
          const gender = ['Male','Female'].includes(genderValue) ? genderValue : (genderValue ? null : '');
          const categoryInput = String(body?.category || '').trim();
          const categoryKey = categoryInput.toUpperCase();
          const categoryCodes = {
            BEG:'BEG', BEGINNER:'BEG',
            NOV:'NOV', NOVICE:'NOV',
            INT:'INT', INTERMEDIATE:'INT',
            ADV:'ADV', ADVANCED:'ADV',
            EXP:'EXP', EXPERT:'EXP'
          };
          const category = categoryInput ? (categoryCodes[categoryKey] || categoryInput.slice(0,30)) : 'Unspecified';
          const duprId = String(body?.duprId || '').trim().replace(/^DUPR\s*:\s*/i,'').replace(/\s+/g,'').toUpperCase().slice(0,40);
          const selfRating = String(body?.selfRating || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,40);

          if (!name) return sendJson(res,400,{ok:false,error:'Player full name is required.'});
          if (gender === null) return sendJson(res,400,{ok:false,error:'Choose Male, Female, or Not specified for gender.'});
          if (categoryInput.length > 30) return sendJson(res,400,{ok:false,error:'Player category must be 30 characters or fewer.'});

          for (let index = 0; index < currentPlayers.length; index += 1) {
            if (index === playerIndex) continue;
            const other = currentPlayers[index];
            if (registeredPlayerNameMatches(other,{name})) {
              return sendJson(res,409,{ok:false,error:`Another registered player already uses the name “${name}”.`});
            }
            if (duprId && registeredCloudDuprId(other) === registeredCloudDuprId({duprId})) {
              return sendJson(res,409,{ok:false,error:'That DUPR ID is already assigned to another registered player.'});
            }
          }

          changedPlayer = {...existing};
          addRegisteredPlayerNameAlias(changedPlayer,existing?.name);
          changedPlayer.name = name;
          changedPlayer.nickname = nickname;
          changedPlayer.gender = gender;
          changedPlayer.category = category;
          changedPlayer.duprId = duprId;
          changedPlayer.selfRating = selfRating;
          nextPlayers[playerIndex] = withoutOpgFields(changedPlayer);
        } else {
          changedPlayer = nextPlayers[playerIndex];
          nextPlayers.splice(playerIndex,1);
        }

        const previousRecords = sharedCloudRecords;
        const previousRevision = sharedCloudRevision;
        const previousUpdatedAt = sharedCloudUpdatedAt;
        const previousClientId = sharedCloudClientId;
        const attendanceUpdates = [];
        sharedCloudRecords = {
          ...currentRecords,
          players:nextPlayers,
          logs:JSON.parse(JSON.stringify(Array.isArray(currentRecords.logs) ? currentRecords.logs : [])),
          sessions:JSON.parse(JSON.stringify(Array.isArray(currentRecords.sessions) ? currentRecords.sessions : []))
        };
        // A rename keeps the immutable PPM ID and the old name as an alias.
        // Re-write every linked match/session/attendance display name in the
        // same durable save so all dashboard history views stay consistent.
        if (req.method === 'PATCH') {
          repairHistoricalPlayerLinksInCloudRecords();
          for (const [attendanceOrganizerId, storedAttendance] of organizerAttendanceRecords.entries()) {
            const attendanceCopy = JSON.parse(JSON.stringify(storedAttendance || defaultOrganizerAttendance()));
            if (!repairHistoricalPlayerLinksInAttendance(attendanceCopy)) continue;
            attendanceUpdates.push({
              organizerId:attendanceOrganizerId,
              value:attendanceCopy,
              entry:{
                key:`dashboard-attendance:${attendanceOrganizerId}`,
                filePath:organizerDataPath('dashboard-attendance',attendanceOrganizerId),
                value:attendanceCopy
              }
            });
          }
        }
        sharedCloudRevision += 1;
        sharedCloudUpdatedAt = new Date().toISOString();
        sharedCloudClientId = req.method === 'PATCH' ? 'organizer-dashboard-player-edit' : 'organizer-dashboard-player-delete';
        try {
          await persistSharedCloudRecords(attendanceUpdates.map(update => update.entry));
          for (const update of attendanceUpdates) organizerAttendanceRecords.set(update.organizerId,update.value);
        } catch (error) {
          sharedCloudRecords = previousRecords;
          sharedCloudRevision = previousRevision;
          sharedCloudUpdatedAt = previousUpdatedAt;
          sharedCloudClientId = previousClientId;
          throw error;
        }
        broadcastNamedEvent('cloud-records',{
          revision:sharedCloudRevision,
          updatedAt:sharedCloudUpdatedAt,
          clientId:sharedCloudClientId,
          records:sharedCloudRecords
        });

        return sendJson(res,200,{
          ok:true,
          action:req.method === 'PATCH' ? 'updated' : 'deleted',
          cloudId,
          player:req.method === 'PATCH' ? {
            cloudId:changedPlayer.cloudId ?? changedPlayer.id ?? cloudId,
            ppmId:registeredPlayerIdOf(changedPlayer),
            name:changedPlayer.name,
            nickname:changedPlayer.nickname,
            gender:changedPlayer.gender,
            category:changedPlayer.category,
            duprId:changedPlayer.duprId,
            selfRating:changedPlayer.selfRating
          } : undefined,
          count:nextPlayers.length,
          updatedAt:sharedCloudUpdatedAt
        });
      });
    } catch (err) {
      const statusCode = err.statusCode || 500;
      if (statusCode >= 500) console.error('Unable to update Registered Player Cloud player:',err.message);
      return sendJson(res,statusCode,{
        ok:false,
        error:statusCode === 413
          ? 'The player update is too large.'
          : (statusCode === 400 ? (err.message || 'The player update could not be read.') : 'Unable to save this player in Registered Player Cloud. Please check the database connection and try again.')
      });
    }
  }

  if (isSessionImportApi && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const organizerId = auth.organizerId;
      // Separated CSV bundles expand into normalized table rows before import.
      // Keep a bounded payload limit that accommodates the validated 32 MB ZIP-table cap.
      const body = await readBody(req,40 * 1024 * 1024);
      const incomingSessions = Array.isArray(body?.sessions) ? body.sessions : null;
      const incomingMatches = Array.isArray(body?.matches) ? body.matches : [];
      const incomingPlayers = Array.isArray(body?.players) ? body.players : [];
      if (!incomingSessions) return sendJson(res,400,{ok:false,error:'Invalid Open Play session import data.'});
      if (!incomingSessions.length) return sendJson(res,400,{ok:false,error:'No session rows were provided for import.'});
      if (incomingSessions.length > 1000) return sendJson(res,400,{ok:false,error:'A maximum of 1,000 session rows can be imported at one time.'});
      if (incomingMatches.length > 10000) return sendJson(res,400,{ok:false,error:'A maximum of 10,000 linked match rows can be imported at one time.'});
      if (incomingPlayers.length > 5000) return sendJson(res,400,{ok:false,error:'A maximum of 5,000 registered player profiles can be imported at one time.'});

      return await withRegisteredPlayerCommitLock(async () => {
      const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
      const savedRegisteredPlayers = await loadRegisteredPlayersCsv();
      const importProfileCandidates = collectSessionImportPlayerProfiles(incomingPlayers,incomingSessions,incomingMatches);
      const profileMerge = mergeSessionImportPlayerProfiles(
        Array.isArray(savedRegisteredPlayers) ? savedRegisteredPlayers : (Array.isArray(currentRecords.players) ? currentRecords.players : []),
        importProfileCandidates
      );
      const records = JSON.parse(JSON.stringify(currentRecords));
      records.players = profileMerge.players;
      records.logs = Array.isArray(records.logs) ? records.logs : [];
      records.sessions = Array.isArray(records.sessions) ? records.sessions : [];
      const activeSessionIds = new Set(activeOrganizerAppSessions(organizerId).map(entry => getSessionId(entry.state)).filter(Boolean));
      const activeOrganizers = organizerAccounts
        .filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved')
        .sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      const legacyOwnerId = activeOrganizers[0]?.id || null;

      const attendance = JSON.parse(JSON.stringify(getOrganizerAttendance(organizerId) || {sessions:{}}));
      attendance.sessions = attendance.sessions && typeof attendance.sessions === 'object' && !Array.isArray(attendance.sessions) ? attendance.sessions : {};
      const acceptedSessions = new Map();
      const mergedSessionIds = new Set();
      const previousDeletedSessions = {...getOrganizerDeletedSessions(organizerId)};
      const nextDeletedSessions = {...previousDeletedSessions};
      let deletedSessionMarkersChanged = false;
      const blockedSessionIds = new Set();
      let importedCount = 0;
      let duplicateCount = 0;
      let invalidCount = 0;
      let totalParticipants = 0;
      let importedMatchCount = 0;
      let duplicateMatchCount = 0;
      let enrichedMatchCount = 0;
      let attendanceChanged = false;
      let changed = profileMerge.importedCount > 0 || profileMerge.updatedCount > 0;

      const isMissingImportValue = value => value === undefined || value === null || value === '' ||
        (Array.isArray(value) && value.length === 0) ||
        (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);
      const fillMissingFields = (target, source, excluded = new Set()) => {
        let didChange = false;
        for (const [key, value] of Object.entries(source || {})) {
          if (excluded.has(key) || isMissingImportValue(value) || !isMissingImportValue(target[key])) continue;
          target[key] = JSON.parse(JSON.stringify(value));
          didChange = true;
        }
        return didChange;
      };
      const mergeSessionParticipants = (session, incoming, removedKeys) => {
        if (!Array.isArray(session.participants)) session.participants = [];
        const known = new Set(session.participants.map(attendanceIdentity));
        let added = 0;
        for (const person of incoming) {
          const snapshot = attendancePersonSnapshot(person);
          if (!snapshot) continue;
          const key = attendanceIdentity(snapshot);
          if (removedKeys.has(key)) continue;
          const existing = session.participants.find(current => attendanceIdentity(current) === key || sameImportedRegisteredPlayer(current,snapshot));
          if (existing) {
            if (mergeImportedPersonProfileSnapshot(existing,snapshot)) changed = true;
            known.add(key);
            continue;
          }
          if (known.has(key)) continue;
          session.participants.push(snapshot);
          known.add(key);
          added += 1;
        }
        return added;
      };
      const mergeImportedAttendanceParticipants = (bucket, incoming) => {
        const removed = new Set(bucket.removed.map(String));
        let added = 0;
        let updated = false;
        for (const raw of incoming) {
          const snapshot = attendancePersonSnapshot(raw);
          if (!snapshot) continue;
          const key = attendanceIdentity(snapshot);
          if (removed.has(key)) continue;
          const existing = bucket.participants.find(current => attendanceIdentity(current) === key || sameImportedRegisteredPlayer(current,snapshot));
          if (existing) {
            if (mergeImportedPersonProfileSnapshot(existing,snapshot)) updated = true;
            continue;
          }
          bucket.participants.push(snapshot);
          added += 1;
        }
        return {added,updated};
      };

      for (let index = 0; index < incomingSessions.length; index += 1) {
        const source = incomingSessions[index];
        if (!source || typeof source !== 'object' || Array.isArray(source)) { invalidCount += 1; continue; }
        const id = String(source.id || source.sessionId || '').trim().slice(0,200);
        const sessionName = String(source.sessionName || source.name || source.title || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,200);
        if (!id || !sessionName) { invalidCount += 1; continue; }
        if (activeSessionIds.has(id)) {
          invalidCount += 1;
          blockedSessionIds.add(id);
          continue;
        }

        const startedAtValue = source.startedAt || source.startDate || source.date || null;
        const endedAtValue = source.endedAt || source.endDate || null;
        const startedAtDate = startedAtValue ? new Date(startedAtValue) : null;
        const endedAtDate = endedAtValue ? new Date(endedAtValue) : null;
        if ((startedAtDate && !Number.isFinite(startedAtDate.getTime())) || (endedAtDate && !Number.isFinite(endedAtDate.getTime()))) { invalidCount += 1; continue; }

        const rawParticipants = Array.isArray(source.participants) ? source.participants : (Array.isArray(source.attendees) ? source.attendees : []);
        if (rawParticipants.length > 2000 || totalParticipants + rawParticipants.length > 25000) { invalidCount += 1; continue; }
        totalParticipants += rawParticipants.length;

        const location = String(source.duprLocation || source.location || source.venue || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,250);
        const coordinatesSource = source.duprLocationCoordinates || source.locationCoordinates || {};
        const lat = Number(coordinatesSource.lat ?? coordinatesSource.latitude);
        const lon = Number(coordinatesSource.lon ?? coordinatesSource.lng ?? coordinatesSource.longitude);
        const validCoordinates = Number.isFinite(lat) && Number.isFinite(lon) && lat >= 4.0 && lat <= 22.4 && lon >= 115.5 && lon <= 128.6;
        const locationCoordinates = validCoordinates ? {
          lat, lon,
          label:String(coordinatesSource.label || location).slice(0,180),
          countrycode:'PH',
          source:String(coordinatesSource.source || 'csv-import').slice(0,40),
          verified:coordinatesSource.verified === true,
          placeId:String(coordinatesSource.placeId || '').slice(0,180),
          pinId:String(coordinatesSource.pinId || '').slice(0,180),
          osmId:String(coordinatesSource.osmId || '').slice(0,120)
        } : null;
        const sessionTypeMarker = sessionName.match(/^\(\s*(NON[\s-]+)?DUPR[\s-]+MATCH\s*\)/i);
        const importedDuprFlag = sessionTypeMarker
          ? !sessionTypeMarker[1]
          : (typeof source.duprMatch === 'boolean' ? source.duprMatch : null);
        const importedParticipants = rawParticipants.map((person, participantIndex) => attendancePersonSnapshot(remapSessionImportPerson(person,profileMerge),participantIndex)).filter(Boolean);
        const importedSessionData = withoutOpgFields(source);
        delete importedSessionData.participants;
        delete importedSessionData.attendees;
        delete importedSessionData.organizerId;
        delete importedSessionData.isLive;
        delete importedSessionData.sessionActive;
        delete importedSessionData.sessionEndedAt;
        delete importedSessionData.sessionId;

        let session = acceptedSessions.get(id);
        if (session) {
          // Repeated rows with the same ID in one CSV are combined rather than dropped.
          duplicateCount += 1;
        } else {
          const existing = records.sessions.find(item => String(item?.id || '') === id);
          if (existing) {
            const belongsToOrganizer = String(existing.organizerId || '') === organizerId || (!existing.organizerId && legacyOwnerId === organizerId);
            if (!belongsToOrganizer) {
              invalidCount += 1;
              blockedSessionIds.add(id);
              continue;
            }
            session = existing;
            mergedSessionIds.add(id);
          } else {
            session = {
              ...importedSessionData,
              id,
              organizerId,
              sessionName,
              startedAt:startedAtDate ? startedAtDate.toISOString() : null,
              endedAt:endedAtDate ? endedAtDate.toISOString() : null,
              playerCount:0,
              matchCount:0,
              duprLocation:location,
              duprLocationCoordinates:locationCoordinates || importedSessionData.duprLocationCoordinates || importedSessionData.locationCoordinates || null,
              duprMatch:importedDuprFlag,
              status:'Completed',
              isLive:false,
              participants:[]
            };
            records.sessions.push(session);
            importedCount += 1;
            changed = true;
          }
          acceptedSessions.set(id,session);
        }
        if (Object.prototype.hasOwnProperty.call(nextDeletedSessions,id)) {
          delete nextDeletedSessions[id];
          deletedSessionMarkersChanged = true;
          changed = true;
        }

        // Existing session metadata is completed only when a value is missing;
        // non-empty saved values are never overwritten by an import.
        const metadataChanged = fillMissingFields(session, {
          ...importedSessionData,
          sessionName,
          startedAt:startedAtDate ? startedAtDate.toISOString() : null,
          endedAt:endedAtDate ? endedAtDate.toISOString() : null,
          duprLocation:location,
          duprLocationCoordinates:locationCoordinates || importedSessionData.duprLocationCoordinates || importedSessionData.locationCoordinates || null,
          duprMatch:importedDuprFlag
        },new Set(['id','sessionId','organizerId','participants','attendees','playerCount','matchCount','isLive','sessionActive','sessionEndedAt','status']));
        if (metadataChanged) changed = true;

        const attendanceBucketExisted = Object.prototype.hasOwnProperty.call(attendance.sessions,id);
        const seedParticipants = Array.isArray(session.participants) ? session.participants : [];
        const bucket = getAttendanceBucket(attendance,id,seedParticipants);
        if (!attendanceBucketExisted) {
          attendanceChanged = true;
          changed = true;
        }
        const removedKeys = new Set(bucket.removed.map(String));
        const addedSessionParticipants = mergeSessionParticipants(session, [...bucket.participants, ...importedParticipants], removedKeys);
        if (addedSessionParticipants) changed = true;
        const importedAttendanceMerge = mergeImportedAttendanceParticipants(bucket,importedParticipants);
        if (importedAttendanceMerge.added || importedAttendanceMerge.updated) {
          attendanceChanged = true;
          changed = true;
        }
        const nextPlayerCount = bucket.participants.length;
        if (Number(session.playerCount) !== nextPlayerCount) {
          session.playerCount = nextPlayerCount;
          changed = true;
        }
      }

      for (let index = 0; index < incomingMatches.length; index += 1) {
        const incomingSource = incomingMatches[index];
        if (!incomingSource || typeof incomingSource !== 'object' || Array.isArray(incomingSource)) continue;
        const source = {
          ...incomingSource,
          team1Players:Array.isArray(incomingSource.team1Players) ? incomingSource.team1Players.map(person => remapSessionImportPerson(person,profileMerge)) : incomingSource.team1Players,
          team2Players:Array.isArray(incomingSource.team2Players) ? incomingSource.team2Players.map(person => remapSessionImportPerson(person,profileMerge)) : incomingSource.team2Players
        };
        const sessionId = String(source.sessionId || '').trim();
        if (!sessionId || blockedSessionIds.has(sessionId)) continue;
        const session = acceptedSessions.get(sessionId);
        if (!session) continue;
        const suppliedId = String(source.id || source.matchId || '').trim();
        const generatedId = `imported-match-${crypto.createHash('sha256').update(`${sessionId}|${JSON.stringify(source)}`).digest('hex').slice(0,24)}`;
        const id = (suppliedId || generatedId).slice(0,200);
        const key = `${sessionId}|${id}`;
        const existingMatch = records.logs.find(log => `${String(log?.sessionId || '')}|${String(log?.id || '')}` === key);
        if (existingMatch) {
          duplicateMatchCount += 1;
          const matchWasEnriched = fillMissingFields(existingMatch, source, new Set(['id','sessionId','organizerId']));
          const matchPlayersUpdated = mergeImportedMatchPlayerSnapshots(existingMatch,source);
          if (matchWasEnriched || matchPlayersUpdated) {
            enrichedMatchCount += 1;
            changed = true;
          }
          if (!existingMatch.organizerId) {
            existingMatch.organizerId = organizerId;
            changed = true;
          }
          if (!existingMatch.sessionName && session.sessionName) {
            existingMatch.sessionName = session.sessionName;
            changed = true;
          }
          continue;
        }
        const importedLog = JSON.parse(JSON.stringify(source));
        importedLog.id = id;
        importedLog.sessionId = sessionId;
        importedLog.organizerId = organizerId;
        importedLog.sessionName = session.sessionName;
        if (!Array.isArray(importedLog.team1Names)) importedLog.team1Names = Array.isArray(importedLog.team1Players) ? importedLog.team1Players.map(person => String(person?.name || '')).filter(Boolean) : [];
        if (!Array.isArray(importedLog.team2Names)) importedLog.team2Names = Array.isArray(importedLog.team2Players) ? importedLog.team2Players.map(person => String(person?.name || '')).filter(Boolean) : [];
        records.logs.push(importedLog);
        importedMatchCount += 1;
        changed = true;
      }

      acceptedSessions.forEach((session,id) => {
        const nextMatchCount = records.logs.filter(log => String(log?.sessionId || '') === id).length;
        if (Number(session.matchCount) !== nextMatchCount) {
          session.matchCount = nextMatchCount;
          changed = true;
        }
      });

      if (!changed) {
        return sendJson(res,200,{
          ok:true,
          importedCount,
          mergedSessionCount:mergedSessionIds.size,
          importedMatchCount,
          enrichedMatchCount,
          importedPlayerCount:profileMerge.importedCount,
          updatedPlayerCount:profileMerge.updatedCount,
          duplicatePlayerCount:profileMerge.duplicateCount,
          invalidPlayerCount:profileMerge.invalidCount,
          duplicateCount,
          duplicateMatchCount,
          invalidCount,
          updatedAt:sharedCloudUpdatedAt
        });
      }

      const previousRecords = sharedCloudRecords;
      const previousRevision = sharedCloudRevision;
      const previousUpdatedAt = sharedCloudUpdatedAt;
      const previousClientId = sharedCloudClientId;
      const previousAttendance = attendanceChanged
        ? JSON.parse(JSON.stringify(getOrganizerAttendance(organizerId) || {sessions:{}}))
        : null;
      try {
        if (attendanceChanged) await saveOrganizerAttendance(organizerId,attendance);
        if (deletedSessionMarkersChanged) organizerDeletedSessions.set(organizerId,nextDeletedSessions);
        sharedCloudRecords = records;
        sharedCloudRevision += 1;
        sharedCloudUpdatedAt = new Date().toISOString();
        sharedCloudClientId = 'organizer-dashboard-session-import';
        await persistSharedCloudRecords(deletedSessionMarkersChanged ? [{
          key:`deleted-sessions:${organizerId}`,
          filePath:organizerDataPath('deleted-sessions',organizerId),
          value:nextDeletedSessions
        }] : []);
      } catch (error) {
        if (deletedSessionMarkersChanged) organizerDeletedSessions.set(organizerId,previousDeletedSessions);
        sharedCloudRecords = previousRecords;
        sharedCloudRevision = previousRevision;
        sharedCloudUpdatedAt = previousUpdatedAt;
        sharedCloudClientId = previousClientId;
        if (attendanceChanged && previousAttendance) { try { await saveOrganizerAttendance(organizerId,previousAttendance); } catch (_) {} }
        throw error;
      }
      broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
      return sendJson(res,200,{
        ok:true,
        importedCount,
        mergedSessionCount:mergedSessionIds.size,
        importedMatchCount,
        enrichedMatchCount,
        importedPlayerCount:profileMerge.importedCount,
        updatedPlayerCount:profileMerge.updatedCount,
        duplicatePlayerCount:profileMerge.duplicateCount,
        invalidPlayerCount:profileMerge.invalidCount,
        duplicateCount,
        duplicateMatchCount,
        invalidCount,
        updatedAt:sharedCloudUpdatedAt
      });
      });
    } catch (err) {
      const statusCode = err.statusCode || 500;
      if (statusCode >= 500) console.error('Unable to import organizer dashboard sessions:',err.message);
      return sendJson(res,statusCode,{
        ok:false,
        error:statusCode === 413
          ? 'The CSV file is too large. Please upload a file smaller than 12 MB.'
          : (statusCode === 400 ? (err.message || 'The session import data could not be read.') : 'Unable to import Open Play Sessions. Please check the database connection and try again.')
      });
    }
  }

  if (url.pathname === '/api/organizer-dashboard/courts' && req.method === 'GET') {
    const auth = getAuthSession(req);
    if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
    return sendJson(res,200,{ok:true,registeredCourts:publicRegisteredCourtsFor(auth.organizerId)});
  }

  if (url.pathname === '/api/organizer-dashboard/courts' && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const account = accountById(auth.organizerId);
      if (!account) return sendJson(res,404,{ok:false,error:'Organizer account not found.'});
      const body = await readBody(req,2 * 1024 * 1024);
      const name = String(body?.name || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,100);
      const location = String(body?.location || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,250);
      const logo = String(body?.logo || '').trim();
      if (!name) return sendJson(res,400,{ok:false,error:'Court name cannot be blank.'});
      if (!location) return sendJson(res,400,{ok:false,error:'Court location cannot be blank.'});
      if (!logo || logo.length > 450000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(logo)) {
        return sendJson(res,400,{ok:false,error:'Choose a valid PNG, JPG, or WebP court logo.'});
      }
      const coordinates = body?.locationCoordinates || body?.coordinates || {};
      const lat = Number(coordinates.lat ?? coordinates.latitude);
      const lon = Number(coordinates.lon ?? coordinates.lng ?? coordinates.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 4.0 || lat > 22.4 || lon < 115.5 || lon > 128.6) {
        return sendJson(res,400,{ok:false,error:'Court location must resolve to a location in the Philippines.'});
      }
      const ownRegisteredCourts = Array.isArray(account.registeredCourts) ? account.registeredCourts : [];
      if (ownRegisteredCourts.length >= 50) return sendJson(res,400,{ok:false,error:'This workspace has reached the 50 registered court limit.'});
      const duplicate = registeredCourtsDirectory.some(court =>
        String(court?.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase() &&
        String(court?.location || '').trim().toLocaleLowerCase() === location.toLocaleLowerCase()
      );
      if (duplicate) return sendJson(res,409,{ok:false,error:'This court is already registered in the shared directory at that location.'});
      const registeredCourt = {
        id:`court-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        ownerId:String(auth.organizerId),
        ownerName:String(account.displayName || account.username || 'Organizer'),
        ownerSlug:String(account.slug || ''),
        name,
        location,
        logo,
        locationCoordinates:{lat,lon,label:String(coordinates.label || location).slice(0,180),countrycode:'PH',source:String(coordinates.source || 'manual-map-pin').slice(0,40),verified:coordinates.verified === true,placeId:String(coordinates.placeId || '').slice(0,180),pinId:String(coordinates.pinId || '').slice(0,180),osmId:String(coordinates.osmId || '').slice(0,120)},
        registeredAt:new Date().toISOString()
      };
      registeredCourtsDirectory = [...registeredCourtsDirectory, registeredCourt];
      account.registeredCourts = [...ownRegisteredCourts, registeredCourt];
      await saveStoredBatch([
        {key:'registered-courts-directory',filePath:REGISTERED_COURTS_FILE,value:registeredCourtsDirectory},
        {key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}
      ]);
      broadcastNamedEvent('registered-courts',{updatedAt:new Date().toISOString()});
      return sendJson(res,201,{ok:true,registeredCourt:{...registeredCourt,isOwner:true},registeredCourts:publicRegisteredCourtsFor(auth.organizerId)});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.statusCode===413?'Court logo file is too large.':err.message||'Unable to register this court.'});
    }
  }

  const registeredCourtRoute = url.pathname.match(/^\/api\/organizer-dashboard\/courts\/([^/]+)$/);
  if (registeredCourtRoute && (req.method === 'PATCH' || req.method === 'DELETE')) {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const account = accountById(auth.organizerId);
      if (!account) return sendJson(res,404,{ok:false,error:'Organizer account not found.'});
      const courtId = decodeURIComponent(registeredCourtRoute[1]);
      const existingIndex = registeredCourtsDirectory.findIndex(court => String(court?.id || '') === courtId);
      if (existingIndex < 0) return sendJson(res,404,{ok:false,error:'Registered court not found.'});
      const existingCourt = registeredCourtsDirectory[existingIndex];
      // Registered courts are a shared community directory. Any approved
      // organizer may maintain a listing; the original owner metadata remains
      // attached to the listing for attribution only.
      if (req.method === 'DELETE') {
        registeredCourtsDirectory = registeredCourtsDirectory.filter((court, index) => index !== existingIndex);
        // Remove legacy copies from every organizer account as well. Otherwise
        // startup migration could re-import a deleted court into the directory.
        for (const organizerAccount of organizerAccounts) {
          const savedCourts = Array.isArray(organizerAccount?.registeredCourts) ? organizerAccount.registeredCourts : [];
          organizerAccount.registeredCourts = savedCourts.filter(court => String(court?.id || '') !== courtId);
        }
        await saveStoredBatch([
          {key:'registered-courts-directory',filePath:REGISTERED_COURTS_FILE,value:registeredCourtsDirectory},
          {key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}
        ]);
        broadcastNamedEvent('registered-courts',{updatedAt:new Date().toISOString()});
        return sendJson(res,200,{ok:true,deletedCourtId:courtId,registeredCourts:publicRegisteredCourtsFor(auth.organizerId)});
      }
      const body = await readBody(req,2 * 1024 * 1024);
      const name = String(body?.name || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,100);
      const location = String(body?.location || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,250);
      const logo = String(body?.logo || existingCourt?.logo || '').trim();
      if (!name) return sendJson(res,400,{ok:false,error:'Court name cannot be blank.'});
      if (!location) return sendJson(res,400,{ok:false,error:'Court location cannot be blank.'});
      if (!logo || logo.length > 450000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(logo)) {
        return sendJson(res,400,{ok:false,error:'Choose a valid PNG, JPG, or WebP court logo.'});
      }
      const coordinates = body?.locationCoordinates || body?.coordinates || {};
      const lat = Number(coordinates.lat ?? coordinates.latitude);
      const lon = Number(coordinates.lon ?? coordinates.lng ?? coordinates.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 4.0 || lat > 22.4 || lon < 115.5 || lon > 128.6) {
        return sendJson(res,400,{ok:false,error:'Court location must resolve to a location in the Philippines.'});
      }
      const duplicate = registeredCourtsDirectory.some((court, index) => index !== existingIndex &&
        String(court?.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase() &&
        String(court?.location || '').trim().toLocaleLowerCase() === location.toLocaleLowerCase()
      );
      if (duplicate) return sendJson(res,409,{ok:false,error:'Another court is already registered in the shared directory with that name at that location.'});
      const updatedCourt = {
        ...existingCourt,
        // Keep the original registrant's attribution even when another
        // organizer edits this shared entry.
        name,
        location,
        logo,
        locationCoordinates:{lat,lon,label:String(coordinates.label || location).slice(0,180),countrycode:'PH',source:String(coordinates.source || 'manual-map-pin').slice(0,40),verified:coordinates.verified === true,placeId:String(coordinates.placeId || '').slice(0,180),pinId:String(coordinates.pinId || '').slice(0,180),osmId:String(coordinates.osmId || '').slice(0,120)},
        updatedAt:new Date().toISOString()
      };
      registeredCourtsDirectory = registeredCourtsDirectory.map((court, index) => index === existingIndex ? updatedCourt : court);
      // Keep any legacy account copies synchronized so they cannot overwrite
      // the shared directory with stale data during a later startup migration.
      for (const organizerAccount of organizerAccounts) {
        const savedCourts = Array.isArray(organizerAccount?.registeredCourts) ? organizerAccount.registeredCourts : [];
        const hasMatchingCourt = savedCourts.some(court => String(court?.id || '') === courtId);
        if (hasMatchingCourt) {
          organizerAccount.registeredCourts = savedCourts.map(court => String(court?.id || '') === courtId ? updatedCourt : court);
        }
      }
      await saveStoredBatch([
        {key:'registered-courts-directory',filePath:REGISTERED_COURTS_FILE,value:registeredCourtsDirectory},
        {key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}
      ]);
      broadcastNamedEvent('registered-courts',{updatedAt:new Date().toISOString()});
      const visibleUpdatedCourt = publicRegisteredCourtsFor(auth.organizerId).find(court => String(court.id) === courtId) || null;
      return sendJson(res,200,{ok:true,registeredCourt:visibleUpdatedCourt,registeredCourts:publicRegisteredCourtsFor(auth.organizerId)});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.statusCode===413?'Court logo file is too large.':err.message||'Unable to update registered court.'});
    }
  }

  if (url.pathname === '/api/organizer-dashboard/cleanup-empty-sessions' && req.method === 'POST') {
    // Keep the endpoint for compatibility with older dashboard clients, but
    // never auto-delete completed sessions. Organizers may remove a session
    // explicitly from the dashboard after reviewing its attendance/history.
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const organizerId = auth.organizerId;
      const activeOrganizers = organizerAccounts
        .filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved')
        .sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      const legacyOwnerId = activeOrganizers[0]?.id || null;
      const retainedCount = (Array.isArray(sharedCloudRecords?.sessions) ? sharedCloudRecords.sessions : []).filter(session =>
        session && (String(session.organizerId || '') === organizerId || (!session.organizerId && legacyOwnerId === organizerId))
      ).length;
      return sendJson(res,200,{ok:true,deletedCount:0,preservedCount:retainedCount,revision:sharedCloudRevision});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.message||'Unable to verify session history.'});
    }
  }

  if ((url.pathname === '/api/organizer-settings') && (req.method === 'GET' || req.method === 'PATCH')) {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const account = accountById(auth.organizerId);
      if (!account) return sendJson(res,404,{ok:false,error:'Organizer account not found.'});
      if (req.method === 'GET') {
        const profile = organizerProfileDetailsFor(account);
        return sendJson(res,200,{ok:true,organizer:{username:account.username,displayName:account.displayName || account.username,slug:String(account.slug || ''),logo:organizerLogoFor(account),duprId:organizerDuprIdFor(account),showOnLeaderboard:account.showOnLeaderboard !== false,organizerBackground:profile.background,organizerNotes:profile.notes,organizerReclubUrl:profile.reclubUrl,organizerFacebookUrl:profile.facebookUrl,menuActionVisibility:organizerMenuActionVisibilityFor(account)}});
      }
      const body = await readBody(req,4 * 1024 * 1024);
      const displayName = body?.displayName !== undefined
        ? String(body.displayName || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80)
        : String(account.displayName || account.username || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80);
      if (!displayName) return sendJson(res,400,{ok:false,error:'Club or organizer name cannot be blank.'});
      let duprId;
      const submittedDuprId = body?.duprId ?? body?.personalDuprId ?? body?.dupr_id;
      if (submittedDuprId !== undefined) {
        duprId = normalizeOrganizerDuprId(submittedDuprId);
        if (!/^[A-Z0-9]{6}$/.test(duprId)) return sendJson(res,400,{ok:false,error:'Organizer DUPR ID must contain exactly 6 letters or numbers.'});
      }
      if (body?.newPassword !== undefined && String(body.newPassword)) {
        const currentPassword = String(body.currentPassword || '');
        const newPassword = String(body.newPassword || '');
        if (!currentPassword || !verifyPassword(currentPassword,account.passwordHash)) return sendJson(res,400,{ok:false,error:'Current password is incorrect.'});
        if (newPassword.length < 8 || newPassword.length > 200) return sendJson(res,400,{ok:false,error:'New password must be 8–200 characters long.'});
        account.passwordHash = hashPassword(newPassword);
        account.passwordEncrypted = encryptOrganizerPassword(newPassword);
      }
      if (body?.profileImage !== undefined) {
        const profileImage = body.profileImage === null ? '' : String(body.profileImage || '').trim();
        if (profileImage && (profileImage.length > 3000000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(profileImage))) {
          return sendJson(res,400,{ok:false,error:'Choose a PNG, JPG, or WebP logo no larger than 2 MB.'});
        }
        account.profileImage = profileImage || null;
      }
      if (body?.organizerBackground !== undefined) {
        const rawBackground = body.organizerBackground === null ? '' : String(body.organizerBackground || '').trim();
        const background = rawBackground ? safeOrganizerProfileImage(rawBackground) : null;
        if (rawBackground && !background) return sendJson(res,400,{ok:false,error:'Choose a valid HTTPS image URL or PNG, JPG, or WebP background image no larger than 2 MB.'});
        account.profileBackground = background;
      }
      if (body?.organizerNotes !== undefined) {
        account.organizerNotes = String(body.organizerNotes || '').normalize('NFC').trim().slice(0,100);
      }
      if (body?.organizerReclubUrl !== undefined) {
        const rawLink = String(body.organizerReclubUrl || '').trim();
        const link = rawLink ? safeOrganizerProfileLink(rawLink) : null;
        if (rawLink && !link) return sendJson(res,400,{ok:false,error:'Enter a valid HTTPS Reclub profile link.'});
        account.reclubUrl = link;
      }
      if (body?.organizerFacebookUrl !== undefined) {
        const rawLink = String(body.organizerFacebookUrl || '').trim();
        const link = rawLink ? safeOrganizerProfileLink(rawLink) : null;
        if (rawLink && !link) return sendJson(res,400,{ok:false,error:'Enter a valid HTTPS Facebook page link.'});
        account.facebookUrl = link;
      }
      if (body?.displayName !== undefined) account.displayName = displayName;
      if (duprId !== undefined) account.duprId = duprId;
      if (body?.showOnLeaderboard !== undefined) account.showOnLeaderboard = body.showOnLeaderboard !== false;
      if (body?.menuActionVisibility !== undefined) {
        const submittedVisibility = body.menuActionVisibility && typeof body.menuActionVisibility === 'object' && !Array.isArray(body.menuActionVisibility)
          ? body.menuActionVisibility
          : {};
        account.menuActionVisibility = Object.fromEntries(ORGANIZER_MENU_ACTION_KEYS.map(key => [key, organizerMenuActionFlagEnabled(submittedVisibility[key])]));
      }
      await saveStoredBatch([{key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts}]);
      const profile = organizerProfileDetailsFor(account);
      broadcastOrganizerProfileUpdate(account.id);
      return sendJson(res,200,{ok:true,organizer:{username:account.username,displayName:account.displayName,slug:String(account.slug || ''),logo:organizerLogoFor(account),duprId:organizerDuprIdFor(account),showOnLeaderboard:account.showOnLeaderboard,organizerBackground:profile.background,organizerNotes:profile.notes,organizerReclubUrl:profile.reclubUrl,organizerFacebookUrl:profile.facebookUrl,menuActionVisibility:organizerMenuActionVisibilityFor(account)}});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.statusCode===413?'The selected image is too large. Choose an image no larger than 2 MB.':err.message||'Unable to save organizer settings.'});
    }
  }

  const organizerParticipantMutationMatch = url.pathname.match(/^\/api\/organizer-dashboard\/sessions\/([^/]+)\/participants\/(\d+)$/);
  if (organizerParticipantMutationMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      let sessionId;
      try { sessionId = decodeURIComponent(organizerParticipantMutationMatch[1]); }
      catch (_) { return sendJson(res,400,{ok:false,error:'Invalid session ID.'}); }
      const participantIndex = Number(organizerParticipantMutationMatch[2]);
      if (!sessionId || sessionId.length > 200 || !Number.isSafeInteger(participantIndex) || participantIndex < 0) return sendJson(res,400,{ok:false,error:'Invalid attendance record.'});
      const organizerId = auth.organizerId;
      const appState = getOrganizerAppEntry(organizerId,sessionId).state;
      const isCurrentLiveSession = appState?.sessionActive === true && getSessionId(appState) === sessionId && !isEndedSessionState(appState);
      const activeOrganizers = organizerAccounts.filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved').sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      const legacyOwnerId = activeOrganizers[0]?.id || null;
      const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
      const archivedSession = (Array.isArray(currentRecords.sessions) ? currentRecords.sessions : []).find(session => String(session?.id || '') === sessionId);
      if (!isCurrentLiveSession) {
        if (!archivedSession) return sendJson(res,404,{ok:false,error:'Session not found.'});
        if (!(String(archivedSession.organizerId || '') === organizerId || (!archivedSession.organizerId && legacyOwnerId === organizerId))) return sendJson(res,404,{ok:false,error:'Session not found.'});
      }

      const attendance = getOrganizerAttendance(organizerId);
      const seedParticipants = isCurrentLiveSession ? [] : (Array.isArray(archivedSession?.participants) ? archivedSession.participants : []);
      const bucket = getAttendanceBucket(attendance,sessionId,seedParticipants);
      if (isCurrentLiveSession) mergeAttendanceRoster(bucket,appStateAttendanceRoster(appState));
      if (participantIndex >= bucket.participants.length) return sendJson(res,404,{ok:false,error:'Attendance record not found. Refresh the dashboard and try again.'});

      if (req.method === 'PATCH') {
        const body = await readBody(req,16 * 1024);
        const name = String(body?.name || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,100);
        if (!name) return sendJson(res,400,{ok:false,error:'Participant name cannot be blank.'});
        const nickname = String(body?.nickname || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,60);
        const gender = String(body?.gender || '').trim();
        const category = String(body?.category || '').trim().toUpperCase();
        if (gender && !['Male','Female'].includes(gender)) return sendJson(res,400,{ok:false,error:'Choose a valid gender.'});
        if (category && !['BEG','NOV','INT','ADV','EXP','BEGINNER','NOVICE','INTERMEDIATE','ADVANCED','EXPERT'].includes(category)) return sendJson(res,400,{ok:false,error:'Choose a valid skill category.'});
        const participant = bucket.participants[participantIndex];
        // Keep the attendance identity stable even when the displayed name is changed.
        participant.name = name;
        participant.nickname = nickname;
        participant.gender = gender;
        participant.category = category;
      } else {
        const [removed] = bucket.participants.splice(participantIndex,1);
        const key = attendanceIdentity(removed);
        if (key && !bucket.removed.includes(key)) bucket.removed.push(key);
      }
      await saveOrganizerAttendance(organizerId,attendance);
      return sendJson(res,200,{ok:true,session:{id:sessionId,playerCount:bucket.participants.length,participants:bucket.participants},attendanceOnly:true,queueChanged:false,cloudPlayersChanged:false});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.statusCode===413?'Request is too large.':err.message||'Unable to update attendance.'});
    }
  }

  const organizerMatchMutationMatch = url.pathname.match(/^\/api\/organizer-dashboard\/sessions\/([^/]+)\/matches\/([^/]+)$/);
  if (organizerMatchMutationMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      let sessionId, matchId;
      try { sessionId = decodeURIComponent(organizerMatchMutationMatch[1]); matchId = decodeURIComponent(organizerMatchMutationMatch[2]); }
      catch (_) { return sendJson(res,400,{ok:false,error:'Invalid match reference.'}); }
      if (!sessionId || sessionId.length > 200 || !matchId || matchId.length > 100) return sendJson(res,400,{ok:false,error:'Invalid match reference.'});
      const organizerId = auth.organizerId;
      const appEntry = getOrganizerAppEntry(organizerId,sessionId);
      const currentAppState = appEntry.state;
      const isCurrentLiveSession = currentAppState?.sessionActive === true && getSessionId(currentAppState) === sessionId && !isEndedSessionState(currentAppState);
      let pendingMatchBody = null;
      if (req.method === 'PATCH') pendingMatchBody = await readBody(req,32 * 1024);
      const applyScore = log => {
        const bodyScore = pendingMatchBody?.score;
        const score = String(bodyScore || '').trim();
        if (score) {
          const match = score.match(/^(\d{1,2})\s*-\s*(\d{1,2})$/);
          if (!match) { const err = new Error('Each score must contain 1 or 2 digits (0-99), in the format 11-5.'); err.statusCode = 400; throw err; }
          const scoreA = Number(match[1]), scoreB = Number(match[2]);
          if (!Number.isSafeInteger(scoreA) || !Number.isSafeInteger(scoreB) || scoreA < 0 || scoreB < 0 || scoreA > 99 || scoreB > 99 || scoreA === scoreB) { const err = new Error('Enter a valid non-tied score between 0 and 99.'); err.statusCode = 400; throw err; }
          log.score = `${scoreA}-${scoreB}`;
          log.recordingMode = 'score';
          log.winnerTeam = scoreA > scoreB ? 1 : 2;
        } else {
          const err = new Error('Only matches with a recorded score can be edited.'); err.statusCode = 400; throw err;
        }
        const getNames = side => {
          const names = Array.isArray(log[`${side}Names`]) ? log[`${side}Names`] : [];
          if (names.length) return names.map(name => String(name || 'Player'));
          const players = Array.isArray(log[`${side}Players`]) ? log[`${side}Players`] : [];
          return players.map(player => String(player?.name || 'Player'));
        };
        const namesA = getNames('team1'), namesB = getNames('team2');
        if (Number(log.winnerTeam) === 1) { log.winner = namesA.join(' & '); log.loser = namesB.join(' & '); }
        else if (Number(log.winnerTeam) === 2) { log.winner = namesB.join(' & '); log.loser = namesA.join(' & '); }
      };
      const applyMatchMetadata = log => {
        if (Object.prototype.hasOwnProperty.call(pendingMatchBody || {}, 'court')) {
          const court = String(pendingMatchBody.court || '').normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 100);
          if (!court) { const err = new Error('Court name cannot be blank.'); err.statusCode = 400; throw err; }
          log.court = court;
          const courtNumber = court.match(/\bcourt\s*#?\s*(\d+)\b/i);
          if (courtNumber) log.courtNumber = Number(courtNumber[1]);
          else delete log.courtNumber;
        }
        if (Object.prototype.hasOwnProperty.call(pendingMatchBody || {}, 'date')) {
          const date = String(pendingMatchBody.date || '').trim();
          const dateMatch = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
          if (!dateMatch) { const err = new Error('Choose a valid match date.'); err.statusCode = 400; throw err; }
          const year = Number(dateMatch[1]), month = Number(dateMatch[2]), day = Number(dateMatch[3]);
          const calendarCheck = new Date(Date.UTC(year, month - 1, day));
          if (calendarCheck.getUTCFullYear() !== year || calendarCheck.getUTCMonth() + 1 !== month || calendarCheck.getUTCDate() !== day) {
            const err = new Error('Choose a valid match date.'); err.statusCode = 400; throw err;
          }
          const shiftTimestampToManilaDate = value => {
            const original = new Date(value);
            if (!value || Number.isNaN(original.getTime())) return null;
            const parts = new Intl.DateTimeFormat('en-CA', {
              timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
              hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
            }).formatToParts(original);
            const getPart = type => Number(parts.find(part => part.type === type)?.value || 0);
            const hour = getPart('hour');
            const minute = getPart('minute');
            const second = getPart('second');
            const milliseconds = original.getUTCMilliseconds();
            // Manila uses UTC+08:00. Rebuild the instant with the same local
            // clock time on the selected date, without changing match duration.
            return new Date(Date.UTC(year, month - 1, day, hour - 8, minute, second, milliseconds)).toISOString();
          };
          const originalStart = log.startedAt ? new Date(log.startedAt) : null;
          const originalEnd = log.endedAt ? new Date(log.endedAt) : null;
          const shiftedEnd = shiftTimestampToManilaDate(log.endedAt);
          if (shiftedEnd && originalEnd && !Number.isNaN(originalEnd.getTime())) {
            const shiftMilliseconds = new Date(shiftedEnd).getTime() - originalEnd.getTime();
            log.endedAt = shiftedEnd;
            if (originalStart && !Number.isNaN(originalStart.getTime())) {
              log.startedAt = new Date(originalStart.getTime() + shiftMilliseconds).toISOString();
            }
          } else {
            const shiftedStart = shiftTimestampToManilaDate(log.startedAt);
            if (shiftedStart) log.startedAt = shiftedStart;
          }
          log.matchDate = date;
        }
      };
      const loadedCloudPlayers = req.method === 'PATCH' ? await loadRegisteredPlayersCsv() : null;
      const registeredCloudPlayers = Array.isArray(loadedCloudPlayers)
        ? loadedCloudPlayers
        : (Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : []);

      const applyPlayerEdits = (log, liveRoster=[]) => {
        const sides=['team1','team2'];
        let hasPlayerEdits=false;
        const usedNames=new Set();
        for (const side of sides) {
          const field=`${side}Players`;
          if (!Object.prototype.hasOwnProperty.call(pendingMatchBody || {},field)) continue;
          hasPlayerEdits=true;
          const submitted=pendingMatchBody[field];
          if (!Array.isArray(submitted)) { const err=new Error('Player selections must be valid Registered Player Cloud entries.'); err.statusCode=400; throw err; }
          const oldSnapshots=Array.isArray(log[field])?log[field]:[];
          const oldNames=Array.isArray(log[`${side}Names`])?log[`${side}Names`]:[];
          const oldIds=Array.isArray(log[`${side}Ids`])?log[`${side}Ids`]:[];
          const expectedCount=Math.max(oldSnapshots.length,oldNames.length,oldIds.length);
          if (submitted.length!==expectedCount || expectedCount<1 || expectedCount>2) {
            const err=new Error('The selected player count does not match the original match lineup.'); err.statusCode=400; throw err;
          }
          const nextSnapshots=[];
          const nextIds=[];
          submitted.forEach((selection,index)=>{
            const name=String(selection?.name||'').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,120);
            if (!name) { const err=new Error('Every match player must have a name.'); err.statusCode=400; throw err; }
            const nameKey=normalizePlayerName(name);
            if (usedNames.has(nameKey)) { const err=new Error('A player cannot appear more than once in the same match.'); err.statusCode=400; throw err; }
            usedNames.add(nameKey);
            const originalSnapshot=oldSnapshots[index] && typeof oldSnapshots[index]==='object' ? oldSnapshots[index] : {};
            const originalName=String(originalSnapshot.name||oldNames[index]||'').normalize('NFC').trim().replace(/\s+/g,' ');
            const cloudId=String(selection?.cloudId||'').trim();
            if (cloudId) {
              const cloudPlayer=registeredCloudPlayers.find(player=>String(player?.cloudId||'').trim()===cloudId);
              if (!cloudPlayer) { const err=new Error('The selected player is no longer in Registered Player Cloud. Refresh and select again.'); err.statusCode=400; throw err; }
              const registeredName=String(cloudPlayer.name||'').normalize('NFC').trim().replace(/\s+/g,' ');
              if (!registeredName || normalizePlayerName(name)!==normalizePlayerName(registeredName)) {
                const err=new Error('The selected name does not match the registered cloud player. Choose a suggestion from the list.'); err.statusCode=400; throw err;
              }
              const livePlayer=(Array.isArray(liveRoster)?liveRoster:[]).find(person=>normalizePlayerName(person?.name)===normalizePlayerName(registeredName));
              const stableId=livePlayer?.id??cloudPlayer.cloudId;
              const snapshot={
                id:stableId,
                cloudId:cloudPlayer.cloudId,
                name:registeredName,
                nickname:String(cloudPlayer.nickname||''),
                gender:String(cloudPlayer.gender||''),
                category:String(cloudPlayer.category||''),
                avatarId:String(cloudPlayer.avatarId||''),
                duprId:String(cloudPlayer.duprId||cloudPlayer.duprID||cloudPlayer.dupr_id||cloudPlayer.dupr||'').trim().toUpperCase(),
                selfRating:String(cloudPlayer.selfRating||cloudPlayer.self_rating||'')
              };
              nextSnapshots.push(snapshot);
              nextIds.push(stableId);
            } else {
              if (!originalName || normalizePlayerName(name)!==normalizePlayerName(originalName)) {
                const err=new Error('Player names must be selected from Registered Player Cloud suggestions.'); err.statusCode=400; throw err;
              }
              const snapshot={...originalSnapshot,name:originalName};
              const stableId=oldIds[index]??originalSnapshot.id??null;
              if (stableId!==null && stableId!==undefined) snapshot.id=stableId;
              nextSnapshots.push(snapshot);
              nextIds.push(stableId);
            }
          });
          log[field]=nextSnapshots;
          log[`${side}Names`]=nextSnapshots.map(player=>player.name);
          log[`${side}Ids`]=nextIds;
        }
        if (hasPlayerEdits) {
          const allNames=[...(Array.isArray(log.team1Names)?log.team1Names:[]),...(Array.isArray(log.team2Names)?log.team2Names:[])].map(normalizePlayerName).filter(Boolean);
          if (new Set(allNames).size!==allNames.length) { const err=new Error('A player cannot appear more than once in the same match.'); err.statusCode=400; throw err; }
        }
        return hasPlayerEdits;
      };

      if (isCurrentLiveSession) {
        const nextState = JSON.parse(JSON.stringify(currentAppState));
        nextState.logs = Array.isArray(nextState.logs) ? nextState.logs : [];
        const index = nextState.logs.findIndex(log => String(log?.id ?? '') === matchId);
        if (index < 0) return sendJson(res,404,{ok:false,error:'Match not found.'});
        const oldLog=nextState.logs[index];
        const nonDuprMatch = isNonDuprMatchRecord(oldLog, currentAppState);
        if (req.method === 'PATCH' && !nonDuprMatch && !isRecordedMatchScore(oldLog)) return sendJson(res,400,{ok:false,error:'Only matches with a recorded DUPR score can be edited.'});
        if (req.method === 'PATCH' && nonDuprMatch && Object.prototype.hasOwnProperty.call(pendingMatchBody || {}, 'score')) return sendJson(res,400,{ok:false,error:'The score of a NON-DUPR match cannot be changed.'});
        const oldWinner = Number(oldLog.winnerTeam);
        const oldWinningSide=oldWinner===1?'team1':oldWinner===2?'team2':'';
        const oldWinningIds=oldWinningSide&&Array.isArray(oldLog[`${oldWinningSide}Ids`])?oldLog[`${oldWinningSide}Ids`].slice():[];
        if (req.method === 'PATCH') {
          const liveRoster=[...(Array.isArray(nextState.players)?nextState.players:[]),...(Array.isArray(nextState.left)?nextState.left:[])];
          applyPlayerEdits(oldLog,liveRoster);
          if (!nonDuprMatch) applyScore(oldLog);
          applyMatchMetadata(oldLog);
          const newWinner=Number(oldLog.winnerTeam);
          const newWinningSide=newWinner===1?'team1':newWinner===2?'team2':'';
          const newWinningIds=newWinningSide&&Array.isArray(oldLog[`${newWinningSide}Ids`])?oldLog[`${newWinningSide}Ids`]:[];
          const winDeltas=new Map();
          oldWinningIds.forEach(id=>winDeltas.set(String(id),(winDeltas.get(String(id))||0)-1));
          newWinningIds.forEach(id=>winDeltas.set(String(id),(winDeltas.get(String(id))||0)+1));
          winDeltas.forEach((delta,id)=>{
            if(!delta)return;
            const person=liveRoster.find(item=>String(item?.id)===id);
            if(person)person.wins=Math.max(0,(Number(person.wins)||0)+delta);
          });
        } else {
          const log = nextState.logs[index];
          const winningSide = Number(log.winnerTeam)===1?'team1':(Number(log.winnerTeam)===2?'team2':'');
          if (winningSide) {
            const ids = Array.isArray(log[`${winningSide}Ids`]) ? log[`${winningSide}Ids`] : [];
            ids.forEach(id => {
              const person = [...(nextState.players || []),...(nextState.left || [])].find(item => String(item?.id) === String(id));
              if (person) person.wins = Math.max(0,(Number(person.wins)||0)-1);
            });
          }
          nextState.logs.splice(index,1);
        }
        const entry = {revision:(Number(appEntry.revision)||0)+1,updatedAt:new Date().toISOString(),clientId:'organizer-dashboard-match-manager',state:nextState};
        await saveOrganizerAppState(organizerId,entry,sessionId);
        broadcastNamedEvent('app-state',{revision:entry.revision,updatedAt:entry.updatedAt,clientId:entry.clientId,state:entry.state,organizerId},organizerId,sessionId);
        return sendJson(res,200,{ok:true,matchId,revision:entry.revision,updatedAt:entry.updatedAt});
      }

      const activeOrganizers = organizerAccounts.filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved').sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      const legacyOwnerId = activeOrganizers[0]?.id || null;
      const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
      const session = (Array.isArray(currentRecords.sessions) ? currentRecords.sessions : []).find(item => String(item?.id || '') === sessionId);
      if (!session || !(String(session.organizerId || '') === organizerId || (!session.organizerId && legacyOwnerId === organizerId))) return sendJson(res,404,{ok:false,error:'Session not found.'});
      const records = JSON.parse(JSON.stringify(currentRecords));
      records.logs = Array.isArray(records.logs) ? records.logs : [];
      const logIndex = records.logs.findIndex(log => String(log?.sessionId || '') === sessionId && String(log?.id ?? '') === matchId);
      if (logIndex < 0) return sendJson(res,404,{ok:false,error:'Match not found.'});
      if (req.method === 'PATCH') {
        const targetLog=records.logs[logIndex];
        const nonDuprMatch = isNonDuprMatchRecord(targetLog, session);
        if (!nonDuprMatch && !isRecordedMatchScore(targetLog)) return sendJson(res,400,{ok:false,error:'Only matches with a recorded DUPR score can be edited.'});
        if (nonDuprMatch && Object.prototype.hasOwnProperty.call(pendingMatchBody || {}, 'score')) return sendJson(res,400,{ok:false,error:'The score of a NON-DUPR match cannot be changed.'});
        applyPlayerEdits(targetLog,[]);
        if (!nonDuprMatch) applyScore(targetLog);
        applyMatchMetadata(targetLog);
      } else records.logs.splice(logIndex,1);
      const relatedLogs = records.logs.filter(log => String(log?.sessionId || '') === sessionId);
      const targetSession = records.sessions.find(item => String(item?.id || '') === sessionId);
      if (targetSession) targetSession.matchCount = relatedLogs.length;
      sharedCloudRecords = records;
      sharedCloudRevision += 1;
      sharedCloudUpdatedAt = new Date().toISOString();
      sharedCloudClientId = 'organizer-dashboard-match-manager';
      await persistSharedCloudRecords();
      broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
      return sendJson(res,200,{ok:true,matchId,revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.message||'Unable to update match record.'});
    }
  }

  const organizerSessionBackupRestoreMatch = url.pathname.match(/^\/api\/organizer-dashboard\/session-backups\/([^/]+)\/restore$/);
  if (organizerSessionBackupRestoreMatch && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      let backupId;
      try { backupId = decodeURIComponent(organizerSessionBackupRestoreMatch[1]); }
      catch (_) { return sendJson(res,400,{ok:false,error:'Invalid session backup ID.'}); }
      if (!backupId || backupId.length > 200) return sendJson(res,400,{ok:false,error:'Invalid session backup ID.'});

      const organizerId = auth.organizerId;
      const previousBackups = getOrganizerSessionBackups(organizerId);
      const backupIndex = previousBackups.findIndex(item => String(item?.id || '') === backupId);
      if (backupIndex < 0) return sendJson(res,404,{ok:false,error:'Session backup not found.'});
      const backup = previousBackups[backupIndex];
      if (backup.restoredAt || backup.restoredSessionId) return sendJson(res,409,{ok:false,error:'This session backup has already been restored.'});
      if (!backup.session || typeof backup.session !== 'object') return sendJson(res,400,{ok:false,error:'This backup does not contain a valid session.'});

      const previousRecords = sharedCloudRecords;
      const previousRevision = sharedCloudRevision;
      const previousUpdatedAt = sharedCloudUpdatedAt;
      const previousClientId = sharedCloudClientId;
      const previousAttendance = JSON.parse(JSON.stringify(getOrganizerAttendance(organizerId) || {sessions:{}}));
      const records = JSON.parse(JSON.stringify(sharedCloudRecords || {players:[],logs:[],sessions:[],nextPpmSequence:1}));
      records.sessions = Array.isArray(records.sessions) ? records.sessions : [];
      records.logs = Array.isArray(records.logs) ? records.logs : [];

      const restoredSessionId = `session-${Date.now()}-restored-${crypto.randomBytes(4).toString('hex')}`;
      const restoredAt = new Date().toISOString();
      const restoredSession = {
        ...JSON.parse(JSON.stringify(backup.session)),
        id:restoredSessionId,
        organizerId,
        restoredFromBackupId:backup.id,
        restoredFromSessionId:String(backup.originalSessionId || backup.session.id || ''),
        restoredAt
      };
      const restoredLogs = (Array.isArray(backup.logs) ? backup.logs : []).map((log,index) => ({
        ...JSON.parse(JSON.stringify(log || {})),
        id:`${restoredSessionId}-match-${index + 1}`,
        sessionId:restoredSessionId,
        organizerId,
        sessionName:String(restoredSession.sessionName || restoredSession.title || 'Open Play Session')
      }));
      restoredSession.matchCount = restoredLogs.length;
      records.sessions.push(restoredSession);
      records.logs.push(...restoredLogs);

      const nextAttendance = JSON.parse(JSON.stringify(previousAttendance));
      nextAttendance.sessions = nextAttendance.sessions && typeof nextAttendance.sessions === 'object' && !Array.isArray(nextAttendance.sessions)
        ? nextAttendance.sessions : {};
      const savedBucket = backup.attendance && typeof backup.attendance === 'object' ? backup.attendance : {};
      nextAttendance.sessions[restoredSessionId] = {
        participants:Array.isArray(savedBucket.participants) ? JSON.parse(JSON.stringify(savedBucket.participants)) : [],
        removed:Array.isArray(savedBucket.removed) ? JSON.parse(JSON.stringify(savedBucket.removed)) : []
      };

      const nextBackups = previousBackups.map(item => String(item?.id || '') === backupId
        ? {...item,restoredAt,restoredSessionId}
        : item);
      sharedCloudRecords = records;
      sharedCloudRevision += 1;
      sharedCloudUpdatedAt = restoredAt;
      sharedCloudClientId = 'organizer-dashboard-session-backup-restore';
      organizerAttendanceRecords.set(organizerId,nextAttendance);
      organizerSessionBackups.set(organizerId,nextBackups);
      try {
        await persistSharedCloudRecords([
          {key:`dashboard-attendance:${organizerId}`,filePath:organizerDataPath('dashboard-attendance',organizerId),value:nextAttendance},
          {key:`session-backups:${organizerId}`,filePath:organizerDataPath('session-backups',organizerId),value:nextBackups}
        ]);
        await writeOrganizerSessionBackupsMirror(organizerId,nextBackups);
      } catch (persistError) {
        sharedCloudRecords = previousRecords;
        sharedCloudRevision = previousRevision;
        sharedCloudUpdatedAt = previousUpdatedAt;
        sharedCloudClientId = previousClientId;
        organizerAttendanceRecords.set(organizerId,previousAttendance);
        organizerSessionBackups.set(organizerId,previousBackups);
        throw persistError;
      }
      broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
      broadcastNamedEvent('session-attendance',{updatedAt:restoredAt,sessionIds:Object.keys(nextAttendance.sessions || {})},organizerId);
      return sendJson(res,200,{ok:true,restoredSessionId,restoredAt,revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.message || 'Unable to restore this session backup.'});
    }
  }

  const organizerSessionMutationMatch = url.pathname.match(/^\/api\/organizer-dashboard\/sessions\/([^/]+)$/);
  if (organizerSessionMutationMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer' || !auth.organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      let sessionId;
      try { sessionId = decodeURIComponent(organizerSessionMutationMatch[1]); }
      catch (_) { return sendJson(res,400,{ok:false,error:'Invalid session ID.'}); }
      if (!sessionId || sessionId.length > 200) return sendJson(res,400,{ok:false,error:'Invalid session ID.'});

      const organizerId = auth.organizerId;
      const activeOrganizers = organizerAccounts
        .filter(item => item && item.active === true && effectiveApprovalStatus(item) === 'approved')
        .sort((a,b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
      const legacyOwnerId = activeOrganizers[0]?.id || null;
      const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
      const existing = (Array.isArray(currentRecords.sessions) ? currentRecords.sessions : [])
        .find(session => String(session?.id || '') === sessionId);
      if (!existing) return sendJson(res,404,{ok:false,error:'Session not found.'});
      const belongsToOrganizer = String(existing.organizerId || '') === organizerId || (!existing.organizerId && legacyOwnerId === organizerId);
      if (!belongsToOrganizer) return sendJson(res,404,{ok:false,error:'Session not found.'});

      const appState = getOrganizerAppEntry(organizerId,sessionId).state;
      if (appState?.sessionActive === true && getSessionId(appState) === sessionId && !isEndedSessionState(appState)) {
        return sendJson(res,409,{ok:false,error:'This session is still live. End it before editing or deleting it.'});
      }

      const records = JSON.parse(JSON.stringify(currentRecords));
      records.sessions = Array.isArray(records.sessions) ? records.sessions : [];
      records.logs = Array.isArray(records.logs) ? records.logs : [];
      const sessionIndex = records.sessions.findIndex(session => String(session?.id || '') === sessionId);
      if (sessionIndex < 0) return sendJson(res,404,{ok:false,error:'Session not found.'});

      if (req.method === 'PATCH') {
        const body = await readBody(req, 16 * 1024);
        const sessionName = String(body?.sessionName || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,200);
        if (!sessionName) return sendJson(res,400,{ok:false,error:'Session name cannot be blank.'});
        const session = records.sessions[sessionIndex];
        session.sessionName = sessionName;
        if (body?.location !== undefined) {
          const location = String(body.location || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,250);
          if (!location) return sendJson(res,400,{ok:false,error:'Session location cannot be blank.'});
          const coordinates = body?.locationCoordinates || {};
          const lat = Number(coordinates.lat ?? coordinates.latitude);
          const lon = Number(coordinates.lon ?? coordinates.lng ?? coordinates.longitude);
          if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 4.0 || lat > 22.4 || lon < 115.5 || lon > 128.6) {
            return sendJson(res,400,{ok:false,error:'Session location must resolve to a location in the Philippines.'});
          }
          session.duprLocation = location;
          session.duprLocationCoordinates = {
            lat,
            lon,
            label: String(coordinates.label || location).slice(0,180),
            countrycode: 'PH',
            source: String(coordinates.source || 'manual-map-pin').slice(0,40),
            verified: coordinates.verified === true,
            placeId: String(coordinates.placeId || '').slice(0,180),
            pinId: String(coordinates.pinId || '').slice(0,180),
            osmId: String(coordinates.osmId || '').slice(0,120)
          };
        }
        let shiftedByMs = 0;
        if (body?.endedAt !== undefined && String(body.endedAt || '').trim()) {
          const requestedEnd = new Date(String(body.endedAt));
          if (!Number.isFinite(requestedEnd.getTime())) return sendJson(res,400,{ok:false,error:'Please provide a valid session end date and time.'});
          const previousEnd = session.endedAt ? new Date(session.endedAt) : null;
          if (previousEnd && Number.isFinite(previousEnd.getTime())) shiftedByMs = requestedEnd.getTime() - previousEnd.getTime();
          session.endedAt = requestedEnd.toISOString();
          if (shiftedByMs && session.startedAt) {
            const previousStart = new Date(session.startedAt);
            if (Number.isFinite(previousStart.getTime())) session.startedAt = new Date(previousStart.getTime() + shiftedByMs).toISOString();
          }
        }
        const relatedLogs = records.logs.filter(log => String(log?.sessionId || '') === sessionId);
        relatedLogs.forEach(log => {
          log.sessionName = sessionName;
          if (shiftedByMs) {
            ['startedAt','endedAt'].forEach(field => {
              if (!log[field]) return;
              const previous = new Date(log[field]);
              if (Number.isFinite(previous.getTime())) log[field] = new Date(previous.getTime() + shiftedByMs).toISOString();
            });
          }
        });
        session.matchCount = relatedLogs.length;
      } else {
        records.sessions = records.sessions.filter(session => String(session?.id || '') !== sessionId);
        records.logs = records.logs.filter(log => String(log?.sessionId || '') !== sessionId);
      }

      const previousRecords = sharedCloudRecords;
      const previousRevision = sharedCloudRevision;
      const previousUpdatedAt = sharedCloudUpdatedAt;
      const previousClientId = sharedCloudClientId;
      const previousDeletedSessions = {...getOrganizerDeletedSessions(organizerId)};
      const previousAttendance = JSON.parse(JSON.stringify(getOrganizerAttendance(organizerId) || {sessions:{}}));
      const previousBackups = getOrganizerSessionBackups(organizerId);
      let nextAttendance = previousAttendance;
      let nextDeletedSessions = previousDeletedSessions;
      let nextBackups = previousBackups;
      if (req.method === 'DELETE') {
        const deletedAt = new Date().toISOString();
        const attendanceBucket = previousAttendance.sessions && typeof previousAttendance.sessions === 'object'
          ? previousAttendance.sessions[sessionId]
          : null;
        const fallbackParticipants = Array.isArray(existing.participants) ? existing.participants : [];
        const backupRecord = {
          id:`session-backup-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
          originalSessionId:sessionId,
          organizerId,
          createdAt:deletedAt,
          // A resolved backup records that the Open Play session had already
          // ended before deletion. Live sessions are not labelled RESOLVED.
          resolved:existing.isLive !== true,
          resolvedAt:existing.isLive !== true ? (existing.endedAt || deletedAt) : null,
          session:JSON.parse(JSON.stringify(existing)),
          logs:JSON.parse(JSON.stringify((Array.isArray(currentRecords.logs) ? currentRecords.logs : []).filter(log => String(log?.sessionId || '') === sessionId))),
          attendance:attendanceBucket && typeof attendanceBucket === 'object'
            ? JSON.parse(JSON.stringify(attendanceBucket))
            : {participants:JSON.parse(JSON.stringify(fallbackParticipants)),removed:[]}
        };
        nextBackups = [...previousBackups,backupRecord];
        nextDeletedSessions = {...previousDeletedSessions,[sessionId]:deletedAt};
        nextAttendance.sessions = nextAttendance.sessions && typeof nextAttendance.sessions === 'object' && !Array.isArray(nextAttendance.sessions)
          ? nextAttendance.sessions : {};
        delete nextAttendance.sessions[sessionId];
        organizerDeletedSessions.set(organizerId,nextDeletedSessions);
        organizerAttendanceRecords.set(organizerId,nextAttendance);
        organizerSessionBackups.set(organizerId,nextBackups);
      }

      sharedCloudRecords = records;
      sharedCloudRevision += 1;
      sharedCloudUpdatedAt = new Date().toISOString();
      sharedCloudClientId = 'organizer-dashboard-session-manager';
      try {
        const additionalEntries = req.method === 'DELETE' ? [
          {key:`deleted-sessions:${organizerId}`,filePath:organizerDataPath('deleted-sessions',organizerId),value:nextDeletedSessions},
          {key:`dashboard-attendance:${organizerId}`,filePath:organizerDataPath('dashboard-attendance',organizerId),value:nextAttendance},
          {key:`session-backups:${organizerId}`,filePath:organizerDataPath('session-backups',organizerId),value:nextBackups}
        ] : [];
        await persistSharedCloudRecords(additionalEntries);
        if (req.method === 'DELETE') await writeOrganizerSessionBackupsMirror(organizerId,nextBackups);
      } catch (persistError) {
        sharedCloudRecords = previousRecords;
        sharedCloudRevision = previousRevision;
        sharedCloudUpdatedAt = previousUpdatedAt;
        sharedCloudClientId = previousClientId;
        if (req.method === 'DELETE') {
          organizerDeletedSessions.set(organizerId,previousDeletedSessions);
          organizerAttendanceRecords.set(organizerId,previousAttendance);
          organizerSessionBackups.set(organizerId,previousBackups);
        }
        throw persistError;
      }
      broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
      if (req.method === 'DELETE') {
        broadcastNamedEvent('session-attendance',{updatedAt:new Date().toISOString(),sessionIds:Object.keys(nextAttendance.sessions || {})},organizerId);
      }
      return sendJson(res,200,req.method === 'PATCH'
        ? {ok:true,session:records.sessions.find(session => String(session?.id || '') === sessionId),revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt}
        : {ok:true,deletedId:sessionId,deletedMatchCount:(Array.isArray(currentRecords.logs)?currentRecords.logs:[]).filter(log => String(log?.sessionId || '') === sessionId).length,revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt});
    } catch (err) {
      return sendJson(res,err.statusCode || 500,{ok:false,error:err.statusCode===413?'Payload too large':err.message||'Unable to update organizer session.'});
    }
  }

  if (url.pathname === '/api/cloud-records' && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      const organizerId = auth?.role === 'organizer' ? String(auth.organizerId || '') : '';
      if (!organizerId) return sendJson(res,401,{ok:false,error:'Organizer login required.'});
      const body = await readBody(req, 8 * 1024 * 1024);
      const incoming = body && body.records;
      if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming) ||
          !Array.isArray(incoming.players) || !Array.isArray(incoming.logs) || !Array.isArray(incoming.sessions)) {
        return sendJson(res, 400, {ok:false,error:'Invalid Registered Player Cloud records'});
      }
      if (body.onlyIfEmpty && sharedCloudRecords) {
        return sendJson(res, 200, {ok:true,accepted:false,unchanged:true,revision:sharedCloudRevision,records:sharedCloudRecords,updatedAt:sharedCloudUpdatedAt});
      }
      if (!body.onlyIfEmpty && Number.isFinite(Number(body.baseRevision)) && Number(body.baseRevision) !== sharedCloudRevision) {
        return sendJson(res, 409, {ok:false,conflict:true,error:'Registered Player Cloud changed on another device',revision:sharedCloudRevision,records:sharedCloudRecords,updatedAt:sharedCloudUpdatedAt});
      }
      const priorPlayersByCloudId = new Map((Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : [])
        .map(player => [String(player?.cloudId ?? player?.id ?? '').trim(), player]).filter(([id]) => id));
      const incomingPlayers = incoming.players.slice(0,50000).map(withoutOpgFields)
        .filter(player => player && typeof player === 'object' && !Array.isArray(player));
      for (const player of incomingPlayers) {
        const cloudId = registeredPlayerCloudIdOf(player);
        const previous = priorPlayersByCloudId.get(cloudId);
        if (!previous) continue;
        // Server-issued PPM IDs are immutable, including for older browser clients.
        if (registeredPlayerIdOf(previous)) player.ppmId = registeredPlayerIdOf(previous);
        // Keep previous names permanently available as historical aliases even
        // when a Queueing device submits an updated player profile.
        const aliases = [
          ...(Array.isArray(previous.nameAliases) ? previous.nameAliases : []),
          ...(Array.isArray(player.nameAliases) ? player.nameAliases : [])
        ];
        const previousName = String(previous.name || '').trim();
        const incomingName = String(player.name || '').trim();
        if (previousName && normalizePlayerName(previousName) !== normalizePlayerName(incomingName)) aliases.push(previousName);
        const aliasMap = new Map();
        for (const alias of aliases) {
          const cleanAlias = String(alias || '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,120);
          const key = normalizePlayerName(cleanAlias);
          if (key && key !== normalizePlayerName(incomingName) && !aliasMap.has(key)) aliasMap.set(key,cleanAlias);
        }
        player.nameAliases = [...aliasMap.values()].slice(-20);
      }
      const deletedSessionIds = new Set(Object.keys(getOrganizerDeletedSessions(organizerId)));
      const records = {
        players:incomingPlayers,
        logs:incoming.logs.slice(0,100000).filter(log => !deletedSessionIds.has(String(log?.sessionId || '').trim())),
        sessions:incoming.sessions.slice(0,50000).filter(session => !deletedSessionIds.has(String(session?.id || session?.sessionId || '').trim())),
        nextPpmSequence:Math.max(1, Math.floor(Number(sharedCloudRecords?.nextPpmSequence) || 1))
      };
      records.nextPpmSequence = ensureRegisteredPlayerIds(records.players, records.nextPpmSequence);
      if (JSON.stringify(sharedCloudRecords) !== JSON.stringify(records)) {
        sharedCloudRecords = JSON.parse(JSON.stringify(records));
        sharedCloudRevision += 1;
        sharedCloudUpdatedAt = new Date().toISOString();
        sharedCloudClientId = String(body.clientId || '').slice(0,100) || null;
        await persistSharedCloudRecords();
        broadcastNamedEvent('cloud-records', {revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
      }

      // Archive participants from both Queue List and Left Players directly
      // into the organizer attendance store as soon as the client uploads the
      // completed session. This is intentionally idempotent and also repairs
      // older partial attendance buckets without duplicating existing people.
      const attendance = getOrganizerAttendance(organizerId);
      let attendanceChanged = false;
      for (const session of records.sessions) {
        const sessionId = String(session?.id || '').trim();
        if (!sessionId || String(session?.organizerId || '') !== organizerId) continue;
        const participants = Array.isArray(session?.participants) ? session.participants : [];
        if (!participants.length) continue;
        const existingBucket = attendance.sessions?.[sessionId];
        const previousParticipantCount = Array.isArray(existingBucket?.participants)
          ? existingBucket.participants.length
          : 0;
        const bucket = getAttendanceBucket(attendance,sessionId,[]);
        if (mergeAttendanceRoster(bucket,participants) || bucket.participants.length !== previousParticipantCount) {
          attendanceChanged = true;
        }
      }
      if (attendanceChanged) await saveOrganizerAttendance(organizerId,attendance);

      return sendJson(res, 200, {
        ok:true,accepted:true,revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,
        unchanged:JSON.stringify(sharedCloudRecords)===JSON.stringify(records),
        playerIds:(Array.isArray(sharedCloudRecords?.players) ? sharedCloudRecords.players : [])
          .map(player => ({cloudId:String(player?.cloudId ?? player?.id ?? ''),ppmId:registeredPlayerIdOf(player)}))
          .filter(item => item.cloudId && item.ppmId)
      });
    } catch (err) { return sendJson(res, err.statusCode || 500, {ok:false,error:err.statusCode===413?'Payload too large':err.message||'Unable to save Registered Player Cloud records'}); }
  }
  // Register a player profile in the shared cloud and immediately add it to
  // the live queue belonging to the organizer selected by this registration link.
  if (url.pathname === '/api/register-player' && req.method === 'POST') {
    const registrationAttempt = rateLimitRecord(`player-registration:${requestClientIp(req)}`, 120, 10 * 60 * 1000, true);
    if (!registrationAttempt.allowed) return sendRateLimited(res, registrationAttempt.retryAfter, 'Too many registration attempts from this network. Please wait before trying again.');
    try {
      const body = await readBody(req, 16 * 1024);
      const name = String(body?.name || '').normalize('NFC').trim().replace(/\s+/g, ' ');
      const nickname = String(body?.nickname || '').normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 80);
      const gender = String(body?.gender || '');
      const category = String(body?.category || '').toUpperCase();
      const requestedAvatarId = String(body?.avatarId || '').trim();
      const avatarId = normalizeAvatarId(requestedAvatarId) || fallbackAvatarIdForPlayer({name,gender});
      const requestedScope = String(url.searchParams.get('organizer') || body?.organizerId || '').trim();
      if (!requestedScope) return sendJson(res, 400, {ok:false,error:'Organizer-specific registration link required. Please scan the QR code or use the link provided by your organizer.'});
      const organizerId = accountByPublicIdentifier(requestedScope)?.id || null;
      if (!organizerId) return sendJson(res, 400, {ok:false,error:'Organizer link is invalid or inactive. Ask the organizer for an updated registration link.'});

      const requestedSessionId = String(url.searchParams.get('session') || body?.sessionId || '').trim();
      // The active organizer session is authoritative. Do not let a modified or
      // stale public URL switch a live DUPR session into non-DUPR registration.
      const isDuprSession = isDuprRegistrationSessionState(getOrganizerAppEntry(organizerId, requestedSessionId)?.state);
      const duprId = isDuprSession ? String(body?.duprId || '').trim().toUpperCase() : '';
      const selfRating = isDuprSession ? String(body?.selfRating || '').trim() : '';

      // Existing Registered Player Cloud profiles can check in without creating
      // another cloud record. Resolve every profile detail server-side by cloudId.
      if (body?.checkInExisting === true) {
        const requestedCloudId = String(body?.cloudId ?? '').trim();
        if (!requestedCloudId) return sendJson(res,400,{ok:false,error:'Select a player from Registered Player Cloud before checking in.'});
        return await withRegisteredPlayerCommitLock(() => withOrganizerAppStateWriteLock(organizerId, async () => {
          let registrationSessionStatus = getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId);
          if (!registrationSessionStatus.active) return sendJson(res,409,registrationSessionUnavailableResponse(registrationSessionStatus));

          const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
          const currentPlayers = Array.isArray(currentRecords.players) ? currentRecords.players : [];
          const currentCloudPlayer = currentPlayers.find(player => String(player?.cloudId ?? '').trim() === requestedCloudId);
          if (!currentCloudPlayer) return sendJson(res,404,{ok:false,error:'This player is no longer available in Registered Player Cloud. Refresh the page and select the player again.'});

          // Keep the cloud record canonical for fields that may be stored under
          // older aliases, while accepting the editable form values on check-in.
          const playerName = String(currentCloudPlayer.name || '').normalize('NFC').trim().replace(/\s+/g,' ');
          const normalizeCloudGender = value => {
            const token = String(value || '').trim().toLowerCase();
            return ['male','m','man','men'].includes(token) ? 'Male'
              : ['female','f','woman','women'].includes(token) ? 'Female' : '';
          };
          const normalizeCloudCategory = value => {
            const token = String(value || '').trim().toUpperCase().replace(/[^A-Z]/g,'');
            if (/^(BEG|BEGINNER|BEGINNERS)/.test(token)) return 'BEG';
            if (/^(NOV|NOVICE|NOVICES)/.test(token)) return 'NOV';
            if (/^(INT|INTERMEDIATE)/.test(token)) return 'INT';
            if (/^(ADV|ADVANCE|ADVANCED)/.test(token)) return 'ADV';
            if (/^(EXP|EXPERT|EXPERTS)/.test(token)) return 'EXP';
            return '';
          };
          const savedGender = [currentCloudPlayer.gender,currentCloudPlayer.sex,currentCloudPlayer.playerGender,currentCloudPlayer.player_gender]
            .map(normalizeCloudGender).find(Boolean) || '';
          const savedCategory = [currentCloudPlayer.category,currentCloudPlayer.skill,currentCloudPlayer.level,currentCloudPlayer.skillLevel,currentCloudPlayer.skill_level,currentCloudPlayer.playerCategory,currentCloudPlayer.player_category]
            .map(normalizeCloudCategory).find(Boolean) || '';
          const nickname = String(body?.nickname ?? currentCloudPlayer.nickname ?? '').normalize('NFC').trim().replace(/\s+/g,' ').slice(0,80);
          const gender = body?.gender !== undefined ? normalizeCloudGender(body.gender) : savedGender;
          const category = body?.category !== undefined ? normalizeCloudCategory(body.category) : savedCategory;
          const avatarId = normalizeAvatarId(currentCloudPlayer.avatarId ?? currentCloudPlayer.avatarID ?? currentCloudPlayer.avatar_id) || fallbackAvatarIdForPlayer({name:playerName,gender});
          const playerDuprId = isDuprSession ? duprId : registeredCloudDuprId(currentCloudPlayer);
          const playerSelfRating = isDuprSession ? selfRating : registeredCloudSelfRating(currentCloudPlayer);
          if (!playerName || playerName.length > 120) return sendJson(res,400,{ok:false,error:'The selected cloud player has an invalid name. Ask the organizer to review this profile.'});
          if (!gender) return sendJson(res,400,{ok:false,error:'This player profile is missing a valid gender. Ask the organizer to update Registered Player Cloud.'});
          if (!['BEG','NOV','INT','ADV','EXP'].includes(category)) return sendJson(res,400,{ok:false,error:'This player profile is missing a valid skill level. Ask the organizer to update Registered Player Cloud.'});
          if (isDuprSession && !playerDuprId) return sendJson(res,400,{ok:false,error:'DUPR ID is required for this DUPR session. Enter the player’s 6-character DUPR ID before checking in.'});
          if (isDuprSession && !/^[A-Z0-9]{6}$/.test(playerDuprId)) return sendJson(res,400,{ok:false,error:'DUPR ID must contain exactly 6 letters or numbers (for example, 1A2B3C).'});
          if (isDuprSession && playerSelfRating && !/^\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?$/.test(playerSelfRating)) return sendJson(res,400,{ok:false,error:'Enter self rating as a number or a numeric range, such as 2.5/4.0.'});

          registrationSessionStatus = getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId);
          if (!registrationSessionStatus.active) return sendJson(res,409,registrationSessionUnavailableResponse(registrationSessionStatus));
          const organizerEntry = getOrganizerAppEntry(organizerId, requestedSessionId);
          const organizerState = organizerEntry?.state ? JSON.parse(JSON.stringify(organizerEntry.state)) : null;
          if (!organizerState || organizerState.sessionActive !== true || getSessionId(organizerState) !== registrationSessionStatus.sessionId) {
            return sendJson(res,409,registrationSessionUnavailableResponse(getOrganizerRegistrationSessionStatus(organizerId,requestedSessionId)));
          }
          organizerState.players = Array.isArray(organizerState.players) ? organizerState.players : [];
          organizerState.left = Array.isArray(organizerState.left) ? organizerState.left : [];
          organizerState.queue = Array.isArray(organizerState.queue) ? organizerState.queue : [];
          const alreadyInOrganizerSession = [...organizerState.players,...organizerState.left].find(player =>
            String(player?.registeredCloudId || '').trim() === requestedCloudId
            || normalizePlayerName(player?.name) === normalizePlayerName(playerName)
          );
          if (alreadyInOrganizerSession) {
            return sendJson(res,409,{ok:false,duplicate:true,duplicateType:'organizerQueue',error:`${playerName} is already in this organizer’s live session.`,player:{name:playerName}});
          }
          if (isDuprSession) {
            const duplicateDupr = currentPlayers.find(player =>
              String(player?.cloudId ?? '').trim() !== requestedCloudId
              && registeredCloudDuprId(player) === playerDuprId
            );
            if (duplicateDupr) {
              return sendJson(res,409,{ok:false,duplicate:true,duplicateType:'duprId',error:`This DUPR ID: ${playerDuprId} is already registered under the name: ${duplicateDupr.name}.`,player:{name:duplicateDupr.name,duprId:playerDuprId}});
            }
          }

          let nextPlayerId = Math.max(1,Math.floor(Number(organizerState.nextPlayer) || 1));
          const occupiedIds = new Set([...organizerState.players,...organizerState.left].map(player => String(player?.id)));
          while (occupiedIds.has(String(nextPlayerId))) nextPlayerId += 1;
          const now = Date.now();
          const checkedInAt = new Date(now).toISOString();
          // Save the edited profile fields back into Registered Player Cloud.
          // DUPR ID and self rating are included only in an active DUPR session;
          // non-DUPR check-ins leave those cloud fields untouched.
          const nextCloudRecords = JSON.parse(JSON.stringify(currentRecords));
          nextCloudRecords.players = Array.isArray(nextCloudRecords.players) ? nextCloudRecords.players : [];
          const cloudPlayer = nextCloudRecords.players.find(player => String(player?.cloudId ?? '').trim() === requestedCloudId);
          if (!cloudPlayer) return sendJson(res,404,{ok:false,error:'This player is no longer available in Registered Player Cloud. Refresh the page and select the player again.'});
          cloudPlayer.nickname = nickname;
          cloudPlayer.gender = gender;
          cloudPlayer.category = category;
          if (isDuprSession) {
            cloudPlayer.duprId = playerDuprId;
            cloudPlayer.selfRating = playerSelfRating;
          }
          const queuePlayer = {
            id:nextPlayerId,name:playerName,nickname,wins:Number(cloudPlayer.wins) || 0,court:null,gender,category,avatarId,
            duprId:playerDuprId,selfRating:playerSelfRating,queuedAt:now,checkInTimestamp:now,waitingSince:now,registeredCloudId:cloudPlayer.cloudId,ppmId:cloudPlayer.ppmId||''
          };
          organizerState.players.push(queuePlayer);
          if (!organizerState.queue.some(id => String(id) === String(nextPlayerId))) organizerState.queue.push(nextPlayerId);
          organizerState.nextPlayer = nextPlayerId + 1;
          organizerState.sessionMetrics = organizerState.sessionMetrics && typeof organizerState.sessionMetrics === 'object'
            ? {...organizerState.sessionMetrics} : {cloudCheckins:0,newRegistered:0};
          organizerState.sessionMetrics.cloudCheckins = (Number(organizerState.sessionMetrics.cloudCheckins) || 0) + 1;
          organizerState.sessionMetrics.newRegistered = Number(organizerState.sessionMetrics.newRegistered) || 0;

          const nextOrganizerEntry = {revision:(Number(organizerEntry.revision) || 0) + 1,updatedAt:checkedInAt,clientId:'registration-page',state:organizerState};
          const previousCloudRecords = sharedCloudRecords;
          const previousCloudRevision = sharedCloudRevision;
          const previousCloudUpdatedAt = sharedCloudUpdatedAt;
          const previousCloudClientId = sharedCloudClientId;
          sharedCloudRecords = nextCloudRecords;
          sharedCloudRevision += 1;
          sharedCloudUpdatedAt = checkedInAt;
          sharedCloudClientId = 'registration-page';
          // Keep this value in the enclosing check-in scope: it is needed
          // after persistence to update the in-memory organizer state and
          // broadcast the completed check-in to connected devices.
          const storedOrganizerEntry = buildOrganizerAppStorageEntry(organizerId,nextOrganizerEntry,requestedSessionId);
          try {
            // Persist the profile update and this organizer's queue entry
            // together (one transaction on database-backed deployments).
            await persistSharedCloudRecords([{
              key:`app-state:${organizerId}`,
              filePath:organizerDataPath('app-state',organizerId),
              value:storedOrganizerEntry
            }]);
          } catch (error) {
            sharedCloudRecords = previousCloudRecords;
            sharedCloudRevision = previousCloudRevision;
            sharedCloudUpdatedAt = previousCloudUpdatedAt;
            sharedCloudClientId = previousCloudClientId;
            throw error;
          }
          organizerAppStates.set(organizerId,storedOrganizerEntry);
          broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
          broadcastNamedEvent('app-state',{revision:nextOrganizerEntry.revision,updatedAt:nextOrganizerEntry.updatedAt,clientId:nextOrganizerEntry.clientId,state:nextOrganizerEntry.state,organizerId},organizerId,requestedSessionId);
          // Return a minimal player payload. A cloud profile may include an
          // uploaded avatar data URL, which the check-in page does not need.
          return sendJson(res,200,{ok:true,player:{cloudId:cloudPlayer.cloudId,ppmId:cloudPlayer.ppmId,name:playerName,nickname,gender,category,duprId:playerDuprId,selfRating:playerSelfRating},queuePlayer:{id:queuePlayer.id,ppmId:queuePlayer.ppmId,name:queuePlayer.name,registeredCloudId:queuePlayer.registeredCloudId,nickname,gender,category,duprId:playerDuprId,selfRating:playerSelfRating,queuedAt:queuePlayer.queuedAt,checkInTimestamp:queuePlayer.checkInTimestamp,waitingSince:queuePlayer.waitingSince},queued:true,queuePosition:organizerState.queue.length,cloudOnly:false,cloudCount:sharedCloudRecords.players.length,cloudRevision:sharedCloudRevision,appRevision:nextOrganizerEntry.revision,organizerId,checkIn:true,profileUpdated:true});
        }));
      }

      if (!name || name.length > 120) return sendJson(res, 400, {ok:false,error:'Please enter a name (maximum 120 characters).'});
      if (!['Male','Female'].includes(gender)) return sendJson(res, 400, {ok:false,error:'Please select Male or Female.'});
      if (!['BEG','NOV','INT','ADV','EXP'].includes(category)) return sendJson(res, 400, {ok:false,error:'Please select a skill level.'});
      const initialRegistrationSessionStatus = getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId);
      if (!initialRegistrationSessionStatus.active) return sendJson(res, 409, registrationSessionUnavailableResponse(initialRegistrationSessionStatus));
      if (isDuprSession && !duprId) return sendJson(res, 400, {ok:false,error:'DUPR ID is required for this DUPR session. Enter the player’s 6-character DUPR ID.'});
      if (isDuprSession && !/^[A-Z0-9]{6}$/.test(duprId)) return sendJson(res, 400, {ok:false,error:'DUPR ID must contain exactly 6 letters or numbers (for example, 1A2B3C).'});
      if (isDuprSession && selfRating && !/^\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?$/.test(selfRating)) return sendJson(res, 400, {ok:false,error:'Enter self rating as a number or a numeric range, such as 2.5/4.0.'});

      // Serialize Registered Player Cloud creation and the organizer queue
      // write together, with the same lock used by normal queue autosaves.
      return await withRegisteredPlayerCommitLock(() => withOrganizerAppStateWriteLock(organizerId, async () => {
        let registrationSessionStatus = getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId);
        if (!registrationSessionStatus.active) return sendJson(res, 409, registrationSessionUnavailableResponse(registrationSessionStatus));

        const currentRecords = sharedCloudRecords || {players:[],logs:[],sessions:[]};
        const currentPlayers = Array.isArray(currentRecords.players) ? currentRecords.players : [];
        const duplicateDupr = isDuprSession && duprId
          ? currentPlayers.find(player => registeredCloudDuprId(player) === duprId)
          : null;
        if (duplicateDupr) {
          const registeredId = registeredCloudDuprId(duplicateDupr) || duprId;
          return sendJson(res, 409, {ok:false,duplicate:true,duplicateType:'duprId',error:`This DUPR ID: ${duprId} is already registered under the name: ${duplicateDupr.name}.`,player:{name:duplicateDupr.name,duprId:registeredId}});
        }
        const duplicate = currentPlayers.find(player => registeredPlayerNameMatches(player, name));
        if (duplicate) return sendJson(res, 409, {ok:false,duplicate:true,duplicateType:'name',error:`This name already belongs to the registered player ${duplicate.name}. Select the existing player instead of creating another record.`,player:{name:duplicate.name}});

        registrationSessionStatus = getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId);
        if (!registrationSessionStatus.active) return sendJson(res, 409, registrationSessionUnavailableResponse(registrationSessionStatus));
        const organizerEntry = getOrganizerAppEntry(organizerId, requestedSessionId);
        const organizerState = organizerEntry?.state ? JSON.parse(JSON.stringify(organizerEntry.state)) : null;
        if (!organizerState || organizerState.sessionActive !== true || getSessionId(organizerState) !== registrationSessionStatus.sessionId) {
          return sendJson(res, 409, registrationSessionUnavailableResponse(getOrganizerRegistrationSessionStatus(organizerId, requestedSessionId)));
        }
        organizerState.players = Array.isArray(organizerState.players) ? organizerState.players : [];
        organizerState.left = Array.isArray(organizerState.left) ? organizerState.left : [];
        organizerState.queue = Array.isArray(organizerState.queue) ? organizerState.queue : [];
        const alreadyInOrganizerSession = [...organizerState.players, ...organizerState.left].find(player =>
          normalizePlayerName(player?.name) === normalizePlayerName(name)
        );
        if (alreadyInOrganizerSession) {
          return sendJson(res, 409, {ok:false,duplicate:true,duplicateType:'organizerQueue',error:`${alreadyInOrganizerSession.name} is already in this organizer’s live session.`,player:{name:alreadyInOrganizerSession.name}});
        }

        const records = JSON.parse(JSON.stringify(currentRecords));
        records.players = Array.isArray(records.players) ? records.players : [];
        records.logs = Array.isArray(records.logs) ? records.logs : [];
        records.sessions = Array.isArray(records.sessions) ? records.sessions : [];
        const registeredAt = new Date().toISOString();
        const now = Date.now();
        const cloudId = now + Math.floor(Math.random() * 100000);
        const cloudPlayer = {cloudId,registeredAt,name,nickname,gender,category,avatarId,duprId,selfRating,matches:0,wins:0,losses:0};
        records.players.push(cloudPlayer);
        records.nextPpmSequence = ensureRegisteredPlayerIds(records.players, currentRecords.nextPpmSequence);

        let nextPlayerId = Math.max(1, Math.floor(Number(organizerState.nextPlayer) || 1));
        const occupiedIds = new Set([...organizerState.players, ...organizerState.left].map(player => String(player?.id)));
        while (occupiedIds.has(String(nextPlayerId))) nextPlayerId += 1;
        const queuePlayer = {
          id:nextPlayerId,name,nickname,wins:0,court:null,gender,category,avatarId,duprId,selfRating,
          queuedAt:now,checkInTimestamp:now,waitingSince:now,registeredCloudId:cloudId,ppmId:cloudPlayer.ppmId
        };
        organizerState.players.push(queuePlayer);
        if (!organizerState.queue.some(id => String(id) === String(nextPlayerId))) organizerState.queue.push(nextPlayerId);
        organizerState.nextPlayer = nextPlayerId + 1;
        organizerState.sessionMetrics = organizerState.sessionMetrics && typeof organizerState.sessionMetrics === 'object'
          ? {...organizerState.sessionMetrics} : {cloudCheckins:0,newRegistered:0};
        organizerState.sessionMetrics.cloudCheckins = Number(organizerState.sessionMetrics.cloudCheckins) || 0;
        organizerState.sessionMetrics.newRegistered = (Number(organizerState.sessionMetrics.newRegistered) || 0) + 1;

        const nextOrganizerEntry = {revision:(Number(organizerEntry.revision) || 0) + 1,updatedAt:registeredAt,clientId:'registration-page',state:organizerState};
        sharedCloudRecords = records;
        sharedCloudRevision += 1;
        sharedCloudUpdatedAt = registeredAt;
        sharedCloudClientId = 'registration-page';
        const storedOrganizerEntry = buildOrganizerAppStorageEntry(organizerId,nextOrganizerEntry,requestedSessionId);
        await persistSharedCloudRecords([{
          key:`app-state:${organizerId}`,
          filePath:organizerDataPath('app-state',organizerId),
          value:storedOrganizerEntry
        }]);
        organizerAppStates.set(organizerId,storedOrganizerEntry);
        broadcastNamedEvent('cloud-records',{revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords});
        broadcastNamedEvent('app-state',{revision:nextOrganizerEntry.revision,updatedAt:nextOrganizerEntry.updatedAt,clientId:nextOrganizerEntry.clientId,state:nextOrganizerEntry.state,organizerId},organizerId,requestedSessionId);
        return sendJson(res, 200, {ok:true,player:cloudPlayer,queuePlayer,queued:true,queuePosition:organizerState.queue.length,cloudOnly:false,cloudCount:sharedCloudRecords.players.length,cloudRevision:sharedCloudRevision,appRevision:nextOrganizerEntry.revision,organizerId});
      }));
    } catch (err) {
      return sendJson(res, err.statusCode || 500, {ok:false,error:err.statusCode===413?'Payload too large':err.message||'Unable to register player'});
    }
  }

  if (url.pathname === '/api/live-theme' && req.method === 'POST') {
    try {
      const body = await readBody(req, 4096);
      if (!body || (body.theme !== 'light' && body.theme !== 'night')) return sendJson(res, 400, {ok:false,error:'Invalid Live View theme'});
      liveTheme = body.theme;
      await saveStoredBatch([{key:'live-theme', filePath:THEME_FILE, value:{theme:liveTheme,updatedAt:new Date().toISOString()}}]);
      broadcastTheme();
      return sendJson(res, 200, {ok:true,theme:liveTheme});
    } catch (err) { return sendJson(res, 500, {ok:false,error:'Unable to save Live View theme'}); }
  }
  // Public Live View gets only the match fields needed to render its history.
  // The full organizer app-state endpoint remains private; this narrow endpoint
  // exposes no queue, DUPR, check-in, attendance, or private player-profile data.
  if (url.pathname === '/api/live-match-history' && req.method === 'GET') {
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    const organizerId = requestedScope
      ? (accountByPublicIdentifier(requestedScope)?.id || null)
      : resolveOrganizerId(req,url,null,true);
    if (requestedScope && !organizerId) return sendJson(res,404,{ok:false,error:'Organizer account was not found or is inactive.'});
    if (!organizerId) return sendJson(res,404,{ok:false,error:'Live match history is not available for this page.'});

    const limit = rateLimitRecord(`live-match-history:${requestClientIp(req)}:${organizerId}`,90,60*1000,true);
    if (!limit.allowed) return sendRateLimited(res,limit.retryAfter,'Too many match-history requests. Please wait and retry.');

    const requestedSessionId = String(url.searchParams.get('session') || '').trim().slice(0,160);
    const liveSnapshot = getOrganizerLiveState(organizerId,requestedSessionId);
    const sessionId = requestedSessionId || getSessionId(liveSnapshot);
    if (!liveSnapshot || !sessionId || getSessionId(liveSnapshot) !== sessionId) {
      return sendJson(res,503,{ok:false,error:'The live session is not ready yet.'});
    }

    const entry = getOrganizerAppEntry(organizerId,sessionId);
    const state = entry?.state;
    const isAvailable = !!state && getSessionId(state) === sessionId &&
      state.sessionActive === true && !isEndedSessionState(state) &&
      liveSnapshot.active === true &&
      state.liveMatchesEnabled !== false && liveSnapshot.liveMatchesEnabled !== false;
    if (!isAvailable) {
      return sendJson(res,409,{ok:false,error:'Live matches are currently unavailable.'});
    }

    const publicMatchLog = log => {
      const teamPlayers = side => (Array.isArray(log?.[`${side}Players`]) ? log[`${side}Players`] : [])
        .slice(0,4)
        .map(player => ({
          id:player?.id == null ? null : String(player.id).slice(0,100),
          name:String(player?.name || '').slice(0,120),
          nickname:String(player?.nickname || '').slice(0,80)
        }));
      const teamNames = (side, snapshots) => {
        const stored = Array.isArray(log?.[`${side}Names`]) ? log[`${side}Names`] : [];
        const source = stored.length ? stored : snapshots.map(player => player.name || player.nickname || '');
        return source.slice(0,4).map(name => String(name || '').slice(0,120));
      };
      const team1Players = teamPlayers('team1');
      const team2Players = teamPlayers('team2');
      return {
        id:log?.id == null ? '' : String(log.id).slice(0,100),
        court:String(log?.court || (log?.courtNumber ? `Court ${log.courtNumber}` : 'Court')).slice(0,100),
        courtNumber:Number(log?.courtNumber) || null,
        winner:String(log?.winner || '').slice(0,300),
        loser:String(log?.loser || '').slice(0,300),
        winnerTeam:[1,2].includes(Number(log?.winnerTeam)) ? Number(log.winnerTeam) : null,
        team1Ids:(Array.isArray(log?.team1Ids) ? log.team1Ids : []).slice(0,4).map(id => id == null ? '' : String(id).slice(0,100)),
        team2Ids:(Array.isArray(log?.team2Ids) ? log.team2Ids : []).slice(0,4).map(id => id == null ? '' : String(id).slice(0,100)),
        team1Names:teamNames('team1',team1Players),
        team2Names:teamNames('team2',team2Players),
        team1Players,
        team2Players,
        recordingMode:log?.recordingMode === 'win-only' ? 'win-only' : 'score',
        score:String(log?.score ?? '').slice(0,30),
        startedAt:typeof log?.startedAt === 'string' ? log.startedAt.slice(0,80) : null,
        endedAt:typeof log?.endedAt === 'string' ? log.endedAt.slice(0,80) : null,
        duration:String(log?.duration || '').slice(0,40)
      };
    };

    const logs = (Array.isArray(state.logs) ? state.logs : []).map(publicMatchLog);
    return sendJson(res,200,{
      ok:true,
      revision:Number(entry.revision) || 0,
      updatedAt:entry.updatedAt || null,
      state:{
        sessionId,
        sessionActive:true,
        liveMatchesEnabled:true,
        logs
      }
    });
  }

  if (url.pathname === '/api/live-state' && req.method === 'GET') {
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    // A QR/shared Live View URL is explicitly scoped to its organizer. Honor
    // that scope even if this browser has a different organizer login cookie.
    const organizerId = requestedScope ? (accountByPublicIdentifier(requestedScope)?.id || null) : resolveOrganizerId(req,url,null,true);
    if (requestedScope && !organizerId) return sendJson(res,404,{ok:false,error:'Organizer account was not found or is inactive.'});
    const requestedSessionId = String(url.searchParams.get('session') || '').trim();
    const organizer = organizerId ? accountById(organizerId) : null;
    const scopedLiveState = publicLiveStateSnapshot(getOrganizerLiveState(organizerId,requestedSessionId));
    const liveState = enrichLiveStateAvatars(enrichLiveStateLockedPartners(scopedLiveState, organizerId,requestedSessionId));
    const profileDetails = organizer ? organizerProfileDetailsFor(organizer) : {background:null,notes:'',reclubUrl:null,facebookUrl:null};
    const profileStats = organizer ? organizerLiveProfileStatsFor(organizerId) : {registeredPlayerCount:0,recordedMatchCount:0,sessionCount:0};
    return sendJson(res, 200, {
      ok:true,state:liveState,organizerId,
      organizerName:organizer ? String(organizer.displayName || organizer.username) : null,
      organizerLogo:organizer ? organizerLogoFor(organizer) : null,
      organizerBackground:profileDetails.background,
      organizerNotes:profileDetails.notes,
      organizerReclubUrl:profileDetails.reclubUrl,
      organizerFacebookUrl:profileDetails.facebookUrl,
      organizerProfileStats:profileStats
    });
  }
  if (url.pathname === '/api/live-state' && req.method === 'POST') {
    try {
      const auth = getAuthSession(req);
      if (auth?.role !== 'organizer') return sendJson(res, 401, {ok:false,error:'Organizer login required.'});
      const organizerId = auth.organizerId;
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.sessionName !== 'string') return sendJson(res, 400, {ok:false,error:'Invalid live view state'});
      const requestedSessionId = String(url.searchParams.get('session') || getSessionId(body) || '').trim();
      if (!requestedSessionId || (getSessionId(body) && getSessionId(body) !== requestedSessionId)) return sendJson(res,400,{ok:false,error:'A matching live session ID is required.'});
      const authoritativeAppState = getOrganizerAppEntry(organizerId,requestedSessionId).state;
      if (authoritativeAppState) {
        const authoritativeId = getSessionId(authoritativeAppState);
        const postedId = getSessionId(body);
        const authoritativeActive = authoritativeAppState.sessionActive === true;
        const postedActive = body.active === true;
        if ((authoritativeId && postedId !== authoritativeId) ||
            (!authoritativeId && postedId && (authoritativeActive || isEndedSessionState(authoritativeAppState))) ||
            postedActive !== authoritativeActive) {
          return sendJson(res, 409, {ok:false,staleSession:true,error:'Live View update belongs to an older session'});
        }
      }
      // Only public display fields should be submitted by the browser publisher.
      const snapshot = {
        sessionName: String(body.sessionName).slice(0,200),
        sessionId: getSessionId(body) || null,
        active: !!body.active,
        recordScores: body.recordScores === true,
        liveRankingEnabled: body.liveRankingEnabled !== false,
        liveMatchesEnabled: body.liveMatchesEnabled !== false,
        updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString(),
        playerCount: Math.max(0,Number(body.playerCount)||0),
        // Keep the queue timestamps in the shared state. Live View uses these
        // exact values to calculate each player's waiting duration on every device.
        queue: Array.isArray(body.queue) ? body.queue.slice(0,500).map(p=>{
          const queuedAt = normalizeTimestamp(p?.queuedAt);
          const waitingSince = normalizeTimestamp(p?.waitingSince) || queuedAt;
          return {id:p?.id,name:String(p?.name||'Player').slice(0,120),nickname:String(p?.nickname||'').slice(0,80),gender:String(p?.gender||'').slice(0,20),category:String(p?.category||'').slice(0,10),avatarId:resolveLiveAvatarId(p),queuedAt,waitingSince};
        }) : [],
        courts: Array.isArray(body.courts) ? body.courts.slice(0,100).map(c=>({id:c?.id,name:String(c?.name||'Court').slice(0,100),number:Number(c?.number)||null,waitingOnly:!!c?.waitingOnly,playing:!!c?.playing,start:c?.start||null,target:Math.max(1,Number(c?.target)||11),winBy:Math.max(1,Number(c?.winBy)||1),players:Array.isArray(c?.players)?c.players.slice(0,4).map(p=>p?({id:p.id,name:String(p.name||'Player').slice(0,120),nickname:String(p.nickname||'').slice(0,80),gender:String(p.gender||'').slice(0,20),category:String(p.category||'').slice(0,10),avatarId:resolveLiveAvatarId(p)}):null):[],team1:Array.isArray(c?.team1)?c.team1.slice(0,2).map(p=>p?({id:p.id,name:String(p.name||'Player').slice(0,120),nickname:String(p.nickname||'').slice(0,80),gender:String(p.gender||'').slice(0,20),category:String(p.category||'').slice(0,10),avatarId:resolveLiveAvatarId(p)}):null):[],team2:Array.isArray(c?.team2)?c.team2.slice(0,2).map(p=>p?({id:p.id,name:String(p.name||'Player').slice(0,120),nickname:String(p.nickname||'').slice(0,80),gender:String(p.gender||'').slice(0,20),category:String(p.category||'').slice(0,10),avatarId:resolveLiveAvatarId(p)}):null):[],scores:Array.isArray(c?.scores)?c.scores.slice(0,2).map(n=>Math.max(0,Number(n)||0)):[0,0]})) : [],
        activeCourtCount:Math.max(0,Number(body.activeCourtCount)||0), readyCourtCount:Math.max(0,Number(body.readyCourtCount)||0), courtCount:Math.max(0,Number(body.courtCount)||0), waitingCourtCount:Math.max(0,Number(body.waitingCourtCount)||0), matchCount:Math.max(0,Number(body.matchCount)||0),
        // Keep the ranking in the published snapshot. Without this allowlisted
        // field, the server silently discarded the ranking created by script.js,
        // so Live View showed an empty ranking after deployment.
        ranking:Array.isArray(body.ranking)?body.ranking.slice(0,500).map((p,index)=>({
          position:Math.max(1,Number(p?.position)||index+1),
          id:p?.id==null?null:String(p.id).slice(0,100),
          name:String(p?.name||'Player').slice(0,120),
          nickname:String(p?.nickname||'').slice(0,80),
          gender:String(p?.gender||'').slice(0,20),
          category:String(p?.category||'').slice(0,10),
          avatarId:resolveLiveAvatarId(p),
          matches:Math.max(0,Number(p?.matches)||0),
          wins:Math.max(0,Number(p?.wins)||0),
          losses:Math.max(0,Number(p?.losses)||0),
          winRate:Math.max(0,Math.min(100,Number(p?.winRate)||0)),
          totalSeconds:Math.max(0,Number(p?.totalSeconds)||0),
          playing:!!p?.playing,
          lockedIn:p?.lockedIn===true,
          lockedPartnerName:String(p?.lockedPartnerName||'').slice(0,80),
          lockedPartnerFullName:String(p?.lockedPartnerFullName||'').slice(0,160)
        })) : [],
        eventRules:{target:Math.max(1,Number(body.eventRules?.target)||11),winBy:Math.max(1,Number(body.eventRules?.winBy)||1),type:String(body.eventRules?.type||'Doubles').slice(0,30)},
        recentMatches:Array.isArray(body.recentMatches)?body.recentMatches.slice(0,12).map(m=>({id:m?.id,court:String(m?.court||'Court').slice(0,100),winner:String(m?.winner||'').slice(0,300),loser:String(m?.loser||'').slice(0,300),score:String(m?.score||'').slice(0,30),endedAt:m?.endedAt||null,duration:String(m?.duration||'').slice(0,40)})):[]
      };
      // Treat the normalized court list as the source of truth for court counters;
      // never trust a separately published count that may be stale.
      const regularCourts = snapshot.courts.filter(c => !c.waitingOnly);
      snapshot.activeCourtCount = regularCourts.filter(c => c.playing).length;
      snapshot.readyCourtCount = regularCourts.filter(c => !c.playing).length;
      snapshot.courtCount = regularCourts.length;
      snapshot.waitingCourtCount = snapshot.courts.filter(c => c.waitingOnly).length;
      if (authoritativeAppState && isEndedSessionState(authoritativeAppState)) {
        snapshot.active = false;
        snapshot.recordScores = false;
        snapshot.liveRankingEnabled = false;
        snapshot.liveMatchesEnabled = false;
        snapshot.playerCount = 0;
        snapshot.queue = [];
        snapshot.courts = [];
        snapshot.activeCourtCount = 0;
        snapshot.readyCourtCount = 0;
        snapshot.courtCount = 0;
        snapshot.waitingCourtCount = 0;
        snapshot.matchCount = 0;
        snapshot.ranking = [];
        snapshot.recentMatches = [];
      }

      // Heartbeats and the public Live View snapshot are isolated per organizer.
      const previousState = getOrganizerLiveState(organizerId,requestedSessionId);
      if (previousState) {
        const previousComparable = {...previousState};
        const nextComparable = {...snapshot};
        delete previousComparable.updatedAt;
        delete nextComparable.updatedAt;
        if (JSON.stringify(previousComparable) === JSON.stringify(nextComparable)) {
          snapshot.updatedAt = snapshot.updatedAt || new Date().toISOString();
          if (organizerId) { const storedSnapshot = buildOrganizerLiveStorageEntry(organizerId,snapshot,requestedSessionId); organizerLiveStates.set(organizerId,storedSnapshot); }
          else latestState = snapshot;
          return sendJson(res, 200, {ok:true,updatedAt:snapshot.updatedAt,unchanged:true});
        }
      }
      if (organizerId) {
        await saveOrganizerLiveState(organizerId,snapshot,requestedSessionId);
        const latestAppState = getOrganizerAppEntry(organizerId,requestedSessionId).state;
        const stillAuthoritative = getOrganizerLiveState(organizerId,requestedSessionId) === snapshot &&
          (!latestAppState || (getSessionId(latestAppState) === getSessionId(snapshot) && (latestAppState.sessionActive === true) === (snapshot.active === true)));
        if (stillAuthoritative) broadcast(snapshot,organizerId,requestedSessionId);
      } else {
        await persistState(snapshot);
      }
      return sendJson(res, 200, {ok:true,updatedAt:snapshot.updatedAt,organizerId});
    } catch (err) { return sendJson(res, err.statusCode || 500, {ok:false,error:err.statusCode===413?'Payload too large':err.message||'Unable to save live state'}); }
  }
  if (url.pathname === '/api/shared-events' && req.method === 'GET') {
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    const auth = getAuthSession(req);
    const publicScope = !!requestedScope;
    const organizerId = publicScope
      ? (accountByPublicIdentifier(requestedScope)?.id || null)
      : (auth?.role === 'organizer' ? auth.organizerId : null);
    if (publicScope && !organizerId) return sendJson(res,404,{ok:false,error:'Organizer account was not found or is inactive.'});
    if (!organizerId) return sendJson(res,401,{ok:false,error:'An organizer-specific registration link or organizer login is required.'});
    const streamLimit = rateLimitRecord(`shared-stream:${requestClientIp(req)}`, 120, 60 * 1000, true);
    if (!streamLimit.allowed) return sendRateLimited(res, streamLimit.retryAfter, 'Too many live data connections. Please wait and retry.');
    res.writeHead(200, {'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store, no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 5000\n\n');
    const requestedSessionId = String(url.searchParams.get('session') || '').trim();
    const appEntry = getOrganizerAppEntry(organizerId,requestedSessionId);
    const initialAppPayload = {...appEntry,organizerId};
    const initialCloudPayload = {revision:sharedCloudRevision,updatedAt:sharedCloudUpdatedAt,clientId:sharedCloudClientId,records:sharedCloudRecords};
    res.write(`event: app-state\ndata: ${JSON.stringify(publicScope ? publicSharedEventPayload('app-state', initialAppPayload) : initialAppPayload)}\n\n`);
    if (sharedCloudRecords) res.write(`event: cloud-records\ndata: ${JSON.stringify(publicScope ? publicSharedEventPayload('cloud-records', initialCloudPayload) : initialCloudPayload)}\n\n`);
    sharedSubscribers.add(res);
    sharedSubscriberScopes.set(res,organizerId || null);
    sharedSubscriberSessionScopes.set(res,requestedSessionId);
    sharedSubscriberPublic.set(res,publicScope);
    const heartbeat = setInterval(()=>{try{res.write(': keep-alive\n\n');}catch(_){cleanup();}},20000);
    const cleanup = () => { clearInterval(heartbeat); sharedSubscribers.delete(res); sharedSubscriberScopes.delete(res); sharedSubscriberSessionScopes.delete(res); sharedSubscriberPublic.delete(res); };
    res.on('close', cleanup);
    res.on('error', cleanup);
    req.on('aborted', cleanup);
    return;
  }
  if (url.pathname === '/api/live-events' && req.method === 'GET') {
    const requestedScope = String(url.searchParams.get('organizer') || '').trim();
    // Match the HTTP snapshot lookup so EventSource never subscribes to another
    // organizer's queue just because the browser has a login cookie.
    const organizerId = requestedScope ? (accountByPublicIdentifier(requestedScope)?.id || null) : resolveOrganizerId(req,url,null,true);
    if (requestedScope && !organizerId) return sendJson(res,404,{ok:false,error:'Organizer account was not found or is inactive.'});
    res.writeHead(200, {'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.write('retry: 2000\n\n');
    const requestedSessionId = String(url.searchParams.get('session') || '').trim();
    const scopedState = getOrganizerLiveState(organizerId,requestedSessionId);
    if (scopedState) res.write(`event: live-state\ndata: ${JSON.stringify(enrichLiveStateAvatars(enrichLiveStateLockedPartners(publicLiveStateSnapshot(scopedState), organizerId,requestedSessionId)))}\n\n`);
    res.write(`event: live-theme\ndata: ${liveTheme}\n\n`);
    subscribers.add(res);
    liveSubscriberScopes.set(res,organizerId || null);
    liveSubscriberSessionScopes.set(res,requestedSessionId);
    const heartbeat = setInterval(()=>{try{res.write(': keep-alive\n\n');}catch(_){cleanup();}},20000);
    const cleanup = () => { clearInterval(heartbeat); subscribers.delete(res); liveSubscriberScopes.delete(res); liveSubscriberSessionScopes.delete(res); };
    res.on('close', cleanup);
    res.on('error', cleanup);
    req.on('aborted', cleanup);
    return;
  }
  if (isSessionImportApi) {
    res.setHeader('Allow','POST, OPTIONS');
    console.warn(`[session-import] Rejected ${req.method} ${url.pathname} on build ${APP_BUILD_VERSION}`);
    return sendJson(res,405,{ok:false,error:'The Open Play session import endpoint accepts POST requests only.',build:APP_BUILD_VERSION,capabilities:{sessionImport:true}});
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res,405,{ok:false,error:'Method not allowed'});
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch (_) { return sendJson(res,400,{ok:false,error:'Invalid path'}); }
  // Compatibility redirects for previously deployed pages that may still
  // request assets from the old folders. Current pages request root files.
  const oldFolderJsPath = pathname.match(/^\/js\/([a-z0-9_-]+\.js)$/i);
  if (oldFolderJsPath) return setRedirect(res, `/${oldFolderJsPath[1].toLowerCase()}${url.search || ''}`);
  const oldFolderCssPath = pathname.match(/^\/css\/([a-z0-9_-]+\.css)$/i);
  if (oldFolderCssPath) return setRedirect(res, `/${oldFolderCssPath[1].toLowerCase()}${url.search || ''}`);
  const oldFolderAvatarPath = pathname.match(/^\/avatarProfile\/(registration-avatar-(?:0[1-9]|1[0-9]|2[01])\.png)$/);
  if (oldFolderAvatarPath) return setRedirect(res, `/${oldFolderAvatarPath[1]}`);
  // Root-level browser assets are explicitly allowlisted below. The two
  // import/maintenance scripts at the root are intentionally not public.
  const avatarAssetPath = pathname.match(/^\/(registration-avatar-(?:0[1-9]|1[0-9]|2[01])\.png)$/);
  const cssAssetPath = pathname.match(/^\/([a-z0-9_-]+\.css)$/i);
  const jsAssetPath = pathname.match(/^\/([a-z0-9_-]+\.js)$/i);
  // Canonical extensionless page URLs. Keep the legacy .html URLs working
  // through redirects so old bookmarks and QR codes continue to resolve.
  const cleanPageRoutes = new Map([
    ['/','index.html'],
    ['/manage','dashboard.html'],
    ['/panel','panel.html'],
    ['/queueing','queueing.html'],
    ['/session','session.html'],
    ['/registration','Registration.html'],
    ['/live','live.html']
  ]);
  const legacyPageRedirects = new Map([
    ['/index.html','/'],
    ['/dashboard','/manage'],
    ['/dashboard.html','/manage'],
    ['/husay-manager.html','/manage'],
    ['/panel.html','/panel'],
    ['/queueing.html','/queueing'],
    ['/session.html','/session'],
    ['/registration.html','/registration'],
    ['/live.html','/live']
  ]);
  if (pathname.length > 1 && pathname.endsWith('/')) return setRedirect(res, `${pathname.replace(/\/+$/, '')}${url.search || ''}`);
  const normalizedPath = pathname.toLowerCase();
  const legacyOrganizerLivePath = pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/live\.html$/i);
  if (legacyOrganizerLivePath) {
    if (!accountBySlug(legacyOrganizerLivePath[1])) return sendJson(res,404,{ok:false,error:'Organizer Live View link was not found or is inactive.'});
    return setRedirect(res, `/${legacyOrganizerLivePath[1]}/live${url.search || ''}`);
  }
  const legacyOrganizerRegistrationPath = pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/registration\.html$/i);
  if (legacyOrganizerRegistrationPath) {
    if (!accountBySlug(legacyOrganizerRegistrationPath[1])) return sendJson(res,404,{ok:false,error:'Organizer registration link was not found or is inactive.'});
    return setRedirect(res, `/${legacyOrganizerRegistrationPath[1]}/registration${url.search || ''}`);
  }
  if (legacyPageRedirects.has(normalizedPath)) {
    return setRedirect(res, `${legacyPageRedirects.get(normalizedPath)}${url.search || ''}`);
  }
  const organizerLivePath = pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/live$/i);
  if (organizerLivePath && !accountBySlug(organizerLivePath[1])) return sendJson(res,404,{ok:false,error:'Organizer Live View link was not found or is inactive.'});
  const organizerRegistrationPath = pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/registration$/i);
  if (organizerRegistrationPath && !accountBySlug(organizerRegistrationPath[1])) return sendJson(res,404,{ok:false,error:'Organizer registration link was not found or is inactive.'});
  const isOrganizerLivePath = !!organizerLivePath;
  const isOrganizerRegistrationPath = !!organizerRegistrationPath;
  const routeFile = cleanPageRoutes.get(normalizedPath);
  const name = avatarAssetPath
    ? avatarAssetPath[1]
    : (cssAssetPath ? cssAssetPath[1].toLowerCase() : (jsAssetPath ? jsAssetPath[1].toLowerCase() : (isOrganizerLivePath ? 'live.html' : (isOrganizerRegistrationPath ? 'Registration.html' : (routeFile || path.basename(pathname))))));
  if (!allowedFiles.has(name) || pathname.includes('..') || (pathname.includes('/') && pathname !== `/${name}` && !routeFile && !isOrganizerLivePath && !isOrganizerRegistrationPath)) return sendJson(res,404,{ok:false,error:'Not found'});
  // Enforce login on the server before protected HTML is sent. The signed
  // HttpOnly role cookie is shared by same-origin pages in this browser profile;
  // another device/browser has no cookie and must authenticate separately.
  if (name === 'panel.html' && !isPanelAuthenticated(req)) {
    return setRedirect(res, '/?next=panel');
  }
  if (name === 'dashboard.html' && !hasRoleSession(req, 'organizer')) {
    return setRedirect(res, '/?next=manage');
  }
  if ((name === 'session.html' || name === 'queueing.html') && !isAuthenticated(req)) {
    const next = `${name === 'queueing.html' ? 'queueing' : 'session'}${url.search || ''}`;
    return setRedirect(res, `/?next=${encodeURIComponent(next)}`);
  }
  const filePath = path.join(ROOT,name);
  try {
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) return sendJson(res,404,{ok:false,error:'Not found'});
    const extension=path.extname(filePath).toLowerCase();
    const mutableAsset=['.html','.js','.css'].includes(extension);
    const noStorePage = ['index.html','panel.html','session.html','queueing.html','live.html','Registration.html','dashboard.html'].includes(name);
    const cacheControl = noStorePage ? 'private, no-store, max-age=0' : (mutableAsset ? 'no-cache, must-revalidate' : 'public, max-age=300');
    res.writeHead(200, {'Content-Type':MIME[extension]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':cacheControl,'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'});
    if(req.method==='HEAD')return res.end();
    fs.createReadStream(filePath).pipe(res);
  } catch (_) { return sendJson(res,404,{ok:false,error:'Not found'}); }
}

(async()=>{
  try {
    if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is required in production. Configure a persistent PostgreSQL database before deployment.');
    }
    await initializeStorage();

    const savedAccounts = await loadStored('organizer-accounts', ORGANIZERS_FILE);
    const savedClubSequence = await loadStored('club-id-sequence', CLUB_ID_SEQUENCE_FILE);
    nextClubIdSequence = Math.max(1, Number(savedClubSequence?.next) || 1);
    organizerAccounts = Array.isArray(savedAccounts) ? savedAccounts.filter(account => account && typeof account === 'object' && account.id && account.username && account.passwordHash) : [];
    let accountsChanged = !Array.isArray(savedAccounts);
    if (ensureOrganizerClubIds()) accountsChanged = true;
    for (const account of organizerAccounts) {
      if (ensureOrganizerSlug(account)) accountsChanged = true;
    }
    for (const account of organizerAccounts) {
      const status = String(account.approvalStatus || '').trim().toLowerCase();
      const source = organizerCreatedBy(account);
      const legacyPreCutover = isLegacyPreApprovalAccount(account);

      // Older versions recorded approvedAt only when an administrator used the
      // confirmation action. Preserve those real approvals as an explicit marker.
      if (status === 'approved' && account.approvedAt && account.adminApproved !== true) {
        account.adminApproved = true;
        account.approvalConfirmedAt = account.approvalConfirmedAt || account.approvedAt;
        account.approvalConfirmedBy = account.approvalConfirmedBy || 'previous-admin-confirmation';
        accountsChanged = true;
      }

      if (status === 'rejected') {
        if (account.active !== false || account.adminApproved !== false) accountsChanged = true;
        account.active = false;
        account.adminApproved = false;
        continue;
      }
      if (status === 'pending') {
        if (account.active !== false || account.adminApproved !== false) accountsChanged = true;
        account.active = false;
        account.adminApproved = false;
        account.applicationSubmittedAt = account.applicationSubmittedAt || account.createdAt || new Date().toISOString();
        continue;
      }
      if (isAdminCreatedAccount(account)) {
        if (!status) { account.approvalStatus = 'approved'; accountsChanged = true; }
        account.adminApproved = true;
        if (account.active === undefined) { account.active = true; accountsChanged = true; }
        continue;
      }
      if (account.adminApproved === true) {
        if (status !== 'approved') { account.approvalStatus = 'approved'; accountsChanged = true; }
        continue;
      }
      if (legacyPreCutover) {
        // Preserve existing accounts that predate the approval feature, but make
        // their grandfathered status explicit so future requests cannot infer it.
        account.approvalStatus = 'approved';
        account.adminApproved = true;
        account.approvedAt = account.approvedAt || account.createdAt || new Date().toISOString();
        account.approvalConfirmedAt = account.approvalConfirmedAt || account.approvedAt;
        account.approvalConfirmedBy = account.approvalConfirmedBy || 'legacy-account-migration';
        accountsChanged = true;
        continue;
      }

      // Every self-registration after the cutover (or with ambiguous date data)
      // remains pending until this panel writes adminApproved=true explicitly.
      if (account.approvalStatus !== 'pending' || account.active !== false || account.adminApproved !== false || !account.applicationSubmittedAt) accountsChanged = true;
      account.approvalStatus = 'pending';
      account.active = false;
      account.adminApproved = false;
      account.approvedAt = null;
      account.approvalConfirmedAt = null;
      account.approvalConfirmedBy = null;
      account.applicationSubmittedAt = account.applicationSubmittedAt || account.createdAt || new Date().toISOString();
    }
    if (AUTH_USERNAME && AUTH_PASSWORD && !accountByUsername(AUTH_USERNAME)) {
      const legacyAccount = makeOrganizerRecord(AUTH_USERNAME,AUTH_PASSWORD,AUTH_USERNAME,'legacy-environment');
      legacyAccount.slug = uniqueOrganizerSlug(legacyAccount.displayName, legacyAccount.username, legacyAccount.id);
      organizerAccounts.push(legacyAccount);
      accountsChanged = true;
    }
    const accountEntries = [];
    if (accountsChanged) accountEntries.push({key:'organizer-accounts',filePath:ORGANIZERS_FILE,value:organizerAccounts});
    if (accountsChanged || Number(savedClubSequence?.next) !== Number(nextClubIdSequence)) {
      accountEntries.push({key:'club-id-sequence',filePath:CLUB_ID_SEQUENCE_FILE,value:clubIdSequenceRecord()});
    }
    if (accountEntries.length) await saveStoredBatch(accountEntries);

    const savedRegisteredCourtsDirectory = await loadStored('registered-courts-directory', REGISTERED_COURTS_FILE);
    registeredCourtsDirectory = Array.isArray(savedRegisteredCourtsDirectory)
      ? savedRegisteredCourtsDirectory.filter(court => court && typeof court === 'object' && court.id)
      : [];
    let registeredCourtsChanged = !Array.isArray(savedRegisteredCourtsDirectory);
    for (const account of organizerAccounts) {
      const legacyCourts = Array.isArray(account.registeredCourts) ? account.registeredCourts : [];
      for (const legacyCourt of legacyCourts) {
        if (!legacyCourt || typeof legacyCourt !== 'object' || !legacyCourt.id) continue;
        const existingIndex = registeredCourtsDirectory.findIndex(court => String(court.id) === String(legacyCourt.id));
        if (existingIndex < 0) {
          registeredCourtsDirectory.push({
            ...legacyCourt,
            ownerId:String(account.id),
            ownerName:String(account.displayName || account.username || 'Organizer'),
            ownerSlug:String(account.slug || '')
          });
          registeredCourtsChanged = true;
          continue;
        }
        const existing = registeredCourtsDirectory[existingIndex];
        if (!existing.ownerId) {
          registeredCourtsDirectory[existingIndex] = {
            ...existing,
            ownerId:String(account.id),
            ownerName:String(account.displayName || account.username || 'Organizer'),
            ownerSlug:String(account.slug || '')
          };
          registeredCourtsChanged = true;
        }
      }
    }
    if (registeredCourtsChanged) await persistRegisteredCourtsDirectory();

    const loadedLiveState = await loadStored('live-state', DATA_FILE);
    latestState = withoutOpgFields(loadedLiveState);
    if (loadedLiveState && JSON.stringify(latestState) !== JSON.stringify(loadedLiveState)) {
      await saveStoredBatch([{key:'live-state',filePath:DATA_FILE,value:latestState}]);
    }
    const savedTheme = await loadStored('live-theme', THEME_FILE);
    if (savedTheme && (savedTheme.theme === 'light' || savedTheme.theme === 'night')) liveTheme = savedTheme.theme;

    const savedApp = await loadStored('app-state', APP_STATE_FILE);
    if (savedApp && savedApp.state && typeof savedApp.state === 'object') {
      const cleanedSavedApp = {...savedApp,state:withoutOpgFields(savedApp.state)};
      if (JSON.stringify(cleanedSavedApp) !== JSON.stringify(savedApp)) {
        await saveStoredBatch([{key:'app-state',filePath:APP_STATE_FILE,value:cleanedSavedApp}]);
      }
      sharedAppState = cleanedSavedApp.state;
      if (typeof sharedAppState.liveRankingEnabled !== 'boolean') sharedAppState.liveRankingEnabled = latestState?.liveRankingEnabled !== false;
      if (typeof sharedAppState.liveMatchesEnabled !== 'boolean') sharedAppState.liveMatchesEnabled = latestState?.liveMatchesEnabled !== false;
      sharedAppRevision = Math.max(0, Number(savedApp.revision) || 1);
      sharedAppUpdatedAt = savedApp.updatedAt || null;
      sharedAppClientId = savedApp.clientId || null;
    }

    for (const account of organizerAccounts) {
      const orgApp = await loadStored(`app-state:${account.id}`,organizerDataPath('app-state',account.id));
      if (orgApp && typeof orgApp === 'object' && orgApp.state && typeof orgApp.state === 'object') {
        const cleanedSessionEntries = Object.fromEntries(Object.entries(orgApp.sessionEntries && typeof orgApp.sessionEntries === 'object' ? orgApp.sessionEntries : {})
          .filter(([,entry]) => entry && typeof entry === 'object')
          .map(([sessionId,entry]) => [sessionId,{...entry,state:entry.state && typeof entry.state === 'object' ? withoutOpgFields(entry.state) : entry.state}]));
        const cleanedOrgApp = {...orgApp,state:withoutOpgFields(orgApp.state),sessionEntries:cleanedSessionEntries};
        if (JSON.stringify(cleanedOrgApp) !== JSON.stringify(orgApp)) await saveOrganizerAppState(account.id,cleanedOrgApp);
        else organizerAppStates.set(account.id,cleanedOrgApp);
      }
      const orgLive = await loadStored(`live-state:${account.id}`,organizerDataPath('live-state',account.id));
      if (orgLive && typeof orgLive === 'object') {
        const cleanedLiveSessionEntries = Object.fromEntries(Object.entries(orgLive.sessionEntries && typeof orgLive.sessionEntries === 'object' ? orgLive.sessionEntries : {})
          .filter(([,entry]) => entry && typeof entry === 'object')
          .map(([sessionId,entry]) => [sessionId,withoutOpgFields(entry)]));
        const cleanedOrgLive = {...withoutOpgFields(orgLive),sessionEntries:cleanedLiveSessionEntries};
        if (JSON.stringify(cleanedOrgLive) !== JSON.stringify(orgLive)) await saveOrganizerLiveState(account.id,cleanedOrgLive);
        else organizerLiveStates.set(account.id,cleanedOrgLive);
      }
      const orgAttendance = await loadStored(`dashboard-attendance:${account.id}`,organizerDataPath('dashboard-attendance',account.id));
      if (orgAttendance && typeof orgAttendance === 'object') organizerAttendanceRecords.set(account.id,orgAttendance);
      const deletedSessions = await loadStored(`deleted-sessions:${account.id}`,organizerDataPath('deleted-sessions',account.id));
      if (deletedSessions && typeof deletedSessions === 'object' && !Array.isArray(deletedSessions)) {
        organizerDeletedSessions.set(account.id,deletedSessions);
      }
      const sessionBackups = await loadStored(`session-backups:${account.id}`,organizerDataPath('session-backups',account.id));
      if (Array.isArray(sessionBackups)) organizerSessionBackups.set(account.id,sessionBackups);
    }
    const migrationTarget = (AUTH_USERNAME && accountByUsername(AUTH_USERNAME)) || getDefaultOrganizer();
    if (migrationTarget && !organizerAppStates.has(migrationTarget.id) && savedApp?.state && typeof savedApp.state === 'object') {
      const migrated = {revision:Math.max(0,Number(savedApp.revision)||1),updatedAt:savedApp.updatedAt||new Date().toISOString(),clientId:savedApp.clientId||'legacy-migration',state:sharedAppState || withoutOpgFields(savedApp.state)};
      organizerAppStates.set(migrationTarget.id,migrated);
      await saveOrganizerAppState(migrationTarget.id,migrated);
    }
    if (migrationTarget && !organizerLiveStates.has(migrationTarget.id) && latestState && typeof latestState === 'object') {
      organizerLiveStates.set(migrationTarget.id,latestState);
      await saveOrganizerLiveState(migrationTarget.id,latestState);
    }

    // Reconcile each persisted Live View snapshot independently on startup.
    // A previous build may have saved one queue state but missed its Live View
    // write; repairing one session must never replace another session's view.
    for (const account of organizerAccounts) {
      const storedApp = organizerAppStates.get(account.id) || defaultAppEntry();
      const appEntries = [storedApp,...Object.values(storedApp.sessionEntries || {})];
      for (const appEntry of appEntries) {
        const appState = appEntry?.state;
        const sessionId = getSessionId(appState);
        if (!appState || typeof appState !== 'object' || !sessionId) continue;
        const liveState = getOrganizerLiveState(account.id,sessionId);
        const identityMismatch = !!(getSessionId(appState) || getSessionId(liveState)) && getSessionId(appState) !== getSessionId(liveState);
        const activityMismatch = !!liveState && (appState.sessionActive === true) !== (liveState.active === true);
        const nameMismatch = !!(liveState && appState.sessionActive === true && liveState.sessionName && appState.sessionName && String(liveState.sessionName) !== String(appState.sessionName));
        if (isEndedSessionState(appState) || identityMismatch || activityMismatch || nameMismatch || (!liveState && appState.sessionActive === true)) {
          const reconciled = makeSessionTransitionLiveSnapshot(appState, liveState, appEntry.updatedAt || new Date().toISOString());
          await saveOrganizerLiveState(account.id,reconciled,sessionId);
        }
      }
    }

    const savedCloud = await loadStored('cloud-records', CLOUD_RECORDS_FILE);
    let savedCsvPlayers = await loadRegisteredPlayersCsv();
    const hasSavedCloudRecords = !!(savedCloud && savedCloud.records && typeof savedCloud.records === 'object');
    if (hasSavedCloudRecords || savedCsvPlayers !== null || dbPool) {
      const legacyRecords = hasSavedCloudRecords ? savedCloud.records : {};

      // A PostgreSQL-backed deployment can have the cloud-records row while
      // missing the separate CSV profile row. In that state the cloud envelope
      // intentionally contains records.players=[] (profiles are stored in the
      // CSV key), so silently preferring it would hide every registered player.
      // Only seed from the packaged CSV when the database key itself is absent
      // and the legacy cloud envelope has no player profiles to migrate.
      if (dbPool && savedCsvPlayers === null && (!Array.isArray(legacyRecords.players) || legacyRecords.players.length === 0)) {
        try {
          const csvKey = await dbPool.query('SELECT 1 FROM pickle_point_storage WHERE storage_key = $1', ['registered-player-csv']);
          if (!csvKey.rows.length) {
            const packagedCsvPath = path.join(ROOT,'data','registered-players.csv');
            const packagedCsv = parseRegisteredPlayersCsv(await fs.promises.readFile(packagedCsvPath,'utf8'));
            if (Array.isArray(packagedCsv) && packagedCsv.length) {
              savedCsvPlayers = packagedCsv;
              console.warn(`Storage migration: restored ${packagedCsv.length} registered player profiles from the packaged CSV snapshot.`);
            }
          }
        } catch (csvRecoveryError) {
          console.warn('Storage migration: bundled registered-player CSV was not available:',csvRecoveryError?.message || csvRecoveryError);
        }
      }

      sharedCloudRecords = {
        players:(savedCsvPlayers !== null ? savedCsvPlayers : (Array.isArray(legacyRecords.players) ? legacyRecords.players : [])).map(withoutOpgFields),
        logs:Array.isArray(legacyRecords.logs) ? legacyRecords.logs : [],
        sessions:Array.isArray(legacyRecords.sessions) ? legacyRecords.sessions : [],
        nextPpmSequence:Math.max(1, Math.floor(Number(legacyRecords.nextPpmSequence) || 1))
      };
      sharedCloudRevision = Math.max(0, Number(savedCloud?.revision) || 1);
      sharedCloudUpdatedAt = savedCloud?.updatedAt || null;
      sharedCloudClientId = savedCloud?.clientId || null;

      // Some database-backed deployments already have a cloud-records row
      // containing session summaries but fewer match rows than the saved
      // matchCount. Restore only the missing rows for those same session IDs
      // from the bundled legacy snapshot, de-duplicating by stable match ID.
      // This deliberately does not invent logs for a session whose backup has
      // no matching records, and it does not import sessions absent from the DB.
      if (dbPool) {
        try {
          const packagedCloudPath = path.join(ROOT,'data','registered-player-cloud.json');
          const packagedCloud = JSON.parse(await fs.promises.readFile(packagedCloudPath,'utf8'));
          const backupLogs = Array.isArray(packagedCloud?.records?.logs) ? packagedCloud.records.logs : [];
          const backupLogsBySession = new Map();
          for (const log of backupLogs) {
            const sessionId = String(log?.sessionId || '').trim();
            if (!sessionId) continue;
            if (!backupLogsBySession.has(sessionId)) backupLogsBySession.set(sessionId,[]);
            backupLogsBySession.get(sessionId).push(log);
          }
          const currentLogsBySession = new Map();
          for (const log of sharedCloudRecords.logs) {
            const sessionId = String(log?.sessionId || '').trim();
            if (!sessionId) continue;
            if (!currentLogsBySession.has(sessionId)) currentLogsBySession.set(sessionId,[]);
            currentLogsBySession.get(sessionId).push(log);
          }
          const restoredLogKeys = new Set();
          for (const log of sharedCloudRecords.logs) {
            const sessionId = String(log?.sessionId || '').trim();
            if (!sessionId) continue;
            restoredLogKeys.add(`${sessionId}|${String(log?.id ?? '')}`);
          }
          for (const session of sharedCloudRecords.sessions) {
            const sessionId = String(session?.id || '').trim();
            const expectedCount = Math.max(0,Number(session?.matchCount) || 0);
            if (!sessionId || expectedCount <= (currentLogsBySession.get(sessionId) || []).length) continue;
            const backupForSession = backupLogsBySession.get(sessionId) || [];
            if (!backupForSession.length) continue;
            let addedForSession = 0;
            for (let index = 0; index < backupForSession.length; index += 1) {
              const rawLog = backupForSession[index];
              const stableId = String(rawLog?.id ?? `log-${index + 1}`);
              const key = `${sessionId}|${stableId}`;
              if (restoredLogKeys.has(key)) continue;
              const logOrganizerId = String(rawLog?.organizerId || session?.organizerId || '');
              const sessionOrganizerId = String(session?.organizerId || '');
              if (logOrganizerId && sessionOrganizerId && logOrganizerId !== sessionOrganizerId) continue;
              sharedCloudRecords.logs.push({
                ...withoutOpgFields(rawLog),
                id:rawLog?.id ?? `log-${index + 1}`,
                sessionId,
                organizerId:logOrganizerId || sessionOrganizerId,
                sessionName:String(rawLog?.sessionName || session?.sessionName || 'Open Play Session')
              });
              restoredLogKeys.add(key);
              addedForSession += 1;
            }
            if (addedForSession) {
              const restoredTotal = (currentLogsBySession.get(sessionId) || []).length + addedForSession;
              session.matchCount = Math.max(expectedCount,restoredTotal);
              console.warn(`Storage migration: restored ${addedForSession} missing match logs for session ${sessionId} from the packaged cloud snapshot.`);
            }
          }
        } catch (matchRecoveryError) {
          console.warn('Storage migration: bundled match-log recovery was not available:',matchRecoveryError?.message || matchRecoveryError);
        }
      }

      // Make the user-confirmed/strongly linked legacy names resolve to the
      // current permanent player profile on every device.
      ensureRegisteredPlayerIds(sharedCloudRecords.players, sharedCloudRecords.nextPpmSequence);
      ensureHistoricalPlayerAliases(sharedCloudRecords.players);
      // Migrate legacy player details from JSON/PostgreSQL into CSV and remove
      // them from the legacy cloud envelope. CSV becomes the canonical profile store.
      await persistSharedCloudRecords();

      // Resolve historical match/attendance snapshots to permanent PPM IDs and
      // keep the visible names synchronized with each current registered profile.
      let historicalCloudChanged = repairHistoricalPlayerLinksInCloudRecords();
      if (repairKnownPlayerNamesInCloudRecords()) historicalCloudChanged = true;
      if (historicalCloudChanged) await persistSharedCloudRecords();
      for (const [organizerId, attendance] of organizerAttendanceRecords.entries()) {
        const attendanceChanged = repairHistoricalPlayerLinksInAttendance(attendance) || repairKnownPlayerNamesInAttendance(attendance);
        if (attendanceChanged) await saveOrganizerAttendance(organizerId,attendance);
      }
    }
  } catch (err) {
    console.error('Unable to initialize persistent storage:', err);
    process.exit(1);
  }
  const server=http.createServer((req,res)=>{handle(req,res).catch(err=>{console.error('Request error:',err);if(!res.headersSent)sendJson(res,500,{ok:false,error:'Internal server error'});else res.end();});});
  server.headersTimeout = 15000;
  server.requestTimeout = 30000;
  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 1000;
  server.listen(PORT,HOST,()=>console.log(`Pickle Point Match running at http://localhost:${PORT}\nLive View: http://localhost:${PORT}/live\nFor another device on the same Wi-Fi, use this computer's local IP address.`));
  const shutdown=()=>{
    for(const res of subscribers){try{res.end();}catch(_){}}
    for(const res of sharedSubscribers){try{res.end();}catch(_){}}
    sharedSubscribers.clear();
    sharedSubscriberScopes.clear();
    sharedSubscriberSessionScopes.clear();
    sharedSubscriberPublic.clear();
    liveSubscriberScopes.clear();
    liveSubscriberSessionScopes.clear();
    server.close(async()=>{
      if (dbPool) { try { await dbPool.end(); } catch (_) {} }
      process.exit(0);
    });
    setTimeout(()=>process.exit(0),1000).unref();
  };
  process.on('SIGINT',shutdown);process.on('SIGTERM',shutdown);
})();
