'use strict';

/*
 * HUSAY DINKERS management dashboard
 * This UI reads and mutates the existing Pickle Point Match queueing system.
 * It deliberately does not create a parallel player/session database.
 */

const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 14h3M8 17h6"/>',
  users: '<path d="M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20M9.5 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM17 11a3 3 0 1 0 0-6M17 14.5a4 4 0 0 1 4 4V20"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H3v2a4 4 0 0 0 4 4M17 6h4v2a4 4 0 0 1-4 4"/>',
  chart: '<path d="M4 20V11h4v9M10 20V4h4v16M16 20v-7h4v7M2 20h20"/>',
  pin: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  report: '<path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8M8 8h3"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"/>',
  search: '<circle cx="10.8" cy="10.8" r="7.2"/><path d="m16.2 16.2 4.3 4.3"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 19h16"/>',
  logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 17v3h16v-3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  edit: '<path d="m14 5 5 5M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  court: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M12 3v18M3 8h4v8H3M21 8h-4v8h4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/>',
  filter: '<path d="M4 5h16M7 12h10M10 19h4"/>',
  refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 1M4 17l2 1a7 7 0 0 0 12.5-3"/>'
};

const DEFAULT_DASHBOARD_FILTERS = Object.freeze({
  sessionStatus: 'all',
  playerCategory: 'all',
  playerMetric: 'all',
  rankingCategory: 'all',
  rankingSession: 'all',
  matchType: 'all'
});

// Player Rankings optional columns. Rank and Player remain permanently visible.
// The organizer's requested default is every optional column ON except Check-in Time.
const DEFAULT_RANKING_COLUMN_VISIBILITY = Object.freeze({
  category: true,
  duprId: true,
  gameDuration: true,
  checkInTime: false,
  wins: true,
  losses: true,
  matches: true,
  winRate: true
});
const RANKING_COLUMN_DEFINITIONS = Object.freeze([
  { key: 'category', label: 'Category', header: 'Skill Category', widthWeight: 1.10 },
  { key: 'duprId', label: 'DUPR ID', header: 'DUPR ID', widthWeight: 1.20 },
  { key: 'gameDuration', label: 'Game Duration', header: 'Game Duration', widthWeight: 1.25 },
  { key: 'checkInTime', label: 'Check-in Time', header: 'Check-in Time', widthWeight: 1.30 },
  { key: 'wins', label: 'Wins', header: 'Wins', widthWeight: 0.72 },
  { key: 'losses', label: 'Losses', header: 'Losses', widthWeight: 0.72 },
  { key: 'matches', label: 'Matches', header: 'Matches', widthWeight: 0.82 },
  { key: 'winRate', label: 'Win rate', header: 'Win rate', widthWeight: 0.90 }
]);

// Organizer-controlled visibility for import/export and record-management actions.
// Every option is hidden by default until the organizer enables it in Settings.
const MENU_ACTION_FILTER_GROUPS = Object.freeze([
  { page: 'sessions', title: 'Open Play Sessions', actions: [
    { key: 'sessionsImportCsv', label: 'Import CSV' },
    { key: 'sessionsExportCsv', label: 'Export CSV' }
  ]},
  { page: 'players', title: 'Players', actions: [
    { key: 'playersImportCsv', label: 'Import CSV' },
    { key: 'playersExportCsv', label: 'Export CSV' },
    { key: 'playersEdit', label: 'Edit' },
    { key: 'playersDelete', label: 'Delete' }
  ]},
  { page: 'matches', title: 'Match Records', actions: [
    { key: 'matchesExportDuprCsv', label: 'Export DUPR CSV' }
  ]},
  { page: 'rankings', title: 'Player Rankings', actions: [
    { key: 'rankingsExport', label: 'Export' }
  ]},
  { page: 'courts', title: 'Courts & Locations', actions: [
    { key: 'courtsImportCsv', label: 'Import CSV' },
    { key: 'courtsExportCsv', label: 'Export CSV' },
    { key: 'courtsEdit', label: 'Edit' },
    { key: 'courtsDelete', label: 'Delete' }
  ]},
  { page: 'reports', title: 'Reports', actions: [
    { key: 'reportsFullBackup', label: 'Full Backup' }
  ]}
]);
const MENU_ACTION_KEYS = Object.freeze(MENU_ACTION_FILTER_GROUPS.flatMap(group => group.actions.map(action => action.key)));
function menuActionFlagEnabled(value) {
  if (value === true || value === 1) return true;
  return ['true', '1', 'yes', 'on', 'enabled'].includes(String(value ?? '').trim().toLowerCase());
}
function normalizeMenuActionVisibility(value = {}) {
  return Object.fromEntries(MENU_ACTION_KEYS.map(key => [key, menuActionFlagEnabled(value?.[key])]));
}
function menuActionVisible(key) {
  return menuActionFlagEnabled(state.organizer?.menuActionVisibility?.[key]);
}

const state = {
  page: 'dashboard',
  query: '',
  data: null,
  raw: null,
  organizer: null,
  modal: null,
  refreshRequest: 0,
  refreshController: null,
  refreshingDashboard: false,
  dataSignature: '',
  rankingDataSignature: '',
  pendingRender: false,
  navigationRequest: 0,
  pointerInteraction: false,
  eventStream: null,
  mapInstances: new Map(),
  mapResolvedLocations: new Map(),
  rankingRenderToken: 0,
  rankingRenderPlayers: [],
  rankingBasePlayers: [],
  rankingSearchText: [],
  dashboardRankingToken: 0,
  mapModalSessionId: '',
  mapIncludeRegisteredCourts: false,
  filters: { ...DEFAULT_DASHBOARD_FILTERS, rankingColumns: { ...DEFAULT_RANKING_COLUMN_VISIBILITY } }
};

let pendingPlayerImport = null;
let pendingCourtImport = null;
let pendingSessionImport = null;
let pendingDuprExport = null;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

// Dashboard-wide premium select menus. The original <select> remains in the
// DOM as the canonical form control so existing filters, FormData and change
// handlers keep their current behavior on every supported device.
let customSelectSequence = 0;
let activeCustomSelect = null;
const customSelectInstances = new WeakMap();

function customSelectSelectedLabel(select) {
  const option = select.options[select.selectedIndex];
  return option ? String(option.textContent || option.label || '').trim() : 'Select an option';
}

function syncCustomSelect(instance) {
  if (!instance || !instance.select.isConnected) return;
  const { select, trigger, label } = instance;
  const selectedLabel = customSelectSelectedLabel(select);
  label.textContent = selectedLabel || 'Select an option';
  trigger.title = selectedLabel;
  trigger.disabled = select.disabled;
  trigger.setAttribute('aria-disabled', String(select.disabled));
  trigger.setAttribute('aria-required', String(select.required));
  instance.wrapper.classList.toggle('is-disabled', select.disabled);
  if (!instance.menu.hidden) buildCustomSelectOptions(instance);
}

function buildCustomSelectOptions(instance) {
  const { select, menu, id } = instance;
  const options = [...select.options];
  const signature = options.map(option => [
    option.value,
    String(option.textContent || option.label || '').trim(),
    Boolean(option.disabled || option.parentElement?.disabled)
  ].join('\u001f')).join('\u001e');

  // Ranking session/category lists are static during ordinary filtering. Reuse
  // their existing buttons on every open instead of rebuilding the menu DOM.
  if (instance.optionSignature === signature && menu.childElementCount === options.length) {
    options.forEach((option, index) => {
      const item = menu.children[index];
      if (!item) return;
      item.disabled = Boolean(option.disabled || option.parentElement?.disabled);
      item.setAttribute('aria-selected', String(index === select.selectedIndex));
      const optionLabel = String(option.textContent || option.label || '').trim();
      const isDefault = (/^all\s+sessions$/i.test(optionLabel) || /^all\s+categor(?:y|ies)$/i.test(optionLabel))
        && index !== select.selectedIndex;
      item.classList.toggle('is-default', isDefault);
    });
    return;
  }

  menu.replaceChildren();
  options.forEach((option, index) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'custom-select-option';
    item.id = `${id}-option-${index}`;
    item.dataset.customSelectOption = '';
    item.dataset.optionIndex = String(index);
    item._customSelectInstance = instance;
    item.disabled = Boolean(option.disabled || option.parentElement?.disabled);
    item.tabIndex = -1;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(index === select.selectedIndex));
    const optionLabel = String(option.textContent || option.label || '').trim();
    const isAllSessionsDefault = /^all\s+sessions$/i.test(optionLabel);
    const isAllCategoryDefault = /^all\s+categor(?:y|ies)$/i.test(optionLabel);
    if ((isAllSessionsDefault || isAllCategoryDefault) && index !== select.selectedIndex) item.classList.add('is-default');
    const text = document.createElement('span');
    text.className = 'custom-select-option-label';
    text.textContent = optionLabel;
    const check = document.createElement('span');
    check.className = 'custom-select-option-check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML = icon('check');
    item.append(text, check);
    menu.append(item);
  });
  instance.optionSignature = signature;
}

function positionCustomSelectMenu(instance) {
  if (!instance || instance.menu.hidden || !instance.trigger.isConnected) return;
  const rect = instance.trigger.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.max(1, Math.min(viewportWidth - 20, rect.width));
  const left = Math.min(Math.max(10, rect.left), viewportWidth - width - 10);
  const below = Math.max(0, viewportHeight - rect.bottom - 12);
  const above = Math.max(0, rect.top - 12);
  const openAbove = below < 210 && above > below;
  const available = openAbove ? above : below;
  const maxHeight = Math.max(104, Math.min(320, available || viewportHeight - 24));
  instance.menu.style.left = `${left}px`;
  instance.menu.style.width = `${width}px`;
  instance.menu.style.maxHeight = `${maxHeight}px`;
  const menuHeight = Math.min(instance.menu.scrollHeight, maxHeight);
  const top = openAbove ? Math.max(10, rect.top - menuHeight - 8) : Math.min(viewportHeight - 10, rect.bottom + 8);
  instance.menu.style.top = `${top}px`;
  instance.menu.dataset.openDirection = openAbove ? 'up' : 'down';
}

function closeCustomSelect(instance = activeCustomSelect, restoreFocus = false) {
  if (!instance) return;
  instance.menu.hidden = true;
  instance.menu.remove();
  instance.trigger.setAttribute('aria-expanded', 'false');
  instance.wrapper.classList.remove('is-open');
  if (activeCustomSelect === instance) activeCustomSelect = null;
  if (restoreFocus && instance.trigger.isConnected) instance.trigger.focus({ preventScroll: true });
}

// Only one shared custom-select overlay may remain open at a time. Clean up
// stale/orphaned overlays too, in case a page was rendered while one was open.
function closeAllCustomSelectMenus(exceptInstance = null) {
  if (activeCustomSelect && activeCustomSelect !== exceptInstance) closeCustomSelect(activeCustomSelect);
  $$('.custom-select-menu').forEach(menu => {
    const instance = menu._customSelectInstance;
    if (instance && instance !== exceptInstance) closeCustomSelect(instance);
    else if (!instance && menu !== exceptInstance?.menu) { menu.hidden = true; menu.remove(); }
  });
}

function openCustomSelect(instance, focusSelected = true) {
  if (!instance || instance.select.disabled) return;
  closeAllCustomSelectMenus(instance);
  buildCustomSelectOptions(instance);
  document.body.append(instance.menu);
  instance.menu.hidden = false;
  instance.trigger.setAttribute('aria-expanded', 'true');
  instance.wrapper.classList.add('is-open');
  activeCustomSelect = instance;
  positionCustomSelectMenu(instance);
  const options = [...instance.menu.querySelectorAll('.custom-select-option:not(:disabled)')];
  const selected = options.find(button => Number(button.dataset.optionIndex) === instance.select.selectedIndex);
  const first = options[0];
  const target = focusSelected && selected ? selected : first;
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }
}

function chooseCustomSelectOption(instance, index) {
  if (!instance || instance.select.disabled) return;
  const option = instance.select.options[index];
  if (!option || option.disabled || option.parentElement?.disabled) return;
  if (instance.select.selectedIndex !== index) {
    instance.select.selectedIndex = index;
    syncCustomSelect(instance);
    instance.select.dispatchEvent(new Event('input', { bubbles: true }));
    instance.select.dispatchEvent(new Event('change', { bubbles: true }));
  }
  closeCustomSelect(instance, true);
}

function enhanceSelectControls(root = document) {
  const selects = [];
  if (root instanceof HTMLSelectElement) selects.push(root);
  if (root.querySelectorAll) selects.push(...root.querySelectorAll('select:not([data-custom-select-enhanced])'));
  selects.forEach(select => {
    if (select.dataset.customSelectEnhanced === 'true' || !select.isConnected) return;
    const id = `dashboard-select-${++customSelectSequence}`;
    const wrapper = document.createElement('div');
    const copiedClasses = [...select.classList].filter(className => className !== 'select-control');
    wrapper.className = ['select-control-shell', ...copiedClasses].join(' ');
    wrapper.dataset.customSelectShell = '';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'select-control-trigger';
    trigger.id = select.id ? `${select.id}CustomTrigger` : `${id}-trigger`;
    trigger.dataset.customSelectTrigger = '';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const describedName = select.getAttribute('aria-label') || select.labels?.[0]?.textContent?.trim() || select.id.replace(/([A-Z])/g, ' $1').trim() || 'Select an option';
    trigger.setAttribute('aria-label', describedName);
    trigger.setAttribute('aria-controls', `${id}-listbox`);
    const label = document.createElement('span');
    label.className = 'select-control-value';
    const chevron = document.createElement('span');
    chevron.className = 'select-control-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.innerHTML = '<svg viewBox="0 0 20 20" fill="none"><path d="m5.5 7.5 4.5 4.5 4.5-4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    trigger.append(label, chevron);
    const menu = document.createElement('div');
    menu.className = 'custom-select-menu';
    if (select.classList.contains('ranking-page-session-filter')) {
      menu.classList.add('custom-select-menu--ranking-page-session');
    }
    if (select.classList.contains('ranking-category-filter')) {
      menu.classList.add('custom-select-menu--ranking-category');
    }
    menu.id = `${id}-listbox`;
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', `${describedName} options`);
    const instance = { id, select, wrapper, trigger, label, menu, typeahead: '' };
    trigger._customSelectInstance = instance;
    menu._customSelectInstance = instance;
    customSelectInstances.set(select, instance);
    select.dataset.customSelectEnhanced = 'true';
    select.classList.add('select-control-native');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');
    select.parentNode.insertBefore(wrapper, select);
    wrapper.append(select, trigger);
    select.labels && [...select.labels].forEach(labelElement => { labelElement.htmlFor = trigger.id; });
    syncCustomSelect(instance);
  });
}

// Open/close and option selection are delegated so controls added by page and
// modal rendering receive the same behavior without per-menu event listeners.
document.addEventListener('click', event => {
  const insideRankingColumnFilter = event.target.closest?.('.ranking-column-filter');
  if (!insideRankingColumnFilter) {
    $$('.ranking-column-filter[open]').forEach(menu => { menu.open = false; });
  }
  const trigger = event.target.closest('[data-custom-select-trigger]');
  if (trigger) {
    const instance = trigger._customSelectInstance;
    if (!instance) return;
    event.preventDefault();
    if (!instance.menu.hidden && instance.menu.isConnected) closeCustomSelect(instance);
    else openCustomSelect(instance, true);
    return;
  }
  const option = event.target.closest('[data-custom-select-option]');
  if (option) {
    const instance = option._customSelectInstance;
    if (instance) {
      event.preventDefault();
      chooseCustomSelectOption(instance, Number(option.dataset.optionIndex));
    }
    return;
  }
  // Keep the menu open when its padding is clicked; clicks elsewhere close
  // any active or orphaned overlay.
  if (event.target.closest('.custom-select-menu')) return;
  closeAllCustomSelectMenus();
});

document.addEventListener('keydown', event => {
  const openRankingColumnFilter = $('.ranking-column-filter[open]');
  if (event.key === 'Escape' && openRankingColumnFilter) {
    event.preventDefault();
    openRankingColumnFilter.open = false;
    $('summary', openRankingColumnFilter)?.focus();
    return;
  }
  const trigger = event.target.closest?.('[data-custom-select-trigger]');
  if (trigger) {
    const instance = trigger._customSelectInstance;
    if (!instance) return;
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      if (activeCustomSelect !== instance || instance.menu.hidden) {
        openCustomSelect(instance, event.key !== 'ArrowUp');
        if (event.key === 'ArrowUp') {
          const options = [...instance.menu.querySelectorAll('.custom-select-option:not(:disabled)')];
          options.at(-1)?.focus();
        }
      } else {
        const options = [...instance.menu.querySelectorAll('.custom-select-option:not(:disabled)')];
        (event.key === 'ArrowUp' ? options.at(-1) : options[0])?.focus();
      }
    } else if (event.key === 'Escape' && activeCustomSelect === instance) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeCustomSelect(instance, true);
    }
    return;
  }
  if (!activeCustomSelect || !activeCustomSelect.menu.contains(event.target)) return;
  const instance = activeCustomSelect;
  const options = [...instance.menu.querySelectorAll('.custom-select-option:not(:disabled)')];
  const current = options.indexOf(document.activeElement);
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeCustomSelect(instance, true);
  } else if (event.key === 'Tab') {
    const scope = instance.wrapper.closest('.modal-card') || document.querySelector('#pageContent') || document;
    const candidates = [...scope.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled):not(.select-control-native),textarea:not(:disabled),[tabindex]:not([tabindex="-1"])')];
    const visibleCandidates = candidates.filter(node => node === instance.trigger || node.getClientRects().length);
    const triggerIndex = visibleCandidates.indexOf(instance.trigger);
    const nextFocus = visibleCandidates[triggerIndex + (event.shiftKey ? -1 : 1)];
    event.preventDefault();
    closeCustomSelect(instance);
    if (nextFocus) nextFocus.focus({ preventScroll: true });
    else instance.trigger.focus({ preventScroll: true });
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 :
      (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
    options[next]?.scrollIntoView({ block: 'nearest' });
  } else if (event.key === 'Enter' || event.key === ' ') {
    const selected = document.activeElement?.closest('[data-custom-select-option]');
    if (selected) {
      event.preventDefault();
      chooseCustomSelectOption(instance, Number(selected.dataset.optionIndex));
    }
  } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const key = event.key.toLocaleLowerCase();
    const start = Math.max(0, current + 1);
    const ordered = [...options.slice(start), ...options.slice(0, start)];
    const match = ordered.find(button => button.querySelector('.custom-select-option-label')?.textContent.trim().toLocaleLowerCase().startsWith(key));
    if (match) match.focus();
  }
});

document.addEventListener('change', event => {
  const instance = customSelectInstances.get(event.target);
  if (instance) syncCustomSelect(instance);
});
window.addEventListener('resize', () => { if (activeCustomSelect) positionCustomSelectMenu(activeCustomSelect); });
window.addEventListener('scroll', () => { if (activeCustomSelect) positionCustomSelectMenu(activeCustomSelect); }, true);
function registeredCourtLogo(court = {}) {
  const candidates = [court?.logo, court?.logoUrl, court?.logoData, court?.logoDataUrl, court?.imageUrl, court?.image];
  return candidates.map(value => String(value || '').trim()).find(Boolean) || '';
}
// Generic court badge used only when an older server requires a logo field
// but the imported CSV row does not contain an individual court logo.
const DEFAULT_IMPORTED_COURT_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAFSUlEQVR42u2dTWobQRCFpWZ2geCdNoZgCCEL38S3cC7gGwTfIBeIbuGbaBFCwBi80U4EslYWYch46NZ091R1188ryCK2RhrN++p1dU9Ne3s+nzcIvxFwCQAAAgAgAADCZQwevuTz8VRd6d7srraWr83W0ixgjdBewVAPQEvRLcKgDoAawW92V2s+zzQQagDIFX6N2NRQaABBPABLwrcQfC0QkkEQC8Al4SWIXgODRBDEAZASXrLopTD8ebqN/vz2/nXrFgBLwsdASImeilYwdAfAsvBjHPbXb/7/8fOn6Ot+/fjZHIKuAMTEtyp8SvRUTGHgBCFAfHniz4857K/ZsnSA8LxRI/702PmwoNoBvIg/Zv8a8ecAcblAsxpgLr7VrKcUP1YTUNcDAeL7jgDxAQDEF27/nLXA0EJ8ZL0zB4D4emKQJP6Hb19VX8yn984BqG3P0i5863g+ns5Ut5YDl/i52Q/x2yYbCwAQ/1/c/f6y2Ww2LMu343u+uzuQQkBeBKLo4w3q6ztQZn/JyaWy/+XhsdnFnJ8DxWcf9t+bQDB2G62tBwKV+BTRUnyuuL1/JR8GJvcByHUIVOLD+nkgSIk/v961EJDUABB/WUCOYymue6DIfkTaBWohmLWEsekyIPv5ITjsr98IWtAUWlQQNpkFYJ2/DoRpj2COI+Rm/dpZwQB52g8J8zbxGtG7rAMg++lgiK2DvHRYG8AWMc4jIPvtxFSX3BkBHAAOgOz37AJwADhAfvYj9MWSfkXTQAv2f6kJZfyd9ruSJauDLhaCSjuPpq+3cIvaLQAULWdWXKGqBtBc/V/qOBr/pX7HBZPE2cDgJetLMnh87fy9LLpBsC7+pazOASF2rKVu5mBl+hdr8KTK1Nh7aYMgpWeWA0gf/zm6e3OGEekQ5OhmbiWQe3y2NhtQD0CPOfv0c7TXA8GK+DgP57OA1tZsZSgISxWj1AJQWtZJdYGlBaGA7PftAugHcB4qAZB0t077jAAOAAdAeI7oXsEtZgHYG6hdUTntDpo/MAIHwBCAAAAItyGqIyh3DKSaBlLdRq45Hyk1EBwAQ4Duarl3JmlvIYcDwAH0Ry8XsLCWEQVguliwZgMiCQWj1/OJ6RfbNcTMENA6G62sZKoGQErWae4LUO8APWYElh4eNTcL4IbA2k2s3C1iVA0FXCK1egCFowAsBoDqb9L0hIAKhNh7abP+lJ6mhoDUg5y1IKSOtfR0kLnHwyke7Zbw10xEAHCzu9qO3UHPx5OqTSJeHh6jQubsEWRB/KUFILMOkOMGXub4LocAirUC66JXA6BtGCiFwYrwJdP2xVmAtukgokw/9AM4j1BKkfRVQe+RW/3DARBlAMAF7GU/HABRBgBcwFb2wwEQ5QDABexkP4kDAAI54jdxgBrKEG2iRpcggUJEv+seqGgDBH3Fr3XlVQ5APRR42TaG+nuu0SG6R1AFjVV7CmGfoP9Rcit6TdXPvg6AoUD+uE8OQG094KnzhuI6UI37LA4ACPSJT1YDUNQD3mqCUvApx31WANZCgGgnPksROD9JFIVyxWdzgJgTwA3WVftcy++st4OxWihbfHYAAIFs8ZsAAAjkis9eAyzVBKgL0gnR6pZ705aw2Jfy7gY9xW/uAHADOcJ3cQC4gSzxuzrAJSew6gYpwHu22HUHwAMIEoUXB4BFECQLLxaAJRCkw3CpjpHYTS0WgBwQpMCwVLxKbqMXD0AuCC2ByJ2taHh+Qg0ApSBQQVEzNdX04Iw6ACiAaLGmAQCMw2Dl8ThTAHCAYf05SBcAINKBDSIAAAIAINzGX6rqbMiKB0IYAAAAAElFTkSuQmCC';
const icon = (name, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
const refreshIcon = () => '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-refresh-ccw preview-icon dashboard-refresh-icon" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>';
const normalizeName = value => String(value || '').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
const normalizeDuprId = value => String(value || '').trim().replace(/^DUPR\s*:\s*/i, '').replace(/\s+/g, '').toLocaleUpperCase();
const CATEGORY_NAMES = { BEG: 'Beginner', NOV: 'Novice', INT: 'Intermediate', ADV: 'Advanced', EXP: 'Expert', BEGINNER: 'Beginner', NOVICE: 'Novice', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced', EXPERT: 'Expert' };
const CATEGORY_CODES = { Beginner: 'BEG', Novice: 'NOV', Intermediate: 'INT', Advanced: 'ADV', Expert: 'EXP' };
const categoryName = value => CATEGORY_NAMES[String(value || '').trim().toUpperCase()] || String(value || 'Unspecified');
const categoryCode = value => CATEGORY_CODES[categoryName(value)] || String(value || '').toUpperCase();
const dateObj = value => {
  if (!value) return null;
  // Date-only strings represent a Philippine calendar date, not UTC midnight.
  // Anchor them at noon in Asia/Manila to avoid a one-day shift on devices
  // whose browser timezone is different.
  const dateOnly = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) return new Date(`${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}T12:00:00+08:00`);
  return new Date(value);
};
const pad2 = value => String(value).padStart(2, '0');
const fmtDate = (value, options = { month: 'short', day: 'numeric', year: 'numeric' }) => {
  const date = dateObj(value);
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('en-PH', { ...options, timeZone: 'Asia/Manila' }).format(date)
    : '—';
};
const fmtMatchTime = value => {
  const date = dateObj(value);
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }).format(date)
    : '—';
};
const formatPlayerRegisteredOn = player => {
  const savedValue = player?.registeredAt || player?.registered_at || player?.createdAt || player?.created_at || '';
  let timestamp = 0;
  if (typeof savedValue === 'number' && Number.isFinite(savedValue) && savedValue > 0) {
    timestamp = savedValue;
  } else if (String(savedValue).trim()) {
    const text = String(savedValue).trim();
    const numeric = /^\d{10,13}$/.test(text) ? Number(text) : 0;
    if (numeric > 0) timestamp = numeric < 100000000000 ? numeric * 1000 : numeric;
    else {
      const parsed = Date.parse(text);
      if (Number.isFinite(parsed) && parsed > 0) timestamp = parsed;
    }
  }
  // Older cloud IDs were generated from Date.now(); use the embedded creation
  // time only when no explicit registration timestamp was saved.
  if (!timestamp) {
    const legacyId = Number(player?.cloudId);
    if (Number.isFinite(legacyId) && legacyId >= 1577836800000 && legacyId <= Date.now() + 600000) timestamp = legacyId;
  }
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila', month: 'short', day: 'numeric', year: 'numeric'
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true
  }).format(date);
  return `Registered on ${dateLabel} • ${timeLabel}`;
};
const formatMatchDuration = (value, startedAt, endedAt) => {
  const raw = String(value ?? '').trim();
  let totalSeconds = NaN;
  if (/^\d+:\d{2}:\d{2}$/.test(raw)) {
    const [hours, minutes, seconds] = raw.split(':').map(Number);
    totalSeconds = hours * 3600 + minutes * 60 + seconds;
  } else if (/^\d+:\d{2}$/.test(raw)) {
    const [minutes, seconds] = raw.split(':').map(Number);
    totalSeconds = minutes * 60 + seconds;
  } else if (/^\d+(?:\.\d+)?$/.test(raw)) {
    totalSeconds = Number(raw);
  }
  if (!Number.isFinite(totalSeconds)) {
    const start = dateObj(startedAt);
    const end = dateObj(endedAt);
    if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      totalSeconds = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
    }
  }
  if (!Number.isFinite(totalSeconds)) return 'Not recorded';
  totalSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)} Mins`;
};
const localDateParts = value => {
  const date = dateObj(value);
  if (!date || Number.isNaN(date.getTime())) return { date: '', time: '' };
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const part = type => parts.find(item => item.type === type)?.value || '';
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`
  };
};
const todayISO = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  const part = type => parts.find(item => item.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const initials = name => String(name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase();

function updateOrganizerProfileDisplay(organizer = {}) {
  const displayName = String(organizer.displayName || organizer.username || 'Organizer').trim();
  const username = String(organizer.username || '').trim();
  const nameElement = $('#organizerName');
  const usernameElement = $('#organizerUsername');
  const avatar = $('#organizerAvatar');
  const avatarImage = $('#organizerAvatarImage');
  const avatarFallback = $('#organizerAvatarFallback');

  if (nameElement) nameElement.textContent = displayName || 'Organizer';
  if (usernameElement) {
    usernameElement.textContent = username || 'Organizer';
    usernameElement.title = username || 'Organizer';
  }

  if (!avatar || !avatarImage || !avatarFallback) return;
  const logo = String(organizer.logo || organizer.profileImage || '').trim();
  avatarImage.onerror = () => {
    avatarImage.hidden = true;
    avatarImage.removeAttribute('src');
    avatar.classList.remove('has-logo');
    avatarFallback.hidden = false;
    avatarFallback.textContent = initials(displayName);
  };

  if (logo) {
    avatar.classList.add('has-logo');
    avatarFallback.hidden = true;
    avatarImage.hidden = false;
    if (avatarImage.src !== logo) avatarImage.src = logo;
  } else {
    avatarImage.hidden = true;
    avatarImage.removeAttribute('src');
    avatar.classList.remove('has-logo');
    avatarFallback.hidden = false;
    avatarFallback.textContent = initials(displayName);
  }
}

// Keep the interactive map focused on the Philippine archipelago.
const PH_MAP_BOUNDS = [[4.0, 115.5], [22.4, 128.6]];
const PH_MAP_CENTER = [12.8797, 121.7740];
let photonQueue = Promise.resolve();
let photonLastRequestAt = 0;
let mapLibreLoadPromise = null;


async function api(url, options = {}) {
  const config = {
    cache: 'no-store',
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) }
  };
  const response = await fetch(url, config);
  let payload = {};
  try { payload = await response.json(); } catch (_) {}
  if (response.status === 401) {
    window.location.replace(`/?next=${encodeURIComponent('manage')}`);
    throw new Error('Your organizer session has expired. Please sign in again.');
  }
  if (response.status === 405 && String(url).split('?')[0].replace(/\/+$/, '') === '/api/organizer-dashboard/sessions/import') {
    let health = null;
    try {
      const healthResponse = await fetch('/api/health', {cache:'no-store', credentials:'same-origin'});
      if (healthResponse.ok) health = await healthResponse.json();
    } catch (_) {}
    if (health?.capabilities?.sessionImport !== true) {
      const runningBuild = health?.build ? ` Detected server build: ${health.build}.` : ' The live server did not report the session-import capability.';
      throw new Error(`The dashboard files are newer than the backend currently running on Render.${runningBuild} Deploy the project files to the same Render web service and branch, with server.js and package.json in the service Root Directory. Then verify /api/health reports capabilities.sessionImport = true.`);
    }
    throw new Error(`The backend reports session-import support (build ${health.build}), but the POST was rejected with 405. Check the Render service logs and any rewrite/proxy rule for /api/organizer-dashboard/sessions/import.`);
  }
  if (!response.ok || payload?.ok === false) {
    const error = new Error(payload?.error || `Request failed (${response.status}).`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function sessionTimestampFromId(sessionId) {
  const match = String(sessionId || '').match(/^session-(\d{13})-/);
  if (!match) return null;
  const date = new Date(Number(match[1]));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function asArray(value) { return Array.isArray(value) ? value : []; }
function normalizeMapLocationCoordinates(value) {
  let source = value;
  if (typeof source === 'string') {
    try { source = JSON.parse(source); } catch (_) { return null; }
  }
  if (!source || typeof source !== 'object') return null;

  // Accept legacy coordinate formats as well as the current saved object:
  // MapLibre arrays use [longitude, latitude], while some older imports store
  // latitude/longitude as named fields or under a nested coordinates object.
  let coordinateArray = null;
  if (Array.isArray(source)) coordinateArray = source;
  else if (Array.isArray(source.coordinates)) coordinateArray = source.coordinates;
  else if (Array.isArray(source.geometry?.coordinates)) coordinateArray = source.geometry.coordinates;

  let lat = coordinateArray
    ? Number(coordinateArray[1])
    : Number(source.lat ?? source.latitude ?? source.y ?? source.location?.lat ?? source.location?.latitude);
  let lon = coordinateArray
    ? Number(coordinateArray[0])
    : Number(source.lon ?? source.lng ?? source.longitude ?? source.x ?? source.location?.lon ?? source.location?.lng ?? source.location?.longitude);

  // A previous map export/import may have stored [lat, lon] or reversed named
  // fields. Detect that exact Philippines range pattern and correct it so the
  // marker is not projected beyond the map's top-left edge.
  if (lat >= 115.5 && lat <= 128.6 && lon >= 4.0 && lon <= 22.4) {
    [lat, lon] = [lon, lat];
  }

  const countrycode = String(source.countrycode || source.countryCode || source.country_code || 'PH').toUpperCase();
  if (countrycode !== 'PH' || !Number.isFinite(lat) || !Number.isFinite(lon) || lat < 4.0 || lat > 22.4 || lon < 115.5 || lon > 128.6) return null;
  return {
    lat, lon,
    label: String(source.label || source.name || source.location?.label || '').trim(),
    countrycode: 'PH',
    source: String(source.source || '').trim(),
    verified: source.verified === true,
    placeId: String(source.placeId || source.osmId || '').trim(),
    pinId: String(source.pinId || '').trim(),
    osmId: String(source.osmId || '').trim()
  };
}
function getLogSessionId(log) { return String(log?.sessionId ?? log?.sessionID ?? log?.session_id ?? '').trim(); }
function getTeamNames(log, side) {
  const names = asArray(log?.[`${side}Names`]).map(name => String(name || '').trim()).filter(Boolean);
  if (names.length) return names;
  const snapshots = asArray(log?.[`${side}Players`]).map(person => String(person?.name || '').trim()).filter(Boolean);
  return snapshots;
}
function scoreParts(log) {
  const score = String(log?.score || '').trim();
  const match = score.match(/^(\d{1,2})\s*[-–:]\s*(\d{1,2})$/);
  if (!match) return { scoreA: null, scoreB: null, scoreLabel: score || (log?.recordingMode === 'win-only' ? 'WIN / LOSS' : '—'), isScored: false };
  return { scoreA: Number(match[1]), scoreB: Number(match[2]), scoreLabel: `${Number(match[1])}–${Number(match[2])}`, isScored: true };
}
function attendanceExplicitCheckInValue(person) {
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
function attendanceCheckInValue(person) {
  return attendanceExplicitCheckInValue(person) ?? person?.waitingSince ?? person?.waiting_since ?? null;
}
function attendanceCheckInTimeLabel(value) {
  if (value === null || value === undefined || String(value).trim() === '') return '';
  const text = String(value).trim();
  // Keep already-formatted legacy time values readable without attempting to
  // parse them as dates (some older CSV imports stored a clock-only value).
  if (/^\d{1,2}:\d{2}:\d{2}\s*[ap]m$/i.test(text)) {
    const match = text.match(/^(\d{1,2}):(\d{2}):(\d{2})\s*([ap]m)$/i);
    return `${Number(match[1])}:${match[2]}:${match[3]} ${match[4].toUpperCase()}`;
  }

  let date;
  if (typeof value === 'number' && Number.isFinite(value)) {
    date = new Date(value < 100000000000 ? value * 1000 : value);
  } else if (/^\d{10,13}$/.test(text)) {
    const numeric = Number(text);
    date = new Date(numeric < 100000000000 ? numeric * 1000 : numeric);
  } else {
    // Safari on iPad is stricter with some legacy space-separated ISO values.
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(text) ? text.replace(' ', 'T') : text;
    date = new Date(normalized);
  }
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('en-PH', {
        timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true
      }).format(date)
    : '';
}
function mergeAttendanceSnapshots(...sources) {
  const rows = [];
  const rowByIdentity = new Map();
  const identityKeys = person => {
    const values = [
      ['cloud', person?.registeredCloudId || person?.registrationCloudId || person?.cloudId || person?.playerId],
      ['ppm', person?.ppmId || person?.registeredPlayerId],
      ['id', person?.id],
      ['attendance', person?._attendanceKey],
      ['name', normalizeName(person?.name || person?.playerName || person?.displayName)]
    ];
    return values
      .filter(([, value]) => String(value ?? '').trim())
      .map(([prefix, value]) => `${prefix}:${String(value).trim()}`);
  };
  for (const source of sources) {
    for (const raw of asArray(source)) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const keys = identityKeys(raw);
      const existing = keys.map(key => rowByIdentity.get(key)).find(Boolean);
      if (!existing) {
        const row = { ...raw };
        rows.push(row);
        identityKeys(row).forEach(key => rowByIdentity.set(key, row));
        continue;
      }
      // Capture timestamp provenance before filling ordinary missing fields;
      // otherwise copying queuedAt first would hide that the existing row only
      // had a less reliable waitingSince fallback.
      const existingExplicit = attendanceExplicitCheckInValue(existing);
      const incomingExplicit = attendanceExplicitCheckInValue(raw);
      const incomingFallback = attendanceCheckInValue(raw);
      // Earlier sources stay authoritative; later roster/log copies only fill
      // missing fields and may enrich a missing timestamp.
      for (const [key, value] of Object.entries(raw)) {
        if ((existing[key] === null || existing[key] === undefined || existing[key] === '')
            && value !== null && value !== undefined && value !== '') existing[key] = value;
      }
      if ((existingExplicit === null || existingExplicit === '') && incomingExplicit !== null && incomingExplicit !== '') {
        existing.checkInTimestamp = incomingExplicit;
        if (existing.queuedAt === null || existing.queuedAt === undefined || existing.queuedAt === '') existing.queuedAt = incomingExplicit;
      } else if (attendanceCheckInValue(existing) == null && incomingFallback != null) {
        existing.checkInTimestamp = incomingFallback;
      }
      identityKeys(existing).forEach(key => rowByIdentity.set(key, existing));
      identityKeys(raw).forEach(key => rowByIdentity.set(key, existing));
    }
  }
  return rows;
}
function normalizeAttendees(rawPeople) {
  return asArray(rawPeople).map((person, index) => ({
    id: String(person?.id ?? person?._attendanceKey ?? `attendance-${index}`),
    index,
    playerId: String(person?.registeredCloudId || person?.registrationCloudId || person?.cloudId || person?.playerId || person?.id || ''),
    ppmId: String(person?.ppmId || person?.registeredPlayerId || ''),
    registeredCloudId: String(person?.registeredCloudId || person?.registrationCloudId || person?.cloudId || ''),
    playerName: String(person?.name || person?.playerName || person?.displayName || 'Unnamed player'),
    name: String(person?.name || person?.playerName || person?.displayName || 'Unnamed player'),
    nickname: String(person?.nickname || ''),
    gender: String(person?.gender || person?.sex || ''),
    category: categoryName(person?.category),
    categoryCode: categoryCode(person?.category),
    avatarId: String(person?.avatarId || ''),
    duprId: String(person?.duprId || person?.duprID || person?.dupr_id || ''),
    checkInTimestamp: attendanceCheckInValue(person),
    waitingSince: person?.waitingSince ?? person?.waiting_since ?? null,
    checkedIn: true
  }));
}
function normalizeLegacyDashboard(payload) {
  const rawRecords = payload?.records || {};
  const fallbackAppState = payload?.appState && typeof payload.appState === 'object' ? payload.appState : null;
  const attendanceBySession = rawRecords.attendanceBySession && typeof rawRecords.attendanceBySession === 'object' ? rawRecords.attendanceBySession : {};
  const rawPlayers = asArray(rawRecords.players);
  const rawArchived = asArray(rawRecords.sessions);
  const suppliedActiveStates = asArray(payload?.activeSessions).map(entry => entry?.state && typeof entry.state === 'object' ? entry.state : entry).filter(state =>
    state && typeof state === 'object' && state.sessionActive === true && !state.sessionEndedAt && String(state.sessionId || '').trim()
  );
  // Compatibility with a server that has not yet sent `activeSessions`.
  const activeStateCandidates = suppliedActiveStates.length
    ? suppliedActiveStates
    : [fallbackAppState].filter(state => state && state.sessionActive === true && !state.sessionEndedAt && String(state.sessionId || '').trim());
  const activeStateBySessionId = new Map();
  for (const liveState of activeStateCandidates) {
    const sessionId = String(liveState.sessionId || '').trim();
    if (sessionId && !activeStateBySessionId.has(sessionId)) activeStateBySessionId.set(sessionId, liveState);
  }
  const liveStateEntries = [...activeStateBySessionId.entries()].map(([id, state]) => ({ id, state }));
  const appState = liveStateEntries[0]?.state || fallbackAppState;
  const logsBySession = new Map();
  for (const log of asArray(rawRecords.logs)) {
    const sessionId = getLogSessionId(log);
    if (!sessionId) continue;
    if (!logsBySession.has(sessionId)) logsBySession.set(sessionId, []);
    logsBySession.get(sessionId).push(log);
  }
  const activeSessionIds = new Set(liveStateEntries.map(entry => entry.id));
  const activeSessionId = liveStateEntries[0]?.id || '';

  const archiveSessions = rawArchived.map(session => {
    const id = String(session?.id || '');
    const sessionLogs = logsBySession.get(id) || [];
    const logAttendancePeople = sessionLogs.flatMap(log => [
      ...asArray(log?.team1Players),
      ...asArray(log?.team2Players)
    ]);
    const people = mergeAttendanceSnapshots(
      Array.isArray(attendanceBySession[id]) ? attendanceBySession[id] : [],
      asArray(session?.participants),
      logAttendancePeople
    );
    const start = session?.startedAt || sessionTimestampFromId(id);
    const startParts = localDateParts(start);
    const endParts = localDateParts(session?.endedAt);
    const courts = [...new Set(sessionLogs.map(log => String(log?.court || (log?.courtNumber ? `Court ${log.courtNumber}` : '')).trim()).filter(Boolean))];
    return {
      id,
      title: String(session?.sessionName || 'Open Play Session'),
      sessionName: String(session?.sessionName || 'Open Play Session'),
      date: endParts.date || startParts.date || '',
      startTime: startParts.time || '',
      endTime: endParts.time || '',
      startedAt: session?.startedAt || start || null,
      endedAt: session?.endedAt || null,
      status: 'Completed',
      isLive: false,
      capacity: null,
      attendees: normalizeAttendees(people),
      courtNames: courts,
      matchCount: Number(session?.matchCount) || sessionLogs.length,
      // Attendance may have been repaired from the full archived roster. Keep
      // the visible player total at least as high as the merged attendee list.
      playerCount: Math.max(Number(session?.playerCount) || 0, people.length),
      location: String(session?.duprLocation || session?.location || '').trim(),
      locationCoordinates: normalizeMapLocationCoordinates(session?.duprLocationCoordinates || session?.locationCoordinates),
      raw: session
    };
  });

  const liveSessions = liveStateEntries.map(({ id, state: liveState }) => {
    const saved = Array.isArray(attendanceBySession[id]) ? attendanceBySession[id] : [];
    const queueRoster = [...asArray(liveState?.players), ...asArray(liveState?.left)];
    const liveLogAttendance = asArray(liveState?.logs).flatMap(log => [
      ...asArray(log?.team1Players),
      ...asArray(log?.team2Players)
    ]);
    const people = mergeAttendanceSnapshots(saved, queueRoster, liveLogAttendance);
    const start = sessionTimestampFromId(id) || (asArray(liveState?.logs)[0]?.startedAt || null);
    const startParts = localDateParts(start);
    const liveLogs = asArray(liveState?.logs);
    const courts = asArray(liveState?.courts).map(court => String(court?.name || (court?.number ? `Court ${court.number}` : '')).trim()).filter(Boolean);
    return {
      id,
      title: String(liveState?.sessionName || 'Current Open Play'),
      sessionName: String(liveState?.sessionName || 'Current Open Play'),
      date: startParts.date || todayISO(),
      startTime: startParts.time || '',
      endTime: '',
      startedAt: start,
      endedAt: null,
      status: 'Live',
      isLive: true,
      capacity: null,
      attendees: normalizeAttendees(people),
      courtNames: courts,
      matchCount: liveLogs.length,
      playerCount: people.length,
      location: String(liveState?.duprLocation || liveState?.location || '').trim(),
      locationCoordinates: normalizeMapLocationCoordinates(liveState?.duprLocationCoordinates || liveState?.locationCoordinates),
      raw: liveState
    };
  });
  const liveSession = liveSessions[0] || null;
  const liveStatesBySession = Object.fromEntries(liveStateEntries.map(entry => [entry.id, entry.state]));
  const sessions = [...liveSessions, ...archiveSessions.filter(session => !activeSessionIds.has(session.id))]
    .sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      return String(b.startedAt || b.endedAt || '').localeCompare(String(a.startedAt || a.endedAt || ''));
    });

  const logs = [];
  // Match rows are numerous; index sessions once rather than scanning the
  // entire session list for every log. Preserve the original first-match rule.
  const sessionsById = new Map();
  for (const session of sessions) {
    const sessionId = String(session?.id || '').trim();
    if (sessionId && !sessionsById.has(sessionId)) sessionsById.set(sessionId, session);
  }
  const logKeys = new Set();
  const appendLog = (log, fallbackSessionId = '') => {
    const sessionId = getLogSessionId(log) || fallbackSessionId;
    const id = String(log?.id ?? `log-${logs.length}`);
    const key = `${sessionId}|${id}`;
    if (logKeys.has(key)) return;
    logKeys.add(key);
    const teamANames = getTeamNames(log, 'team1');
    const teamBNames = getTeamNames(log, 'team2');
    const score = scoreParts(log);
    const playedAt = log?.endedAt || log?.startedAt || null;
    const dateParts = localDateParts(playedAt);
    const savedMatchDate = String(log?.matchDate || log?.date || '').trim();
    const savedMatchDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(savedMatchDate) ? savedMatchDate : '';
    const winnerTeam = Number(log?.winnerTeam);
    const scoreWinner = score.isScored && score.scoreA !== score.scoreB ? (score.scoreA > score.scoreB ? 'A' : 'B') : '';
    const winnerText = normalizeName(log?.winner);
    const winnerFromText = winnerText && [teamANames, teamBNames].findIndex(names => {
      const joined = normalizeName(names.join(' & '));
      return joined === winnerText || (names.length > 0 && names.every(name => winnerText.includes(normalizeName(name))));
    });
    const winner = winnerTeam === 1 ? 'A' : winnerTeam === 2 ? 'B' : (winnerFromText === 0 ? 'A' : winnerFromText === 1 ? 'B' : scoreWinner);
    const linkedSession = sessionsById.get(sessionId) || null;
    // When an older recovered log has no match timestamp, use its owning
    // session's saved date. Do not invent an exact match time.
    const sessionDateSource = linkedSession?.startedAt || linkedSession?.endedAt || sessionTimestampFromId(sessionId);
    const effectivePlayedAt = playedAt || sessionDateSource || null;
    const timestampDateParts = dateParts.date ? dateParts : localDateParts(effectivePlayedAt);
    const effectiveDateParts = {
      ...timestampDateParts,
      date: savedMatchDateOnly || timestampDateParts.date
    };
    const savedCourt = String(log?.court || '').trim();
    const savedCourtNumber = String(log?.courtNumber ?? '').trim();
    const courtName = savedCourt || (savedCourtNumber ? `Court ${savedCourtNumber}` : 'Not recorded');
    logs.push({
      id,
      key,
      sessionId,
      sessionName: String(log?.sessionName || linkedSession?.sessionName || linkedSession?.title || 'Open Play'),
      date: effectiveDateParts.date,
      time: dateParts.time,
      timeLabel: playedAt ? fmtMatchTime(playedAt) : (effectiveDateParts.date ? 'Session date only' : 'Not recorded'),
      durationLabel: formatMatchDuration(log?.duration, log?.startedAt, log?.endedAt),
      playedAt: effectivePlayedAt,
      courtId: savedCourtNumber || savedCourt || 'Not recorded',
      courtName,
      teamA: asArray(log?.team1Ids).map(String),
      teamB: asArray(log?.team2Ids).map(String),
      teamANames,
      teamBNames,
      scoreA: score.scoreA,
      scoreB: score.scoreB,
      scoreLabel: score.scoreLabel,
      isScored: score.isScored,
      winner,
      winnerText: String(log?.winner || ''),
      recordingMode: String(log?.recordingMode || ''),
      duprMatch: matchIsDupr({ raw: log }, linkedSession),
      type: String(log?.type || (teamANames.length === 1 ? 'Singles' : 'Doubles')),
      raw: log
    });
  };
  asArray(rawRecords.logs).forEach(log => appendLog(log));
  for (const liveEntry of liveStateEntries) {
    asArray(liveEntry.state?.logs).forEach(log => appendLog(log, liveEntry.id));
  }
  logs.sort((a, b) => String(b.playedAt || '').localeCompare(String(a.playedAt || '')));

  const players = rawPlayers.map(player => ({
    id: String(player?.cloudId ?? player?.id ?? `player-${normalizeName(player?.name)}`),
    cloudId: String(player?.cloudId ?? ''),
    ppmId: String(player?.ppmId || player?.registeredPlayerId || ''),
    name: String(player?.name || 'Unnamed player'),
    nameAliases: Array.isArray(player?.nameAliases) ? player.nameAliases.map(name => String(name || '')).filter(Boolean) : [],
    nickname: String(player?.nickname || ''),
    category: categoryName(player?.category),
    categoryCode: categoryCode(player?.category),
    gender: String(player?.gender || ''),
    dupr: player?.dupr === '' || player?.dupr === null || player?.dupr === undefined ? null : (Number.isFinite(Number(player.dupr)) ? Number(player.dupr) : null),
    duprId: String(player?.duprId || player?.duprID || player?.dupr_id || ''),
    selfRating: String(player?.selfRating || player?.self_rating || ''),
    matches: Number(player?.matches) || 0,
    wins: Number(player?.wins) || 0,
    losses: Number(player?.losses) || 0,
    phone: String(player?.phone || ''),
    notes: '',
    avatarId: String(player?.avatarId || ''),
    registeredAt: player?.registeredAt || player?.registered_at || player?.createdAt || player?.created_at || null,
    raw: player
  }));

  // Registered Player is the canonical source for a player's current name.
  // Older queue match snapshots often store only a queue-local player ID and
  // a display name. Resolve those IDs against the same session's attendance
  // roster before falling back to name aliases; this also repairs historical
  // rows whose saved display name is the literal "UNSPECIFIED".
  const registeredPlayersByCloudId = new Map();
  const registeredPlayersByPpmId = new Map();
  const registeredPlayersByDuprId = new Map();
  for (const player of players) {
    const cloudId = String(player?.cloudId || player?.id || '').trim();
    if (cloudId) registeredPlayersByCloudId.set(cloudId, player);
    const ppmId = String(player?.ppmId || '').trim().toUpperCase();
    if (ppmId) registeredPlayersByPpmId.set(ppmId, player);
    const duprId = normalizeDuprId(player?.duprId || player?.duprID || player?.dupr_id);
    if (duprId && !registeredPlayersByDuprId.has(duprId)) registeredPlayersByDuprId.set(duprId, player);
  }
  const isPlaceholderHistoryName = value => {
    const key = normalizeName(value);
    return !key || key === 'unspecified' || key === 'unnamed player' || key === 'unknown player';
  };
  const sessionAttendeesById = new Map();
  const sessionAttendeeKey = (sessionId, identity) => `${String(sessionId || '').trim()}|${String(identity ?? '').trim()}`;
  for (const session of sessions) {
    for (const person of asArray(session.attendees)) {
      const identities = [person?.id, person?.playerId, person?.registeredCloudId, person?.ppmId]
        .map(value => String(value ?? '').trim()).filter(Boolean);
      for (const identity of identities) {
        const key = sessionAttendeeKey(session.id, identity);
        const existing = sessionAttendeesById.get(key);
        if (!existing || (isPlaceholderHistoryName(existing.name) && !isPlaceholderHistoryName(person?.name))) {
          sessionAttendeesById.set(key, person);
        }
      }
    }
  }
  const findSessionAttendee = (sessionId, ...identities) => {
    for (const identity of identities) {
      const keyValue = String(identity ?? '').trim();
      if (!keyValue) continue;
      const attendee = sessionAttendeesById.get(sessionAttendeeKey(sessionId, keyValue));
      if (attendee) return attendee;
    }
    return null;
  };
  const registeredProfileForCloudId = value => {
    const key = String(value ?? '').trim();
    return key ? registeredPlayersByCloudId.get(key) || null : null;
  };
  const registeredProfileForPpmId = value => {
    const key = String(value ?? '').trim().toUpperCase();
    return key ? registeredPlayersByPpmId.get(key) || null : null;
  };
  const registeredProfileForDuprId = value => {
    const key = normalizeDuprId(value);
    return key ? registeredPlayersByDuprId.get(key) || null : null;
  };
  const resolveHistoricalPlayer = (name, snapshot = null, sessionId = '', queuePlayerId = '') => {
    const attendee = findSessionAttendee(sessionId, queuePlayerId, snapshot?.id, snapshot?.ppmId);
    const ppmIds = [snapshot?.ppmId, snapshot?.registeredPlayerId, attendee?.ppmId, attendee?.registeredPlayerId];
    for (const ppmId of ppmIds) {
      const profile = registeredProfileForPpmId(ppmId);
      if (profile) return profile;
    }
    const cloudIds = [
      snapshot?.registeredCloudId,
      snapshot?.registrationCloudId,
      snapshot?.cloudId,
      snapshot?.playerId,
      attendee?.registeredCloudId,
      attendee?.playerId
    ];
    for (const cloudId of cloudIds) {
      const profile = registeredProfileForCloudId(cloudId);
      if (profile) return profile;
    }
    const duprIds = [
      snapshot?.duprId, snapshot?.duprID, snapshot?.dupr_id, snapshot?.dupr,
      attendee?.duprId, attendee?.duprID, attendee?.dupr_id
    ];
    for (const duprId of duprIds) {
      const profile = registeredProfileForDuprId(duprId);
      if (profile) return profile;
    }
    const attendeeName = String(attendee?.name || attendee?.playerName || '').trim();
    if (!isPlaceholderHistoryName(attendeeName)) {
      const attendeeProfile = getCanonicalRankProfileForName(attendeeName, players);
      if (attendeeProfile) return attendeeProfile;
    }
    return isPlaceholderHistoryName(name) ? null : getCanonicalRankProfileForName(name, players);
  };
  // Normalize attendance names without changing the attendance date, session,
  // gender, category, or count. If the same registered player appears under
  // both an old and a new name in one session, keep one attendance entry.
  for (const session of sessions) {
    const hadAttendanceEntries = asArray(session.attendees).length > 0;
    const seenAttendancePlayers = new Set();
    session.attendees = asArray(session.attendees).map(person => {
      const profile = resolveHistoricalPlayer(person?.name || person?.playerName, {
        id: person?.id,
        registeredCloudId: person?.registeredCloudId,
        registrationCloudId: person?.registrationCloudId,
        playerId: person?.playerId,
        ppmId: person?.ppmId,
        duprId: person?.duprId
      }, session.id, person?.id || person?.playerId);
      const currentName = String(profile?.name || person?.name || person?.playerName || '').trim();
      if (isPlaceholderHistoryName(currentName)) return null;
      const identity = profile?.cloudId
        ? `cloud:${String(profile.cloudId)}`
        : `name:${normalizeName(currentName)}`;
      if (seenAttendancePlayers.has(identity)) return null;
      seenAttendancePlayers.add(identity);
      return {
        ...person,
        name: currentName,
        playerName: currentName,
        ...(profile?.cloudId ? { playerId: String(profile.cloudId), registeredCloudId: String(profile.cloudId) } : {}),
        ...(profile?.ppmId ? { ppmId: String(profile.ppmId) } : {})
      };
    }).filter(Boolean);
    if (hadAttendanceEntries) session.playerCount = Math.max(session.attendees.length, Number(session.playerCount) || 0);
  }

  // Resolve every historical match participant by stable cloud ID, DUPR ID,
  // or the queue-local ID stored in the matching session's attendance roster.
  // Keep the score, winner team, match IDs, date, duration, and session link
  // unchanged. The names are display projections of the canonical profile.
  for (const match of logs) {
    const normalizeTeam = (side, names) => {
      const snapshotKey = `${side}Players`;
      const namesKey = `${side}Names`;
      const snapshots = asArray(match.raw?.[snapshotKey]);
      const ids = asArray(match[side === 'team1' ? 'teamA' : 'teamB']);
      const sourceNames = asArray(match.raw?.[namesKey]).length
        ? asArray(match.raw?.[namesKey])
        : asArray(names);
      const participantCount = Math.max(sourceNames.length, snapshots.length, ids.length);
      const canonicalNames = [];
      const canonicalSnapshots = snapshots.slice();

      for (let index = 0; index < participantCount; index += 1) {
        const snapshot = snapshots[index] || null;
        const queuePlayerId = ids[index] ?? snapshot?.id ?? '';
        const sourceName = sourceNames[index] || snapshot?.name || '';
        const attendee = findSessionAttendee(match.sessionId, queuePlayerId, snapshot?.id);
        const profile = resolveHistoricalPlayer(sourceName, {
          ...(snapshot || {}),
          registeredCloudId: snapshot?.registeredCloudId || attendee?.registeredCloudId || '',
          registrationCloudId: snapshot?.registrationCloudId || attendee?.registrationCloudId || '',
          playerId: snapshot?.playerId || attendee?.playerId || '',
          ppmId: snapshot?.ppmId || attendee?.ppmId || '',
          duprId: snapshot?.duprId || attendee?.duprId || ''
        }, match.sessionId, queuePlayerId);
        const attendeeName = String(attendee?.name || attendee?.playerName || '').trim();
        const snapshotName = String(snapshot?.name || '').trim();
        const fallbackName = !isPlaceholderHistoryName(attendeeName)
          ? attendeeName
          : !isPlaceholderHistoryName(sourceName)
            ? String(sourceName).trim()
            : !isPlaceholderHistoryName(snapshotName) ? snapshotName : '';
        const currentName = String(profile?.name || fallbackName || '').trim();
        if (!isPlaceholderHistoryName(currentName)) canonicalNames.push(currentName);

        if (snapshot) {
          canonicalSnapshots[index] = {
            ...snapshot,
            ...(currentName ? { name: currentName } : { name: '' }),
            ...(profile?.cloudId ? { registeredCloudId: String(profile.cloudId) } : {}),
            ...(profile?.ppmId ? { ppmId: String(profile.ppmId) } : {}),
            ...(profile?.duprId ? { duprId: String(profile.duprId) } : {})
          };
        }
      }

      match.raw = {
        ...(match.raw || {}),
        [namesKey]: canonicalNames,
        ...(snapshots.length ? { [snapshotKey]: canonicalSnapshots } : {})
      };
      return canonicalNames;
    };
    match.teamANames = normalizeTeam('team1', match.teamANames);
    match.teamBNames = normalizeTeam('team2', match.teamBNames);

    const winnerTeam = Number(match.raw?.winnerTeam);
    if ((winnerTeam === 1 || winnerTeam === 2) && (match.teamANames.length || match.teamBNames.length)) {
      const winnerNames = winnerTeam === 1 ? match.teamANames : match.teamBNames;
      const loserNames = winnerTeam === 1 ? match.teamBNames : match.teamANames;
      match.raw = {
        ...(match.raw || {}),
        winner: winnerNames.length ? winnerNames.join(' & ') : String(match.raw?.winner || ''),
        loser: loserNames.length ? loserNames.join(' & ') : String(match.raw?.loser || '')
      };
      match.winnerText = match.raw.winner;
    }
  }

  // Older queue logs may contain participants that have since been removed from
  // Registered Player. Keep those names visible in historical match rows.
  const knownNames = new Set(players.flatMap(player => [player.name, ...(player.nameAliases || [])]).map(normalizeName).filter(Boolean));
  for (const match of logs) {
    for (const name of [...match.teamANames, ...match.teamBNames]) {
      const key = normalizeName(name);
      if (!key || isPlaceholderHistoryName(name) || knownNames.has(key)) continue;
      knownNames.add(key);
      players.push({ id: `history-${key}`, cloudId: '', name, nickname: '', category: 'Unspecified', categoryCode: '', gender: '', dupr: null, duprId: '', selfRating: '', matches: 0, wins: 0, losses: 0, phone: '', notes: '', historicalOnly: true, raw: null });
    }
  }

  const locations = [...liveSessions.map(item => item.location), ...archiveSessions.map(item => item.location)].filter(Boolean);
  const venueName = locations[0] || '';
  const venues = venueName ? [{ id: 'legacy-session-location', name: venueName, address: venueName, city: '', notes: '' }] : [];
  const courtMap = new Map();
  for (const liveEntry of liveStateEntries) {
    asArray(liveEntry.state?.courts).forEach(court => {
      const localId = String(court?.id ?? court?.number ?? court?.name ?? courtMap.size + 1);
      const id = `${liveEntry.id}:${localId}`;
      courtMap.set(id, {
        id,
        name: `${String(liveEntry.state?.sessionName || 'Live Session')} · ${String(court?.name || (court?.number ? `Court ${court.number}` : 'Court'))}`,
        status: court?.playing ? 'Active' : court?.waitingOnly ? 'Waiting' : asArray(court?.players).length ? 'Ready' : 'Available',
        venueId: venues[0]?.id || '',
        surface: 'Pickleball court',
        players: asArray(court?.players).length
      });
    });
  }
  if (!courtMap.size) {
    for (const match of logs) {
      const name = match.courtName || 'Court';
      const id = String(match.courtId || name);
      if (!courtMap.has(id)) courtMap.set(id, { id, name, status: 'Used in history', venueId: '', surface: 'Pickleball court', players: 0 });
    }
  }
  const courts = [...courtMap.values()];
  const organizer = payload?.organizer || {};
  const settings = {
    organizerName: String(organizer.displayName || organizer.username || 'Organizer'),
    clubName: String(organizer.displayName || 'HUSAY DINKERS'),
    contact: '',
    timezone: 'Asia/Manila',
    duprId: String(organizer.duprId || ''),
    logo: organizer.logo || ''
  };
  const sessionBackups = asArray(payload?.sessionBackups).map(backup => {
    const savedSession = backup?.session && typeof backup.session === 'object' ? backup.session : {};
    const startedAt = savedSession.startedAt || null;
    const endedAt = savedSession.endedAt || null;
    const startParts = localDateParts(startedAt);
    const endParts = localDateParts(endedAt);
    return {
      id:String(backup?.id || ''),
      originalSessionId:String(backup?.originalSessionId || ''),
      title:String(savedSession.sessionName || 'Open Play Session'),
      date:endParts.date || startParts.date || '',
      startTime:startParts.time || '',
      endTime:endParts.time || '',
      startedAt,
      endedAt,
      location:String(savedSession.duprLocation || ''),
      playerCount:Number(backup?.attendanceCount) || Number(savedSession.playerCount) || 0,
      matchCount:Number(backup?.matchCount) || 0,
      createdAt:backup?.createdAt || null,
      restoredAt:backup?.restoredAt || null,
      restoredSessionId:String(backup?.restoredSessionId || ''),
      resolved:backup?.resolved === true
    };
  }).filter(backup => backup.id);

  return {
    players,
    sessions,
    sessionBackups,
    matches: logs,
    venues,
    courts,
    registeredCourts: asArray(organizer.registeredCourts).map(court => ({
      id: String(court?.id || ''),
      name: String(court?.name || 'Registered Court'),
      location: String(court?.location || '').trim(),
      logo: registeredCourtLogo(court),
      ownerName: String(court?.ownerName || 'Organizer'),
      isOwner: court?.isOwner === true,
      locationCoordinates: normalizeMapLocationCoordinates(court?.locationCoordinates || court?.coordinates || court),
      registeredAt: court?.registeredAt || null
    })).filter(court => court.id && court.location),
    settings,
    liveSessionId: activeSessionId,
    liveState: appState,
    liveStatesBySession,
    queueCount: liveStateEntries.reduce((sum, entry) => sum + asArray(entry.state?.queue).length, 0),
    onCourtCount: liveStateEntries.reduce((sum, entry) => sum + asArray(entry.state?.courts).reduce((count, court) => count + (court?.playing ? asArray(court.players).length : 0), 0), 0)
  };
}

function rankingDataFingerprint(data) {
  // Fingerprint only fields consumed by ranking calculations and ranking-page
  // rows. Avoid walking `raw` source snapshots and unrelated dashboard state;
  // those objects can be large and are already normalized above.
  let hashA = 2166136261;
  let hashB = 0x9e3779b9;
  const mix = value => {
    const text = String(value ?? '');
    for (let index = 0; index < text.length; index += 1) {
      const code = text.charCodeAt(index);
      hashA = Math.imul(hashA ^ code, 16777619);
      hashB = Math.imul(hashB ^ (code + 0x9e), 2246822519);
    }
    hashA = Math.imul(hashA ^ 31, 16777619);
    hashB = Math.imul(hashB ^ 0x7f, 3266489917);
  };
  const mixList = values => {
    const list = asArray(values);
    mix(`list:${list.length}`);
    for (const value of list) mix(value);
  };
  const mixObjectFields = (object, fields) => {
    for (const field of fields) mix(object?.[field]);
  };
  const profileFields = [
    'id', 'cloudId', 'registeredCloudId', 'registrationCloudId', 'ppmId', 'registeredPlayerId',
    'name', 'nickname', 'gender', 'sex', 'category', 'categoryCode', 'duprId', 'duprID',
    'dupr_id', 'selfRating', 'avatarId', 'registeredAt', 'matches', 'wins', 'losses', 'historicalOnly'
  ];
  const attendeeFields = [
    'id', '_attendanceKey', 'playerId', 'cloudId', 'registeredCloudId', 'registrationCloudId',
    'ppmId', 'registeredPlayerId', 'name', 'playerName', 'displayName', 'nickname', 'gender',
    'sex', 'category', 'duprId', 'duprID', 'dupr_id', 'checkInTimestamp', 'check_in_timestamp',
    'checkedInAt', 'checked_in_at', 'checkInAt', 'check_in_at', 'checkinAt', 'checkin_at',
    'checkInTime', 'check_in_time', 'checkinTime', 'checkin_time', 'queuedAt', 'queued_at',
    'waitingSince', 'waiting_since'
  ];
  const snapshotFields = [
    'id', 'ppmId', 'registeredPlayerId', 'registeredCloudId', 'registrationCloudId', 'cloudId',
    'playerId', 'duprId', 'duprID', 'dupr_id', 'dupr', 'gender', 'sex', 'name'
  ];

  const players = asArray(data?.players);
  mix(`players:${players.length}`);
  for (const player of players) {
    mixObjectFields(player, profileFields);
    mixList(player?.nameAliases);
  }

  const sessions = asArray(data?.sessions);
  mix(`sessions:${sessions.length}`);
  for (const session of sessions) {
    mixObjectFields(session, ['id', 'title', 'sessionName', 'isLive', 'status', 'date', 'startedAt', 'endedAt']);
    const attendees = asArray(session?.attendees);
    mix(`attendees:${attendees.length}`);
    for (const attendee of attendees) mixObjectFields(attendee, attendeeFields);
  }

  const matches = asArray(data?.matches);
  mix(`matches:${matches.length}`);
  for (const match of matches) {
    mixObjectFields(match, ['id', 'sessionId', 'winner', 'scoreLabel', 'duration', 'startedAt', 'endedAt']);
    mixList(match?.teamANames);
    mixList(match?.teamBNames);
    mixList(match?.teamA);
    mixList(match?.teamB);
    const raw = match?.raw || {};
    mixObjectFields(raw, ['score', 'duration', 'startedAt', 'endedAt']);
    mixList(raw.team1Ids);
    mixList(raw.team2Ids);
    for (const snapshot of [...asArray(raw.team1Players), ...asArray(raw.team2Players)]) {
      mixObjectFields(snapshot, snapshotFields);
    }
  }
  return `${players.length}:${sessions.length}:${matches.length}:${hashA >>> 0}:${hashB >>> 0}`;
}

async function refreshData({ silent = false } = {}) {
  if (dashboardRefreshTimer) { window.clearTimeout(dashboardRefreshTimer); dashboardRefreshTimer = null; }
  const requestId = ++state.refreshRequest;
  if (state.refreshController) state.refreshController.abort();
  const controller = new AbortController();
  state.refreshController = controller;

  try {
    const response = await api('/api/organizer-dashboard', { signal: controller.signal });
    if (requestId !== state.refreshRequest) return false;

    const nextOrganizer = response.organizer || {};
    const nextData = normalizeLegacyDashboard(response);
    // Raw records stay in state.raw for exports. Compare only fields that drive
    // the UI instead of serializing nested copies of every source record.
    const stripRaw = ({ raw, ...item }) => item;
    const signaturePlayers = list => asArray(list).map(person => {
      if (!person || typeof person !== 'object') return person;
      return { id: person.id, name: person.name, nickname: person.nickname, waitingSince: person.waitingSince, queuedAt: person.queuedAt };
    });
    const liveStateSignature = Object.fromEntries(Object.entries(nextData.liveStatesBySession || {}).map(([sessionId, live]) => [sessionId, {
      sessionName: live?.sessionName,
      players: signaturePlayers(live?.players),
      left: signaturePlayers(live?.left),
      queue: signaturePlayers(live?.queue),
      courts: asArray(live?.courts).map(court => ({
        id: court?.id, number: court?.number, name: court?.name, playing: court?.playing,
        waitingOnly: court?.waitingOnly, waitingOrder: court?.waitingOrder, start: court?.start,
        players: signaturePlayers(court?.players)
      }))
    }]));
    const nextSignature = JSON.stringify({
      organizer: nextOrganizer,
      data: {
        players: nextData.players.map(stripRaw),
        sessions: nextData.sessions.map(stripRaw),
        sessionBackups: nextData.sessionBackups,
        matches: nextData.matches.map(stripRaw),
        venues: nextData.venues,
        courts: nextData.courts,
        registeredCourts: nextData.registeredCourts,
        settings: nextData.settings,
        liveSessionId: nextData.liveSessionId,
        liveState: liveStateSignature,
        queueCount: nextData.queueCount,
        onCourtCount: nextData.onCourtCount
      }
    });
    const hadSignature = Boolean(state.dataSignature);
    const previousRankingDataSignature = state.rankingDataSignature;
    // Include the compact ranking fingerprint in change detection because a
    // participant's raw PPM/cloud snapshot can change without changing the
    // display-name projection used by the general dashboard signature.
    const nextRankingDataSignature = rankingDataFingerprint(nextData);
    const changed = nextSignature !== state.dataSignature
      || nextRankingDataSignature !== previousRankingDataSignature;

    state.raw = response;
    state.organizer = nextOrganizer;
    updateOrganizerProfileDisplay(nextOrganizer);
    state.data = nextData;
    state.dataSignature = nextSignature;
    state.rankingDataSignature = nextRankingDataSignature;
    updateNavigation();
    // Keep the open Session Details attendance card live without rebuilding the
    // modal, destroying its map, or disturbing the user's scroll position.
    refreshOpenSessionDetailsAttendance();

    if (!silent) {
      renderPage(true);
    } else if (changed && hadSignature) {
      const rankingContentChanged = nextRankingDataSignature !== previousRankingDataSignature;
      if (state.page === 'rankings' && !rankingContentChanged) {
        // Queue/court heartbeats do not alter leaderboard data. Keep the active
        // rankings DOM intact instead of rebuilding hundreds of visible cells.
        state.pendingRender = false;
      } else {
      // Do not mutate dashboard layout while the organizer is scrolled down.
      // Live data is still fetched and stored; the latest view is applied only
      // after the user returns to the top of the page-content scroller.
      if (state.modal || isDashboardInteractionActive() || isDashboardPageScrolled()) state.pendingRender = true;
      else renderPageStable();
      }
    }
    return true;
  } catch (error) {
    if (requestId !== state.refreshRequest || error?.name === 'AbortError') return false;
    if (!silent) {
      $('#pageContent').innerHTML = `<div class="empty-state"><span class="empty-icon">${icon('info')}</span><strong>Unable to load your queueing records</strong><p>${escapeHTML(error.message || 'Check the server connection and try again.')}</p><a class="btn btn-primary btn-sm" href="/?next=manage">Return to organizer sign in</a></div>`;
    }
    return false;
  } finally {
    if (requestId === state.refreshRequest) state.refreshController = null;
  }
}
function sortedSessions() { return [...(state.data?.sessions || [])]; }
function allAttendance() { return (state.data?.sessions || []).flatMap(session => (session.attendees || []).map(person => ({ ...person, session }))); }
function countAttendanceEntries() { return (state.data?.sessions || []).reduce((total, session) => total + (session.attendees?.length || 0), 0); }
function countAttendanceEntriesByGender() {
  const counts = { male: 0, female: 0 };
  for (const session of state.data?.sessions || []) {
    for (const person of session.attendees || []) {
      const gender = String(person?.gender || '').trim().toLowerCase();
      if (gender === 'male' || gender === 'm') counts.male += 1;
      else if (gender === 'female' || gender === 'f') counts.female += 1;
    }
  }
  return counts;
}
function findPlayer(id) { return state.data?.players.find(player => String(player.id) === String(id)); }
function playerName(id) { return findPlayer(id)?.name || 'Player'; }
let playerStatsIndex = null;
function getPlayerStatsIndex() {
  const signature = state.rankingDataSignature || state.dataSignature;
  if (playerStatsIndex?.signature === signature) return playerStatsIndex;

  const attendanceByName = new Map();
  for (const session of state.data?.sessions || []) {
    for (const person of session.attendees || []) {
      const key = normalizeName(person.playerName || person.name);
      if (key) attendanceByName.set(key, (attendanceByName.get(key) || 0) + 1);
    }
  }

  const matchStatsByName = new Map();
  for (const match of state.data?.matches || []) {
    const teamA = new Set((match.teamANames || []).map(normalizeName).filter(Boolean));
    const teamB = new Set((match.teamBNames || []).map(normalizeName).filter(Boolean));
    const participants = new Set([...teamA, ...teamB]);
    for (const key of participants) {
      const stats = matchStatsByName.get(key) || { matches: 0, wins: 0 };
      stats.matches += 1;
      if ((match.winner === 'A' && teamA.has(key)) || (match.winner === 'B' && teamB.has(key))) stats.wins += 1;
      matchStatsByName.set(key, stats);
    }
  }

  playerStatsIndex = { signature, attendanceByName, matchStatsByName, cache: new Map() };
  return playerStatsIndex;
}
function playerStats(player) {
  const index = getPlayerStatsIndex();
  const nameKeys = [...new Set([player?.name, ...(Array.isArray(player?.nameAliases) ? player.nameAliases : [])].map(normalizeName).filter(Boolean))];
  const nameKey = nameKeys.join('~');
  const cacheKey = `${nameKey}|${Number(player.wins) || 0}|${Number(player.losses) || 0}|${Number(player.matches) || 0}`;
  if (index.cache.has(cacheKey)) return index.cache.get(cacheKey);

  const logged = nameKeys.reduce((total, key) => {
    const current = index.matchStatsByName.get(key) || { matches: 0, wins: 0 };
    total.matches += current.matches;
    total.wins += current.wins;
    return total;
  }, { matches: 0, wins: 0 });
  const attendance = nameKeys.reduce((total, key) => total + (index.attendanceByName.get(key) || 0), 0);
  const wins = Math.max(Number(player.wins) || 0, logged.wins);
  const lossesFromLogs = Math.max(0, logged.matches - logged.wins);
  const losses = Math.max(Number(player.losses) || 0, lossesFromLogs);
  const matches = Math.max(Number(player.matches) || 0, logged.matches, wins + losses);
  const result = { wins, losses, matches, attendance };
  index.cache.set(cacheKey, result);
  return result;
}
function visibleRows(rows) {
  if (!state.query) return rows;
  const q = state.query.toLocaleLowerCase();
  return rows.filter(row => JSON.stringify(row).toLocaleLowerCase().includes(q));
}
function getFilteredRegisteredPlayers() {
  const registeredPlayers = asArray(state.data?.players)
    .filter(player => !player.historicalOnly)
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  const queryFiltered = visibleRows(registeredPlayers);
  const categoryFilter = state.filters.playerCategory || 'all';
  const metricFilter = state.filters.playerMetric || 'all';
  return queryFiltered.filter(player => {
    if (categoryFilter !== 'all' && player.category !== categoryFilter) return false;
    const hasDuprId = Boolean(String(player.duprId || '').trim());
    const gender = String(player.gender || '').trim().toLocaleLowerCase();
    if (metricFilter === 'male') return gender === 'male' || gender === 'm';
    if (metricFilter === 'female') return gender === 'female' || gender === 'f';
    if (metricFilter === 'dupr') return hasDuprId;
    if (metricFilter === 'non-dupr') return !hasDuprId;
    return true;
  });
}
function resetDashboardFilters() {
  state.filters = { ...DEFAULT_DASHBOARD_FILTERS };
}

function parseDuprFlag(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1 ? true : value === 0 ? false : null;
  const normalized = String(value ?? '').trim().toLocaleLowerCase().replace(/[()]/g, '').replace(/[\s_]+/g, '-');
  if (!normalized) return null;
  if (['true', '1', 'yes', 'y', 'dupr', 'dupr-match'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n', 'non-dupr', 'nondupr', 'non-dupr-match', 'nondupr-match'].includes(normalized)) return false;
  return null;
}

function sessionTypeMarker(session) {
  const raw = session?.raw || {};
  const names = [raw.sessionName, raw.name, raw.title, session?.sessionName, session?.title]
    .map(value => String(value || '').trim()).filter(Boolean);
  if (names.some(value => /^\(\s*NON[\s-]+DUPR[\s-]+MATCH\s*\)/i.test(value))) return 'NON-DUPR';
  if (names.some(value => /^\(\s*DUPR[\s-]+MATCH\s*\)/i.test(value))) return 'DUPR';
  return '';
}

function explicitSessionDuprFlag(session) {
  const raw = session?.raw || {};
  for (const value of [raw.duprMatch, session?.duprMatch, raw.isDuprMatch, session?.isDuprMatch]) {
    const parsed = parseDuprFlag(value);
    if (parsed !== null) return parsed;
  }
  return null;
}

function sessionStatus(session) { return session.isLive ? 'Live' : 'Completed'; }
function sessionStatusBadge(status) {
  const isLive = status === 'Live';
  const cls = isLive ? 'live' : 'ended';
  const liveDot = isLive ? '<span class="live-status-dot" aria-hidden="true"></span>' : '';
  return `<span class="status-pill ${cls}">${liveDot}${escapeHTML(status)}</span>`;
}
function sessionDateLabel(session) { return session.date ? fmtDate(session.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).replace(/, (\d{4})$/, ' $1') : 'Date unavailable'; }
function sessionClockLabel(value) {
  const text = String(value || '').trim();
  const twelveHour = text.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (twelveHour) return `${Number(twelveHour[1])}:${twelveHour[2]}${twelveHour[3].toUpperCase()}`;
  const twentyFourHour = text.match(/^(\d{1,2}):(\d{2})$/);
  if (twentyFourHour) {
    const hours = Number(twentyFourHour[1]);
    const suffix = hours >= 12 ? 'PM' : 'AM';
    return `${hours % 12 || 12}:${twentyFourHour[2]}${suffix}`;
  }
  return text.replace(/\s*(AM|PM)$/i, '$1');
}
function sessionTimeLabel(session) {
  const created = sessionClockLabel(session.startTime) || 'Time unavailable';
  const ended = sessionClockLabel(session.endTime) || (session.isLive ? 'In progress' : 'Time unavailable');
  return `Created at: ${created} Ended at: ${ended}`;
}
function sessionLocationLabel(session) { return session.location || 'Location not saved in this session'; }
function sessionLocationMatchTokens(value) {
  const ignored = new Set(['the', 'and', 'at', 'of', 'in', 'on', 'by', 'near', 'to', 'a', 'an', 'pickleball', 'court', 'courts', 'sports', 'sport', 'center', 'centre', 'club', 'general', 'santos', 'city', 'south', 'cotabato', 'philippines', 'barangay', 'brgy', 'purok', 'street', 'st', 'road', 'rd', 'avenue', 'ave', 'zone', 'compound']);
  return [...new Set(String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(token => token && !ignored.has(token)))];
}
function registeredCourtForSession(session) {
  const courts = asArray(state.data?.registeredCourts).filter(court => registeredCourtLogo(court));
  if (!courts.length) return null;
  const location = String(session?.location || '').trim();
  if (!location) return null;
  const normalizeLocation = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  const locationKey = normalizeLocation(location);
  if (!locationKey) return null;

  // Prefer an exact saved venue name/address before attempting a fuzzy match.
  for (const court of courts) {
    const keys = [court?.name, court?.location, court?.locationCoordinates?.label]
      .map(normalizeLocation).filter(Boolean);
    if (keys.includes(locationKey)) return court;
  }

  // Session coordinates are the most reliable fallback when the display
  // location text has been shortened or formatted differently.
  const sessionCoordinates = session?.locationCoordinates || {};
  const sessionLat = Number(sessionCoordinates.lat);
  const sessionLon = Number(sessionCoordinates.lon ?? sessionCoordinates.lng);
  if (Number.isFinite(sessionLat) && Number.isFinite(sessionLon)) {
    const nearby = courts.map(court => {
      const coordinates = court?.locationCoordinates || {};
      const lat = Number(coordinates.lat);
      const lon = Number(coordinates.lon ?? coordinates.lng);
      return { court, distance: Number.isFinite(lat) && Number.isFinite(lon) ? Math.hypot(lat - sessionLat, lon - sessionLon) : Infinity };
    }).filter(item => item.distance <= 0.002).sort((a, b) => a.distance - b.distance);
    if (nearby.length && (nearby.length === 1 || nearby[0].distance + 0.00001 < nearby[1].distance)) return nearby[0].court;
  }

  const locationTokens = sessionLocationMatchTokens(location);
  if (!locationTokens.length) return null;
  const scored = courts.map(court => {
    const keys = [court?.name, court?.location, court?.locationCoordinates?.label]
      .map(value => sessionLocationMatchTokens(value)).filter(tokens => tokens.length);
    let score = 0;
    let overlapCount = 0;
    for (const tokens of keys) {
      const overlap = locationTokens.filter(token => tokens.includes(token)).length;
      const candidateScore = overlap / Math.min(locationTokens.length, tokens.length);
      if (candidateScore > score || (candidateScore === score && overlap > overlapCount)) {
        score = candidateScore;
        overlapCount = overlap;
      }
    }
    return { court, score, overlapCount };
  }).filter(item => item.overlapCount > 0)
    .sort((a, b) => b.score - a.score || b.overlapCount - a.overlapCount);
  if (!scored.length || scored[0].score < 0.75) return null;
  const tied = scored.filter(item => Math.abs(item.score - scored[0].score) < 0.001 && item.overlapCount === scored[0].overlapCount);
  if (tied.length > 1) {
    // Some registered locations share a brand logo (for example, Summer's
    // Alabel and Bula branches). Only use a tied match when the logos agree.
    const tiedLogos = new Set(tied.map(item => registeredCourtLogo(item.court)));
    if (tiedLogos.size > 1) return null;
  }
  return scored[0].court;
}
function sessionCourtsLabel(session) {
  const courts = (session.courtNames || []).map(value => String(value || '').trim()).filter(Boolean);
  courts.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  return courts.join(', ') || 'Court details not saved';
}
function sessionPlayersLabel(session) { return `${(session.attendees || []).length} player${(session.attendees || []).length === 1 ? '' : 's'}`; }
function getLiveSessions() { return asArray(state.data?.sessions).filter(session => session?.isLive === true); }
function getLiveSession() { return getLiveSessions()[0] || null; }
function getLiveState(sessionId = '') {
  const id = String(sessionId || getLiveSession()?.id || '');
  return state.data?.liveStatesBySession?.[id] || (id === String(state.data?.liveSessionId || '') ? state.data?.liveState : null) || {};
}
function isDuprRegistrationSession(session) {
  return rankingSessionType(session) === 'DUPR';
}
function getRegistrationUrl(session = getLiveSession()) {
  if (!session || !state.organizer?.slug) return '';
  const params = new URLSearchParams({
    organizer: state.organizer.slug,
    session: session.id,
    dupr: isDuprRegistrationSession(session) ? '1' : '0'
  });
  return `/registration?${params.toString()}`;
}
function getLiveViewUrl(session = getLiveSession()) {
  const slug = String(state.organizer?.slug || '').trim();
  const path = slug ? `/${encodeURIComponent(slug)}/live` : '/live';
  const params = new URLSearchParams();
  if (!slug && state.organizer?.id) params.set('organizer', String(state.organizer.id));
  if (session?.id) params.set('session', String(session.id));
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
function navigateTo(path) { window.location.assign(path); }
function openToolTab(path) { window.open(path, '_blank', 'noopener'); }

function organizerClubName() {
  return String(state.organizer?.displayName || state.organizer?.clubName || 'PICKLE POINT MATCH').trim() || 'PICKLE POINT MATCH';
}
function pageHeading(eyebrow, title, subtitle, actions = '') {
  const brandedEyebrow = String(eyebrow).replace(/^HUSAY DINKERS(?=\s*\/)/i, organizerClubName());
  return `<div class="page-heading"><div class="heading-copy"><span class="eyebrow">${escapeHTML(brandedEyebrow)}</span><h1>${escapeHTML(title)}</h1><p class="subtitle">${escapeHTML(subtitle)}</p></div><div class="heading-actions">${actions}</div></div>`;
}
function statCard(label, value, foot, iconName, dark = false) {
  const target = Number(value);
  const isCount = String(value).trim() !== '' && Number.isFinite(target);
  const initialValue = isCount ? '0' : value;
  const countKey = `stat:${String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return `<article class="stat-card ${dark ? 'dark' : 'light'}"><div><p class="stat-label">${escapeHTML(label)}</p><p class="stat-value" aria-live="off"${isCount ? ` data-count-target="${target}" data-count-key="${escapeHTML(countKey)}"` : ''}>${escapeHTML(initialValue)}</p><div class="stat-foot">${escapeHTML(foot)}</div></div><span class="stat-icon">${icon(iconName)}</span></article>`;
}
function metricCount(pageKey, metricKey, value, id = '') {
  const rawValue = String(value ?? 0);
  const target = Number(rawValue);
  const isCount = rawValue.trim() !== '' && Number.isFinite(target);
  const idAttribute = id ? ` id="${escapeHTML(id)}"` : '';
  const countAttributes = isCount
    ? ` data-count-target="${target}" data-count-key="metric:${escapeHTML(pageKey)}:${escapeHTML(metricKey)}"`
    : '';
  return `<strong${idAttribute} aria-live="off"${countAttributes}>${isCount ? '0' : escapeHTML(rawValue)}</strong>`;
}

// Dashboard and page metric readouts share one counter so values animate consistently.
const dashboardCountFrames = new WeakMap();
function captureDashboardCountValues() {
  const values = new Map();
  $$('#pageContent [data-count-target][data-count-key]').forEach(node => {
    const key = node.dataset.countKey;
    const value = Number(String(node.textContent || '').replace(/,/g, '').trim());
    if (key && Number.isFinite(value)) values.set(key, value);
  });
  return values;
}
function animateDashboardCountValues(previousValues = new Map()) {
  const isDashboardPage = state.page === 'dashboard';
  $$('#pageContent [data-count-target][data-count-key]').forEach(node => {
    const target = Number(node.dataset.countTarget);
    if (!Number.isFinite(target)) return;

    const previousFrame = dashboardCountFrames.get(node);
    if (previousFrame) cancelAnimationFrame(previousFrame);

    const display = value => String(Math.round(value));
    if (isDashboardPage) {
      // Dashboard values settle in the same render task so refreshes never
      // animate the card widths or make the chart labels appear to jump.
      node.textContent = display(target);
      dashboardCountFrames.delete(node);
      return;
    }

    const key = node.dataset.countKey;
    const previousValue = previousValues.has(key) ? previousValues.get(key) : 0;
    const start = Number.isFinite(previousValue) ? previousValue : 0;
    node.textContent = display(start);

    if (start === target) {
      node.textContent = display(target);
      dashboardCountFrames.delete(node);
      return;
    }

    const duration = node.classList.contains('attendance-bar-value') ? 720 : 760;
    let startedAt = 0;
    const tick = timestamp => {
      if (!node.isConnected) {
        dashboardCountFrames.delete(node);
        return;
      }
      if (!startedAt) startedAt = timestamp;
      const progress = Math.min(1, (timestamp - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = display(start + (target - start) * eased);
      if (progress < 1) {
        dashboardCountFrames.set(node, requestAnimationFrame(tick));
      } else {
        node.textContent = display(target);
        dashboardCountFrames.delete(node);
      }
    };
    dashboardCountFrames.set(node, requestAnimationFrame(tick));
  });
}

function panelTitle(title, iconName, action = '') {
  return `<div class="panel-heading"><h2 class="panel-title"><span class="mini-icon">${icon(iconName)}</span>${escapeHTML(title)}</h2>${action}</div>`;
}
function emptyState(title, message, actionLabel = '', action = '') {
  return `<div class="empty-state"><span class="empty-icon">${icon('info')}</span><strong>${escapeHTML(title)}</strong><p>${escapeHTML(message)}</p>${actionLabel ? `<button class="btn btn-primary btn-sm" data-action="${escapeHTML(action)}">${escapeHTML(actionLabel)}</button>` : ''}</div>`;
}
function attendanceTrendCountForSession(session, matches) {
  const actualAttendees = asArray(session?.attendees).length;
  const savedCount = Math.max(0, Number(session?.playerCount) || 0);
  if (actualAttendees > 0) {
    // Keep a larger saved session total when it includes queue/left-player
    // check-ins that are not present in an older attendance snapshot.
    if (savedCount > actualAttendees) return { count: savedCount, source: 'session' };
    return { count: actualAttendees, source: 'attendance' };
  }

  // Some older imported sessions have a valid match history but no archived
  // attendance snapshot. Prefer a saved session count when one exists, then
  // use unique participants in that session's match logs rather than drawing
  // a misleading zero-height bar.
  if (savedCount > 0) return { count: savedCount, source: 'session' };

  const identities = new Set();
  const addParticipant = (person, queueId, fallbackName) => {
    const name = String(person?.name || fallbackName || '').trim();
    const normalized = normalizeName(name);
    const isPlaceholder = !normalized || ['unspecified', 'unnamed player', 'unknown player'].includes(normalized);
    const cloudId = String(person?.registeredCloudId || person?.registrationCloudId || person?.cloudId || person?.playerId || '').trim();
    const duprId = normalizeDuprId(person?.duprId || person?.duprID || person?.dupr_id);
    const localId = String(person?.id ?? queueId ?? '').trim();
    const identity = !isPlaceholder ? `name:${normalized}`
      : cloudId ? `cloud:${cloudId}`
        : duprId ? `dupr:${duprId}`
          : localId ? `id:${localId}` : '';
    if (identity) identities.add(identity);
  };

  for (const match of asArray(matches)) {
    if (String(match?.sessionId || '') !== String(session?.id || '')) continue;
    for (const [side, ids, names] of [
      ['team1', asArray(match?.teamA), asArray(match?.teamANames)],
      ['team2', asArray(match?.teamB), asArray(match?.teamBNames)]
    ]) {
      const snapshots = asArray(match?.raw?.[`${side}Players`]);
      const count = Math.max(ids.length, names.length, snapshots.length);
      for (let index = 0; index < count; index += 1) {
        addParticipant(snapshots[index] || null, ids[index], names[index] || snapshots[index]?.name || '');
      }
    }
  }
  return { count: identities.size, source: identities.size ? 'matches' : 'none' };
}
function chartMarkup(sessions, matches = []) {
  // Session data is newest-first. Render the full completed history oldest-to-newest
  // so the latest five bars can be the default rightmost viewport on every device.
  const history = asArray(sessions).filter(session => !session.isLive).slice().reverse();
  if (!history.length) return '<div class="chart-empty">Attendance activity will appear after an open-play session is completed.</div>';
  const trend = history.map(session => attendanceTrendCountForSession(session, matches));
  const values = trend.map(item => item.count);
  const maximum = values.reduce((current, value) => Math.max(current, value), 0);
  const max = Math.max(4, Math.ceil(maximum / 4) * 4);
  const bars = history.map((session, index) => {
    const value = values[index];
    const source = trend[index].source;
    const height = value ? Math.max(5, (value / max) * 100) : 0;
    const label = fmtDate(session.date, { month: 'short', day: 'numeric' });
    const sourceLabel = source === 'matches'
      ? 'unique players estimated from match records; attendance snapshot unavailable'
      : source === 'session' ? 'saved session attendance total' : 'players checked in';
    const countKey = `attendance-bar:${String(session.id ?? index)}`;
    return `<div class="attendance-bar-item" title="${escapeHTML(label)}: ${value} players (${escapeHTML(sourceLabel)})"><div class="attendance-bar-visual" style="--bar-height:${height}%"><span class="attendance-bar-value" data-count-target="${value}" data-count-key="${escapeHTML(countKey)}" aria-hidden="true">0</span><span class="attendance-bar-fill"></span></div><span class="attendance-bar-date">${escapeHTML(label)}</span></div>`;
  }).join('');
  // Each bar gets one-fifth of the visible plot width. Older bars extend to
  // the left, while scrolling to the end shows exactly the five newest entries.
  const trackWidth = Math.max(100, history.length * 20);
  return `<div class="attendance-chart" role="group" aria-label="Attendance per completed open-play session. Missing archived attendance is estimated from unique recorded match participants."><div class="attendance-y-axis"><span>${max}</span><span>${Math.round(max / 2)}</span><span>0</span></div><div class="attendance-plot" style="--bar-track-width:${trackWidth}%" role="region" aria-label="Attendance history. Swipe, drag or use the arrow keys horizontally to see previous attendance bars." tabindex="0"><span class="attendance-grid-line grid-top"></span><span class="attendance-grid-line grid-middle"></span><span class="attendance-grid-line grid-bottom"></span><div class="attendance-bars" style="--bar-count:${history.length};--bar-track-width:${trackWidth}%">${bars}</div></div></div>`;
}

function scrollAttendanceChartToLatest(viewport = $('.page-dashboard .attendance-plot')) {
  if (!viewport) return;
  window.requestAnimationFrame(() => {
    if (!viewport.isConnected) return;
    viewport.scrollLeft = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
  });
}
function liveBanner() {
  const sessions = getLiveSessions();
  if (!sessions.length) return '';
  const cards = sessions.map(session => {
    const liveState = getLiveState(session.id);
    const registrationUrl = getRegistrationUrl(session);
    const queueCount = asArray(liveState.queue).length;
    const courtsPlaying = asArray(liveState.courts).filter(court => court?.playing).length;
    const sessionQuery = `?session=${encodeURIComponent(session.id)}`;
    return `<section class="live-session-banner" data-live-session-card="${escapeHTML(session.id)}"><div class="live-session-copy"><strong><span class="status-pill live"><span class="live-status-dot" aria-hidden="true"></span>LIVE NOW</span> ${escapeHTML(session.title)}</strong><p>${sessionPlayersLabel(session)} checked in · ${queueCount} waiting in queue · ${courtsPlaying} active court${courtsPlaying === 1 ? '' : 's'}</p></div><div class="live-session-actions"><a class="btn btn-sm btn-primary" href="/queueing${sessionQuery}" target="_blank" rel="noopener">Open Queueing</a>${registrationUrl ? `<a class="btn btn-sm" href="${escapeHTML(registrationUrl)}" target="_blank" rel="noopener">Registration</a>` : ''}<a class="btn btn-sm" href="${escapeHTML(getLiveViewUrl(session))}" target="_blank" rel="noopener">Live View</a></div></section>`;
  }).join('');
  return `<div class="live-sessions-dashboard" aria-label="Active live sessions"><div class="live-sessions-dashboard-heading"><strong>Active Live Sessions</strong><span>${sessions.length} of 2 sessions live</span></div><div class="live-sessions-dashboard-list">${cards}</div></div>`;
}
let rankedPlayersCacheSignature = '';
let rankedPlayersCache = [];
function compareRankedPlayers(a, b) {
  const sa = playerStats(a), sb = playerStats(b);
  const rateA = sa.matches ? sa.wins / sa.matches : 0;
  const rateB = sb.matches ? sb.wins / sb.matches : 0;
  return sb.wins - sa.wins || rateB - rateA || sb.matches - sa.matches || a.name.localeCompare(b.name);
}
function rankProfileQuality(player) {
  // Prefer the more complete name after an organizer has expanded a player's
  // name, while still preserving the more complete profile details.
  return [
    player?.duprId, player?.nickname, player?.category && player.category !== 'Unspecified' ? player.category : '',
    player?.gender, player?.selfRating, player?.avatarId, player?.registeredAt
  ].filter(value => String(value || '').trim()).length + Math.min(2, String(player?.name || '').trim().length / 60);
}
function mergeDuplicateRankProfiles(current, incoming) {
  const currentName = normalizeName(current?.name);
  const incomingName = normalizeName(incoming?.name);
  const currentAliases = (Array.isArray(current?.nameAliases) ? current.nameAliases : []).map(normalizeName);
  const incomingAliases = (Array.isArray(incoming?.nameAliases) ? incoming.nameAliases : []).map(normalizeName);
  const currentLinksToIncoming = currentName !== incomingName && currentAliases.includes(incomingName);
  const incomingLinksToCurrent = currentName !== incomingName && incomingAliases.includes(currentName);
  const linkedByPreviousName = currentLinksToIncoming || incomingLinksToCurrent;

  // The profile that stores the other spelling as an alias is the profile
  // that was actually renamed. Its current name must win even when it is
  // shorter than the old name (for example, correcting a misspelled name).
  // Name length is not a reliable way to decide which profile is canonical.
  const preferred = linkedByPreviousName
    ? (currentLinksToIncoming && !incomingLinksToCurrent
        ? current
        : incomingLinksToCurrent && !currentLinksToIncoming
          ? incoming
          : (rankProfileQuality(incoming) > rankProfileQuality(current) ? incoming : current))
    : (rankProfileQuality(incoming) > rankProfileQuality(current) ? incoming : current);
  const fallback = preferred === current ? incoming : current;
  const merged = { ...fallback, ...preferred };
  // Never let an incomplete duplicate erase details from the better profile.
  for (const field of ['duprId', 'nickname', 'gender', 'selfRating', 'avatarId', 'registeredAt']) {
    if (!String(merged[field] || '').trim() && String(fallback[field] || '').trim()) merged[field] = fallback[field];
  }
  if (!merged.category || merged.category === 'Unspecified') merged.category = fallback.category || 'Unspecified';
  merged.matches = Math.max(Number(current.matches) || 0, Number(incoming.matches) || 0);
  merged.wins = Math.max(Number(current.wins) || 0, Number(incoming.wins) || 0);
  merged.losses = Math.max(Number(current.losses) || 0, Number(incoming.losses) || 0);
  merged.nameAliases = [...new Set([
    ...(Array.isArray(current.nameAliases) ? current.nameAliases : []),
    ...(Array.isArray(incoming.nameAliases) ? incoming.nameAliases : []),
    current.name, incoming.name
  ].map(name => String(name || '').trim()).filter(name => name && normalizeName(name) !== normalizeName(merged.name)))].slice(-20);
  merged.historicalOnly = current.historicalOnly === true && incoming.historicalOnly === true;
  return merged;
}
function getCanonicalRankProfileForName(name, profiles = state.data?.players || []) {
  const key = normalizeName(name);
  if (!key) return null;
  const matches = profiles.filter(profile => {
    const primaryName = normalizeName(profile?.name);
    const aliases = (Array.isArray(profile?.nameAliases) ? profile.nameAliases : []).map(normalizeName);
    return primaryName === key || aliases.includes(key);
  });
  if (!matches.length) return null;

  // When a session or match still carries an old spelling, prefer the profile
  // that explicitly records that spelling as an alias. This resolves history
  // to the renamed Registered Player entry instead of reviving a stale name.
  const renamedProfiles = matches.filter(profile =>
    normalizeName(profile?.name) !== key
    && (Array.isArray(profile?.nameAliases) ? profile.nameAliases : []).some(alias => normalizeName(alias) === key)
  );
  const candidates = renamedProfiles.length
    ? renamedProfiles
    : matches.filter(profile => normalizeName(profile?.name) === key);
  return candidates.reduce((best, profile) =>
    rankProfileQuality(profile) > rankProfileQuality(best) ? profile : best
  , candidates[0]) || matches[0];
}
let uniqueRankablePlayersCacheSignature = '';
let uniqueRankablePlayersCache = [];
function rankingCacheSignature() {
  return state.rankingDataSignature || state.dataSignature || 'initial';
}
function getUniqueRankablePlayers() {
  const signature = rankingCacheSignature();
  if (uniqueRankablePlayersCacheSignature === signature) return uniqueRankablePlayersCache;
  const players = state.data?.players || [];
  const parents = players.map((_, index) => index);
  const findRoot = index => parents[index] === index ? index : (parents[index] = findRoot(parents[index]));
  const union = (left, right) => {
    const a = findRoot(left), b = findRoot(right);
    if (a !== b) parents[b] = a;
  };
  const ownerByName = new Map();
  players.forEach((player, index) => {
    const aliases = Array.isArray(player?.nameAliases) ? player.nameAliases : [];
    const keys = [...new Set([player?.name, ...aliases].map(normalizeName).filter(Boolean))];
    for (const key of keys) {
      if (ownerByName.has(key)) union(index, ownerByName.get(key));
      else ownerByName.set(key, index);
    }
  });
  const grouped = new Map();
  players.forEach((player, index) => {
    const root = findRoot(index);
    grouped.set(root, grouped.has(root) ? mergeDuplicateRankProfiles(grouped.get(root), player) : player);
  });
  uniqueRankablePlayersCacheSignature = signature;
  uniqueRankablePlayersCache = [...grouped.values()];
  return uniqueRankablePlayersCache;
}
function getRankedPlayers() {
  const signature = rankingCacheSignature();
  if (rankedPlayersCacheSignature === signature) return rankedPlayersCache;
  const players = getUniqueRankablePlayers();
  players.sort(compareRankedPlayers);
  rankedPlayersCacheSignature = signature;
  rankedPlayersCache = players;
  return rankedPlayersCache;
}
// Both the dashboard preview and the All Sessions Player Rankings table must
// use this exact same eligible, sorted list. Historical-only names are kept in
// match history, but are not registered leaderboard entries.
function getOverallRankedPlayers() {
  return getRankedPlayers().filter(player => !player.historicalOnly);
}
function topRankedPlayers(limit = 5) {
  const count = Math.max(0, Math.floor(Number(limit) || 0));
  return getOverallRankedPlayers().slice(0, count);
}

let rankingPerformanceCache = null;
function addRankingLookup(map, key, profileIndex) {
  const clean = String(key ?? '').trim();
  if (!clean) return;
  let indexes = map.get(clean);
  if (!indexes) map.set(clean, indexes = new Set());
  indexes.add(profileIndex);
}
function addRankingLookupValues(map, values, profileIndex) {
  for (const value of values || []) addRankingLookup(map, value, profileIndex);
}
function buildCanonicalRankProfileLookup() {
  const byName = new Map();
  const add = (key, profile, isAlias) => {
    if (!key) return;
    let candidates = byName.get(key);
    if (!candidates) byName.set(key, candidates = []);
    if (!candidates.some(entry => entry.profile === profile)) candidates.push({ profile, isAlias });
  };
  for (const profile of asArray(state.data?.players)) {
    const primary = normalizeName(profile?.name);
    if (primary) add(primary, profile, false);
    for (const alias of asArray(profile?.nameAliases)) {
      const key = normalizeName(alias);
      if (key) add(key, profile, key !== primary);
    }
  }
  const lookup = new Map();
  for (const [key, entries] of byName) {
    const renamed = entries.filter(entry => entry.isAlias && normalizeName(entry.profile?.name) !== key);
    const candidates = (renamed.length ? renamed : entries.filter(entry => normalizeName(entry.profile?.name) === key))
      .map(entry => entry.profile);
    const pool = candidates.length ? candidates : entries.map(entry => entry.profile);
    const best = pool.reduce((current, candidate) =>
      rankProfileQuality(candidate) > rankProfileQuality(current) ? candidate : current
    , pool[0]);
    if (best) lookup.set(key, best);
  }
  return lookup;
}
function buildRankingPerformanceCache() {
  const signature = rankingCacheSignature();
  if (rankingPerformanceCache?.signature === signature) return rankingPerformanceCache;

  const profiles = getUniqueRankablePlayers();
  const metadata = profiles.map((player, index) => {
    const ppmIds = new Set([player?.ppmId, player?.registeredPlayerId]
      .map(value => String(value ?? '').trim().toUpperCase()).filter(value => /^PPM-\d{4,}$/.test(value)));
    const cloudIds = new Set([
      player?.cloudId, player?.registeredCloudId, player?.registrationCloudId, player?.id
    ].map(value => String(value ?? '').trim()).filter(Boolean));
    const duprIds = new Set([player?.duprId, player?.duprID, player?.dupr_id].map(normalizeDuprId).filter(Boolean));
    const nameKeys = new Set([player?.name, ...asArray(player?.nameAliases)].map(normalizeName).filter(Boolean));
    return {
      index, player, ppmIds, cloudIds, duprIds, nameKeys,
      genderKey: normalizeName(player?.gender || player?.sex),
      categoryKey: categoryCode(player?.category),
      nicknameKey: normalizeName(player?.nickname),
      checkInPpmId: String(player?.ppmId || player?.registeredPlayerId || '').trim().toUpperCase(),
      checkInDuprId: String(player?.duprId || player?.duprID || player?.dupr_id || '').trim().toUpperCase(),
      checkInCloudIds: new Set([player?.cloudId, player?.registeredCloudId, player?.registrationCloudId, player?.id]
        .map(value => String(value ?? '').trim()).filter(Boolean))
    };
  });

  const ppmLookup = new Map();
  const cloudLookup = new Map();
  const duprLookup = new Map();
  const nameLookup = new Map();
  const profileIndexByRef = new WeakMap();
  const profileIndexByName = new Map();
  metadata.forEach(meta => {
    profileIndexByRef.set(meta.player, meta.index);
    addRankingLookupValues(ppmLookup, meta.ppmIds, meta.index);
    addRankingLookupValues(cloudLookup, meta.cloudIds, meta.index);
    addRankingLookupValues(duprLookup, meta.duprIds, meta.index);
    addRankingLookupValues(nameLookup, meta.nameKeys, meta.index);
    for (const key of meta.nameKeys) if (!profileIndexByName.has(key)) profileIndexByName.set(key, meta.index);
  });

  // Reproduce the old unique-nickname fallback once, rather than scanning all
  // registered profiles again for every legacy queue-only match.
  const nicknameGroups = new Map();
  for (const candidate of asArray(state.data?.players)) {
    const nickname = normalizeName(candidate?.nickname);
    const category = categoryCode(candidate?.category);
    const gender = normalizeName(candidate?.gender);
    if (!nickname || !category || !gender) continue;
    const key = `${nickname}\u001f${category}\u001f${gender}`;
    let group = nicknameGroups.get(key);
    if (!group) nicknameGroups.set(key, group = { identityKeys: new Set(), candidates: [] });
    const identity = normalizeDuprId(candidate?.duprId || candidate?.duprID || candidate?.dupr_id)
      || String(candidate?.cloudId || candidate?.registeredCloudId || candidate?.id || normalizeName(candidate?.name));
    group.identityKeys.add(identity);
    group.candidates.push(candidate);
  }
  metadata.forEach(meta => {
    if (!meta.nicknameKey || !meta.categoryKey || !meta.genderKey) return;
    const group = nicknameGroups.get(`${meta.nicknameKey}\u001f${meta.categoryKey}\u001f${meta.genderKey}`);
    if (!group || group.identityKeys.size !== 1) return;
    const player = meta.player;
    const firstDuprId = [...meta.duprIds][0] || '';
    const playerCloudId = String(player?.cloudId || player?.registeredCloudId || player?.registrationCloudId || player?.id || '');
    const playerName = normalizeName(player?.name);
    meta.nicknameFallbackAllowed = group.candidates.some(candidate =>
      normalizeDuprId(candidate?.duprId || candidate?.duprID || candidate?.dupr_id) === firstDuprId
      || String(candidate?.cloudId || candidate?.registeredCloudId || candidate?.id || '') === playerCloudId
      || normalizeName(candidate?.name) === playerName
    );
  });

  const sessionsById = new Map(asArray(state.data?.sessions).map(session => [String(session?.id || ''), session]));
  const matchesBySession = new Map();
  const queueProfilesBySession = new Map();
  const checkInBySessionProfile = new Map();
  const durationsByProfile = new Map();
  const durationsBySession = new Map();

  const attendeeCloudIds = person => [person?.registeredCloudId, person?.registrationCloudId, person?.cloudId, person?.playerId]
    .map(value => String(value ?? '').trim()).filter(Boolean);
  const attendeeDuprIds = person => [person?.duprId, person?.duprID, person?.dupr_id]
    .map(normalizeDuprId).filter(Boolean);
  const attendeeNames = person => [person?.name, person?.playerName, person?.displayName]
    .map(normalizeName).filter(Boolean);

  function resolveQueueProfiles(person) {
    const cloudIds = attendeeCloudIds(person);
    const ppmId = String(person?.ppmId || person?.registeredPlayerId || '').trim().toUpperCase();
    const duprIds = attendeeDuprIds(person);
    const names = attendeeNames(person);
    const gender = normalizeName(person?.gender || person?.sex);
    const nicknameName = names[0] || '';
    const matched = [];
    for (const meta of metadata) {
      let belongs = false;
      if (ppmId && meta.ppmIds.size) {
        belongs = meta.ppmIds.has(ppmId);
      } else {
        const genderConflicts = gender && meta.genderKey && gender !== meta.genderKey;
        const cloudMatches = cloudIds.some(id => meta.cloudIds.has(id));
        const duprMatches = duprIds.some(id => meta.duprIds.has(id));
        belongs = cloudMatches
          || (!genderConflicts && duprMatches)
          || ((!duprIds.length || genderConflicts || !meta.duprIds.size) && names.some(name => meta.nameKeys.has(name)));
      }
      if (!belongs && nicknameName && nicknameName === meta.nicknameKey && meta.nicknameFallbackAllowed) belongs = true;
      if (belongs) matched.push(meta.index);
    }
    return matched;
  }
  function attendeeMatchesCheckIn(meta, person) {
    const ids = [person?.registeredCloudId, person?.registrationCloudId, person?.playerId, person?.cloudId]
      .map(value => String(value ?? '').trim()).filter(Boolean);
    const ppmId = String(person?.ppmId || person?.registeredPlayerId || '').trim().toUpperCase();
    if (ppmId && meta.checkInPpmId) return ppmId === meta.checkInPpmId;
    if (ids.some(id => meta.checkInCloudIds.has(id))) return true;
    const duprId = String(person?.duprId || person?.duprID || person?.dupr_id || '').trim().toUpperCase();
    const attendeeGender = normalizeName(person?.gender || person?.sex);
    const genderConflicts = attendeeGender && meta.genderKey && attendeeGender !== meta.genderKey;
    if (meta.checkInDuprId && duprId && !genderConflicts) return meta.checkInDuprId === duprId;
    return meta.nameKeys.has(normalizeName(person?.name || person?.playerName || person?.displayName));
  }

  for (const session of asArray(state.data?.sessions)) {
    const sessionId = String(session?.id || '');
    const queueLookup = new Map();
    const checkInLookup = new Map();
    for (const attendee of asArray(session?.attendees)) {
      const profileIndexes = resolveQueueProfiles(attendee);
      const queueKeys = [attendee?.id, attendee?._attendanceKey]
        .map(value => String(value ?? '').trim()).filter(Boolean);
      for (const index of profileIndexes) {
        for (const queueKey of queueKeys) {
          addRankingLookup(queueLookup, queueKey, index);
          if (queueKey.startsWith('id:')) addRankingLookup(queueLookup, queueKey.slice(3), index);
        }
      }
      const checkInValue = attendanceCheckInValue(attendee);
      // Preserve the first matching attendee exactly like Array.find() in the
      // previous implementation, even when that first record has no timestamp.
      // A later duplicate must not silently replace an intentionally blank time.
      for (const meta of metadata) {
        if (!checkInLookup.has(meta.index) && attendeeMatchesCheckIn(meta, attendee)) {
          checkInLookup.set(meta.index, checkInValue ?? null);
        }
      }
    }
    queueProfilesBySession.set(sessionId, queueLookup);
    checkInBySessionProfile.set(sessionId, checkInLookup);
  }

  function collectSnapshotMatches(snapshot, matched) {
    if (!snapshot || typeof snapshot !== 'object') return;
    const ppmId = String(snapshot.ppmId || snapshot.registeredPlayerId || '').trim().toUpperCase();
    if (ppmId) {
      for (const index of (ppmLookup.get(ppmId) || [])) matched.add(index);
      return;
    }
    const cloudIds = [snapshot.registeredCloudId, snapshot.registrationCloudId, snapshot.cloudId, snapshot.playerId]
      .map(value => String(value ?? '').trim()).filter(Boolean);
    const dupIds = [snapshot.duprId, snapshot.duprID, snapshot.dupr_id, snapshot.dupr]
      .map(normalizeDuprId).filter(Boolean);
    const gender = normalizeName(snapshot.gender || snapshot.sex);
    const name = normalizeName(snapshot.name);
    const candidates = new Set();
    for (const id of cloudIds) for (const index of (cloudLookup.get(id) || [])) candidates.add(index);
    for (const id of dupIds) for (const index of (duprLookup.get(id) || [])) candidates.add(index);
    if (name) for (const index of (nameLookup.get(name) || [])) candidates.add(index);
    for (const index of candidates) {
      const meta = metadata[index];
      if (cloudIds.some(id => meta.cloudIds.has(id))) { matched.add(index); continue; }
      const genderConflicts = gender && meta.genderKey && gender !== meta.genderKey;
      if (dupIds.length) {
        if (!genderConflicts && meta.duprIds.size) {
          if (dupIds.some(id => meta.duprIds.has(id))) matched.add(index);
        } else if (name && meta.nameKeys.has(name)) {
          matched.add(index);
        }
      } else if (name && meta.nameKeys.has(name)) {
        matched.add(index);
      }
    }
  }

  const canonicalProfileByName = buildCanonicalRankProfileLookup();
  for (const match of asArray(state.data?.matches)) {
    const sessionId = String(match?.sessionId || '').trim();
    if (!matchesBySession.has(sessionId)) matchesBySession.set(sessionId, []);
    matchesBySession.get(sessionId).push(match);

    const matched = new Set();
    const raw = match?.raw || {};
    const snapshots = [...asArray(raw.team1Players), ...asArray(raw.team2Players)];
    if (snapshots.length) {
      for (const snapshot of snapshots) collectSnapshotMatches(snapshot, matched);
    } else {
      const teamNames = [...asArray(match?.teamANames), ...asArray(match?.teamBNames)];
      for (const name of teamNames) {
        const key = normalizeName(name);
        if (key) for (const index of (nameLookup.get(key) || [])) matched.add(index);
      }
    }

    // Retain the old session-scoped queue-ID fallback for legacy logs, while
    // using a prebuilt crosswalk instead of scanning every player per match.
    const queueIds = new Set([
      ...asArray(match?.teamA), ...asArray(match?.teamB),
      ...asArray(raw.team1Ids), ...asArray(raw.team2Ids)
    ].map(value => String(value ?? '').trim()).filter(Boolean));
    const queueLookup = queueProfilesBySession.get(sessionId);
    if (queueIds.size && queueLookup) {
      for (const queueId of queueIds) for (const index of (queueLookup.get(queueId) || [])) matched.add(index);
    }

    if (!matched.size) continue;
    const duration = rankingDurationSeconds(match);
    if (!duration) continue;
    let sessionDurations = durationsBySession.get(sessionId);
    if (!sessionDurations) durationsBySession.set(sessionId, sessionDurations = new Map());
    for (const index of matched) {
      durationsByProfile.set(index, (durationsByProfile.get(index) || 0) + duration);
      sessionDurations.set(index, (sessionDurations.get(index) || 0) + duration);
    }
  }

  rankingPerformanceCache = {
    signature,
    profiles,
    metadata,
    profileIndexByRef,
    profileIndexByName,
    ppmLookup,
    cloudLookup,
    duprLookup,
    nameLookup,
    matchesBySession,
    sessionsById,
    canonicalProfileByName,
    durationsByProfile,
    durationsBySession,
    checkInBySessionProfile,
    sessionRankings: new Map(),
    fallbackMetrics: new Map()
  };
  return rankingPerformanceCache;
}
function rankingProfileIndexForPlayer(player, cache = buildRankingPerformanceCache()) {
  if (player && typeof player === 'object') {
    const known = cache.profileIndexByRef.get(player);
    if (known !== undefined) return known;
  }
  const ppmIds = [player?.ppmId, player?.registeredPlayerId].map(value => String(value ?? '').trim().toUpperCase()).filter(Boolean);
  for (const id of ppmIds) {
    const indexes = cache.ppmLookup.get(id);
    if (indexes?.size) return indexes.values().next().value;
  }
  const cloudIds = [player?.cloudId, player?.registeredCloudId, player?.registrationCloudId, player?.id].map(value => String(value ?? '').trim()).filter(Boolean);
  for (const id of cloudIds) {
    const indexes = cache.cloudLookup.get(id);
    if (indexes?.size) return indexes.values().next().value;
  }
  const duprIds = [player?.duprId, player?.duprID, player?.dupr_id].map(normalizeDuprId).filter(Boolean);
  for (const id of duprIds) {
    const indexes = cache.duprLookup.get(id);
    if (indexes?.size) return indexes.values().next().value;
  }
  for (const name of [player?.name, ...asArray(player?.nameAliases)].map(normalizeName).filter(Boolean)) {
    const index = cache.profileIndexByName.get(name);
    if (index !== undefined) return index;
  }
  return -1;
}
function rankingMetricsFromCache(player, session = null, cache = buildRankingPerformanceCache()) {
  const sessionId = session ? String(session.id) : 'all';
  const profileIndex = rankingProfileIndexForPlayer(player, cache);
  if (profileIndex < 0) {
    const key = `${sessionId}|${normalizeName(player?.name)}|${String(player?.ppmId || player?.duprId || '')}`;
    if (cache.fallbackMetrics.has(key)) return cache.fallbackMetrics.get(key);
    const fallback = rankingSessionPlayerMetricsLegacy(player, session);
    cache.fallbackMetrics.set(key, fallback);
    return fallback;
  }
  const duration = session
    ? (cache.durationsBySession.get(sessionId)?.get(profileIndex) || 0)
    : (cache.durationsByProfile.get(profileIndex) || 0);
  const checkInValue = session ? cache.checkInBySessionProfile.get(sessionId)?.get(profileIndex) : null;
  return {
    gameDurationSeconds: duration,
    gameDurationLabel: rankingDurationLabel(duration),
    checkInTimeLabel: session ? rankingCheckInLabel(checkInValue) : '',
    showCheckInTime: !!session
  };
}
function getCachedSessionRanking(session) {
  const cache = buildRankingPerformanceCache();
  const sessionId = String(session?.id || '');
  if (cache.sessionRankings.has(sessionId)) return cache.sessionRankings.get(sessionId);
  const ranked = new Map();
  const ensure = name => {
    const clean = String(name || '').trim();
    const key = normalizeName(clean);
    if (!key) return null;
    const profile = cache.canonicalProfileByName.get(key) || {};
    const canonicalName = String(profile.name || clean);
    const canonicalKey = normalizeName(canonicalName) || key;
    if (!ranked.has(canonicalKey)) {
      ranked.set(canonicalKey, { name: canonicalName, nickname: profile.nickname || '', gender: profile.gender || '', category: profile.category || '', wins: 0, losses: 0, matches: 0, winRate: 0 });
    }
    return ranked.get(canonicalKey);
  };
  asArray(session?.attendees).forEach(person => ensure(person?.name));
  for (const match of (cache.matchesBySession.get(sessionId) || [])) {
    const a = asArray(match.teamANames).map(ensure).filter(Boolean);
    const b = asArray(match.teamBNames).map(ensure).filter(Boolean);
    const score = String(match.raw?.score || match.scoreLabel || '').match(/^(\d{1,2})\s*[-–:]\s*(\d{1,2})$/);
    let winner = match.winner;
    if (score && Number(score[1]) !== Number(score[2])) winner = Number(score[1]) > Number(score[2]) ? 'A' : 'B';
    if (!winner) continue;
    [...a, ...b].forEach(player => { player.matches += 1; });
    a.forEach(player => { if (winner === 'A') player.wins += 1; else player.losses += 1; });
    b.forEach(player => { if (winner === 'B') player.wins += 1; else player.losses += 1; });
  }
  const result = [...ranked.values()]
    .filter(player => player.matches > 0)
    .map(player => ({ ...player, winRate: Math.round(player.wins / player.matches * 100) }))
    .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.losses - b.losses || b.matches - a.matches || a.name.localeCompare(b.name));
  cache.sessionRankings.set(sessionId, result);
  return result;
}
function scheduleAfterPaint(callback) {
  // Yield one paint after the lightweight dashboard shell, without an idle
  // timeout that can leave rankings blank for an arbitrary length of time.
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => callback());
  });
}
function liveTimestamp(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = String(value ?? '').trim();
  if (!text) return NaN;
  if (/^\d+(?:\.\d+)?$/.test(text)) return Number(text);
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : NaN;
}
function elapsedClockLabel(value) {
  const started = liveTimestamp(value);
  if (!Number.isFinite(started) || started <= 0) return '--:--';
  const seconds = Math.max(0, Math.floor((Date.now() - started) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainder = seconds % 60;
  return hours ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}` : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}
function waitingClockLabel(value) {
  const started = liveTimestamp(value);
  if (!Number.isFinite(started) || started <= 0) return '0m';
  const minutes = Math.max(0, Math.floor((Date.now() - started) / 60000));
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
function livePlayerLabel(player) {
  if (!player) return 'Player';
  const name = String(player.name || 'Player').trim();
  const nickname = String(player.nickname || '').trim();
  return nickname && normalizeName(nickname) !== normalizeName(name) ? `${name} (${nickname})` : name;
}
function courtPlayerChip(player, waiting = false) {
  if (!player) return '';
  const waitStart = player.waitingSince || player.queuedAt || '';
  return `<span class="court-player-chip" title="${escapeHTML(livePlayerLabel(player))}"><span class="court-player-name">${escapeHTML(livePlayerLabel(player))}</span>${waiting ? `<small data-wait-clock="${escapeHTML(String(waitStart))}">${escapeHTML(waitingClockLabel(waitStart))} wait</small>` : ''}</span>`;
}
function courtTile(court, playersById, sessionTitle = '') {
  const waitingOnly = Boolean(court.waitingOnly);
  const playing = Boolean(court.playing);
  const status = waitingOnly ? 'UP NEXT' : playing ? 'PLAYING' : 'READY';
  const statusClass = waitingOnly ? 'up-next' : playing ? 'playing' : 'ready';
  const rawPlayers = asArray(court.players);
  const players = rawPlayers.map(entry => entry && typeof entry === 'object' ? entry : playersById.get(String(entry))).filter(Boolean);
  const courtNumber = Number(court.number);
  const baseCourtName = waitingOnly
    ? (String(court.name || '').trim() || `Up Next ${court.waitingOrder || ''}`).trim()
    : (String(court.name || '').trim() || (courtNumber > 0 ? `Court ${courtNumber}` : 'Court'));
  const courtName = sessionTitle ? `${sessionTitle} · ${baseCourtName}` : baseCourtName;
  const start = playing ? (court.start || '') : '';
  const timer = `<span class="court-tile-timer${playing ? ' is-running' : ''}" ${playing && start ? `data-court-clock="${escapeHTML(String(start))}"` : ''}><small>Timer</small><strong>${playing ? escapeHTML(elapsedClockLabel(start)) : '--:--'}</strong></span>`;
  const roster = players.length
    ? players.slice(0, 6).map(player => courtPlayerChip(player)).join('') + (players.length > 6 ? `<span class="court-player-more">+${players.length - 6} more</span>` : '')
    : `<span class="court-player-empty">${waitingOnly ? 'Waiting for next lineup' : 'No players assigned yet'}</span>`;
  return `<article class="court-tile court-tile-${statusClass}" title="${escapeHTML(courtName)} · ${status}"><div class="court-tile-heading"><strong>${escapeHTML(courtName)}</strong><span class="court-tile-status">${status}</span></div><div class="court-tile-meta">${timer}<span class="court-tile-player-count">${players.length} player${players.length === 1 ? '' : 's'}</span></div><div class="court-tile-roster">${roster}</div></article>`;
}
function waitingQueueTile(liveState, playersById, sessionTitle = '') {
  const queue = asArray(liveState?.queue).map(entry => entry && typeof entry === 'object' ? entry : playersById.get(String(entry))).filter(Boolean);
  if (!queue.length) return '';
  const roster = queue.slice(0, 6).map(player => courtPlayerChip(player, true)).join('') + (queue.length > 6 ? `<span class="court-player-more">+${queue.length - 6} more waiting</span>` : '');
  return `<article class="court-tile court-tile-waiting" title="${escapeHTML(sessionTitle ? `${sessionTitle} · Waiting Queue` : 'Players waiting in the queue')}"><div class="court-tile-heading"><strong>${escapeHTML(sessionTitle ? `${sessionTitle} · Waiting Queue` : 'Waiting Queue')}</strong><span class="court-tile-status">WAITING</span></div><div class="court-tile-meta"><span class="court-tile-player-count">${queue.length} player${queue.length === 1 ? '' : 's'} waiting</span></div><div class="court-tile-roster">${roster}</div></article>`;
}
function courtStatusMarkup(liveSessions) {
  const sessions = Array.isArray(liveSessions) ? liveSessions : (liveSessions ? [liveSessions] : []);
  if (!sessions.length) return '<div class="court-empty-note"><strong>No live session</strong><span>There is no active open-play session, so no live court tiles are shown.</span></div>';
  const allTiles = [];
  for (const session of sessions) {
    const liveState = getLiveState(session.id);
    const roster = [...asArray(liveState.players), ...asArray(liveState.left)];
    const playersById = new Map(roster.map(player => [String(player?.id), player]));
    // Sort each session's courts independently so Court 1 remains first
    // within that session's group on desktop, tablet and phone.
    const courts = asArray(liveState.courts).map((court, index) => ({ court, index })).sort((a, b) => {
      const sortNumber = court => {
        const explicit = Number(court?.number);
        if (Number.isFinite(explicit) && explicit > 0) return explicit;
        const fromName = String(court?.name || '').match(/\bcourt\s*#?\s*(\d+)/i);
        return fromName ? Number(fromName[1]) : Number.MAX_SAFE_INTEGER;
      };
      return sortNumber(a.court) - sortNumber(b.court) || a.index - b.index;
    }).map(entry => entry.court);
    for (const court of courts) allTiles.push(courtTile(court, playersById, session.title));
    const queueTile = waitingQueueTile(liveState, playersById, session.title);
    if (queueTile) allTiles.push(queueTile);
    if (!courts.length && !queueTile) {
      allTiles.push(`<div class="court-empty-note"><strong>${escapeHTML(session.title)}</strong><span>No courts or waiting players are configured for this session yet.</span></div>`);
    }
  }
  return allTiles.join('');
}

const REGISTERED_COURT_NEW_MARKER_WINDOW_MS = 10 * 60 * 1000;
function registeredCourtMapMarkerStatus(registeredAt, isLive, now = Date.now()) {
  if (isLive) return 'live';
  const registeredTime = Date.parse(String(registeredAt || ''));
  if (Number.isFinite(registeredTime) && now - registeredTime < REGISTERED_COURT_NEW_MARKER_WINDOW_MS) return 'new';
  return 'idle';
}
function updateRegisteredCourtMapMarkerBorders() {
  const now = Date.now();
  document.querySelectorAll('.dashboard-map-pin-court[data-registered-court-marker="true"]').forEach(marker => {
    const status = registeredCourtMapMarkerStatus(
      marker.dataset.registeredAt,
      marker.dataset.registeredCourtLive === 'true',
      now
    );
    marker.classList.toggle('is-live', status === 'live');
    marker.classList.toggle('is-new', status === 'new');
  });
}
function updateCourtStatusClocks() {
  if (document.hidden || state.page !== 'dashboard') return;
  updateRegisteredCourtMapMarkerBorders();
  // Per-second timer text can change card dimensions while the page is being
  // read. Pause these tiny visual updates until the dashboard is back at top.
  if (isDashboardPageScrolled()) return;
  document.querySelectorAll('[data-court-clock]').forEach(node => {
    const value = node.querySelector('strong');
    const nextLabel = elapsedClockLabel(node.dataset.courtClock);
    if (value && value.textContent !== nextLabel) value.textContent = nextLabel;
  });
  document.querySelectorAll('[data-wait-clock]').forEach(node => {
    const nextLabel = `${waitingClockLabel(node.dataset.waitClock)} wait`;
    if (node.textContent !== nextLabel) node.textContent = nextLabel;
  });
}
function mapSessionsForPins(includeRegisteredCourts = false) {
  const byLocation = new Map();
  const matchCountBySession = new Map();
  for (const match of (state.data?.matches || [])) {
    const key = String(match.sessionId || '');
    if (key) matchCountBySession.set(key, (matchCountBySession.get(key) || 0) + 1);
  }
  for (const session of (state.data?.sessions || [])) {
    // The marker address must come from the saved Location field only.
    // A session title/name is intentionally never used as a geocoding fallback.
    const location = String(session.location || session.raw?.duprLocation || session.raw?.location || '').trim();
    if (!location) continue;
    const key = normalizeName(location);
    if (!key) continue;
    const coordinates = normalizeMapLocationCoordinates(session.locationCoordinates || session.raw?.duprLocationCoordinates || session.raw?.locationCoordinates);
    if (!byLocation.has(key)) byLocation.set(key, { location, coordinates, sessions: [], courts: [] });
    else if (!byLocation.get(key).coordinates && coordinates) byLocation.get(key).coordinates = coordinates;
    byLocation.get(key).sessions.push({
      id: String(session.id || ''),
      title: String(session.title || 'Open Play Session'),
      date: String(session.date || ''),
      time: sessionTimeLabel(session),
      startedAt: session.startedAt || null,
      isLive: Boolean(session.isLive),
      playerCount: (session.attendees || []).length,
      matchCount: matchCountBySession.get(String(session.id)) || 0,
      courtNames: asArray(session.courtNames),
      locationCoordinates: normalizeMapLocationCoordinates(session.locationCoordinates || session.raw?.duprLocationCoordinates || session.raw?.locationCoordinates)
    });
  }

  const sessionLocations = [...byLocation.values()].map(item => ({
    ...item,
    isLive: asArray(item.sessions).some(entry => entry.isLive === true)
  }));
  if (!includeRegisteredCourts) return sessionLocations;

  // Merge a session into a registered court when the saved address or GPS pin
  // identifies the same venue. This avoids two overlapping pins and lets the
  // registered court marker show the live state of its current session.
  const distanceBetweenMapPoints = (first, second) => {
    const a = normalizeMapLocationCoordinates(first);
    const b = normalizeMapLocationCoordinates(second);
    if (!a || !b) return Infinity;
    const radians = value => value * Math.PI / 180;
    const dLat = radians(b.lat - a.lat);
    const dLon = radians(b.lon - a.lon);
    const lat1 = radians(a.lat), lat2 = radians(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  };
  const matchedSessionLocations = new Set();
  const registeredCourtLocations = asArray(state.data?.registeredCourts).map(court => {
    const location = String(court?.location || '').trim();
    const id = String(court?.id || '').trim();
    if (!location || !id) return null;
    const coordinates = normalizeMapLocationCoordinates(court.locationCoordinates || court.coordinates || court);
    const locationKey = normalizeName(location);
    const matchingSessions = sessionLocations.filter(sessionLocation => {
      const sameAddress = normalizeName(sessionLocation.location) === locationKey;
      const sessionCoordinates = sessionLocation.coordinates || asArray(sessionLocation.sessions)
        .map(entry => normalizeMapLocationCoordinates(entry.locationCoordinates)).find(Boolean);
      const sameMapPoint = distanceBetweenMapPoints(coordinates, sessionCoordinates) <= 200;
      if (!sameAddress && !sameMapPoint) return false;
      matchedSessionLocations.add(sessionLocation);
      return true;
    }).flatMap(sessionLocation => asArray(sessionLocation.sessions));
    const isLive = matchingSessions.some(entry => entry.isLive === true);
    return {
      mapKey: `registered-court:${id}`,
      location,
      coordinates,
      sessions: matchingSessions,
      isLive,
      courts: [{
        id,
        name: String(court.name || 'Registered Court'),
        logo: registeredCourtLogo(court),
        locationCoordinates: coordinates,
        registeredAt: court.registeredAt || null,
        isLive
      }]
    };
  }).filter(Boolean);

  // Session-only pins stay visible, but a session at a registered court is
  // represented by that court's branded marker instead of a duplicate pin.
  return [
    ...sessionLocations.filter(item => !matchedSessionLocations.has(item)),
    ...registeredCourtLocations
  ];
}
function mapCard(session, mapId = 'courtLocationMap') {
  // The dashboard overview and the Courts & Locations map both show every
  // registered court, not only locations that currently have a live session.
  const includeRegisteredCourts = ['venuesCourtMap', 'dashboardCourtMap'].includes(mapId);
  const locations = mapSessionsForPins(includeRegisteredCourts);
  const payload = JSON.stringify(locations).replace(/</g, '\\u003c');
  const count = locations.length;
  const liveSessionId = session?.isLive ? String(session.id || '') : '';
  return `<section class="panel panel-pad map-panel">${panelTitle('Court Locations', 'pin', `<button type="button" class="text-link map-open-link" data-open-map-modal="${escapeHTML(liveSessionId)}" data-map-include-registered="${includeRegisteredCourts ? 'true' : 'false'}">Open 3D Map ${icon('arrow')}</button>`)}<div id="${escapeHTML(mapId)}" class="interactive-map map-preview" data-map-variant="preview" data-map-include-registered="${includeRegisteredCourts ? 'true' : 'false'}" data-map-focus-session="${escapeHTML(liveSessionId)}" data-map-locations="${escapeHTML(payload)}" role="application" aria-label="Interactive 3D map of the Philippines with saved open-play court locations"><div class="map-loading">Loading Philippines 3D map…</div></div><div class="map-preview-footer"><span class="map-count">${count} saved location${count === 1 ? '' : 's'}</span><span>Drag to move · scroll or use + / − to zoom</span></div><p class="map-status" data-map-status="${escapeHTML(mapId)}">${includeRegisteredCourts ? 'Registered court locations and saved session locations appear as map pins.' : "Court pins are placed from each session's saved Location field."}</p></section>`;
}
function isPhilippinesCoordinate(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= PH_MAP_BOUNDS[0][0] && lat <= PH_MAP_BOUNDS[1][0] && lon >= PH_MAP_BOUNDS[0][1] && lon <= PH_MAP_BOUNDS[1][1];
}
function coordinatesFromText(value) {
  const match = String(value || '').match(/(-?\d{1,3}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match) return null;
  let first = Number(match[1]);
  let second = Number(match[2]);
  if (isPhilippinesCoordinate(first, second)) {
    return { lat: first, lon: second, label: 'GPS coordinates from saved location' };
  }
  if (isPhilippinesCoordinate(second, first)) {
    return { lat: second, lon: first, label: 'GPS coordinates from saved location (coordinate order corrected)' };
  }
  return null;
}
function mapCacheRead() {
  try { return JSON.parse(localStorage.getItem('ppm-dashboard-map-cache-v5') || '{}'); } catch (_) { return {}; }
}
function mapCacheWrite(cache) {
  try { localStorage.setItem('ppm-dashboard-map-cache-v5', JSON.stringify(cache)); } catch (_) { /* Storage may be disabled. */ }
}
function photonQueryVariants(location) {
  const original = String(location || '').trim();
  const corrected = original
    .replace(/\bsout\s+cotabato\b/ig, 'South Cotabato')
    .replace(/\bgensan\b/ig, 'General Santos City');
  const variants = [corrected];
  if (/pioneer/i.test(corrected) && /general santos/i.test(corrected)) {
    variants.push('Pioneer Avenue, General Santos City, South Cotabato, Philippines');
    variants.push('Pioneer Ave, General Santos City, South Cotabato, Philippines');
    variants.push('Pioneer, General Santos City, Philippines');
  }
  return [...new Set(variants.map(item => item.replace(/\s+/g, ' ').trim()).filter(Boolean))];
}
function photonLookup(location) {
  const key = normalizeName(location);
  const cache = mapCacheRead();
  const cached = cache[key];
  const cacheAgeLimit = Number(cached?.ttl) || 90 * 24 * 60 * 60 * 1000;
  if (cached && Date.now() - Number(cached.savedAt || 0) < cacheAgeLimit) {
    return Promise.resolve(cached.result || null);
  }
  if (String(location).trim().length < 5) return Promise.resolve(null);
  const request = async () => {
    const wait = Math.max(0, 900 - (Date.now() - photonLastRequestAt));
    if (wait) await new Promise(resolve => window.setTimeout(resolve, wait));
    let best = null;
    for (const query of photonQueryVariants(location)) {
      photonLastRequestAt = Date.now();
      const fullQuery = /philippines/i.test(query) ? query : `${query}, Philippines`;
      const params = new URLSearchParams({ q: fullQuery, limit: '8', lang: 'en', countrycode: 'PH', lat: String(PH_MAP_CENTER[0]), lon: String(PH_MAP_CENTER[1]), zoom: '5', bbox: '115.5,4.0,128.6,22.4' });
      try {
        const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, { headers: { Accept: 'application/geo+json, application/json' } });
        if (!response.ok) continue;
        const payload = await response.json();
        const features = Array.isArray(payload.features) ? payload.features : [];
        // Match against the saved Location text only. Do not include the session title,
        // event name, or any descriptive session metadata in the geocoding request.
        const terms = normalizeName(query).split(/[^a-z0-9]+/).filter(term => term.length > 2 && !['philippines', 'south', 'cotabato', 'city', 'avenue', 'ave'].includes(term));
        const venueMustMatch = /pioneer/i.test(location);
        const cityMustMatch = /general\s+santos|gensan/i.test(location);
        const scored = features.map(feature => {
          const coordinates = feature?.geometry?.coordinates || [];
          const lat = Number(coordinates[1]), lon = Number(coordinates[0]);
          const properties = feature?.properties || {};
          const text = normalizeName([properties.name, properties.street, properties.city, properties.district, properties.county, properties.state, properties.country].filter(Boolean).join(' '));
          const countryOk = String(properties.countrycode || properties.countryCode || '').toUpperCase() === 'PH' || /philippines/i.test(properties.country || '');
          if (!countryOk || !isPhilippinesCoordinate(lat, lon)) return null;
          if (venueMustMatch && !text.includes('pioneer')) return null;
          if (cityMustMatch && !(text.includes('general') && text.includes('santos'))) return null;
          const score = terms.reduce((sum, term) => sum + (text.includes(term) ? 1 : 0), 0);
          const minScore = terms.length <= 1 ? 1 : Math.max(2, Math.ceil(terms.length * 0.5));
          if (score < minScore) return null;
          return { feature, lat, lon, score, totalTerms: terms.length, text };
        }).filter(Boolean).sort((a, b) => b.score - a.score);
        if (scored.length && (!best || scored[0].score > best.score)) best = scored[0];
        if (best && best.score >= Math.max(2, Math.ceil(terms.length * 0.5))) break;
      } catch (_) { /* Try the next location spelling. */ }
    }
    const feature = best?.feature;
    const properties = feature?.properties || {};
    const result = feature ? {
      lat: best.lat,
      lon: best.lon,
      label: [properties.name, properties.street, properties.city, properties.state, properties.country].filter(Boolean).join(', '),
      confidence: best.totalTerms ? best.score / best.totalTerms : 0,
      source: 'photon-geocoder',
      verified: false,
      placeId: photonPlaceId(properties),
      osmId: photonPlaceId(properties)
    } : null;
    cache[key] = { savedAt: Date.now(), ...(result ? {} : { ttl: 6 * 60 * 60 * 1000 }), result };
    mapCacheWrite(cache);
    return result;
  };
  const lookup = photonQueue.then(request, request);
  photonQueue = lookup.catch(() => null);
  return lookup;
}
let courtLocationSearchTimer = null;
let courtLocationSearchToken = 0;
let courtLocationActiveIndex = -1;
const courtLocationSearchCache = new Map();
const VERIFIED_PH_COURT_LOCATIONS = [
  {
    name: 'Summer Pickle and Perks (Alabel)',
    address: 'Pecolados Compound, Purok Centro, Poblacion, Alabel, Sarangani 9501, Philippines',
    label: 'Summer Pickle and Perks, Pecolados Compound, Purok Centro, Poblacion, Alabel, Sarangani 9501, Philippines',
    lat: 6.1114236,
    lon: 125.2934115,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1114236,125.2934115',
    placeId: 'venue:summer-pickle-and-perks-alabel'
  },
  {
    name: 'Summer Pickle and Perks-Bula',
    address: 'Zone 9, Bula, General Santos City, South Cotabato, Philippines',
    label: 'Summer Pickle and Perks-Bula, Zone 9, Bula, General Santos City, South Cotabato, Philippines',
    lat: 6.106678009,
    lon: 125.192527771,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.106678009,125.192527771',
    placeId: 'venue:summer-pickle-and-perks-bula'
  },
  {
    name: 'Pickle World Gensan - Downtown',
    address: 'NCCC Compound, National Highway, General Santos City (Dadiangas), 9500 South Cotabato, Philippines',
    label: 'Pickle World Gensan - Downtown, NCCC Compound, National Highway, General Santos City (Dadiangas), 9500 South Cotabato, Philippines',
    lat: 6.121556,
    lon: 125.1754212,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79ffa312fcc13:0x530972c55c9f7c3b',
    mapsUrl: 'https://maps.app.goo.gl/i2oK4WniREN33NAv7'
  },
  {
    name: 'Pickle World Gensan - Lagao',
    address: '114L, Purok 12 Arradaza St, General Santos City (Dadiangas), 9500 South Cotabato, Philippines',
    label: 'Pickle World Gensan - Lagao, 114L, Purok 12 Arradaza St, General Santos City (Dadiangas), 9500 South Cotabato, Philippines',
    lat: 6.1187434,
    lon: 125.2048218,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79fcbfb8ef755:0x9f1ebf6d818c1463',
    mapsUrl: 'https://maps.app.goo.gl/3U1eqL1KNjto2i1BA'
  },
  {
    name: "965 Pickleball Court",
    address: "Barangay Conel, General Santos City, South Cotabato, Philippines",
    label: "965 Pickleball Court, Barangay Conel, General Santos City, South Cotabato, Philippines",
    lat: 6.1926129,
    lon: 125.1603689,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79d00738e2791:0xfc636a0255966313',
    mapsUrl: 'https://maps.app.goo.gl/FCgyGVzSB4tPWtyu6'
  },
  {
    name: "AFA Paddle & Events Place",
    address: "NLSA Extension, Barangay Mabuhay, General Santos City, South Cotabato, Philippines",
    label: "AFA Paddle & Events Place, NLSA Extension, Barangay Mabuhay, General Santos City, South Cotabato, Philippines",
    lat: 6.155658,
    lon: 125.157001,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.155658,125.157001'
  },
  {
    name: "Altori Park Pickleball",
    address: "Matatag Park Square, Nuñez Extension Street, General Santos City, South Cotabato, Philippines",
    label: "Altori Park Pickleball, Matatag Park Square, Nuñez Extension Street, General Santos City, South Cotabato, Philippines",
    lat: 6.139041,
    lon: 125.156759,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.139041,125.156759'
  },
  {
    name: "Bayview Pickleball Court",
    address: "Zone 8, Upper Banualan, Barangay Tambler, General Santos City, South Cotabato, Philippines",
    label: "Bayview Pickleball Court, Zone 8, Upper Banualan, Barangay Tambler, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Brigada Golf Range",
    address: "Brigada Business Hub, National Highway, Barangay Mabuhay, General Santos City, South Cotabato, Philippines",
    label: "Brigada Golf Range, Brigada Business Hub, National Highway, Barangay Mabuhay, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Cabin Pickle Club",
    address: "Diversion Road, Barangay Apopong, The Cabin Brewery, General Santos City, South Cotabato, Philippines",
    label: "Cabin Pickle Club, Diversion Road, Barangay Apopong, The Cabin Brewery, General Santos City, South Cotabato, Philippines",
    lat: 6.1014193,
    lon: 125.1056464,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f7995021542b5f:0x251e594250baa8bd',
    mapsUrl: 'https://maps.app.goo.gl/gUMpR2Pi1fxcDYSX9'
  },
  {
    name: "CCM Pickleball Court",
    address: "CCM Sports Center, Purok Masagana, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "CCM Pickleball Court, CCM Sports Center, Purok Masagana, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: 6.153997,
    lon: 125.165505,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.153997,125.165505'
  },
  {
    name: "Central PickleHub",
    address: "Manansala Street, Dadiangas North, General Santos City, South Cotabato, Philippines",
    label: "Central PickleHub, Manansala Street, Dadiangas North, General Santos City, South Cotabato, Philippines",
    lat: 6.1177125,
    lon: 125.1677942,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://maps.app.goo.gl/YesBChcUndWDdpU19'
  },
  {
    name: "City Smash Pickleball",
    address: "PG Building, National Highway, Queens Love Village, General Santos City, South Cotabato, Philippines",
    label: "City Smash Pickleball, PG Building, National Highway, Queens Love Village, General Santos City, South Cotabato, Philippines",
    lat: 6.11925,
    lon: 125.17311,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.11925,125.17311'
  },
  {
    name: "Conel Courts Pickle and Brew",
    address: "Purok 1B, Santos Compound, Barangay Conel, General Santos City, South Cotabato, Philippines",
    label: "Conel Courts Pickle and Brew, Purok 1B, Santos Compound, Barangay Conel, General Santos City, South Cotabato, Philippines",
    lat: 6.202036,
    lon: 125.1913919,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79d5b00c3cb07:0xca57c964e897db52',
    mapsUrl: 'https://maps.app.goo.gl/ZZGukqXUMLqj2BSW8'
  },
  {
    name: "Court Zero Racquet Club",
    address: "Sampaguita Street, Barangay City Heights, General Santos City, South Cotabato, Philippines",
    label: "Court Zero Racquet Club, Sampaguita Street, Barangay City Heights, General Santos City, South Cotabato, Philippines",
    lat: 6.1265535,
    lon: 125.1692548,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1265535,125.1692548'
  },
  {
    name: "D'Lotte Picklepark",
    address: "44QW+5H6, Nuñez Street, Purok Riverside, General Santos City, South Cotabato, Philippines",
    label: "D'Lotte Picklepark, 44QW+5H6, Nuñez Street, Purok Riverside, General Santos City, South Cotabato, Philippines",
    lat: 6.1379025,
    lon: 125.14637890625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1379025,125.14637890625'
  },
  {
    name: "Dink O'Clock",
    address: "Big Wide, National Highway, Palen, Barangay Labangal, General Santos City, South Cotabato, Philippines",
    label: "Dink O'Clock, Big Wide, National Highway, Palen, Barangay Labangal, General Santos City, South Cotabato, Philippines",
    lat: 6.1184025,
    lon: 125.15416015625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1184025,125.15416015625'
  },
  {
    name: "Dinkwondo",
    address: "NLSA Road, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "Dinkwondo, NLSA Road, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: 6.1330625,
    lon: 125.1849375,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f78e3b51ad3:0x3c8131512958b7e0',
    mapsUrl: 'https://maps.app.goo.gl/knc8wHTtfVqWfEKW6'
  },
  {
    name: "Frasssati Outdoor Recreation Area (FORA)",
    address: "Our Lady Manaog Compound, Nuñez Street, General Santos City, South Cotabato, Philippines",
    label: "Frasssati Outdoor Recreation Area (FORA), Our Lady Manaog Compound, Nuñez Street, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "FRNDZONE Playhub",
    address: "Purok Ricvill, San Jose, near General Santos Airport, General Santos City, South Cotabato, Philippines",
    label: "FRNDZONE Playhub, Purok Ricvill, San Jose, near General Santos Airport, General Santos City, South Cotabato, Philippines",
    lat: 6.0799663,
    lon: 125.0856893,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f7a38886b31997:0x9cd39d23155e9a79',
    mapsUrl: 'https://maps.app.goo.gl/133whi3br3dRnUZk9'
  },
  {
    name: "Game Yard",
    address: "Purok Amadeo, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "Game Yard, Purok Amadeo, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: 6.136615,
    lon: 125.1843838,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79ffd6b407bbb:0x426ab1e8ad1acaef',
    mapsUrl: 'https://maps.app.goo.gl/tFvJpUeVwXwjkLaXA'
  },
  {
    name: "Game-On Picklehaus",
    address: "National Highway, General Santos City, South Cotabato, Philippines",
    label: "Game-On Picklehaus, National Highway, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Gensan Rackets Pickleball Club",
    address: "Nursery Road, near EmJake Aquawave, General Santos City, South Cotabato, Philippines",
    label: "Gensan Rackets Pickleball Club, Nursery Road, near EmJake Aquawave, General Santos City, South Cotabato, Philippines",
    lat: 6.144005,
    lon: 125.1932769,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f003b725e2b:0x579b49a5b16cc6b8',
    mapsUrl: 'https://maps.app.goo.gl/n2rLaDc14oLnfzgn9'
  },
  {
    name: "Gmall Pickleball Gensan",
    address: "Gaisano Mall, J. Catolico Sr. Avenue, General Santos City, South Cotabato, Philippines",
    label: "Gmall Pickleball Gensan, Gaisano Mall, J. Catolico Sr. Avenue, General Santos City, South Cotabato, Philippines",
    lat: 6.1183134,
    lon: 125.1845544,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79fb078fccdab:0x99982f61dbc955e9',
    mapsUrl: 'https://maps.app.goo.gl/YZ7vCmUtkmo2uacG9'
  },
  {
    name: "J&P Pickleball Academy",
    address: "45VH+PGR, Pancubila Street, General Santos City, South Cotabato, Philippines",
    label: "J&P Pickleball Academy, 45VH+PGR, Pancubila Street, General Santos City, South Cotabato, Philippines",
    lat: 6.1443525,
    lon: 125.17875390625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1443525,125.17875390625'
  },
  {
    name: "JCO Pickleball Hub",
    address: "46R5+FJR, Davao Road, Lagao, beside VSM Estate, General Santos City, South Cotabato, Philippines",
    label: "JCO Pickleball Hub, 46R5+FJR, Davao Road, Lagao, beside VSM Estate, General Santos City, South Cotabato, Philippines",
    lat: 6.1412275,
    lon: 125.20900390625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1412275,125.20900390625'
  },
  {
    name: "JG Oranza Sports Arena",
    address: "Buayan, General Santos City, South Cotabato, Philippines",
    label: "JG Oranza Sports Arena, Buayan, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Laureto Pickleball Court",
    address: "44QW+4MR, Nuñez Street, General Santos City, South Cotabato, Philippines",
    label: "Laureto Pickleball Court, 44QW+4MR, Nuñez Street, General Santos City, South Cotabato, Philippines",
    lat: 6.1378525,
    lon: 125.14662890625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1378525,125.14662890625'
  },
  {
    name: "Lim Spring Garden",
    address: "Near Lagao Barangay Hall, General Santos City, South Cotabato, Philippines",
    label: "Lim Spring Garden, Near Lagao Barangay Hall, General Santos City, South Cotabato, Philippines",
    lat: 6.1296466,
    lon: 125.1971456,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f00008990e3:0x2203e1d9ca535f51',
    mapsUrl: 'https://maps.app.goo.gl/E9LEPzc89yrsLkB9A'
  },
  {
    name: "LPS Homecourt",
    address: "Fil-Am Road, Barangay Calumpang, General Santos City, South Cotabato, Philippines",
    label: "LPS Homecourt, Fil-Am Road, Barangay Calumpang, General Santos City, South Cotabato, Philippines",
    lat: 6.0718022,
    lon: 125.1345484,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f7a100608cffb7:0x368e6dd81ffebb80',
    mapsUrl: 'https://maps.app.goo.gl/JcRmkEGerEz8uzSn9'
  },
  {
    name: "Mamikilay",
    address: "Lower Cabuay Road, Barangay Sinawal, General Santos City, South Cotabato, Philippines",
    label: "Mamikilay, Lower Cabuay Road, Barangay Sinawal, General Santos City, South Cotabato, Philippines",
    lat: 6.1406545,
    lon: 125.1127992,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f799005c95f7a1:0x405b75587d671514',
    mapsUrl: 'https://maps.app.goo.gl/P4wZLTpFNFDp41p28'
  },
  {
    name: "NRT Events Center",
    address: "Purok Cañas, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "NRT Events Center, Purok Cañas, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: 6.16112,
    lon: 125.167273,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f0a7dae8fff:0x7cece8854e054ecf',
    mapsUrl: 'https://maps.app.goo.gl/FXhF1UMMhe4HNMeG9'
  },
  {
    name: "Paddle King Court",
    address: "MC Village, Block 3, Barangay Fatima, General Santos City, South Cotabato, Philippines",
    label: "Paddle King Court, MC Village, Block 3, Barangay Fatima, General Santos City, South Cotabato, Philippines",
    lat: 6.071332,
    lon: 125.1049725,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f7a3003b360a19:0x5714df713af06d75',
    mapsUrl: 'https://maps.app.goo.gl/pkbQEafHmRQacJDu8'
  },
  {
    name: "Pickle Barn",
    address: "Upper Villegas, beside Imperial Bodega, General Santos City, South Cotabato, Philippines",
    label: "Pickle Barn, Upper Villegas, beside Imperial Bodega, General Santos City, South Cotabato, Philippines",
    lat: 6.1431454,
    lon: 125.1741914,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f07cdfc0831:0xc59a7ab7af150b84',
    mapsUrl: 'https://maps.app.goo.gl/uDNzGxhK6ERNzHrn7'
  },
  {
    name: "Pickle Bull by Kwiky Mart",
    address: "National Highway, General Santos City, South Cotabato, Philippines",
    label: "Pickle Bull by Kwiky Mart, National Highway, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Pickle Court Co.",
    address: "Golden Village, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "Pickle Court Co., Golden Village, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Pickle Panic Recreational Park",
    address: "Lagare Farms & Parks, General Santos City, South Cotabato, Philippines",
    label: "Pickle Panic Recreational Park, Lagare Farms & Parks, General Santos City, South Cotabato, Philippines",
    lat: 6.131262,
    lon: 125.149036,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f13956fcd9b:0x30c3dc62dbe93cf5',
    mapsUrl: 'https://maps.app.goo.gl/T3Wn9TvPYwyN5JXP8'
  },
  {
    name: "Pickleholics",
    address: "Purok Soriano, Barangay Sinawal, General Santos City, South Cotabato, Philippines",
    label: "Pickleholics, Purok Soriano, Barangay Sinawal, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Picklehub & Cafe",
    address: "Velasquez Street, Dadiangas North, General Santos City, South Cotabato, Philippines",
    label: "Picklehub & Cafe, Velasquez Street, Dadiangas North, General Santos City, South Cotabato, Philippines",
    lat: 6.118462563,
    lon: 125.165641785,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.118462563,125.165641785'
  },
  {
    name: "Picklepals – SM City GenSan",
    address: "Parking Lot E, SM City General Santos, J. Catolico Sr. Avenue, General Santos City, South Cotabato, Philippines",
    label: "Picklepals – SM City GenSan, Parking Lot E, SM City General Santos, J. Catolico Sr. Avenue, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Pickleyard & Co",
    address: "Fernandez Street, near Lagao Barangay Hall, General Santos City, South Cotabato, Philippines",
    label: "Pickleyard & Co, Fernandez Street, near Lagao Barangay Hall, General Santos City, South Cotabato, Philippines",
    lat: 6.1235625,
    lon: 125.1845625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1235625,125.1845625'
  },
  {
    name: "Rally Point GenSan (RPG-GUPC) Pickleball Courts",
    address: "45CM+6J5, behind GSIS Office, National Highway, General Santos City, South Cotabato, Philippines",
    label: "Rally Point GenSan (RPG-GUPC) Pickleball Courts, 45CM+6J5, behind GSIS Office, National Highway, General Santos City, South Cotabato, Philippines",
    lat: 6.1205169,
    lon: 125.1841202,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f0012e2b089:0x35bff7fe44048df2',
    mapsUrl: 'https://maps.app.goo.gl/LsqVfPhH8BdnHfS27'
  },
  {
    name: "RAPIKOL Pickleball Court",
    address: "Odi Street, General Santos City, South Cotabato, Philippines",
    label: "RAPIKOL Pickleball Court, Odi Street, General Santos City, South Cotabato, Philippines",
    lat: 6.1294375,
    lon: 125.1933125,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1294375,125.1933125'
  },
  {
    name: "RGR Pickleball Courtside",
    address: "Pancubila Street, General Santos City, South Cotabato, Philippines",
    label: "RGR Pickleball Courtside, Pancubila Street, General Santos City, South Cotabato, Philippines",
    lat: 6.1457025,
    lon: 125.17841015625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1457025,125.17841015625'
  },
  {
    name: "Robinson Pickleball",
    address: "Robinsons Place GenSan, J. Catolico Sr. Avenue, General Santos City, South Cotabato, Philippines",
    label: "Robinson Pickleball, Robinsons Place GenSan, J. Catolico Sr. Avenue, General Santos City, South Cotabato, Philippines",
    lat: 6.1202669,
    lon: 125.1897059,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f000f19fa1f:0x4ea148efa1bfdb7d',
    mapsUrl: 'https://maps.app.goo.gl/C2J2Fth5ZbtQd1gX7'
  },
  {
    name: "Sanman Pickle Punch GenSan",
    address: "Sanman Boxing Gym Compound, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "Sanman Pickle Punch GenSan, Sanman Boxing Gym Compound, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: 6.138551,
    lon: 125.1803825,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f9c72b79b19:0x88c31ee2fcca06de',
    mapsUrl: 'https://maps.app.goo.gl/hhxMtkQqs3rmMHbd8'
  },
  {
    name: "Serve & Volley Pickleball Courts",
    address: "Mabuhay Road, General Santos City, South Cotabato, Philippines",
    label: "Serve & Volley Pickleball Courts, Mabuhay Road, General Santos City, South Cotabato, Philippines",
    lat: 6.1449375,
    lon: 125.1605625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1449375,125.1605625'
  },
  {
    name: "SideOut GenSan – Exclusive",
    address: "Solomon Subdivision, Purok 15, Lagao, General Santos City, South Cotabato, Philippines",
    label: "SideOut GenSan – Exclusive, Solomon Subdivision, Purok 15, Lagao, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "SideOut Pickleball Court GenSan – Main",
    address: "National Highway, Lagao, opposite La Mirada Inn, General Santos City, South Cotabato, Philippines",
    label: "SideOut Pickleball Court GenSan – Main, National Highway, Lagao, opposite La Mirada Inn, General Santos City, South Cotabato, Philippines",
    lat: 6.131947517,
    lon: 125.201087952,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.131947517,125.201087952'
  },
   {
    name: "Smash and Sip Picleball Court",
    address: "Mabuhay Road, General Santos City, South Cotabato, Philippines",
    label: "Smash and Sip Picleball Court, Mabuhay Road, General Santos City, South Cotabato, Philippines",
    lat:  6.14625,
    lon: 125.16009,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://maps.app.goo.gl/FKCHBCcwSXqnshPZ9'
  },
  {
    name: "T-James Sporty Bar",
    address: "Purok 14-D, Katangawan, General Santos City, South Cotabato, Philippines",
    label: "T-James Sporty Bar, Purok 14-D, Katangawan, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "The Compound Courts",
    address: "5568+6WR, General Santos City Circumferential Road, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    label: "The Compound Courts, 5568+6WR, General Santos City Circumferential Road, Barangay San Isidro, General Santos City, South Cotabato, Philippines",
    lat: 6.1606025,
    lon: 125.16725390625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1606025,125.16725390625'
  },
  {
    name: "The Loom & The Leaf Weekend Market",
    address: "Nopo-Conel, Mabuhay Road, General Santos City, South Cotabato, Philippines",
    label: "The Loom & The Leaf Weekend Market, Nopo-Conel, Mabuhay Road, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "The Paddle Club Pickleball",
    address: "Tiongson Street, Lagao, General Santos City, South Cotabato, Philippines",
    label: "The Paddle Club Pickleball, Tiongson Street, Lagao, General Santos City, South Cotabato, Philippines",
    lat: 6.1272035,
    lon: 125.192598,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f0077b50255:0xa504247b5cbf36ae',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1271875,125.1925625'
  },
  {
    name: "The Palm Court",
    address: "Del Carmen Street, Lagao, General Santos City, South Cotabato, Philippines",
    label: "The Palm Court, Del Carmen Street, Lagao, General Santos City, South Cotabato, Philippines",
    lat: 6.131737232,
    lon: 125.189704895,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.131737232,125.189704895'
  },
  {
    name: "The Pickle Cafe",
    address: "Purok 3, Labu, Katangawan, General Santos City, South Cotabato, Philippines",
    label: "The Pickle Cafe, Purok 3, Labu, Katangawan, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "The Pickle Neighbour",
    address: "Romana Estate, Dacera Street, Barangay City Heights, General Santos City, South Cotabato, Philippines",
    label: "The Pickle Neighbour, Romana Estate, Dacera Street, Barangay City Heights, General Santos City, South Cotabato, Philippines",
    lat: 6.1243525,
    lon: 125.15603515625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1243525,125.15603515625'
  },
  {
    name: "Third Shot Pickleground Gensan",
    address: "Sunshine Compound, Arradaza Street, Lagao, General Santos City, South Cotabato, Philippines",
    label: "Third Shot Pickleground Gensan, Sunshine Compound, Arradaza Street, Lagao, General Santos City, South Cotabato, Philippines",
    lat: 6.1173896,
    lon: 125.1937748,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f0011f697bf:0x9884c43134ddb9cf',
    mapsUrl: 'https://maps.app.goo.gl/FxksNtumf1rp1Nvz6'
  },
  {
    name: "Tranquil Bounce Pickleball Club",
    address: "Greenfield Residences, Nursery Road, Lagao, General Santos City, South Cotabato, Philippines",
    label: "Tranquil Bounce Pickleball Club, Greenfield Residences, Nursery Road, Lagao, General Santos City, South Cotabato, Philippines",
    lat: 6.1438433,
    lon: 125.2027057,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79fc4204c719d:0x23387cdeecc58f81',
    mapsUrl: 'https://maps.app.goo.gl/LvKprZ9k6M7SQ4Ff9'
  },
  {
    name: "Triangle Centre Court",
    address: "Bula, General Santos City, South Cotabato, Philippines",
    label: "Triangle Centre Court, Bula, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "V-Park",
    address: "Circumferential Road, Velayo Farm, General Santos City, South Cotabato, Philippines",
    label: "V-Park, Circumferential Road, Velayo Farm, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Verde Pickle Courts",
    address: "Purok Maunlad Phase 2, General Santos City, South Cotabato, Philippines",
    label: "Verde Pickle Courts, Purok Maunlad Phase 2, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "ZZ Pickle Court",
    address: "Dadiangas Heights Subdivision, Block 6, General Santos City, South Cotabato, Philippines",
    label: "ZZ Pickle Court, Dadiangas Heights Subdivision, Block 6, General Santos City, South Cotabato, Philippines",
    lat: 6.1258314,
    lon: 125.174884,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    placeId: 'google:0x32f79f7e1143e47b:0xb16c43e998c7c238',
    mapsUrl: 'https://maps.app.goo.gl/QfpTRyEofVtriTuo8'
  },
  {
    name: "4th Road Picklehub & Cafe",
    address: "35H3+J56, Fourth Road, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "4th Road Picklehub & Cafe, 35H3+J56, Fourth Road, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.0790275,
    lon: 125.15287890625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.0790275,125.15287890625',
    status: "coming-soon"
  },
  {
    name: "Cross Court Gensan",
    address: "Mercado Street, Barangay San Isidro, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "Cross Court Gensan, Mercado Street, Barangay San Isidro, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.1488376,
    lon: 125.16542,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1488376,125.16542'
  },
  {
    name: "SHAO Pickle Court",
    address: "Zone 1, Barangay Buayan Townsite, General Santos City, South Cotabato, Philippines",
    label: "SHAO Pickle Court, Zone 1, Barangay Buayan Townsite, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Picklepals - San Miguel",
    address: "San Miguel Street, General Santos City (Dadiangas), 9500 South Cotabato, Philippines",
    label: "Picklepals - San Miguel, San Miguel Street, General Santos City (Dadiangas), 9500 South Cotabato, Philippines",
    lat: 6.1163125,
    lon: 125.1833125,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1163125,125.1833125'
  },
  {
    name: "RALLÉ Sports Center",
    address: "543W+JRH, General Santos City Circumferential Road, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "RALLÉ Sports Center, 543W+JRH, General Santos City Circumferential Road, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.1540525,
    lon: 125.14709765625,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1540525,125.14709765625',
    status: "coming-soon"
  },
  {
    name: "The Pickle Field",
    address: "Purok 28, Barangay San Jose Road, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "The Pickle Field, Purok 28, Barangay San Jose Road, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.0781555,
    lon: 125.10362,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.0781555,125.10362'
  },
  {
    name: "PickleBelle",
    address: "Savemore, Nuñez Street, Purok Malakas, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "PickleBelle, Savemore, Nuñez Street, Purok Malakas, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.138061047,
    lon: 125.1614151,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.138061047,125.1614151'
  },
  {
    name: "The Pickle Yard",
    address: "Catalino Cabe Street, Bula, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "The Pickle Yard, Catalino Cabe Street, Bula, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.111452,
    lon: 125.18355,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.111452,125.18355'
  },
  {
    name: "The Dirty Kitchen Pickleball Court",
    address: "Mabuhay Road, Agan Homes, Phase 1, Purok Perez, General Santos City (Dadiangas), 9500 South Cotabato, Philippines",
    label: "The Dirty Kitchen Pickleball Court, Mabuhay Road, Agan Homes, Phase 1, Purok Perez, General Santos City (Dadiangas), 9500 South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Dink Yard Gensan Inc",
    address: "Purok Bagong Silang, Upper Molok Bridge, National Highway, Barangay Labangal, General Santos City, South Cotabato, Philippines",
    label: "Dink Yard Gensan Inc, Purok Bagong Silang, Upper Molok Bridge, National Highway, Barangay Labangal, General Santos City, South Cotabato, Philippines",
    lat: 6.1019683,
    lon: 125.1518,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1019683,125.1518'
  },
  {
    name: "PaddlePals Recreational Hub",
    address: "Yumang Extension, General Santos City, South Cotabato, Philippines",
    label: "PaddlePals Recreational Hub, Yumang Extension, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "PogzGen Pickleball Court",
    address: "Phase 3, Block 7, Lot 24, Galatians Street, Purok Placida, Barangay Calumpang, General Santos City, South Cotabato, Philippines",
    label: "PogzGen Pickleball Court, Phase 3, Block 7, Lot 24, Galatians Street, Purok Placida, Barangay Calumpang, General Santos City, South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Pikolbol Couples",
    address: "Block 7, Purok 3, Barangay Conel, General Santos City (Dadiangas), South Cotabato, 9500, Philippines",
    label: "Pikolbol Couples, Block 7, Purok 3, Barangay Conel, General Santos City (Dadiangas), South Cotabato, 9500, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Vast Grounds - Pickleball Hub",
    address: "JFR Commercial Complex Leasing, Purok 24, Mabuhay Road, Barangay Mabuhay, General Santos City (Dadiangas), South Cotabato, 9500, Philippines",
    label: "Vast Grounds - Pickleball Hub, JFR Commercial Complex Leasing, Purok 24, Mabuhay Road, Barangay Mabuhay, General Santos City (Dadiangas), South Cotabato, 9500, Philippines",
    lat: 6.1524506,
    lon: 125.16048,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1524506,125.16048'
  },
  {
    name: "P16 Dink Yard",
    address: "Purok 16, Block 1, Barangay Fatima, General Santos City (Dadiangas), South Cotabato, 9500, Philippines",
    label: "P16 Dink Yard, Purok 16, Block 1, Barangay Fatima, General Santos City (Dadiangas), South Cotabato, 9500, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  },
  {
    name: "Gensan Commandos Sports Center",
    address: "Purok Pantay-Pantay, Barangay Baluan, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "Gensan Commandos Sports Center, Purok Pantay-Pantay, Barangay Baluan, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: 6.1269625,
    lon: 125.21873437500001,
    countrycode: 'PH',
    source: 'verified-venue-listing',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=6.1269625,125.21873437500001'
  },
  {
    name: "Pickle Vista",
    address: "Purok Vista, Alilaya Village, Barangay Sinawal, General Santos City (Dadiangas), South Cotabato, Philippines",
    label: "Pickle Vista, Purok Vista, Alilaya Village, Barangay Sinawal, General Santos City (Dadiangas), South Cotabato, Philippines",
    lat: null,
    lon: null,
    countrycode: 'PH',
    source: 'gensan-court-directory'
  }
];

function normalizeCourtLocationSearchText(value) {
  return String(value || '').normalize('NFKD').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function photonPlaceId(properties = {}) {
  const osmType = String(properties.osm_type || '').trim();
  const osmId = String(properties.osm_id || '').trim();
  return osmType && osmId ? `osm:${osmType}:${osmId}` : '';
}

function searchPhilippineLocations(query) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 3) return Promise.resolve([]);
  const cacheKey = normalizeName(trimmed);
  if (courtLocationSearchCache.has(cacheKey)) return Promise.resolve(courtLocationSearchCache.get(cacheKey));

  const terms = normalizeCourtLocationSearchText(trimmed).split(' ')
    .filter(term => term.length > 2 && !['the', 'and', 'for', 'philippines', 'pickleball', 'court', 'courts', 'venue', 'venues', 'club', 'clubs'].includes(term));
  const requiredMatches = terms.length <= 1 ? 1 : Math.max(1, Math.ceil(terms.length * 0.5));
  // Include courts registered from the Dashboard in the same location search
  // as the curated venue list. Previously this search only queried the static
  // VERIFIED_PH_COURT_LOCATIONS array, so newly registered venues were invisible.
  const registeredCourtLocationEntries = asArray(state.data?.registeredCourts).map(court => {
    const coordinates = normalizeMapLocationCoordinates(court?.locationCoordinates || court?.coordinates || court);
    const name = String(court?.name || '').trim();
    const address = String(court?.location || court?.address || '').trim();
    if (!name || !address) return null;
    return {
      name,
      address,
      label: `${name}, ${address}`,
      lat: coordinates?.lat ?? null,
      lon: coordinates?.lon ?? null,
      countrycode: 'PH',
      source: 'registered-court-directory',
      placeId: String(court?.id || '')
    };
  }).filter(Boolean);
  const searchableCourtLocations = [...VERIFIED_PH_COURT_LOCATIONS, ...registeredCourtLocationEntries];
  const curatedMatches = terms.length ? searchableCourtLocations.filter(feature => {
    const searchable = normalizeCourtLocationSearchText(`${feature.name} ${feature.address} ${/general\s+santos/i.test(feature.address) ? 'GenSan' : ''}`);
    const matches = terms.filter(term => searchable.includes(term)).length;
    return matches >= requiredMatches;
  }).map(feature => ({ ...feature })) : [];

  const params = new URLSearchParams({
    q: trimmed,
    limit: '10',
    lang: 'en',
    countrycode: 'PH',
    bbox: '115.5,4.0,128.6,22.4',
    lat: String(PH_MAP_CENTER[0]),
    lon: String(PH_MAP_CENTER[1]),
    zoom: '5'
  });

  const request = async () => {
    const wait = Math.max(0, 900 - (Date.now() - photonLastRequestAt));
    if (wait) await new Promise(resolve => window.setTimeout(resolve, wait));
    photonLastRequestAt = Date.now();

    const response = await fetch(`https://photon.komoot.io/api/?${params.toString()}`, {
      headers: { Accept: 'application/geo+json, application/json' },
      cache: 'no-store'
    });
    if (!response.ok) throw new Error('Philippines location search is temporarily unavailable.');
    const payload = await response.json();
    const unique = new Map();

    curatedMatches.forEach(feature => {
      const lat = Number(feature.lat);
      const lon = Number(feature.lon);
      const hasVerifiedCoordinates = isPhilippinesCoordinate(lat, lon);
      const key = hasVerifiedCoordinates
        ? `${normalizeCourtLocationSearchText(feature.name)}|${lat.toFixed(5)}|${lon.toFixed(5)}`
        : `directory:${normalizeCourtLocationSearchText(feature.name)}`;
      unique.set(key, {
        ...feature,
        lat: hasVerifiedCoordinates ? lat : '',
        lon: hasVerifiedCoordinates ? lon : '',
        primary: feature.name,
        secondary: feature.address
      });
    });

    (Array.isArray(payload.features) ? payload.features : []).forEach(feature => {
      const properties = feature?.properties || {};
      const coordinates = feature?.geometry?.coordinates || [];
      const lon = Number(coordinates[0]);
      const lat = Number(coordinates[1]);
      const countrycode = String(properties.countrycode || properties.countryCode || '').toUpperCase();
      if (countrycode !== 'PH' || !isPhilippinesCoordinate(lat, lon)) return;

      const name = String(properties.name || properties.street || properties.city || 'Philippines location').trim();
      const street = [properties.housenumber, properties.street].filter(Boolean).join(' ').trim();
      const addressParts = [
        street && normalizeCourtLocationSearchText(street) !== normalizeCourtLocationSearchText(name) ? street : '',
        properties.district,
        properties.suburb,
        properties.city,
        properties.county,
        properties.state,
        properties.postcode,
        'Philippines'
      ].filter(Boolean);
      const address = [...new Set(addressParts.map(value => String(value).trim()).filter(Boolean))].join(', ');
      const label = [...new Set([name, ...addressParts].filter(Boolean))].join(', ');
      const searchable = normalizeCourtLocationSearchText([
        name, address, properties.osm_key, properties.osm_value
      ].filter(Boolean).join(' '));
      const matches = terms.filter(term => searchable.includes(term)).length;
      if (terms.length && matches < requiredMatches) return;

      const osmId = photonPlaceId(properties);
      const result = {
        name,
        address,
        label,
        primary: name,
        secondary: address,
        lat,
        lon,
        countrycode: 'PH',
        source: 'photon',
        placeId: osmId,
        osmId
      };
      const key = `${normalizeCourtLocationSearchText(name)}|${lat.toFixed(5)}|${lon.toFixed(5)}`;
      if (!unique.has(key)) unique.set(key, result);
    });

    const results = [...unique.values()].slice(0, 8);
    courtLocationSearchCache.set(cacheKey, results);
    if (courtLocationSearchCache.size > 40) {
      courtLocationSearchCache.delete(courtLocationSearchCache.keys().next().value);
    }
    return results;
  };

  const lookup = photonQueue.then(request, request);
  photonQueue = lookup.catch(() => []);
  return lookup.catch(() => {
    if (curatedMatches.length) return curatedMatches;
    throw new Error('Philippines location search is temporarily unavailable.');
  });
}
function renderCourtLocationSuggestions(form, results, query) {
  const list = form?.querySelector('[data-court-location-suggestions]');
  if (!list) return;
  const input = form.querySelector('[data-court-location-input]');
  courtLocationActiveIndex = -1;
  if (!results.length) {
    list.innerHTML = `<div class="court-location-no-results">No matching Philippine pickleball court or map place found. Try a court name, barangay, city or province.</div>`;
    list.hidden = false;
    if (input) input.setAttribute('aria-expanded', 'true');
    return;
  }
  list.innerHTML = results.map(result => {
    const sourceLabel = result.source === 'gensan-court-directory'
      ? 'GenSan court directory · Exact map pin required'
      : result.source === 'verified-venue-listing'
        ? 'Verified court venue · Philippines'
        : 'Philippines · Map search';
    const statusLabel = result.status === 'coming-soon' ? 'Coming soon · ' : '';
    return `<button type="button" class="court-location-option" role="option" aria-selected="false" data-court-location-option data-kind="map-place" data-label="${escapeHTML(result.label)}" data-lat="${escapeHTML(result.lat ?? '')}" data-lon="${escapeHTML(result.lon ?? '')}" data-place-id="${escapeHTML(result.placeId || result.osmId || '')}" data-source="${escapeHTML(result.source || 'photon')}"><strong>${escapeHTML(result.primary || result.name)}</strong><small>${escapeHTML(result.secondary || result.address || result.label)}</small><small>${statusLabel}${sourceLabel}</small></button>`;
  }).join('');
  list.hidden = false;
  if (input) input.setAttribute('aria-expanded', 'true');
}

function updateCourtPinFields(form, coordinates, { confirmed = true, source = 'manual-map-pin', label = '', placeId = '', pinId = '', osmId = '' } = {}) {
  if (!form || !coordinates) return false;
  const lat = Number(coordinates.lat);
  const lon = Number(coordinates.lon);
  if (!isPhilippinesCoordinate(lat, lon)) return false;
  const latField = form.querySelector('[data-court-location-lat]');
  const lonField = form.querySelector('[data-court-location-lon]');
  const labelField = form.querySelector('[data-court-location-label]');
  const confirmedField = form.querySelector('[data-court-location-pin-confirmed]');
  const sourceField = form.querySelector('[data-court-location-pin-source]');
  const placeIdField = form.querySelector('[data-court-location-place-id]');
  const pinIdField = form.querySelector('[data-court-location-pin-id]');
  const input = form.querySelector('[data-court-location-input]');
  const resolvedPlaceId = String(placeId || coordinates.placeId || coordinates.osmId || '').trim();
  const resolvedOsmId = String(osmId || coordinates.osmId || (resolvedPlaceId.startsWith('osm:') ? resolvedPlaceId : '')).trim();
  const resolvedPinId = String(pinId || coordinates.pinId || `pin:${lat.toFixed(7)},${lon.toFixed(7)}`).trim();

  if (latField) latField.value = lat.toFixed(7);
  if (lonField) lonField.value = lon.toFixed(7);
  if (labelField) labelField.value = label || coordinates.label || `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
  if (confirmedField) confirmedField.value = confirmed ? 'true' : 'false';
  if (sourceField) sourceField.value = source || '';
  if (placeIdField) placeIdField.value = resolvedPlaceId;
  if (pinIdField) pinIdField.value = resolvedPinId;
  if (input) {
    input.dataset.placeId = resolvedPlaceId;
    input.dataset.pinId = resolvedPinId;
    input.dataset.osmId = resolvedOsmId;
  }

  const status = form.querySelector('#registerCourtLocationStatus');
  if (status) status.textContent = confirmed
    ? `Pin location confirmed · ${lat.toFixed(5)}, ${lon.toFixed(5)}. Drag the pin again or tap the map to adjust it.`
    : 'Approximate city preview only. Drag the pin or tap the exact court location before saving.';
  return true;
}

function clearCourtLocationPinForDirectorySelection(form) {
  if (!form) return;
  form._courtPinRevision = Number(form._courtPinRevision || 0) + 1;
  [
    '[data-court-location-lat]', '[data-court-location-lon]',
    '[data-court-location-label]', '[data-court-location-place-id]',
    '[data-court-location-pin-id]', '[data-court-location-pin-confirmed]',
    '[data-court-location-pin-source]'
  ].forEach(selector => {
    const field = form.querySelector(selector);
    if (field) field.value = selector === '[data-court-location-pin-confirmed]' ? 'false' : '';
  });
  const input = form.querySelector('[data-court-location-input]');
  if (input) {
    delete input.dataset.placeId;
    delete input.dataset.pinId;
    delete input.dataset.osmId;
    input.dataset.selectedLocation = 'true';
  }
  const pinMap = form._courtPinMap;
  if (pinMap?.marker) pinMap.marker.getElement().style.display = 'none';
  if (pinMap?.map) {
    // A city-level view is only a navigation aid; it is never saved as a court pin.
    pinMap.map.flyTo({ center: [125.1716, 6.1164], zoom: 12, pitch: 0, bearing: 0, duration: 650 });
  }
  const status = form.querySelector('#registerCourtLocationStatus');
  if (status) status.textContent = 'GenSan venue selected. This directory entry has no verified GPS pin yet. Tap the exact court entrance on the map (or place the pin there) before saving.';
  return Number(form._courtPinRevision || 0);
}

async function previewGensanDirectoryVenueOnMap(form, venue) {
  const revision = clearCourtLocationPinForDirectorySelection(form);
  if (!form?.isConnected) return;
  const query = `${venue?.name || ''}, General Santos City, South Cotabato, Philippines`;
  const match = await photonLookup(query);
  if (!match || Number(match.confidence || 0) < 0.55 || !form.isConnected || Number(form._courtPinRevision || 0) !== revision) return;
  const mapReady = await form._courtPinMapReady;
  if (!mapReady || !form.isConnected || Number(form._courtPinRevision || 0) !== revision) return;
  if (!isPhilippinesCoordinate(Number(match.lat), Number(match.lon))) return;
  moveCourtLocationPin(form, match, {
    confirmed: false,
    source: 'gensan-directory-geocoder-preview',
    label: `Map suggestion · ${match.label || query}`,
    zoom: 16,
    placeId: match.placeId || match.osmId || '',
    osmId: match.osmId || ''
  });
  const status = form.querySelector('#registerCourtLocationStatus');
  if (status) status.textContent = 'Approximate GenSan map suggestion shown. Confirm the exact court entrance by dragging the pin or tapping the correct spot before saving.';
}

function moveCourtLocationPin(form, coordinates, { confirmed = true, source = 'map-search', label = '', zoom = 16, placeId = '', pinId = '', osmId = '' } = {}) {
  const lat = Number(coordinates?.lat);
  const lon = Number(coordinates?.lon);
  const resolvedPlaceId = placeId || coordinates?.placeId || coordinates?.osmId || '';
  const resolvedPinId = pinId || coordinates?.pinId || (isPhilippinesCoordinate(lat, lon) ? `pin:${lat.toFixed(7)},${lon.toFixed(7)}` : '');
  if (!updateCourtPinFields(form, coordinates, { confirmed, source, label, placeId: resolvedPlaceId, pinId: resolvedPinId, osmId: osmId || coordinates?.osmId || '' })) return false;
  const pinMap = form?._courtPinMap;
  if (pinMap?.marker && pinMap?.map) {
    pinMap.marker.getElement()?.style.removeProperty('display');
    pinMap.marker.setLngLat([Number(coordinates.lon), Number(coordinates.lat)]);
    pinMap.map.flyTo({ center: [Number(coordinates.lon), Number(coordinates.lat)], zoom, pitch: 0, bearing: 0, duration: 650 });
  }
  return true;
}

async function resolveCourtPinPlaceId(form, coordinates, pinRevision) {
  const lat = Number(coordinates?.lat);
  const lon = Number(coordinates?.lon);
  if (!form?.isConnected || !isPhilippinesCoordinate(lat, lon)) return null;
  const params = new URLSearchParams({ lat: String(lat), lon: String(lon), lang: 'en', limit: '1' });
  try {
    const response = await fetch(`https://photon.komoot.io/reverse/?${params.toString()}`, {
      headers: { Accept: 'application/geo+json, application/json' },
      cache: 'no-store'
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const feature = Array.isArray(payload.features) ? payload.features[0] : null;
    if (!feature || Number(form._courtPinRevision || 0) !== Number(pinRevision || 0) || !form.isConnected) return null;
    const properties = feature.properties || {};
    const osmId = photonPlaceId(properties);
    if (!osmId) return null;
    const currentLat = Number(form.querySelector('[data-court-location-lat]')?.value);
    const currentLon = Number(form.querySelector('[data-court-location-lon]')?.value);
    if (!Number.isFinite(currentLat) || !Number.isFinite(currentLon) ||
        Math.abs(currentLat - lat) > 0.000001 || Math.abs(currentLon - lon) > 0.000001) return null;
    const placeLabel = [
      properties.name,
      properties.street,
      properties.city,
      properties.state,
      properties.country || 'Philippines'
    ].filter(Boolean).join(', ');
    const pinId = `pin:${lat.toFixed(7)},${lon.toFixed(7)}`;
    updateCourtPinFields(form, { lat, lon, placeId: osmId, osmId, pinId, label: placeLabel }, {
      confirmed: true,
      source: 'manual-map-pin',
      label: placeLabel || `Manually placed map pin · ${lat.toFixed(6)}, ${lon.toFixed(6)}`,
      placeId: osmId,
      pinId,
      osmId
    });
    const status = form.querySelector('#registerCourtLocationStatus');
    if (status) status.textContent = `Pin confirmed and linked to map place ${osmId}.`;
    return { placeId: osmId, osmId, pinId, label: placeLabel };
  } catch (_) {
    return null;
  }
}

async function initializeCourtLocationPinMap(form, initialCoordinates = null) {
  const node = form?.querySelector('[data-court-location-map]');
  if (!node) return;
  let resolveMapReady;
  form._courtPinMapReady = new Promise(resolve => { resolveMapReady = resolve; });
  const prior = state.mapInstances.get('courtLocationPinMap');
  if (prior) { try { prior.remove(); } catch (_) {} state.mapInstances.delete('courtLocationPinMap'); }
  node.innerHTML = '<div class="map-loading">Loading court pin map…</div>';
  try {
    const maplibre = await ensureMapLibreLoaded();
    if (!node.isConnected || !form.isConnected) return;
    node.innerHTML = '';
    const coords = normalizeMapLocationCoordinates(initialCoordinates);
    const center = coords ? [coords.lon, coords.lat] : [PH_MAP_CENTER[1], PH_MAP_CENTER[0]];
    const map = new maplibre.Map({
      container: node,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center,
      zoom: coords ? 15 : 4.6,
      minZoom: 4,
      maxZoom: 19,
      maxBounds: [[115.5, 4.0], [128.6, 22.4]],
      renderWorldCopies: false,
      pitch: 0,
      bearing: 0,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true }
    });
    state.mapInstances.set('courtLocationPinMap', map);
    const pin = document.createElement('div');
    pin.className = 'court-location-draggable-pin';
    pin.setAttribute('aria-label', 'Drag to set the exact court location');
    // Keep the location editor's draggable marker as the plain red pin shown
    // in the reference image; unlike registered-court map pins, it has no logo.
    pin.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="50" viewBox="0 0 24 34" aria-hidden="true"><defs><linearGradient id="court-location-pin-red" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff0046"/><stop offset=".5" stop-color="#ff0046"/><stop offset=".5" stop-color="#e60035"/><stop offset="1" stop-color="#e60035"/></linearGradient></defs><path d="M21 10a9 9 0 0 0-18 0c0 6.8 6.8 15.7 8.2 17.9a1 1 0 0 0 1.6 0C14.2 25.7 21 16.8 21 10Z" fill="url(#court-location-pin-red)"/><circle cx="12" cy="10" r="4.5" fill="#fff"/></svg>';
    map.on('load', () => {
      if (!form.isConnected || !node.isConnected) { resolveMapReady(false); return; }
      map.addControl(new maplibre.NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right');
      const marker = new maplibre.Marker({ element: pin, anchor: 'bottom', draggable: true }).setLngLat(center).addTo(map);
      form._courtPinMap = { map, marker };
      const commitManual = lngLat => {
        pin.style.display = '';
        const coordinates = { lat: lngLat.lat, lon: lngLat.lng };
        const pinId = `pin:${lngLat.lat.toFixed(7)},${lngLat.lng.toFixed(7)}`;
        const pinRevision = Number(form._courtPinRevision || 0) + 1;
        form._courtPinRevision = pinRevision;
        updateCourtPinFields(form, { ...coordinates, pinId }, {
          confirmed: true,
          source: 'manual-map-pin',
          label: `Manually placed map pin · ${lngLat.lat.toFixed(6)}, ${lngLat.lng.toFixed(6)}`,
          pinId
        });
        resolveCourtPinPlaceId(form, coordinates, pinRevision);
      };
      marker.on('dragend', () => commitManual(marker.getLngLat()));
      map.on('click', event => {
        if (event.originalEvent?.target?.closest?.('.maplibregl-ctrl, .maplibregl-marker, .maplibregl-popup')) return;
        marker.setLngLat(event.lngLat);
        commitManual(event.lngLat);
      });
      if (coords) {
        updateCourtPinFields(form, coords, { confirmed: coords.verified === true, source: coords.source || 'saved-map-pin', label: coords.label || 'Saved court pin', placeId: coords.placeId || '', pinId: coords.pinId || '', osmId: coords.osmId || '' });
        if (coords.verified !== true) {
          const status = form.querySelector('#registerCourtLocationStatus');
          if (status) status.textContent = 'Previous pin loaded as a preview. Drag it to the correct venue entrance/court or tap the exact location to confirm before saving.';
        }
      }
      window.setTimeout(() => { if (node.isConnected) map.resize(); }, 90);
      resolveMapReady(true);
    });
    map.on('error', () => {
      if (node.isConnected && !form._courtPinMap) node.innerHTML = '<div class="map-loading map-error">The court pin map could not load. Check your internet connection and try again.</div>';
      resolveMapReady(false);
    });
  } catch (_) {
    if (node.isConnected) node.innerHTML = '<div class="map-loading map-error">The court pin map could not load. Check your internet connection and try again.</div>';
    resolveMapReady(false);
  }
}

async function prepareExistingCourtPinPreview(form, court) {
  const current = normalizeMapLocationCoordinates(court?.locationCoordinates);
  if (current?.verified === true || !form?.isConnected) return;
  const pinRevision = Number(form._courtPinRevision || 0);
  const status = form.querySelector('#registerCourtLocationStatus');
  if (status) status.textContent = 'Checking the court name against the map to improve the old pin…';
  const query = [court?.name, court?.location, 'Philippines'].filter(Boolean).join(', ');
  const match = await photonLookup(query);
  if (!form?.isConnected || Number(form._courtPinRevision || 0) !== pinRevision) return;
  if (!match || Number(match.confidence || 0) < 0.55) {
    if (status) status.textContent = 'Could not find a reliable automatic venue match. Drag the pin to the correct court or tap the exact location to confirm it.';
    return;
  }
  const mapReady = await form._courtPinMapReady;
  if (!mapReady || !form.isConnected || Number(form._courtPinRevision || 0) !== pinRevision) return;
  moveCourtLocationPin(form, match, {
    confirmed: false,
    source: 'venue-geocoder-preview',
    label: `Map suggestion · ${match.label || query}`,
    zoom: 16
  });
  if (status) status.textContent = 'A closer map match is shown as a preview. Confirm the exact court by dragging the pin or tapping the map before saving.';
}

function dashboardMapPinMarkup(logo = '') {
  const logoUrl = String(logo || '').trim();
  if (logoUrl) {
    return `<span class="dashboard-map-pin-art dashboard-map-pin-art-logo" aria-hidden="true"><img class="dashboard-map-pin-logo" src="${escapeHTML(logoUrl)}" alt="" aria-hidden="true"></span>`;
  }
  return `<span class="dashboard-map-pin-art" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff" stroke="#e53935" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="4.6" fill="#fff"/></svg></span>`;
}

function mapPopupMarkup(item) {
  const courts = asArray(item.courts);
  const sessions = asArray(item.sessions);
  const primaryCourt = courts[0] || null;
  const liveCount = sessions.filter(entry => entry.isLive === true).length;
  const heading = primaryCourt?.name || item.location;
  const sessionSummary = sessions.length
    ? `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${liveCount} live · ${sessions.length - liveCount} completed`
    : 'Registered court';
  const courtActions = courts.map(court => `<button type="button" class="map-popup-correct-pin" data-map-edit-court-id="${escapeHTML(court.id)}">Edit ${escapeHTML(court.name || 'court')} pin</button>`).join('');
  const sessionButtons = sessions.map(entry => `<button type="button" class="map-popup-session" data-map-session-select="${escapeHTML(entry.id)}"><strong>${escapeHTML(entry.title)}</strong><small>${entry.date ? `${escapeHTML(fmtDate(entry.date))} · ` : ''}${entry.isLive ? 'LIVE' : 'Completed'}</small></button>`).join('');
  return `<div class="map-popup"><div class="map-popup-heading">${primaryCourt?.logo ? `<img src="${escapeHTML(primaryCourt.logo)}" alt="" aria-hidden="true">` : ''}<span><strong class="map-popup-location">${escapeHTML(heading)}</strong><small class="map-popup-summary">${escapeHTML(item.location)} · ${escapeHTML(sessionSummary)}</small></span></div>${courtActions ? `<div class="map-popup-court-actions">${courtActions}</div>` : ''}${sessionButtons ? `<div class="map-popup-sessions">${sessionButtons}</div>` : ''}</div>`;
}
async function populateMapMarkers(map, node, locations) {
  const status = document.querySelector(`[data-map-status="${node.id}"]`);
  if (!locations.length) {
    if (status) status.textContent = 'No session or registered court location has been saved yet.';
    focusGeneralSantosMap(node.id);
    return;
  }
  if (status) status.textContent = `Finding map pins for ${locations.length} saved location${locations.length === 1 ? '' : 's'}…`;
  let pinned = 0;
  const unresolvedLocations = [];
  for (const item of locations) {
    if (!node.isConnected || !map || !map.getStyle()) return;
    const savedLocation = String(item.location || '').trim();
    if (!savedLocation) { unresolvedLocations.push('Unnamed location'); continue; }
    const primaryCourt = asArray(item.courts)[0] || null;
    const courtCoordinates = asArray(item.courts)
      .map(court => normalizeMapLocationCoordinates(court.locationCoordinates))
      .find(Boolean);
    const sessionCoordinates = asArray(item.sessions)
      .map(entry => normalizeMapLocationCoordinates(entry.locationCoordinates))
      .find(Boolean);

    // A saved court pin is the authoritative location. Do not ask Photon to
    // replace it with a broad venue-name result just because it was created by
    // the map search instead of a manual drag.
    let coords = normalizeMapLocationCoordinates(courtCoordinates || item.coordinates || sessionCoordinates);
    if (!coords) coords = coordinatesFromText(savedLocation);
    if (!coords) coords = await photonLookup(savedLocation);
    // Older registered courts may have only a court name and address saved.
    // Try the combined query only after the address-only lookup has failed.
    if (!coords && primaryCourt) {
      coords = await photonLookup(`${primaryCourt.name}, ${savedLocation}, Philippines`);
    }
    if (!node.isConnected || !map) return;
    if (!coords || !isPhilippinesCoordinate(Number(coords.lat), Number(coords.lon))) {
      unresolvedLocations.push(primaryCourt?.name || savedLocation);
      continue;
    }

    state.mapResolvedLocations.set(normalizeName(item.location), coords);
    const markerElement = document.createElement('button');
    markerElement.type = 'button';
    const isRegisteredCourt = asArray(item.courts).length > 0;
    const registeredCourt = asArray(item.courts)[0] || null;
    const isLiveLocation = item.isLive === true || asArray(item.sessions).some(entry => entry.isLive === true);
    // Keep MapLibre's outer marker element free of CSS transforms. MapLibre
    // positions this element at the GPS coordinate; only the nested artwork
    // receives visual styling or a live-state glow.
    const markerLogo = registeredCourtLogo(registeredCourt);
    const registeredAt = String(registeredCourt?.registeredAt || '').trim();
    const registeredMarkerStatus = isRegisteredCourt
      ? registeredCourtMapMarkerStatus(registeredAt, isLiveLocation)
      : (isLiveLocation ? 'live' : 'idle');
    markerElement.className = `dashboard-map-pin${isRegisteredCourt ? ' dashboard-map-pin-court' : ''}${registeredMarkerStatus === 'live' ? ' is-live' : ''}${registeredMarkerStatus === 'new' ? ' is-new' : ''}${markerLogo ? ' has-logo' : ''}`;
    if (isRegisteredCourt) {
      markerElement.dataset.registeredCourtMarker = 'true';
      markerElement.dataset.registeredAt = registeredAt;
      markerElement.dataset.registeredCourtLive = isLiveLocation ? 'true' : 'false';
    }
    markerElement.setAttribute('aria-label', isRegisteredCourt
      ? `${isLiveLocation ? 'Live registered court' : 'Registered court'}: ${registeredCourt.name} at ${item.location}`
      : `${isLiveLocation ? 'Live session location' : 'Court location'}: ${item.location}`);
    markerElement.title = `${isRegisteredCourt ? registeredCourt.name : item.location}${isLiveLocation ? ' · LIVE NOW' : ''} · ${item.location}`;
    // Registered courts with a saved logo show only the compact logo image.
    // Center its image on the saved coordinate; other location markers keep
    // their original bottom-anchored red SVG pin.
    markerElement.innerHTML = dashboardMapPinMarkup(markerLogo);
    const markerLogoImage = markerElement.querySelector('.dashboard-map-pin-logo');
    if (markerLogoImage) {
      markerLogoImage.addEventListener('error', () => {
        // Fall back to the plain red map pin if the court logo is unavailable.
        markerElement.innerHTML = dashboardMapPinMarkup();
        markerElement.classList.remove('has-logo');
      }, { once: true });
    }
    const marker = new window.maplibregl.Marker({ element: markerElement, anchor: markerLogo ? 'center' : 'bottom' })
      .setLngLat([Number(coords.lon), Number(coords.lat)]);
    if (node.dataset.mapModal === 'true') {
      const popup = new window.maplibregl.Popup({ offset: 16, closeButton: true, maxWidth: '210px' }).setHTML(mapPopupMarkup(item));
      marker.setPopup(popup);
    } else if (markerLogo) {
      // A registered court logo pin acts as a direct map-focus control.
      markerElement.addEventListener('click', () => focusMapCoordinates(node.id, coords, registeredCourt?.name || item.location));
    } else {
      markerElement.addEventListener('click', () => openMapModal(item.sessions?.[0]?.id || '', node.dataset.mapIncludeRegistered === 'true'));
    }
    marker.addTo(map);
    pinned += 1;
  }
  if (status) {
    const unresolvedSummary = unresolvedLocations.length
      ? ` · ${unresolvedLocations.length} could not be placed: ${unresolvedLocations.slice(0, 4).join(', ')}${unresolvedLocations.length > 4 ? ', …' : ''}`
      : '';
    status.textContent = pinned
      ? `${pinned} map pin${pinned === 1 ? '' : 's'} displayed${unresolvedSummary}.`
      : `No map pins could be placed. The saved court records need valid Philippines pin coordinates or a recognizable address.${unresolvedSummary}`;
  }
  const focusedLocation = String(node.dataset.mapFocusLocation || '').trim();
  const focusedSessionId = String(node.dataset.mapFocusSession || '');
  if (focusedLocation) {
    const focusedCoordinates = state.mapResolvedLocations.get(normalizeName(focusedLocation));
    if (focusedCoordinates) focusMapCoordinates(node.id, focusedCoordinates, focusedLocation);
    else focusGeneralSantosMap(node.id);
  } else if (focusedSessionId) {
    if (!focusMapSession(focusedSessionId, node.id)) focusGeneralSantosMap(node.id);
  } else {
    // Keep the map useful even when there is no active live session.
    focusGeneralSantosMap(node.id);
  }
}
function mapSessionDetailsMarkup(session) {
  if (!session) return '<div class="map-detail-empty"><strong>No session selected</strong><span>Choose a saved open-play session to see its details beside the map.</span></div>';
  const matches = (state.data?.matches || []).filter(match => String(match.sessionId) === String(session.id)).length;
  const courts = asArray(session.courtNames).join(', ') || 'No court details saved';
  const created = session.startedAt ? fmtDate(session.startedAt, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Not available';
  const location = String(session.location || '').trim();
  return `<div class="map-session-detail"><div class="map-session-status"><span class="status-pill ${session.isLive ? 'live' : 'ended'}">${session.isLive ? '<span class=\"live-status-dot\" aria-hidden=\"true\"></span>LIVE NOW' : 'COMPLETED'}</span><span>${escapeHTML(sessionDateLabel(session))}</span></div><h3>${escapeHTML(session.title)}</h3><div class="map-session-facts"><div><span>Session time</span><strong>${escapeHTML(sessionTimeLabel(session))}</strong></div><div><span>Created / started</span><strong>${escapeHTML(created)}</strong></div><div><span>Location</span><strong>${escapeHTML(location || 'Location not saved')}</strong></div><div><span>Courts</span><strong>${escapeHTML(courts)}</strong></div><div class="map-session-metrics"><span><strong>${(session.attendees || []).length}</strong> players</span><span><strong>${matches}</strong> matches</span></div></div><p class="map-pin-note">${location ? 'The pin on the map is matched from this session’s saved Location field.' : 'This session has no saved location, so it cannot have a map pin yet.'}</p><button type="button" class="btn btn-sm btn-primary" data-map-open-session="${escapeHTML(session.id)}">View full session details</button></div>`;
}
function mapModalMarkup(selectedSessionId, includeRegisteredCourts = false) {
  const sessions = state.data?.sessions || [];
  const selected = sessions.find(session => String(session.id) === String(selectedSessionId)) || sessions[0] || null;
  const locations = mapSessionsForPins(includeRegisteredCourts);
  const payload = JSON.stringify(locations).replace(/</g, '\\u003c');
  // On the Dashboard, keep the saved-location list limited to actual open-play
  // sessions. Registered-court-only pins remain on the map, but not in this list.
  const dashboardSessionLocationsOnly = state.page === 'dashboard';
  const sidebarLocations = dashboardSessionLocationsOnly
    ? mapSessionsForPins(true).filter(item => asArray(item.sessions).some(entry => typeof entry.isLive === 'boolean'))
    : locations;
  const sessionOptions = sessions.map(session => `<option value="${escapeHTML(session.id)}" ${selected && String(selected.id) === String(session.id) ? 'selected' : ''}>${escapeHTML(session.title)}${session.date ? ` · ${escapeHTML(fmtDate(session.date, { month: 'short', day: 'numeric' }))}` : ''}${session.isLive ? ' · LIVE' : ''}</option>`).join('');
  const savedLocations = sidebarLocations.length ? sidebarLocations.map(item => {
    const recent = item.sessions?.[0];
    const courtNames = asArray(item.courts).map(court => court.name).join(', ');
    const courtSummary = courtNames ? `${asArray(item.courts).length} registered court${item.courts.length === 1 ? '' : 's'} · ${courtNames}` : '';
    const liveCount = asArray(item.sessions).filter(entry => entry.isLive === true).length;
    const completedCount = asArray(item.sessions).filter(entry => entry.isLive === false).length;
    const sessionSummary = recent
      ? `${item.sessions.length} session${item.sessions.length === 1 ? '' : 's'} · ${liveCount} live · ${completedCount} completed · ${recent.title}`
      : '';
    const summary = dashboardSessionLocationsOnly ? sessionSummary : [courtSummary, sessionSummary].filter(Boolean).join(' · ');
    const pinContent = `<span class="map-location-pin">${asArray(item.courts).length && item.courts[0].logo ? `<img src="${escapeHTML(item.courts[0].logo)}" alt="">` : icon('pin')}</span><span><strong>${escapeHTML(item.location)}</strong><small>${escapeHTML(summary || 'Saved court location')}</small></span><span class="map-location-arrow">${icon('arrow')}</span>`;
    if (recent) {
      return `<button type="button" class="map-location-row" data-map-session-select="${escapeHTML(recent.id)}" aria-label="Focus map on ${escapeHTML(item.location)}">${pinContent}</button>`;
    }
    return `<button type="button" class="map-location-row is-static" data-map-location-focus="${escapeHTML(item.location)}" aria-label="Focus map on ${escapeHTML(item.location)}">${pinContent}</button>`;
  }).join('') : `<p class="map-detail-empty">${dashboardSessionLocationsOnly ? 'No live or completed session locations have been saved yet. Save a location in Session Setup or edit a session to add one.' : 'No saved court locations yet. Register a court or save a location in Session Setup to create a map pin.'}</p>`;
  const liveFocusSessionId = selected?.isLive ? String(selected.id || '') : '';
  const listHeading = dashboardSessionLocationsOnly ? 'Live & completed session locations' : 'Saved court locations';
  return `<div class="map-modal-layout"><aside class="map-modal-details"><div class="map-modal-intro"><span class="eyebrow">${escapeHTML(organizerClubName())} · COURT MAP</span><h3>Open-play locations</h3><p>Session locations and registered court locations are shown as map pins.</p></div><div class="map-session-picker"><label for="mapModalSessionSelect">Session details</label><select id="mapModalSessionSelect" class="select-control" ${sessions.length ? '' : 'disabled'}>${sessionOptions || '<option>No saved sessions</option>'}</select></div><div id="mapModalSessionInfo">${mapSessionDetailsMarkup(selected)}</div><div class="map-saved-location-list"><div class="map-list-heading">${listHeading} <span>${sidebarLocations.length}</span></div>${savedLocations}</div></aside><section class="map-modal-view"><div class="map-modal-toolbar"><span><strong>3D Philippines map</strong><small>Drag to move · scroll or + / − to zoom</small></span><div class="map-modal-actions"><button type="button" class="btn btn-sm" data-map-show-philippines>Philippines view</button><button type="button" class="btn btn-sm btn-primary" data-map-focus-selected ${selected ? '' : 'disabled'}>Focus session</button></div></div><div id="sessionMapModal" class="interactive-map map-modal-canvas" data-map-variant="modal" data-map-modal="true" data-map-include-registered="${includeRegisteredCourts ? 'true' : 'false'}" data-map-focus-session="${escapeHTML(liveFocusSessionId)}" data-map-locations="${escapeHTML(payload)}" role="application" aria-label="Draggable and zoomable 3D Philippines map with open-play court pins"><div class="map-loading">Loading 3D Philippines map…</div></div><p class="map-status" data-map-status="sessionMapModal">Loading session court pins…</p></section></div>`;
}
function openMapModal(sessionId = '', includeRegisteredCourts = false) {
  const sessions = state.data?.sessions || [];
  const initial = sessions.find(session => String(session.id) === String(sessionId)) || getLiveSession() || sessions[0] || null;
  state.mapModalSessionId = initial?.id || '';
  state.mapIncludeRegisteredCourts = Boolean(includeRegisteredCourts);
  modal('Philippines 3D Court Map & Session Details', mapModalMarkup(state.mapModalSessionId, state.mapIncludeRegisteredCourts), { wide: true, className: 'map-modal-card' });
  initializeInteractiveMaps();
  window.setTimeout(() => state.mapInstances.get('sessionMapModal')?.resize(), 50);
}
function setMapModalSession(sessionId) {
  const session = (state.data?.sessions || []).find(item => String(item.id) === String(sessionId));
  if (!session) return;
  state.mapModalSessionId = session.id;
  const select = $('#mapModalSessionSelect');
  if (select) {
    select.value = session.id;
    syncCustomSelect(customSelectInstances.get(select));
  }
  const modalMapNode = $('#sessionMapModal');
  if (modalMapNode) {
    modalMapNode.dataset.mapFocusSession = session.id;
    modalMapNode.dataset.mapFocusLocation = '';
  }
  const details = $('#mapModalSessionInfo');
  if (details) details.innerHTML = mapSessionDetailsMarkup(session);
  focusMapSession(session.id, 'sessionMapModal');
}
function focusMapCoordinates(mapId, coordinates, label = '') {
  const map = state.mapInstances.get(mapId);
  const coords = normalizeMapLocationCoordinates(coordinates);
  if (!map || !coords) return false;
  map.flyTo({ center: [Number(coords.lon), Number(coords.lat)], zoom: 15, pitch: 54, bearing: -16, duration: 1250, essential: true });
  return true;
}
function focusMapSession(sessionId, mapId = 'sessionMapModal') {
  const item = mapSessionsForPins(state.mapIncludeRegisteredCourts).find(location => location.sessions.some(entry => String(entry.id) === String(sessionId)));
  if (!item) return false;
  const coords = state.mapResolvedLocations.get(normalizeName(item.location));
  if (!coords) {
    const status = document.querySelector(`[data-map-status="${mapId}"]`);
    if (status) status.textContent = `Finding the saved venue “${item.location}”…`;
    return false;
  }
  return focusMapCoordinates(mapId, coords, item.location);
}
async function focusRegisteredCourtOnMap(courtId) {
  const court = asArray(state.data?.registeredCourts).find(item => String(item?.id || '') === String(courtId));
  if (!court) return false;
  const location = String(court.location || '').trim();
  let coords = normalizeMapLocationCoordinates(court.locationCoordinates || court.coordinates || court);
  if (!coords && location) coords = state.mapResolvedLocations.get(normalizeName(location)) || null;
  if (!coords && location) coords = await photonLookup(location);
  const mapId = ['venuesCourtMap', 'dashboardCourtMap'].find(id => state.mapInstances.has(id));
  if (!coords || !mapId || !focusMapCoordinates(mapId, coords, court.name || location || 'registered court')) {
    toast(`The map location for ${court.name || 'this court'} is not available yet.`, 'error');
    return false;
  }
  return true;
}
function focusGeneralSantosMap(mapId) {
  const map = state.mapInstances.get(mapId);
  if (!map) return false;
  map.flyTo({ center: [125.1716, 6.1164], zoom: 11.5, pitch: 34, bearing: -8, duration: 950, essential: true });
  return true;
}
function showPhilippinesMap(mapId = 'sessionMapModal') {
  const map = state.mapInstances.get(mapId);
  if (!map) return;
  map.fitBounds([[115.5, 4.0], [128.6, 22.4]], { padding: mapId === 'sessionMapModal' ? 44 : 10, maxZoom: mapId === 'sessionMapModal' ? 5.2 : 4.8, duration: 900 });
  map.easeTo({ pitch: 34, bearing: -8, duration: 900 });
}
function collapseMapAttribution(node) {
  const attribution = $('.maplibregl-ctrl-attrib', node);
  if (!attribution) return;
  // MapLibre initially expands its compact control; start with the details closed.
  attribution.classList.add('maplibregl-compact');
  attribution.classList.remove('maplibregl-compact-show');
  attribution.removeAttribute('open');
}

function ensureMapLibreLoaded() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (mapLibreLoadPromise) return mapLibreLoadPromise;

  if (!document.querySelector('link[data-maplibre-stylesheet]')) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = 'https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.css';
    stylesheet.dataset.maplibreStylesheet = 'true';
    document.head.append(stylesheet);
  }

  mapLibreLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.js';
    script.async = true;
    script.dataset.maplibreScript = 'true';
    script.onload = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error('MapLibre did not initialize.'));
    script.onerror = () => reject(new Error('MapLibre could not be downloaded.'));
    document.head.append(script);
  }).catch(error => {
    mapLibreLoadPromise = null;
    throw error;
  });
  return mapLibreLoadPromise;
}

function initializeInteractiveMaps() {
  const mapNodes = $$('.interactive-map');
  if (!mapNodes.length) return;
  if (!window.maplibregl) {
    ensureMapLibreLoaded().then(() => {
      // Re-query after loading: the user may have navigated away while the CDN
      // request was in flight, so only initialize maps that are still mounted.
      initializeInteractiveMaps();
    }).catch(() => {
      $$('.interactive-map').forEach(node => {
        if (node.isConnected) node.innerHTML = '<div class="map-loading map-error">The 3D map library could not be loaded. Check your internet connection and refresh.</div>';
      });
    });
    return;
  }
  mapNodes.forEach(node => {
    if (state.mapInstances.has(node.id)) return;
    const isModal = node.dataset.mapModal === 'true';
    node.innerHTML = '';
    const map = new window.maplibregl.Map({
      container: node,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [PH_MAP_CENTER[1], PH_MAP_CENTER[0]],
      zoom: 4.4,
      minZoom: 3.8,
      maxZoom: 18,
      pitch: isModal ? 43 : 32,
      bearing: -8,
      maxBounds: [[115.5, 4.0], [128.6, 22.4]],
      renderWorldCopies: false,
      interactive: true,
      scrollZoom: true,
      dragPan: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchZoomRotate: true,
      touchPitch: false,
      cooperativeGestures: false,
      attributionControl: { compact: true },
      fadeDuration: 180
    });
    // Explicitly enable MapLibre's interaction handlers after construction.
    // This keeps wheel zoom, single-finger/mouse drag-pan and two-finger pinch
    // active even when this map is mounted after a responsive page transition.
    map.scrollZoom.enable();
    map.dragPan.enable();
    map.touchZoomRotate.enable();
    map.doubleClickZoom.enable();
    map.addControl(new window.maplibregl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    collapseMapAttribution(node);
    map.on('resize', () => collapseMapAttribution(node));
    state.mapInstances.set(node.id, map);
    map.on('load', () => {
      if (!node.isConnected) return;
      collapseMapAttribution(node);
      map.fitBounds([[115.5, 4.0], [128.6, 22.4]], { padding: isModal ? 42 : 8, maxZoom: isModal ? 5.2 : 4.8, duration: 0 });
      map.setPitch(isModal ? 43 : 32);
      let locations = [];
      try { locations = JSON.parse(node.dataset.mapLocations || '[]'); } catch (_) { locations = []; }
      populateMapMarkers(map, node, locations);
      window.setTimeout(() => {
        if (!node.isConnected) return;
        map.resize();
        collapseMapAttribution(node);
      }, 80);
    });
    map.on('error', event => {
      if (!node.isConnected || !event?.error) return;
      const status = document.querySelector(`[data-map-status="${node.id}"]`);
      if (status && /style|source|tile|fetch|network/i.test(String(event.error.message || ''))) {
        status.textContent = 'Map tiles are temporarily unavailable. Check your internet connection and refresh.';
      }
    });
  });
}
function rankingLoadingMarkup(extraClass = '') {
  const modifier = extraClass ? ` ${extraClass}` : '';
  return `<div class="ranking-loading${modifier}" role="status" aria-label="Preparing player rankings"><span class="ranking-loading-text">prepring player ranking<span class="ranking-loading-dots" aria-hidden="true"></span></span></div>`;
}
function renderDashboard() {
  const players = state.data.players;
  const sessions = state.data.sessions;
  const matches = state.data.matches;
  const attendanceCount = countAttendanceEntries();
  const liveSessions = getLiveSessions();
  const live = liveSessions[0] || null;
  const activeCourts = liveSessions.length ? state.data.courts.filter(court => ['Active', 'Ready', 'Waiting', 'Available'].includes(court.status)) : [];
  const lastSession = sessions[0] || null;
  const recentMatches = [];
  if (lastSession) {
    const sessionId = String(lastSession.id);
    for (const match of matches) {
      if (String(match.sessionId) !== sessionId) continue;
      const key = String(match.playedAt || '');
      let insertAt = 0;
      while (insertAt < recentMatches.length && String(recentMatches[insertAt].playedAt || '') >= key) insertAt += 1;
      if (insertAt < 5) {
        recentMatches.splice(insertAt, 0, match);
        if (recentMatches.length > 5) recentMatches.pop();
      } else if (recentMatches.length < 5) {
        recentMatches.push(match);
      }
    }
  }
  const recentAction = lastSession
    ? `<span class="latest-session-label">${escapeHTML(lastSession.title)}${lastSession.date ? ` · ${escapeHTML(fmtDate(lastSession.date, { month: 'short', day: 'numeric' }))}` : ''}</span>`
    : '<span class="latest-session-label">Latest session</span>';
  const courtsMarkup = courtStatusMarkup(liveSessions);
  const courtQueueUrl = live ? `/queueing?session=${encodeURIComponent(live.id)}` : '/queueing';
  const recentMarkup = recentMatches.length
    ? `<div class="table-wrap"><table class="compact-table"><thead><tr><th>Court</th><th>Players</th><th>Result</th></tr></thead><tbody>${recentMatches.map(match => `<tr><td>${escapeHTML(match.courtName)}</td><td class="primary-cell">${escapeHTML(match.teamANames.join(' / '))} <span>vs</span> ${escapeHTML(match.teamBNames.join(' / '))}</td><td><span class="score-pill">${escapeHTML(match.scoreLabel)}</span></td></tr>`).join('')}</tbody></table></div>`
    : emptyState('No matches in the latest session', lastSession ? 'Matches from this session will appear here after they are recorded in Queueing.' : 'Completed matches recorded in Queueing will appear here.');
  return `<div class="page-dashboard">
    ${pageHeading('HUSAY DINKERS / OVERVIEW', 'Pickleball Dashboard', 'Your existing queueing records, open-play attendance and match results in one place.', `<button class="btn dashboard-refresh-button${state.refreshingDashboard ? ' is-refreshing' : ''}" type="button" data-action="refresh" aria-label="Refresh dashboard" aria-busy="${state.refreshingDashboard ? 'true' : 'false'}" ${state.refreshingDashboard ? 'disabled' : ''}>${refreshIcon()}<span>Refresh</span></button><a class="btn btn-primary" href="/session" target="_blank" rel="noopener">${icon('plus')} Start Open Play</a>`)}
    ${liveBanner()}
    <div class="stats-grid">${statCard('Registered Players', String(players.filter(player => !player.historicalOnly).length), 'Registered Player', 'users')}${statCard('Recorded Matches', String(matches.length), 'Queueing match logs', 'trophy', true)}${statCard('Attendance Records', String(attendanceCount), 'Session check-ins', 'users', true)}${statCard('Registered Courts', String(asArray(state.data.registeredCourts).length), 'Registered court pins on 3D map', 'court')}</div>
    <div class="dashboard-grid">
      <section class="panel panel-pad trend-panel">${panelTitle('Attendance Trend', 'chart')}<div class="chart-meta"><strong data-count-target="${attendanceCount}" data-count-key="attendance-total">0</strong><span>attendance entries loaded from queueing history</span></div><div class="chart-box">${chartMarkup(sessions, matches)}</div></section>
      <section class="panel panel-pad ranking-panel">${panelTitle('Overall Player Rankings', 'trophy', '<button class="text-link" data-page="rankings">View all →</button>')}<div class="ranking-list" id="dashboardTopRankings">${rankingLoadingMarkup()}</div></section>
      <div class="side-stack">${mapCard(live || lastSession, 'dashboardCourtMap')}<section class="panel panel-pad court-panel">${panelTitle('Court Status', 'court', `<a class="text-link" href="${escapeHTML(courtQueueUrl)}" target="_blank" rel="noopener">Open Queueing →</a>`)}<div class="court-status-grid" role="region" aria-label="Court status. Swipe horizontally to view each court"><div class="court-status-track ${liveSessions.length && activeCourts.length ? '' : 'is-empty'}">${courtsMarkup}</div></div></section></div>
      <section class="panel panel-pad recent-panel">${panelTitle('Recent Matches', 'trophy', recentAction)}${recentMarkup}</section>
    </div>
  </div>`;
}
function sessionCard(session) {
  const count = (session.attendees || []).length;
  const restoredCopyBadge = session.raw?.restoredFromBackupId ? '<span class="status-pill backup-copy">RESTORED SESSION</span>' : '';
  const card = `<article class="session-card ${session.isLive ? 'is-live' : ''}"><div class="session-main"><h3 class="session-name">${sessionStatusBadge(sessionStatus(session))}${restoredCopyBadge}<span>${escapeHTML(session.title)}</span></h3><div class="session-meta"><div class="session-meta-row session-meta-date">${icon('calendar')}<span>${escapeHTML(sessionDateLabel(session))}</span></div><div class="session-meta-row session-meta-time">${icon('clock')}<span>${escapeHTML(sessionTimeLabel(session))}</span></div><div class="session-meta-row session-meta-courts">${icon('court')}<span>Court: ${escapeHTML(sessionCourtsLabel(session))}</span></div><div class="session-meta-row session-meta-attendees"><span>Attendees: ${count} Players</span></div><div class="session-meta-row session-meta-location">${icon('pin')}<span>Location: ${escapeHTML(sessionLocationLabel(session))}</span></div></div></div><div class="session-actions"><button class="btn btn-sm" data-session-view="${escapeHTML(session.id)}">Details</button>${session.isLive ? `<a class="btn btn-sm btn-primary" href="/queueing?session=${encodeURIComponent(session.id)}" target="_blank" rel="noopener">Open Queue</a>` : `<button class="btn btn-sm" data-session-edit="${escapeHTML(session.id)}">Rename</button><button class="icon-action danger" title="Delete session" data-session-delete="${escapeHTML(session.id)}">${icon('trash')}</button>`}${session.isLive && getRegistrationUrl(session) ? `<a class="btn btn-sm btn-soft" href="${escapeHTML(getRegistrationUrl(session))}" target="_blank" rel="noopener">Register</a>` : ''}</div></article>`;
  const registeredCourt = registeredCourtForSession(session);
  const logo = registeredCourt ? registeredCourtLogo(registeredCourt) : '';
  return logo
    ? `<div class="session-card-with-location-logo">${card}<div class="session-card-location-logo"><img src="${escapeHTML(logo)}" alt="${escapeHTML(registeredCourt.name || 'Registered location')} logo" loading="lazy" decoding="async"></div></div>`
    : card;
}
function filteredSessions() {
  const selectedSessionId = currentRankingSessionId();
  return visibleRows(sortedSessions()).filter(session => {
    const matchesStatus = state.filters.sessionStatus === 'all' || sessionStatus(session) === state.filters.sessionStatus;
    const matchesSession = selectedSessionId === 'all' || String(session.id) === selectedSessionId;
    return matchesStatus && matchesSession;
  });
}
function sessionHistoryListMarkup() {
  const sessions = filteredSessions();
  return sessions.length
    ? sessions.map(sessionCard).join('')
    : emptyState('No sessions found', 'Start an open-play session in the existing Session Setup page.');
}
function sessionBackupCardMarkup(backup) {
  const title = String(backup.title || 'Open Play Session');
  const backupDate = backup.createdAt ? fmtDate(backup.createdAt, { month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' }) : 'Date unavailable';
  const restored = Boolean(backup.restoredAt || backup.restoredSessionId);
  const status = restored
    ? '<span class="status-pill backup-copy">RESTORED SESSION</span>'
    : '<span class="status-pill backup-saved">DELETED SESSION</span>';
  const restoreAction = restored
    ? '<span class="btn btn-sm backup-restored-label" aria-disabled="true">Already Restored</span>'
    : `<button class="btn btn-sm btn-primary" type="button" data-session-backup-restore="${escapeHTML(backup.id)}">RESTORE SESSION</button>`;
  return `<article class="session-card session-backup-card"><div class="session-main"><h3 class="session-name">${status}<span>${escapeHTML(title)}</span></h3><div class="session-meta"><div class="session-meta-row session-meta-date">${icon('calendar')}<span>Backup created: ${escapeHTML(backupDate)}</span></div><div class="session-meta-row session-meta-time">${icon('clock')}<span>Session date: ${escapeHTML(sessionDateLabel(backup))}</span></div><div class="session-meta-row session-meta-attendees"><span>Saved attendance: ${Number(backup.playerCount) || 0} Players</span></div><div class="session-meta-row session-meta-courts"><span>Saved matches: ${Number(backup.matchCount) || 0}</span></div><div class="session-meta-row session-meta-location">${icon('pin')}<span>Location: ${escapeHTML(backup.location || 'Not recorded')}</span></div></div></div><div class="session-actions">${restoreAction}</div></article>`;
}
function renderSessions() {
  const liveCount = state.data.sessions.filter(session => session.isLive).length;
  const completedCount = state.data.sessions.filter(session => !session.isLive).length;
  const attendanceCount = countAttendanceEntries();
  const sessionStatus = String(state.filters.sessionStatus || 'all').toLowerCase();
  const sessionBackups = asArray(state.data.sessionBackups);
  const sessionActions = `${menuActionVisible('sessionsImportCsv') ? `<button class="btn" type="button" data-action="import-sessions">${icon('upload')} Import CSV Bundle</button>` : ''}${menuActionVisible('sessionsExportCsv') ? `<button class="btn" type="button" data-action="export-sessions">${icon('download')} Export CSV Bundle</button>` : ''}<a class="btn btn-primary" href="/session" target="_blank" rel="noopener">${icon('plus')} Start Open Play</a><input id="sessionCsvImportFile" type="file" accept=".csv,.zip,text/csv,application/zip,application/x-zip-compressed" hidden>`;
  return `<div class="page-stack open-play-sessions-page">${pageHeading('HUSAY DINKERS / OPEN PLAY', 'Open Play Sessions', 'Session history and live attendance synced from your original queueing system.', sessionActions)}
    <div class="metric-grid"><div class="metric-tile"><span>Live sessions</span>${metricCount('sessions', 'live-sessions', liveCount)}</div><div class="metric-tile"><span>Completed sessions</span>${metricCount('sessions', 'completed-sessions', completedCount)}</div><div class="metric-tile"><span>Total attendance</span>${metricCount('sessions', 'total-attendance', attendanceCount)}</div><div class="metric-tile"><span>Recorded matches</span>${metricCount('sessions', 'recorded-matches', state.data.matches.length)}</div></div>
    <section class="panel panel-pad"><div class="panel-heading filter-panel-heading">${panelTitle('Session History', 'calendar')}<div class="toolbar">${rankingSessionFilterMarkup(currentRankingSessionId(), true)}<div class="match-type-filter session-status-filter" id="sessionStatusFilter" data-active="${escapeHTML(sessionStatus)}" role="group" aria-label="Filter sessions by status"><button class="match-type-option" type="button" data-session-status-filter="all" aria-pressed="${sessionStatus === 'all'}">ALL</button><button class="match-type-option" type="button" data-session-status-filter="Live" aria-pressed="${sessionStatus === 'live'}">LIVE</button><button class="match-type-option" type="button" data-session-status-filter="Completed" aria-pressed="${sessionStatus === 'completed'}">COMPLETED</button></div></div></div><div class="session-list">${sessionHistoryListMarkup()}</div></section>
    <section class="panel panel-pad session-backups-panel"><div class="panel-heading">${panelTitle('Deleted Session Backups', 'archive')}<span class="session-backup-count">${sessionBackups.length} saved</span></div><p class="panel-description">Every deleted Open Play session is kept here as a backup. Restore any deleted session to add it back to Session History with its saved matches and attendance.</p><div class="session-list">${sessionBackups.length ? sessionBackups.map(sessionBackupCardMarkup).join('') : emptyState('No deleted session backups', 'Deleted Open Play sessions will be saved here automatically.')}</div></section>
    <p class="page-note">The original queueing system creates a session when an organizer starts Open Play. Export CSV Bundle downloads separate Sessions, Attendance, Matches, Match Players, and Registered Players tables, connected by their Session ID, Match ID, Cloud ID, and PPM ID. Check-in timestamps and game durations are preserved. Imported sessions are saved as completed history and do not start a live queue.</p></div>`;
}
function playersTable(players) {
  if (!players.length) {
    const hasActiveFilter = (state.filters.playerCategory || 'all') !== 'all'
      || (state.filters.playerMetric || 'all') !== 'all'
      || Boolean(state.query);
    return hasActiveFilter
      ? emptyState('No matching players', 'No registered players match the selected filter or search. Try another filter.')
      : emptyState('No registered players yet', 'Players added through the player registration page will appear here.', 'Open registration', 'register-player');
  }

  const showEditAction = menuActionVisible('playersEdit');
  const showDeleteAction = menuActionVisible('playersDelete');
  const showPlayerActions = showEditAction || showDeleteAction;
  const tableClass = `data-table players-table${showPlayerActions ? ' has-player-actions' : ' no-player-actions'}`;
  // On iPad/tablet, render only the columns that are enabled. When Action is
  // OFF, remove that column completely and let the eight visible columns fill
  // the table using the same relative widths as the visible part of the ON grid.
  const isTabletPlayerTable = typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia(
      '(min-width: 700px) and (max-width: 1600px) and (min-height: 600px) and (any-pointer: coarse), '
      + '(min-width: 700px) and (max-width: 1600px) and (min-height: 600px) and (hover: none)'
    ).matches;
  const renderActionColumn = showPlayerActions || !isTabletPlayerTable;
  const columnWidths = showPlayerActions
    ? [4, 12, 24, 7, 12, 10, 12, 8, 11]
    : isTabletPlayerTable
      ? [4.375, 13.125, 28.75, 8.75, 15, 11.25, 8.75, 10]
      : [4, 13, 27, 7, 13, 11, 14, 11, 0];

  return `<div class="table-wrap players-table-wrap"><table class="${tableClass}"><colgroup>${columnWidths.map(width => `<col style="width:${width}%">`).join('')}</colgroup><thead><tr><th scope="col">#</th><th scope="col">Player ID</th><th scope="col">Player Fullname</th><th scope="col">Gender</th><th scope="col">Skill Category</th><th scope="col">DUPR ID</th><th scope="col">Matches</th><th scope="col" class="player-attendance-column">Attendance</th>${showPlayerActions ? '<th scope="col">Action</th>' : renderActionColumn ? '<th scope="col" class="player-action-reserved-column" aria-hidden="true"></th>' : ''}</tr></thead><tbody>${players.map((player, index) => {
    const stats = playerStats(player);
    const category = categoryName(player.category);
    const categoryClass = `category-${categoryCode(player.category).toLowerCase()}`;
    const gender = String(player.gender || '').trim();
    const genderClass = gender.toLowerCase() === 'male' ? 'gender-male' : gender.toLowerCase() === 'female' ? 'gender-female' : '';
    const genderCell = genderClass
      ? `<span class="player-gender-badge ${genderClass}">${escapeHTML(gender)}</span>`
      : escapeHTML(gender || '—');
    const fullDisplayName = `${player.name || 'Unnamed Player'}${player.nickname ? ` (${player.nickname})` : ''}`;
    const registeredOn = formatPlayerRegisteredOn(player);
    const playerId = String(player.cloudId || player.id || '');
    const publicPlayerId = String(player.ppmId || '—');
    const playerActions = showPlayerActions
      ? `<td><div class="table-actions">${showEditAction ? `<button class="btn btn-sm" type="button" data-player-edit="${escapeHTML(playerId)}">Edit</button>` : ''}${showDeleteAction ? `<button class="btn btn-sm btn-danger" type="button" title="Delete player" data-player-delete="${escapeHTML(playerId)}">${icon('trash')} Delete</button>` : ''}</div></td>`
      : renderActionColumn ? '<td class="player-action-reserved-column" aria-hidden="true"></td>' : '';
    const matchSummaryLabel = `${stats.wins} wins, ${stats.losses} losses, ${stats.matches} total matches`;
    return `<tr><td class="player-number">${index + 1}</td><td class="player-id-cell"><strong>${escapeHTML(publicPlayerId)}</strong></td><td class="primary-cell"><span class="table-player"><span class="player-avatar">${initials(player.name)}</span><span class="player-name-copy"><span class="player-name-text">${escapeHTML(fullDisplayName)}</span>${registeredOn ? `<span class="player-registered-date">${escapeHTML(registeredOn)}</span>` : ''}</span></span></td><td>${genderCell}</td><td><span class="player-category-badge ${escapeHTML(categoryClass)}">${escapeHTML(category.toUpperCase())}</span></td><td><strong>${escapeHTML(player.duprId || '—')}</strong></td><td class="player-count-cell player-match-summary" title="${escapeHTML(matchSummaryLabel)}" aria-label="${escapeHTML(matchSummaryLabel)}"><span class="player-match-wins">${stats.wins}W</span><span class="player-match-losses">${stats.losses}L</span><span class="player-match-total">(${stats.matches})</span></td><td class="player-count-cell player-attendance-column">${stats.attendance}</td>${playerActions}</tr>`;
  }).join('')}</tbody></table></div>`;
}
function renderPlayers() {
  const registeredPlayers = state.data.players.filter(player => !player.historicalOnly);
  const players = getFilteredRegisteredPlayers();
  const attendanceCount = countAttendanceEntries();
  const attendanceGenderCounts = countAttendanceEntriesByGender();
  const rated = registeredPlayers.filter(player => String(player.duprId || '').trim()).length;
  const nonDuprPlayers = registeredPlayers.length - rated;
  const duprPlayerMatchCount = state.data.matches.filter(match => matchIsDupr(match, state.data.sessions.find(session => session.id === match.sessionId))).length;
  const nonDuprPlayerMatchCount = state.data.matches.length - duprPlayerMatchCount;
  const skillCategories = [
    { code: 'BEG', match: ['BEG'], className: 'category-beg' },
    { code: 'NOV', match: ['NOV'], className: 'category-nov' },
    { code: 'INT', match: ['INT'], className: 'category-int' },
    { code: 'ADV', match: ['ADV'], className: 'category-adv' },
    { code: 'EXT', match: ['EXP', 'EXT'], className: 'category-exp' }
  ];
  const skillCounts = skillCategories.map(category => ({
    ...category,
    count: registeredPlayers.filter(player => category.match.includes(categoryCode(player.category))).length
  }));
  const skillCountMarkup = `<div class="registered-player-skill-counts" aria-label="Registered player skill category counts">${skillCounts.map(category => `<span class="registered-player-skill-count ${category.className}"><span class="registered-player-skill-code">${category.code}</span><span class="registered-player-skill-value" data-count-target="${category.count}" data-count-key="metric:players:registered-skill-${category.code.toLowerCase()}" aria-live="off">0</span></span>`).join('')}</div>`;
  const playerPageActions = `${menuActionVisible('playersImportCsv') ? `<button class="btn" type="button" data-action="import-players">${icon('upload')} Import CSV</button>` : ''}${menuActionVisible('playersExportCsv') ? `<button class="btn" type="button" data-action="export-players">${icon('download')} Export CSV</button>` : ''}<button class="btn btn-primary" data-action="register-player">${icon('plus')} Register Player</button><input id="playerCsvImportFile" type="file" accept=".csv,text/csv" hidden>`;
  return `<div class="page-stack">${pageHeading('HUSAY DINKERS / COMMUNITY', 'Players', 'Registered Player profiles used by queueing, player registration and match history.', playerPageActions)}
    <div class="metric-grid"><div class="metric-tile registered-players-metric"><span>Registered players</span>${metricCount('players', 'registered-players', registeredPlayers.length)}${skillCountMarkup}</div><div class="metric-tile metric-breakdown-tile player-dupr-breakdown"><span>With DUPR ID</span>${metricCount('players', 'with-dupr-id', registeredPlayers.length)}<div class="metric-breakdown" aria-label="DUPR and non-DUPR player counts"><button type="button" class="metric-breakdown-item dupr" data-player-metric-filter="dupr" aria-pressed="${(state.filters.playerMetric || 'all') === 'dupr'}" aria-label="Filter registered players with a DUPR ID"><span>DUPR</span><strong data-count-target="${rated}" data-count-key="metric:players:with-dupr-id-dupr" aria-live="off">0</strong></button><button type="button" class="metric-breakdown-item non-dupr" data-player-metric-filter="non-dupr" aria-pressed="${(state.filters.playerMetric || 'all') === 'non-dupr'}" aria-label="Filter registered players without a DUPR ID"><span>Non DUPR</span><strong data-count-target="${nonDuprPlayers}" data-count-key="metric:players:with-dupr-id-non-dupr" aria-live="off">0</strong></button></div></div><div class="metric-tile metric-breakdown-tile player-attendance-breakdown"><span>Attendance entries</span>${metricCount('players', 'attendance-entries', attendanceCount)}<div class="metric-breakdown" aria-label="Attendance entries by gender"><button type="button" class="metric-breakdown-item male" data-player-metric-filter="male" aria-pressed="${(state.filters.playerMetric || 'all') === 'male'}" aria-label="Filter registered players by male gender"><span>MALE</span><strong data-count-target="${attendanceGenderCounts.male}" data-count-key="metric:players:attendance-entries-male" aria-live="off">0</strong></button><button type="button" class="metric-breakdown-item female" data-player-metric-filter="female" aria-pressed="${(state.filters.playerMetric || 'all') === 'female'}" aria-label="Filter registered players by female gender"><span>FEMALE</span><strong data-count-target="${attendanceGenderCounts.female}" data-count-key="metric:players:attendance-entries-female" aria-live="off">0</strong></button></div></div><div class="metric-tile metric-breakdown-tile player-match-records-breakdown"><span>Match records</span>${metricCount('players', 'match-records', state.data.matches.length)}<div class="metric-breakdown" aria-label="DUPR and non-DUPR match counts"><span class="metric-breakdown-item dupr"><span>DUPR</span><strong data-count-target="${duprPlayerMatchCount}" data-count-key="metric:players:match-records-dupr" aria-live="off">0</strong></span><span class="metric-breakdown-item non-dupr"><span>Non DUPR</span><strong data-count-target="${nonDuprPlayerMatchCount}" data-count-key="metric:players:match-records-non-dupr" aria-live="off">0</strong></span></div></div></div>
    <section class="panel panel-pad"><div class="panel-heading filter-panel-heading">${panelTitle('Registered Player', 'users')}<div class="toolbar"><select class="select-control" id="playerCategoryFilter"><option value="all">All categories</option>${['Beginner','Novice','Intermediate','Advanced','Expert'].map(cat => `<option value="${cat}" ${state.filters.playerCategory === cat ? 'selected' : ''}>${cat}</option>`).join('')}</select></div></div><div id="playersTableWrap">${playersTable(players)}</div></section>
    <p class="page-note">Player profiles are stored in the existing Registered Player. Register new players through the live session registration page so they enter the real queue.</p></div>`;
}
function highlightMatchPlayerName(value) {
  const name = String(value ?? '');
  const query = String(state.query || '').trim();
  if (!query || !name.toLocaleLowerCase().includes(query.toLocaleLowerCase())) return escapeHTML(name);

  // Escape the query before using it as a regular expression, then escape
  // every rendered text fragment so a searched player name cannot inject HTML.
  const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = name.split(new RegExp(`(${escapedQuery})`, 'ig'));
  return parts.map(part => part.toLocaleLowerCase() === query.toLocaleLowerCase()
    ? `<mark class="match-player-highlight">${escapeHTML(part)}</mark>`
    : escapeHTML(part)).join('');
}
function matchesTable(matches) {
  if (!matches.length) return emptyState('No matches recorded', 'Completed matches saved by the queueing system will appear here.');
  return `<div class="table-wrap match-records-wrap"><table class="data-table match-records-table"><colgroup><col style="width:15%"><col style="width:9%"><col style="width:13%"><col style="width:16%"><col style="width:16%"><col style="width:9%"><col style="width:10%"><col style="width:12%"></colgroup><thead><tr><th scope="col">Date</th><th scope="col">Court</th><th scope="col">Duration</th><th scope="col">Team 1</th><th scope="col">Team 2</th><th scope="col">Result</th><th scope="col">Type</th><th scope="col">Action</th></tr></thead><tbody>${matches.map(match => {
    const teamA = asArray(match.teamANames);
    const teamB = asArray(match.teamBNames);
    const canEdit = match.isScored || !match.duprMatch;
    const editTitle = match.duprMatch
      ? 'Edit the recorded DUPR score and player slots'
      : 'Edit player slots; the NON-DUPR score stays unchanged';
    return `<tr><td class="match-date-cell"><strong>${escapeHTML(fmtDate(match.date))}</strong><span class="muted-cell match-time">${escapeHTML(match.timeLabel || match.time || '—')}</span></td><td>${escapeHTML(match.courtName || '—')}</td><td class="match-duration-cell">${escapeHTML(match.durationLabel || '—')}</td><td class="primary-cell match-team-cell">${teamA.length ? teamA.map(highlightMatchPlayerName).join(' / ') : '—'}</td><td class="primary-cell match-team-cell">${teamB.length ? teamB.map(highlightMatchPlayerName).join(' / ') : '—'}</td><td><span class="score-pill">${escapeHTML(match.scoreLabel || '—')}</span></td><td>${match.duprMatch ? '<span class="status-pill dupr">DUPR</span>' : '<span class="status-pill gray">NON-DUPR</span>'}</td><td><div class="table-actions">${canEdit ? `<button class="btn btn-sm" data-match-edit="${escapeHTML(match.key)}" title="${escapeHTML(editTitle)}">Edit</button>` : '<button class="btn btn-sm" type="button" disabled title="Only matches with a recorded DUPR score can be edited">Edit</button>'}<button class="btn btn-sm btn-danger" type="button" title="Delete match" data-match-delete="${escapeHTML(match.key)}">${icon('trash')} Delete</button></div></td></tr>`;
  }).join('')}</tbody></table></div>`;
}
function filteredMatchRecords() {
  const selectedSessionId = currentRankingSessionId();
  const matchType = state.filters.matchType || 'all';
  return visibleRows([...state.data.matches]).filter(match => {
    const matchesSession = selectedSessionId === 'all' || String(match.sessionId || '') === selectedSessionId;
    const matchesType = matchType === 'all' || (matchType === 'dupr' ? match.duprMatch === true : match.duprMatch !== true);
    return matchesSession && matchesType;
  });
}
function updateFilteredMatchRecordsMetric() {
  if (state.page !== 'matches') return;
  const metric = $('#pageContent [data-count-key="metric:matches:recorded-matches"]');
  if (!metric) return;

  const target = filteredMatchRecords().length;
  const previousFrame = dashboardCountFrames.get(metric);
  if (previousFrame) cancelAnimationFrame(previousFrame);
  const currentValue = Number(String(metric.textContent || '').replace(/,/g, '').trim());
  const start = Number.isFinite(currentValue) ? currentValue : 0;
  metric.dataset.countTarget = String(target);
  metric.textContent = String(Math.round(start));

  if (start === target) {
    metric.textContent = String(target);
    dashboardCountFrames.delete(metric);
    return;
  }

  let startedAt = 0;
  const tick = timestamp => {
    if (!metric.isConnected) {
      dashboardCountFrames.delete(metric);
      return;
    }
    if (!startedAt) startedAt = timestamp;
    const progress = Math.min(1, (timestamp - startedAt) / 760);
    const eased = 1 - Math.pow(1 - progress, 3);
    metric.textContent = String(Math.round(start + (target - start) * eased));
    if (progress < 1) {
      dashboardCountFrames.set(metric, requestAnimationFrame(tick));
    } else {
      metric.textContent = String(target);
      dashboardCountFrames.delete(metric);
    }
  };
  dashboardCountFrames.set(metric, requestAnimationFrame(tick));
}
function renderMatches() {
  const matches = filteredMatchRecords();
  const matchType = state.filters.matchType || 'all';
  const playersInMatches = new Set(state.data.matches.flatMap(match => [...match.teamANames, ...match.teamBNames].map(normalizeName))).size;
  const sessionsById = new Map(state.data.sessions.map(session => [String(session.id), session]));
  const duprMatchesCount = state.data.matches.filter(match => matchIsDupr(match, sessionsById.get(String(match.sessionId || '')))).length;
  const nonDuprMatchesCount = state.data.matches.length - duprMatchesCount;
  const matchPageActions = `${menuActionVisible('matchesExportDuprCsv') ? `<button type="button" class="btn" data-action="export-dupr">${icon('download')} Export DUPR CSV</button>` : ''}<a class="btn btn-primary" href="/queueing" target="_blank" rel="noopener">${icon('plus')} Record in Queue</a>`;
  return `<div class="page-stack match-records-page">${pageHeading('HUSAY DINKERS / MATCH HISTORY', 'Match Records', 'Results recorded from Court Queueing, including scored and win/loss matches.', matchPageActions)}
    <div class="metric-grid"><div class="metric-tile"><span>Match records</span>${metricCount('matches', 'recorded-matches', matches.length)}</div><div class="metric-tile"><span>Players involved</span>${metricCount('matches', 'players-involved', playersInMatches)}</div><div class="metric-tile"><span>DUPR matches</span>${metricCount('matches', 'dupr-matches', duprMatchesCount)}</div><div class="metric-tile"><span>Non DUPR matches</span>${metricCount('matches', 'non-dupr-matches', nonDuprMatchesCount)}</div></div>
    <section class="panel panel-pad"><div class="panel-heading filter-panel-heading">${panelTitle('All Match Records', 'trophy')}<div class="toolbar">${rankingSessionFilterMarkup(currentRankingSessionId())}<div class="match-type-filter" data-active="${escapeHTML(matchType)}" role="group" aria-label="Filter match records by type"><button class="match-type-option" type="button" data-match-type-filter="all" aria-pressed="${matchType === 'all'}">ALL</button><button class="match-type-option" type="button" data-match-type-filter="dupr" aria-pressed="${matchType === 'dupr'}">DUPR</button><button class="match-type-option" type="button" data-match-type-filter="non-dupr" aria-pressed="${matchType === 'non-dupr'}">NON-DUPR</button></div></div></div><div id="matchRecordsTableWrap">${matchesTable(matches)}</div></section>
    <p class="page-note">Match creation and player lineups remain in the original Queueing page, which updates this history automatically.</p></div>`;
}
function rankingDurationSeconds(match) {
  const rawValue = match?.raw?.duration ?? match?.duration ?? '';
  const raw = String(rawValue ?? '').trim();
  let seconds = NaN;
  let matchParts = raw.match(/^(\d+):(\d{1,2}):(\d{1,2})$/);
  if (matchParts) seconds = Number(matchParts[1]) * 3600 + Number(matchParts[2]) * 60 + Number(matchParts[3]);
  if (!Number.isFinite(seconds)) {
    matchParts = raw.match(/^(\d+):(\d{1,2})$/);
    if (matchParts) seconds = Number(matchParts[1]) * 60 + Number(matchParts[2]);
  }
  if (!Number.isFinite(seconds) && /^\d+(?:\.\d+)?$/.test(raw)) seconds = Number(raw);
  if (!Number.isFinite(seconds)) {
    const hours = raw.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)/i);
    const minutes = raw.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes?)/i);
    const remaining = raw.match(/(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)/i);
    if (hours || minutes || remaining) seconds = (Number(hours?.[1]) || 0) * 3600 + (Number(minutes?.[1]) || 0) * 60 + (Number(remaining?.[1]) || 0);
  }
  // Some legacy match records stored a placeholder such as 00:00 even though
  // their start/end timestamps are valid. Prefer the real elapsed timestamps
  // whenever the parsed duration is missing or zero.
  if (!Number.isFinite(seconds) || seconds <= 0) {
    const start = dateObj(match?.raw?.startedAt ?? match?.startedAt);
    const end = dateObj(match?.raw?.endedAt ?? match?.endedAt);
    if (start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      const timestampDuration = Math.floor((end.getTime() - start.getTime()) / 1000);
      if (timestampDuration > 0) seconds = timestampDuration;
    }
  }
  return Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
}
function rankingDurationLabel(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!total) return '—';
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  if (hours) return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
  if (minutes) return `${minutes}m`;
  return `${remainder}s`;
}
function rankingCheckInLabel(value) {
  if (value === null || value === undefined || value === '') return '—';
  const text = String(value).trim();
  if (!text) return '—';
  if (/^\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?$/i.test(text)) return sessionClockLabel(text);
  let date;
  if (typeof value === 'number' || /^\d{10,13}$/.test(text)) {
    const numeric = Number(value);
    date = new Date(numeric < 100000000000 ? numeric * 1000 : numeric);
  } else {
    // Safari on iPad can be stricter about legacy date strings. Normalize the
    // common space-separated ISO form before parsing while preserving offsets.
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(text) ? text.replace(' ', 'T') : text;
    date = new Date(normalized);
  }
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', hour12: true }).format(date)
    : '—';
}
function rankingMatchContainsPlayer(player, match, queueIdsBySession = null) {
  const nameKeys = new Set([player?.name, ...(Array.isArray(player?.nameAliases) ? player.nameAliases : [])]
    .map(normalizeName).filter(Boolean));
  const playerPpmIds = new Set([
    player?.ppmId,
    player?.registeredPlayerId
  ].map(value => String(value ?? '').trim().toUpperCase()).filter(value => /^PPM-\d{4,}$/.test(value)));
  const playerDuprIds = new Set([player?.duprId, player?.duprID, player?.dupr_id]
    .map(normalizeDuprId).filter(Boolean));
  const playerCloudIds = new Set([
    player?.cloudId,
    player?.registeredCloudId,
    player?.registrationCloudId,
    player?.id
  ].map(value => String(value ?? '').trim()).filter(Boolean));

  const raw = match?.raw || {};
  const snapshots = [...asArray(raw.team1Players), ...asArray(raw.team2Players)];
  const teamNames = [...asArray(match?.teamANames), ...asArray(match?.teamBNames)];

  // PPM ID is the permanent registered-player identity. Prefer it over names,
  // nicknames, queue-local IDs, or DUPR values when a historical snapshot has it.
  const snapshotPpmIds = snapshots.map(snapshot => String(snapshot?.ppmId || snapshot?.registeredPlayerId || '').trim().toUpperCase()).filter(Boolean);
  if (snapshotPpmIds.some(id => playerPpmIds.has(id))) return true;

  const snapshotMatchesPlayer = snapshot => {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const snapshotPpmId = String(snapshot.ppmId || snapshot.registeredPlayerId || '').trim().toUpperCase();
    if (snapshotPpmId) return playerPpmIds.has(snapshotPpmId);

    const snapshotCloudIds = [
      snapshot.registeredCloudId,
      snapshot.registrationCloudId,
      snapshot.cloudId,
      snapshot.playerId
    ].map(value => String(value ?? '').trim()).filter(Boolean);
    if (snapshotCloudIds.some(id => playerCloudIds.has(id))) return true;

    const snapshotDuprIds = [snapshot.duprId, snapshot.duprID, snapshot.dupr_id, snapshot.dupr]
      .map(normalizeDuprId).filter(Boolean);
    if (snapshotDuprIds.length) {
      const snapshotGender = normalizeName(snapshot.gender || snapshot.sex);
      const playerGender = normalizeName(player?.gender || player?.sex);
      const genderConflicts = snapshotGender && playerGender && snapshotGender !== playerGender;
      if (!genderConflicts && playerDuprIds.size) {
        // A populated DUPR ID is authoritative when it agrees with gender.
        // Do not fall through to a same-name player with another DUPR ID.
        return snapshotDuprIds.some(id => playerDuprIds.has(id));
      }
      // If the snapshot DUPR value contradicts gender (or this profile has no
      // DUPR value), allow a unique exact historical name to resolve it.
    }

    const snapshotName = normalizeName(snapshot.name);
    return !!snapshotName && nameKeys.has(snapshotName);
  };
  if (snapshots.some(snapshotMatchesPlayer)) return true;
  // Team-name fallback is reserved for legacy logs without player snapshots.
  if (!snapshots.length && teamNames.some(name => nameKeys.has(normalizeName(name)))) return true;

  // Legacy queue matches often store only queue-local IDs in team1Ids /
  // team2Ids. The archived session roster is the authoritative crosswalk from
  // those queue IDs to the registered player, so resolve within this exact
  // session (never globally, where queue-local IDs can be reused).
  const sessionId = String(match?.sessionId || '').trim();
  if (!sessionId) return false;

  const matchQueueIds = new Set([
    ...asArray(match?.teamA),
    ...asArray(match?.teamB),
    ...asArray(raw.team1Ids),
    ...asArray(raw.team2Ids)
  ].map(value => String(value ?? '').trim()).filter(Boolean));
  if (!matchQueueIds.size) return false;

  // Build the player-to-queue-ID crosswalk only once per session while a
  // player's total duration is being calculated across many match records.
  let attendeeQueueIds = queueIdsBySession?.get(sessionId);
  if (!attendeeQueueIds) {
    attendeeQueueIds = new Set();
    const session = asArray(state.data?.sessions).find(item => String(item?.id || '') === sessionId);
    for (const attendee of asArray(session?.attendees)) {
      const attendeeCloudIds = [
        attendee?.registeredCloudId,
        attendee?.registrationCloudId,
        attendee?.cloudId,
        attendee?.playerId
      ].map(value => String(value ?? '').trim()).filter(Boolean);
      const attendeePpmId = String(attendee?.ppmId || attendee?.registeredPlayerId || '').trim().toUpperCase();
      const attendeeDuprIds = [attendee?.duprId, attendee?.duprID, attendee?.dupr_id]
        .map(normalizeDuprId).filter(Boolean);
      const attendeeNames = [attendee?.name, attendee?.playerName, attendee?.displayName]
        .map(normalizeName).filter(Boolean);

      const attendeeGender = normalizeName(attendee?.gender || attendee?.sex);
      const playerGender = normalizeName(player?.gender || player?.sex);
      const attendeeGenderConflicts = attendeeGender && playerGender && attendeeGender !== playerGender;
      let attendeeDuprMatches = attendeeDuprIds.some(id => playerDuprIds.has(id));
      if (attendeeDuprIds.length && playerDuprIds.size && !attendeeGenderConflicts && !attendeeDuprMatches) {
        attendeeDuprMatches = false;
      }
      let belongsToPlayer = attendeePpmId && playerPpmIds.size
        ? playerPpmIds.has(attendeePpmId)
        : attendeeCloudIds.some(id => playerCloudIds.has(id))
          || (!attendeeGenderConflicts && attendeeDuprMatches)
          || ((!attendeeDuprIds.length || attendeeGenderConflicts || !playerDuprIds.size) && attendeeNames.some(name => nameKeys.has(name)));

      // Imported DUPR profiles may have a full current name (e.g. "Angie
      // Espida") while older Queueing logs only saved the player's short
      // registered name ("Angie"). Resolve that old queue identity through
      // the nickname only when category and gender agree and the nickname
      // identifies exactly one registered profile in that category/gender.
      // This avoids assigning another player's matches when nicknames collide.
      if (!belongsToPlayer) {
        const nicknameKey = normalizeName(player?.nickname);
        const attendeeNameKey = attendeeNames[0] || '';
        const playerCategoryKey = categoryCode(player?.category);
        const playerGenderKey = normalizeName(player?.gender);
        if (nicknameKey && attendeeNameKey === nicknameKey && playerCategoryKey && playerGenderKey) {
          const nicknameCandidates = asArray(state.data?.players).filter(candidate =>
            normalizeName(candidate?.nickname) === nicknameKey
            && categoryCode(candidate?.category) === playerCategoryKey
            && normalizeName(candidate?.gender) === playerGenderKey
          );
          const candidateIdentityKeys = new Set(nicknameCandidates.map(candidate =>
            normalizeDuprId(candidate?.duprId || candidate?.duprID || candidate?.dupr_id)
            || String(candidate?.cloudId || candidate?.registeredCloudId || candidate?.id || normalizeName(candidate?.name))
          ));
          belongsToPlayer = candidateIdentityKeys.size === 1
            && nicknameCandidates.some(candidate =>
              normalizeDuprId(candidate?.duprId || candidate?.duprID || candidate?.dupr_id) === [...playerDuprIds][0]
              || String(candidate?.cloudId || candidate?.registeredCloudId || candidate?.id || '') === String(player?.cloudId || player?.registeredCloudId || player?.registrationCloudId || player?.id || '')
              || normalizeName(candidate?.name) === normalizeName(player?.name)
            );
        }
      }
      if (!belongsToPlayer) continue;

      [attendee?.id, attendee?._attendanceKey].forEach(value => {
        const id = String(value ?? '').trim();
        if (!id) return;
        attendeeQueueIds.add(id);
        if (id.startsWith('id:')) attendeeQueueIds.add(id.slice(3));
      });
    }
    if (queueIdsBySession instanceof Map) queueIdsBySession.set(sessionId, attendeeQueueIds);
  }

  return [...attendeeQueueIds].some(id => matchQueueIds.has(id));
}
function rankingSessionPlayerMetricsLegacy(player, session = null) {
  const nameKeys = new Set([player?.name, ...(Array.isArray(player?.nameAliases) ? player.nameAliases : [])].map(normalizeName).filter(Boolean));
  const sessionId = session ? String(session.id) : 'all';
  const queueIdsBySession = new Map();
  const playedMatches = asArray(state.data?.matches).filter(match => {
    if (sessionId !== 'all' && String(match?.sessionId || '') !== sessionId) return false;
    return rankingMatchContainsPlayer(player, match, queueIdsBySession);
  });
  const gameDurationSeconds = playedMatches.reduce((total, match) => total + rankingDurationSeconds(match), 0);
  let checkInValue = null;
  if (session) {
    const profileIds = new Set([player?.cloudId, player?.registeredCloudId, player?.registrationCloudId, player?.id]
      .map(value => String(value ?? '').trim()).filter(Boolean));
    const playerPpmId = String(player?.ppmId || player?.registeredPlayerId || '').trim().toUpperCase();
    const playerDuprId = String(player?.duprId || player?.duprID || player?.dupr_id || '').trim().toUpperCase();
    const attendee = asArray(session.attendees).find(person => {
      const attendeeIds = [person?.registeredCloudId, person?.registrationCloudId, person?.playerId, person?.cloudId]
        .map(value => String(value ?? '').trim()).filter(Boolean);
      const attendeePpmId = String(person?.ppmId || person?.registeredPlayerId || '').trim().toUpperCase();
      const attendeeDuprId = String(person?.duprId || person?.duprID || person?.dupr_id || '').trim().toUpperCase();
      if (attendeePpmId && playerPpmId) return attendeePpmId === playerPpmId;
      if (attendeeIds.some(id => profileIds.has(id))) return true;
      const attendeeGender = normalizeName(person?.gender || person?.sex);
      const playerGender = normalizeName(player?.gender || player?.sex);
      const genderConflicts = attendeeGender && playerGender && attendeeGender !== playerGender;
      if (playerDuprId && attendeeDuprId && !genderConflicts) return playerDuprId === attendeeDuprId;
      return nameKeys.has(normalizeName(person?.name || person?.playerName || person?.displayName));
    });
    checkInValue = attendanceCheckInValue(attendee);
  }
  return {
    gameDurationSeconds,
    gameDurationLabel: rankingDurationLabel(gameDurationSeconds),
    checkInTimeLabel: session ? rankingCheckInLabel(checkInValue) : '',
    showCheckInTime: !!session
  };
}
function rankingGenderIcon(player) {
  const gender = String(player?.gender || '').trim().toLowerCase();
  if (gender === 'female' || gender === 'f') {
    return '<svg class="ranking-gender-icon gender-female" viewBox="0 0 24 24" role="img" aria-label="Female" title="Female"><circle cx="11" cy="8.5" r="5.5"></circle><path d="M11 14v7m-3.5-3.5h7"></path></svg>';
  }
  if (gender === 'male' || gender === 'm') {
    return '<svg class="ranking-gender-icon gender-male" viewBox="0 0 24 24" role="img" aria-label="Male" title="Male"><circle cx="9" cy="15" r="5.5"></circle><path d="m13 11 7-7m-5 0h5v5"></path></svg>';
  }
  return '';
}
function rankingColumnVisibility() {
  const visibility = { ...DEFAULT_RANKING_COLUMN_VISIBILITY, ...(state.filters?.rankingColumns || {}) };
  // Check-in Time is meaningful only for one selected session. Keep the
  // organizer's preference in state so it can return when a specific session
  // is selected again, but never show this column in the All Sessions view.
  if (currentRankingSessionId() === 'all') visibility.checkInTime = false;
  return visibility;
}
function visibleRankingColumnDefinitions() {
  const visibility = rankingColumnVisibility();
  return RANKING_COLUMN_DEFINITIONS.filter(column => visibility[column.key]);
}
function rankingTableColumnCount() {
  return 2 + visibleRankingColumnDefinitions().length;
}
function rankingColumnFilterMarkup() {
  const visibility = rankingColumnVisibility();
  const checkInTimeUnavailable = currentRankingSessionId() === 'all';
  const options = RANKING_COLUMN_DEFINITIONS.map(column => {
    const disabled = column.key === 'checkInTime' && checkInTimeUnavailable;
    const disabledAttributes = disabled ? 'disabled aria-disabled="true" title="Select one session to enable Check-in Time"' : '';
    return `
    <label class="ranking-column-filter-option${disabled ? ' is-disabled' : ''}"${disabled ? ' title="Select one session to enable Check-in Time"' : ''}>
      <input type="checkbox" data-ranking-column-toggle="${column.key}" ${visibility[column.key] ? 'checked' : ''} ${disabledAttributes}>
      <span>${escapeHTML(column.label)}</span>
    </label>`;
  }).join('');
  return `<details class="ranking-column-filter">
    <summary aria-label="Show or hide Player Ranking table columns">${icon('filter')}<span>Filter</span>${icon('chevron-down', 'ranking-column-filter-chevron')}</summary>
    <div class="ranking-column-filter-menu" aria-label="Player Ranking columns">${options}</div>
  </details>`;
}
function rankingTableStructureMarkup() {
  const visibility = rankingColumnVisibility();
  const visibleColumns = RANKING_COLUMN_DEFINITIONS.filter(column => visibility[column.key]);
  const columns = [
    { key: 'rank', header: 'Rank' },
    { key: 'player', header: 'Player' },
    ...RANKING_COLUMN_DEFINITIONS
  ];
  const optionalCount = visibleColumns.length;
  const rankWidth = 6;
  const playerWidth = optionalCount
    ? Math.max(21, Math.min(30, 30 - Math.max(0, optionalCount - 2) * 1.4))
    : 94;
  const optionalWidth = 100 - rankWidth - playerWidth;
  const totalOptionalWeight = visibleColumns.reduce((sum, column) => sum + (Number(column.widthWeight) || 1), 0);
  const visibleWidthByKey = new Map(visibleColumns.map(column => [
    column.key,
    totalOptionalWeight ? optionalWidth * (Number(column.widthWeight) || 1) / totalOptionalWeight : 0
  ]));
  const widthByKey = { rank: rankWidth, player: playerWidth };
  for (const column of RANKING_COLUMN_DEFINITIONS) widthByKey[column.key] = visibleWidthByKey.get(column.key) || 0;
  const colgroup = `<colgroup>${columns.map(column => {
    const visible = column.key === 'rank' || column.key === 'player' || visibility[column.key];
    return `<col data-ranking-col="${column.key}"${visible ? '' : ' hidden'} style="width:${Number(widthByKey[column.key] || 0).toFixed(3)}% !important">`;
  }).join('')}</colgroup>`;
  const headers = `<thead><tr>${columns.map(column => {
    const visible = column.key === 'rank' || column.key === 'player' || visibility[column.key];
    return `<th scope="col"${column.key === 'winRate' ? ' class="ranking-win-rate-heading"' : ''} data-ranking-col="${column.key}"${visible ? '' : ' hidden'}>${escapeHTML(column.header)}</th>`;
  }).join('')}</tr></thead>`;
  return { colgroup, headers, columnCount: 2 + optionalCount, hasCheckInColumn: !!visibility.checkInTime };
}
function updateRankingTableColumnLayout() {
  const table = $('.data-table.rankings-table');
  if (!table) return;
  const layout = rankingTableStructureMarkup();
  const colgroup = $('colgroup', table);
  const thead = $('thead', table);
  if (colgroup) colgroup.outerHTML = layout.colgroup;
  if (thead) thead.outerHTML = layout.headers;
  // Keep existing row/cell nodes alive. Column checklist changes only flip
  // the hidden state of the relevant cells; no ranking rows are reconstructed.
  const visibility = rankingColumnVisibility();
  $$('tbody td[data-ranking-column]', table).forEach(cell => {
    cell.hidden = visibility[cell.dataset.rankingColumn] !== true;
  });
  table.classList.toggle('has-checkin-column', layout.hasCheckInColumn);
  table.style.setProperty('--ranking-column-count', String(layout.columnCount));
  table.style.setProperty('--ranking-column-min-width', '100%');
  $('#rankingTableWrap')?.setAttribute('aria-busy', 'false');
}
function rankingOptionalCellMarkup(column, player, stats, rate, visibility) {
  const hidden = visibility[column.key] ? '' : ' hidden';
  switch (column.key) {
    case 'category': {
      const category = categoryName(player.category);
      const categoryClass = `category-${categoryCode(player.category).toLowerCase()}`;
      return `<td data-ranking-column="category"${hidden}><span class="player-category-badge ${escapeHTML(categoryClass)}">${escapeHTML(category.toUpperCase())}</span></td>`;
    }
    case 'duprId':
      return `<td class="ranking-dupr-cell" data-ranking-column="duprId"${hidden}><strong>${escapeHTML(player.duprId || '-')}</strong></td>`;
    case 'gameDuration':
      return `<td class="ranking-duration-cell" data-ranking-column="gameDuration"${hidden}>${escapeHTML(player.gameDurationLabel || '—')}</td>`;
    case 'checkInTime':
      return `<td class="ranking-checkin-cell" data-ranking-column="checkInTime"${hidden}${!player.showCheckInTime ? ' title="Select a session to view its check-in time"' : ''}>${escapeHTML(player.checkInTimeLabel || '—')}</td>`;
    case 'wins':
      return `<td class="ranking-stat-cell" data-ranking-column="wins"${hidden}><strong>${stats.wins}</strong></td>`;
    case 'losses':
      return `<td class="ranking-stat-cell" data-ranking-column="losses"${hidden}>${stats.losses}</td>`;
    case 'matches':
      return `<td class="ranking-stat-cell" data-ranking-column="matches"${hidden}>${stats.matches}</td>`;
    case 'winRate':
      return `<td class="ranking-stat-cell ranking-win-rate-cell" data-ranking-column="winRate"${hidden}>${rate}</td>`;
    default:
      return '';
  }
}
function rankingRowMarkup(player, index, visibility = rankingColumnVisibility()) {
  const stats = player.rankingStats || playerStats(player);
  const rate = stats.matches ? `${Math.round(stats.wins / stats.matches * 100)}%` : '—';
  const rankNumber = Number(player.rankingPosition) || index + 1;
  const rank = ['🥇', '🥈', '🥉'][rankNumber - 1] || `#${rankNumber}`;
  const rankLabel = `Rank ${rankNumber}`;
  const playerName = player.name || 'Unnamed Player';
  const genderIcon = rankingGenderIcon(player);
  const nicknameMarkup = player.nickname ? `<span class="ranking-player-nickname">(${escapeHTML(player.nickname)})</span>` : '';
  const ppmIdMarkup = player.ppmId ? `<small class="ranking-player-id">${escapeHTML(player.ppmId)}</small>` : '';
  const optionalCells = RANKING_COLUMN_DEFINITIONS
    .map(column => rankingOptionalCellMarkup(column, player, stats, rate, visibility)).join('');
  return `<tr data-ranking-row data-ranking-category="${escapeHTML(player.category || '')}"><td class="ranking-rank-cell"><span class="ranking-rank-mark" aria-label="${rankLabel}">${rank}</span></td><td class="primary-cell ranking-player-cell"><span class="ranking-player-name"><span class="ranking-player-line"><span class="ranking-player-full-name">${escapeHTML(playerName)}</span>${nicknameMarkup}${genderIcon}</span>${ppmIdMarkup}</span></td>${optionalCells}</tr>`;
}
function scheduleDashboardRankings() {
  const token = ++state.dashboardRankingToken;
  scheduleAfterPaint(() => {
    const target = $('#dashboardTopRankings');
    if (state.page !== 'dashboard' || token !== state.dashboardRankingToken || !target?.isConnected) return;
    const top = topRankedPlayers(20);
    const markup = top.length ? top.map((player, index) => {
      const stats = playerStats(player);
      const podiumClass = ['podium-rank-gold', 'podium-rank-silver', 'podium-rank-bronze'][index] || '';
      const avatarClass = podiumClass ? `player-avatar ${podiumClass}` : 'player-avatar';
      const rankLabel = ['🥇', '🥈', '🥉'][index] || String(index + 1);
      return `<div class="ranking-row"><span class="rank-index ${index < 3 ? 'top' : ''}" aria-label="Rank ${index + 1}">${rankLabel}</span><span class="${avatarClass}"><span class="podium-avatar-initials">${initials(player.name)}</span></span><span class="ranking-name">${escapeHTML(player.name)}</span><span class="ranking-rating">${stats.wins}W - ${stats.losses}L (${stats.matches} <span class="ranking-match-label-long">Matches</span><span class="ranking-match-label-short">Match</span>)</span></div>`;
    }).join('') : emptyState('No player records yet', 'Players registered through the existing queueing system will appear here.');

    // Live queue updates can arrive every few seconds. Do not rebuild an
    // unchanged leaderboard: replacing rows would reset scroll and shift the panel.
    if (target.innerHTML === markup) return;

    const previousScrollTop = target.scrollTop;
    target.innerHTML = markup;
    target.scrollTop = Math.min(previousScrollTop, Math.max(0, target.scrollHeight - target.clientHeight));
  });
}
function currentRankingSessionId() {
  const selected = String(state.filters.rankingSession || 'all');
  if (selected !== 'all' && !(state.data?.sessions || []).some(session => String(session.id) === selected)) {
    state.filters.rankingSession = 'all';
    return 'all';
  }
  return selected;
}
function rankingSessionType(session) {
  // The session filter must reflect the Open Play Session record itself.
  // Its explicit type marker is canonical and repairs older imports where a
  // missing CSV field was incorrectly saved as duprMatch:false.
  const marker = sessionTypeMarker(session);
  if (marker) return marker;
  const duprFlag = explicitSessionDuprFlag(session);
  return duprFlag === true ? 'DUPR' : 'NON-DUPR';
}
function rankingSessionTitle(session) {
  return String(session?.title || session?.sessionName || 'Open Play Session')
    .replace(/^\((?:NON[\s-]+)?DUPR\s+MATCH\)\s*/i, '').trim() || 'Open Play Session';
}
function rankingSessionFilterMarkup(selectedSessionId = currentRankingSessionId(), highlightAllSessions = false, isRankingPage = false) {
  const sessionOptions = sortedSessions().map(session => {
    const sessionType = rankingSessionType(session);
    const optionLabel = `(${sessionType}) ${rankingSessionTitle(session)} — ${sessionDateLabel(session)} · ${sessionStatus(session)}`;
    return `<option value="${escapeHTML(session.id)}" ${selectedSessionId === String(session.id) ? 'selected' : ''}>${escapeHTML(optionLabel)}</option>`;
  }).join('');
  return `<select class="select-control ranking-session-filter${isRankingPage ? ' ranking-page-session-filter' : ''}${highlightAllSessions ? ' session-history-filter' : ''}" id="rankingSessionFilter"><option value="all" ${selectedSessionId === 'all' ? 'selected' : ''}>All Sessions</option>${sessionOptions}</select>`;
}
function getRankingPlayersForCurrentView() {
  const cache = buildRankingPerformanceCache();
  const selectedSessionId = currentRankingSessionId();
  if (selectedSessionId === 'all') {
    return getOverallRankedPlayers().map((player, index) => ({
      ...player,
      rankingPosition: index + 1,
      ...rankingMetricsFromCache(player, null, cache)
    }));
  }
  const session = cache.sessionsById.get(selectedSessionId);
  if (!session) return [];
  return getCachedSessionRanking(session).map((entry, index) => {
    const profile = cache.canonicalProfileByName.get(normalizeName(entry.name)) || {};
    const nameKeys = [entry.name, ...(Array.isArray(profile.nameAliases) ? profile.nameAliases : [])].map(normalizeName);
    const attendee = asArray(session.attendees).find(person => nameKeys.includes(normalizeName(person?.name || person?.playerName || person?.displayName)));
    const rankingPlayer = {
      ...profile,
      name: profile.name || entry.name,
      nickname: profile.nickname || entry.nickname || attendee?.nickname || '',
      gender: profile.gender || entry.gender || attendee?.gender || '',
      category: profile.category && profile.category !== 'Unspecified' ? profile.category : (entry.category || attendee?.category || 'Unspecified'),
      duprId: profile.duprId || entry.duprId || attendee?.duprId || '',
      cloudId: profile.cloudId || profile.id || attendee?.registeredCloudId || attendee?.cloudId || '',
      registeredCloudId: profile.registeredCloudId || profile.cloudId || profile.id || attendee?.registeredCloudId || '',
      ppmId: profile.ppmId || attendee?.ppmId || '',
      rankingPosition: index + 1,
      rankingStats: { wins: entry.wins, losses: entry.losses, matches: entry.matches, attendance: attendee ? 1 : 0 }
    };
    return { ...rankingPlayer, ...rankingMetricsFromCache(rankingPlayer, session, cache) };
  });
}
function applyRankingRowFilters() {
  const rows = $$('#rankingTableBody tr[data-ranking-row]');
  const basePlayers = Array.isArray(state.rankingBasePlayers) ? state.rankingBasePlayers : [];
  const searchText = Array.isArray(state.rankingSearchText) ? state.rankingSearchText : [];
  const category = String(state.filters.rankingCategory || 'all');
  const query = String(state.query || '').toLocaleLowerCase();
  const visiblePlayers = [];
  rows.forEach((row, index) => {
    const player = basePlayers[index];
    if (!player) { row.hidden = false; return; }
    const categoryMatches = category === 'all' || String(player.category || '') === category;
    const queryMatches = !query || String(searchText[index] || '').includes(query);
    const visible = categoryMatches && queryMatches;
    row.hidden = !visible;
    if (visible) visiblePlayers.push(player);
  });
  state.rankingRenderPlayers = visiblePlayers;
  const count = $('#rankingPlayerCount');
  if (count) {
    count.dataset.countTarget = String(visiblePlayers.length);
    count.textContent = String(visiblePlayers.length);
  }
  $('#rankingsTableWrap')?.setAttribute('aria-busy', 'false');
}
function scheduleRankingsPage() {
  const players = getRankingPlayersForCurrentView();
  state.rankingBasePlayers = players;
  state.rankingRenderPlayers = players;
  state.rankingSearchText = players.map(player => JSON.stringify(player).toLocaleLowerCase());

  const table = $('.data-table.rankings-table');
  const currentBody = $('#rankingTableBody', table || document);
  if (!currentBody) return;
  const nextBody = document.createElement('tbody');
  nextBody.id = 'rankingTableBody';
  const visibility = rankingColumnVisibility();
  nextBody.innerHTML = players.length
    ? players.map((player, index) => rankingRowMarkup(player, index, visibility)).join('')
    : `<tr><td colspan="${rankingTableColumnCount()}" class="ranking-empty">No ranking data yet. Rankings will appear when players have saved match results.</td></tr>`;
  currentBody.replaceWith(nextBody);
  updateRankingTableColumnLayout();
  applyRankingRowFilters();
}
function rankingPageActionsMarkup(selectedSessionId = currentRankingSessionId()) {
  const rankingExportAction = menuActionVisible('rankingsExport')
    ? `<button class="btn" type="button" data-action="export-rankings">${icon('download')} Export</button>`
    : '';
  const rankingImageAction = selectedSessionId !== 'all'
    ? `<button class="btn ranking-download-image" type="button" data-action="download-ranking-image" title="Download the selected session's top 10 ranking positions as an image">${icon('download')} Download Image</button>`
    : '';
  return rankingExportAction || rankingImageAction
    ? `<div class="ranking-header-actions">${rankingExportAction}${rankingImageAction}</div>`
    : '';
}
function refreshRankingSessionView() {
  if (state.page !== 'rankings') return;
  const selectedSessionId = currentRankingSessionId();
  const filter = $('.ranking-column-filter');
  if (filter) filter.outerHTML = rankingColumnFilterMarkup();
  const headingActions = $('.page-heading .heading-actions');
  if (headingActions) headingActions.innerHTML = rankingPageActionsMarkup(selectedSessionId);
  scheduleRankingsPage();
}
function renderRankings() {
  state.rankingRenderPlayers = [];
  const selectedSessionId = currentRankingSessionId();
  const rankingPageActions = rankingPageActionsMarkup(selectedSessionId);
  const rankingLayout = rankingTableStructureMarkup();
  const rankingTableClasses = `data-table rankings-table${rankingLayout.hasCheckInColumn ? ' has-checkin-column' : ''}`;
  return `<div class="page-stack">${pageHeading('HUSAY DINKERS / LEADERBOARD', 'Player Rankings', 'Rank players using their wins, losses, total matches and win rate from the existing system.', rankingPageActions)}
    <div class="metric-grid"><div class="metric-tile"><span>Players ranked</span>${metricCount('rankings', 'players-ranked', getUniqueRankablePlayers().filter(player => !player.historicalOnly).length, 'rankingPlayerCount')}</div><div class="metric-tile"><span>Matches recorded</span>${metricCount('rankings', 'matches-recorded', state.data.matches.length)}</div><div class="metric-tile"><span>Attendance entries</span>${metricCount('rankings', 'attendance-entries', countAttendanceEntries())}</div><div class="metric-tile"><span>DUPR IDs recorded</span>${metricCount('rankings', 'dupr-ids-recorded', getUniqueRankablePlayers().filter(player => player.duprId).length)}</div></div>
    <section class="panel panel-pad ranking-leaderboard-panel"><div class="panel-heading filter-panel-heading">${panelTitle('Community Leaderboard', 'trophy')}<div class="toolbar rankings-toolbar">${rankingSessionFilterMarkup(selectedSessionId, false, true)}<select class="select-control ranking-category-filter" id="rankingCategoryFilter"><option value="all">All categories</option>${['Beginner','Novice','Intermediate','Advanced','Expert'].map(cat => `<option value="${cat}" ${state.filters.rankingCategory === cat ? 'selected' : ''}>${cat}</option>`).join('')}</select>${rankingColumnFilterMarkup()}</div></div><div class="table-wrap rankings-table-wrap" id="rankingsTableWrap" aria-busy="true"><table class="${rankingTableClasses}" style="--ranking-column-count:${rankingLayout.columnCount};--ranking-column-min-width:100%">${rankingLayout.colgroup}${rankingLayout.headers}<tbody id="rankingTableBody"><tr><td colspan="${rankingLayout.columnCount}" class="ranking-loading-row">${rankingLoadingMarkup("ranking-loading-table")}</td></tr></tbody></table></div></section>
    <p class="page-note">DUPR ID is shown as an identifier only. This dashboard does not treat a DUPR ID as a numeric DUPR rating.</p></div>`;
}
function renderCourts() {
  const session = getLiveSession();
  const courts = state.data.courts;
  const registeredCourts = asArray(state.data.registeredCourts);
  const registeredCourtCards = registeredCourts.length ? `<div class="registered-court-grid">${registeredCourts.map(court => {
    const courtActions = `${menuActionVisible('courtsEdit') ? `<button type="button" class="registered-court-edit" data-action="edit-registered-court" data-court-id="${escapeHTML(court.id)}">${icon('edit')} Edit</button>` : ''}${menuActionVisible('courtsDelete') ? `<button type="button" class="registered-court-delete" data-action="delete-registered-court" data-court-id="${escapeHTML(court.id)}">${icon('trash')} Delete</button>` : ''}`;
    return `<article class="registered-court-card"><button type="button" class="registered-court-logo" data-map-focus-court-id="${escapeHTML(court.id)}" aria-label="Focus map on ${escapeHTML(court.name)}" title="Show ${escapeHTML(court.name)} on map">${court.logo ? `<img src="${escapeHTML(court.logo)}" alt="">` : icon('court')}</button><span class="registered-court-copy"><strong>${escapeHTML(court.name)}</strong><small>${escapeHTML(court.location)}</small><small class="registered-court-owner">Registered by ${escapeHTML(court.ownerName)}</small>${courtActions ? `<span class="registered-court-actions">${courtActions}</span>` : ''}</span></article>`;
  }).join('')}</div>` : emptyState('No registered courts yet', 'Registered courts shared by organizers will appear here and on the CourtMap.');
  const courtPageActions = `<div class="court-page-actions">${menuActionVisible('courtsImportCsv') ? `<button type="button" class="btn" data-action="import-courts">${icon('upload')} Import CSV</button>` : ''}${menuActionVisible('courtsExportCsv') ? `<button type="button" class="btn" data-action="export-courts">${icon('download')} Export CSV</button>` : ''}<button type="button" class="btn btn-primary" data-action="register-court">${icon('plus')} Register Court</button><input id="courtCsvImportFile" type="file" accept=".csv,text/csv" hidden></div>`;
  return `<div class="page-stack">${pageHeading('HUSAY DINKERS / VENUES', 'Courts & Locations', 'Current court activity is read directly from the live queueing session.', courtPageActions)}
    <div class="metric-grid"><div class="metric-tile"><span>Total courts</span>${metricCount('courts', 'total-courts', registeredCourts.length)}</div><div class="metric-tile"><span>In play</span>${metricCount('courts', 'in-play', courts.filter(court => court.status === 'Active').length)}</div><div class="metric-tile"><span>Ready / assigned</span>${metricCount('courts', 'ready-assigned', courts.filter(court => court.status === 'Ready').length)}</div><div class="metric-tile"><span>Waiting courts</span>${metricCount('courts', 'waiting-courts', courts.filter(court => court.status === 'Waiting').length)}</div></div>
    <div class="registered-courts-map-layout">
      ${mapCard(session, 'venuesCourtMap')}
      <section class="panel panel-pad registered-courts-panel">${panelTitle('Registered Court List', 'court')}${registeredCourtCards}</section>
    </div>
    <p class="page-note">The Registered Court List and Philippines 3D Court Map are shared with all organizers. Any approved organizer can edit or delete a shared court listing; the original registrant remains credited.</p></div>`;
}
function renderSchedule() {
  const sessions = visibleRows(sortedSessions());
  return `<div class="page-stack">${pageHeading('HUSAY DINKERS / SESSION HISTORY', 'Open Play Schedule', 'A date-ordered view of sessions already created in your queueing system.', `<a class="btn btn-primary" href="/session" target="_blank" rel="noopener">${icon('plus')} Start Open Play</a>`)}<section class="panel panel-pad">${panelTitle('Session Timeline', 'calendar')}<div class="session-list">${sessions.length ? sessions.map(sessionCard).join('') : emptyState('No session history', 'Start your first session from Session Setup.')}</div></section></div>`;
}
function downloadCSV(filename, headers, rows) {
  const csv = [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
function parseCsvRows(text) {
  const source = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"' && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1;
      row.push(field);
      field = '';
      if (row.some(value => String(value).trim() !== '')) rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  if (field !== '' || row.length) {
    row.push(field);
    if (row.some(value => String(value).trim() !== '')) rows.push(row);
  }
  return rows;
}

function serializeCsvText(headers, rows) {
  return '\ufeff' + [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
}
function csvTableObjects(text, tableLabel) {
  const rows = parseCsvRows(text);
  if (rows.length < 1) return [];
  const headers = rows.shift().map(normalizeCsvHeader);
  return rows.map((values, index) => {
    const record = {};
    headers.forEach((header, column) => { if (header) record[header] = String(values[column] ?? '').trim(); });
    record.__rowNumber = index + 2;
    return record;
  });
}
function csvObjectValue(row, ...keys) {
  for (const key of keys) {
    const value = row?.[normalizeCsvHeader(key)];
    if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
  }
  return '';
}
function parseCsvJsonCell(value, label, rowNumber, expectedType = 'object') {
  if (!value) return expectedType === 'array' ? [] : {};
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || (expectedType === 'array' ? !Array.isArray(parsed) : Array.isArray(parsed))) throw new Error('invalid shape');
    return parsed;
  } catch (_) {
    throw new Error(`Row ${rowNumber}: ${label} must contain valid JSON.`);
  }
}
function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc ^= bytes[index];
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function joinByteArrays(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result;
}
function zipDosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time: ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | (Math.floor(date.getSeconds() / 2) & 31),
    date: (((year - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31)
  };
}
function createCsvZipArchive(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;
  const stamp = zipDosDateTime();
  const write16 = (view, offset, value) => view.setUint16(offset, value, true);
  const write32 = (view, offset, value) => view.setUint32(offset, value >>> 0, true);

  for (const file of files) {
    const nameBytes = encoder.encode(String(file.name || '').replace(/\\/g, '/'));
    const data = encoder.encode(String(file.content ?? ''));
    if (!nameBytes.length || nameBytes.length > 65535 || data.length > 0xffffffff) throw new Error('The CSV archive contains an oversized file name or table.');
    const crc = crc32Bytes(data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    write32(localView,0,0x04034b50); write16(localView,4,20); write16(localView,6,0x0800); write16(localView,8,0);
    write16(localView,10,stamp.time); write16(localView,12,stamp.date); write32(localView,14,crc);
    write32(localView,18,data.length); write32(localView,22,data.length); write16(localView,26,nameBytes.length); write16(localView,28,0);
    localHeader.set(nameBytes,30);
    localParts.push(localHeader,data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);
    write32(centralView,0,0x02014b50); write16(centralView,4,20); write16(centralView,6,20); write16(centralView,8,0x0800); write16(centralView,10,0);
    write16(centralView,12,stamp.time); write16(centralView,14,stamp.date); write32(centralView,16,crc);
    write32(centralView,20,data.length); write32(centralView,24,data.length); write16(centralView,28,nameBytes.length); write16(centralView,30,0);
    write16(centralView,32,0); write16(centralView,34,0); write16(centralView,36,0); write32(centralView,38,0); write32(centralView,42,localOffset);
    centralHeader.set(nameBytes,46);
    centralParts.push(centralHeader);
    localOffset += localHeader.length + data.length;
  }

  const centralDirectory = joinByteArrays(centralParts);
  const localData = joinByteArrays(localParts);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView,0,0x06054b50); write16(endView,4,0); write16(endView,6,0);
  write16(endView,8,files.length); write16(endView,10,files.length);
  write32(endView,12,centralDirectory.length); write32(endView,16,localData.length); write16(endView,20,0);
  return joinByteArrays([localData,centralDirectory,end]);
}
async function readCsvZipArchive(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length < 22) throw new Error('The ZIP archive is incomplete or invalid.');
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const read16 = (offset) => view.getUint16(offset,true);
  const read32 = (offset) => view.getUint32(offset,true);
  let endOffset = -1;
  const searchStart = Math.max(0,bytes.length - 65557);
  for (let offset = bytes.length - 22; offset >= searchStart; offset -= 1) {
    if (read32(offset) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error('The selected ZIP file has no valid directory.');
  const entryCount = read16(endOffset + 10);
  const directorySize = read32(endOffset + 12);
  let cursor = read32(endOffset + 16);
  if (cursor + directorySize > bytes.length) throw new Error('The ZIP directory is truncated.');
  const decoder = new TextDecoder('utf-8');
  if (entryCount > 20) throw new Error('The ZIP bundle contains too many files. Select a valid Open Play Sessions CSV bundle.');
  const files = new Map();
  let totalUncompressedSize = 0;
  for (let index = 0; index < entryCount; index += 1) {
    if (cursor + 46 > bytes.length || read32(cursor) !== 0x02014b50) throw new Error('The ZIP archive contains an invalid file entry.');
    const flags = read16(cursor + 8);
    const method = read16(cursor + 10);
    const expectedCrc = read32(cursor + 16);
    const compressedSize = read32(cursor + 20);
    const uncompressedSize = read32(cursor + 24);
    const nameLength = read16(cursor + 28);
    const extraLength = read16(cursor + 30);
    const commentLength = read16(cursor + 32);
    const localOffset = read32(cursor + 42);
    const name = decoder.decode(bytes.subarray(cursor + 46,cursor + 46 + nameLength)).replace(/\\/g,'/');
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!name || name.endsWith('/') || name.startsWith('/') || name.split('/').includes('..')) continue;
    if (!/^[a-z0-9_.-]+\.csv$/i.test(name) && !/^manifest\.json$/i.test(name)) continue;
    if (flags & 1) throw new Error('Encrypted ZIP files are not supported. Export a new CSV bundle from Open Play Sessions.');
    if (localOffset + 30 > bytes.length || read32(localOffset) !== 0x04034b50) throw new Error('The ZIP archive contains an invalid local file entry.');
    const localNameLength = read16(localOffset + 26);
    const localExtraLength = read16(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    totalUncompressedSize += uncompressedSize;
    if (dataEnd > bytes.length || uncompressedSize > 50 * 1024 * 1024 || totalUncompressedSize > 32 * 1024 * 1024) throw new Error('The CSV bundle is too large or truncated. Keep the total uncompressed table size below 32 MB.');
    const compressed = bytes.subarray(dataStart,dataEnd);
    let data;
    if (method === 0) data = compressed.slice();
    else if (method === 8 && typeof DecompressionStream === 'function') {
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    } else if (method === 8) throw new Error('This browser cannot read compressed ZIP files. Please use the Open Play Sessions Export CSV Bundle format.');
    else throw new Error(`The ZIP compression method (${method}) is not supported.`);
    if (data.length !== uncompressedSize || crc32Bytes(data) !== expectedCrc) throw new Error(`The ZIP table “${name}” failed its integrity check.`);
    files.set(name.split('/').pop().toLowerCase(),decoder.decode(data));
  }
  return files;
}
function downloadCsvZip(filename, files) {
  const archive = createCsvZipArchive(files);
  const blob = new Blob([archive],{type:'application/zip'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url),1500);
}

const normalizeCsvHeader = value => String(value || '').trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
const csvColumnIndex = (headers, aliases) => headers.findIndex(header => aliases.includes(header));
const csvValueAt = (values, column) => column < 0 ? '' : String(values[column] ?? '').trim();

function parseCourtImportCsv(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error('The CSV does not contain any court rows.');
  const headers = rows.shift().map(normalizeCsvHeader);
  const columns = {
    name: csvColumnIndex(headers, ['courtname','name','venuename','venue']),
    location: csvColumnIndex(headers, ['location','address','courtlocation','venuelocation']),
    latitude: csvColumnIndex(headers, ['latitude','lat']),
    longitude: csvColumnIndex(headers, ['longitude','lon','lng']),
    logo: csvColumnIndex(headers, ['logo','courtlogo','logodata','logodataurl']),
    coordinates: csvColumnIndex(headers, ['locationcoordinatesjson','locationcoordinates','coordinatesjson','coordinates']),
    registeredAt: csvColumnIndex(headers, ['registeredat','createdat'])
  };
  if (columns.name < 0 || columns.location < 0) throw new Error('The CSV needs Court Name and Location columns. Use Export CSV to download a ready-to-use template.');

  const courts = [];
  rows.forEach((values, index) => {
    const name = csvValueAt(values, columns.name).normalize('NFC').replace(/\s+/g, ' ').trim();
    const location = csvValueAt(values, columns.location).normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!name && !location) return;
    if (!name || !location) throw new Error(`Row ${index + 2} needs both a Court Name and Location.`);

    let coordinates = {};
    const coordinatesJson = csvValueAt(values, columns.coordinates);
    if (coordinatesJson) {
      try {
        const parsed = JSON.parse(coordinatesJson);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid');
        coordinates = parsed;
      } catch (_) {
        throw new Error(`Row ${index + 2} has invalid Location Coordinates JSON.`);
      }
    }
    const latitude = Number(coordinates.lat ?? coordinates.latitude ?? csvValueAt(values, columns.latitude));
    const longitude = Number(coordinates.lon ?? coordinates.lng ?? coordinates.longitude ?? csvValueAt(values, columns.longitude));
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < 4 || latitude > 22.4 || longitude < 115.5 || longitude > 128.6) {
      throw new Error(`Row ${index + 2} needs valid Philippine Latitude and Longitude coordinates.`);
    }
    const logo = csvValueAt(values, columns.logo);
    if (logo && (logo.length > 450000 || !/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(logo))) {
      throw new Error(`Row ${index + 2} has an invalid logo. Use a PNG, JPG, or WebP data image.`);
    }
    courts.push({
      name,
      location,
      logo,
      locationCoordinates: {
        lat: latitude,
        lon: longitude,
        label: String(coordinates.label || location),
        countrycode: 'PH',
        source: String(coordinates.source || 'csv-import'),
        verified: coordinates.verified === true,
        placeId: String(coordinates.placeId || ''),
        pinId: String(coordinates.pinId || ''),
        osmId: String(coordinates.osmId || '')
      },
      registeredAt: csvValueAt(values, columns.registeredAt)
    });
  });
  if (!courts.length) throw new Error('The CSV does not contain any complete court rows.');
  if (courts.length > 500) throw new Error('A maximum of 500 court rows can be imported at one time.');
  return courts;
}

function analyzeCourtImportRows(courts) {
  const cleanKey = (value, maxLength) => String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, maxLength).toLocaleLowerCase();
  const seen = new Set(asArray(state.data?.registeredCourts).map(court => `${cleanKey(court?.name, 100)}|${cleanKey(court?.location, 250)}`));
  return asArray(courts).map((court, index) => {
    const key = `${cleanKey(court.name, 100)}|${cleanKey(court.location, 250)}`;
    const duplicate = seen.has(key);
    if (!duplicate) seen.add(key);
    return {
      rowNumber: index + 2,
      court,
      status: duplicate ? 'duplicate' : 'ready',
      reason: duplicate ? 'Same court name and location already exists' : ''
    };
  });
}

function courtImportCounts(rows = asArray(pendingCourtImport?.rows)) {
  return {
    all: rows.length,
    ready: rows.filter(row => row.status === 'ready').length,
    duplicate: rows.filter(row => row.status === 'duplicate').length
  };
}

function applyCourtImportPreviewFilters() {
  const root = $('#modalRoot');
  if (!root || !pendingCourtImport) return;
  const selectedFilter = pendingCourtImport.filter || 'all';
  const rows = $$('.court-import-table tbody tr[data-court-import-row]', root);
  let visibleCount = 0;
  rows.forEach(row => {
    const visible = selectedFilter === 'all' || row.dataset.status === selectedFilter;
    row.hidden = !visible;
    if (visible) visibleCount += 1;
  });
  const countLabel = $('.court-import-visible-count', root);
  if (countLabel) countLabel.textContent = `Showing ${visibleCount} of ${asArray(pendingCourtImport.rows).length} courts`;
  const emptyRow = $('.court-import-empty-row', root);
  if (emptyRow) emptyRow.hidden = visibleCount !== 0;
  $$('.court-import-tab', root).forEach(button => {
    const active = button.dataset.courtImportFilter === selectedFilter;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function courtImportReviewMarkup() {
  const rows = asArray(pendingCourtImport?.rows);
  const counts = courtImportCounts(rows);
  const filter = pendingCourtImport?.filter || 'all';
  const tableRows = rows.map((row, index) => {
    const court = row.court || {};
    const coordinates = normalizeMapLocationCoordinates(court.locationCoordinates || court.coordinates || court);
    const coordinatesLabel = coordinates && Number.isFinite(Number(coordinates.lat)) && Number.isFinite(Number(coordinates.lon))
      ? `${Number(coordinates.lat).toFixed(5)}, ${Number(coordinates.lon).toFixed(5)}`
      : '—';
    const statusClass = row.status === 'ready' ? 'ready' : 'duplicate';
    const statusLabel = row.status === 'ready' ? 'Ready to import' : 'Duplicate · will be skipped';
    const courtLogo = registeredCourtLogo(court);
    const courtLogoMarkup = courtLogo
      ? `<img src="${escapeHTML(courtLogo)}" alt="${escapeHTML(court.name || 'Court')} logo">`
      : icon('court');
    return `<tr data-court-import-row data-status="${statusClass}"><td class="player-import-row-number">${index + 1}</td><td class="court-import-logo-cell"><span class="court-import-logo">${courtLogoMarkup}</span></td><td class="court-import-name"><strong>${escapeHTML(court.name || '—')}</strong><small>CSV row ${row.rowNumber}</small></td><td class="court-import-location">${escapeHTML(court.location || '—')}</td><td class="court-import-coordinates">${escapeHTML(coordinatesLabel)}</td><td><span class="court-import-status ${statusClass}">${escapeHTML(statusLabel)}</span></td></tr>`;
  }).join('');
  const tabs = [
    ['all', `All (${counts.all})`],
    ['ready', `Ready (${counts.ready})`],
    ['duplicate', `Duplicates (${counts.duplicate})`]
  ].map(([key, label]) => `<button type="button" class="player-import-tab court-import-tab ${filter === key ? 'is-active' : ''}" data-court-import-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join('');

  return `<div class="player-import-layout court-import-layout">
    <div class="player-import-filterbar"><div class="player-import-tabs" role="group" aria-label="Filter CSV court rows">${tabs}</div></div>
    <div class="player-import-searchbar court-import-meta-bar"><div class="player-import-meta"><strong>${counts.all} CSV court${counts.all === 1 ? '' : 's'}</strong><span class="court-import-visible-count">Showing ${counts.all} of ${counts.all} courts</span><small>${escapeHTML(pendingCourtImport?.filename || 'Selected CSV file')}</small></div></div>
    ${counts.duplicate ? `<div class="player-import-alert"><span class="player-import-alert-icon">${icon('info')}</span><div><strong>${counts.duplicate} duplicate court${counts.duplicate === 1 ? '' : 's'} will be skipped</strong><span>Duplicates are matched by court name and location in the shared directory or within this CSV.</span></div></div>` : `<div class="player-import-success-note">${icon('check')} All ${counts.ready} court rows are ready to import. They will be saved to the shared directory.</div>`}
    <div class="player-import-table-wrap court-import-table-wrap"><table class="data-table players-table player-import-table court-import-table"><colgroup><col style="width:5%"><col style="width:10%"><col style="width:21%"><col style="width:27%"><col style="width:19%"><col style="width:18%"></colgroup><thead><tr><th scope="col">#</th><th scope="col">Logo</th><th scope="col">Court Name</th><th scope="col">Location</th><th scope="col">GPS Coordinates</th><th scope="col">Status</th></tr></thead><tbody>${tableRows}<tr class="player-import-empty-row court-import-empty-row" hidden><td colspan="6">No court rows match the selected filter.</td></tr></tbody></table></div>
    <div class="player-import-footer"><span><strong>${counts.ready} Ready</strong> court${counts.ready === 1 ? '' : 's'} will be saved. Duplicate rows are excluded.</span><div><button type="button" class="btn" data-action="close-modal">Close</button><button type="button" class="btn btn-primary" data-action="confirm-court-import" ${counts.ready ? '' : 'disabled'}>${icon('download')} Import ${counts.ready} Court${counts.ready === 1 ? '' : 's'}</button></div></div>
  </div>`;
}

function openCourtImportReview(filename, courts) {
  pendingCourtImport = { filename, rows: analyzeCourtImportRows(courts), filter: 'all' };
  modal('Import Courts & Locations', courtImportReviewMarkup(), {
    wide: true,
    className: 'player-import-modal court-import-modal',
    subtitle: 'Review the selected CSV before adding courts to your shared directory.'
  });
}

async function handleCourtCsvFile(file) {
  if (!file) return;
  if (!/\.csv$/i.test(file.name) && file.type && !/csv|comma-separated/i.test(file.type)) {
    toast('Please choose a CSV file.', 'error');
    return;
  }
  try {
    const courts = parseCourtImportCsv(await file.text());
    openCourtImportReview(file.name, courts);
  } catch (error) {
    toast(error.message || 'Unable to read Courts & Locations CSV.', 'error');
  }
}

async function importCourtsOneByOne(readyCourts) {
  let importedCount = 0;
  let duplicateCount = 0;
  for (const court of readyCourts) {
    const coordinates = normalizeMapLocationCoordinates(court.locationCoordinates || court.coordinates || court);
    try {
      await api('/api/organizer-dashboard/courts', {
        method: 'POST',
        body: JSON.stringify({
          name: court.name,
          location: court.location,
          logo: registeredCourtLogo(court) || DEFAULT_IMPORTED_COURT_LOGO,
          locationCoordinates: {
            lat: Number(coordinates?.lat),
            lon: Number(coordinates?.lon),
            label: String(coordinates?.label || court.location || ''),
            countrycode: 'PH',
            source: String(coordinates?.source || 'csv-import'),
            verified: coordinates?.verified === true,
            placeId: String(coordinates?.placeId || ''),
            pinId: String(coordinates?.pinId || ''),
            osmId: String(coordinates?.osmId || '')
          }
        })
      });
      importedCount += 1;
    } catch (error) {
      if (error.status === 409) {
        duplicateCount += 1;
        continue;
      }
      error.importResult = { importedCount, duplicateCount };
      if (error.status === 405) {
        error.message = 'The live server does not accept court registration requests. Deploy the latest server.js to the same Render web service, then try importing again.';
      }
      throw error;
    }
  }
  return { importedCount, duplicateCount, compatibilityMode: true };
}

async function confirmCourtImport(button) {
  const readyCourts = asArray(pendingCourtImport?.rows).filter(row => row.status === 'ready').map(row => row.court);
  if (!readyCourts.length) return;
  button.disabled = true;
  button.innerHTML = 'Importing…';
  try {
    let response;
    try {
      response = await api('/api/organizer-dashboard/courts/import', {
        method: 'POST',
        body: JSON.stringify({ courts: readyCourts })
      });
    } catch (error) {
      // Older Render builds may not yet have the bulk-import route. The
      // existing single-court POST route still writes to the shared directory.
      if (error.status !== 405) throw error;
      response = await importCourtsOneByOne(readyCourts);
    }
    await refreshData({ silent: true });
    closeModal();
    pendingCourtImport = null;
    const imported = Number(response.importedCount) || 0;
    const duplicates = Number(response.duplicateCount) || 0;
    const parts = [`Imported ${imported} court${imported === 1 ? '' : 's'}`];
    if (duplicates) parts.push(`${duplicates} duplicate${duplicates === 1 ? '' : 's'} skipped`);
    toast(`${parts.join(' · ')}. Shared with all devices.`);
  } catch (error) {
    const partial = error.importResult;
    if (partial?.importedCount) {
      await refreshData({ silent: true });
      closeModal();
      pendingCourtImport = null;
      const parts = [`Imported ${partial.importedCount} court${partial.importedCount === 1 ? '' : 's'}`];
      if (partial.duplicateCount) parts.push(`${partial.duplicateCount} duplicate${partial.duplicateCount === 1 ? '' : 's'} skipped`);
      toast(`${parts.join(' · ')}. Some remaining rows were not imported: ${error.message || 'Please retry.'}`, 'error');
      return;
    }
    toast(error.message || 'Unable to import Courts & Locations.', 'error');
    if (button.isConnected) {
      button.disabled = false;
      const count = readyCourts.length;
      button.innerHTML = `${icon('download')} Import ${count} Court${count === 1 ? '' : 's'}`;
    }
  }
}

function exportCourts() {
  const headers = ['Court ID', 'Court Name', 'Location', 'Latitude', 'Longitude', 'Logo', 'Location Coordinates JSON', 'Registered At'];
  const courts = asArray(state.data?.registeredCourts);
  const rows = courts.map(court => {
    const coordinates = normalizeMapLocationCoordinates(court.locationCoordinates || court.coordinates || court);
    return [
      court.id || '',
      court.name || '',
      court.location || '',
      coordinates?.lat ?? '',
      coordinates?.lon ?? '',
      registeredCourtLogo(court),
      coordinates ? JSON.stringify(coordinates) : '',
      court.registeredAt || ''
    ];
  });
  downloadCSV('pickle-point-match-courts-locations.csv', headers, rows);
  toast(`Exported ${rows.length} court location${rows.length === 1 ? '' : 's'}.`);
}

function normalizePlayerImportPpmId(value) {
  // Accept the permanent ID in the common formats used in exported/imported CSVs:
  // PPM-123456, ppm123456, PPM 123456, and PPM_123456.
  const normalized = String(value ?? '').trim().toUpperCase().replace(/[\s_]/g, '');
  const match = /^PPM-?(\d+)$/i.exec(normalized);
  if (!match) return '';
  const sequence = Number(match[1]);
  return Number.isSafeInteger(sequence) && sequence > 0 ? `PPM-${String(sequence).padStart(4,'0')}` : '';
}

function playerImportPpmIdOf(player) {
  if (!player || typeof player !== 'object') return '';
  const sources = [player, player.raw, player.playerData, player.profile].filter(value => value && typeof value === 'object');
  const keys = ['ppmId','ppmID','ppm_id','registeredPlayerId','registered_player_id','playerPpmId','playerPPMId','player_ppm_id','playerId','player_id','id'];
  for (const source of sources) {
    for (const key of keys) {
      const normalized = normalizePlayerImportPpmId(source[key]);
      if (normalized) return normalized;
    }
  }
  return '';
}

function parsePlayerImportCsv(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error('The CSV does not contain any player rows.');

  const headers = rows.shift().map(normalizeCsvHeader);
  const columns = {
    cloudId: csvColumnIndex(headers, ['cloudid', 'registeredcloudid', 'registrationcloudid', 'cloudplayerid']),
    ppmId: csvColumnIndex(headers, ['ppmid', 'ppmplayerid', 'playerppmid', 'ppmregisteredid', 'registeredplayerid', 'registeredppmplayerid', 'permanentplayerid', 'picklepoinplayerid']),
    playerId: csvColumnIndex(headers, ['playerid', 'registeredid', 'playeridentifier', 'permanentid']),
    id: csvColumnIndex(headers, ['id']),
    name: csvColumnIndex(headers, ['name', 'fullname', 'playername', 'playerfullname', 'playersfullname', 'fullplayername', 'displayname']),
    nickname: csvColumnIndex(headers, ['nickname', 'nick', 'playernickname']),
    category: csvColumnIndex(headers, ['category', 'skillcategory', 'skilllevel', 'level']),
    gender: csvColumnIndex(headers, ['gender', 'sex']),
    duprId: csvColumnIndex(headers, ['duprid', 'dupridentifier', 'duprplayerid', 'duprmemberid']),
    selfRating: csvColumnIndex(headers, ['selfrating', 'selfrate']),
    matches: csvColumnIndex(headers, ['matches', 'matchrecords']),
    wins: csvColumnIndex(headers, ['wins', 'win']),
    losses: csvColumnIndex(headers, ['losses', 'loss']),
    avatarId: csvColumnIndex(headers, ['avatarid'])
  };
  if (columns.name < 0) throw new Error('A Full Name or Name column is required in the CSV.');

  return rows.map((values, index) => {
    const name = csvValueAt(values, columns.name).normalize('NFC').replace(/\s+/g, ' ').trim();
    const categoryValue = csvValueAt(values, columns.category);
    let cloudId = csvValueAt(values, columns.cloudId);
    let ppmId = normalizePlayerImportPpmId(csvValueAt(values, columns.ppmId));
    const genericId = csvValueAt(values, columns.playerId) || csvValueAt(values, columns.id);
    if (genericId) {
      const genericPpmId = normalizePlayerImportPpmId(genericId);
      if (!ppmId && genericPpmId) ppmId = genericPpmId;
      else if (!cloudId && !ppmId && !genericPpmId) cloudId = genericId;
    }
    const player = {
      ...(cloudId ? {cloudId} : {}),
      ...(ppmId ? {ppmId} : {}),
      name
    };
    // Only include optional fields when their CSV column exists. This lets an
    // explicit blank clear a profile field while a missing column leaves it
    // untouched during an update.
    if (columns.nickname >= 0) player.nickname = csvValueAt(values, columns.nickname);
    if (columns.category >= 0) player.category = categoryValue ? categoryName(categoryValue) : 'Unspecified';
    if (columns.gender >= 0) player.gender = csvValueAt(values, columns.gender);
    if (columns.duprId >= 0) player.duprId = csvValueAt(values, columns.duprId);
    if (columns.selfRating >= 0) player.selfRating = csvValueAt(values, columns.selfRating);
    if (columns.matches >= 0) player.matches = csvValueAt(values, columns.matches);
    if (columns.wins >= 0) player.wins = csvValueAt(values, columns.wins);
    if (columns.losses >= 0) player.losses = csvValueAt(values, columns.losses);
    if (columns.avatarId >= 0) player.avatarId = csvValueAt(values, columns.avatarId);
    return { rowNumber: index + 2, player };
  });
}

function analyzePlayerImportRows(rows) {
  const existingPlayers = asArray(state.data?.players).filter(player => !player.historicalOnly);
  const existingNames = new Map();
  const existingDuprIds = new Map();
  const existingCloudIds = new Map();
  const existingPpmIds = new Map();
  existingPlayers.forEach(player => {
    const raw = player?.raw && typeof player.raw === 'object' ? player.raw : player;
    const nameKey = normalizeName(player.name || raw.name);
    const duprKey = normalizeDuprId(player.duprId || raw.duprId || raw.duprID || raw.dupr_id);
    const explicitCloudId = raw.cloudId ?? raw.registeredCloudId ?? raw.registrationCloudId ?? player.cloudId;
    const genericId = raw.playerId ?? raw.player_id ?? raw.id ?? player.id ?? '';
    const cloudKey = String(explicitCloudId ?? (normalizePlayerImportPpmId(genericId) ? '' : genericId)).trim();
    const ppmKey = playerImportPpmIdOf(player);
    if (nameKey && !existingNames.has(nameKey)) existingNames.set(nameKey, player);
    if (duprKey && !existingDuprIds.has(duprKey)) existingDuprIds.set(duprKey, player);
    if (cloudKey && !existingCloudIds.has(cloudKey)) existingCloudIds.set(cloudKey, player);
    if (ppmKey && !existingPpmIds.has(ppmKey)) existingPpmIds.set(ppmKey, player);
  });

  const seenNames = new Map();
  const seenDuprIds = new Map();
  const seenCloudIds = new Map();
  const seenPpmIds = new Map();
  return rows.map(row => {
    const nameKey = normalizeName(row.player.name);
    const duprKey = normalizeDuprId(row.player.duprId);
    const cloudKey = String(row.player.cloudId || '').trim();
    const ppmKey = playerImportPpmIdOf(row.player);
    if (!nameKey) return { ...row, status: 'invalid', reasons: [], duplicateOf: 'Full name is required.' };

    // If the CSV has a PPM ID, this match is authoritative. A changed name,
    // nickname, gender, category, DUPR ID, or Cloud ID cannot break the match.
    const idMatch = ppmKey
      ? (existingPpmIds.get(ppmKey) || null)
      : (cloudKey ? existingCloudIds.get(cloudKey) || null : null);
    const fileIdMatch = ppmKey
      ? (seenPpmIds.get(ppmKey) || null)
      : (cloudKey ? seenCloudIds.get(cloudKey) || null : null);
    if (fileIdMatch) {
      return { ...row, status: 'duplicate', reasons: [ppmKey ? 'PPM ID' : 'Cloud ID'], duplicateOf: `CSV row ${fileIdMatch.rowNumber}: ${fileIdMatch.player.name}` };
    }

    const hasStableId = Boolean(cloudKey || ppmKey);
    const duprMatch = !hasStableId && duprKey ? existingDuprIds.get(duprKey) : null;
    const fileDuprMatch = !hasStableId && duprKey ? seenDuprIds.get(duprKey) : null;
    const nameCandidate = !hasStableId && !duprMatch && nameKey ? existingNames.get(nameKey) : null;
    const nameCandidateRaw = nameCandidate?.raw && typeof nameCandidate.raw === 'object' ? nameCandidate.raw : nameCandidate;
    const candidateDupr = normalizeDuprId(nameCandidate?.duprId || nameCandidateRaw?.duprId || nameCandidateRaw?.duprID || nameCandidateRaw?.dupr_id);
    const nameMatch = nameCandidate && (!duprKey || !candidateDupr || duprKey === candidateDupr) ? nameCandidate : null;
    const fileNameCandidate = !hasStableId && !duprMatch && !fileDuprMatch && nameKey ? seenNames.get(nameKey) : null;
    const fileNameCandidateDupr = normalizeDuprId(fileNameCandidate?.player?.duprId);
    const fileNameMatch = fileNameCandidate && (!duprKey || !fileNameCandidateDupr || duprKey === fileNameCandidateDupr) ? fileNameCandidate : null;
    // Existing profiles are updated only when a permanent ID matches.
    // DUPR/name matches without an ID are only warnings, never merge targets.
    const updateTarget = idMatch;
    const duplicateTargets = [];
    if (duprMatch && !idMatch) duplicateTargets.push(`Possible existing profile: ${duprMatch.name} (PPM ID required to merge)`);
    if (nameMatch) duplicateTargets.push(`List: ${nameMatch.name}`);
    if (fileDuprMatch) duplicateTargets.push(`CSV row ${fileDuprMatch.rowNumber}: ${fileDuprMatch.player.name}`);
    if (fileNameMatch) duplicateTargets.push(`CSV row ${fileNameMatch.rowNumber}: ${fileNameMatch.player.name}`);

    if (cloudKey && !seenCloudIds.has(cloudKey)) seenCloudIds.set(cloudKey,row);
    if (ppmKey && !seenPpmIds.has(ppmKey)) seenPpmIds.set(ppmKey,row);
    if (nameKey && !seenNames.has(nameKey)) seenNames.set(nameKey,row);
    if (duprKey && !seenDuprIds.has(duprKey)) seenDuprIds.set(duprKey,row);

    if (updateTarget) {
      const matchedBy = idMatch ? (ppmKey ? 'PPM ID' : 'Cloud ID') : 'DUPR ID';
      return { ...row, status: 'update', reasons: [matchedBy], matchedBy, existingProfile: updateTarget, duplicateOf: String(updateTarget.name || 'Existing registered profile') };
    }
    if (duplicateTargets.length) return { ...row, status: 'duplicate', reasons: [hasStableId ? (fileDuprMatch ? 'DUPR ID' : 'Full name') : 'PPM ID required'], duplicateOf: [...new Set(duplicateTargets)].join(' · ') };
    return { ...row, status: 'ready', reasons: [], duplicateOf: '' };
  });
}

function playerImportCounts(rows = asArray(pendingPlayerImport?.rows)) {
  return {
    all: rows.length,
    ready: rows.filter(row => row.status === 'ready').length,
    update: rows.filter(row => row.status === 'update').length,
    duplicate: rows.filter(row => row.status === 'duplicate').length,
    invalid: rows.filter(row => row.status === 'invalid').length
  };
}

function applyPlayerImportPreviewFilters() {
  const root = $('#modalRoot');
  if (!root || !pendingPlayerImport) return;
  const search = normalizeName($('#playerImportSearch', root)?.value || '');
  const selectedFilter = pendingPlayerImport.filter || 'all';
  const rows = $$('.player-import-table tbody tr[data-player-import-row]', root);
  let visibleCount = 0;

  rows.forEach(row => {
    const matchesFilter = selectedFilter === 'all' || row.dataset.status === selectedFilter;
    const matchesSearch = !search || String(row.dataset.search || '').includes(search);
    const visible = matchesFilter && matchesSearch;
    row.hidden = !visible;
    if (visible) visibleCount += 1;
  });

  const countLabel = $('.player-import-visible-count', root);
  if (countLabel) countLabel.textContent = `Showing ${visibleCount} of ${asArray(pendingPlayerImport.rows).length} players`;
  const emptyRow = $('.player-import-empty-row', root);
  if (emptyRow) emptyRow.hidden = visibleCount !== 0;

  $$('.player-import-tab', root).forEach(button => {
    const active = button.dataset.playerImportFilter === selectedFilter;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function playerImportFieldChanges(row) {
  const existing = row?.existingProfile;
  if (!existing) return [];
  const raw = existing.raw && typeof existing.raw === 'object' ? existing.raw : existing;
  const incoming = row.player || {};
  const currentValues = {
    name: existing.name || raw.name || '',
    nickname: existing.nickname ?? raw.nickname ?? '',
    gender: existing.gender ?? raw.gender ?? raw.sex ?? '',
    category: existing.category ?? raw.category ?? raw.skillCategory ?? '',
    duprId: existing.duprId ?? raw.duprId ?? raw.duprID ?? raw.dupr_id ?? raw.dupr ?? '',
    selfRating: existing.selfRating ?? raw.selfRating ?? raw.self_rating ?? ''
  };
  const fieldLabels = {name:'Name',nickname:'Nickname',gender:'Gender',category:'Skill category',duprId:'DUPR ID',selfRating:'Self rating'};
  const fields = ['name','nickname','gender','category','duprId','selfRating'];
  const clean = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/g,' ');
  const hasIncomingField = key => {
    if (key === 'name') return true;
    if (!Object.prototype.hasOwnProperty.call(incoming,key)) return false;
    // A blank DUPR ID cell means the CSV did not provide a replacement.
    // The merge keeps the existing DUPR ID instead of clearing it.
    if (key === 'duprId' && !clean(incoming.duprId)) return false;
    return true;
  };
  return fields.filter(key => hasIncomingField(key) && clean(currentValues[key]) !== clean(incoming[key]))
    .map(key => ({
      label:fieldLabels[key],
      from:clean(currentValues[key]) || '(empty)',
      to:clean(incoming[key]) || '(cleared)'
    }));
}

function playerImportReviewMarkup() {
  const rows = asArray(pendingPlayerImport?.rows);
  const counts = playerImportCounts(rows);
  const filter = pendingPlayerImport?.filter || 'all';
  const rowsWithPpmId = rows.filter(row => playerImportPpmIdOf(row.player)).length;
  const tableRows = rows.map((row, index) => {
    const statusClass = row.status === 'ready' ? 'ready' : row.status === 'update' ? 'update' : row.status === 'duplicate' ? 'duplicate' : 'invalid';
    const statusLabel = row.status === 'ready'
      ? 'New player'
      : row.status === 'update'
        ? `Merge · ${row.matchedBy || row.reasons.join(' + ')}`
        : row.status === 'duplicate'
          ? `Duplicate · ${row.reasons.join(' + ')}`
          : row.status === 'invalid' && row.reasons.includes('Player ID conflict')
            ? 'Conflicting Player IDs'
            : 'Missing full name';
    const category = categoryName(row.player.category);
    const categoryClass = `category-${categoryCode(category).toLowerCase()}`;
    const gender = String(row.player.gender || '').trim();
    const genderClass = gender.toLowerCase() === 'male' ? 'gender-male' : gender.toLowerCase() === 'female' ? 'gender-female' : '';
    const stats = playerStats(row.player);
    const fullName = `${row.player.name || 'Unnamed player'}${row.player.nickname ? ` (${row.player.nickname})` : ''}`;
    const playerId = playerImportPpmIdOf(row.player) || row.player.cloudId || '';
    const searchText = normalizeName([
      row.player.name, row.player.nickname, row.player.ppmId, row.player.cloudId, category, gender, row.player.duprId,
      statusLabel, row.duplicateOf, row.reasons.join(' ')
    ].join(' '));
    let duplicateDetail = '';
    if (row.status === 'update' && row.existingProfile) {
      const existing = row.existingProfile;
      const raw = existing.raw && typeof existing.raw === 'object' ? existing.raw : existing;
      const oldName = String(existing.name || raw.name || 'Unnamed player').trim();
      const oldNickname = String(existing.nickname ?? raw.nickname ?? '').trim();
      const existingLabel = `${oldName}${oldNickname ? ` (${oldNickname})` : ''}`;
      const changes = playerImportFieldChanges(row);
      const changeMarkup = changes.length
        ? `<small class="player-import-row-change">${changes.map(change => `<span><b>${escapeHTML(change.label)}:</b> ${escapeHTML(change.from)} <span aria-hidden="true">→</span> <strong>${escapeHTML(change.to)}</strong></span>`).join('')}</small>`
        : '<small class="player-import-row-change no-changes">No profile details changed; this PPM ID already matches.</small>';
      duplicateDetail = `<small class="player-import-row-detail">Existing profile: ${escapeHTML(existingLabel)} · ${escapeHTML(playerImportPpmIdOf(existing) || playerId)}</small>${changeMarkup}`;
    } else if (row.status === 'duplicate') {
      duplicateDetail = `<small class="player-import-row-detail" title="${escapeHTML(row.duplicateOf || '')}">Matched by ${escapeHTML(row.reasons.join(' and '))}${row.duplicateOf ? ` · ${escapeHTML(row.duplicateOf)}` : ''}</small>`;
    } else if (row.status === 'invalid') {
      duplicateDetail = `<small class="player-import-row-detail">${escapeHTML(row.duplicateOf || 'A full name is required before importing.')}</small>`;
    }
    return `<tr class="player-import-row-${statusClass}" data-player-import-row="true" data-status="${statusClass}" data-search="${escapeHTML(searchText)}">
      <td class="player-number player-import-row-number">${index + 1}</td>
      <td class="player-import-person-cell"><strong>${escapeHTML(fullName)}</strong><span class="player-import-status ${statusClass}">${escapeHTML(statusLabel)}</span>${duplicateDetail}</td>
      <td><strong class="player-import-dupr-id">${escapeHTML(playerId || '—')}</strong></td>
      <td><span class="player-category-badge ${escapeHTML(categoryClass)}">${escapeHTML(category.toUpperCase())}</span></td>
      <td>${genderClass ? `<span class="player-gender-badge ${genderClass}">${escapeHTML(gender)}</span>` : escapeHTML(gender || '—')}</td>
      <td><strong class="player-import-dupr-id">${escapeHTML(row.player.duprId || '—')}</strong></td>
      <td class="player-count-cell player-import-count">${stats.attendance}</td>
      <td class="player-count-cell player-import-count">${stats.matches}</td>
    </tr>`;
  }).join('');

  const filterTabs = [
    ['all', `All (${counts.all})`],
    ['ready', `New (${counts.ready})`],
    ['update', `Merge (${counts.update})`],
    ['duplicate', `Duplicates (${counts.duplicate})`],
    ['invalid', `Invalid (${counts.invalid})`]
  ].map(([key, label]) => `<button type="button" class="player-import-tab ${filter === key ? 'is-active' : ''}" data-player-import-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join('');

  const actionable = counts.ready + counts.update;
  const hasPpmIds = rowsWithPpmId > 0;
  const matchingNote = hasPpmIds
    ? `${rowsWithPpmId} of ${rows.length} CSV rows contain a PPM ID. Matching PPM IDs replace supplied profile details even when the name or DUPR ID changed. Blank DUPR ID cells keep the existing DUPR ID; only a nonblank imported DUPR ID replaces it. The PPM ID and existing Cloud ID stay attached to that same player.`
    : 'This CSV has no PPM ID values. It cannot merge renamed players by PPM ID. Export the current Players CSV from the system (with the PPM ID column), edit that file, and import it again.';
  const alertNote = (counts.duplicate || counts.invalid || !hasPpmIds)
    ? `<div class="player-import-alert ${hasPpmIds ? '' : 'player-import-alert-warning'}"><span class="player-import-alert-icon">${icon('info')}</span><div><strong>${counts.update} existing profiles matched by ID · ${counts.ready} new · ${counts.duplicate} duplicate${counts.duplicate === 1 ? '' : 's'}${counts.invalid ? ` · ${counts.invalid} invalid` : ''}</strong><span>${matchingNote}</span></div></div>`
    : `<div class="player-import-success-note">${icon('check')} ${matchingNote}</div>`;

  return `<div class="player-import-layout">
    <div class="player-import-filterbar"><div class="player-import-tabs" role="group" aria-label="Filter CSV player rows">${filterTabs}</div></div>
    <div class="player-import-searchbar">
      <label class="player-import-search" for="playerImportSearch">${icon('search')}<input id="playerImportSearch" type="search" autocomplete="off" placeholder="Search name, Player ID, nickname, DUPR ID…" value="${escapeHTML(pendingPlayerImport?.query || '')}"></label>
      <div class="player-import-meta"><strong>${counts.all} CSV players</strong><span class="player-import-visible-count">Showing ${counts.all} of ${counts.all} players</span><small>${escapeHTML(pendingPlayerImport?.filename || 'Selected CSV file')}</small></div>
    </div>
    ${alertNote}
    <div class="player-import-table-wrap"><table class="data-table players-table player-import-table"><colgroup><col style="width:4%"><col style="width:25%"><col style="width:13%"><col style="width:12%"><col style="width:10%"><col style="width:13%"><col style="width:11%"><col style="width:12%"></colgroup><thead><tr><th scope="col">#</th><th scope="col">CSV profile / Merge changes</th><th scope="col">Player ID</th><th scope="col">Category</th><th scope="col">Gender</th><th scope="col">DUPR ID</th><th scope="col">Attendance</th><th scope="col">Match Records</th></tr></thead><tbody>${tableRows}<tr class="player-import-empty-row" hidden><td colspan="8">No player rows match your search or selected filter.</td></tr></tbody></table></div>
    <div class="player-import-footer"><span><strong>${counts.update} Merge · ${counts.ready} New</strong> profiles will be processed. For a matching PPM ID, CSV details replace the current name, nickname, gender, skill category, DUPR ID and other supplied profile fields.</span><div><button type="button" class="btn" data-action="close-modal">Close</button><button type="button" class="btn" data-action="import-players">Upload CSV</button><button type="button" class="btn btn-primary" data-action="confirm-player-import" ${actionable ? '' : 'disabled'}>${icon('download')} Merge / Import ${actionable} Player${actionable === 1 ? '' : 's'}</button></div></div>
  </div>`;
}

function openPlayerImportReview(filename, rows) {
  pendingPlayerImport = { filename, rows: analyzePlayerImportRows(rows), filter: 'all', query: '' };
  modal('Registered Player', playerImportReviewMarkup(), { wide: true, className: 'player-import-modal', subtitle: 'Review the selected CSV before adding or updating profiles in your shared directory.' });
}

async function handlePlayerCsvFile(file) {
  if (!file) return;
  if (!/\.csv$/i.test(file.name) && file.type && !/csv|comma-separated/i.test(file.type)) {
    toast('Please choose a CSV file.', 'error');
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    toast('The CSV file is too large. Choose a file smaller than 8 MB.', 'error');
    return;
  }
  try {
    const rows = parsePlayerImportCsv(await file.text());
    if (rows.length > 5000) throw new Error('A maximum of 5,000 player rows can be imported at one time.');
    openPlayerImportReview(file.name, rows);
  } catch (error) {
    toast(error.message || 'Unable to read this CSV file.', 'error');
  }
}

async function confirmPlayerImport(button) {
  const readyRows = asArray(pendingPlayerImport?.rows).filter(row => row.status === 'ready' || row.status === 'update');
  if (!readyRows.length) return;
  const expectedPpmMerges = readyRows.filter(row => row.status === 'update' && row.matchedBy === 'PPM ID').length;
  button.disabled = true;
  button.innerHTML = 'Merging profiles…';
  try {
    const response = await api('/api/organizer-dashboard/players/import', {
      method: 'POST',
      body: JSON.stringify({ players: readyRows.map(row => row.player) })
    });
    const refreshed = await refreshData({ silent: true });
    const imported = Number(response.importedCount) || 0;
    const updated = Number(response.updatedCount) || 0;
    const serverDuplicates = Number(response.duplicateCount) || 0;
    const serverPpmMatches = Number(response.ppmIdMatchedCount) || 0;
    const skipped = Number(response.invalidCount) || 0;
    if (expectedPpmMerges > serverPpmMatches) {
      throw new Error(`The preview found ${expectedPpmMerges} matching PPM ID profile(s), but the server confirmed only ${serverPpmMatches}. No success was reported. Refresh the page and export a fresh Players CSV with its PPM ID column.`);
    }
    closeModal();
    pendingPlayerImport = null;
    const summary = [];
    if (updated) summary.push(`${updated} existing profile${updated === 1 ? '' : 's'} replaced with CSV details`);
    if (serverDuplicates > updated) summary.push(`${serverDuplicates - updated} existing profile${serverDuplicates - updated === 1 ? '' : 's'} matched with no field changes`);
    if (imported) summary.push(`${imported} new player${imported === 1 ? '' : 's'} added`);
    if (skipped) summary.push(`${skipped} invalid row${skipped === 1 ? '' : 's'} skipped`);
    if (!summary.length) summary.push(refreshed ? 'No profile changes were needed.' : 'Import completed; refresh the Players page to verify.');
    toast(summary.join(' · '));
  } catch (error) {
    toast(error.message || 'Unable to merge player profiles.', 'error');
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = `${icon('download')} Merge / Import ${readyRows.length} Player${readyRows.length === 1 ? '' : 's'}`;
    }
  }
}

function parseSessionImportCsv(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) throw new Error('The CSV does not contain any session rows.');

  const headers = rows.shift().map(normalizeCsvHeader);
  const columns = {
    id: csvColumnIndex(headers, ['sessionid', 'id']),
    name: csvColumnIndex(headers, ['sessionname', 'name', 'title', 'event']),
    startedAt: csvColumnIndex(headers, ['startedat', 'startdate', 'startdatetime', 'date', 'sessiondate']),
    endedAt: csvColumnIndex(headers, ['endedat', 'enddate', 'enddatetime']),
    location: csvColumnIndex(headers, ['location', 'venue', 'duprlocation']),
    latitude: csvColumnIndex(headers, ['latitude', 'lat']),
    longitude: csvColumnIndex(headers, ['longitude', 'lon', 'lng']),
    participants: csvColumnIndex(headers, ['participantsjson', 'attendeesjson', 'participants', 'attendees', 'players']),
    matches: csvColumnIndex(headers, ['matchesjson', 'linkedmatchesjson', 'matchlogsjson']),
    duprMatch: csvColumnIndex(headers, ['duprmatch', 'isduprmatch'])
  };
  if (columns.name < 0) throw new Error('A Session Name column is required in the CSV.');
  const parseDate = (value, label, rowNumber) => {
    if (!value) return null;
    const parsed = new Date(value);
    if (!Number.isFinite(parsed.getTime())) throw new Error(`Row ${rowNumber}: ${label} is not a valid date and time.`);
    return parsed.toISOString();
  };
  const parseJsonArray = (value, label, rowNumber) => {
    if (!value) return [];
    try {
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) throw new Error('must be a JSON array');
      return parsed;
    } catch (error) {
      throw new Error(`Row ${rowNumber}: ${label} must contain a valid JSON array.`);
    }
  };

  return rows.map((values, index) => {
    const rowNumber = index + 2;
    const name = csvValueAt(values, columns.name).normalize('NFC').replace(/\s+/g, ' ').trim();
    const suppliedId = csvValueAt(values, columns.id);
    const id = (suppliedId || `session-import-${Date.now()}-${index + 1}`).slice(0, 200);
    const basicSession = { id, sessionName: name, startedAt: null, endedAt: null, duprLocation: '', duprLocationCoordinates: null, duprMatch: null, participants: [] };
    try {
      const startedAt = parseDate(csvValueAt(values, columns.startedAt), 'Started At', rowNumber);
      const endedAt = parseDate(csvValueAt(values, columns.endedAt), 'Ended At', rowNumber);
      const latitudeValue = csvValueAt(values, columns.latitude);
      const longitudeValue = csvValueAt(values, columns.longitude);
      const latitude = Number(latitudeValue);
      const longitude = Number(longitudeValue);
      const hasCoordinates = latitudeValue !== '' && longitudeValue !== '' && Number.isFinite(latitude) && Number.isFinite(longitude);
      const participantValue = csvValueAt(values, columns.participants);
      let participants = [];
      if (participantValue) {
        if (participantValue.trimStart().startsWith('[')) {
          participants = parseJsonArray(participantValue, 'Participants JSON', rowNumber);
        } else {
          participants = participantValue.split(/[;|]/).map(playerName => playerName.trim()).filter(Boolean).map((playerName, participantIndex) => ({ id: `imported-attendee-${participantIndex + 1}`, name: playerName }));
        }
      }
      const matches = parseJsonArray(csvValueAt(values, columns.matches), 'Matches JSON', rowNumber);
      const location = csvValueAt(values, columns.location);
      const locationCoordinates = hasCoordinates ? { lat: latitude, lon: longitude, label: location, countrycode: 'PH', source: 'csv-import', verified: false } : null;
      const session = {
        ...basicSession,
        startedAt,
        endedAt,
        duprLocation: location,
        duprLocationCoordinates: locationCoordinates,
        duprMatch: parseDuprFlag(csvValueAt(values, columns.duprMatch)),
        participants
      };
      return { rowNumber, session, matches, parseError: '' };
    } catch (error) {
      // Keep the bad row visible in the review. Other valid sessions in the CSV
      // can still be imported instead of rejecting the entire file.
      return { rowNumber, session: basicSession, matches: [], parseError: error.message || `Row ${rowNumber} contains invalid session data.` };
    }
  });
}

function parseSessionCsvBundle(files) {
  const requiredTables = ['sessions.csv','attendance.csv','matches.csv','match_players.csv','registered_players.csv'];
  const missingTables = requiredTables.filter(name => !files.has(name));
  if (missingTables.length) throw new Error(`The ZIP bundle is missing ${missingTables.join(', ')}. Export a complete CSV bundle again from Open Play Sessions.`);
  const sessionsCsv = files.get('sessions.csv');
  const sessionRows = csvTableObjects(sessionsCsv,'Sessions');
  if (!sessionRows.length) throw new Error('sessions.csv does not contain any session rows.');
  const sessionMap = new Map();
  const rowErrors = new Map();
  const readObject = (row, key, label, defaultValue = {}) => {
    const value = row?.[normalizeCsvHeader(key)] || '';
    return value ? parseCsvJsonCell(value,label,row.__rowNumber || 0) : defaultValue;
  };
  for (const row of sessionRows) {
    const rowNumber = row.__rowNumber || 0;
    try {
      const sessionData = readObject(row,'Session Data JSON','Session Data JSON');
      const id = (csvObjectValue(row,'Session ID','ID') || sessionData.id || `session-import-${Date.now()}-${rowNumber}`).slice(0,200);
      const name = (csvObjectValue(row,'Session Name','Name','Title') || sessionData.sessionName || sessionData.title || '').normalize('NFC').replace(/\s+/g,' ').trim();
      if (!name) throw new Error(`Row ${rowNumber}: Session Name is required.`);
      const startedAt = csvObjectValue(row,'Started At') || sessionData.startedAt || sessionData.startDate || null;
      const endedAt = csvObjectValue(row,'Ended At') || sessionData.endedAt || sessionData.endDate || null;
      for (const [label,value] of [['Started At',startedAt],['Ended At',endedAt]]) {
        if (value && !Number.isFinite(new Date(value).getTime())) throw new Error(`Row ${rowNumber}: ${label} is not a valid date and time.`);
      }
      const location = csvObjectValue(row,'Location','Venue') || sessionData.duprLocation || sessionData.location || '';
      const latitudeValue = csvObjectValue(row,'Latitude','Lat');
      const longitudeValue = csvObjectValue(row,'Longitude','Lon','Lng');
      const latitude = Number(latitudeValue);
      const longitude = Number(longitudeValue);
      const directCoordinates = latitudeValue && longitudeValue && Number.isFinite(latitude) && Number.isFinite(longitude)
        ? {lat:latitude,lon:longitude,label:location,countrycode:'PH',source:'csv-import',verified:false} : null;
      const existingCoordinates = sessionData.duprLocationCoordinates || sessionData.locationCoordinates || null;
      const session = {
        ...sessionData,
        id,
        sessionName:name,
        startedAt:startedAt ? new Date(startedAt).toISOString() : null,
        endedAt:endedAt ? new Date(endedAt).toISOString() : null,
        duprLocation:location,
        duprLocationCoordinates:directCoordinates || existingCoordinates,
        duprMatch:csvObjectValue(row,'DUPR Match','Is DUPR Match') ? parseDuprFlag(csvObjectValue(row,'DUPR Match','Is DUPR Match')) : (typeof sessionData.duprMatch === 'boolean' ? sessionData.duprMatch : null),
        participants:[]
      };
      sessionMap.set(id,{rowNumber,session,matches:[],parseError:''});
    } catch (error) {
      const id = (csvObjectValue(row,'Session ID','ID') || `session-invalid-${Date.now()}-${rowNumber}`).slice(0,200);
      const sessionData = (() => { try { return readObject(row,'Session Data JSON','Session Data JSON'); } catch (_) { return {}; } })();
      sessionMap.set(id,{
        rowNumber,
        session:{...sessionData,id,sessionName:csvObjectValue(row,'Session Name','Name','Title') || '',startedAt:null,endedAt:null,duprLocation:'',duprLocationCoordinates:null,duprMatch:null,participants:[]},
        matches:[],
        parseError:error.message || `Row ${rowNumber} contains invalid session data.`
      });
      rowErrors.set(id,error.message || 'Invalid session row.');
    }
  }

  const attendanceCsv = files.get('attendance.csv');
  if (attendanceCsv) {
    for (const row of csvTableObjects(attendanceCsv,'Attendance')) {
      const sessionId = csvObjectValue(row,'Session ID');
      const target = sessionMap.get(sessionId);
      if (!target) continue;
      const rowNumber = row.__rowNumber || 0;
      const person = readObject(row,'Participant Data JSON','Participant Data JSON');
      const id = csvObjectValue(row,'Attendance ID','Player ID','ID');
      const name = csvObjectValue(row,'Name','Player Name') || person.name || person.playerName || '';
      if (!name) continue;
      const valueMap = [
        ['registeredCloudId',['Registered Cloud ID','Cloud ID']],['ppmId',['PPM ID']],['nickname',['Nickname']],
        ['gender',['Gender']],['category',['Category']],['avatarId',['Avatar ID']],['duprId',['DUPR ID']],
        ['checkInTimestamp',['Check-in Timestamp','Check In Timestamp']],['queuedAt',['Queued At']],['waitingSince',['Waiting Since']],['checkedInAt',['Checked In At']]
      ];
      if (id && (person.id === undefined || person.id === null || person.id === '')) person.id = id;
      person.name = name;
      for (const [key,aliases] of valueMap) {
        const value = csvObjectValue(row,...aliases);
        if (value !== '') person[key] = value;
      }
      if (!person.checkInTimestamp) {
        const fallback = person.queuedAt ?? person.queued_at ?? person.waitingSince ?? person.waiting_since ?? person.checkedInAt ?? null;
        if (fallback !== null && fallback !== '') person.checkInTimestamp = fallback;
      }
      target.session.participants.push(person);
    }
  }

  const matchesByKey = new Map();
  const matchesCsv = files.get('matches.csv');
  if (matchesCsv) {
    for (const row of csvTableObjects(matchesCsv,'Matches')) {
      const sessionId = csvObjectValue(row,'Session ID');
      const target = sessionMap.get(sessionId);
      if (!target) continue;
      const rowNumber = row.__rowNumber || 0;
      const matchData = readObject(row,'Match Data JSON','Match Data JSON');
      const id = (csvObjectValue(row,'Match ID','ID') || matchData.id || `imported-match-${sessionId}-${rowNumber}`).slice(0,200);
      const numberOrNull = value => value === '' ? undefined : (Number.isFinite(Number(value)) ? Number(value) : value);
      const match = {
        ...matchData,
        id,
        sessionId,
        court:csvObjectValue(row,'Court','Court Name') || matchData.court || '',
        startedAt:csvObjectValue(row,'Started At') || matchData.startedAt || null,
        endedAt:csvObjectValue(row,'Ended At') || matchData.endedAt || null,
        duration:csvObjectValue(row,'Duration','Game Duration') || matchData.duration || '',
        score:csvObjectValue(row,'Score') || matchData.score || null,
        winner:csvObjectValue(row,'Winner') || matchData.winner || '',
        recordingMode:csvObjectValue(row,'Recording Mode') || matchData.recordingMode || '',
        type:csvObjectValue(row,'Match Type','Type') || matchData.type || 'Doubles',
        target:numberOrNull(csvObjectValue(row,'Target','Race Target')) ?? matchData.target,
        duprMatch:csvObjectValue(row,'DUPR Match') ? parseDuprFlag(csvObjectValue(row,'DUPR Match')) : matchData.duprMatch,
        team1Players:Array.isArray(matchData.team1Players) ? matchData.team1Players : [],
        team2Players:Array.isArray(matchData.team2Players) ? matchData.team2Players : []
      };
      if (!match.team1Names && Array.isArray(match.team1Players)) match.team1Names = match.team1Players.map(person => person?.name).filter(Boolean);
      if (!match.team2Names && Array.isArray(match.team2Players)) match.team2Names = match.team2Players.map(person => person?.name).filter(Boolean);
      matchesByKey.set(`${sessionId}|${id}`,match);
      target.matches.push(match);
    }
  }

  const matchPlayersCsv = files.get('match_players.csv');
  if (matchPlayersCsv) {
    const grouped = new Map();
    for (const row of csvTableObjects(matchPlayersCsv,'Match Players')) {
      const sessionId = csvObjectValue(row,'Session ID');
      const matchId = csvObjectValue(row,'Match ID');
      const teamRaw = csvObjectValue(row,'Team','Side').toLowerCase().replace(/[^a-z0-9]/g,'');
      const side = ['1','a','team1','teama','left'].includes(teamRaw) ? 'team1' : ['2','b','team2','teamb','right'].includes(teamRaw) ? 'team2' : '';
      if (!side) continue;
      const match = matchesByKey.get(`${sessionId}|${matchId}`);
      if (!match) continue;
      const snapshot = readObject(row,'Player Snapshot JSON','Player Snapshot JSON');
      const id = csvObjectValue(row,'Player ID','ID');
      const name = csvObjectValue(row,'Name','Player Name') || snapshot.name || '';
      if (!name) continue;
      const columns = [
        ['registeredCloudId',['Registered Cloud ID']],['ppmId',['PPM ID']],['nickname',['Nickname']],
        ['gender',['Gender']],['category',['Category']],['duprId',['DUPR ID']],['checkInTimestamp',['Check-in Timestamp']],
        ['queuedAt',['Queued At']],['waitingSince',['Waiting Since']]
      ];
      if (id && snapshot.id === undefined) snapshot.id = id;
      snapshot.name = name;
      for (const [key,aliases] of columns) { const value = csvObjectValue(row,...aliases); if (value !== '') snapshot[key] = value; }
      const key = `${sessionId}|${matchId}|${side}`;
      if (!grouped.has(key)) grouped.set(key,[]);
      grouped.get(key).push({order:Number(csvObjectValue(row,'Player Order','Order')) || 0,snapshot});
    }
    for (const [key,entries] of grouped) {
      const parts = key.split('|');
      const match = matchesByKey.get(`${parts[0]}|${parts[1]}`);
      if (!match) continue;
      match[`${parts[2]}Players`] = entries.sort((a,b) => a.order - b.order).map(entry => entry.snapshot);
      match[`${parts[2]}Names`] = match[`${parts[2]}Players`].map(person => String(person?.name || '')).filter(Boolean);
    }
  }

  const players = [];
  const registeredPlayersCsv = files.get('registered_players.csv');
  if (registeredPlayersCsv) {
    for (const row of csvTableObjects(registeredPlayersCsv,'Registered Players')) {
      const data = readObject(row,'Player Data JSON','Player Data JSON');
      const name = csvObjectValue(row,'Name') || data.name || '';
      if (!name) continue;
      const cloudId = csvObjectValue(row,'Cloud ID','Registered Cloud ID');
      const ppmId = csvObjectValue(row,'PPM ID');
      const duprId = csvObjectValue(row,'DUPR ID');
      const registeredAt = csvObjectValue(row,'Registered At');
      players.push({
        ...data,
        ...(cloudId ? {cloudId:Number.isFinite(Number(cloudId)) ? Number(cloudId) : cloudId} : {}),
        ...(ppmId ? {ppmId} : {}),
        name,
        ...(csvObjectValue(row,'Nickname') ? {nickname:csvObjectValue(row,'Nickname')} : {}),
        ...(csvObjectValue(row,'Gender') ? {gender:csvObjectValue(row,'Gender')} : {}),
        ...(csvObjectValue(row,'Category') ? {category:csvObjectValue(row,'Category')} : {}),
        ...(duprId ? {duprId} : {}),
        ...(registeredAt ? {registeredAt} : {})
      });
    }
  }
  return {rows:[...sessionMap.values()],players};
}

function analyzeSessionImportRows(rows) {
  const existingSessions = new Map(asArray(state.data?.sessions).map(session => [String(session.id || ''), session]));
  const seenIds = new Set();
  return rows.map(row => {
    const id = String(row.session.id || '').trim();
    if (row.parseError) return { ...row, status: 'invalid', reason: row.parseError };
    if (!row.session.sessionName) return { ...row, status: 'invalid', reason: 'Session name is required.' };
    if (!id) return { ...row, status: 'invalid', reason: 'Session ID is missing.' };
    const existing = existingSessions.get(id);
    if (existing?.isLive) return { ...row, status: 'invalid', reason: 'This session is still live. End it before importing its history.' };
    if (existing || seenIds.has(id)) {
      seenIds.add(id);
      return { ...row, status: 'merge', reason: existing ? 'Existing session · add missing records only.' : 'Repeated Session ID · rows will be combined.' };
    }
    seenIds.add(id);
    return { ...row, status: 'ready', reason: '' };
  });
}

function sessionImportRowsToApply(rows = pendingSessionImport?.rows) {
  return asArray(rows).filter(row => row.status === 'ready' || row.status === 'merge');
}

function sessionImportReviewMarkup() {
  const rows = asArray(pendingSessionImport?.rows);
  const ready = rows.filter(row => row.status === 'ready').length;
  const merge = rows.filter(row => row.status === 'merge').length;
  const invalid = rows.filter(row => row.status === 'invalid').length;
  const applyRows = sessionImportRowsToApply(rows);
  const totalPlayers = applyRows.reduce((sum, row) => sum + asArray(row.session.participants).length, 0);
  const totalMatches = applyRows.reduce((sum, row) => sum + asArray(row.matches).length, 0);
  const profileCount = asArray(pendingSessionImport?.players).length;
  const tableRows = rows.map((row, index) => {
    const playerCount = asArray(row.session.participants).length;
    const visualStatusClass = row.status === 'merge' ? 'duplicate' : row.status;
    const statusLabel = row.status === 'ready' ? 'Ready to import' : row.status === 'merge' ? `Merge · ${row.reason}` : `Invalid · ${row.reason}`;
    return `<tr class="session-import-row-${visualStatusClass}"><td class="session-import-index" aria-label="Row ${index + 1}">${index + 1}</td><td class="primary-cell session-import-name-cell"><strong class="session-import-name">${escapeHTML(row.session.sessionName || 'Unnamed session')}</strong><small class="session-import-id">${escapeHTML(row.session.id)}</small><span class="player-import-status ${row.status === 'ready' ? 'ready' : row.status === 'merge' ? 'duplicate' : 'invalid'}">${escapeHTML(statusLabel)}</span></td><td class="session-import-value-cell session-import-date" data-label="Date">${escapeHTML(row.session.startedAt ? fmtDate(row.session.startedAt) : '—')}</td><td class="session-import-value-cell session-import-count" data-label="Players"><strong>${playerCount}</strong></td><td class="session-import-value-cell session-import-count" data-label="Matches"><strong>${row.matches.length}</strong></td></tr>`;
  }).join('');
  return `<div class="player-import-layout session-import-layout"><div class="metric-grid session-import-summary"><div class="metric-tile"><span>New sessions</span><strong>${ready}</strong></div><div class="metric-tile"><span>Existing to merge</span><strong>${merge}</strong></div><div class="metric-tile"><span>Players to check</span><strong>${totalPlayers}</strong></div><div class="metric-tile"><span>Linked matches to check</span><strong>${totalMatches}</strong></div><div class="metric-tile"><span>Registered profiles</span><strong>${profileCount}</strong></div></div>${invalid ? `<div class="player-import-alert"><span class="player-import-alert-icon">${icon('info')}</span><div><strong>${invalid} invalid session row${invalid === 1 ? '' : 's'}</strong><span>Live sessions and rows without a valid session name or ID will not be imported.</span></div></div>` : ''}<div class="player-import-table-wrap"><table class="data-table session-import-table"><colgroup><col style="width:6%"><col style="width:39%"><col style="width:27%"><col style="width:14%"><col style="width:14%"></colgroup><thead><tr><th>#</th><th>Session</th><th>Date</th><th>Players</th><th>Matches</th></tr></thead><tbody>${tableRows}</tbody></table></div><div class="player-import-footer"><span>The bundle keeps each table separate. Player profiles match by Cloud ID / PPM ID first; imported names and supplied details update that same profile. Missing attendance and matches are added without duplicating existing records.</span><div><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-action="confirm-session-import" ${applyRows.length ? '' : 'disabled'}>${icon('upload')} Import / Merge ${applyRows.length} Row${applyRows.length === 1 ? '' : 's'}</button></div></div></div>`;
}
function openSessionImportReview(filename, rows, players = []) {
  pendingSessionImport = { filename, rows: analyzeSessionImportRows(rows), players: asArray(players) };
  modal('Import Open Play Sessions', sessionImportReviewMarkup(), { wide: true, className: 'player-import-modal session-import-modal', subtitle: `Review ${filename} before adding session history to your shared cloud.` });
}

function isSeparatedSessionCsvTable(text) {
  const headerRow = parseCsvRows(text)[0] || [];
  const headers = new Set(headerRow.map(normalizeCsvHeader));
  return ['sessiondatajson','participantdatajson','matchdatajson','playersnapshotjson','playerdatajson','attendanceid'].some(header => headers.has(header));
}

async function handleSessionCsvFile(file) {
  if (!file) return;
  const isZip = /\.zip$/i.test(file.name);
  const isCsv = /\.csv$/i.test(file.name) || /csv|comma-separated/i.test(file.type || '');
  if (!isZip && !isCsv) { toast('Choose an Open Play CSV file or a ZIP bundle of separate CSV tables.', 'error'); return; }
  if (file.size > 12 * 1024 * 1024) { toast('The CSV bundle is too large. Choose a file smaller than 12 MB.', 'error'); return; }
  try {
    let rows = [];
    let players = [];
    if (isZip) {
      const tables = await readCsvZipArchive(file);
      const parsed = parseSessionCsvBundle(tables);
      rows = parsed.rows;
      players = parsed.players;
    } else {
      // A v2 table is only one part of the bundle. Requiring the ZIP here
      // prevents a user from importing registered_players.csv as fake sessions
      // or silently dropping attendance and match-player tables.
      const csvText = await file.text();
      if (isSeparatedSessionCsvTable(csvText)) {
        throw new Error('This is one table from the separated CSV bundle. Please select the complete .zip bundle so Sessions, Attendance, Matches, Match Players, and Registered Players stay connected.');
      }
      // Keep compatibility with the original single-CSV format.
      rows = parseSessionImportCsv(csvText);
    }
    if (rows.length > 1000) throw new Error('A maximum of 1,000 session rows can be imported at one time.');
    const matchCount = rows.reduce((sum, row) => sum + asArray(row.matches).length, 0);
    const attendanceCount = rows.reduce((sum,row) => sum + asArray(row.session?.participants).length,0);
    if (matchCount > 10000) throw new Error('A maximum of 10,000 linked match rows can be imported at one time.');
    if (attendanceCount > 25000) throw new Error('A maximum of 25,000 attendance rows can be imported at one time.');
    if (players.length > 5000) throw new Error('A maximum of 5,000 registered player profiles can be imported at one time.');
    openSessionImportReview(file.name, rows, players);
  } catch (error) { toast(error.message || 'Unable to read this Open Play CSV bundle.', 'error'); }
}

async function confirmSessionImport(button) {
  const readyRows = sessionImportRowsToApply();
  if (!readyRows.length) return;
  button.disabled = true;
  button.innerHTML = 'Importing…';
  try {
    const sessions = readyRows.map(row => row.session);
    const matches = readyRows.flatMap(row => row.matches.map(match => ({ ...match, sessionId: row.session.id })));
    const response = await api('/api/organizer-dashboard/sessions/import', {
      method: 'POST',
      body: JSON.stringify({ sessions, matches, players:asArray(pendingSessionImport?.players) })
    });
    await refreshData({ silent: true });
    closeModal();
    pendingSessionImport = null;
    const createdCount = Number(response.importedCount) || 0;
    const mergedCount = Number(response.mergedSessionCount) || 0;
    const summary = [];
    if (createdCount) summary.push(`${createdCount} new session${createdCount === 1 ? '' : 's'} imported`);
    if (mergedCount) summary.push(`${mergedCount} existing session${mergedCount === 1 ? '' : 's'} checked / merged`);
    if (Number(response.importedPlayerCount)) summary.push(`${Number(response.importedPlayerCount)} registered player profile${Number(response.importedPlayerCount) === 1 ? '' : 's'} added`);
    if (Number(response.updatedPlayerCount)) summary.push(`${Number(response.updatedPlayerCount)} existing player profile${Number(response.updatedPlayerCount) === 1 ? '' : 's'} updated by ID`);
    if (Number(response.duplicatePlayerCount)) summary.push(`${Number(response.duplicatePlayerCount)} registered player profile${Number(response.duplicatePlayerCount) === 1 ? '' : 's'} matched`);
    if (Number(response.importedMatchCount)) summary.push(`${Number(response.importedMatchCount)} linked match${Number(response.importedMatchCount) === 1 ? '' : 'es'} added`);
    if (Number(response.enrichedMatchCount)) summary.push(`${Number(response.enrichedMatchCount)} existing match${Number(response.enrichedMatchCount) === 1 ? '' : 'es'} completed`);
    if (Number(response.duplicateMatchCount)) summary.push(`${Number(response.duplicateMatchCount)} match${Number(response.duplicateMatchCount) === 1 ? '' : 'es'} already existed`);
    if (Number(response.duplicateCount)) summary.push(`${Number(response.duplicateCount)} repeated CSV row${Number(response.duplicateCount) === 1 ? '' : 's'} combined`);
    if (Number(response.invalidCount)) summary.push(`${Number(response.invalidCount)} invalid row${Number(response.invalidCount) === 1 ? '' : 's'} skipped`);
    toast(summary.length ? summary.join(' · ') : 'Import checked. No new records were needed; saved data was kept.');
  } catch (error) {
    toast(error.message || 'Unable to import Open Play Sessions.', 'error');
    if (button.isConnected) { button.disabled = false; button.innerHTML = `${icon('upload')} Import / Merge ${readyRows.length} Row${readyRows.length === 1 ? '' : 's'}`; }
  }
}

function exportSessions() {
  const records = state.raw?.records || {};
  const archivedSessions = asArray(records.sessions);
  const attendanceBySession = records.attendanceBySession && typeof records.attendanceBySession === 'object' ? records.attendanceBySession : {};
  const sessions = asArray(state.data?.sessions).slice();
  const logs = asArray(state.data?.matches).map(match => ({
    ...(match?.raw && typeof match.raw === 'object' ? match.raw : match),
    id:match?.id ?? match?.raw?.id,
    sessionId:match?.sessionId ?? match?.raw?.sessionId
  })).filter(match => match && match.sessionId);
  const archiveById = new Map(archivedSessions.map(session => [String(session?.id || ''),session]));
  const knownSessionIds = new Set(sessions.map(session => String(session?.id || '').trim()).filter(Boolean));
  const orphanSessionIds = new Set([
    ...Object.entries(attendanceBySession).filter(([,people]) => asArray(people).length).map(([id]) => id),
    ...logs.map(match => String(match.sessionId || '').trim()).filter(Boolean)
  ]);
  for (const orphanId of orphanSessionIds) {
    if (!orphanId || knownSessionIds.has(orphanId)) continue;
    const orphanMatches = logs.filter(match => String(match.sessionId || '') === orphanId);
    const startedAt = sessionTimestampFromId(orphanId) || orphanMatches.find(match => match.startedAt)?.startedAt || null;
    const endedAt = orphanMatches.map(match => match.endedAt).filter(Boolean).sort().pop() || null;
    const hasAttendance = asArray(attendanceBySession[orphanId]).length > 0;
    const readableDate = startedAt ? fmtDate(startedAt) : '';
    const recoveredName = `${hasAttendance ? 'Recovered Attendance' : 'Recovered Open Play'}${readableDate ? ` — ${readableDate}` : ''}`;
    const duprFlags = orphanMatches.map(match => match.duprMatch).filter(value => typeof value === 'boolean');
    const rawRecoveredSession = {
      id:orphanId,
      sessionName:recoveredName,
      startedAt,
      endedAt,
      playerCount:asArray(attendanceBySession[orphanId]).length,
      matchCount:orphanMatches.length,
      duprMatch:duprFlags.length && duprFlags.every(value => value === duprFlags[0]) ? duprFlags[0] : null,
      status:'Completed',
      isLive:false,
      recoveredFromOrphanRecords:true
    };
    sessions.push({
      id:orphanId,title:recoveredName,sessionName:recoveredName,startedAt,endedAt,
      location:'',locationCoordinates:null,playerCount:rawRecoveredSession.playerCount,
      matchCount:rawRecoveredSession.matchCount,isLive:false,status:'Completed',
      attendees:[],raw:rawRecoveredSession
    });
    knownSessionIds.add(orphanId);
  }
  const cloneObject = value => value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : {};
  const stripKeys = (source, keys) => {
    const copy = cloneObject(source);
    for (const key of keys) delete copy[key];
    return copy;
  };
  const sessionRows = [];
  const attendanceRows = [];
  const matchRows = [];
  const matchPlayerRows = [];

  for (const session of sessions) {
    const id = String(session?.id || '').trim();
    if (!id) continue;
    const rawSession = cloneObject(session.raw || archiveById.get(id));
    const isLive = session.isLive === true || String(session.status || '').toLowerCase() === 'live';
    const title = String(session.title || session.sessionName || rawSession.sessionName || rawSession.name || 'Open Play Session');
    const startedAt = session.startedAt || rawSession.startedAt || rawSession.startDate || null;
    const endedAt = session.endedAt || rawSession.endedAt || rawSession.endDate || null;
    const location = String(session.location || rawSession.duprLocation || rawSession.location || '').trim();
    const coordinates = normalizeMapLocationCoordinates(session.locationCoordinates || rawSession.duprLocationCoordinates || rawSession.locationCoordinates);
    const duprMatch = typeof rawSession.duprMatch === 'boolean' ? rawSession.duprMatch : rankingSessionType(session) === 'DUPR';
    const sessionSource = {
      ...rawSession,
      id,
      sessionName:title,
      startedAt,
      endedAt,
      duprLocation:location,
      duprLocationCoordinates:coordinates || rawSession.duprLocationCoordinates || rawSession.locationCoordinates || null,
      duprMatch,
      playerCount:Number(session.playerCount) || Number(rawSession.playerCount) || 0,
      matchCount:Number(session.matchCount) || 0,
      status:isLive ? 'Live' : 'Completed',
      isLive
    };
    // Attendance and match participants are stored as their own normalized CSV tables.
    const sessionData = stripKeys(sessionSource,['participants','attendees','players','left','queue','logs','sessionActive','sessionEndedAt','sessionId']);
    sessionRows.push([
      id,title,startedAt || '',endedAt || '',location,coordinates?.lat ?? '',coordinates?.lon ?? '',duprMatch,
      isLive ? 'Live' : 'Completed',isLive,JSON.stringify(sessionData)
    ]);

    const sessionMatches = logs.filter(match => String(match.sessionId || '') === id);
    const livePlayers = isLive ? [...asArray(rawSession.players),...asArray(rawSession.left)] : [];
    const logPlayerSnapshots = sessionMatches.flatMap(match => [...asArray(match.team1Players),...asArray(match.team2Players)]);
    const attendeeSnapshots = mergeAttendanceSnapshots(
      asArray(attendanceBySession[id]),
      asArray(archiveById.get(id)?.participants),
      asArray(rawSession.participants),
      livePlayers,
      logPlayerSnapshots,
      asArray(session.attendees)
    );
    attendeeSnapshots.forEach((person,index) => {
      if (!person || !String(person.name || person.playerName || '').trim()) return;
      const checkIn = attendanceCheckInValue(person);
      const personData = cloneObject(person);
      if ((personData.checkInTimestamp === undefined || personData.checkInTimestamp === null || personData.checkInTimestamp === '') && checkIn !== null && checkIn !== '') {
        personData.checkInTimestamp = checkIn;
      }
      if ((personData.queuedAt === undefined || personData.queuedAt === null || personData.queuedAt === '') && checkIn !== null && checkIn !== '') {
        personData.queuedAt = checkIn;
      }
      attendanceRows.push([
        id,
        person.id ?? person._attendanceKey ?? `attendance-${index + 1}`,
        person.registeredCloudId || person.registrationCloudId || person.cloudId || person.playerId || '',
        person.ppmId || person.registeredPlayerId || '',
        person.name || person.playerName || person.displayName || '',
        person.nickname || '',person.gender || person.sex || '',person.category || '',person.avatarId || '',
        person.duprId || person.duprID || person.dupr_id || person.dupr || '',
        checkIn ?? '',person.queuedAt ?? person.queued_at ?? '',person.waitingSince ?? person.waiting_since ?? '',
        person.checkedInAt || person.checked_in_at || '',JSON.stringify(personData)
      ]);
    });

    sessionMatches.forEach((match,matchIndex) => {
      const matchId = String(match.id ?? match.matchId ?? `match-${matchIndex + 1}`);
      const matchData = stripKeys(match,['team1Players','team2Players']);
      const court = match.court || match.courtName || (match.courtNumber ? `Court ${match.courtNumber}` : '');
      matchRows.push([
        id,matchId,court,match.startedAt || '',match.endedAt || '',match.duration || '',match.score || '',
        match.winner || '',match.recordingMode || '',match.type || match.matchType || 'Doubles',match.target ?? '',
        match.duprMatch === true,JSON.stringify(matchData)
      ]);
      for (const side of ['team1','team2']) {
        const snapshotList = asArray(match[`${side}Players`]);
        const ids = asArray(match[`${side}Ids`]);
        const names = asArray(match[`${side}Names`]);
        const count = Math.max(snapshotList.length,ids.length,names.length);
        for (let index = 0; index < count; index += 1) {
          const snapshot = snapshotList[index] && typeof snapshotList[index] === 'object'
            ? cloneObject(snapshotList[index])
            : {id:ids[index] ?? '',name:names[index] || ''};
          if (!snapshot.name && names[index]) snapshot.name = names[index];
          if ((snapshot.id === undefined || snapshot.id === null || snapshot.id === '') && ids[index] !== undefined) snapshot.id = ids[index];
          if (!String(snapshot.name || '').trim()) continue;
          const checkIn = attendanceCheckInValue(snapshot);
          matchPlayerRows.push([
            id,matchId,side,index + 1,snapshot.id ?? '',
            snapshot.registeredCloudId || snapshot.registrationCloudId || snapshot.cloudId || snapshot.playerId || '',
            snapshot.ppmId || snapshot.registeredPlayerId || '',snapshot.name || '',snapshot.nickname || '',
            snapshot.gender || snapshot.sex || '',snapshot.category || '',snapshot.duprId || snapshot.duprID || snapshot.dupr_id || '',
            checkIn ?? '',snapshot.queuedAt ?? snapshot.queued_at ?? '',snapshot.waitingSince ?? snapshot.waiting_since ?? '',
            JSON.stringify(snapshot)
          ]);
        }
      }
    });
  }

  const registeredPlayers = asArray(records.players).length
    ? asArray(records.players)
    : asArray(state.data?.players).filter(player => !player.historicalOnly).map(player => player.raw || player);
  const registeredPlayerRows = registeredPlayers.filter(player => player && !player.historicalOnly && String(player.name || '').trim()).map(player => [
    player.cloudId ?? player.id ?? '',player.ppmId || player.registeredPlayerId || '',player.name || '',player.nickname || '',
    player.gender || '',player.category || '',player.duprId || player.duprID || player.dupr_id || '',
    player.registeredAt || player.registered_at || player.createdAt || player.created_at || '',JSON.stringify(stripKeys(player,['password','passwordHash','passwordEncrypted']))
  ]);

  const files = [
    {name:'sessions.csv',content:serializeCsvText(['Session ID','Session Name','Started At','Ended At','Location','Latitude','Longitude','DUPR Match','Status','Is Live','Session Data JSON'],sessionRows)},
    {name:'attendance.csv',content:serializeCsvText(['Session ID','Attendance ID','Registered Cloud ID','PPM ID','Name','Nickname','Gender','Category','Avatar ID','DUPR ID','Check-in Timestamp','Queued At','Waiting Since','Checked In At','Participant Data JSON'],attendanceRows)},
    {name:'matches.csv',content:serializeCsvText(['Session ID','Match ID','Court','Started At','Ended At','Duration','Score','Winner','Recording Mode','Match Type','Target','DUPR Match','Match Data JSON'],matchRows)},
    {name:'match_players.csv',content:serializeCsvText(['Session ID','Match ID','Team','Player Order','Player ID','Registered Cloud ID','PPM ID','Name','Nickname','Gender','Category','DUPR ID','Check-in Timestamp','Queued At','Waiting Since','Player Snapshot JSON'],matchPlayerRows)},
    {name:'registered_players.csv',content:serializeCsvText(['Cloud ID','PPM ID','Name','Nickname','Gender','Category','DUPR ID','Registered At','Player Data JSON'],registeredPlayerRows)},
    {name:'manifest.json',content:JSON.stringify({format:'Pickle Point Match Open Play CSV Bundle',version:2,exportedAt:new Date().toISOString(),tables:[{file:'sessions.csv',primaryKey:'Session ID'},{file:'attendance.csv',primaryKey:'Attendance ID',foreignKeys:{'Session ID':'sessions.csv.Session ID'},preserves:['Check-in Timestamp','Queued At','Waiting Since']},{file:'matches.csv',primaryKey:'Session ID + Match ID',foreignKeys:{'Session ID':'sessions.csv.Session ID'},preserves:['Started At','Ended At','Duration','Score','Winner']},{file:'match_players.csv',primaryKey:'Session ID + Match ID + Team + Player Order',foreignKeys:{'Session ID':'sessions.csv.Session ID','Session ID + Match ID':'matches.csv'},preserves:['Check-in Timestamp','Queued At','Waiting Since']},{file:'registered_players.csv',primaryKey:'Cloud ID / PPM ID'}]},null,2)}
  ];
  downloadCsvZip('pickle-point-match-open-play-session-csv-bundle.zip',files);
  toast(`Exported ${sessions.length} session${sessions.length === 1 ? '' : 's'} in 5 separate CSV tables: sessions, attendance, matches, match players, and registered players.`);
}

function exportPlayers() {
  downloadCSV('husay-dinkers-players.csv', ['Cloud ID', 'PPM ID', 'Name', 'Nickname', 'Category', 'Gender', 'DUPR ID', 'Self Rating', 'Matches', 'Wins', 'Losses', 'Attendance'], state.data.players.filter(p => !p.historicalOnly).map(player => {
    const raw = player.raw || player;
    const genericId = raw.playerId ?? raw.id ?? player.id ?? '';
    const cloudId = raw.cloudId ?? raw.registeredCloudId ?? raw.registrationCloudId ?? (normalizePlayerImportPpmId(genericId) ? '' : genericId);
    const ppmId = raw.ppmId || raw.registeredPlayerId || normalizePlayerImportPpmId(raw.playerId) || normalizePlayerImportPpmId(raw.id) || player.ppmId || '';
    const s = playerStats(player);
    return [cloudId, ppmId, player.name, player.nickname, player.category, player.gender, player.duprId, player.selfRating, s.matches, s.wins, s.losses, s.attendance];
  }));
}
// DUPR's official match-import CSV template: keep all 27 columns in this exact order.
const DUPR_EXPORT_COLUMNS = ['matchType','event','date','playerA1','playerA1DuprId','playerA1ExternalId','playerA2','playerA2DuprId','playerA2ExternalId','playerB1','playerB1DuprId','playerB1ExternalId','playerB2','playerB2DuprId','playerB2ExternalId','teamAGame1','teamBGame1','teamAGame2','teamBGame2','teamAGame3','teamBGame3','teamAGame4','teamBGame4','teamAGame5','teamBGame5','scoreType','location'];
function matchIsDupr(match, session) {
  const log = match?.raw || {};
  const sessionRaw = session?.raw || {};
  // An explicit match flag is the most specific source and remains
  // authoritative inside a mixed session.
  if (typeof log.duprMatch === 'boolean') return log.duprMatch;
  const matchName = String(log.sessionName || '').trim();
  const sessionNames = [sessionRaw.sessionName, sessionRaw.name, session?.sessionName, session?.title]
    .map(value => String(value || '').trim()).filter(Boolean);
  const hasNonDuprMarker = /^\(NON[\s-]+DUPR\s+MATCH\)/i.test(matchName)
    || sessionNames.some(value => /^\(NON[\s-]+DUPR\s+MATCH\)/i.test(value));
  if (hasNonDuprMarker) return false;
  // The saved session boolean takes precedence over old/inherited title text;
  // otherwise legacy titles can make every option look like a DUPR session.
  if (typeof sessionRaw.duprMatch === 'boolean') return sessionRaw.duprMatch;
  if (typeof session?.duprMatch === 'boolean') return session.duprMatch;
  if (/^\(DUPR\s+MATCH\)/i.test(matchName)) return true;
  if (sessionNames.some(value => /^\(DUPR\s+MATCH\)/i.test(value))) return true;
  return false;
}
function matchDuprPlayer(match, side, index) {
  const log = match.raw || {};
  const snapshots = asArray(log[`${side}Players`]);
  const ids = asArray(log[`${side}Ids`]);
  const names = side === 'team1' ? match.teamANames : match.teamBNames;
  const snapshot = snapshots[index] || {};
  const name = String(snapshot.name || names[index] || '').trim();
  const id = snapshot.id ?? snapshot.playerId ?? ids[index] ?? '';
  const cloudId = String(snapshot.cloudId || snapshot.registeredCloudId || '');
  const registered = state.data.players.find(player =>
    (cloudId && player.cloudId === cloudId) ||
    (id !== '' && (player.id === String(id) || player.cloudId === String(id))) ||
    normalizeName(player.name) === normalizeName(name)
  );
  // A player's DUPR rating is not their DUPR ID. Only use ID-specific
  // fields, then normalize the identifier to the format expected by DUPR.
  const duprId = normalizeDuprId(registered?.duprId || snapshot.duprId || snapshot.duprID || snapshot.dupr_id || '');
  return { name, duprId };
}
function duprRowForMatch(match, knownSession = null) {
  const sessionId = String(match?.sessionId ?? '');
  const session = knownSession || state.data.sessions.find(item => String(item.id) === sessionId);
  if (!session) return { row: null, reason: 'noSession', players: [] };

  const teamANames = asArray(match.teamANames);
  const teamBNames = asArray(match.teamBNames);
  const teamA = teamANames.map((_, index) => matchDuprPlayer(match, 'team1', index));
  const teamB = teamBNames.map((_, index) => matchDuprPlayer(match, 'team2', index));
  const players = [...teamA, ...teamB];

  if (!matchIsDupr(match, session)) return { row: null, reason: 'nonDupr', players };

  const log = match.raw || {};
  const type = String(log.type || match.type || (teamANames.length === 1 ? 'Singles' : 'Doubles')).toLowerCase();
  const singles = type.includes('single');
  if (!singles && !type.includes('double')) return { row: null, reason: 'incomplete', players };
  const expected = singles ? 1 : 2;
  if (teamA.length !== expected || teamB.length !== expected || players.some(player => !player.name)) {
    return { row: null, reason: 'incomplete', players };
  }

  const missingDuprPlayers = players.filter(player => !player.duprId);

  // Use the same score parser as Match Records so every supported saved
  // score separator (hyphen, en dash, or colon) maps to numeric DUPR cells.
  const parsedScore = scoreParts(log);
  if (String(log.recordingMode || '').toLowerCase() === 'win-only'
    || !parsedScore.isScored
    || parsedScore.scoreA === parsedScore.scoreB) {
    return { row: null, reason: 'unscored', players };
  }

  const sessionRaw = session.raw || {};
  const event = rankingSessionTitle(session) || 'Open Play';
  const playedAtSource = log.endedAt || log.startedAt || sessionRaw.endedAt || sessionRaw.startedAt || match.playedAt || '';
  const playedAt = new Date(playedAtSource);
  const dateFromTimestamp = Number.isNaN(playedAt.getTime())
    ? ''
    : `${playedAt.getFullYear()}-${String(playedAt.getMonth() + 1).padStart(2, '0')}-${String(playedAt.getDate()).padStart(2, '0')}`;
  const date = dateFromTimestamp || String(match.date || session.date || '').trim().match(/^\d{4}-\d{2}-\d{2}$/)?.[0] || '';
  const row = {
    matchType: singles ? 'S' : 'D', event, date,
    playerA1: teamA[0]?.name || '', playerA1DuprId: teamA[0]?.duprId || '', playerA1ExternalId: '',
    playerA2: teamA[1]?.name || '', playerA2DuprId: teamA[1]?.duprId || '', playerA2ExternalId: '',
    playerB1: teamB[0]?.name || '', playerB1DuprId: teamB[0]?.duprId || '', playerB1ExternalId: '',
    playerB2: teamB[1]?.name || '', playerB2DuprId: teamB[1]?.duprId || '', playerB2ExternalId: '',
    teamAGame1: parsedScore.scoreA, teamBGame1: parsedScore.scoreB,
    teamAGame2: '', teamBGame2: '', teamAGame3: '', teamBGame3: '', teamAGame4: '', teamBGame4: '', teamAGame5: '', teamBGame5: '',
    scoreType: duprMatchScoreType(match),
    location: String(sessionRaw.duprLocation || sessionRaw.location || session.location || sessionRaw.venue || '').trim()
  };
  if (missingDuprPlayers.length) return { row, reason: 'missingDupr', players, missingDuprPlayers };
  return { row, reason: '', players };
}
const DUPR_SCORE_TYPES = ['Sideout', 'Rally'];
function duprMatchScoreType(match) {
  const log = match?.raw || {};
  const recordedType = String(log.scoreType || '').trim().toLowerCase();
  return recordedType.includes('rally') || Number(log.target) === 21 ? 'Rally' : 'Sideout';
}
function duprExportScoreTypes() {
  return [...DUPR_SCORE_TYPES];
}
function duprExportSessions() {
  const matchesBySession = new Map();
  asArray(state.data?.matches).forEach(match => {
    const id = String(match.sessionId ?? '');
    if (!id) return;
    if (!matchesBySession.has(id)) matchesBySession.set(id, []);
    matchesBySession.get(id).push(match);
  });
  return asArray(state.data?.sessions).map(session => {
    const matches = matchesBySession.get(String(session.id)) || [];
    const duprMatchCount = matches.filter(match => matchIsDupr(match, session)).length;
    return { ...session, exportMatchCount: duprMatchCount, sessionMatchCount: matches.length };
  }).filter(session => rankingSessionType(session) !== 'NON-DUPR' && session.exportMatchCount > 0);
}
function duprExportItems(sessionId = pendingDuprExport?.sessionId, applyScoreType = true) {
  const session = asArray(state.data?.sessions).find(item => String(item.id) === String(sessionId || ''));
  if (!session || rankingSessionType(session) === 'NON-DUPR') return [];
  const scoreType = applyScoreType ? String(pendingDuprExport?.scoreType || 'Sideout') : 'all';
  return asArray(state.data?.matches)
    .filter(match => String(match.sessionId ?? '') === String(session.id))
    .filter(match => scoreType === 'all' || normalizeName(duprMatchScoreType(match)) === normalizeName(scoreType))
    .map(match => ({ match, assessment: duprRowForMatch(match, session) }));
}
function duprExportCounts(items = duprExportItems()) {
  const counts = { all: items.length, ready: 0, missing: 0, excluded: 0 };
  items.forEach(({ assessment }) => {
    if (!assessment.reason) counts.ready += 1;
    else if (assessment.reason === 'missingDupr') counts.missing += 1;
    else counts.excluded += 1;
  });
  return counts;
}
function duprExportSessionSummaryMarkup() {
  const items = duprExportItems();
  const counts = duprExportCounts(items);
  return `<div class="dupr-export-session-stats" aria-label="Selected session match counts">
    <span><strong>${counts.all}</strong> Total matches</span>
    <span class="is-ready"><strong>${counts.ready}</strong> Ready</span>
    <span class="is-missing"><strong>${counts.missing}</strong> Missing DUPR</span>
    <span><strong>${counts.excluded}</strong> Excluded</span>
  </div>`;
}
function duprExportFilterTabsMarkup() {
  const items = duprExportItems();
  const counts = duprExportCounts(items);
  const filter = pendingDuprExport?.filter || 'all';
  return [
    ['all', `All (${counts.all})`],
    ['ready', `Ready (${counts.ready})`],
    ['missing', `Missing DUPR (${counts.missing})`],
    ['excluded', `Excluded (${counts.excluded})`]
  ].map(([key, label]) => `<button type="button" class="player-import-tab ${filter === key ? 'is-active' : ''}" data-dupr-export-filter="${key}" aria-pressed="${filter === key}">${label}</button>`).join('');
}
function duprExportNoticeMarkup() {
  const items = duprExportItems();
  const counts = duprExportCounts(items);
  if (counts.missing) {
    return `<div class="player-import-alert dupr-export-alert"><span class="player-import-alert-icon">${icon('info')}</span><div><strong>${counts.missing} DUPR match${counts.missing === 1 ? '' : 'es'} ${counts.missing === 1 ? 'has' : 'have'} missing player DUPR ID${counts.missing === 1 ? '' : 's'}</strong><span>These matches will be included in the CSV with blank DUPR ID fields so you can correct them in the exported file.</span></div></div>`;
  }
  if (counts.ready) {
    return `<div class="player-import-success-note dupr-export-success">${icon('check')} All ${counts.ready} exportable match${counts.ready === 1 ? '' : 'es'} in this session have the required player DUPR IDs.</div>`;
  }
  return `<div class="player-import-alert dupr-export-alert"><span class="player-import-alert-icon">${icon('info')}</span><div><strong>No DUPR matches are exportable with the current filters.</strong><span>Only DUPR sessions and DUPR matches with a valid score and complete player lineups can be exported. Non-DUPR, win-only, and incomplete records are excluded.</span></div></div>`;
}
function duprExportStatusDetails(assessment) {
  const reason = assessment.reason;
  if (!reason) return { label: 'Ready', className: 'ready', rowClass: '', filterStatus: 'ready', detail: 'All players have DUPR IDs; scored match is ready to export.' };
  if (reason === 'missingDupr') {
    const names = asArray(assessment.missingDuprPlayers).map(player => player.name || 'Unnamed player');
    return { label: 'Missing DUPR', className: 'invalid', rowClass: 'player-import-row-invalid', filterStatus: 'missing', detail: `Missing DUPR ID: ${names.join(', ')}` };
  }
  if (reason === 'nonDupr') return { label: 'Non-DUPR', className: 'duplicate', rowClass: 'player-import-row-duplicate', filterStatus: 'excluded', detail: 'This match is marked as Non-DUPR.' };
  if (reason === 'unscored') return { label: 'No score', className: 'duplicate', rowClass: 'player-import-row-duplicate', filterStatus: 'excluded', detail: 'A valid scored result is required; win-only records are excluded.' };
  if (reason === 'noSession') return { label: 'No session', className: 'invalid', rowClass: 'player-import-row-invalid', filterStatus: 'excluded', detail: 'The linked session could not be found.' };
  return { label: 'Incomplete', className: 'invalid', rowClass: 'player-import-row-invalid', filterStatus: 'excluded', detail: 'Check that the match type and player lineup are complete.' };
}
function duprExportTableMarkup() {
  const items = duprExportItems();
  if (!items.length) {
    return `<div class="dupr-export-empty">No match records are linked to this session.</div>`;
  }
  const tableRows = items.map(({ match, assessment }, index) => {
    const status = duprExportStatusDetails(assessment);
    const players = asArray(assessment.players);
    const teamACount = asArray(match.teamANames).length;
    const teamA = players.slice(0, teamACount);
    const teamB = players.slice(teamACount);
    const playerAt = (list, playerIndex) => list[playerIndex] || { name: '', duprId: '' };
    const playerCell = player => {
      const name = String(player?.name || '').trim();
      const duprId = String(player?.duprId || '').trim();
      const missing = !duprId;
      return {
        name: name || '—',
        id: duprId || (name ? 'MISSING' : '—'),
        missing: Boolean(name && missing),
        nameTitle: name || 'No player recorded'
      };
    };
    const a1 = playerCell(playerAt(teamA, 0));
    const a2 = playerCell(playerAt(teamA, 1));
    const b1 = playerCell(playerAt(teamB, 0));
    const b2 = playerCell(playerAt(teamB, 1));
    const typeSource = String(match.raw?.type || match.type || '').toLowerCase();
    const typeCode = assessment.row?.matchType || (typeSource.includes('single') || teamACount === 1 ? 'S' : 'D');
    const dateValue = String(match.date || assessment.row?.date || '—');
    const parsedScore = String(match.raw?.score || match.scoreLabel || '').match(/(\d+)\s*[-–:]\s*(\d+)/);
    const scoreA = Number.isFinite(Number(match.scoreA)) && match.scoreA !== null && match.scoreA !== ''
      ? Number(match.scoreA) : (parsedScore ? Number(parsedScore[1]) : null);
    const scoreB = Number.isFinite(Number(match.scoreB)) && match.scoreB !== null && match.scoreB !== ''
      ? Number(match.scoreB) : (parsedScore ? Number(parsedScore[2]) : null);
    const scoreAValue = scoreA === null ? '—' : String(scoreA);
    const scoreBValue = scoreB === null ? '—' : String(scoreB);
    const searchText = normalizeName([
      typeCode, dateValue, match.courtName, match.scoreLabel,
      a1.name, a1.id, a2.name, a2.id, b1.name, b1.id, b2.name, b2.id,
      status.label, status.detail
    ].join(' '));
    const cell = player => `<td class="dupr-export-player-name" title="${escapeHTML(player.nameTitle)}"><span>${escapeHTML(player.name)}</span></td><td class="dupr-export-id-cell"><span class="dupr-export-id ${player.missing ? 'is-missing' : ''}" title="${player.missing ? 'Missing player DUPR ID' : 'DUPR ID'}">${escapeHTML(player.id)}</span></td>`;
    return `<tr class="${status.rowClass}" data-dupr-export-row="true" data-filter-status="${status.filterStatus}" data-search="${escapeHTML(searchText)}" title="${escapeHTML(status.detail)}">
      <td class="dupr-export-row-number">${index + 1}</td>
      <td class="dupr-export-type"><span>${escapeHTML(typeCode)}</span></td>
      <td class="dupr-export-date">${escapeHTML(dateValue)}</td>
      ${cell(a1)}
      ${cell(a2)}
      ${cell(b1)}
      ${cell(b2)}
      <td class="dupr-export-score dupr-export-score-a">${escapeHTML(scoreAValue)}</td>
      <td class="dupr-export-score dupr-export-score-b">${escapeHTML(scoreBValue)}</td>
    </tr>`;
  }).join('');
  return `<div class="player-import-table-wrap dupr-export-table-wrap"><table class="data-table player-import-table dupr-export-table"><colgroup>
    <col style="width:3%"><col style="width:4%"><col style="width:9%">
    <col style="width:11%"><col style="width:7%"><col style="width:11%"><col style="width:7%">
    <col style="width:11%"><col style="width:7%"><col style="width:11%"><col style="width:7%">
    <col style="width:6%"><col style="width:6%">
  </colgroup><thead><tr><th>#</th><th>TYPE</th><th>DATE</th><th>PLAYER A1</th><th>DUPR ID</th><th>PLAYER A2</th><th>DUPR ID</th><th>PLAYER B1</th><th>DUPR ID</th><th>PLAYER B2</th><th>DUPR ID</th><th>A</th><th>B</th></tr></thead><tbody>${tableRows}<tr class="player-import-empty-row dupr-export-empty-row" hidden><td colspan="13">No matches match your search or selected filter.</td></tr></tbody></table></div>`;
}
function duprExportFooterMarkup() {
  const items = duprExportItems();
  const counts = duprExportCounts(items);
  const exportable = counts.ready + counts.missing;
  const session = asArray(state.data?.sessions).find(item => String(item.id) === String(pendingDuprExport?.sessionId || ''));
  const sessionTitle = session ? rankingSessionTitle(session) : 'selected session';
  return `<span><strong>${exportable} DUPR match${exportable === 1 ? '' : 'es'}</strong> from <strong>${escapeHTML(sessionTitle)}</strong> will be exported, including matches with missing DUPR IDs. Non-DUPR and incomplete records are excluded.</span><div><button type="button" class="btn" data-action="close-modal">Close</button><button type="button" class="btn btn-primary" data-action="confirm-dupr-export" ${exportable ? '' : 'disabled'}>${icon('download')} Export ${exportable} DUPR Match${exportable === 1 ? '' : 'es'}</button></div>`;
}
function duprExportReviewMarkup() {
  const sessions = duprExportSessions();
  const selectedSession = sessions.find(session => String(session.id) === String(pendingDuprExport?.sessionId || ''));
  const counts = duprExportCounts(duprExportItems(selectedSession?.id));
  const options = sessions.map(session => {
    const dateLabel = session.date ? ` · ${fmtDate(session.date)}` : '';
    const sessionLabel = `(${rankingSessionType(session)}) ${rankingSessionTitle(session)}`;
    return `<option value="${escapeHTML(session.id)}" ${selectedSession && String(selectedSession.id) === String(session.id) ? 'selected' : ''}>${escapeHTML(sessionLabel)}${dateLabel} · ${session.exportMatchCount} DUPR match${session.exportMatchCount === 1 ? '' : 'es'}</option>`;
  }).join('');
  const scoreTypes = duprExportScoreTypes(selectedSession?.id);
  const selectedScoreType = DUPR_SCORE_TYPES.includes(String(pendingDuprExport?.scoreType || 'Sideout'))
    ? String(pendingDuprExport?.scoreType || 'Sideout') : 'Sideout';
  const scoreTypeOptions = scoreTypes.map(type => `<option value="${escapeHTML(type)}" ${selectedScoreType === type ? 'selected' : ''}>${escapeHTML(type)}</option>`).join('');
  return `<div class="player-import-layout dupr-export-layout">
    <div class="dupr-export-sessionbar">
      <div class="dupr-export-session-copy"><strong>Choose DUPR session</strong><small>Only DUPR sessions and DUPR matches can be exported. Missing DUPR IDs remain blank in the CSV.</small></div>
      <div class="dupr-export-control-group"><label for="duprExportSessionSelect">Filter Session</label><select class="select-control dupr-export-session-select" id="duprExportSessionSelect" aria-label="Filter session to export" ${sessions.length ? '' : 'disabled'}>${options || '<option value="">No DUPR sessions with matches</option>'}</select></div>
      <div class="dupr-export-control-group dupr-export-scoretype-group"><label for="duprExportScoreTypeSelect">Score Type</label><select class="select-control dupr-export-scoretype-select" id="duprExportScoreTypeSelect" aria-label="Filter by DUPR score type">${scoreTypeOptions}</select></div>
      <div id="duprExportSessionSummary">${duprExportSessionSummaryMarkup()}</div>
    </div>
    <div class="player-import-filterbar"><div class="player-import-tabs" id="duprExportFilterbar" role="group" aria-label="Filter DUPR export matches">${duprExportFilterTabsMarkup()}</div></div>
    <div class="player-import-searchbar">
      <label class="player-import-search" for="duprExportSearch">${icon('search')}<input id="duprExportSearch" type="search" autocomplete="off" placeholder="Search players, DUPR ID, court or score…" value="${escapeHTML(pendingDuprExport?.query || '')}"></label>
      <div class="player-import-meta"><strong>${counts.all} session match${counts.all === 1 ? '' : 'es'}</strong><span class="dupr-export-visible-count">Showing ${counts.all} of ${counts.all} matches</span></div>
    </div>
    <div id="duprExportNotice">${duprExportNoticeMarkup()}</div>
    <div id="duprExportTableContainer">${duprExportTableMarkup()}</div>
    <div id="duprExportFooter" class="player-import-footer dupr-export-footer">${duprExportFooterMarkup()}</div>
  </div>`;
}
function applyDuprExportPreviewFilters() {
  const root = $('#modalRoot');
  if (!root || !pendingDuprExport) return;
  const search = normalizeName($('#duprExportSearch', root)?.value || '');
  const selectedFilter = pendingDuprExport.filter || 'all';
  const rows = $$('[data-dupr-export-row]', root);
  let visibleCount = 0;
  rows.forEach(row => {
    const status = row.dataset.filterStatus || 'excluded';
    const matchesFilter = selectedFilter === 'all' || (selectedFilter === 'excluded' ? status === 'excluded' : status === selectedFilter);
    const matchesSearch = !search || String(row.dataset.search || '').includes(search);
    const visible = matchesFilter && matchesSearch;
    row.hidden = !visible;
    if (visible) visibleCount += 1;
  });
  const countLabel = $('.dupr-export-visible-count', root);
  if (countLabel) countLabel.textContent = `Showing ${visibleCount} of ${rows.length} matches`;
  const emptyRow = $('.dupr-export-empty-row', root);
  if (emptyRow) emptyRow.hidden = visibleCount !== 0;
  $$('[data-dupr-export-filter]', root).forEach(button => {
    const active = button.dataset.duprExportFilter === selectedFilter;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}
function refreshDuprExportSessionPreview({ resetView = false } = {}) {
  if (!pendingDuprExport) return;
  const summary = $('#duprExportSessionSummary');
  const filterbar = $('#duprExportFilterbar');
  const search = $('#duprExportSearch');
  const meta = $('.dupr-export-visible-count');
  const notice = $('#duprExportNotice');
  const table = $('#duprExportTableContainer');
  const footer = $('#duprExportFooter');
  const session = asArray(state.data?.sessions).find(item => String(item.id) === String(pendingDuprExport.sessionId || ''));
  const scoreTypeSelect = $('#duprExportScoreTypeSelect');
  if (scoreTypeSelect && session) {
    const availableTypes = duprExportScoreTypes(session.id);
    const requestedType = String(pendingDuprExport.scoreType || 'Sideout');
    const currentType = DUPR_SCORE_TYPES.includes(requestedType) ? requestedType : 'Sideout';
    pendingDuprExport.scoreType = currentType;
    scoreTypeSelect.innerHTML = availableTypes.map(type => `<option value="${escapeHTML(type)}" ${type === currentType ? 'selected' : ''}>${escapeHTML(type)}</option>`).join('');
    scoreTypeSelect.disabled = false;
    const customSelect = customSelectInstances.get(scoreTypeSelect);
    if (customSelect) syncCustomSelect(customSelect);
  }
  if (resetView) {
    pendingDuprExport.filter = 'all';
    pendingDuprExport.query = '';
    if (search) search.value = '';
  }
  const items = duprExportItems();
  const counts = duprExportCounts(items);
  if (summary) summary.innerHTML = duprExportSessionSummaryMarkup();
  if (filterbar) filterbar.innerHTML = duprExportFilterTabsMarkup();
  const metaStrong = $('.player-import-meta strong', $('#modalRoot'));
  if (metaStrong) metaStrong.textContent = `${counts.all} session match${counts.all === 1 ? '' : 'es'}`;
  if (meta) meta.textContent = `Showing ${counts.all} of ${counts.all} matches`;
  if (notice) notice.innerHTML = duprExportNoticeMarkup();
  if (table) table.innerHTML = duprExportTableMarkup();
  if (footer) footer.innerHTML = duprExportFooterMarkup();
  applyDuprExportPreviewFilters();
}
function openDuprExportReview() {
  const sessions = duprExportSessions();
  const currentFilterSessionId = currentRankingSessionId();
  const preferred = sessions.find(session => String(session.id) === String(currentFilterSessionId || ''));
  pendingDuprExport = { sessionId: String((preferred || sessions[0])?.id || ''), filter: 'all', query: '', scoreType: 'Sideout' };
  modal('Export DUPR CSV', duprExportReviewMarkup(), {
    wide: true,
    className: 'player-import-modal dupr-export-modal',
    subtitle: 'Review matches by session and check missing player DUPR IDs before exporting.'
  });
}
function exportDuprMatches() {
  const session = asArray(state.data?.sessions).find(item => String(item.id) === String(pendingDuprExport?.sessionId || ''));
  if (!session) {
    toast('Choose a session with match records before exporting.', 'error');
    return;
  }
  if (rankingSessionType(session) === 'NON-DUPR') {
    toast('Non-DUPR sessions cannot be exported. Choose a DUPR session.', 'error');
    return;
  }
  const selectedScoreType = String(pendingDuprExport?.scoreType || 'Sideout');
  const results = duprExportItems(session.id).filter(({ match }) => matchIsDupr(match, session)
    && normalizeName(duprMatchScoreType(match)) === normalizeName(selectedScoreType))
    .map(item => item.assessment);
  const rows = results.filter(result => result.row && (result.reason === '' || result.reason === 'missingDupr')).map(result => result.row);
  if (!rows.length) {
    toast('This DUPR session has no exportable scored matches for the selected score type.', 'error');
    return;
  }
  const safeSessionName = String(rankingSessionTitle(session) || 'session').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'session';
  downloadCSV(`husay-dinkers-dupr-${safeSessionName}.csv`, DUPR_EXPORT_COLUMNS, rows.map(row => DUPR_EXPORT_COLUMNS.map(column => row[column])));
  closeModal();
  toast(`Downloaded ${rows.length} DUPR match${rows.length === 1 ? '' : 'es'} from “${session.title || 'selected session'}” only.`);
}
function exportRankings() {
  const players = getRankingPlayersForCurrentView();
  const showCheckInTime = currentRankingSessionId() !== 'all';
  const headers = ['Rank', 'Player', 'Nickname', 'Gender', 'Category', 'DUPR ID', 'Game Duration', ...(showCheckInTime ? ['Check-in Time'] : []), 'Wins', 'Losses', 'Matches', 'Win Rate', 'Attendance'];
  downloadCSV('husay-dinkers-rankings.csv', headers, players.map((player, index) => {
    const stats = player.rankingStats || playerStats(player);
    const rate = stats.matches ? `${Math.round(stats.wins / stats.matches * 100)}%` : '—';
    return [player.rankingPosition || index + 1, player.name, player.nickname, player.gender, player.category, player.duprId, player.gameDurationLabel || '—', ...(showCheckInTime ? [player.checkInTimeLabel || '—'] : []), stats.wins, stats.losses, stats.matches, rate, stats.attendance];
  }));
}
function rankingImageCourtName(session) {
  const rawLocation = String(session?.location || session?.raw?.duprLocation || session?.raw?.location || '').trim();
  const normalizeLocation = value => String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
  const locationKey = normalizeLocation(rawLocation);
  const registeredCourts = asArray(state.data?.registeredCourts);

  if (locationKey) {
    const exactCourt = registeredCourts.find(court =>
      [court?.name, court?.location, court?.locationCoordinates?.label]
        .some(value => normalizeLocation(value) === locationKey)
    );
    if (exactCourt?.name) return String(exactCourt.name).trim();

    const sessionCoordinates = session?.locationCoordinates || {};
    const sessionLat = Number(sessionCoordinates.lat);
    const sessionLon = Number(sessionCoordinates.lon ?? sessionCoordinates.lng);
    if (Number.isFinite(sessionLat) && Number.isFinite(sessionLon)) {
      const nearbyCourts = registeredCourts.map(court => {
        const coordinates = court?.locationCoordinates || {};
        const lat = Number(coordinates.lat);
        const lon = Number(coordinates.lon ?? coordinates.lng);
        return {
          court,
          distance: Number.isFinite(lat) && Number.isFinite(lon)
            ? Math.hypot(lat - sessionLat, lon - sessionLon)
            : Infinity
        };
      }).filter(item => item.distance <= 0.002).sort((a, b) => a.distance - b.distance);
      if (nearbyCourts.length && (nearbyCourts.length === 1 || nearbyCourts[0].distance + 0.00001 < nearbyCourts[1].distance)) {
        if (nearbyCourts[0].court?.name) return String(nearbyCourts[0].court.name).trim();
      }
    }

    const locationTokens = sessionLocationMatchTokens(rawLocation);
    if (locationTokens.length) {
      const matches = registeredCourts.map(court => {
        const candidateTokens = [court?.name, court?.location, court?.locationCoordinates?.label]
          .flatMap(value => sessionLocationMatchTokens(value));
        const overlap = locationTokens.filter(token => candidateTokens.includes(token));
        return {
          court,
          score: overlap.length / Math.max(1, Math.min(locationTokens.length, candidateTokens.length)),
          overlap: overlap.length
        };
      }).filter(item => item.overlap > 0)
        .sort((a, b) => b.score - a.score || b.overlap - a.overlap);
      if (matches.length && matches[0].score >= 0.75 && matches[0].court?.name) {
        const tied = matches.filter(item => Math.abs(item.score - matches[0].score) < 0.001 && item.overlap === matches[0].overlap);
        if (tied.length === 1) return String(matches[0].court.name).trim();
      }
    }
  }

  // If no registered venue matches the saved address, use only the session's
  // court label(s). Never print a full street address into the share image.
  const courtNames = asArray(session?.courtNames)
    .map(value => String(value || '').trim()).filter(Boolean);
  return courtNames.join(', ') || 'Court name unavailable';
}
function rankingImageColumnDefinitions() {
  // Export the same columns currently visible in the Player Rankings table.
  // Rank and Player are permanent table columns; optional columns follow the
  // exact checkbox state and order used by the live table.
  const imageWidths = {
    category: 180,
    duprId: 155,
    gameDuration: 190,
    checkInTime: 185,
    wins: 110,
    losses: 110,
    matches: 115,
    winRate: 133
  };
  return [
    { key: 'rank', title: 'Rank', widthWeight: 100 },
    { key: 'player', title: 'Player', widthWeight: 410 },
    ...visibleRankingColumnDefinitions().map(column => ({
      key: column.key,
      title: column.header,
      widthWeight: imageWidths[column.key] || 110
    }))
  ];
}
function downloadRankingSessionImage() {
  const sessionId = currentRankingSessionId();
  if (sessionId === 'all') {
    toast('Choose a session first to download its ranking image.', 'error');
    return;
  }
  const session = asArray(state.data?.sessions).find(item => String(item.id) === sessionId);
  if (!session) {
    toast('The selected session could not be found. Refresh and try again.', 'error');
    return;
  }
  const players = getRankingPlayersForCurrentView()
    .filter(player => Number(player.rankingPosition) >= 1 && Number(player.rankingPosition) <= 10)
    .slice(0, 10);
  if (!players.length) {
    toast('No ranked players from 1 to 10 match the current filters.', 'error');
    return;
  }

  const sessionTitle = rankingSessionTitle(session);
  const sessionType = rankingSessionType(session) === 'DUPR' ? 'DUPR MATCH' : 'NON-DUPR MATCH';
  const sessionHeading = `(${sessionType}) ${sessionTitle}`;
  const sessionMeta = `${sessionDateLabel(session)}  •  ${rankingImageCourtName(session)}`;
  const organizerName = String(state.organizer?.displayName || state.organizer?.username || 'Organizer').trim() || 'Organizer';
  const organizerLogoSource = String(state.organizer?.logo || state.organizer?.profileImage || '').trim();
  const brandLogoSource = new URL('/pickleball-p-emblem.png', window.location.origin).href;
  // Snapshot the current checkbox selection when the user clicks Download.
  const imageColumns = rankingImageColumnDefinitions();

  const loadImage = source => new Promise(resolve => {
    if (!source) {
      resolve(null);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = source;
    if (image.complete && image.naturalWidth > 0) resolve(image);
  });

  // Wait for the brand and organizer marks so both are included in the PNG.
  Promise.all([loadImage(brandLogoSource), loadImage(organizerLogoSource)]).then(([brandLogo, organizerLogo]) => {
    const width = 1800;
    const padding = 56;
    const tableTop = 176;
    const headerRowHeight = 64;
    const rowHeight = 78;
    const tableWidth = width - padding * 2;
    const columns = imageColumns.map(column => ({ ...column }));
    // Keep the image table fully fitted: Rank keeps its original width, while
    // Player and only the checked optional columns share the remaining space.
    const rankWidth = 100;
    const flexibleWidth = Math.max(0, tableWidth - rankWidth);
    const flexibleColumns = columns.slice(1);
    const flexibleWeight = flexibleColumns.reduce((sum, column) => sum + column.widthWeight, 0) || 1;
    columns[0].width = rankWidth;
    flexibleColumns.forEach(column => {
      column.width = flexibleWidth * column.widthWeight / flexibleWeight;
    });
    let columnCursor = padding;
    columns.forEach(column => {
      column.x = columnCursor;
      columnCursor += column.width;
    });
    const tableHeight = headerRowHeight + players.length * rowHeight;
    const height = tableTop + tableHeight + 58;
    const pixelRatio = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * pixelRatio;
    canvas.height = height * pixelRatio;
    const context = canvas.getContext('2d');
    if (!context) {
      toast('Your browser could not create the ranking image.', 'error');
      return;
    }
    context.scale(pixelRatio, pixelRatio);

    const roundedPath = (x, y, w, h, radius) => {
      const r = Math.min(radius, w / 2, h / 2);
      context.beginPath();
      context.moveTo(x + r, y);
      context.arcTo(x + w, y, x + w, y + h, r);
      context.arcTo(x + w, y + h, x, y + h, r);
      context.arcTo(x, y + h, x, y, r);
      context.arcTo(x, y, x + w, y, r);
      context.closePath();
    };
    const imageContain = (image, x, y, maxWidth, maxHeight) => {
      if (!image || !image.naturalWidth || !image.naturalHeight) return false;
      const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      context.drawImage(image, x + (maxWidth - drawWidth) / 2, y + (maxHeight - drawHeight) / 2, drawWidth, drawHeight);
      return true;
    };
    const fitText = (value, maxWidth, font) => {
      const text = String(value ?? '');
      context.font = font;
      if (context.measureText(text).width <= maxWidth) return text;
      let shortened = text;
      while (shortened.length && context.measureText(`${shortened}…`).width > maxWidth) shortened = shortened.slice(0, -1);
      return shortened ? `${shortened}…` : '…';
    };
    const centeredText = (value, centerX, y, maxWidth, font, color) => {
      context.font = font;
      context.fillStyle = color;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(fitText(value, maxWidth, font), centerX, y, maxWidth);
    };
    const drawMedal = (centerX, centerY, rankNumber) => {
      const medalColors = {
        1: { face: '#f2c44e', edge: '#c58b19', ribbon: '#d95746', dark: '#80560b' },
        2: { face: '#d6dee6', edge: '#8796a7', ribbon: '#597da6', dark: '#465768' },
        3: { face: '#d99a70', edge: '#a65d36', ribbon: '#477c62', dark: '#714128' }
      };
      const colors = medalColors[rankNumber];
      context.save();
      context.fillStyle = colors.ribbon;
      context.beginPath();
      context.moveTo(centerX - 12, centerY + 4);
      context.lineTo(centerX - 10, centerY + 24);
      context.lineTo(centerX, centerY + 18);
      context.lineTo(centerX + 10, centerY + 24);
      context.lineTo(centerX + 12, centerY + 4);
      context.closePath();
      context.fill();
      context.beginPath();
      context.arc(centerX, centerY - 2, 18, 0, Math.PI * 2);
      context.fillStyle = colors.edge;
      context.fill();
      context.beginPath();
      context.arc(centerX, centerY - 3, 14, 0, Math.PI * 2);
      context.fillStyle = colors.face;
      context.fill();
      context.fillStyle = colors.dark;
      context.font = '700 15px Arial, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(String(rankNumber), centerX, centerY - 3);
      context.restore();
    };

    // Screenshot-matched header: ranking details on the left, organizer mark on the right.
    // Keep the canvas background continuous so the table and header feel like one export.
    context.fillStyle = '#f3f7f2';
    context.fillRect(0, 0, width, height);

    const organizerLogoBox = { x: width - padding - 220, y: 24, width: 220, height: 112 };
    if (organizerLogo) {
      // Draw the organizer's original image as-is; transparent pixels remain transparent.
      imageContain(organizerLogo, organizerLogoBox.x, organizerLogoBox.y, organizerLogoBox.width, organizerLogoBox.height);
    } else {
      const initialsText = organizerName.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'OR';
      context.fillStyle = '#e9f2e9';
      context.beginPath();
      context.arc(organizerLogoBox.x + organizerLogoBox.width / 2, 78, 34, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#1d6b3d';
      context.font = '800 22px Arial, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(initialsText, organizerLogoBox.x + organizerLogoBox.width / 2, 78);
      context.fillStyle = '#315c40';
      context.font = '700 14px Arial, sans-serif';
      context.fillText(fitText(organizerName.toUpperCase(), organizerLogoBox.width, '700 14px Arial, sans-serif'), organizerLogoBox.x + organizerLogoBox.width / 2, 126);
    }

    const headerTextMaxWidth = width - padding * 2 - 285;
    context.fillStyle = '#17472e';
    context.font = '800 34px Arial, sans-serif';
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillText('PLAYER RANKING', padding, 52);
    context.fillStyle = '#253b2d';
    context.font = '700 23px Arial, sans-serif';
    context.fillText(fitText(sessionHeading, headerTextMaxWidth, '700 23px Arial, sans-serif'), padding, 96);
    context.fillStyle = '#66776a';
    context.font = '600 16px Arial, sans-serif';
    context.fillText(fitText(sessionMeta, headerTextMaxWidth, '600 16px Arial, sans-serif'), padding, 132);

    // Rounded table shell, clipped header, row stripes and subtle separators.
    context.save();
    context.shadowColor = 'rgba(23, 59, 35, 0.12)';
    context.shadowBlur = 22;
    context.shadowOffsetY = 7;
    roundedPath(padding, tableTop, tableWidth, tableHeight, 18);
    context.fillStyle = '#ffffff';
    context.fill();
    context.restore();
    context.save();
    roundedPath(padding, tableTop, tableWidth, tableHeight, 18);
    context.clip();
    context.fillStyle = '#1d5a36';
    context.fillRect(padding, tableTop, tableWidth, headerRowHeight);

    columns.forEach((column, columnIndex) => {
      const centerX = column.x + column.width / 2;
      centeredText(column.title, centerX, tableTop + headerRowHeight / 2, column.width - 14, '700 14px Arial, sans-serif', '#ffffff');
      if (columnIndex > 0) {
        context.strokeStyle = 'rgba(255,255,255,0.16)';
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(column.x, tableTop + 15);
        context.lineTo(column.x, tableTop + headerRowHeight - 15);
        context.stroke();
      }
    });

    players.forEach((player, index) => {
      const rowTop = tableTop + headerRowHeight + index * rowHeight;
      const rowCenter = rowTop + rowHeight / 2;
      context.fillStyle = index % 2 === 0 ? '#ffffff' : '#f8faf7';
      context.fillRect(padding, rowTop, tableWidth, rowHeight);
      context.strokeStyle = '#e6ede6';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(padding, rowTop + rowHeight);
      context.lineTo(width - padding, rowTop + rowHeight);
      context.stroke();

      const stats = player.rankingStats || playerStats(player);
      const rate = stats.matches ? `${Math.round(stats.wins / stats.matches * 100)}%` : '—';
      const rankNumber = Number(player.rankingPosition) || index + 1;

      columns.forEach(column => {
        if (column.key === 'rank') {
          if (rankNumber <= 3) {
            drawMedal(column.x + column.width / 2, rowCenter - 2, rankNumber);
          } else {
            centeredText(`#${rankNumber}`, column.x + column.width / 2, rowCenter, column.width - 12, '700 18px Arial, sans-serif', '#425548');
          }
          return;
        }

        if (column.key === 'player') {
          const displayName = String(player.name || 'Unnamed Player').trim();
          const displayNickname = String(player.nickname || '').trim();
          const playerLabel = `${displayName}${displayNickname ? ` (${displayNickname})` : ''}`;
          const gender = String(player.gender || '').trim().toLowerCase();
          const genderSymbol = gender === 'female' || gender === 'f' ? '♀' : gender === 'male' || gender === 'm' ? '♂' : '';
          const ppmId = String(player.ppmId || '').trim();
          let playerFontSize = 17;
          let playerFont = `700 ${playerFontSize}px Arial, sans-serif`;
          const playerTextMaxWidth = Math.max(40, column.width - 42 - (genderSymbol ? 24 : 0));
          while (playerFontSize > 13) {
            playerFont = `700 ${playerFontSize}px Arial, sans-serif`;
            context.font = playerFont;
            if (context.measureText(playerLabel).width <= playerTextMaxWidth) break;
            playerFontSize -= 1;
          }
          context.font = playerFont;
          context.textAlign = 'left';
          context.textBaseline = 'middle';
          context.fillStyle = '#27392d';
          const playerText = fitText(playerLabel, playerTextMaxWidth, playerFont);
          const playerTextX = column.x + 20;
          context.fillText(playerText, playerTextX, ppmId ? rowCenter - 9 : rowCenter);
          if (genderSymbol) {
            context.font = '700 20px "Segoe UI Symbol", "Arial Unicode MS", Arial, sans-serif';
            context.fillStyle = genderSymbol === '♀' ? '#b65d86' : '#4779b8';
            const genderX = Math.min(column.x + column.width - 22, playerTextX + context.measureText(playerText).width + 8);
            context.fillText(genderSymbol, genderX, (ppmId ? rowCenter - 8 : rowCenter) + 1);
          }
          if (ppmId) {
            context.font = '600 11px Arial, sans-serif';
            context.fillStyle = '#87948a';
            context.textAlign = 'left';
            context.textBaseline = 'middle';
            context.fillText(fitText(ppmId, Math.max(40, column.width - 40), '600 11px Arial, sans-serif'), playerTextX, rowCenter + 18);
          }
          return;
        }

        const cellValues = {
          category: { value: categoryName(player.category).toUpperCase(), font: '700 14px Arial, sans-serif', color: '#52675a' },
          duprId: { value: player.duprId || '—', font: '700 14px Arial, sans-serif', color: '#34483a' },
          gameDuration: { value: player.gameDurationLabel || '—', font: '600 14px Arial, sans-serif', color: '#53675a' },
          checkInTime: { value: player.checkInTimeLabel || '—', font: '600 14px Arial, sans-serif', color: '#53675a' },
          wins: { value: String(stats.wins), font: '800 16px Arial, sans-serif', color: '#1e6c40' },
          losses: { value: String(stats.losses), font: '700 16px Arial, sans-serif', color: '#a14b43' },
          matches: { value: String(stats.matches), font: '700 16px Arial, sans-serif', color: '#405448' },
          winRate: { value: rate, font: '800 16px Arial, sans-serif', color: '#1d713e' }
        };
        const cell = cellValues[column.key];
        if (cell) centeredText(cell.value, column.x + column.width / 2, rowCenter, column.width - 16, cell.font, cell.color);
      });
    });

    context.restore();
    context.save();
    roundedPath(padding, tableTop, tableWidth, tableHeight, 18);
    context.strokeStyle = '#d8e4d8';
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();

    // Compact centered brand signature at the bottom, matching the reference export.
    const footerY = tableTop + tableHeight + 32;
    const footerIconWidth = 28;
    const footerIconHeight = 32;
    const footerGap = 8;
    context.font = '800 22px Arial, sans-serif';
    const footerTitle = 'PICKLE POINT MATCH';
    const footerTitleWidth = context.measureText(footerTitle).width;
    const footerGroupWidth = footerIconWidth + footerGap + footerTitleWidth;
    const footerLeft = (width - footerGroupWidth) / 2;
    if (!imageContain(brandLogo, footerLeft, footerY - footerIconHeight / 2, footerIconWidth, footerIconHeight)) {
      context.fillStyle = '#72d91b';
      context.font = '800 30px Arial, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText('P', footerLeft + footerIconWidth / 2, footerY);
    }
    context.fillStyle = '#17472e';
    context.font = '800 22px Arial, sans-serif';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    context.fillText(footerTitle, footerLeft + footerIconWidth + footerGap, footerY);

    const safeSessionName = sessionTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'session';
    const fileName = `pickle-point-match-ranking-${safeSessionName}.png`;
    const downloadDataUrl = dataUrl => {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = fileName;
      document.body.append(link);
      link.click();
      link.remove();
      toast(`Downloaded the top ${players.length} ranking positions for this session.`);
    };
    try {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(blob => {
          if (!blob) {
            try { downloadDataUrl(canvas.toDataURL('image/png')); }
            catch (error) { toast('Your browser could not save the ranking image.', 'error'); }
            return;
          }
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          toast(`Downloaded the top ${players.length} ranking positions for this session.`);
        }, 'image/png');
      } else {
        downloadDataUrl(canvas.toDataURL('image/png'));
      }
    } catch (error) {
      toast('Your browser could not save the ranking image.', 'error');
    }
  }).catch(() => toast('Your browser could not prepare the ranking image.', 'error'));
}
function reportDisplayValue(value, fallback = '—') {
  if (value === null || value === undefined) return fallback;
  const text = String(value).trim();
  if (!text || /^(?:undefined|null|nan)$/i.test(text)) return fallback;
  return text;
}
function exportReport() {
  const sessions = asArray(state.data?.sessions);
  const rows = sessions.flatMap(session => asArray(session?.attendees).map(person => [
    reportDisplayValue(session?.title, 'Untitled session'),
    reportDisplayValue(sessionStatus(session), 'Unknown'),
    reportDisplayValue(session?.date),
    reportDisplayValue(session?.location),
    reportDisplayValue(person?.name || person?.playerName || person?.displayName, 'Unnamed player'),
    reportDisplayValue(person?.nickname),
    reportDisplayValue(person?.gender),
    reportDisplayValue(person?.category, 'Unspecified')
  ]));
  downloadCSV('husay-dinkers-session-attendance.csv', ['Session', 'Status', 'Date', 'Location', 'Player', 'Nickname', 'Gender', 'Category'], rows);
}
function exportBackup() {
  const safeBackup = {
    exportedAt: new Date().toISOString(),
    source: 'Existing Pickle Point Match organizer data',
    organizer: { id: state.organizer?.id, slug: state.organizer?.slug, displayName: state.organizer?.displayName },
    records: state.raw?.records || {},
    appState: state.raw?.appState || null
  };
  const blob = new Blob([JSON.stringify(safeBackup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = 'husay-dinkers-queueing-backup.json'; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
function renderReports() {
  const attendance = allAttendance();
  const byPlayer = new Map();
  attendance.forEach(row => {
    const name = reportDisplayValue(row?.name || row?.playerName || row?.displayName, 'Unnamed player');
    const key = normalizeName(name) || 'unnamed-player';
    const current = byPlayer.get(key);
    if (current) current.count += 1;
    else byPlayer.set(key, { name, count: 1 });
  });
  const topAttendance = [...byPlayer.values()]
    .filter(item => Number.isFinite(item.count) && item.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 8);
  const players = asArray(state.data?.players);
  const sessions = asArray(state.data?.sessions);
  const matches = asArray(state.data?.matches);
  const reportPageActions = menuActionVisible('reportsFullBackup') ? `<button type="button" class="btn" data-action="export-backup">${icon('download')} Full Backup</button>` : '';
  return `<div class="page-stack">${pageHeading('HUSAY DINKERS / ANALYTICS', 'Reports', 'Attendance and match activity calculated from your existing queueing records.', reportPageActions)}
    <div class="metric-grid"><div class="metric-tile"><span>Players registered</span>${metricCount('reports', 'players-registered', players.filter(p => p && !p.historicalOnly).length)}</div><div class="metric-tile"><span>Sessions saved</span>${metricCount('reports', 'sessions-saved', sessions.length)}</div><div class="metric-tile"><span>Attendance entries</span>${metricCount('reports', 'attendance-entries', attendance.length)}</div><div class="metric-tile"><span>Matches saved</span>${metricCount('reports', 'matches-saved', matches.length)}</div></div>
    <section class="panel panel-pad">${panelTitle('Most Frequent Attendees', 'users')}<div class="table-wrap">${topAttendance.length ? `<table class="data-table"><thead><tr><th>Player</th><th>Attendance</th></tr></thead><tbody>${topAttendance.map(item => `<tr><td class="primary-cell">${escapeHTML(reportDisplayValue(item?.name, 'Unnamed player'))}</td><td>${Number.isFinite(Number(item?.count)) ? Number(item.count) : 0}</td></tr>`).join('')}</tbody></table>` : emptyState('No attendance data', 'Completed or live session attendance will appear here.')}</div></section>
    <div class="notice-box">This report reads saved sessions and player records from the existing Pickle Point Match server. The dashboard does not store a second copy of your attendance.</div></div>`;
}
function menuActionFilterModalMarkup() {
  const visibility = normalizeMenuActionVisibility(state.organizer?.menuActionVisibility);
  const groups = MENU_ACTION_FILTER_GROUPS.map(group => `
    <section class="menu-action-filter-group" aria-labelledby="menuActionGroup-${group.page}">
      <div class="menu-action-filter-heading"><h3 id="menuActionGroup-${group.page}">${escapeHTML(group.title)}</h3><span>${group.actions.length} action${group.actions.length === 1 ? '' : 's'}</span></div>
      <div class="menu-action-chip-list">${group.actions.map(action => `
        <label class="menu-action-chip" data-checked="${visibility[action.key] ? 'true' : 'false'}">
          <input type="checkbox" data-menu-action-toggle="${action.key}" ${visibility[action.key] ? 'checked' : ''}>
          <span class="menu-action-chip-check" aria-hidden="true">${icon('check')}</span>
          <span class="menu-action-chip-label">${escapeHTML(action.label)}</span>
        </label>`).join('')}
      </div>
    </section>`).join('');
  return `<div class="menu-action-filter-modal-content">
    <p class="menu-action-filter-intro">Check the actions you want to show on each sidebar menu. All listed actions are hidden by default.</p>
    <div class="menu-action-filter-groups">${groups}</div>
    <div class="menu-action-filter-footer"><span>Settings are saved to your organizer account and shared across devices.</span><div><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="button" class="btn btn-primary" data-action="save-menu-action-filters">${icon('check')} Save Settings</button></div></div>
  </div>`;
}
function openMenuActionFilters() {
  modal('Menu Action Filters', menuActionFilterModalMarkup(), {
    wide: true,
    className: 'settings-action-filter-modal',
    subtitle: 'Choose which import, export, edit and record actions appear in each menu.'
  });
}
async function saveMenuActionFilters(button) {
  const root = $('#modalRoot');
  const toggles = $$('[data-menu-action-toggle]', root);
  const submitted = Object.fromEntries(toggles.map(input => [input.dataset.menuActionToggle, input.checked === true]));
  const visibility = normalizeMenuActionVisibility(submitted);
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
  try {
    await api('/api/organizer-settings', {
      method: 'PATCH',
      body: JSON.stringify({ menuActionVisibility: visibility })
    });

    // Read the values back from the server before closing the dialog. This
    // catches an older backend deployment or a persistence failure instead
    // of displaying a false “saved” message and silently hiding the Edit action.
    const verification = await api('/api/organizer-settings');
    const savedVisibility = normalizeMenuActionVisibility(verification.organizer?.menuActionVisibility);
    const mismatch = MENU_ACTION_KEYS.find(key => savedVisibility[key] !== visibility[key]);
    if (mismatch) {
      throw new Error('The server did not keep your Menu Action Filter changes. Deploy the latest project files to the same Render service, then try again.');
    }

    state.organizer = {
      ...(state.organizer || {}),
      ...(verification.organizer || {}),
      menuActionVisibility: savedVisibility
    };
    closeModal();
    renderPage(true);
    toast('Menu action settings saved and verified on the server. They will be available on your other devices after refresh.');
  } catch (error) {
    toast(error.message || 'Menu action settings could not be saved.', 'error');
    if (button?.isConnected) { button.disabled = false; button.removeAttribute('aria-busy'); }
  }
}

// Keep the visible checkbox chip in sync on touch devices and browsers that do
// not fully support the CSS :has() selector used by the visual treatment.
document.addEventListener('change', event => {
  const toggle = event.target?.closest?.('[data-menu-action-toggle]');
  if (!toggle) return;
  toggle.closest('.menu-action-chip')?.setAttribute('data-checked', String(toggle.checked === true));
});

function renderSettings() {
  const organizer = state.organizer || {};
  const live = getLiveSession();
  const displayName = String(organizer.displayName || organizer.username || 'Organizer');
  const background = String(organizer.organizerBackground || '').trim();
  const logo = String(organizer.logo || organizer.profileImage || '').trim();
  const notes = String(organizer.organizerNotes || '').slice(0, 100);
  const reclubUrl = String(organizer.organizerReclubUrl || '');
  const facebookUrl = String(organizer.organizerFacebookUrl || '');
  return `<div class="page-stack page-settings">${pageHeading('HUSAY DINKERS / WORKSPACE', 'Workspace & Tools', 'Manage your organizer profile, Live View card, connected tools and data from one organized place.')}
    <nav class="settings-jump-nav" aria-label="Settings sections">
      <a href="#settings-workspace"><span>01</span> Workspace profile</a>
      <a href="#settings-live-card"><span>02</span> Live View card</a>
      <a href="#settings-tools"><span>03</span> Connected tools</a>
      <a href="#settings-data"><span>04</span> Data & account</a>
    </nav>

    <section id="settings-workspace" class="panel panel-pad settings-section settings-workspace-section">
      <div class="settings-section-heading"><div><span class="settings-section-kicker">WORKSPACE</span><h2>Organizer Profile</h2><p>Review the account and club details used throughout your workspace.</p></div><span class="settings-section-index">01</span></div>
      <div class="settings-workspace-layout">
        <div class="settings-workspace-details">
          <div class="settings-identity-summary">
            ${logo ? `<img src="${escapeHTML(logo)}" alt="${escapeHTML(displayName)} logo">` : `<span class="settings-identity-fallback">${escapeHTML(displayName.slice(0,2).toUpperCase())}</span>`}
            <div><strong>${escapeHTML(displayName)}</strong><small>Organizer workspace</small></div>
          </div>
          <div class="detail-list">
            <div class="detail-row"><span>Username</span><strong>${escapeHTML(organizer.username || '—')}</strong></div>
            <div class="detail-row"><span>Organizer slug</span><strong>${escapeHTML(organizer.slug || '—')}</strong></div>
            <div class="detail-row"><span>DUPR ID</span><strong>${escapeHTML(organizer.duprId || '—')}</strong></div>
          </div>
        </div>
        <div class="settings-workspace-actions"><p>Update your club name, logo, DUPR ID or account password.</p><button class="btn btn-primary edit-settings" data-action="edit-settings">${icon('edit')} Edit workspace profile</button></div>
      </div>
    </section>

    <section id="settings-live-card" class="panel panel-pad settings-section settings-live-organizer">
      <div class="settings-section-heading"><div><span class="settings-section-kicker">PUBLIC PROFILE</span><h2>Live View Organizer Card</h2><p>Control how your organizer card appears to players on the public Live View page.</p></div><span class="settings-section-index">02</span></div>
      <div class="settings-live-layout">
        <aside class="settings-live-aside">
          <div class="settings-live-preview" aria-label="Live View organizer card preview">
            <div class="settings-live-preview-cover" id="liveOrganizerBackgroundPreview">${background ? `<img src="${escapeHTML(background)}" alt="Organizer background preview">` : `<span>Profile background preview</span>`}</div>
            <div class="settings-live-preview-identity">${logo ? `<img src="${escapeHTML(logo)}" alt="">` : `<span class="settings-live-preview-logo-fallback">${escapeHTML(displayName.slice(0,2).toUpperCase())}</span>`}<div><strong id="liveOrganizerPreviewName">${escapeHTML(displayName)}</strong><small>Organizer details · Live View</small></div></div>
          </div>
          <div class="settings-preview-note"><span class="settings-preview-note-icon">${icon('info')}</span><span><strong>Live preview</strong><small>This is a preview of the organizer card. Your registered player, match and session counts are supplied automatically by the system.</small></span></div>
        </aside>

        <form id="organizerLiveProfileForm" class="settings-live-form">
          <section class="settings-control-group">
            <div class="settings-control-heading"><span>1</span><div><h3>Card background</h3><p>Choose the cover image displayed behind your organizer profile.</p></div></div>
            <div class="settings-control-body">
              <div class="field full"><label for="organizerBackgroundFile">Upload background image</label><input id="organizerBackgroundFile" name="organizerBackgroundFile" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="organizerBackgroundHelp"><small class="field-help" id="organizerBackgroundHelp">PNG, JPG or WebP, maximum 2 MB. Choose a wide image for the best result.</small></div>
              ${background ? `<label class="settings-remove-background"><input type="checkbox" name="removeOrganizerBackground"> Remove the current background image</label>` : `<p class="settings-empty-state">No background image is set. Your card will use its default background.</p>`}
            </div>
          </section>

          <section class="settings-control-group">
            <div class="settings-control-heading"><span>2</span><div><h3>Organizer notes</h3><p>Add a short introduction or description for your club.</p></div></div>
            <div class="settings-control-body">
              <div class="field full"><label for="organizerLiveNotes">Notes shown below the organizer name</label><textarea id="organizerLiveNotes" name="organizerNotes" rows="3" maxlength="100" placeholder="Tell players a little about your club..." aria-describedby="organizerLiveNotesHelp organizerLiveNotesCount">${escapeHTML(notes)}</textarea><div class="settings-field-foot"><small class="field-help" id="organizerLiveNotesHelp">Up to 100 characters. Leave blank to hide the notes on the Live View card.</small><small class="settings-character-count" id="organizerLiveNotesCount">${notes.length} / 100</small></div></div>
            </div>
          </section>

          <section class="settings-control-group">
            <div class="settings-control-heading"><span>3</span><div><h3>Social links</h3><p>Add the official pages players can open from your organizer card.</p></div></div>
            <div class="settings-control-body settings-social-fields">
              <div class="field"><label for="organizerReclubUrl">Reclub profile link</label><input id="organizerReclubUrl" name="organizerReclubUrl" type="url" maxlength="1000" inputmode="url" autocomplete="url" value="${escapeHTML(reclubUrl)}" placeholder="https://reclub.co/..." aria-describedby="organizerReclubHelp"><small class="field-help" id="organizerReclubHelp">Leave blank to hide the Reclub icon.</small></div>
              <div class="field"><label for="organizerFacebookUrl">Facebook page link</label><input id="organizerFacebookUrl" name="organizerFacebookUrl" type="url" maxlength="1000" inputmode="url" autocomplete="url" value="${escapeHTML(facebookUrl)}" placeholder="https://facebook.com/..." aria-describedby="organizerFacebookHelp"><small class="field-help" id="organizerFacebookHelp">Leave blank to hide the Facebook icon.</small></div>
            </div>
          </section>

          <div class="settings-live-actions"><span class="settings-save-hint">Changes are shared with connected Live View devices.</span><button class="btn btn-primary" type="submit" disabled>${icon('check')} Save Live View Card</button></div>
        </form>
      </div>
    </section>

    <section id="settings-tools" class="panel panel-pad settings-section settings-connected-tools">
      <div class="settings-section-heading"><div><span class="settings-section-kicker">WORKFLOW</span><h2>Connected Queueing Tools</h2><p>Open the tools that work with your organizer data.</p></div><span class="settings-section-index">03</span></div>
      <div class="external-tools-grid">
        <button type="button" class="external-tool-card settings-filter-tool-card" data-action="open-menu-action-filters"><span>${icon('filter')}</span><span><strong>Menu Action Filters</strong><small>Choose which actions appear in each sidebar menu</small></span><span class="settings-tool-arrow">${icon('arrow')}</span></button>
        <a class="external-tool-card" href="/session" target="_blank" rel="noopener"><span>${icon('calendar')}</span><span><strong>Session Setup</strong><small>Start or end an open-play session</small></span><span class="settings-tool-arrow">${icon('external')}</span></a>
        <a class="external-tool-card" href="/queueing" target="_blank" rel="noopener"><span>${icon('court')}</span><span><strong>Live Queueing</strong><small>Manage players, courts and matches</small></span><span class="settings-tool-arrow">${icon('external')}</span></a>
        <a class="external-tool-card" href="/live" target="_blank" rel="noopener"><span>${icon('external')}</span><span><strong>Public Live View</strong><small>Display queue and match activity</small></span><span class="settings-tool-arrow">${icon('external')}</span></a>
        ${live && getRegistrationUrl(live) ? `<a class="external-tool-card" href="${escapeHTML(getRegistrationUrl(live))}" target="_blank" rel="noopener"><span>${icon('users')}</span><span><strong>Player Registration</strong><small>Open the current session registration page</small></span><span class="settings-tool-arrow">${icon('external')}</span></a>` : ''}
        <a class="external-tool-card" href="/panel"><span>${icon('users')}</span><span><strong>Admin Panel</strong><small>Organizer account administration</small></span><span class="settings-tool-arrow">${icon('external')}</span></a>
      </div>
    </section>

    <section id="settings-data" class="panel panel-pad settings-section settings-data-section">
      <div class="settings-section-heading"><div><span class="settings-section-kicker">DATA & ACCESS</span><h2>Data & Account</h2><p>Keep a copy of your records and manage your account access.</p></div><span class="settings-section-index">04</span></div>
      <div class="settings-data-grid">
        <div class="settings-data-card"><span class="settings-data-icon">${icon('download')}</span><div><strong>Download data backup</strong><p>Export a backup of your organizer workspace records.</p><button class="btn" data-action="export-backup">${icon('download')} Download Backup</button></div></div>
        <div class="settings-data-card settings-signout-card"><span class="settings-data-icon">${icon('logout')}</span><div><strong>Sign out</strong><p>End your current organizer session on this device.</p><button class="btn btn-danger" data-action="logout">${icon('logout')} Sign Out</button></div></div>
      </div>
      <div class="settings-data-source"><strong>Where your data comes from</strong><p>This dashboard reads the same organizer-scoped app state, Registered Player records, saved sessions, attendance snapshots and match logs used by Queueing. No duplicate player or match database is created.</p></div>
    </section>
  </div>`;
}
function isDashboardInteractionActive() {
  const container = $('#pageContent');
  const active = document.activeElement;
  const editingControl = Boolean(container && active && container.contains(active)
    && active.matches('input, textarea, select, [contenteditable="true"]'));
  return Boolean(state.pointerInteraction || courtStripDrag || editingControl);
}

function isDashboardPageScrolled() {
  const container = $('#pageContent');
  return Boolean(state.page === 'dashboard' && container && container.scrollTop > 1);
}

let pendingDashboardRenderFrame = 0;
function flushPendingDashboardRender() {
  if (!state.pendingRender || isDashboardPageScrolled() || pendingDashboardRenderFrame) return;
  pendingDashboardRenderFrame = window.requestAnimationFrame(() => {
    pendingDashboardRenderFrame = 0;
    if (state.pendingRender && !state.modal && !isDashboardInteractionActive()) renderPageStable();
  });
}

function interactiveMapSignature(node) {
  const raw = node.dataset.mapLocations || '';
  const variant = node.dataset.mapVariant || '';
  const focusSession = node.dataset.mapFocusSession || '';
  if (variant !== 'preview') return `${variant}|${focusSession}|${raw}`;
  try {
    const locations = JSON.parse(raw);
    return JSON.stringify({
      variant,
      focusSession,
      includeRegisteredCourts: node.dataset.mapIncludeRegistered === 'true',
      locations: asArray(locations).map(item => ({
        location: item.location,
        coordinates: item.coordinates,
        sessionIds: asArray(item.sessions).map(session => session.id),
        courts: asArray(item.courts).map(court => ({
          id: court.id,
          name: court.name,
          logo: court.logo,
          locationCoordinates: court.locationCoordinates
        }))
      }))
    });
  } catch (_) {
    return `${variant}|${focusSession}|${raw}`;
  }
}

function samePatchNode(current, next) {
  return current.nodeType === next.nodeType
    && (current.nodeType !== Node.ELEMENT_NODE || current.tagName === next.tagName);
}

function syncPatchAttributes(current, next) {
  for (const attribute of [...current.attributes]) {
    if (!next.hasAttribute(attribute.name)) current.removeAttribute(attribute.name);
  }
  for (const attribute of [...next.attributes]) {
    if (current.getAttribute(attribute.name) !== attribute.value) {
      current.setAttribute(attribute.name, attribute.value);
    }
  }
}

function patchNodeIdentity(node) {
  if (node.nodeType === Node.ELEMENT_NODE) {
    if (node.id) return `id:${node.id}`;
    const classes = node.getAttribute('class');
    if (classes) return `${node.tagName}|class:${classes}`;
    for (const attribute of ['data-key', 'data-session-id', 'data-player-id', 'data-match-id']) {
      if (node.hasAttribute(attribute)) return `${node.tagName}|${attribute}:${node.getAttribute(attribute)}`;
    }
    return `${node.tagName}|plain`;
  }
  return `node:${node.nodeType}`;
}

function patchDashboardChildren(current, next) {
  let cursor = current.firstChild;
  for (const nextChild of [...next.childNodes]) {
    const identity = patchNodeIdentity(nextChild);
    let match = null;
    if (cursor && samePatchNode(cursor, nextChild) && patchNodeIdentity(cursor) === identity) {
      match = cursor;
    } else {
      for (let candidate = cursor; candidate; candidate = candidate.nextSibling) {
        if (samePatchNode(candidate, nextChild) && patchNodeIdentity(candidate) === identity) {
          match = candidate;
          break;
        }
      }
    }

    if (!match) {
      const inserted = nextChild.cloneNode(true);
      current.insertBefore(inserted, cursor);
      cursor = inserted.nextSibling;
      continue;
    }
    if (match !== cursor) current.insertBefore(match, cursor);
    patchDashboardNode(match, nextChild);
    cursor = match.nextSibling;
  }

  while (cursor) {
    const following = cursor.nextSibling;
    cursor.remove();
    cursor = following;
  }
}

// Patch existing dashboard nodes instead of replacing the whole page. This keeps
// the scroll containers, focused controls, map canvas and card layout in place.
function patchDashboardNode(current, next) {
  if (!samePatchNode(current, next)) {
    const replacement = next.cloneNode(true);
    current.replaceWith(replacement);
    return replacement;
  }

  if (current.nodeType === Node.TEXT_NODE || current.nodeType === Node.COMMENT_NODE) {
    if (current.nodeValue !== next.nodeValue) current.nodeValue = next.nodeValue;
    return current;
  }

  if (current.classList?.contains('interactive-map') && current.id === next.id) {
    const sameMap = interactiveMapSignature(current) === interactiveMapSignature(next);
    if (sameMap) {
      syncPatchAttributes(current, next);
      return current;
    }
    const map = state.mapInstances.get(current.id);
    if (map) { try { map.remove(); } catch (_) {} }
    state.mapInstances.delete(current.id);
    const replacement = next.cloneNode(true);
    current.replaceWith(replacement);
    return replacement;
  }

  syncPatchAttributes(current, next);
  patchDashboardChildren(current, next);
  return current;
}

function renderDashboardInPlace() {
  const container = $('#pageContent');
  if (isDashboardPageScrolled()) {
    state.pendingRender = true;
    return;
  }
  const currentRoot = container?.firstElementChild;
  const previousAttendanceViewport = currentRoot?.querySelector('.attendance-plot');
  const attendanceWasAtLatest = !previousAttendanceViewport
    || previousAttendanceViewport.scrollWidth - previousAttendanceViewport.clientWidth - previousAttendanceViewport.scrollLeft <= 3;
  if (!container || !currentRoot?.classList.contains('page-dashboard')) {
    renderPage(true);
    return;
  }

  const staging = document.createElement('div');
  staging.innerHTML = renderDashboard();
  const nextRoot = staging.firstElementChild;
  if (!nextRoot) return;

  patchDashboardNode(currentRoot, nextRoot);
  animateDashboardCountValues();
  if (attendanceWasAtLatest) scrollAttendanceChartToLatest(currentRoot.querySelector('.attendance-plot'));
  state.pendingRender = false;
  updateNavigation();
  scheduleDashboardRankings();
  initializeInteractiveMaps();
}

function organizerLiveProfileFormSignature(form) {
  return JSON.stringify([...form.elements]
    .filter(control => control.name && !['button', 'submit', 'reset'].includes(String(control.type || '').toLowerCase()))
    .map(control => {
      const type = String(control.type || '').toLowerCase();
      if (type === 'file') {
        return [control.name, [...(control.files || [])].map(file => [file.name, file.size, file.lastModified, file.type])];
      }
      if (type === 'checkbox' || type === 'radio') return [control.name, type, Boolean(control.checked)];
      return [control.name, String(control.value ?? '')];
    }));
}

function initializeOrganizerLiveProfileForm(form) {
  if (!form) return;
  form.dataset.initialState = organizerLiveProfileFormSignature(form);
  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
}

function syncOrganizerLiveProfileSubmitState(form) {
  if (!form) return;
  const submitButton = form.querySelector('button[type="submit"]');
  if (!submitButton) return;
  if (typeof form.dataset.initialState !== 'string') initializeOrganizerLiveProfileForm(form);
  submitButton.disabled = organizerLiveProfileFormSignature(form) === form.dataset.initialState;
}

function renderPage(preserveScroll = true) {
  if (!state.data) return;
  const container = $('#pageContent');
  const previousCountValues = captureDashboardCountValues();
  const oldScroll = preserveScroll ? container.scrollTop : 0;
  const activeElement = preserveScroll && container.contains(document.activeElement) ? document.activeElement : null;
  const activeId = activeElement?.id || '';
  closeAllCustomSelectMenus();
  const previousMaps = preserveScroll
    ? new Map($$('.interactive-map', container).map(node => [node.id, {
        node,
        locations: interactiveMapSignature(node),
        variant: node.dataset.mapVariant || ''
      }]))
    : new Map();

  // Detach old map instances from state immediately, but dispose their WebGL
  // resources after the new page has painted so sidebar navigation stays responsive.
  const mapsToDestroy = preserveScroll ? [] : [...state.mapInstances.values()];
  if (!preserveScroll) state.mapInstances.clear();
  const renderers = { dashboard: renderDashboard, sessions: renderSessions, players: renderPlayers, matches: renderMatches, rankings: renderRankings, courts: renderCourts, schedule: renderSchedule, reports: renderReports, settings: renderSettings };
  container.innerHTML = (renderers[state.page] || renderDashboard)();
  enhanceSelectControls(container);
  if (state.page === 'settings') initializeOrganizerLiveProfileForm($('#organizerLiveProfileForm', container));
  animateDashboardCountValues(previousCountValues);
  if (state.page === 'dashboard') {
      scrollAttendanceChartToLatest($('.page-dashboard .attendance-plot', container));
  }
  if (state.page === 'rankings') {
    scheduleRankingsPage();
    state.dashboardRankingToken += 1;
  } else if (state.page === 'dashboard') {
    state.rankingRenderToken += 1;
    scheduleDashboardRankings();
  } else {
    state.rankingRenderToken += 1;
    state.dashboardRankingToken += 1;
  }

  // Retain loaded WebGL maps when their saved location payload is unchanged.
  for (const [mapId, previous] of previousMaps) {
    const replacement = $('#' + mapId, container);
    const canKeepMap = replacement
      && previous.locations === interactiveMapSignature(replacement)
      && previous.variant === (replacement.dataset.mapVariant || '');
    if (canKeepMap) {
      replacement.replaceWith(previous.node);
      const map = state.mapInstances.get(mapId);
      if (map) window.requestAnimationFrame(() => { if (previous.node.isConnected) map.resize(); });
    } else {
      const map = state.mapInstances.get(mapId);
      if (map) { try { map.remove(); } catch (_) {} }
      state.mapInstances.delete(mapId);
    }
  }

  container.scrollTop = oldScroll;
  if (activeId) {
    const replacement = document.getElementById(activeId);
    if (replacement) replacement.focus({ preventScroll: true });
  }
  updateNavigation();
  state.pendingRender = false;
  window.requestAnimationFrame(() => {
    if (container.isConnected) container.scrollTop = oldScroll;
    // Give the browser one paint with the new page before doing WebGL teardown
    // or creating a map for the destination page.
    window.setTimeout(() => {
      mapsToDestroy.forEach(map => { try { map.remove(); } catch (_) { /* The old map node may already be detached. */ } });
      if (container.isConnected) initializeInteractiveMaps();
    }, 0);
  });
}
function renderPageStable() {
  const container = $('#pageContent');
  if (!container || !state.data) return;
  if (isDashboardPageScrolled()) {
    state.pendingRender = true;
    return;
  }
  if (state.page === 'dashboard') {
    renderDashboardInPlace();
    return;
  }
  const scrollTop = container.scrollTop;
  const nested = ['.table-wrap', '.session-list', '.ranking-list', '.court-status-grid'].flatMap(selector => $$(selector, container).map((node, index) => ({ selector, index, top: node.scrollTop, left: node.scrollLeft })));
  renderPage(true);
  container.scrollTop = scrollTop;
  nested.forEach(saved => {
    const nodes = $$(saved.selector, container);
    if (nodes[saved.index]) {
      nodes[saved.index].scrollTop = saved.top;
      nodes[saved.index].scrollLeft = saved.left;
    }
  });
  state.pendingRender = false;
}

function updateNavigation() {
  $$('.nav-item').forEach(button => button.classList.toggle('active', button.dataset.page === state.page));
  const labels = { dashboard: 'Dashboard', sessions: 'Open Play Sessions', players: 'Players', matches: 'Match Records', rankings: 'Player Rankings', courts: 'Courts & Locations', schedule: 'Schedule', reports: 'Reports', settings: 'Workspace & Tools' };
  $('#breadcrumb').textContent = labels[state.page] || 'Dashboard';
  $('#organizerName').textContent = state.organizer?.displayName || state.organizer?.username || 'HUSAY DINKERS';
}

let globalSearchRenderFrame = 0;
function cancelGlobalSearchRender() {
  if (globalSearchRenderFrame) window.cancelAnimationFrame(globalSearchRenderFrame);
  globalSearchRenderFrame = 0;
}
function scheduleGlobalSearchRender() {
  cancelGlobalSearchRender();
  globalSearchRenderFrame = window.requestAnimationFrame(() => {
    globalSearchRenderFrame = 0;
    renderPage(true);
  });
}
function setPage(page) {
  if (!['dashboard', 'sessions', 'players', 'matches', 'rankings', 'courts', 'schedule', 'reports', 'settings'].includes(page)) return;
  cancelGlobalSearchRender();
  $('#sidebar').classList.remove('mobile-open');
  $('#mobileScrim').classList.remove('visible');
  $('#topPopover').hidden = true;

  // Clicking the already-open item should not rebuild the page or restart its map.
  // Preserve the old behavior of clearing an active search on the current page.
  if (state.page === page) {
    if (state.query) {
      state.query = '';
      $('#globalSearch').value = '';
      renderPage(true);
    }
    return;
  }

  resetDashboardFilters();
  state.page = page;
  state.query = '';
  $('#globalSearch').value = '';
  updateNavigation();
  // Dashboard and Rankings now paint lightweight shells first; their ranking
  // calculations and map initialization happen after the first content paint.
  // Render the shell in this click task instead of waiting for another frame.
  state.navigationRequest += 1;
  renderPage(false);
}
function toast(message, type = 'success') {
  const node = document.createElement('div');
  node.className = 'toast';
  node.innerHTML = `${icon(type === 'error' ? 'info' : 'check')}<span>${escapeHTML(message)}</span>`;
  $('#toastRegion').append(node);
  window.setTimeout(() => node.remove(), 3400);
}
function modal(title, body, options = {}) {
  closeAllCustomSelectMenus();
  for (const mapId of ['sessionMapModal', 'courtLocationPinMap', 'sessionDetailsMiniMap']) {
    const existingMap = state.mapInstances.get(mapId);
    if (existingMap) { try { existingMap.remove(); } catch (_) {} state.mapInstances.delete(mapId); }
  }
  const root = $('#modalRoot');
  const labelledBy = options.hideHeader && options.ariaLabelledBy ? escapeHTML(options.ariaLabelledBy) : 'modalTitle';
  const headerMarkup = options.hideHeader ? '' : `<header class="modal-header"><div class="modal-heading-copy"><h2 id="modalTitle">${escapeHTML(title)}</h2>${options.subtitle ? `<p>${escapeHTML(options.subtitle)}</p>` : ''}</div><button type="button" class="icon-action" data-action="close-modal" aria-label="Close">${icon('close')}</button></header>`;
  root.innerHTML = `<div class="modal-backdrop" data-action="close-modal"></div><section class="modal-card ${options.wide ? 'wide' : ''} ${escapeHTML(options.className || '')}" role="dialog" aria-modal="true" aria-labelledby="${labelledBy}">${headerMarkup}<div class="modal-body">${body}</div></section>`;
  enhanceSelectControls(root);
  state.modal = title;
  const focusable = $('input:not([type=hidden]),.select-control-trigger,select:not(.select-control-native),textarea,button', root);
  if (focusable) focusable.focus({ preventScroll: true });
}
function closeModal() {
  closeAllCustomSelectMenus();
  pendingDuprExport = null;
  if (state.modal === 'Import Courts & Locations') pendingCourtImport = null;
  for (const mapId of ['sessionMapModal', 'courtLocationPinMap', 'sessionDetailsMiniMap']) {
    const map = state.mapInstances.get(mapId);
    if (map) { try { map.remove(); } catch (_) {} state.mapInstances.delete(mapId); }
  }
  $('#modalRoot').innerHTML = '';
  state.modal = null;
  flushPendingDashboardRender();
}
function datetimeLocalValue(value) {
  const parts = localDateParts(value);
  return parts.date && parts.time ? `${parts.date}T${parts.time}` : '';
}
function buildSessionRanking(session) {
  return getCachedSessionRanking(session);
}
function openSessionPodium(sessionId) {
  const session = state.data.sessions.find(item => item.id === sessionId);
  if (!session || session.isLive) return;
  const ranking = buildSessionRanking(session);
  const podium = ranking.slice(0, 3);
  const podiumMarkup = podium.length ? `<div class="session-podium">${podium.map((player, index) => `<article class="session-podium-card place-${index + 1}"><span class="session-podium-medal">${['🥇','🥈','🥉'][index]}</span><strong>${escapeHTML(player.name)}${player.nickname ? ` (${escapeHTML(player.nickname)})` : ''}</strong><span>${player.winRate}% win rate</span><small>${player.wins}W · ${player.losses}L · ${player.matches} matches</small></article>`).join('')}</div>` : emptyState('No ranking available yet', 'This session has no completed match results with a recorded winner.');
  const rows = ranking.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Rank</th><th>Player</th><th>Category</th><th>Wins</th><th>Losses</th><th>Win rate</th><th>Matches</th></tr></thead><tbody>${ranking.map((player, index) => `<tr><td class="primary-cell">${index + 1}</td><td class="primary-cell">${escapeHTML(player.name)}</td><td>${escapeHTML(player.category || '—')}</td><td>${player.wins}</td><td>${player.losses}</td><td>${player.winRate}%</td><td>${player.matches}</td></tr>`).join('')}</tbody></table></div>` : '';
  modal(`${session.title} — Session Podium`, `${podiumMarkup}${rows}<div class="detail-actions"><button class="btn" data-action="close-modal">Close</button></div>`, { wide: true });
}

function sessionAttendanceCardSignature(session) {
  const payload = JSON.stringify([
    String(session?.id || ''),
    session?.isLive === true,
    asArray(session?.attendees).map(person => [
      person?.id ?? person?._attendanceKey ?? '',
      person?.name ?? '', person?.nickname ?? '', person?.gender ?? '',
      person?.category ?? '', attendanceCheckInValue(person) ?? ''
    ])
  ]);
  let hash = 2166136261;
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${payload.length}-${hash >>> 0}`;
}

function sessionAttendanceCardMarkup(session) {
  const attendees = asArray(session?.attendees);
  const attendanceMarkup = attendees.length
    ? `<div class="session-attendance-list" role="list" aria-label="Session attendance" aria-live="polite" aria-relevant="additions text">${attendees.map((person, index) => {
        const personIndex = Number.isInteger(person.index) ? person.index : index;
        const displayNumber = index + 1;
        const playerName = String(person.name || 'Unnamed player').trim();
        const nickname = String(person.nickname || '').trim();
        const gender = String(person.gender || '').trim();
        const genderKey = gender.toLowerCase();
        const genderClass = genderKey === 'female' ? 'gender-female' : genderKey === 'male' ? 'gender-male' : '';
        const genderIcon = genderKey === 'female'
          ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="9" r="5.5"></circle><path d="M11 14.5v6m-3-3h6"></path></svg>'
          : genderKey === 'male'
            ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="14" r="5.5"></circle><path d="m14 10 6-6m-5 0h5v5"></path></svg>'
            : '';
        const category = String(person.category || '').trim();
        const categoryLabel = category ? categoryName(category).toUpperCase() : 'PLAYER';
        const categoryClass = `category-${category ? categoryCode(category).toLowerCase() : 'other'}`;
        const checkInTimeLabel = attendanceCheckInTimeLabel(attendanceCheckInValue(person));
        return `<article class="session-attendee-row" role="listitem">
          <span class="session-attendee-number" aria-hidden="true">${displayNumber}</span>
          <span class="session-attendee-copy">
            <span class="session-attendee-primary${genderIcon ? ' has-gender' : ''}"><strong title="${escapeHTML(`${playerName}${nickname ? ` (${nickname})` : ''}`)}">${escapeHTML(playerName)}${nickname ? ` (${escapeHTML(nickname)})` : ''}</strong>${genderIcon ? `<span class="session-attendee-gender ${genderClass}" role="img" aria-label="${escapeHTML(gender)}" title="${escapeHTML(gender)}">${genderIcon}</span>` : ''}</span>
            <span class="session-attendee-secondary">
              <span class="player-category-badge ${escapeHTML(categoryClass)}">${escapeHTML(categoryLabel)}</span>
              <span class="session-attendee-checkin-time${checkInTimeLabel ? '' : ' is-missing'}" title="${checkInTimeLabel ? `Check-in time: ${escapeHTML(checkInTimeLabel)}` : 'Check-in time not recorded'}">${escapeHTML(checkInTimeLabel || '—')}</span>
            </span>
          </span>
          <span class="session-attendance-actions">
            <button type="button" class="btn btn-sm" data-attendance-edit="${escapeHTML(session.id)}|${personIndex}" aria-label="Edit ${escapeHTML(playerName)} attendance">Edit</button>
            <button type="button" class="icon-action danger" data-attendance-delete="${escapeHTML(session.id)}|${personIndex}" title="Remove attendance" aria-label="Remove ${escapeHTML(playerName)} from attendance">${icon('trash')}</button>
          </span>
        </article>`;
      }).join('')}</div>`
    : `<div class="session-attendance-empty"><strong>No attendance yet</strong><span>No player attendance records were saved for this session.</span></div>`;

  return `<section class="session-details-card session-details-players-card" aria-labelledby="sessionAttendanceHeading" data-session-id="${escapeHTML(session.id)}" data-attendance-signature="${sessionAttendanceCardSignature(session)}">
    <div class="session-details-card-heading">
      <h3 id="sessionAttendanceHeading">ATTENDANCE <span class="session-details-count">(${attendees.length})</span></h3>
    </div>
    ${attendanceMarkup}
  </section>`;
}

function refreshOpenSessionDetailsAttendance() {
  const currentCard = $('.session-details-modal .session-details-players-card', $('#modalRoot'));
  if (!currentCard) return false;
  const sessionId = String(currentCard.dataset.sessionId || '');
  if (!sessionId) return false;
  const session = asArray(state.data?.sessions).find(item => String(item?.id || '') === sessionId);
  if (!session) return false;
  const signature = sessionAttendanceCardSignature(session);
  if (currentCard.dataset.attendanceSignature === signature) return false;

  const currentList = $('.session-attendance-list', currentCard);
  const previousScrollTop = currentList?.scrollTop || 0;
  const wasAtBottom = currentList
    ? currentList.scrollHeight - currentList.clientHeight - currentList.scrollTop <= 28
    : true;
  const wrapper = document.createElement('div');
  wrapper.innerHTML = sessionAttendanceCardMarkup(session).trim();
  const nextCard = wrapper.firstElementChild;
  if (!nextCard) return false;
  currentCard.replaceWith(nextCard);

  const nextList = $('.session-attendance-list', nextCard);
  if (nextList) {
    nextList.scrollTop = wasAtBottom
      ? nextList.scrollHeight
      : Math.min(previousScrollTop, Math.max(0, nextList.scrollHeight - nextList.clientHeight));
  }
  return true;
}

function openSessionDetails(sessionId) {
  const session = state.data.sessions.find(item => item.id === sessionId);
  if (!session) return;

  const attendees = asArray(session.attendees);
  const statusLabel = session.isLive ? 'LIVE' : 'COMPLETE';
  const statusClass = session.isLive ? 'live' : 'ended';
  const location = sessionLocationLabel(session);
  const courts = sessionCourtsLabel(session);
  const attendanceMarkup = sessionAttendanceCardMarkup(session);

  const body = `<div class="session-details-content">
    ${attendanceMarkup}

    <section class="session-details-card session-details-info-card" aria-labelledby="sessionDetailsHeading">
      <div class="session-details-info-heading">
        <div class="modal-heading-copy">
          <div class="session-details-heading-meta">
            <span class="session-details-eyebrow">SESSIONS</span>
            <span class="status-pill ${statusClass}">${session.isLive ? '<span class="live-status-dot" aria-hidden="true"></span>' : ''}${statusLabel}</span>
          </div>
          <h2 id="sessionDetailsHeading">${escapeHTML(session.title)}</h2>
        </div>
        <button type="button" class="icon-action session-details-close" data-action="close-modal" aria-label="Close session details">${icon('close')}</button>
      </div>

      <div class="session-details-facts">
        <div class="session-details-fact"><span>Date</span><strong>${escapeHTML(sessionDateLabel(session))}</strong></div>
        <div class="session-details-fact"><span>Time</span><strong>${escapeHTML(sessionTimeLabel(session))}</strong></div>
        <div class="session-details-fact"><span>Court number</span><strong>${escapeHTML(courts)}</strong></div>
        <div class="session-details-fact session-details-fact-location"><span>Location</span><strong>${escapeHTML(location)}</strong></div>
      </div>

      <div class="session-details-map-block">
        <div class="session-details-map-heading"><span>LOCATION MAP</span><span class="session-details-map-dot" aria-hidden="true"></span></div>
        <div id="sessionDetailsMiniMap" class="session-details-mini-map" role="application" aria-label="Interactive map preview for ${escapeHTML(location)}">
          <div class="map-loading">Loading map preview…</div>
        </div>
      </div>
    </section>
  </div>`;

  modal(session.title, body, {
    wide: true,
    className: 'session-details-modal',
    hideHeader: true,
    ariaLabelledBy: 'sessionDetailsHeading'
  });
  initializeSessionDetailsMiniMap(session);
}

async function initializeSessionDetailsMiniMap(session) {
  const mapId = 'sessionDetailsMiniMap';
  const node = document.getElementById(mapId);
  if (!node) return;

  const location = String(session?.location || session?.raw?.duprLocation || session?.raw?.location || '').trim();
  if (!location) {
    node.innerHTML = '<div class="session-details-map-empty">No saved location for this session.</div>';
    return;
  }

  // Reuse the same session-to-registered-court match used by the other map
  // canvases, so this preview can display the registered court's real logo.
  const matchedMapLocation = mapSessionsForPins(true).find(item =>
    asArray(item.sessions).some(entry => String(entry.id) === String(session.id))
  );
  const registeredCourt = asArray(matchedMapLocation?.courts)[0] || null;
  let coordinates = normalizeMapLocationCoordinates(
    registeredCourt?.locationCoordinates || matchedMapLocation?.coordinates ||
    session?.locationCoordinates || session?.raw?.duprLocationCoordinates || session?.raw?.locationCoordinates
  );
  if (!coordinates) coordinates = state.mapResolvedLocations.get(normalizeName(location)) || coordinatesFromText(location);
  if (!coordinates) coordinates = await photonLookup(location);
  if (!node.isConnected) return;
  if (coordinates && isPhilippinesCoordinate(Number(coordinates.lat), Number(coordinates.lon))) {
    state.mapResolvedLocations.set(normalizeName(location), coordinates);
  } else {
    node.innerHTML = '<div class="session-details-map-empty">Map preview is unavailable for this saved location.</div>';
    return;
  }

  try {
    const maplibre = await ensureMapLibreLoaded();
    if (!node.isConnected) return;
    node.innerHTML = '';
    const map = new maplibre.Map({
      container: node,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center: [Number(coordinates.lon), Number(coordinates.lat)],
      zoom: 14.2,
      minZoom: 4,
      maxZoom: 19,
      maxBounds: [[115.5, 4.0], [128.6, 22.4]],
      renderWorldCopies: false,
      pitch: 0,
      bearing: 0,
      scrollZoom: false,
      dragPan: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchZoomRotate: true,
      attributionControl: { compact: true },
      fadeDuration: 120
    });
    map.addControl(new maplibre.NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right');
    state.mapInstances.set(mapId, map);
    map.on('load', () => {
      if (!node.isConnected) return;
      const logo = registeredCourtLogo(registeredCourt);
      const markerElement = document.createElement('div');
      const isLive = Boolean(session?.isLive);
      const markerStatus = registeredCourt
        ? registeredCourtMapMarkerStatus(registeredCourt.registeredAt, isLive)
        : (isLive ? 'live' : 'idle');
      markerElement.className = `dashboard-map-pin${registeredCourt ? ' dashboard-map-pin-court' : ''}${markerStatus === 'live' ? ' is-live' : ''}${markerStatus === 'new' ? ' is-new' : ''}${logo ? ' has-logo' : ''}`;
      markerElement.setAttribute('role', 'img');
      markerElement.setAttribute('aria-label', `${registeredCourt?.name || 'Court location'}${isLive ? ' · Live session' : ''}`);
      markerElement.title = registeredCourt?.name || location;
      markerElement.innerHTML = dashboardMapPinMarkup(logo);
      const logoImage = markerElement.querySelector('.dashboard-map-pin-logo');
      if (logoImage) {
        logoImage.addEventListener('error', () => {
          markerElement.innerHTML = dashboardMapPinMarkup();
          markerElement.classList.remove('has-logo');
        }, { once: true });
      }
      new maplibre.Marker({ element: markerElement, anchor: logo ? 'center' : 'bottom' })
        .setLngLat([Number(coordinates.lon), Number(coordinates.lat)])
        .addTo(map);
      collapseMapAttribution(node);
      map.resize();
      window.setTimeout(() => {
        if (node.isConnected) {
          map.resize();
          collapseMapAttribution(node);
        }
      }, 80);
    });
    map.on('resize', () => collapseMapAttribution(node));
    map.on('error', event => {
      if (node.isConnected && event?.error && !node.querySelector('.maplibregl-canvas')) {
        node.innerHTML = '<div class="session-details-map-empty">Map tiles are temporarily unavailable.</div>';
      }
    });
  } catch (_) {
    if (node.isConnected) node.innerHTML = '<div class="session-details-map-empty">Map preview could not be loaded.</div>';
  }
}

function openSessionRename(sessionId) {
  const session = state.data.sessions.find(item => item.id === sessionId);
  if (!session || session.isLive) return;
  const endValue = datetimeLocalValue(session.endedAt);
  const coordinates = normalizeMapLocationCoordinates(session.locationCoordinates || session.raw?.duprLocationCoordinates || session.raw?.locationCoordinates);
  modal('Edit Open Play Session', `<form id="sessionRenameForm" data-session-id="${escapeHTML(session.id)}"><div class="form-grid"><div class="field full"><label for="renameSession">Session name</label><input id="renameSession" name="sessionName" maxlength="200" required value="${escapeHTML(session.title)}"></div>${courtLocationFieldMarkup(session.location || '', coordinates, false)}<div class="field full"><label for="renameSessionEnd">Session end date and time</label><input id="renameSessionEnd" name="endedAt" type="datetime-local" value="${escapeHTML(endValue)}"><small class="field-help">Changing the end time also adjusts the saved start time and match timestamps in the original records.</small></div><div class="field full"><div class="modal-footer form-footer"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save changes</button></div></div></div></form>`, { wide: true });
  const form = $('#sessionRenameForm');
  initializeCourtLocationPinMap(form, coordinates);
  if (session.location) prepareExistingCourtPinPreview(form, { name: '', location: session.location, locationCoordinates: coordinates });
}
function openParticipantEdit(sessionId, index) {
  const session = state.data.sessions.find(item => item.id === sessionId);
  const person = session?.attendees.find(item => item.index === index);
  if (!session || !person) return;
  const categories = ['BEG', 'NOV', 'INT', 'ADV', 'EXP'];
  modal('Edit Attendance Record', `<form id="participantEditForm" data-session-id="${escapeHTML(sessionId)}" data-index="${index}"><div class="participant-edit-grid"><div class="field full"><label for="participantName">Full name</label><input id="participantName" name="name" maxlength="100" required value="${escapeHTML(person.name)}"></div><div class="field"><label for="participantNickname">Nickname</label><input id="participantNickname" name="nickname" maxlength="60" value="${escapeHTML(person.nickname)}"></div><div class="field"><label for="participantGender">Gender</label><select id="participantGender" name="gender"><option value="">Not specified</option><option ${person.gender === 'Male' ? 'selected' : ''}>Male</option><option ${person.gender === 'Female' ? 'selected' : ''}>Female</option></select></div><div class="field full"><label for="participantCategory">Category</label><select id="participantCategory" name="category"><option value="">Not specified</option>${categories.map(code => `<option value="${code}" ${person.categoryCode === code ? 'selected' : ''}>${CATEGORY_NAMES[code]}</option>`).join('')}</select></div></div><div class="modal-footer form-footer"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save attendance</button></div></form>`);
}
async function openPlayerEdit(playerId) {
  const findPlayer = () => asArray(state.data?.players).find(item =>
    !item.historicalOnly && String(item.cloudId || item.id) === String(playerId)
  );
  let player = findPlayer();
  // The dashboard can receive a live Registered Player update just before a
  // click. Refresh once before declaring the selected player unavailable.
  if (!player) {
    await refreshData({ silent: true });
    player = findPlayer();
  }
  if (!player) {
    toast('This player is no longer in Registered Player. Refresh the page and try again.', 'error');
    return;
  }

  const categoryValue = String(player.categoryCode || categoryCode(player.category) || '').trim().toUpperCase();
  const currentCategory = /^(?:UNSPECIFIED|NOT SPECIFIED|NONE|N\/A)$/i.test(categoryValue) ? '' : categoryValue;
  const categoryOptions = [
    ['BEG', 'Beginner'], ['NOV', 'Novice'], ['INT', 'Intermediate'],
    ['ADV', 'Advanced'], ['EXP', 'Expert']
  ];
  if (currentCategory && !categoryOptions.some(([value]) => value === currentCategory)) {
    categoryOptions.push([currentCategory, categoryName(player.category)]);
  }

  const rawGender = String(player.gender || '').trim();
  const gender = ['Male', 'Female'].includes(rawGender) ? rawGender : '';
  const rawDuprId = String(player.duprId || player.dupr_id || player.duprID || '').trim();
  const normalizedDuprId = /^NR$/i.test(rawDuprId)
    ? ''
    : rawDuprId.replace(/^DUPR\s*:\s*/i, '').replace(/\s+/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);

  const playerStatsValue = playerStats(player);
  const durationMetrics = rankingMetricsFromCache(player);
  const gameDurationLabel = durationMetrics?.gameDurationLabel || '—';
  const totalAttendees = Number(playerStatsValue?.attendance) || 0;

  const avatarRaw = String(player.avatarId || '').trim();
  const avatarMatch = avatarRaw.match(/^(?:avatar[-_ ]?)?0?(\d{1,2})$/i);
  const avatarNumber = avatarMatch ? Number(avatarMatch[1]) : 0;
  const avatarPath = avatarNumber >= 1 && avatarNumber <= 21
    ? `/registration-avatar-${String(avatarNumber).padStart(2, '0')}.png`
    : '';
  const initialFallback = initials(player.name || 'Player');

  const lastUpdatedValue = state.raw?.updatedAt || player.updatedAt || player.updated_at || null;
  let lastUpdatedLabel = '—';
  if (lastUpdatedValue) {
    const lastUpdatedDate = new Date(lastUpdatedValue);
    if (!Number.isNaN(lastUpdatedDate.getTime())) {
      lastUpdatedLabel = new Intl.DateTimeFormat('en-PH', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Manila'
      }).format(lastUpdatedDate);
    }
  }

  const genderMarkup = [
    ['Male', 'male'], ['Female', 'female']
  ].map(([value, className]) => `
    <label class="player-profile-gender-option is-${className} ${gender === value ? 'is-selected' : ''}">
      <input type="radio" name="gender" value="${value}" ${gender === value ? 'checked' : ''}>
      <span>${value}</span>
    </label>`).join('');

  const categoryMarkup = categoryOptions.map(([value, label]) => `
    <option value="${escapeHTML(value)}" ${currentCategory === value ? 'selected' : ''}>${escapeHTML(label)}</option>`).join('');

  modal('Edit Player Profile', `
    <form id="playerEditForm" class="player-profile-form" data-player-id="${escapeHTML(player.cloudId || player.id)}">
      <div class="player-profile-main">
        <div class="player-profile-fields">
          <label class="player-profile-field" for="playerEditName">
            <span>Full name</span>
            <input id="playerEditName" name="name" type="text" maxlength="120" autocomplete="name" required value="${escapeHTML(player.name)}" placeholder="e.g. Jan Anaban">
          </label>

          <label class="player-profile-field" for="playerEditNickname">
            <span>Nickname</span>
            <input id="playerEditNickname" name="nickname" type="text" maxlength="80" autocomplete="nickname" value="${escapeHTML(player.nickname)}" placeholder="e.g. Jan">
          </label>

          <fieldset class="player-profile-field player-profile-gender-field">
            <legend>Gender</legend>
            <div class="player-profile-gender-options" role="radiogroup" aria-label="Gender">${genderMarkup}</div>
          </fieldset>

          <div class="player-profile-metrics-fields">
            <div class="player-profile-field">
              <span>Total game duration</span>
              <div class="player-profile-readonly-value" aria-label="Total game duration">${escapeHTML(gameDurationLabel)}</div>
            </div>
            <div class="player-profile-field">
              <span>Total attendees</span>
              <div class="player-profile-readonly-value" aria-label="Total attendees">${totalAttendees.toLocaleString('en-PH')}</div>
            </div>
          </div>

          <label class="player-profile-field" for="playerEditCategory">
            <span>Skill Category</span>
            <select id="playerEditCategory" name="category" class="player-profile-category-select" data-category="${escapeHTML(currentCategory)}">
              <option value="">Select skill category</option>
              ${categoryMarkup}
            </select>
          </label>

          <label class="player-profile-field" for="playerEditDuprId">
            <span>DUPR ID</span>
            <input id="playerEditDuprId" name="duprId" type="text" inputmode="text" maxlength="6" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" value="${escapeHTML(normalizedDuprId)}" placeholder="e.g. 123456">
          </label>
          <input id="playerEditSelfRating" name="selfRating" type="hidden" value="${escapeHTML(player.selfRating)}">
        </div>

        <aside class="player-profile-preview" aria-label="Player profile preview">
          <span class="player-profile-preview-heading">Preview</span>
          <div class="player-profile-avatar" id="playerProfileAvatar">
            ${avatarPath
              ? `<img id="playerProfileAvatarImage" src="${avatarPath}" alt="${escapeHTML(player.name)} profile avatar"><span id="playerProfileAvatarFallback" hidden>${escapeHTML(initialFallback)}</span>`
              : `<span id="playerProfileAvatarFallback">${escapeHTML(initialFallback)}</span>`}
          </div>
          <strong class="player-profile-preview-name" id="playerProfilePreviewName">${escapeHTML(player.name || 'Player Name')}</strong>
          <span class="player-profile-preview-nickname" id="playerProfilePreviewNickname" ${player.nickname ? '' : 'hidden'}>${escapeHTML(player.nickname || '')}</span>
          <span class="player-profile-preview-category category-${escapeHTML((currentCategory || 'none').toLowerCase())}" id="playerProfilePreviewCategory">${escapeHTML(currentCategory ? categoryName(currentCategory) : 'Skill category')}</span>
          <span class="player-profile-preview-dupr" id="playerProfilePreviewDupr">DUPR ${escapeHTML(normalizedDuprId || '—')}</span>
          <div class="player-profile-preview-stats">
            <div class="player-profile-preview-stat">
              <span>Total game duration</span>
              <strong id="playerProfilePreviewDuration">${escapeHTML(gameDurationLabel)}</strong>
            </div>
            <div class="player-profile-preview-stat">
              <span>Total attendees</span>
              <strong id="playerProfilePreviewAttendees">${totalAttendees.toLocaleString('en-PH')}</strong>
            </div>
          </div>
        </aside>
      </div>

      <footer class="player-profile-footer">
        <p>Last updated: <strong>${escapeHTML(lastUpdatedLabel)}</strong></p>
        <div class="player-profile-actions">
          <button type="button" class="player-profile-cancel" data-action="close-modal">Cancel</button>
          <button type="submit" class="player-profile-save">Save changes</button>
        </div>
      </footer>
    </form>`, { className: 'player-edit-modal' });

  const form = $('#playerEditForm');
  if (!form) return;
  const duprInput = $('#playerEditDuprId', form);
  const avatarImage = $('#playerProfileAvatarImage', form);
  const avatarFallback = $('#playerProfileAvatarFallback', form);

  if (avatarImage) {
    avatarImage.addEventListener('error', () => {
      avatarImage.hidden = true;
      if (avatarFallback) avatarFallback.hidden = false;
    }, { once: true });
  }

  if (duprInput) {
    duprInput.addEventListener('input', () => {
      duprInput.value = String(duprInput.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    });
  }

  const updatePlayerProfilePreview = () => {
    const name = String(form.elements.namedItem('name')?.value || '').trim() || 'Player Name';
    const nickname = String(form.elements.namedItem('nickname')?.value || '').trim();
    const selectedGender = String(form.elements.namedItem('gender')?.value || '');
    const selectedCategory = String(form.elements.namedItem('category')?.value || '').trim().toUpperCase();
    const duprId = String(duprInput?.value || '').trim().toUpperCase();

    const previewName = $('#playerProfilePreviewName', form);
    const previewNickname = $('#playerProfilePreviewNickname', form);
    const previewCategory = $('#playerProfilePreviewCategory', form);
    const previewDupr = $('#playerProfilePreviewDupr', form);
    const categorySelect = $('#playerEditCategory', form);

    if (previewName) previewName.textContent = name;
    if (avatarImage) avatarImage.alt = `${name} profile avatar`;
    if (previewNickname) {
      previewNickname.textContent = nickname;
      previewNickname.hidden = !nickname;
    }
    if (previewCategory) {
      previewCategory.textContent = selectedCategory ? categoryName(selectedCategory) : 'Skill category';
      previewCategory.className = `player-profile-preview-category category-${(selectedCategory || 'none').toLowerCase()}`;
    }
    if (previewDupr) previewDupr.textContent = `DUPR ${duprId || '—'}`;
    if (categorySelect) {
      categorySelect.dataset.category = selectedCategory;
      const categorySelectShell = categorySelect.closest('.select-control-shell');
      if (categorySelectShell) categorySelectShell.dataset.category = selectedCategory;
    }
    if (avatarFallback) avatarFallback.textContent = initials(name);

    form.querySelectorAll('.player-profile-gender-option').forEach(option => {
      const input = option.querySelector('input');
      option.classList.toggle('is-selected', Boolean(input?.checked && input.value === selectedGender));
    });
  };

  form.addEventListener('input', updatePlayerProfilePreview);
  form.addEventListener('change', updatePlayerProfilePreview);
  updatePlayerProfilePreview();
}
function matchEditPlayerProfile(match, side, index) {
  const snapshots = asArray(match?.raw?.[`${side}Players`]);
  const snapshot = snapshots[index] || {};
  const name = String(asArray(side === 'team1' ? match?.teamANames : match?.teamBNames)[index] || snapshot.name || '').trim();
  const cloudId = String(snapshot.registeredCloudId || snapshot.registrationCloudId || snapshot.cloudId || snapshot.playerId || '').trim();
  const profile = asArray(state.data?.players).find(player => !player.historicalOnly && (
    cloudId
      ? String(player.cloudId || '') === cloudId
      : (name && normalizeName(player.name) === normalizeName(name))
  ));
  const selectedCloudId = String(profile?.cloudId || '').trim();
  return {
    cloudId: selectedCloudId,
    name: String(profile?.name || name || 'Player'),
    nickname: String(profile?.nickname || snapshot.nickname || '').trim(),
    duprId: String(profile?.duprId || snapshot.duprId || '').trim(),
    gender: String(profile?.gender || snapshot.gender || '').trim(),
    category: String(profile?.category || snapshot.category || '').trim(),
    original: !selectedCloudId
  };
}
function matchEditPlayerChipMarkup(player, side, index) {
  const displayName = `${player.name}${player.nickname ? ` (${player.nickname})` : ''}`;
  return `<div class="match-player-chip" data-cloud-id="${escapeHTML(player.cloudId)}" data-player-name="${escapeHTML(player.name)}" data-original-player="${player.original ? 'true' : 'false'}"><span class="match-player-avatar">${escapeHTML(initials(player.name))}</span><span class="match-player-copy"><strong>${escapeHTML(displayName)}</strong><small>DUPR: ${escapeHTML(player.duprId || '—')}</small></span><button type="button" class="match-player-remove" data-match-player-clear data-side="${side}" data-index="${index}" aria-label="Remove ${escapeHTML(player.name)}">×</button></div>`;
}
function matchEditPlayerSearchMarkup(side, index, value = '') {
  return `<div class="match-player-search-wrap"><input type="search" class="match-player-search" data-match-player-search data-side="${side}" data-index="${index}" autocomplete="off" placeholder="Enter player name" value="${escapeHTML(value)}" aria-label="Search Registered Player for ${side === 'team1' ? 'Team 1' : 'Team 2'} slot ${index + 1}"><div class="match-player-suggestions" data-match-player-suggestions hidden></div></div>`;
}
function matchEditPlayerSlotMarkup(match, side, index) {
  const player = matchEditPlayerProfile(match, side, index);
  const playerNameKey = normalizeName(player.name);
  const hasSavedPlayer = Boolean(player.name && !['player', 'unspecified', 'unnamed player', 'unknown player'].includes(playerNameKey));
  return `<div class="match-player-slot" data-match-player-slot data-side="${side}" data-index="${index}">${hasSavedPlayer ? matchEditPlayerChipMarkup(player, side, index) : matchEditPlayerSearchMarkup(side, index)}</div>`;
}
function matchEditCourtOptions(match, session) {
  const names = [
    match?.courtName,
    ...asArray(session?.courtNames),
    ...asArray(state.data?.registeredCourts).map(court => court?.name)
  ].map(value => String(value || '').trim()).filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b));
}
function updateMatchEditScoreState(form) {
  if (!form) return;
  const scoreA = form.querySelector('[name=scoreA]');
  const scoreB = form.querySelector('[name=scoreB]');
  const teamA = form.querySelector('[data-score-team=team1]');
  const teamB = form.querySelector('[data-score-team=team2]');
  const a = Number(scoreA?.value);
  const b = Number(scoreB?.value);
  const valid = scoreA?.value !== '' && scoreB?.value !== '' && Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a <= 99 && b <= 99 && a !== b;
  teamA?.classList.toggle('is-winning', valid && a > b);
  teamA?.classList.toggle('is-losing', valid && a < b);
  teamB?.classList.toggle('is-winning', valid && b > a);
  teamB?.classList.toggle('is-losing', valid && b < a);
}
function matchEditSuggestionsMarkup(query, currentSlot) {
  const search = normalizeName(query);
  const form = currentSlot?.closest('#matchEditForm');
  const otherSelectedChips = asArray(form ? [...form.querySelectorAll('.match-player-chip[data-cloud-id]')] : [])
    .filter(chip => chip.closest('[data-match-player-slot]') !== currentSlot);
  const selectedIds = new Set(otherSelectedChips.map(chip => String(chip.dataset.cloudId || '').trim()).filter(Boolean));
  const selectedNames = new Set(otherSelectedChips.map(chip => normalizeName(chip.dataset.playerName)).filter(Boolean));
  const players = asArray(state.data?.players)
    .filter(player => !player.historicalOnly && String(player.cloudId || '').trim())
    .filter(player => !selectedIds.has(String(player.cloudId || '').trim()) && !selectedNames.has(normalizeName(player.name)))
    .filter(player => {
      if (!search) return true;
      return [player.name, player.nickname, player.duprId, player.ppmId]
        .some(value => normalizeName(value).includes(search));
    })
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
    .slice(0, 8);
  if (!players.length) return '<div class="match-player-suggestion-empty">No matching registered player found</div>';
  return players.map(player => {
    const cloudId = String(player.cloudId || '');
    return `<button type="button" class="match-player-suggestion" data-match-player-select data-cloud-id="${escapeHTML(cloudId)}"><span class="match-player-avatar">${escapeHTML(initials(player.name))}</span><span><strong>${escapeHTML(player.name)}</strong><small>DUPR: ${escapeHTML(player.duprId || '—')}</small></span></button>`;
  }).join('');
}
function openMatchEdit(matchKey) {
  const match = state.data.matches.find(item => item.key === matchKey);
  const isDuprMatch = match?.duprMatch === true;
  if (!match || (isDuprMatch && !match.isScored)) return;
  const session = state.data.sessions.find(item => String(item.id) === String(match.sessionId));
  const scoreA = Number.isInteger(match.scoreA) ? match.scoreA : 0;
  const scoreB = Number.isInteger(match.scoreB) ? match.scoreB : 0;
  const courtOptions = matchEditCourtOptions(match, session);
  const teamA = asArray(match.teamANames);
  const teamB = asArray(match.teamBNames);
  const teamASlotCount = Math.max(teamA.length, asArray(match.raw?.team1Players).length, asArray(match.raw?.team1Ids).length, asArray(match.teamA).length);
  const teamBSlotCount = Math.max(teamB.length, asArray(match.raw?.team2Players).length, asArray(match.raw?.team2Ids).length, asArray(match.teamB).length);
  const teamASlots = Array.from({ length: teamASlotCount }, (_, index) => matchEditPlayerSlotMarkup(match, 'team1', index)).join('');
  const teamBSlots = Array.from({ length: teamBSlotCount }, (_, index) => matchEditPlayerSlotMarkup(match, 'team2', index)).join('');
  const title = String(match.sessionName || session?.title || 'Open Play Session');
  const duration = String(match.durationLabel || 'Not recorded');
  const courtListId = `matchEditCourts-${String(match.id).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const teamAScoreMarkup = isDuprMatch
    ? `<div class="match-edit-team-score"><span class="match-edit-score-label">Score:</span><div class="match-edit-score-pair" data-score-team="team1"><input type="number" name="scoreA" min="0" max="99" step="1" inputmode="numeric" required value="${scoreA}" aria-label="Team 1 score"></div></div>`
    : '';
  const teamBScoreMarkup = isDuprMatch
    ? `<div class="match-edit-team-score"><span class="match-edit-score-label">Score:</span><div class="match-edit-score-pair" data-score-team="team2"><input type="number" name="scoreB" min="0" max="99" step="1" inputmode="numeric" required value="${scoreB}" aria-label="Team 2 score"></div></div>`
    : '';
  const nonDuprNote = isDuprMatch
    ? ''
    : '<div class="match-edit-score-locked-note">NON-DUPR match · Player swaps are enabled. Score editing is locked.</div>';
  const body = `<form id="matchEditForm" data-session-id="${escapeHTML(match.sessionId)}" data-match-id="${escapeHTML(match.id)}" data-dupr-match="${isDuprMatch ? 'true' : 'false'}"><div class="match-edit-form-body">
    <div class="match-edit-session-title">${escapeHTML(title)}</div>
    <div class="match-edit-meta-grid">
      <label class="match-edit-meta-field"><span>Date</span><input type="date" name="date" required value="${escapeHTML(match.date || '')}"></label>
      <label class="match-edit-meta-field"><span>Court</span><input type="text" name="court" list="${escapeHTML(courtListId)}" maxlength="100" required value="${escapeHTML(match.courtName === 'Not recorded' ? '' : match.courtName || '')}" placeholder="Court name"><datalist id="${escapeHTML(courtListId)}">${courtOptions.map(name => `<option value="${escapeHTML(name)}"></option>`).join('')}</datalist></label>
      <div class="match-edit-meta-field match-edit-duration"><span>Duration</span><strong>${escapeHTML(duration)}</strong></div>
    </div>
    <div class="match-edit-teams">
      <section class="match-edit-team" aria-label="Team 1 players${isDuprMatch ? ' and score' : ''}">
        <h3>Team 1</h3>
        <div class="match-edit-player-list">${teamASlots}</div>
        ${teamAScoreMarkup}
      </section>
      <div class="match-edit-versus" aria-hidden="true">VS</div>
      <section class="match-edit-team" aria-label="Team 2 players${isDuprMatch ? ' and score' : ''}">
        <h3>Team 2</h3>
        <div class="match-edit-player-list">${teamBSlots}</div>
        ${teamBScoreMarkup}
      </section>
      ${nonDuprNote}
    </div>
  </div>
  <footer class="match-edit-footer"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save Changes</button></footer>
</form>`;
  modal(isDuprMatch ? 'Edit Match Score' : 'Edit Match Players', body, { wide: true, className: 'match-edit-modal' });
  if (isDuprMatch) updateMatchEditScoreState($('#matchEditForm'));
}

async function openOrganizerSettings() {
  try {
    const response = await api('/api/organizer-settings');
    const organizer = response.organizer || {};
    modal('Edit Workspace Profile', `<form id="organizerSettingsForm"><div class="form-grid"><div class="field full"><label for="workspaceDisplayName">Club / organizer name</label><input id="workspaceDisplayName" name="displayName" maxlength="80" required value="${escapeHTML(organizer.displayName || '')}"></div><div class="field"><label for="workspaceDuprId">Organizer DUPR ID</label><input id="workspaceDuprId" name="duprId" maxlength="6" minlength="6" pattern="[A-Za-z0-9]{6}" value="${escapeHTML(organizer.duprId || '')}" placeholder="6 characters"><small class="field-help">Exactly 6 letters or numbers.</small></div><div class="field"><label for="workspaceLogo">Club logo (optional)</label><input id="workspaceLogo" name="profileImage" type="file" accept="image/png,image/jpeg,image/webp"><small class="field-help">PNG, JPG or WebP, maximum 2 MB.</small></div><div class="field full"><label class="checkbox-field"><input type="checkbox" name="showOnLeaderboard" ${organizer.showOnLeaderboard !== false ? 'checked' : ''}> Show this club on organizer leaderboard</label></div><div class="field full"><div class="notice-box">Password change is optional. Leave password fields blank to keep your current password.</div></div><div class="field"><label for="workspaceCurrentPassword">Current password</label><input id="workspaceCurrentPassword" name="currentPassword" type="password" autocomplete="current-password"></div><div class="field"><label for="workspaceNewPassword">New password</label><input id="workspaceNewPassword" name="newPassword" type="password" minlength="8" maxlength="200" autocomplete="new-password"></div><div class="field full"><label for="workspaceConfirmPassword">Confirm new password</label><input id="workspaceConfirmPassword" name="confirmPassword" type="password" minlength="8" maxlength="200" autocomplete="new-password"></div></div><div class="modal-footer form-footer"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save profile</button></div></form>`, { wide: true });
  } catch (error) { toast(error.message || 'Unable to load workspace settings.', 'error'); }
}
function courtLocationFieldMarkup(value = '', coordinates = null, required = true) {
  const saved = normalizeMapLocationCoordinates(coordinates);
  const lat = saved?.lat ?? '';
  const lon = saved?.lon ?? '';
  const label = saved?.label || '';
  return `<div class="field full court-location-field"><label for="registerCourtLocation">Court location</label><div class="court-location-input-wrap"><input id="registerCourtLocation" name="courtLocation" data-court-location-input maxlength="250" autocomplete="off" role="combobox" aria-autocomplete="list" aria-haspopup="listbox" aria-controls="registerCourtLocationSuggestions" aria-expanded="false" ${required ? 'required' : ''} value="${escapeHTML(value)}" placeholder="Search a court, venue, street, barangay, or city in the Philippines"><div id="registerCourtLocationSuggestions" class="court-location-suggestions" data-court-location-suggestions role="listbox" aria-label="Philippines location search results" hidden></div></div><input type="hidden" data-court-location-lat value="${escapeHTML(lat)}"><input type="hidden" data-court-location-lon value="${escapeHTML(lon)}"><input type="hidden" data-court-location-label value="${escapeHTML(label)}"><input type="hidden" data-court-location-place-id value="${escapeHTML(saved?.placeId || saved?.osmId || '')}"><input type="hidden" data-court-location-pin-id value="${escapeHTML(saved?.pinId || '')}"><input type="hidden" data-court-location-pin-confirmed value="${saved?.verified === true ? 'true' : 'false'}"><input type="hidden" data-court-location-pin-source value="${escapeHTML(saved?.source || '')}"><small class="field-help">Search a court, venue, or address in the Philippines, then choose the correct result. Drag the red pin or tap the map to set the exact court entrance; the selected place ID or generated pin ID is saved with the location.</small><div class="court-location-map-heading"><strong>Pin the exact court location</strong><span>Drag pin or tap map</span></div><div class="court-location-pin-map" data-court-location-map role="application" aria-label="Map for placing the exact pickleball court pin"><div class="map-loading">Loading court pin map…</div></div><span class="field-help" id="registerCourtLocationStatus" aria-live="polite">${saved ? 'Saved court pin loaded. Drag it or tap the map to correct the exact location.' : 'Search a place first, or zoom in and tap the exact court location on the map.'}</span></div>`;
}

function courtLogoFieldMarkup(existingLogo = '', edit = false) {
  return `<div class="field full"><label for="registerCourtLogo">Court logo</label><input id="registerCourtLogo" name="courtLogo" type="file" accept="image/png,image/jpeg,image/webp" ${edit ? '' : 'required'}><small class="field-help">PNG, JPG or WebP. ${edit ? 'Choose a new file only if you want to replace the current logo.' : 'This logo will appear inside the court pin on CourtMap.'}</small><div class="court-logo-preview" id="registerCourtLogoPreview" ${existingLogo ? '' : 'hidden'}>${existingLogo ? `<img src="${escapeHTML(existingLogo)}" alt="Current court logo preview">` : ''}</div></div>`;
}
function openRegisterCourtModal() {
  modal('Register a Court on a Session', `<form id="registerCourtForm"><div class="form-grid">${courtLogoFieldMarkup()}<div class="field full"><label for="registerCourtName">Court name</label><input id="registerCourtName" name="courtName" maxlength="100" required placeholder="Enter court name"></div>${courtLocationFieldMarkup()}</div><div class="modal-footer form-footer"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">${icon('plus')} Register Court</button></div></form>`, { wide: true });
  initializeCourtLocationPinMap($('#registerCourtForm'));
}
function openEditRegisteredCourtModal(courtId) {
  const court = asArray(state.data?.registeredCourts).find(item => String(item.id) === String(courtId));
  if (!court) { toast('Registered court not found. Refresh the page and try again.', 'error'); return; }
  modal('Edit Registered Court', `<form id="editRegisteredCourtForm" data-court-id="${escapeHTML(court.id)}"><div class="form-grid">${courtLogoFieldMarkup(court.logo, true)}<div class="field full"><label for="registerCourtName">Court name</label><input id="registerCourtName" name="courtName" maxlength="100" required value="${escapeHTML(court.name)}" placeholder="Enter court name"></div>${courtLocationFieldMarkup(court.location, court.locationCoordinates)}</div><div class="modal-footer form-footer"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save Changes</button></div></form>`, { wide: true });
  const form = $('#editRegisteredCourtForm');
  initializeCourtLocationPinMap(form, court.locationCoordinates);
  prepareExistingCourtPinPreview(form, court);
}
function readCourtLogoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      reject(new Error('Choose a PNG, JPG or WebP court logo no larger than 2 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The selected court logo could not be read.'));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error('The selected court logo is not a valid image.'));
      image.onload = () => {
        const maxDimension = 320;
        const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) { reject(new Error('The court logo could not be prepared.')); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let result = canvas.toDataURL('image/webp', 0.82);
        if (!result.startsWith('data:image/webp;base64,')) result = canvas.toDataURL('image/png');
        if (result.length > 450000) { reject(new Error('The court logo is still too large after resizing. Choose a smaller image.')); return; }
        resolve(result);
      };
      image.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) return reject(new Error('Choose a PNG, JPG or WebP logo no larger than 2 MB.'));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('The selected logo could not be read.'));
    reader.readAsDataURL(file);
  });
}

async function withRefresh(successMessage, requestFn, page = state.page) {
  try {
    await requestFn();
    await refreshData({ silent: true });
    closeModal();
    state.page = page;
    renderPage(true);
    if (successMessage) toast(successMessage);
  } catch (error) {
    toast(error.message || 'The change could not be saved.', 'error');
  }
}
function parseComposite(value) {
  const parts = String(value || '').split('|');
  return { sessionId: parts[0] || '', index: Number(parts[1]) };
}
function getMatchByKey(key) { return state.data.matches.find(match => match.key === key); }

function populateStaticIcons() { $$('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); }); }
function closeMobileNav() { $('#sidebar').classList.remove('mobile-open'); $('#mobileScrim').classList.remove('visible'); }

// Export DUPR is handled in the capture phase because Match Records is rebuilt
// dynamically after navigation/refresh. This keeps the export button reliable
// even when other delegated page handlers are changed or stop bubbling.
document.addEventListener('click', event => {
  const exportButton = event.target?.closest?.('button[data-action="export-dupr"]');
  if (!exportButton) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  try {
    openDuprExportReview();
    const modalRoot = $('#modalRoot');
    if (!modalRoot?.querySelector('.dupr-export-modal')) {
      throw new Error('The DUPR export review window could not be displayed.');
    }
  } catch (error) {
    console.error('Unable to open the DUPR export review:', error);
    toast(error?.message || 'Unable to open the DUPR export review. Please refresh and try again.', 'error');
  }
}, true);

// Main click delegation keeps controls stable when view HTML is refreshed.
// Mouse users can drag the horizontal court strip just like a touch swipe.
let courtStripDrag = null;
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !event.isPrimary) return;
  const viewport = event.target.closest('.court-status-grid');
  if (!viewport || viewport.scrollWidth <= viewport.clientWidth + 1) return;
  courtStripDrag = { viewport, pointerId: event.pointerId, startX: event.clientX, startScrollLeft: viewport.scrollLeft, moved: false };
  // Capture the pointer so dragging keeps working even when the cursor leaves the court strip.
  try { viewport.setPointerCapture(event.pointerId); } catch (_) {}
});
document.addEventListener('pointermove', event => {
  if (!courtStripDrag || event.pointerId !== courtStripDrag.pointerId) return;
  const delta = event.clientX - courtStripDrag.startX;
  if (!courtStripDrag.moved && Math.abs(delta) < 3) return;
  courtStripDrag.moved = true;
  const viewport = courtStripDrag.viewport;
  viewport.classList.add('is-dragging');
  const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
  viewport.scrollLeft = Math.min(maxScroll, Math.max(0, courtStripDrag.startScrollLeft - delta));
  event.preventDefault();
});
function finishCourtStripDrag(event) {
  if (!courtStripDrag || (event && event.pointerId !== courtStripDrag.pointerId)) return;
  const { viewport, pointerId } = courtStripDrag;
  viewport.classList.remove('is-dragging');
  try { if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId); } catch (_) {}
  courtStripDrag = null;
}
document.addEventListener('pointerup', finishCourtStripDrag);
document.addEventListener('pointercancel', finishCourtStripDrag);

// Mouse users can drag the attendance history horizontally; touch and stylus
// devices use the browser's native horizontal pan on the same scroll viewport.
let attendanceChartDrag = null;
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !event.isPrimary) return;
  const viewport = event.target.closest('.page-dashboard .attendance-plot');
  if (!viewport || viewport.scrollWidth <= viewport.clientWidth + 1) return;
  attendanceChartDrag = {
    viewport,
    pointerId: event.pointerId,
    startX: event.clientX,
    startScrollLeft: viewport.scrollLeft,
    moved: false
  };
  try { viewport.setPointerCapture(event.pointerId); } catch (_) {}
});
document.addEventListener('pointermove', event => {
  if (!attendanceChartDrag || event.pointerId !== attendanceChartDrag.pointerId) return;
  const delta = event.clientX - attendanceChartDrag.startX;
  if (!attendanceChartDrag.moved && Math.abs(delta) < 3) return;
  attendanceChartDrag.moved = true;
  attendanceChartDrag.viewport.classList.add('is-dragging');
  attendanceChartDrag.viewport.scrollLeft = Math.max(0, Math.min(
    attendanceChartDrag.viewport.scrollWidth - attendanceChartDrag.viewport.clientWidth,
    attendanceChartDrag.startScrollLeft - delta
  ));
  event.preventDefault();
});
function finishAttendanceChartDrag(event) {
  if (!attendanceChartDrag || (event && event.pointerId !== attendanceChartDrag.pointerId)) return;
  const { viewport, pointerId } = attendanceChartDrag;
  viewport.classList.remove('is-dragging');
  try { if (viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId); } catch (_) {}
  attendanceChartDrag = null;
}
document.addEventListener('pointerup', finishAttendanceChartDrag);
document.addEventListener('pointercancel', finishAttendanceChartDrag);

// Pause automatic DOM replacement while a pointer gesture is in progress.
document.addEventListener('pointerdown', event => {
  if ($('#pageContent').contains(event.target)) state.pointerInteraction = true;
}, true);
function finishDashboardPointerInteraction() {
  state.pointerInteraction = false;
  flushPendingDashboardRender();
}
document.addEventListener('pointerup', finishDashboardPointerInteraction);
document.addEventListener('pointercancel', finishDashboardPointerInteraction);
window.addEventListener('blur', finishDashboardPointerInteraction);

document.addEventListener('click', async event => {
  const matchPlayerClear = event.target.closest('[data-match-player-clear]');
  if (matchPlayerClear) {
    event.preventDefault();
    const slot = matchPlayerClear.closest('[data-match-player-slot]');
    if (!slot) return;
    const side = slot.dataset.side || 'team1';
    const index = Number(slot.dataset.index || 0);
    slot.innerHTML = matchEditPlayerSearchMarkup(side, index);
    const input = slot.querySelector('[data-match-player-search]');
    const suggestions = slot.querySelector('[data-match-player-suggestions]');
    if (suggestions) {
      suggestions.innerHTML = matchEditSuggestionsMarkup('', slot);
      suggestions.hidden = false;
    }
    input?.focus();
    return;
  }
  const matchPlayerSelect = event.target.closest('[data-match-player-select]');
  if (matchPlayerSelect) {
    event.preventDefault();
    const slot = matchPlayerSelect.closest('[data-match-player-slot]');
    const cloudId = String(matchPlayerSelect.dataset.cloudId || '').trim();
    const player = asArray(state.data?.players).find(item => !item.historicalOnly && String(item.cloudId || '').trim() === cloudId);
    if (!slot || !player || !cloudId) return;
    const side = slot.dataset.side || 'team1';
    const index = Number(slot.dataset.index || 0);
    slot.innerHTML = matchEditPlayerChipMarkup({
      cloudId,
      name: String(player.name || 'Player'),
      nickname: String(player.nickname || ''),
      duprId: String(player.duprId || '')
    }, side, index);
    // Refresh any other open player picker so an already selected name cannot
    // accidentally be chosen for a second slot in the same match.
    const form = slot.closest('#matchEditForm');
    form?.querySelectorAll('[data-match-player-search]').forEach(input => {
      const targetSlot = input.closest('[data-match-player-slot]');
      const list = targetSlot?.querySelector('[data-match-player-suggestions]');
      if (list && !list.hidden) list.innerHTML = matchEditSuggestionsMarkup(input.value, targetSlot);
    });
    return;
  }
  if (!event.target.closest('.match-player-search-wrap')) {
    document.querySelectorAll('#matchEditForm [data-match-player-suggestions]').forEach(list => { list.hidden = true; });
  }
  const registeredCourtMapFocus = event.target.closest('[data-map-focus-court-id]');
  if (registeredCourtMapFocus) {
    await focusRegisteredCourtOnMap(registeredCourtMapFocus.dataset.mapFocusCourtId || '');
    return;
  }
  const courtLocationOption = event.target.closest('[data-court-location-option]');
  if (courtLocationOption) {
    const form = courtLocationOption.closest('form');
    const input = form?.querySelector('[data-court-location-input]');
    if (form && input) {
      form._courtPinRevision = Number(form._courtPinRevision || 0) + 1;
      const label = courtLocationOption.dataset.label || '';
      courtLocationSearchToken += 1;
      if (courtLocationSearchTimer) window.clearTimeout(courtLocationSearchTimer);
      input.value = label;
      const suggestions = form.querySelector('[data-court-location-suggestions]');
      if (suggestions) { suggestions.hidden = true; suggestions.innerHTML = ''; }
      input.setAttribute('aria-expanded', 'false');
      courtLocationActiveIndex = -1;
      const lat = Number(courtLocationOption.dataset.lat);
      const lon = Number(courtLocationOption.dataset.lon);
      const placeId = String(courtLocationOption.dataset.placeId || '').trim();
      const selectedSource = String(courtLocationOption.dataset.source || '').trim();
      input.dataset.selectedLocation = 'true';
      if (isPhilippinesCoordinate(lat, lon)) {
        moveCourtLocationPin(form, { lat, lon, placeId, osmId: placeId.startsWith('osm:') ? placeId : '' }, {
          confirmed: true,
          source: selectedSource || 'map-search',
          label,
          zoom: 16,
          placeId,
          osmId: placeId.startsWith('osm:') ? placeId : ''
        });
      } else if (selectedSource === 'gensan-court-directory') {
        previewGensanDirectoryVenueOnMap(form, {
          name: courtLocationOption.querySelector('strong')?.textContent || label,
          address: courtLocationOption.querySelector('small')?.textContent || ''
        });
      } else {
        const status = form.querySelector('#registerCourtLocationStatus');
        if (status) status.textContent = 'This map result has no usable GPS coordinates. Tap the exact court location on the map before saving.';
      }
    }
    return;
  }
  const courtImportFilter = event.target.closest('[data-court-import-filter]');
  if (courtImportFilter && pendingCourtImport) {
    pendingCourtImport.filter = courtImportFilter.dataset.courtImportFilter || 'all';
    applyCourtImportPreviewFilters();
    return;
  }
  const playerImportFilter = event.target.closest('[data-player-import-filter]');
  if (playerImportFilter && pendingPlayerImport) {
    pendingPlayerImport.filter = playerImportFilter.dataset.playerImportFilter || 'all';
    applyPlayerImportPreviewFilters();
    return;
  }
  const duprExportFilter = event.target.closest('[data-dupr-export-filter]');
  if (duprExportFilter && pendingDuprExport) {
    pendingDuprExport.filter = duprExportFilter.dataset.duprExportFilter || 'all';
    applyDuprExportPreviewFilters();
    return;
  }

  const playerMetricFilterButton = event.target.closest('[data-player-metric-filter]');
  if (playerMetricFilterButton && state.page === 'players') {
    const selectedFilter = playerMetricFilterButton.dataset.playerMetricFilter || 'all';
    const allowedFilters = ['male', 'female', 'dupr', 'non-dupr'];
    if (!allowedFilters.includes(selectedFilter)) return;
    state.filters.playerMetric = state.filters.playerMetric === selectedFilter ? 'all' : selectedFilter;
    $$('[data-player-metric-filter]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.playerMetricFilter === state.filters.playerMetric));
    });
    const playersWrap = $('#playersTableWrap');
    if (playersWrap) playersWrap.innerHTML = playersTable(getFilteredRegisteredPlayers());
    return;
  }

  const sessionStatusButton = event.target.closest('[data-session-status-filter]');
  if (sessionStatusButton) {
    const nextStatus = sessionStatusButton.dataset.sessionStatusFilter || 'all';
    if (!['all', 'Live', 'Completed'].includes(nextStatus)) return;
    state.filters.sessionStatus = nextStatus;
    const statusFilter = sessionStatusButton.closest('.session-status-filter');
    if (statusFilter) {
      statusFilter.dataset.active = nextStatus.toLowerCase();
      $$('[data-session-status-filter]', statusFilter).forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.sessionStatusFilter === nextStatus));
      });
    }
    const sessionList = $('.session-list');
    if (sessionList) sessionList.innerHTML = sessionHistoryListMarkup();
    return;
  }

  const matchTypeButton = event.target.closest('[data-match-type-filter]');
  if (matchTypeButton) {
    const nextMatchType = matchTypeButton.dataset.matchTypeFilter;
    if (!['all', 'dupr', 'non-dupr'].includes(nextMatchType)) return;
    state.filters.matchType = nextMatchType;
    const matchTypeFilter = matchTypeButton.closest('.match-type-filter');
    if (matchTypeFilter) {
      matchTypeFilter.dataset.active = nextMatchType;
      $$('.match-type-option', matchTypeFilter).forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.matchTypeFilter === nextMatchType));
      });
    }
    const recordsWrap = $('#matchRecordsTableWrap');
    if (recordsWrap) recordsWrap.innerHTML = matchesTable(filteredMatchRecords());
    updateFilteredMatchRecordsMetric();
    return;
  }

  const pageButton = event.target.closest('[data-page]');
  if (pageButton) { event.preventDefault(); setPage(pageButton.dataset.page); return; }

  const navigationButton = event.target.closest('[data-navigate]');
  if (navigationButton) { event.preventDefault(); openToolTab(navigationButton.dataset.navigate); return; }

  const actionButton = event.target.closest('[data-action]');
  if (actionButton) {
    const action = actionButton.dataset.action;
    if (action === 'close-modal') { closeModal(); return; }
    if (action === 'open-menu-action-filters') { openMenuActionFilters(); return; }
    if (action === 'save-menu-action-filters') { await saveMenuActionFilters(actionButton); return; }
    if (action === 'create-session') { openToolTab('/session'); return; }
    if (action === 'register-player') {
      const url = getRegistrationUrl();
      if (url) navigateTo(url); else { toast('Start an open-play session before registering players.', 'error'); openToolTab('/session'); }
      return;
    }
    if (action === 'record-match' || action === 'open-queue' || action === 'manage-courts') { openToolTab('/queueing'); return; }
    if (action === 'open-live') { window.open('/live', '_blank', 'noopener'); return; }
    if (action === 'refresh') {
      if (state.refreshingDashboard) return;
      state.refreshingDashboard = true;
      actionButton.classList.add('is-refreshing');
      actionButton.setAttribute('aria-busy', 'true');
      actionButton.disabled = true;
      try {
        const ok = await refreshData({ silent: true });
        if (ok) toast('Queueing data refreshed.');
      } finally {
        state.refreshingDashboard = false;
        const refreshButton = $('[data-action="refresh"]');
        if (refreshButton) {
          refreshButton.classList.remove('is-refreshing');
          refreshButton.setAttribute('aria-busy', 'false');
          refreshButton.disabled = false;
        }
      }
      return;
    }
    if (action === 'import-courts') { $('#courtCsvImportFile')?.click(); return; }
    if (action === 'confirm-court-import') { await confirmCourtImport(actionButton); return; }
    if (action === 'export-courts') { exportCourts(); return; }
    if (action === 'import-players') { $('#playerCsvImportFile')?.click(); return; }
    if (action === 'confirm-player-import') { await confirmPlayerImport(actionButton); return; }
    if (action === 'export-players') { exportPlayers(); return; }
    if (action === 'import-sessions') { $('#sessionCsvImportFile')?.click(); return; }
    if (action === 'confirm-session-import') { await confirmSessionImport(actionButton); return; }
    if (action === 'export-sessions') { exportSessions(); return; }
    if (action === 'export-dupr') { openDuprExportReview(); return; }
    if (action === 'confirm-dupr-export') { exportDuprMatches(); return; }
    if (action === 'edit-settings') { openOrganizerSettings(); return; }
    if (action === 'register-court') { openRegisterCourtModal(); return; }
    if (action === 'edit-registered-court') { openEditRegisteredCourtModal(actionButton.dataset.courtId || ''); return; }
    if (action === 'delete-registered-court') {
      const courtId = String(actionButton.dataset.courtId || '');
      const court = asArray(state.data?.registeredCourts).find(item => String(item.id) === courtId);
      if (!court) { toast('Registered court not found. Refresh the page and try again.', 'error'); return; }
      if (window.confirm(`Delete ${court.name} from the shared Registered Court List? Its map pin will also be removed for all organizers.`)) {
        await withRefresh('Registered court deleted.', () => api(`/api/organizer-dashboard/courts/${encodeURIComponent(courtId)}`, { method: 'DELETE' }), 'courts');
      }
      return;
    }
    if (action === 'export-rankings') { exportRankings(); return; }
    if (action === 'download-ranking-image') { downloadRankingSessionImage(); return; }
    if (action === 'export-report') { exportReport(); return; }
    if (action === 'export-backup') { exportBackup(); return; }
    if (action === 'logout') {
      try { await api('/api/logout', { method: 'POST' }); } catch (_) {}
      navigateTo('/'); return;
    }
  }

  const openMap = event.target.closest('[data-open-map-modal]');
  if (openMap) { openMapModal(openMap.dataset.openMapModal || '', openMap.dataset.mapIncludeRegistered === 'true'); return; }
  const mapEditCourt = event.target.closest('[data-map-edit-court-id]');
  if (mapEditCourt) { openEditRegisteredCourtModal(mapEditCourt.dataset.mapEditCourtId || ''); return; }
  const mapSessionSelect = event.target.closest('[data-map-session-select]');
  if (mapSessionSelect) {
    const selectedId = mapSessionSelect.dataset.mapSessionSelect;
    if ($('#sessionMapModal')) setMapModalSession(selectedId);
    else openMapModal(selectedId, state.page === 'dashboard');
    return;
  }
  const mapLocationFocus = event.target.closest('[data-map-location-focus]');
  if (mapLocationFocus) {
    const location = String(mapLocationFocus.dataset.mapLocationFocus || '').trim();
    const mapNode = $('#sessionMapModal');
    if (mapNode) {
      mapNode.dataset.mapFocusLocation = location;
      mapNode.dataset.mapFocusSession = '';
    }
    let coordinates = state.mapResolvedLocations.get(normalizeName(location)) || coordinatesFromText(location);
    if (!coordinates && location) coordinates = await photonLookup(location);
    if (coordinates) {
      state.mapResolvedLocations.set(normalizeName(location), coordinates);
      if (mapNode) focusMapCoordinates('sessionMapModal', coordinates, location);
    } else if (location) {
      const status = $('[data-map-status="sessionMapModal"]');
      if (status) status.textContent = `The map location for “${location}” could not be resolved.`;
    }
    return;
  }
  const mapOpenSession = event.target.closest('[data-map-open-session]');
  if (mapOpenSession) { openSessionDetails(mapOpenSession.dataset.mapOpenSession); return; }
  if (event.target.closest('[data-map-show-philippines]')) { showPhilippinesMap('sessionMapModal'); return; }
  if (event.target.closest('[data-map-focus-selected]')) { focusMapSession(state.mapModalSessionId, 'sessionMapModal'); return; }

  const sessionView = event.target.closest('[data-session-view]');
  if (sessionView) { openSessionDetails(sessionView.dataset.sessionView); return; }
  const sessionPodium = event.target.closest('[data-session-podium]');
  if (sessionPodium) { openSessionPodium(sessionPodium.dataset.sessionPodium); return; }
  const sessionEdit = event.target.closest('[data-session-edit]');
  if (sessionEdit) { openSessionRename(sessionEdit.dataset.sessionEdit); return; }
  const sessionRegister = event.target.closest('[data-session-register]');
  if (sessionRegister) {
    const session = state.data.sessions.find(item => item.id === sessionRegister.dataset.sessionRegister);
    const url = getRegistrationUrl(session);
    if (url) window.open(url, '_blank', 'noopener'); else toast('Registration is available only for the current live session.', 'error');
    return;
  }
  const sessionDelete = event.target.closest('[data-session-delete]');
  if (sessionDelete) {
    const session = state.data.sessions.find(item => item.id === sessionDelete.dataset.sessionDelete);
    if (!session || session.isLive) { toast('End the live session before deleting it.', 'error'); return; }
    if (window.confirm('Delete this session? An automatic backup of its session details, matches, and attendance will be saved under Deleted Session Backups, where you can restore a copy later.')) {
      await withRefresh('Session deleted. An automatic backup was saved under Deleted Session Backups.', () => api(`/api/organizer-dashboard/sessions/${encodeURIComponent(session.id)}`, { method: 'DELETE' }), 'sessions');
    }
    return;
  }
  const sessionBackupRestore = event.target.closest('[data-session-backup-restore]');
  if (sessionBackupRestore) {
    const backup = asArray(state.data.sessionBackups).find(item => item.id === sessionBackupRestore.dataset.sessionBackupRestore);
    if (!backup) { toast('Session backup not found. Refresh the page and try again.', 'error'); return; }
    if (window.confirm(`Restore “${backup.title || 'Open Play Session'}” to Session History, including its saved matches and attendance? It will be labelled RESTORED SESSION.`)) {
      await withRefresh('Deleted session restored to Session History and labelled RESTORED SESSION.', () => api(`/api/organizer-dashboard/session-backups/${encodeURIComponent(backup.id)}/restore`, { method: 'POST' }), 'sessions');
    }
    return;
  }
  const attendanceEdit = event.target.closest('[data-attendance-edit]');
  if (attendanceEdit) { const { sessionId, index } = parseComposite(attendanceEdit.dataset.attendanceEdit); openParticipantEdit(sessionId, index); return; }
  const attendanceDelete = event.target.closest('[data-attendance-delete]');
  if (attendanceDelete) {
    const { sessionId, index } = parseComposite(attendanceDelete.dataset.attendanceDelete);
    const session = state.data.sessions.find(item => item.id === sessionId);
    const person = session?.attendees.find(item => item.index === index);
    if (person && window.confirm(`Remove ${person.name} from this session's attendance only? The player profile and queue history remain unchanged.`)) {
      await withRefresh('Attendance record removed.', () => api(`/api/organizer-dashboard/sessions/${encodeURIComponent(sessionId)}/participants/${index}`, { method: 'DELETE' }));
      if (state.data) openSessionDetails(sessionId);
    }
    return;
  }
  const playerEdit = event.target.closest('[data-player-edit]');
  if (playerEdit) {
    event.preventDefault();
    await openPlayerEdit(playerEdit.dataset.playerEdit);
    return;
  }
  const playerDelete = event.target.closest('[data-player-delete]');
  if (playerDelete) {
    const player = state.data.players.find(item => !item.historicalOnly && String(item.cloudId || item.id) === String(playerDelete.dataset.playerDelete));
    if (player && window.confirm(`Delete ${player.name} from Registered Player? This removes the shared player profile from all devices. Existing match history will remain.`)) {
      await withRefresh('Player deleted from Registered Player.', () => api(`/api/organizer-dashboard/players/${encodeURIComponent(player.cloudId || player.id)}`, { method: 'DELETE' }), 'players');
    }
    return;
  }
  const matchEdit = event.target.closest('[data-match-edit]');
  if (matchEdit) { openMatchEdit(matchEdit.dataset.matchEdit); return; }
  const matchDelete = event.target.closest('[data-match-delete]');
  if (matchDelete) {
    const match = getMatchByKey(matchDelete.dataset.matchDelete);
    if (match && window.confirm('Delete this match record from the original queueing history?')) {
      await withRefresh('Match record deleted.', () => api(`/api/organizer-dashboard/sessions/${encodeURIComponent(match.sessionId)}/matches/${encodeURIComponent(match.id)}`, { method: 'DELETE' }), 'matches');
    }
    return;
  }
});

document.addEventListener('change', event => {
  if (event.target?.id !== 'registerCourtLogo') return;
  const file = event.target.files?.[0];
  const preview = event.target.closest('form')?.querySelector('#registerCourtLogoPreview');
  if (!preview) return;
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    toast('Choose a PNG, JPG or WebP court logo no larger than 2 MB.', 'error');
    event.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (!preview.isConnected) return;
    preview.innerHTML = `<img src="${escapeHTML(String(reader.result || ''))}" alt="Court logo preview">`;
    preview.hidden = false;
  };
  reader.readAsDataURL(file);
});

document.addEventListener('input', event => {
  const playerSearch = event.target.closest?.('[data-match-player-search]');
  if (playerSearch) {
    const slot = playerSearch.closest('[data-match-player-slot]');
    const list = slot?.querySelector('[data-match-player-suggestions]');
    if (list) {
      list.innerHTML = matchEditSuggestionsMarkup(playerSearch.value, slot);
      list.hidden = false;
    }
    return;
  }
  const scoreInput = event.target.closest?.('#matchEditForm [name="scoreA"], #matchEditForm [name="scoreB"]');
  if (scoreInput) updateMatchEditScoreState(scoreInput.closest('#matchEditForm'));
});

document.addEventListener('focusin', event => {
  const playerSearch = event.target.closest?.('[data-match-player-search]');
  if (!playerSearch) return;
  const slot = playerSearch.closest('[data-match-player-slot]');
  document.querySelectorAll('#matchEditForm [data-match-player-suggestions]').forEach(otherList => {
    if (otherList !== slot?.querySelector('[data-match-player-suggestions]')) otherList.hidden = true;
  });
  const list = slot?.querySelector('[data-match-player-suggestions]');
  if (list) {
    list.innerHTML = matchEditSuggestionsMarkup(playerSearch.value, slot);
    list.hidden = false;
  }
});

document.addEventListener('pointerdown', event => {
  if (event.target.closest('[data-match-player-select]')) event.preventDefault();
});

document.addEventListener('input', event => {
  if (event.target?.id !== 'organizerLiveNotes') return;
  const counter = document.getElementById('organizerLiveNotesCount');
  if (counter) counter.textContent = `${String(event.target.value || '').length} / 100`;
});

document.addEventListener('change', event => {
  const input = event.target;
  if (input?.id !== 'organizerBackgroundFile') return;
  const form = input.closest('#organizerLiveProfileForm');
  const preview = document.getElementById('liveOrganizerBackgroundPreview');
  if (!form || !preview) return;
  const removeCheckbox = form.querySelector('[name="removeOrganizerBackground"]');
  if (removeCheckbox) removeCheckbox.checked = false;
  const file = input.files?.[0];
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
    toast('Choose a PNG, JPG or WebP background image no larger than 2 MB.', 'error');
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    if (!preview.isConnected) return;
    preview.innerHTML = `<img src="${escapeHTML(String(reader.result || ''))}" alt="Organizer background preview">`;
  };
  reader.onerror = () => toast('The selected background image could not be read.', 'error');
  reader.readAsDataURL(file);
});

document.addEventListener('change', event => {
  const checkbox = event.target;
  if (checkbox?.name !== 'removeOrganizerBackground' || !checkbox.checked) return;
  const preview = document.getElementById('liveOrganizerBackgroundPreview');
  if (preview) preview.innerHTML = '<span>Profile background preview</span>';
  const fileInput = document.getElementById('organizerBackgroundFile');
  if (fileInput) fileInput.value = '';
});

document.addEventListener('input', event => {
  const form = event.target?.closest?.('#organizerLiveProfileForm');
  if (form) syncOrganizerLiveProfileSubmitState(form);
});

document.addEventListener('change', event => {
  const form = event.target?.closest?.('#organizerLiveProfileForm');
  if (form) syncOrganizerLiveProfileSubmitState(form);
});

document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id === 'registerCourtForm' || form.id === 'editRegisteredCourtForm') {
    event.preventDefault();
    const editing = form.id === 'editRegisteredCourtForm';
    const fd = new FormData(form);
    const name = String(fd.get('courtName') || '').trim();
    const location = String(fd.get('courtLocation') || '').trim();
    const logoFile = form.querySelector('[name="courtLogo"]')?.files?.[0];
    const existingCourt = editing ? asArray(state.data?.registeredCourts).find(item => String(item.id) === String(form.dataset.courtId || '')) : null;
    const submitButton = form.querySelector('button[type="submit"]');
    const locationStatus = form.querySelector('#registerCourtLocationStatus');
    if (!name || !location || (!editing && !logoFile) || (editing && !existingCourt)) { toast('Enter the court name and location, then choose a court logo.', 'error'); return; }
    if (submitButton) { submitButton.disabled = true; submitButton.textContent = editing ? 'Saving…' : 'Registering…'; }
    if (locationStatus) locationStatus.textContent = 'Checking the selected Philippines map location…';
    try {
      const logo = logoFile ? await readCourtLogoFile(logoFile) : String(existingCourt?.logo || '');
      const selectedLat = Number(form.querySelector('[data-court-location-lat]')?.value);
      const selectedLon = Number(form.querySelector('[data-court-location-lon]')?.value);
      const selectedLabel = String(form.querySelector('[data-court-location-label]')?.value || '').trim();
      const pinConfirmed = form.querySelector('[data-court-location-pin-confirmed]')?.value === 'true';
      const pinSource = String(form.querySelector('[data-court-location-pin-source]')?.value || '').trim();
      let selectedPlaceId = String(form.querySelector('[data-court-location-place-id]')?.value || '').trim();
      let selectedPinId = String(form.querySelector('[data-court-location-pin-id]')?.value || '').trim();
      if (pinConfirmed && Number.isFinite(selectedLat) && Number.isFinite(selectedLon) &&
          isPhilippinesCoordinate(selectedLat, selectedLon) && !selectedPlaceId) {
        const pinRevision = Number(form._courtPinRevision || 0);
        await resolveCourtPinPlaceId(form, { lat: selectedLat, lon: selectedLon }, pinRevision);
        selectedPlaceId = String(form.querySelector('[data-court-location-place-id]')?.value || '').trim();
        selectedPinId = String(form.querySelector('[data-court-location-pin-id]')?.value || '').trim();
      }
      const selectedCoordinates = pinConfirmed && Number.isFinite(selectedLat) && Number.isFinite(selectedLon) && isPhilippinesCoordinate(selectedLat, selectedLon)
        ? { lat: selectedLat, lon: selectedLon, label: selectedLabel || location, source: pinSource || (selectedLabel.includes('Manually placed') ? 'manual-map-pin' : 'map-search'), verified: true, placeId: selectedPlaceId, pinId: selectedPinId || `pin:${selectedLat.toFixed(7)},${selectedLon.toFixed(7)}` }
        : null;
      const coordinates = selectedCoordinates || null;
      if (!coordinates) {
        const pinHelp = 'This GenSan court listing does not have a verified GPS pin yet. On the map, tap the exact court entrance or drag the red pin onto it, then register again.';
        if (locationStatus) locationStatus.textContent = pinHelp;
        throw new Error('Exact court pin not confirmed. Tap the court entrance on the map or drag the red pin to the correct spot before registering.');
      }
      if (!logo) throw new Error('Choose a valid court logo before saving.');
      const requestUrl = editing ? `/api/organizer-dashboard/courts/${encodeURIComponent(existingCourt.id)}` : '/api/organizer-dashboard/courts';
      await api(requestUrl, {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify({ name, location, logo, locationCoordinates: { lat: coordinates.lat, lon: coordinates.lon, label: coordinates.label || selectedLabel || location, countrycode: 'PH', source: coordinates.source || 'manual-map-pin', verified: true, placeId: coordinates.placeId || '', pinId: coordinates.pinId || `pin:${coordinates.lat.toFixed(7)},${coordinates.lon.toFixed(7)}`, osmId: String(coordinates.placeId || '').startsWith('osm:') ? coordinates.placeId : '' } })
      });
      closeModal();
      await refreshData({ silent: false });
      toast(editing ? 'Registered court updated.' : 'Court registered and added to CourtMap.');
    } catch (error) {
      toast(error.message || (editing ? 'The court could not be updated.' : 'The court could not be registered.'), 'error');
      if (submitButton && submitButton.isConnected) {
        submitButton.disabled = false;
        if (editing) submitButton.textContent = 'Save Changes';
        else submitButton.innerHTML = `${icon('plus')} Register Court`;
      }
    }
    return;
  }
  if (form.id === 'sessionRenameForm') {
    event.preventDefault();
    const sessionId = form.dataset.sessionId;
    const fd = new FormData(form);
    const sessionName = String(fd.get('sessionName') || '').trim();
    const location = String(fd.get('courtLocation') || '').trim();
    const endValue = String(fd.get('endedAt') || '').trim();
    const session = state.data.sessions.find(item => item.id === sessionId);
    const previousLocation = String(session?.location || '').trim();
    const locationChanged = location !== previousLocation;
    const lat = Number(form.querySelector('[data-court-location-lat]')?.value);
    const lon = Number(form.querySelector('[data-court-location-lon]')?.value);
    const pinConfirmed = form.querySelector('[data-court-location-pin-confirmed]')?.value === 'true';
    const hasConfirmedPin = pinConfirmed && isPhilippinesCoordinate(lat, lon);
    const locationLabel = String(form.querySelector('[data-court-location-label]')?.value || location).trim();
    const placeId = String(form.querySelector('[data-court-location-place-id]')?.value || '').trim();
    const pinId = String(form.querySelector('[data-court-location-pin-id]')?.value || '').trim();
    const pinSource = String(form.querySelector('[data-court-location-pin-source]')?.value || '').trim();
    if (!sessionName) { toast('Session name cannot be blank.', 'error'); return; }
    if (previousLocation && !location) { toast('Please enter a session location. To change it, select a new place or confirm its map pin.', 'error'); return; }
    if (locationChanged && location && !hasConfirmedPin) {
      toast('Select the new location from the suggestions, or drag/tap the map pin to confirm its exact location before saving.', 'error');
      return;
    }
    const body = { sessionName };
    // Preserve the previous rename-only behavior when an older session has no
    // GPS pin or when its location has not been changed. Save a location only
    // when the user has confirmed a pin or entered a new location.
    if (location && hasConfirmedPin) {
      body.location = location;
      body.locationCoordinates = {
        lat,
        lon,
        label: locationLabel || location,
        countrycode: 'PH',
        source: pinSource || 'manual-map-pin',
        verified: true,
        placeId,
        pinId: pinId || `pin:${lat.toFixed(7)},${lon.toFixed(7)}`,
        osmId: placeId.startsWith('osm:') ? placeId : ''
      };
    }
    if (endValue) {
      const endDate = new Date(endValue);
      if (!Number.isFinite(endDate.getTime())) { toast('Please enter a valid session end date and time.', 'error'); return; }
      if (session?.startedAt && endDate.getTime() < new Date(session.startedAt).getTime()) { toast('Session end time cannot be earlier than its start time.', 'error'); return; }
      body.endedAt = endDate.toISOString();
    }
    await withRefresh('Session details updated.', () => api(`/api/organizer-dashboard/sessions/${encodeURIComponent(sessionId)}`, { method: 'PATCH', body: JSON.stringify(body) }), 'sessions');
  }
  if (form.id === 'organizerLiveProfileForm') {
    event.preventDefault();
    if (organizerLiveProfileFormSignature(form) === form.dataset.initialState) {
      syncOrganizerLiveProfileSubmitState(form);
      return;
    }
    const fd = new FormData(form);
    const submitButton = form.querySelector('button[type="submit"]');
    if (submitButton) { submitButton.disabled = true; submitButton.textContent = 'Saving…'; }
    try {
      const body = {
        organizerNotes: String(fd.get('organizerNotes') || '').normalize('NFC').trim().slice(0, 100),
        organizerReclubUrl: String(fd.get('organizerReclubUrl') || '').trim(),
        organizerFacebookUrl: String(fd.get('organizerFacebookUrl') || '').trim()
      };
      const backgroundFile = form.querySelector('[name="organizerBackgroundFile"]')?.files?.[0];
      if (backgroundFile) body.organizerBackground = await readImageFile(backgroundFile);
      else if (fd.get('removeOrganizerBackground') === 'on') body.organizerBackground = '';
      const response = await api('/api/organizer-settings', { method: 'PATCH', body: JSON.stringify(body) });
      state.organizer = { ...(state.organizer || {}), ...(response.organizer || {}) };
      updateOrganizerProfileDisplay(state.organizer);
      await refreshData({ silent: true });
      renderPage(true);
      toast('Live View organizer card settings saved and shared with connected devices.');
    } catch (error) {
      toast(error.message || 'Live View organizer card settings could not be saved.', 'error');
      if (submitButton && submitButton.isConnected) {
        submitButton.innerHTML = `${icon('check')} Save Live View Card`;
        syncOrganizerLiveProfileSubmitState(form);
      }
    }
    return;
  }
  if (form.id === 'organizerSettingsForm') {
    event.preventDefault();
    const fd = new FormData(form);
    const newPassword = String(fd.get('newPassword') || '');
    const confirmPassword = String(fd.get('confirmPassword') || '');
    if (newPassword && newPassword !== confirmPassword) { toast('New password and confirmation do not match.', 'error'); return; }
    if (newPassword && !String(fd.get('currentPassword') || '')) { toast('Enter your current password to change it.', 'error'); return; }
    try {
      const body = {
        displayName: String(fd.get('displayName') || '').trim(),
        showOnLeaderboard: fd.get('showOnLeaderboard') === 'on'
      };
      const submittedDuprId = String(fd.get('duprId') || '').trim().toUpperCase();
      if (submittedDuprId) body.duprId = submittedDuprId;
      if (newPassword) { body.currentPassword = String(fd.get('currentPassword') || ''); body.newPassword = newPassword; }
      const image = form.querySelector('[name="profileImage"]')?.files?.[0];
      if (image) body.profileImage = await readImageFile(image);
      const response = await api('/api/organizer-settings', { method: 'PATCH', body: JSON.stringify(body) });
      state.organizer = { ...(state.organizer || {}), ...(response.organizer || {}) };
      closeModal();
      await refreshData({ silent: false });
      toast('Workspace profile updated.');
    } catch (error) { toast(error.message || 'Workspace profile could not be saved.', 'error'); }
  }
  if (form.id === 'participantEditForm') {
    event.preventDefault();
    const fd = new FormData(form);
    const sessionId = form.dataset.sessionId;
    const index = Number(form.dataset.index);
    const body = { name: fd.get('name'), nickname: fd.get('nickname'), gender: fd.get('gender'), category: fd.get('category') };
    await withRefresh('Attendance participant updated.', () => api(`/api/organizer-dashboard/sessions/${encodeURIComponent(sessionId)}/participants/${index}`, { method: 'PATCH', body: JSON.stringify(body) }));
    openSessionDetails(sessionId);
  }
  if (form.id === 'playerEditForm') {
    event.preventDefault();
    const fd = new FormData(form);
    const playerId = form.dataset.playerId;
    const body = {
      name: fd.get('name'),
      nickname: fd.get('nickname'),
      gender: fd.get('gender'),
      category: fd.get('category'),
      duprId: fd.get('duprId'),
      selfRating: fd.get('selfRating')
    };
    await withRefresh('Player profile updated across Registered Player.', () => api(`/api/organizer-dashboard/players/${encodeURIComponent(playerId)}`, { method: 'PATCH', body: JSON.stringify(body) }), 'players');
  }
  if (form.id === 'matchEditForm') {
    event.preventDefault();
    const fd = new FormData(form);
    const sessionId = form.dataset.sessionId;
    const matchId = form.dataset.matchId;
    const isDuprMatch = form.dataset.duprMatch === 'true';
    const scoreA = String(fd.get('scoreA') || '').trim();
    const scoreB = String(fd.get('scoreB') || '').trim();
    if (isDuprMatch && (!/^\d{1,2}$/.test(scoreA) || !/^\d{1,2}$/.test(scoreB) || Number(scoreA) === Number(scoreB))) {
      toast('Enter a valid non-tied score between 0 and 99.', 'error');
      return;
    }
    const teams = {};
    for (const side of ['team1', 'team2']) {
      const slots = [...form.querySelectorAll(`[data-match-player-slot][data-side="${side}"]`)];
      const players = slots.map(slot => {
        const chip = slot.querySelector('.match-player-chip[data-cloud-id]');
        if (!chip) return null;
        const cloudId = String(chip.dataset.cloudId || '');
        const name = String(chip.dataset.playerName || '');
        return name && (cloudId || chip.dataset.originalPlayer === 'true')
          ? { ...(cloudId ? { cloudId } : {}), name }
          : null;
      });
      if (!players.length || players.some(player => !player?.name)) {
        toast('Select a registered player for every player slot before saving.', 'error');
        return;
      }
      teams[`${side}Players`] = players;
    }
    const payload = {
      ...(isDuprMatch ? { score: `${scoreA}-${scoreB}` } : {}),
      date: String(fd.get('date') || '').trim(),
      court: String(fd.get('court') || '').trim(),
      ...teams
    };
    const submitButton = form.querySelector('button[type="submit"]');
    if (submitButton) { submitButton.disabled = true; submitButton.textContent = 'Saving…'; }
    await withRefresh('Match record updated.', () => api(`/api/organizer-dashboard/sessions/${encodeURIComponent(sessionId)}/matches/${encodeURIComponent(matchId)}`, { method: 'PATCH', body: JSON.stringify(payload) }), 'matches');
  }
});

// Keep the dashboard visually still while the user scrolls through it.
// Background refreshes may update state, but the DOM is patched only at the top.
$('#pageContent').addEventListener('scroll', () => {
  if (state.page !== 'dashboard') return;
  if ($('#pageContent').scrollTop <= 1) {
    updateCourtStatusClocks();
    if (state.pendingRender) flushPendingDashboardRender();
  }
}, { passive: true });

$('#pageContent').addEventListener('focusout', () => {
  if (!state.pendingRender) return;
  window.setTimeout(() => {
    const active = document.activeElement;
    const editingControl = $('#pageContent').contains(active) && active && active.matches('input, textarea, select, [contenteditable="true"]');
    if (!editingControl && !state.modal && !state.pointerInteraction && !courtStripDrag) renderPageStable();
  }, 0);
});

let registrationPrefetchUrl = '';
function prefetchRegistrationPage() {
  const url = getRegistrationUrl();
  if (!url || url === registrationPrefetchUrl) return;
  registrationPrefetchUrl = url;
  const link = document.createElement('link');
  link.rel = 'prefetch';
  link.as = 'document';
  link.href = url;
  document.head.append(link);
}
document.addEventListener('pointerover', event => {
  if (event.target.closest('[data-action="register-player"]')) prefetchRegistrationPage();
}, { passive: true });
document.addEventListener('focusin', event => {
  if (event.target.closest('[data-action="register-player"]')) prefetchRegistrationPage();
});

document.addEventListener('input', event => {
  if (event.target?.id === 'playerImportSearch' && pendingPlayerImport) {
    pendingPlayerImport.query = event.target.value || '';
    applyPlayerImportPreviewFilters();
    return;
  }
  if (event.target?.id === 'duprExportSearch' && pendingDuprExport) {
    pendingDuprExport.query = event.target.value || '';
    applyDuprExportPreviewFilters();
    return;
  }
  const input = event.target.closest('[data-court-location-input]');
  if (!input) return;
  const form = input.closest('form');
  if (!form) return;
  const latField = form.querySelector('[data-court-location-lat]');
  const lonField = form.querySelector('[data-court-location-lon]');
  const labelField = form.querySelector('[data-court-location-label]');
  const confirmedField = form.querySelector('[data-court-location-pin-confirmed]');
  const sourceField = form.querySelector('[data-court-location-pin-source]');
  const placeIdField = form.querySelector('[data-court-location-place-id]');
  const pinIdField = form.querySelector('[data-court-location-pin-id]');
  if (latField) latField.value = '';
  if (lonField) lonField.value = '';
  if (labelField) labelField.value = '';
  if (confirmedField) confirmedField.value = 'false';
  if (sourceField) sourceField.value = '';
  if (placeIdField) placeIdField.value = '';
  if (pinIdField) pinIdField.value = '';
  delete input.dataset.placeId;
  delete input.dataset.pinId;
  delete input.dataset.osmId;
  input.dataset.selectedLocation = 'false';
  const status = form.querySelector('#registerCourtLocationStatus');
  form._courtPinRevision = Number(form._courtPinRevision || 0) + 1;
  const query = input.value.trim();
  const token = ++courtLocationSearchToken;
  if (courtLocationSearchTimer) window.clearTimeout(courtLocationSearchTimer);
  const list = form.querySelector('[data-court-location-suggestions]');
  if (list) { list.hidden = true; list.innerHTML = ''; }
  input.setAttribute('aria-expanded', 'false');
  courtLocationActiveIndex = -1;
  if (query.length < 3) {
    if (list) { list.hidden = true; list.innerHTML = ''; }
    if (status) status.textContent = 'Type at least 3 characters to search Philippine locations.';
    return;
  }
  if (status) status.textContent = 'Searching Philippine map locations…';
  courtLocationSearchTimer = window.setTimeout(async () => {
    try {
      const places = await searchPhilippineLocations(query);
      if (token !== courtLocationSearchToken || !input.isConnected || input.value.trim() !== query) return;
      const mapPlaces = places.map(item => ({ ...item, kind: 'map-place' }));
      renderCourtLocationSuggestions(form, mapPlaces.slice(0, 8), query);
      if (status) status.textContent = mapPlaces.length
        ? 'Select a Philippines map location, then verify the exact pin.'
        : 'No exact match yet. Try another court name, barangay, city or province, or place the pin manually.';
    } catch (error) {
      if (token !== courtLocationSearchToken || !input.isConnected) return;
      if (list) { list.innerHTML = `<div class="court-location-no-results">${escapeHTML(error.message || 'Location search is unavailable.')}</div>`; list.hidden = false; }
      if (status) status.textContent = 'Location search is temporarily unavailable. You can try again.';
    }
  }, 320);
});

document.addEventListener('focusin', event => {
  const input = event.target.closest('[data-court-location-input]');
  if (!input) return;
  const list = input.closest('form')?.querySelector('[data-court-location-suggestions]');
  if (list && list.children.length) { list.hidden = false; input.setAttribute('aria-expanded', 'true'); }
});
document.addEventListener('click', event => {
  if (event.target.closest('.court-location-field')) return;
  document.querySelectorAll('[data-court-location-suggestions]').forEach(list => {
    list.hidden = true;
    const input = list.closest('form')?.querySelector('[data-court-location-input]');
    if (input) input.setAttribute('aria-expanded', 'false');
  });
});
document.addEventListener('pointerdown', event => {
  if (event.target.closest('[data-court-location-option]')) event.preventDefault();
});
document.addEventListener('keydown', event => {
  const input = event.target.closest('[data-court-location-input]');
  if (!input) return;
  const list = input.closest('form')?.querySelector('[data-court-location-suggestions]');
  if (!list || list.hidden) return;
  const options = [...list.querySelectorAll('[data-court-location-option]')];
  if (event.key === 'ArrowDown' && options.length) {
    event.preventDefault();
    courtLocationActiveIndex = Math.min(options.length - 1, courtLocationActiveIndex + 1);
  } else if (event.key === 'ArrowUp' && options.length) {
    event.preventDefault();
    courtLocationActiveIndex = Math.max(0, courtLocationActiveIndex - 1);
  } else if (event.key === 'Enter' && courtLocationActiveIndex >= 0) {
    event.preventDefault();
    options[courtLocationActiveIndex]?.click();
    return;
  } else if (event.key === 'Escape') {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    courtLocationActiveIndex = -1;
    return;
  } else {
    return;
  }
  options.forEach((option, index) => {
    const active = index === courtLocationActiveIndex;
    option.setAttribute('aria-selected', String(active));
    if (active) option.scrollIntoView({ block: 'nearest' });
  });
});

$('#globalSearch').addEventListener('input', event => {
  const nextQuery = event.target.value.trim();
  if (nextQuery === state.query) return;
  state.query = nextQuery;
  if (state.page === 'rankings') {
    applyRankingRowFilters();
    return;
  }
  scheduleGlobalSearchRender();
});
$('#globalSearch').addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    event.target.value = '';
    state.query = '';
    if (state.page === 'rankings') applyRankingRowFilters();
    else scheduleGlobalSearchRender();
  }
});
$('#mobileMenu').addEventListener('click', () => { $('#sidebar').classList.add('mobile-open'); $('#mobileScrim').classList.add('visible'); });
$('#mobileScrim').addEventListener('click', closeMobileNav);
$('#notificationsBtn').addEventListener('click', () => {
  const pop = $('#topPopover');
  const liveSessions = getLiveSessions();
  const liveItems = liveSessions.map(live => `<button type="button" data-session-view="${escapeHTML(live.id)}">${escapeHTML(live.title)} · Live now</button>`).join('');
  const firstLive = liveSessions[0];
  pop.innerHTML = `<strong class="popover-heading">Queueing activity</strong>${liveItems || '<span class="popover-empty">No active open-play session.</span>'}<div class="popover-actions">${firstLive ? `<button type="button" class="popover-action" data-navigate="/queueing?session=${encodeURIComponent(firstLive.id)}">Open live queue</button>` : ''}<button type="button" class="popover-action" data-navigate="/session">Session setup</button></div>`;
  pop.hidden = !pop.hidden;
});
$('#profileBtn').addEventListener('click', () => {
  const pop = $('#topPopover');
  pop.innerHTML = `<strong class="popover-heading">${escapeHTML(state.organizer?.displayName || 'HUSAY DINKERS')}</strong><button data-page="settings">Workspace & tools</button><button data-action="export-backup">Download data backup</button><button data-action="logout">Sign out</button>`;
  pop.hidden = !pop.hidden;
});
document.addEventListener('click', event => {
  if (!event.target.closest('#topPopover') && !event.target.closest('#notificationsBtn') && !event.target.closest('#profileBtn')) $('#topPopover').hidden = true;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { closeModal(); $('#topPopover').hidden = true; closeMobileNav(); }
});
document.addEventListener('change', async event => {
  const target = event.target;
  if (target?.id === 'duprExportSessionSelect' && pendingDuprExport) {
    pendingDuprExport.sessionId = String(target.value || '');
    pendingDuprExport.scoreType = 'Sideout';
    refreshDuprExportSessionPreview({ resetView: true });
    return;
  }
  if (target?.id === 'duprExportScoreTypeSelect' && pendingDuprExport) {
    pendingDuprExport.scoreType = DUPR_SCORE_TYPES.includes(String(target.value || '')) ? String(target.value) : 'Sideout';
    refreshDuprExportSessionPreview();
    return;
  }
  if (target.id === 'courtCsvImportFile') {
    const file = target.files?.[0];
    target.value = '';
    await handleCourtCsvFile(file);
    return;
  }
  if (target.id === 'playerCsvImportFile') {
    const file = target.files?.[0];
    target.value = '';
    await handlePlayerCsvFile(file);
    return;
  }
  if (target.id === 'sessionCsvImportFile') {
    const file = target.files?.[0];
    target.value = '';
    await handleSessionCsvFile(file);
    return;
  }
  if (target.id === 'mapModalSessionSelect') { setMapModalSession(target.value); return; }
  if (target.matches?.('[data-ranking-column-toggle]')) {
    const columnKey = String(target.dataset.rankingColumnToggle || '');
    if (Object.prototype.hasOwnProperty.call(DEFAULT_RANKING_COLUMN_VISIBILITY, columnKey)) {
      state.filters.rankingColumns = { ...rankingColumnVisibility(), [columnKey]: target.checked === true };
      updateRankingTableColumnLayout();
    }
    return;
  }
  if (target.id === 'playerCategoryFilter') { state.filters.playerCategory = target.value; const playersWrap = $('#playersTableWrap'); if (playersWrap) playersWrap.innerHTML = playersTable(getFilteredRegisteredPlayers()); }
  if (target.id === 'rankingCategoryFilter') { state.filters.rankingCategory = target.value; applyRankingRowFilters(); }
  if (target.id === 'rankingSessionFilter') {
    state.filters.rankingSession = target.value;
    if (state.page === 'rankings') refreshRankingSessionView();
    else if (state.page === 'matches') {
      const recordsWrap = $('#matchRecordsTableWrap');
      if (recordsWrap) recordsWrap.innerHTML = matchesTable(filteredMatchRecords());
      updateFilteredMatchRecordsMetric();
    } else if (state.page === 'sessions') {
      const sessionList = $('.session-list');
      if (sessionList) sessionList.innerHTML = sessionHistoryListMarkup();
    }
  }
});

let dashboardRefreshTimer = null;
function scheduleDashboardRefresh(delay = 0) {
  if (dashboardRefreshTimer) window.clearTimeout(dashboardRefreshTimer);
  dashboardRefreshTimer = window.setTimeout(() => {
    dashboardRefreshTimer = null;
    if (!document.hidden) refreshData({ silent: true });
  }, delay);
}

function initEventStream() {
  if (!('EventSource' in window) || state.eventStream) return;
  const stream = new EventSource('/api/shared-events');
  state.eventStream = stream;
  const refresh = () => scheduleDashboardRefresh();
  stream.addEventListener('app-state', refresh);
  stream.addEventListener('session-attendance', refresh);
  stream.addEventListener('cloud-records', refresh);
  stream.addEventListener('organizer-profile', refresh);
  stream.addEventListener('registered-courts', refresh);
  stream.addEventListener('error', () => { /* EventSource retries automatically. */ });
}

async function init() {
  populateStaticIcons();
  try {
    await refreshData({ silent: true });
    if (!state.data) return;
    renderPage(false);
    initEventStream();
    updateCourtStatusClocks();
    window.setInterval(updateCourtStatusClocks, 1000);
    window.setInterval(() => scheduleDashboardRefresh(0), 30000);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      updateCourtStatusClocks();
      scheduleDashboardRefresh(0);
    });
  } catch (error) {
    $('#pageContent').innerHTML = `<div class="empty-state"><span class="empty-icon">${icon('info')}</span><strong>Unable to connect to the Pickle Point Match server</strong><p>${escapeHTML(error.message || 'Please sign in again or check the server.')}</p><a class="btn btn-primary btn-sm" href="/?next=manage">Organizer sign in</a></div>`;
  }
}

init();
