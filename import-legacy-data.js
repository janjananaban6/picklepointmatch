'use strict';

// Non-destructive merge of the private legacy JSON/CSV backup into the
// EXISTING PostgreSQL storage. Unlike the former importer, this does not skip
// an entire key merely because a partial version of that key already exists.
//
// Usage (from the project root):
//   DATA_DIR=/path/to/private/data DATABASE_URL=... npm run import:legacy-data
//   DATA_DIR=/path/to/private/data DATABASE_URL=... npm run import:legacy-data -- --dry-run
//
// The import is idempotent. It adds missing players, sessions, match logs and
// attendance participants by stable identifiers, preserves populated database
// fields, honors attendance removals, and uses max() for cumulative player
// match/win/loss counters. It never deletes database records.

const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const databaseUrl = String(process.env.DATABASE_URL || '').trim();
const dryRun = process.argv.includes('--dry-run');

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
    } else if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some(value => value !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some(value => value !== '')) rows.push(row);
  }
  return rows;
}

function csvEscape(value) {
  let text;
  if (value === null || value === undefined) text = '';
  else if (typeof value === 'object') text = JSON.stringify(value);
  else text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parsePlayersCsv(value) {
  const csv = typeof value === 'string' ? value : (typeof value?.csv === 'string' ? value.csv : '');
  if (!csv.trim()) return [];
  const rows = parseCsvRows(csv);
  if (!rows.length) return [];
  const headers = rows.shift().map(value => String(value || '').trim());
  if (!headers.includes('name')) return [];
  return rows.map(row => {
    const player = {};
    headers.forEach((header, index) => {
      if (!header) return;
      const raw = row[index] === undefined ? '' : row[index];
      if (['cloudId', 'matches', 'wins', 'losses'].includes(header) && raw.trim() !== '' && Number.isFinite(Number(raw))) {
        player[header] = Number(raw);
      } else if (raw && (raw[0] === '{' || raw[0] === '[')) {
        try { player[header] = JSON.parse(raw); } catch (_) { player[header] = raw; }
      } else player[header] = raw;
    });
    return player;
  }).filter(player => String(player.name || '').trim());
}

function serializePlayersCsv(players) {
  const valid = (Array.isArray(players) ? players : []).filter(player => player && typeof player === 'object' && !Array.isArray(player));
  const fields = ['cloudId','ppmId','name','nickname','gender','category','avatarId','duprId','selfRating','matches','wins','losses','registeredAt'];
  const seen = new Set(fields);
  for (const player of valid) {
    for (const key of Object.keys(player)) {
      if (/^opg(?:id)?$/i.test(key.replace(/[ _-]/g, ''))) continue;
      if (!seen.has(key)) { seen.add(key); fields.push(key); }
    }
  }
  return `${[fields, ...valid.map(player => fields.map(field => player[field]))]
    .map(row => row.map(csvEscape).join(',')).join('\r\n')}\r\n`;
}

function playerIdentity(player) {
  const ppmId = String(player?.ppmId || player?.registeredPlayerId || '').trim().toUpperCase();
  if (ppmId) return `ppm:${ppmId}`;
  const cloudId = String(player?.cloudId ?? player?.id ?? '').trim();
  if (cloudId) return `cloud:${cloudId}`;
  return `name:${String(player?.name || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()}`;
}

function mergePlainPreservingCurrent(current, incoming) {
  const result = {...(incoming && typeof incoming === 'object' ? incoming : {}), ...(current && typeof current === 'object' ? current : {})};
  for (const [key, value] of Object.entries(incoming && typeof incoming === 'object' ? incoming : {})) {
    const present = result[key];
    if (present === undefined || present === null || present === '') result[key] = value;
  }
  return result;
}

function mergePlayer(current, backup) {
  const merged = mergePlainPreservingCurrent(current, backup);
  for (const field of ['matches','wins','losses']) {
    const left = Number(current?.[field]);
    const right = Number(backup?.[field]);
    merged[field] = Math.max(Number.isFinite(left) ? left : 0, Number.isFinite(right) ? right : 0);
  }
  const aliases = [...(Array.isArray(current?.nameAliases) ? current.nameAliases : []), ...(Array.isArray(backup?.nameAliases) ? backup.nameAliases : [])]
    .map(value => String(value || '').trim()).filter(Boolean);
  if (aliases.length) merged.nameAliases = [...new Set(aliases)];
  return merged;
}

function mergePlayers(currentPlayers, backupPlayers) {
  const players = (Array.isArray(currentPlayers) ? currentPlayers : []).map(player => ({...player}));
  const index = new Map();
  players.forEach((player, position) => {
    for (const key of [playerIdentity(player), `cloud:${String(player?.cloudId ?? '').trim()}`, `ppm:${String(player?.ppmId || '').trim().toUpperCase()}`]) {
      if (key && !key.endsWith(':')) index.set(key, position);
    }
  });
  let added = 0;
  let enriched = 0;
  for (const backup of Array.isArray(backupPlayers) ? backupPlayers : []) {
    if (!backup || typeof backup !== 'object') continue;
    const candidates = [playerIdentity(backup), `cloud:${String(backup.cloudId ?? '').trim()}`, `ppm:${String(backup.ppmId || '').trim().toUpperCase()}`].filter(key => key && !key.endsWith(':'));
    const existingIndex = candidates.map(key => index.get(key)).find(Number.isInteger);
    if (Number.isInteger(existingIndex)) {
      const before = JSON.stringify(players[existingIndex]);
      players[existingIndex] = mergePlayer(players[existingIndex], backup);
      if (JSON.stringify(players[existingIndex]) !== before) enriched += 1;
      for (const key of candidates) index.set(key, existingIndex);
    } else {
      const position = players.length;
      players.push({...backup});
      for (const key of candidates) index.set(key, position);
      added += 1;
    }
  }
  return {players, added, enriched};
}

function attendanceIdentity(person) {
  if (person && person._attendanceKey) return String(person._attendanceKey);
  if (person && person.id !== undefined && person.id !== null && String(person.id).trim() !== '') return `id:${String(person.id)}`;
  return `name:${String(person?.name || person?.displayName || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase()}`;
}

function mergeAttendance(current, backup) {
  const result = JSON.parse(JSON.stringify(current && typeof current === 'object' ? current : {sessions:{}}));
  result.sessions = result.sessions && typeof result.sessions === 'object' && !Array.isArray(result.sessions) ? result.sessions : {};
  const incomingSessions = backup?.sessions && typeof backup.sessions === 'object' ? backup.sessions : {};
  let addedSessions = 0;
  let addedParticipants = 0;
  for (const [sessionId, incomingBucket] of Object.entries(incomingSessions)) {
    if (!result.sessions[sessionId] || typeof result.sessions[sessionId] !== 'object') {
      result.sessions[sessionId] = {participants:[],removed:[]};
      addedSessions += 1;
    }
    const bucket = result.sessions[sessionId];
    bucket.participants = Array.isArray(bucket.participants) ? bucket.participants : [];
    bucket.removed = [...new Set([...(Array.isArray(bucket.removed) ? bucket.removed : []), ...(Array.isArray(incomingBucket?.removed) ? incomingBucket.removed : [])].map(String))];
    const removed = new Set(bucket.removed);
    const present = new Map(bucket.participants.map((person,index) => [attendanceIdentity(person),index]));
    for (const raw of Array.isArray(incomingBucket?.participants) ? incomingBucket.participants : []) {
      if (!raw || typeof raw !== 'object' || !String(raw.name || raw.displayName || '').trim()) continue;
      const person = {...raw};
      const key = attendanceIdentity(person);
      if (removed.has(key)) continue;
      const existingIndex = present.get(key);
      if (Number.isInteger(existingIndex)) {
        bucket.participants[existingIndex] = mergePlainPreservingCurrent(bucket.participants[existingIndex], person);
      } else {
        bucket.participants.push(person);
        present.set(key, bucket.participants.length - 1);
        addedParticipants += 1;
      }
    }
  }
  return {value:result, addedSessions, addedParticipants};
}

function mergeCloudRecords(currentEnvelope, backupEnvelope) {
  const current = currentEnvelope && typeof currentEnvelope === 'object' ? currentEnvelope : {};
  const backup = backupEnvelope && typeof backupEnvelope === 'object' ? backupEnvelope : {};
  const currentRecords = current.records && typeof current.records === 'object' ? current.records : {};
  const backupRecords = backup.records && typeof backup.records === 'object' ? backup.records : {};
  const records = {
    ...backupRecords,
    ...currentRecords,
    players: Array.isArray(currentRecords.players) ? currentRecords.players : (Array.isArray(backupRecords.players) ? backupRecords.players : []),
    logs: Array.isArray(currentRecords.logs) ? currentRecords.logs.map(log => ({...log})) : [],
    sessions: Array.isArray(currentRecords.sessions) ? currentRecords.sessions.map(session => ({...session})) : [],
    nextPpmSequence: Math.max(1, Number(currentRecords.nextPpmSequence) || 1, Number(backupRecords.nextPpmSequence) || 1)
  };

  const sessionIndex = new Map(records.sessions.map((session,index) => [String(session?.id || ''),index]).filter(([id]) => id));
  let addedSessions = 0;
  let enrichedSessions = 0;
  for (const backupSession of Array.isArray(backupRecords.sessions) ? backupRecords.sessions : []) {
    const id = String(backupSession?.id || '').trim();
    if (!id) continue;
    if (!sessionIndex.has(id)) {
      sessionIndex.set(id,records.sessions.length);
      records.sessions.push({...backupSession});
      addedSessions += 1;
    } else {
      const position = sessionIndex.get(id);
      const before = JSON.stringify(records.sessions[position]);
      const merged = mergePlainPreservingCurrent(records.sessions[position], backupSession);
      for (const countField of ['matchCount','playerCount']) merged[countField] = Math.max(Number(merged[countField]) || 0, Number(backupSession?.[countField]) || 0);
      // Preserve any existing roster while adding backup-only attendees.
      const participantMap = new Map();
      const participants = [];
      for (const person of [...(Array.isArray(records.sessions[position].participants) ? records.sessions[position].participants : []), ...(Array.isArray(backupSession.participants) ? backupSession.participants : [])]) {
        const key = attendanceIdentity(person);
        if (!key || key === 'name:') continue;
        if (!participantMap.has(key)) { participantMap.set(key,participants.length); participants.push({...person}); }
        else participants[participantMap.get(key)] = mergePlainPreservingCurrent(participants[participantMap.get(key)],person);
      }
      if (participants.length) merged.participants = participants;
      records.sessions[position] = merged;
      if (JSON.stringify(records.sessions[position]) !== before) enrichedSessions += 1;
    }
  }

  const logIndex = new Map();
  records.logs.forEach((log,index) => {
    const sessionId = String(log?.sessionId || '').trim();
    const id = String(log?.id ?? '').trim();
    if (sessionId && id) logIndex.set(`${sessionId}|${id}`,index);
  });
  let addedLogs = 0;
  let enrichedLogs = 0;
  for (const backupLog of Array.isArray(backupRecords.logs) ? backupRecords.logs : []) {
    const sessionId = String(backupLog?.sessionId || '').trim();
    if (!sessionId) continue;
    const id = String(backupLog?.id ?? `legacy-${crypto.createHash('sha256').update(JSON.stringify(backupLog)).digest('hex').slice(0,16)}`).trim();
    const key = `${sessionId}|${id}`;
    if (!logIndex.has(key)) {
      logIndex.set(key,records.logs.length);
      records.logs.push({...backupLog,id:backupLog?.id ?? id});
      addedLogs += 1;
    } else {
      const position = logIndex.get(key);
      const before = JSON.stringify(records.logs[position]);
      records.logs[position] = mergePlainPreservingCurrent(records.logs[position],backupLog);
      if (JSON.stringify(records.logs[position]) !== before) enrichedLogs += 1;
    }
  }

  // Keep a saved session's matchCount at least as large as its actual merged log
  // count, but never lower a count recorded by either source.
  const logCountBySession = new Map();
  for (const log of records.logs) {
    const id = String(log?.sessionId || '').trim();
    if (id) logCountBySession.set(id,(logCountBySession.get(id) || 0) + 1);
  }
  for (const session of records.sessions) {
    const actual = logCountBySession.get(String(session?.id || '').trim()) || 0;
    session.matchCount = Math.max(Number(session.matchCount) || 0,actual);
  }

  const value = {
    ...backup,
    ...current,
    revision: Math.max(Number(current.revision) || 0, Number(backup.revision) || 0),
    updatedAt: current.updatedAt || backup.updatedAt || null,
    clientId: current.clientId || backup.clientId || null,
    records
  };
  return {value, addedSessions, enrichedSessions, addedLogs, enrichedLogs};
}

function mergeAppState(current, backup) {
  if (!current || typeof current !== 'object') return backup;
  if (!backup || typeof backup !== 'object') return current;
  const merged = {...backup,...current};
  const currentEntries = current.sessionEntries && typeof current.sessionEntries === 'object' ? current.sessionEntries : {};
  const backupEntries = backup.sessionEntries && typeof backup.sessionEntries === 'object' ? backup.sessionEntries : {};
  merged.sessionEntries = {...backupEntries,...currentEntries};
  // Existing root state is current operational state. Never replace it with an
  // old ZIP snapshot; only use the backup root when the database has no state.
  if (!current.state && backup.state) merged.state = backup.state;
  return merged;
}

function mergeStoragePayload(key, current, backup) {
  if (key === 'registered-player-csv') {
    const currentPlayers = parsePlayersCsv(current);
    const backupPlayers = parsePlayersCsv(backup);
    const merged = mergePlayers(currentPlayers,backupPlayers);
    const csv = serializePlayersCsv(merged.players);
    const payload = {csv,updatedAt:current?.updatedAt || backup?.updatedAt || new Date().toISOString()};
    return {value:payload,stats:{addedPlayers:merged.added,enrichedPlayers:merged.enriched}};
  }
  if (key === 'cloud-records') {
    const merged = mergeCloudRecords(current,backup);
    return {value:merged.value,stats:{addedSessions:merged.addedSessions,enrichedSessions:merged.enrichedSessions,addedLogs:merged.addedLogs,enrichedLogs:merged.enrichedLogs}};
  }
  if (key.startsWith('dashboard-attendance:')) {
    const merged = mergeAttendance(current,backup);
    return {value:merged.value,stats:{addedAttendanceSessions:merged.addedSessions,addedAttendees:merged.addedParticipants}};
  }
  if (key.startsWith('app-state:') || key === 'app-state') {
    return {value:mergeAppState(current,backup),stats:{mergedSessionEntries:Object.keys(backup?.sessionEntries || {}).length}};
  }
  // Account data, live state and settings are imported only when absent. They
  // are intentionally not overwritten by an older backup.
  return {value:current === undefined ? backup : current,stats:{}};
}

async function readJson(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath,'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw new Error(`Cannot read ${path.basename(filePath)}: ${error.message}`);
  }
}

