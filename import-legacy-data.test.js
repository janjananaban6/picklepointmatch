'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  parsePlayersCsv,
  serializePlayersCsv,
  mergePlayers,
  mergeAttendance,
  mergeCloudRecords,
  mergeAppState
} = require('./import-legacy-data');

test('CSV player parsing handles quoted fields and preserves numeric counters', () => {
  const players = parsePlayersCsv('cloudId,name,matches,wins\n7,"Santos, Alex",12,8\n');
  assert.equal(players.length, 1);
  assert.equal(players[0].name, 'Santos, Alex');
  assert.equal(players[0].cloudId, 7);
  assert.equal(players[0].matches, 12);
  assert.equal(parsePlayersCsv(serializePlayersCsv(players))[0].name, 'Santos, Alex');
});

test('player merge restores missing profiles and preserves current values and counters', () => {
  const current = [{cloudId: 41, name: 'Current Name', nickname: 'Current Nick', matches: 8, wins: 5, losses: 3}];
  const backup = [
    {cloudId: 41, name: 'Backup Name', matches: 6, wins: 6, losses: 2, category: 'Intermediate'},
    {cloudId: 42, name: 'New Player', matches: 2, wins: 1, losses: 1}
  ];

  const merged = mergePlayers(current, backup);
  assert.equal(merged.players.length, 2);
  assert.equal(merged.added, 1);
  assert.equal(merged.players[0].name, 'Current Name');
  assert.equal(merged.players[0].nickname, 'Current Nick');
  assert.equal(merged.players[0].category, 'Intermediate');
  assert.equal(merged.players[0].matches, 8);
  assert.equal(merged.players[0].wins, 6);
  assert.equal(merged.players[0].losses, 3);
  assert.equal(mergePlayers(merged.players, backup).added, 0);
});

test('cloud merge adds missing sessions and match logs idempotently', () => {
  const current = {
    revision: 10,
    records: {
      sessions: [{id: 'session-1', sessionName: 'Current session name', matchCount: 1, playerCount: 1, participants: [{id: 1, name: 'Current Player'}]}],
      logs: [{id: 'match-1', sessionId: 'session-1', score: 'Current score'}],
      players: [],
      nextPpmSequence: 4
    }
  };
  const backup = {
    revision: 12,
    records: {
      sessions: [
        {id: 'session-1', sessionName: 'Old backup name', matchCount: 2, playerCount: 2, participants: [{id: 1, name: 'Backup Player'}, {id: 2, name: 'Added Player'}]},
        {id: 'session-2', sessionName: 'Recovered session', matchCount: 1, playerCount: 0}
      ],
      logs: [
        {id: 'match-1', sessionId: 'session-1', score: 'Old score'},
        {id: 'match-2', sessionId: 'session-1', score: '11-8'},
        {id: 'match-3', sessionId: 'session-2', score: '11-5'}
      ],
      players: [],
      nextPpmSequence: 7
    }
  };

  const once = mergeCloudRecords(current, backup);
  assert.equal(once.value.records.sessions.length, 2);
  assert.equal(once.value.records.logs.length, 3);
  assert.equal(once.value.records.sessions[0].sessionName, 'Current session name');
  assert.equal(once.value.records.sessions[0].matchCount, 2);
  assert.deepEqual(once.value.records.sessions[0].participants.map(person => person.id), [1, 2]);
  assert.equal(once.addedSessions, 1);
  assert.equal(once.addedLogs, 2);

  const twice = mergeCloudRecords(once.value, backup);
  assert.deepEqual(twice.value, once.value);
  assert.equal(twice.addedLogs, 0);
  assert.equal(twice.addedSessions, 0);
});

test('attendance merge restores attendees but respects manually removed identities', () => {
  const current = {
    sessions: {
      'session-1': {participants: [{id: 1, name: 'Current Player'}], removed: ['id:2']}
    }
  };
  const backup = {
    sessions: {
      'session-1': {participants: [{id: 1, name: 'Backup Player'}, {id: 2, name: 'Removed Player'}, {id: 3, name: 'New Player'}]},
      'session-2': {participants: [{id: 4, name: 'Another Player'}]}
    }
  };

  const once = mergeAttendance(current, backup);
  assert.equal(once.addedSessions, 1);
  assert.equal(once.value.sessions['session-1'].participants.some(person => person.id === 2), false);
  assert.deepEqual(once.value.sessions['session-1'].participants.map(person => person.id), [1, 3]);
  assert.equal(once.value.sessions['session-1'].participants[0].name, 'Current Player');
  assert.equal(once.addedParticipants, 2);

  const twice = mergeAttendance(once.value, backup);
  assert.deepEqual(twice.value, once.value);
  assert.equal(twice.addedParticipants, 0);
  assert.equal(twice.addedSessions, 0);
});

test('app-state merge restores missing terminal session entries but preserves current root state', () => {
  const backup = {state: {sessionId: 'old-root', sessionActive: false}, sessionEntries: {old: {state: {sessionId: 'old', sessionActive: false}}}};
  const current = {state: {sessionId: 'current-live', sessionActive: true}, sessionEntries: {new: {state: {sessionId: 'new', sessionActive: true}}}};
  const merged = mergeAppState(current, backup);
  assert.equal(merged.state.sessionId, 'current-live');
  assert.deepEqual(Object.keys(merged.sessionEntries).sort(), ['new', 'old']);
});