async function exists(filePath) {
  try { await fs.access(filePath); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function collectLegacyEntries() {
  if (!(await exists(dataDir))) throw new Error(`Backup data folder not found: ${dataDir}`);
  const entries = new Map();
  const addJson = async (key,filename) => {
    const value = await readJson(path.join(dataDir,filename));
    if (value !== undefined && value !== null && typeof value === 'object') entries.set(key,value);
  };

  await addJson('organizer-accounts','organizer-accounts.json');
  await addJson('club-id-sequence','club-id-sequence.json');
  await addJson('live-state','live-state.json');
  await addJson('live-theme','live-theme.json');
  await addJson('app-state','app-state.json');
  await addJson('cloud-records','registered-player-cloud.json');

  const csvPath = path.join(dataDir,'registered-players.csv');
  if (await exists(csvPath)) {
    const csv = await fs.readFile(csvPath,'utf8');
    if (csv.trim()) entries.set('registered-player-csv',{csv,updatedAt:new Date().toISOString()});
  }

  for (const file of await fs.readdir(dataDir,{withFileTypes:true})) {
    if (!file.isFile()) continue;
    let match = file.name.match(/^app-state-([a-zA-Z0-9_-]+)\.json$/);
    if (match) {
      const value = await readJson(path.join(dataDir,file.name));
      if (value && typeof value === 'object') entries.set(`app-state:${match[1]}`,value);
      continue;
    }
    match = file.name.match(/^live-state-([a-zA-Z0-9_-]+)\.json$/);
    if (match) {
      const value = await readJson(path.join(dataDir,file.name));
      if (value && typeof value === 'object') entries.set(`live-state:${match[1]}`,value);
      continue;
    }
    match = file.name.match(/^dashboard-attendance-([a-zA-Z0-9_-]+)\.json$/);
    if (match) {
      const value = await readJson(path.join(dataDir,file.name));
      if (value && typeof value === 'object') entries.set(`dashboard-attendance:${match[1]}`,value);
    }
  }
  return entries;
}

function backupInventory(entries) {
  const cloud = entries.get('cloud-records')?.records || {};
  const attendanceEntries = [...entries.entries()].filter(([key]) => key.startsWith('dashboard-attendance:'));
  const attendanceSessionCount = attendanceEntries.reduce((sum,[,value]) => sum + Object.keys(value?.sessions || {}).length,0);
  const playerCsv = entries.get('registered-player-csv');
  const players = parsePlayersCsv(playerCsv);
  return {
    storageKeys:entries.size,
    registeredPlayerProfiles:players.length,
    archivedSessions:Array.isArray(cloud.sessions) ? cloud.sessions.length : 0,
    matchLogs:Array.isArray(cloud.logs) ? cloud.logs.length : 0,
    attendanceFiles:attendanceEntries.length,
    attendanceSessions:attendanceSessionCount,
    appStateEntries:[...entries.entries()].filter(([key]) => key.startsWith('app-state:')).reduce((sum,[,value]) => sum + Object.keys(value?.sessionEntries || {}).length,0)
  };
}

async function main() {
  const entries = await collectLegacyEntries();
  const inventory = backupInventory(entries);
  console.log('Private backup inventory:');
  console.log(JSON.stringify(inventory,null,2));
  if (dryRun) {
    console.log('\nDry run only. No database connection was opened and no data was changed.');
    return;
  }
  if (!databaseUrl) throw new Error('DATABASE_URL is required. Set the EXISTING production database External URL locally; no data was changed.');

  const {Pool} = require('pg');
  const pool = new Pool({connectionString:databaseUrl,max:2,connectionTimeoutMillis:10000});
  const client = await pool.connect();
  const totals = {keysInserted:0,keysMerged:0,keysUnchanged:0,addedPlayers:0,enrichedPlayers:0,addedSessions:0,enrichedSessions:0,addedLogs:0,enrichedLogs:0,addedAttendanceSessions:0,addedAttendees:0};
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS pickle_point_storage (
      storage_key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await client.query('BEGIN');

    // Older database snapshots may still keep profile rows inside cloud-records
    // even though the current server uses registered-player-csv as canonical.
    // Fold any such profiles into the CSV payload so switching storage formats
    // cannot make those players disappear from the organizer dashboard.
    const existingCloudResult = await client.query('SELECT payload FROM pickle_point_storage WHERE storage_key = $1 FOR UPDATE',['cloud-records']);
    const existingCloud = existingCloudResult.rows[0]?.payload || {};
    const backupCloud = entries.get('cloud-records') || {};
    const sourceCsv = entries.get('registered-player-csv');
    if (sourceCsv) {
      const sourcePlayers = parsePlayersCsv(sourceCsv);
      const additionalProfiles = [
        ...(Array.isArray(existingCloud?.records?.players) ? existingCloud.records.players : []),
        ...(Array.isArray(backupCloud?.records?.players) ? backupCloud.records.players : [])
      ];
      if (additionalProfiles.length) {
        const expandedProfiles = mergePlayers(sourcePlayers,additionalProfiles).players;
        entries.set('registered-player-csv',{csv:serializePlayersCsv(expandedProfiles),updatedAt:sourceCsv.updatedAt || new Date().toISOString()});
      }
    }

    for (const [key,backupValue] of entries) {
      const existing = await client.query('SELECT payload FROM pickle_point_storage WHERE storage_key = $1 FOR UPDATE',[key]);
      const current = existing.rows.length ? existing.rows[0].payload : undefined;
      const merged = mergeStoragePayload(key,current,backupValue);
      const changed = current === undefined || JSON.stringify(current) !== JSON.stringify(merged.value);
      if (current === undefined) totals.keysInserted += 1;
      else if (changed) totals.keysMerged += 1;
      else totals.keysUnchanged += 1;
      for (const [stat,value] of Object.entries(merged.stats || {})) if (Object.prototype.hasOwnProperty.call(totals,stat)) totals[stat] += Number(value) || 0;
      if (changed) {
        await client.query(
          `INSERT INTO pickle_point_storage (storage_key,payload,updated_at)
           VALUES ($1,$2::jsonb,NOW())
           ON CONFLICT (storage_key) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()`,
          [key,JSON.stringify(merged.value)]
        );
      }
    }

    const finalCsvResult = await client.query('SELECT payload FROM pickle_point_storage WHERE storage_key = $1',['registered-player-csv']);
    const finalCloudResult = await client.query('SELECT payload FROM pickle_point_storage WHERE storage_key = $1',['cloud-records']);
    const attendanceRows = await client.query("SELECT storage_key,payload FROM pickle_point_storage WHERE storage_key LIKE 'dashboard-attendance:%'");
    const appRows = await client.query("SELECT storage_key,payload FROM pickle_point_storage WHERE storage_key LIKE 'app-state:%'");
    const finalPlayers = parsePlayersCsv(finalCsvResult.rows[0]?.payload);
    const finalCloud = finalCloudResult.rows[0]?.payload?.records || {};
    const finalAttendanceSessions = attendanceRows.rows.reduce((sum,row) => sum + Object.keys(row.payload?.sessions || {}).length,0);
    const finalAttendancePeople = attendanceRows.rows.reduce((sum,row) => sum + Object.values(row.payload?.sessions || {}).reduce((inner,bucket) => inner + (Array.isArray(bucket?.participants) ? bucket.participants.length : 0),0),0);
    const finalAppEntries = appRows.rows.reduce((sum,row) => sum + Object.keys(row.payload?.sessionEntries || {}).length,0);
    var databaseAfter = {
      registeredPlayerProfiles:finalPlayers.length,
      archivedSessions:Array.isArray(finalCloud.sessions) ? finalCloud.sessions.length : 0,
      matchLogs:Array.isArray(finalCloud.logs) ? finalCloud.logs.length : 0,
      attendanceSessions:finalAttendanceSessions,
      attendanceParticipants:finalAttendancePeople,
      organizerAppStateEntries:finalAppEntries
    };
    await client.query('COMMIT');
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch (_) {}
    throw error;
  } finally {
    client.release();
    await pool.end();
  }

  console.log('\nDatabase merge completed:');
  console.log(JSON.stringify({...totals,backupInventory:inventory,databaseAfter},null,2));
  console.log('\nNo database rows were deleted. Existing populated values were preserved; missing backup data was merged by stable IDs.');
  console.log('Restart/redeploy the existing web service (keep the same DATABASE_URL) so the running application reloads the merged storage.');
}

module.exports = {
  parseCsvRows,
  parsePlayersCsv,
  serializePlayersCsv,
  playerIdentity,
  mergePlayers,
  mergeAttendance,
  mergeCloudRecords,
  mergeAppState,
  mergeStoragePayload,
  backupInventory
};

if (require.main === module) {
  main().catch(error => {
    console.error(`Legacy data merge failed: ${error.message}`);
    process.exitCode = 1;
  });
}
