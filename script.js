// Keep queue rendering behavior scoped to queueing.html.
const IS_QUEUEING_PAGE=document.body?.dataset.page==='queueing';
const QUEUE_SESSION_ID=String(new URLSearchParams(window.location.search).get('session')||'').trim();
const QUEUE_SESSION_STORAGE_SUFFIX=QUEUE_SESSION_ID?`_${QUEUE_SESSION_ID.replace(/[^a-zA-Z0-9_-]/g,'')}`:'';
function queueScopedApiUrl(path){const url=new URL(path,window.location.origin);if(QUEUE_SESSION_ID)url.searchParams.set('session',QUEUE_SESSION_ID);return url.pathname+url.search;}
// Keyed updates preserve DOM nodes, input focus, scroll, and touch targets on every device.
const QUEUEING_CLOCK_ICON_MARKUP=IS_QUEUEING_PAGE?'<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="queueing-clock-icon lucide lucide-rotate-ccw-clock preview-icon" aria-hidden="true" focusable="false"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>':String.fromCodePoint(0x23F1,0xFE0E);
const queueingUserAgent=navigator.userAgent||'';
const queueingPlatform=navigator.platform||'';
const queueingTouchPoints=Number(navigator.maxTouchPoints)||0;
const queueingScreenWidth=Number(window.screen&&window.screen.width)||Number(window.innerWidth)||0;
const queueingScreenHeight=Number(window.screen&&window.screen.height)||Number(window.innerHeight)||0;
const queueingShortScreenEdge=queueingScreenWidth>0&&queueingScreenHeight>0?Math.min(queueingScreenWidth,queueingScreenHeight):0;
// iPadOS may report Macintosh / MacIntel; tablet-sized screens are also allowed
// even when DevTools or Chromium reports userAgentData.mobile === true.
const queueingIsIPad=/iPad/i.test(queueingUserAgent)||(/(Macintosh|MacIntel)/i.test(queueingUserAgent+' '+queueingPlatform)&&queueingTouchPoints>1);
const queueingIsTabletOrLarger=queueingIsIPad||queueingShortScreenEdge>=600;
const queueingIsPhone=!queueingIsTabletOrLarger&&(!!(navigator.userAgentData&&navigator.userAgentData.mobile===true)||/iPhone|iPod|Android.*Mobile|Windows Phone|IEMobile|BlackBerry|webOS/i.test(queueingUserAgent));
const IS_QUEUEING_DESKTOP_OR_IPAD=IS_QUEUEING_PAGE&&(queueingIsTabletOrLarger||(!queueingIsPhone&&typeof window.matchMedia==='function'&&window.matchMedia('(min-width: 768px)').matches));
if(IS_QUEUEING_PAGE)document.documentElement.classList.toggle('queueing-desktop-ipad',IS_QUEUEING_DESKTOP_OR_IPAD);

function normalizeSavedPhilippinesCoordinates(value){
  let source=value;
  if(typeof source==='string'){try{source=JSON.parse(source);}catch(e){return null;}}
  if(!source||typeof source!=='object')return null;
  const lat=Number(source.lat??source.latitude);
  const lon=Number(source.lon??source.lng??source.longitude);
  const countrycode=String(source.countrycode||source.countryCode||'PH').toUpperCase();
  if(countrycode!=='PH'||!Number.isFinite(lat)||!Number.isFinite(lon)||lat<4||lat>22.4||lon<115.5||lon>128.6)return null;
  return {lat,lon,label:String(source.label||source.name||'').trim(),name:String(source.name||'').trim(),countrycode:'PH',source:String(source.source||'photon')};
}

const state={
  players:[],
  left:[],
  queue:[],
  lockedPartners:[],
  courts:[],
  logs:[],
  nextPlayer:1,
  nextCourt:1,
  nextWaitingCourt:1,
  nextLog:1,
  selectedCourt:null,
  pendingLeftDelete:null,
  pendingRemoveCourt:null,
  eventRules:{target:11,winBy:1,type:'Doubles'},
  matchingMode:'balanced',
  tournamentResults:null,
  winnersLosersNextGroup:'winners',
  sessionMetrics:{cloudCheckins:0,newRegistered:0},
  sessionActive:false,
  sessionId:QUEUE_SESSION_ID||null,
  sessionEndedAt:null,
  sessionName:'Open Play — Oct 6, 2026',
  duprMatch:false,
  duprLocation:'',
  duprLocationCoordinates:null,
  duprLabelsEnabled:true,
  recordScores:false,
  liveRankingEnabled:false,
  liveMatchesEnabled:false,
  autoPromoteWaitingCourts:true
};

let leaderboardCategoryFilter='ALL';
let leaderboardMatchesFilter='ALL';
let leaderboardScopeFilter='EVERYONE';
let cloudRecordsCategoryFilter='ALL';
let leftPlayersCategoryFilter='ALL';
let cloudRecordsGenderFilter='ALL';
let leftPlayersGenderFilter='ALL';

const ORGANIZER_STORAGE_SUFFIX=String(window.PPM_ORGANIZER_ID||'').replace(/[^a-zA-Z0-9_-]/g,'');
const STORAGE_KEY=`pickleq_v11_state${ORGANIZER_STORAGE_SUFFIX?`_${ORGANIZER_STORAGE_SUFFIX}`:''}${QUEUE_SESSION_STORAGE_SUFFIX}`;
const LOCAL_STATE_SAVED_AT_KEY=`${STORAGE_KEY}_saved_at`;
const LOCAL_STATE_PENDING_SYNC_KEY=`${STORAGE_KEY}_pending_sync`;
const CLOUD_RECORDS_SAVED_AT_KEY='pickleq_registered_cloud_records_saved_at';
const CLOUD_RECORDS_PENDING_SYNC_KEY='pickleq_registered_cloud_records_pending_sync';
const LIVE_VIEW_STORAGE_KEY=`picklepoint_live_view_state_v1${ORGANIZER_STORAGE_SUFFIX?`_${ORGANIZER_STORAGE_SUFFIX}`:''}${QUEUE_SESSION_STORAGE_SUFFIX}`;
const LIVE_RANKING_ENABLED_KEY=`picklepoint_live_ranking_enabled_v1${ORGANIZER_STORAGE_SUFFIX?`_${ORGANIZER_STORAGE_SUFFIX}`:''}${QUEUE_SESSION_STORAGE_SUFFIX}`;
const LIVE_MATCHES_ENABLED_KEY=`picklepoint_live_matches_enabled_v1${ORGANIZER_STORAGE_SUFFIX?`_${ORGANIZER_STORAGE_SUFFIX}`:''}${QUEUE_SESSION_STORAGE_SUFFIX}`;
const RESULTS_TAB_STORAGE_KEY=`picklepoint_results_tab_v1${ORGANIZER_STORAGE_SUFFIX?`_${ORGANIZER_STORAGE_SUFFIX}`:''}${QUEUE_SESSION_STORAGE_SUFFIX}`;
try{state.liveRankingEnabled=localStorage.getItem(LIVE_RANKING_ENABLED_KEY)==='true';state.liveMatchesEnabled=localStorage.getItem(LIVE_MATCHES_ENABLED_KEY)==='true';}catch(e){}
let liveViewBroadcastChannel=null;
let liveViewPublishInFlight=false;
let liveViewPendingSnapshot=null;
let liveViewPublishRetryTimer=null;
let liveViewPublishRetryDelay=3000;
let liveViewPendingKeepalive=false;
try{if('BroadcastChannel' in window)liveViewBroadcastChannel=new BroadcastChannel(`pickle-point-match-live-view${ORGANIZER_STORAGE_SUFFIX?`-${ORGANIZER_STORAGE_SUFFIX}`:''}${QUEUE_SESSION_STORAGE_SUFFIX?`-${QUEUE_SESSION_STORAGE_SUFFIX.slice(1)}`:''}`);}catch(e){}
const LEGACY_STORAGE_KEYS=(ORGANIZER_STORAGE_SUFFIX||QUEUE_SESSION_ID)?[]:['pickleq_v10_state','pickleq_v9_state','pickleq_v8_state','pickleq_v7_state','pickleq_v6_state'];
const CLOUD_RECORDS_KEY='pickleq_registered_cloud_records_v1';
let cloudRecords={players:[],logs:[],sessions:[]};let cloudRecordsHydratedFromServer=false;let cloudRecordsHydratedFromLocal=false;let cloudRecordCheckInStateById=new Map();let cloudRecordCheckInAnimationAtById=new Map();let editingCloudPlayerId=null;let queueDuprModalPlayerId=null;let queueDuprModalSaving=false;let queueDuprModalCloseTimer=null;let queueDuprModalReturnFocus=null;let cloudPlayerEditPanelOpen=false;let cloudPlayerEditPanelAnimationTimer=null;let cloudPlayerEditPanelPositionFrame=null;let cloudPlayerEditResizeObserver=null;let cloudPlayerEditSaveInFlight=false;
const sharedClientId=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():`pp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let sharedSyncReady=false,sharedSyncAvailable=false,sharedSyncInitializing=false,sharedSyncRetryTimer=null;
let sharedAppRevision=0,sharedCloudRevision=0,appSyncInFlight=false,appSyncPending=null,cloudSyncInFlight=false,cloudSyncPending=null,applyingRemoteAppState=false,sharedEvents=null,sharedSyncStartedAt=0;
let sharedSyncRefreshPromise=null,sharedSyncLastRefreshAt=0,sharedEventStreamEverOpened=false,sharedEventStreamRetryTimer=null;
let remoteSessionEndRedirectInProgress=false;
function isHttpApp(){return location.protocol==='http:'||location.protocol==='https:';}
function cloneSharedData(value){try{return JSON.parse(JSON.stringify(value));}catch(e){return value;}}
function readLocalTimestamp(key){try{return Number(localStorage.getItem(key))||0;}catch(e){return 0;}}
function toTimestamp(value){
  if(typeof value==='number'&&Number.isFinite(value)&&value>0)return value>=1000000000&&value<100000000000?value*1000:value;
  const text=String(value??'').trim();if(!text)return 0;
  if(/^\d{10}$/.test(text))return Number(text)*1000;
  const numeric=Number(text);if(Number.isFinite(numeric)&&numeric>0)return numeric;
  const parsed=Date.parse(text);return Number.isFinite(parsed)&&parsed>0?parsed:0;
}
function playerExplicitCheckInValue(person){
  if(!person||typeof person!=='object')return null;
  const candidates=[person.checkInTimestamp,person.check_in_timestamp,person.checkedInAt,person.checked_in_at,person.checkInAt,person.check_in_at,person.checkinAt,person.checkin_at,person.checkInTime,person.check_in_time,person.checkinTime,person.checkin_time,person.queuedAt,person.queued_at];
  return candidates.find(value=>value!==null&&value!==undefined&&String(value).trim()!=='')??null;
}
function playerCheckInValue(person){
  return playerExplicitCheckInValue(person)??person?.waitingSince??person?.waiting_since??null;
}
function normalizedPlayerCheckInValue(person,fallbackNow=false){
  const value=playerCheckInValue(person);
  if(value!==null){const timestamp=toTimestamp(value);if(timestamp)return timestamp;if(typeof value==='string'&&/^\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?$/i.test(value.trim()))return value.trim();}
  return fallbackNow?Date.now():null;
}
function createSessionId(){const uuid=(window.crypto&&typeof window.crypto.randomUUID==='function')?window.crypto.randomUUID():`${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;return `session-${Date.now()}-${uuid}`;}
function getSessionId(value){return String(value&&value.sessionId||'').trim();}
function sessionIdentityDiffers(incomingState,currentState=getSharedAppStateSnapshot()){const incomingId=getSessionId(incomingState),currentId=getSessionId(currentState);return (!!incomingId||!!currentId)&&incomingId!==currentId;}
function hasFreshLocalPending(savedAtKey,pendingKey,remoteUpdatedAt){const savedAt=readLocalTimestamp(savedAtKey),pendingAt=readLocalTimestamp(pendingKey);return pendingAt>0&&pendingAt===savedAt&&savedAt>toTimestamp(remoteUpdatedAt);}
function clearLocalPendingSync(pendingKey,savedAtKey,expectedSavedAt){try{if(Number(localStorage.getItem(pendingKey))===Number(expectedSavedAt)&&Number(localStorage.getItem(savedAtKey))===Number(expectedSavedAt))localStorage.removeItem(pendingKey);}catch(e){}}
function stampRemoteSave(savedAtKey,pendingKey,updatedAt){try{localStorage.setItem(savedAtKey,String(toTimestamp(updatedAt)||Date.now()));localStorage.removeItem(pendingKey);}catch(e){}}
function removeOpgFields(record){if(!record||typeof record!=='object'||Array.isArray(record))return record;const copy={...record};Object.keys(copy).forEach(key=>{if(['opg','opgid'].includes(String(key).replace(/[ _-]/g,'').toLowerCase()))delete copy[key];});return copy;}
const REGISTRATION_AVATAR_ID_PATTERN=/^avatar-(?:0[1-9]|1[0-9]|2[01])$/;
function normalizeRegistrationAvatarId(value){
  const raw=String(value??'').trim().toLowerCase();
  const match=/^(?:avatar[-_ ]?)?0?(\d{1,2})$/.exec(raw);
  if(!match)return '';
  const number=Number(match[1]);
  return Number.isInteger(number)&&number>=1&&number<=21?`avatar-${String(number).padStart(2,'0')}`:'';
}
const MALE_FALLBACK_AVATAR_NUMBERS=[1,3,7,12,13,16,17,18,21];
const FEMALE_FALLBACK_AVATAR_NUMBERS=[2,4,5,6,8,9,10,11,14,15,19,20];
function fallbackRegistrationAvatarId(player){
  const name=String(player?.name??'').normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
  const gender=String(player?.gender??'').trim().toLocaleLowerCase();
  const female=['female','f','woman','women'].includes(gender);
  const male=['male','m','man','men'].includes(gender);
  const pool=female?FEMALE_FALLBACK_AVATAR_NUMBERS:male?MALE_FALLBACK_AVATAR_NUMBERS:Array.from({length:21},(_,index)=>index+1);
  if(!name)return `avatar-${String(pool[0]||1).padStart(2,'0')}`;
  let hash=2166136261;
  for(const character of name){hash^=character.codePointAt(0);hash=Math.imul(hash,16777619)>>>0;}
  return `avatar-${String(pool[hash%pool.length]||pool[0]||1).padStart(2,'0')}`;
}
function getPlayerAvatarId(p){
  const valid=value=>normalizeRegistrationAvatarId(value);
  const direct=valid(p?.avatarId??p?.avatarID??p?.avatar_id??p?.selectedAvatarId??p?.profileAvatarId);
  if(direct)return direct;
  const normalize=value=>String(value??'').normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
  const name=normalize(p?.name);
  const named=name&&Array.isArray(cloudRecords?.players)?cloudRecords.players.filter(item=>normalize(item?.name)===name):[];
  const nickname=normalize(p?.nickname);
  const matchingNickname=nickname?named.find(item=>normalize(item?.nickname)===nickname&&valid(item?.avatarId??item?.avatarID??item?.avatar_id??item?.selectedAvatarId??item?.profileAvatarId)):null;
  if(matchingNickname)return valid(matchingNickname.avatarId??matchingNickname.avatarID??matchingNickname.avatar_id??matchingNickname.selectedAvatarId??matchingNickname.profileAvatarId);
  const withAvatar=named.map(item=>({item,avatarId:valid(item?.avatarId??item?.avatarID??item?.avatar_id??item?.selectedAvatarId??item?.profileAvatarId)})).filter(entry=>entry.avatarId);
  if(withAvatar.length===1)return withAvatar[0].avatarId;
  if(withAvatar.length>1&&nickname){const matched=withAvatar.find(entry=>normalize(entry.item?.nickname)===nickname);if(matched)return matched.avatarId;}
  return fallbackRegistrationAvatarId(p);
}
function playerAvatarMarkup(p,imageClass='profile-avatar-image'){
  const avatarId=getPlayerAvatarId(p);
  return avatarId?`<img class="${imageClass}" src="/registration-${avatarId}.png" alt="" aria-hidden="true" loading="lazy" draggable="false">`:initial(p?.name);
}
function loadCloudRecords(){if(cloudRecordsHydratedFromServer||cloudRecordsHydratedFromLocal)return;cloudRecordsHydratedFromLocal=true;try{const d=JSON.parse(localStorage.getItem(CLOUD_RECORDS_KEY)||'null');if(d)cloudRecords={players:Array.isArray(d.players)?d.players.map(removeOpgFields):[],logs:Array.isArray(d.logs)?d.logs:[],sessions:Array.isArray(d.sessions)?d.sessions:[]};}catch(e){}}
function queueCloudRecordsSync(){if(applyingRemoteAppState)return;cloudSyncPending=cloneSharedData(cloudRecords);refreshQueueNetworkStatus();flushCloudRecordsSync();}
function saveCloudRecords(){cloudRecordsHydratedFromLocal=true;cloudRecords.players=(Array.isArray(cloudRecords.players)?cloudRecords.players:[]).map(removeOpgFields);const savedAt=Date.now();try{localStorage.setItem(CLOUD_RECORDS_KEY,JSON.stringify(cloudRecords));localStorage.setItem(CLOUD_RECORDS_SAVED_AT_KEY,String(savedAt));if(isHttpApp())localStorage.setItem(CLOUD_RECORDS_PENDING_SYNC_KEY,String(savedAt));else localStorage.removeItem(CLOUD_RECORDS_PENDING_SYNC_KEY);}catch(e){}queueCloudRecordsSync();}
function applyServerPlayerIds(playerIds){
  if(!Array.isArray(playerIds)||!playerIds.length)return false;
  const idsByCloudId=new Map(playerIds.map(item=>[String(item?.cloudId||'').trim(),String(item?.ppmId||'').trim()]).filter(([cloudId,ppmId])=>cloudId&&ppmId));
  if(!idsByCloudId.size)return false;
  let changed=false;
  const applyToPerson=person=>{
    if(!person||typeof person!=='object')return;
    const cloudId=String(person.registeredCloudId||person.registrationCloudId||person.cloudId||'').trim();
    const ppmId=idsByCloudId.get(cloudId);
    if(ppmId&&person.ppmId!==ppmId){person.ppmId=ppmId;changed=true;}
  };
  (Array.isArray(cloudRecords.players)?cloudRecords.players:[]).forEach(applyToPerson);
  (Array.isArray(cloudRecords.logs)?cloudRecords.logs:[]).forEach(log=>[...(Array.isArray(log?.team1Players)?log.team1Players:[]),...(Array.isArray(log?.team2Players)?log.team2Players:[])].forEach(applyToPerson));
  (Array.isArray(cloudRecords.sessions)?cloudRecords.sessions:[]).forEach(session=>asArray(session?.participants).forEach(applyToPerson));
  [...state.players,...state.left].forEach(applyToPerson);
  (Array.isArray(state.logs)?state.logs:[]).forEach(log=>[...(Array.isArray(log?.team1Players)?log.team1Players:[]),...(Array.isArray(log?.team2Players)?log.team2Players:[])].forEach(applyToPerson));
  if(changed){
    // Re-save both stores so the IDs also reach the other devices and future
    // session attendance/match snapshots. The follow-up cloud POST is finite:
    // on the next response the same immutable IDs are already present.
    saveCloudRecords();
    saveState();
  }
  return changed;
}
function flushCloudRecordsSync(){
  if(!sharedSyncAvailable||!sharedSyncReady||cloudSyncInFlight||!cloudSyncPending||!isHttpApp())return;
  const records=cloudSyncPending;cloudSyncPending=null;cloudSyncInFlight=true;
  let failed=false;
  const savedAt=readLocalTimestamp(CLOUD_RECORDS_SAVED_AT_KEY);
  fetch('/api/cloud-records',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({records,clientId:sharedClientId,baseRevision:sharedCloudRevision})})
    .then(async response=>{
      const data=await response.json();
      if(response.status===409&&data.sessionLimit){
        appSyncPending=null;
        try{
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(LOCAL_STATE_SAVED_AT_KEY);
          localStorage.removeItem(LOCAL_STATE_PENDING_SYNC_KEY);
        }catch(e){}
        window.alert(data.error||'Two live sessions are already active. End one session before creating another.');
        window.location.replace('/session');
        return;
      }
      if(response.status===409&&data.conflict){
        if(hasFreshLocalPending(CLOUD_RECORDS_SAVED_AT_KEY,CLOUD_RECORDS_PENDING_SYNC_KEY,data.updatedAt))sharedCloudRevision=Math.max(sharedCloudRevision,Number(data.revision)||0);
        else applySharedCloudRecords({revision:data.revision,updatedAt:data.updatedAt,clientId:null,records:data.records});
      }
      if(!response.ok)throw new Error(`Cloud records sync failed (${response.status})`);
      sharedCloudRevision=Math.max(sharedCloudRevision,Number(data.revision)||0);
      applyServerPlayerIds(data.playerIds);
      if(savedAt&&JSON.stringify(cloudRecords)===JSON.stringify(records))clearLocalPendingSync(CLOUD_RECORDS_PENDING_SYNC_KEY,CLOUD_RECORDS_SAVED_AT_KEY,savedAt);
    })
    .catch(()=>{failed=true;cloudSyncPending=cloneSharedData(cloudRecords);scheduleSharedSyncRetry();})
    .finally(()=>{cloudSyncInFlight=false;refreshQueueNetworkStatus();if(cloudSyncPending&&!failed)flushCloudRecordsSync();});
}
function syncQueuePlayerProfilesFromCloudRecords(){
  if(!IS_QUEUEING_PAGE||!state||!Array.isArray(cloudRecords?.players)||!cloudRecords.players.length)return false;

  const byCloudId=new Map();
  const byPpmId=new Map();
  const byName=new Map();
  const rememberUniqueName=(key,profile)=>{
    if(!key)return;
    if(!byName.has(key))byName.set(key,profile);
    else if(byName.get(key)!==profile)byName.set(key,null);
  };

  cloudRecords.players.forEach(profile=>{
    if(!profile||typeof profile!=='object')return;
    const cloudId=String(profile.cloudId??profile.id??'').trim();
    const ppmId=String(profile.ppmId??profile.registeredPlayerId??'').trim().toUpperCase();
    if(cloudId)byCloudId.set(cloudId,profile);
    if(ppmId)byPpmId.set(ppmId,profile);
    cloudPlayerNameKeys(profile).forEach(key=>rememberUniqueName(key,profile));
  });

  const resolveProfile=person=>{
    if(!person||typeof person!=='object')return null;
    const cloudId=String(person.registeredCloudId||person.registrationCloudId||person.cloudId||'').trim();
    const ppmId=String(person.ppmId||person.registeredPlayerId||'').trim().toUpperCase();
    if(cloudId&&byCloudId.has(cloudId))return byCloudId.get(cloudId);
    if(ppmId&&byPpmId.has(ppmId))return byPpmId.get(ppmId);
    const nameKey=normalizeCloudPlayerName(person.name);
    return nameKey?byName.get(nameKey)||null:null;
  };

  let changed=false;
  const applyProfile=(person)=>{
    const profile=resolveProfile(person);
    if(!profile)return;
    const cloudId=String(profile.cloudId??profile.id??'').trim();
    const ppmId=String(profile.ppmId??profile.registeredPlayerId??'').trim();
    const name=String(profile.name||person.name||'').trim();
    const nickname=String(profile.nickname||'').trim();
    const gender=playerGenderCode(profile.gender)||'';
    const category=cloudCategoryCode(profile.category)||'';
    const duprSource=profile.duprId!==undefined?profile.duprId:(profile.duprID??profile.dupr_id??profile.dupr??'');
    const duprId=String(duprSource??'').trim().replace(/^DUPR\s*:\s*/i,'').replace(/\s+/g,'').toUpperCase();
    const selfRatingSource=profile.selfRating!==undefined?profile.selfRating:(profile.self_rating??'');
    const selfRating=String(selfRatingSource??'').trim();
    const assign=(key,value)=>{
      if(person[key]===value)return;
      person[key]=value;
      changed=true;
    };

    if(name)assign('name',name);
    assign('nickname',nickname);
    assign('gender',gender);
    assign('category',category);
    assign('duprId',duprId);
    // Clear legacy aliases so an intentionally cleared DUPR ID cannot be
    // resurrected by older display helpers that still read those properties.
    assign('duprID','');
    assign('dupr_id','');
    assign('dupr','');
    assign('selfRating',selfRating);
    if(cloudId)assign('registeredCloudId',cloudId);
    if(ppmId)assign('ppmId',ppmId);
  };

  (Array.isArray(state.players)?state.players:[]).forEach(applyProfile);
  (Array.isArray(state.left)?state.left:[]).forEach(applyProfile);
  (Array.isArray(state.logs)?state.logs:[]).forEach(log=>{
    if(!log||typeof log!=='object')return;
    (Array.isArray(log.team1Players)?log.team1Players:[]).forEach(applyProfile);
    (Array.isArray(log.team2Players)?log.team2Players:[]).forEach(applyProfile);
  });

  if(changed){
    // Each Queueing device receives this same cloud-record event. Refresh its
    // active player snapshots and local cache without posting a competing
    // app-state write from every connected device at once.
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(getSharedAppStateSnapshot()));}catch(e){}
    render();
  }
  return changed;
}

function applySharedCloudRecords(payload,force=false){
  if(!payload||!payload.records)return;
  cloudRecordsHydratedFromServer=true;
  cloudRecordsHydratedFromLocal=true;
  const revision=Number(payload.revision)||0;
  if(!force&&revision<=sharedCloudRevision)return;
  sharedCloudRevision=Math.max(sharedCloudRevision,revision);
  // Keep a more recent, locally saved edit when its upload has not reached the server yet.
  if(hasFreshLocalPending(CLOUD_RECORDS_SAVED_AT_KEY,CLOUD_RECORDS_PENDING_SYNC_KEY,payload.updatedAt)){
    cloudSyncPending=cloneSharedData(cloudRecords);
    if(sharedSyncAvailable)flushCloudRecordsSync();
    return;
  }
  if(payload.clientId===sharedClientId&&!force){
    if(JSON.stringify(payload.records)===JSON.stringify(cloudRecords))clearLocalPendingSync(CLOUD_RECORDS_PENDING_SYNC_KEY,CLOUD_RECORDS_SAVED_AT_KEY,readLocalTimestamp(CLOUD_RECORDS_SAVED_AT_KEY));
    return;
  }
  cloudRecords={players:Array.isArray(payload.records.players)?payload.records.players:[],logs:Array.isArray(payload.records.logs)?payload.records.logs:[],sessions:Array.isArray(payload.records.sessions)?payload.records.sessions:[],nextPpmSequence:Number(payload.records.nextPpmSequence)||1};
  try{localStorage.setItem(CLOUD_RECORDS_KEY,JSON.stringify(cloudRecords));}catch(e){}
  syncQueuePlayerProfilesFromCloudRecords();
  if(IS_QUEUEING_PAGE)syncQueueNoDuprIdNote();
  stampRemoteSave(CLOUD_RECORDS_SAVED_AT_KEY,CLOUD_RECORDS_PENDING_SYNC_KEY,payload.updatedAt);
  cloudSyncPending=null;
  if($('cloudRecordsModal')&&!$('cloudRecordsModal').classList.contains('hidden'))renderCloudRecords();
  if(document.body?.dataset.page==='queueing'&&isRegisteredCloudSearchMode()&&$('registeredPlayerSearch')?.value.trim())renderRegisteredSearch();
  if($('registerFullname'))updateRegistrationSaveButton();
  if($('registerBracketPairSaveBtn'))updateBracketRegistrationSaveButton();
  if(document.body?.dataset.page==='queueing'&&sharedSyncReady)publishLiveViewState();
}
function getSharedAppStateSnapshot(){return {schemaVersion:15,sessionId:state.sessionId||null,players:state.players,left:state.left,queue:state.queue,lockedPartners:state.lockedPartners,courts:state.courts,logs:state.logs,nextPlayer:state.nextPlayer,nextCourt:state.nextCourt,nextWaitingCourt:state.nextWaitingCourt,nextLog:state.nextLog,sessionMetrics:state.sessionMetrics,sessionActive:state.sessionActive,sessionEndedAt:state.sessionEndedAt||null,sessionName:state.sessionName,duprMatch:state.duprMatch,duprLocation:state.duprLocation||'',duprLocationCoordinates:state.duprLocationCoordinates||null,duprLabelsEnabled:state.duprLabelsEnabled!==false,recordScores:state.recordScores,liveRankingEnabled:state.liveRankingEnabled!==false,liveMatchesEnabled:state.liveMatchesEnabled!==false,autoPromoteWaitingCourts:state.autoPromoteWaitingCourts!==false,eventRules:state.eventRules,matchingMode:state.matchingMode,tournamentResults:state.tournamentResults,winnersLosersNextGroup:state.winnersLosersNextGroup};}
function queueSharedAppStateSync(snapshot){if(applyingRemoteAppState)return;appSyncPending=cloneSharedData(snapshot);refreshQueueNetworkStatus();flushSharedAppStateSync();}
function flushSharedAppStateSync(){
  if(!sharedSyncAvailable||!sharedSyncReady||appSyncInFlight||!appSyncPending||!isHttpApp())return;
  const snapshot=appSyncPending;appSyncPending=null;appSyncInFlight=true;
  let failed=false;
  const savedAt=readLocalTimestamp(LOCAL_STATE_SAVED_AT_KEY);
  fetch(queueScopedApiUrl('/api/app-state'),{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({state:snapshot,clientId:sharedClientId,baseRevision:sharedAppRevision})})
    .then(async response=>{
      const data=await response.json();
      if(response.status===409&&data.conflict){
        const localSnapshot=getSharedAppStateSnapshot();
        const remoteIsTerminal=isExplicitSessionEndState(data.state);
        if(remoteIsTerminal||sessionIdentityDiffers(data.state,localSnapshot))applySharedAppState({revision:data.revision,updatedAt:data.updatedAt,clientId:data.clientId||null,state:data.state},true);
        else if(isLocalTerminalEndAhead(localSnapshot,data.state)){
          // A terminal End Session write must beat an older active snapshot even
          // when this device clock is behind the server's clock. Retain the local
          // terminal state and retry it using the latest server revision.
          sharedAppRevision=Math.max(sharedAppRevision,Number(data.revision)||0);
          appSyncPending=localSnapshot;
        }else if(hasFreshLocalPending(LOCAL_STATE_SAVED_AT_KEY,LOCAL_STATE_PENDING_SYNC_KEY,data.updatedAt)){
          sharedAppRevision=Math.max(sharedAppRevision,Number(data.revision)||0);
          if(data.clientId==='registration-page'||[...(Array.isArray(data.state?.players)?data.state.players:[]),...(Array.isArray(data.state?.left)?data.state.left:[])].some(player=>player?.registeredCloudId)){
            const mergedRegistrationState=mergeRegistrationQueuePlayers(data.state);
            if(mergedRegistrationState)applyMergedRegistrationQueueState(mergedRegistrationState);
          }
        }else applySharedAppState({revision:data.revision,updatedAt:data.updatedAt,clientId:data.clientId||null,state:data.state});
      }
      if(!response.ok)throw new Error(`Application state sync failed (${response.status})`);
      sharedAppRevision=Math.max(sharedAppRevision,Number(data.revision)||0);
      if(savedAt&&JSON.stringify(getSharedAppStateSnapshot())===JSON.stringify(snapshot))clearLocalPendingSync(LOCAL_STATE_PENDING_SYNC_KEY,LOCAL_STATE_SAVED_AT_KEY,savedAt);
    })
    .catch(()=>{failed=true;appSyncPending=getSharedAppStateSnapshot();scheduleSharedSyncRetry();})
    .finally(()=>{appSyncInFlight=false;refreshQueueNetworkStatus();if(appSyncPending&&!failed)flushSharedAppStateSync();});
}
function isExplicitSessionEndState(incomingState){
  // sessionEndedAt is the terminal marker. Trust it even if an older client
  // accidentally retained stale arrays in its copy of the ended session.
  return !!(incomingState&&incomingState.sessionEndedAt&&incomingState.sessionActive===false);
}
function isLocalTerminalEndAhead(localState,remoteState){
  const localSessionId=getSessionId(localState);
  return isExplicitSessionEndState(localState)&&!isExplicitSessionEndState(remoteState)&&
    !!localSessionId&&localSessionId===getSessionId(remoteState);
}
function stableStateValue(value){
  if(Array.isArray(value))return value.map(stableStateValue);
  if(value&&typeof value==='object'){
    const sorted={};
    Object.keys(value).sort().forEach(key=>{sorted[key]=stableStateValue(value[key]);});
    return sorted;
  }
  return value;
}
function sharedStateMatchesCurrent(incomingState){
  const current=getSharedAppStateSnapshot();
  // Older stored snapshots may omit newer defaulted fields; compare the shared
  // schema keys that exist today and let loadState handle genuinely new data.
  const comparable={};
  Object.keys(current).forEach(key=>{
    comparable[key]=Object.prototype.hasOwnProperty.call(incomingState,key)?incomingState[key]:(key==='sessionId'?null:current[key]);
  });
  return JSON.stringify(stableStateValue(comparable))===JSON.stringify(stableStateValue(current));
}
function sharedStateMatchesCurrentExceptDuprLabelsEnabled(incomingState){
  const current=getSharedAppStateSnapshot();
  const currentComparable={},incomingComparable={};
  Object.keys(current).forEach(key=>{
    // This preference changes only label visibility. It must not force the
    // whole Queue / Ready Court / Up Next Court DOM to be rebuilt on another tab.
    if(key==='duprLabelsEnabled')return;
    currentComparable[key]=current[key];
    incomingComparable[key]=Object.prototype.hasOwnProperty.call(incomingState,key)
      ? incomingState[key]
      : (key==='sessionId'?null:current[key]);
  });
  return JSON.stringify(stableStateValue(incomingComparable))===JSON.stringify(stableStateValue(currentComparable));
}
function normalizeSharedPlayerName(value){
  return String(value||'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase();
}
function mergeRegistrationQueuePlayers(incomingState){
  if(!IS_QUEUEING_PAGE||!incomingState||incomingState.sessionActive!==true||state.sessionActive!==true)return null;
  const current=getSharedAppStateSnapshot();
  if(!getSessionId(current)||getSessionId(current)!==getSessionId(incomingState))return null;
  const merged=cloneSharedData(current);
  merged.players=Array.isArray(merged.players)?merged.players:[];
  merged.left=Array.isArray(merged.left)?merged.left:[];
  merged.queue=Array.isArray(merged.queue)?merged.queue:[];
  merged.courts=Array.isArray(merged.courts)?merged.courts:[];
  merged.sessionMetrics=merged.sessionMetrics&&typeof merged.sessionMetrics==='object'?merged.sessionMetrics:{cloudCheckins:0,newRegistered:0};
  const remotePlayers=Array.isArray(incomingState.players)?incomingState.players:[];
  const remotePlayerById=new Map(remotePlayers.map(player=>[String(player?.id),player]));
  const remoteQueue=Array.isArray(incomingState.queue)?incomingState.queue:[];
  const remoteLeft=Array.isArray(incomingState.left)?incomingState.left:[];
  const leftNames=new Set(merged.left.map(player=>normalizeSharedPlayerName(player?.name)).filter(Boolean));
  const courtIds=new Set(merged.courts.flatMap(court=>Array.isArray(court?.players)?court.players.map(String):[]));
  const localIds=new Set([...merged.players,...merged.left].map(player=>String(player?.id)));
  let changed=false;
  const registeredMarker=player=>String(player?.registeredCloudId||player?.registrationCloudId||'').trim();
  const registeredPpmMarker=player=>String(player?.ppmId||player?.registeredPlayerId||'').trim();
  const applyRegisteredIdentity=(target,source)=>{
    if(!target||!source)return;
    const cloudId=registeredMarker(source),ppmId=registeredPpmMarker(source);
    if(cloudId&&!registeredMarker(target)){target.registeredCloudId=cloudId;changed=true;}
    if(ppmId&&registeredPpmMarker(target)!==ppmId){target.ppmId=ppmId;changed=true;}
  };
  const assignLocalId=remotePlayer=>{
    let assignedId=remotePlayer?.id;
    if(!Number.isSafeInteger(Number(assignedId))||Number(assignedId)<1||localIds.has(String(assignedId))){
      let nextId=Math.max(1,Math.floor(Number(merged.nextPlayer)||1));
      while(localIds.has(String(nextId)))nextId+=1;
      assignedId=nextId;
    }
    localIds.add(String(assignedId));
    merged.nextPlayer=Math.max(Number(merged.nextPlayer)||1,Number(assignedId)+1);
    return assignedId;
  };
  for(const remoteId of remoteQueue){
    const remotePlayer=remotePlayerById.get(String(remoteId));
    if(!remotePlayer)continue;
    const nameKey=normalizeSharedPlayerName(remotePlayer.name);
    if(!nameKey||leftNames.has(nameKey))continue;
    // Match by name first. A local unsynced player may have claimed the same
    // numeric ID as the server-created registration; that is an ID collision.
    const existing=merged.players.find(player=>normalizeSharedPlayerName(player?.name)===nameKey);
    if(existing){
      applyRegisteredIdentity(existing,remotePlayer);
      const existingCheckIn=playerExplicitCheckInValue(existing);
      const remoteCheckIn=playerExplicitCheckInValue(remotePlayer);
      if((existingCheckIn===null||existingCheckIn===undefined||String(existingCheckIn).trim()==='')&&remoteCheckIn!==null&&remoteCheckIn!==undefined&&String(remoteCheckIn).trim()!==''){
        const timestamp=normalizedPlayerCheckInValue(remotePlayer);
        existing.queuedAt=timestamp??remoteCheckIn;
        existing.checkInTimestamp=timestamp??remoteCheckIn;
        changed=true;
      }else if(!existing.waitingSince&&(remotePlayer?.waitingSince||remotePlayer?.waiting_since)){
        existing.waitingSince=remotePlayer.waitingSince??remotePlayer.waiting_since;
        changed=true;
      }
      const existingId=String(existing.id);
      if(!courtIds.has(existingId)&&!merged.queue.some(id=>String(id)===existingId)){
        merged.queue.push(existing.id);
        changed=true;
      }
      continue;
    }
    const assignedId=assignLocalId(remotePlayer);
    const addedPlayer={...cloneSharedData(remotePlayer),id:assignedId};
    applyRegisteredIdentity(addedPlayer,remotePlayer);
    merged.players.push(addedPlayer);
    merged.queue.push(assignedId);
    changed=true;
  }
  // If a registered player was moved to Left Players before this browser
  // processed the sync event, merge that location too instead of resurrecting
  // the player in Queue or dropping them from the local snapshot.
  for(const remotePlayer of remoteLeft){
    if(!remotePlayer||!normalizeSharedPlayerName(remotePlayer.name))continue;
    const nameKey=normalizeSharedPlayerName(remotePlayer.name);
    const marker=registeredMarker(remotePlayer);
    const existingLeft=merged.left.find(player=>normalizeSharedPlayerName(player?.name)===nameKey);
    if(existingLeft){
      applyRegisteredIdentity(existingLeft,remotePlayer);
      continue;
    }
    const existingQueuePlayer=merged.players.find(player=>normalizeSharedPlayerName(player?.name)===nameKey);
    if(existingQueuePlayer){
      const existingId=String(existingQueuePlayer.id);
      merged.players=merged.players.filter(player=>String(player?.id)!==existingId);
      merged.queue=merged.queue.filter(id=>String(id)!==existingId);
      const movedPlayer={...existingQueuePlayer};
      applyRegisteredIdentity(movedPlayer,remotePlayer);
      merged.left.push(movedPlayer);
      leftNames.add(nameKey);
      changed=true;
      continue;
    }
    const assignedId=assignLocalId(remotePlayer);
    const addedLeftPlayer={...cloneSharedData(remotePlayer),id:assignedId};
    applyRegisteredIdentity(addedLeftPlayer,remotePlayer);
    merged.left.push(addedLeftPlayer);
    leftNames.add(nameKey);
    changed=true;
  }
  const incomingNewRegistered=Number(incomingState.sessionMetrics?.newRegistered)||0;
  const currentNewRegistered=Number(merged.sessionMetrics.newRegistered)||0;
  if(incomingNewRegistered>currentNewRegistered){
    merged.sessionMetrics.newRegistered=incomingNewRegistered;
    changed=true;
  }
  const maxPlayerId=[...merged.players,...merged.left].reduce((max,player)=>Math.max(max,Number(player?.id)||0),0);
  merged.nextPlayer=Math.max(Number(merged.nextPlayer)||1,Number(incomingState.nextPlayer)||1,maxPlayerId+1);
  return changed?merged:null;
}
function revealRegisteredQueueItem(){
  if(!IS_QUEUEING_PAGE)return;
  // Clear an active search so a just-registered player is not hidden by a stale
  // filter. Otherwise, preserve the organizer's manual scroll position instead
  // of forcing the Queue List to its bottom after a remote check-in.
  const search=$('registeredPlayerSearch');
  const hadActiveSearch=!!(search&&search.value);
  if(hadActiveSearch){
    search.value='';
    syncRegisteredPlayerSearchClear();
    if(typeof renderQueue==='function')renderQueue();
  }
  const queueList=$('queueList');
  if(!queueList)return;
  const distanceToBottom=Math.max(0,queueList.scrollHeight-queueList.clientHeight-queueList.scrollTop);
  const followThreshold=Math.max(120,Math.min(180,queueList.clientHeight*0.15));
  // Follow the new tail only when the organizer was already near it, or when
  // clearing a search explicitly changed which Queue List items are visible.
  if(!hadActiveSearch&&distanceToBottom>followThreshold)return;
  requestAnimationFrame(()=>{
    if(!queueList.isConnected)return;
    // Re-check after the frame so a fresh touch/trackpad scroll is never
    // overwritten by this delayed registration reveal.
    const latestDistanceToBottom=Math.max(0,queueList.scrollHeight-queueList.clientHeight-queueList.scrollTop);
    const latestFollowThreshold=Math.max(160,Math.min(220,queueList.clientHeight*0.18));
    if(hadActiveSearch||latestDistanceToBottom<=latestFollowThreshold){
      queueList.scrollTop=queueList.scrollHeight;
    }
  });
}
function applyMergedRegistrationQueueState(mergedRegistrationState){
  if(!mergedRegistrationState)return false;
  appSyncPending=null;
  applyingRemoteAppState=true;
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(mergedRegistrationState));
    loadState();
    render();
    publishLiveViewState();
  }catch(error){console.warn('Could not merge registration-page queue update:',error);return false;}
  finally{applyingRemoteAppState=false;}
  // Re-save the merged snapshot at the current server revision so our pending
  // local edits and the registration both survive the next optimistic write.
  saveState();
  syncLiveQueueStartScreen();
  revealRegisteredQueueItem();
  const cloudModal=$('cloudRecordsModal');
  if(IS_QUEUEING_PAGE&&cloudModal&&!cloudModal.classList.contains('hidden'))renderCloudRecords();
  syncOrganizerQrSessionStatus();
  return true;
}
function applySharedAppState(payload,force=false){
  if(!payload||!payload.state||typeof payload.state!=='object')return;
  const revision=Number(payload.revision)||0;
  if(!force&&revision<=sharedAppRevision)return;
  sharedAppRevision=Math.max(sharedAppRevision,revision);
  const incomingState=payload.state;
  const localStateBeforeUpdate=getSharedAppStateSnapshot();
  const localRegisteredMarkers=new Set([...(localStateBeforeUpdate.players||[]),...(localStateBeforeUpdate.left||[])].map(player=>String(player?.registeredCloudId||'')).filter(Boolean));
  const localRegisteredNames=new Set([...(localStateBeforeUpdate.players||[]),...(localStateBeforeUpdate.left||[])].map(player=>normalizeSharedPlayerName(player?.name)).filter(Boolean));
  const incomingQueueIds=new Set((Array.isArray(incomingState.queue)?incomingState.queue:[]).map(String));
  const incomingPeople=[...(Array.isArray(incomingState.players)?incomingState.players:[]),...(Array.isArray(incomingState.left)?incomingState.left:[])];
  const hasNewRegisteredPlayer=IS_QUEUEING_PAGE&&incomingPeople.some(player=>{
    const marker=String(player?.registeredCloudId||'');
    const name=normalizeSharedPlayerName(player?.name);
    return (marker&&!localRegisteredMarkers.has(marker))||(!marker&&name&&!localRegisteredNames.has(name)&&incomingQueueIds.has(String(player?.id)));
  });
  const hasNewRegisteredQueuePlayer=IS_QUEUEING_PAGE&&(Array.isArray(incomingState.players)?incomingState.players:[]).some(player=>{
    const marker=String(player?.registeredCloudId||'');
    const name=normalizeSharedPlayerName(player?.name);
    return incomingQueueIds.has(String(player?.id))&&((marker&&!localRegisteredMarkers.has(marker))||(!marker&&name&&!localRegisteredNames.has(name)));
  });
  const isRegistrationQueueUpdate=IS_QUEUEING_PAGE&&!force&&(payload.clientId==='registration-page'||payload.clientId==='registration-page-merge'||hasNewRegisteredPlayer);
  const isExplicitSessionEnd=isExplicitSessionEndState(incomingState);
  // A local terminal marker must not be replaced by a same-session active echo,
  // even if this device clock is behind the server's clock. Re-submit the end
  // marker against the latest revision instead of restoring an ended queue.
  if(isLocalTerminalEndAhead(localStateBeforeUpdate,incomingState)){
    appSyncPending=localStateBeforeUpdate;
    if(sharedSyncAvailable)flushSharedAppStateSync();
    return;
  }
  // A confirmed remote End Session must beat stale, locally pending queue data.
  // Otherwise a second device could re-upload its old queue and keep the session alive.
  const sessionChanged=sessionIdentityDiffers(incomingState);
  const hasPendingLocalQueue= !isExplicitSessionEnd&&!sessionChanged&&
    hasFreshLocalPending(LOCAL_STATE_SAVED_AT_KEY,LOCAL_STATE_PENDING_SYNC_KEY,payload.updatedAt);
  if(hasPendingLocalQueue){
    // A registration page writes a new player directly into the organizer's
    // server queue. Preserve any newer local queue edits, but merge that newly
    // registered player before this browser uploads its pending snapshot; this
    // prevents an older local snapshot from silently removing the registration.
    if(payload.clientId==='registration-page'||payload.clientId==='registration-page-merge'||hasNewRegisteredPlayer){
      const mergedRegistrationState=mergeRegistrationQueuePlayers(incomingState);
      if(mergedRegistrationState&&applyMergedRegistrationQueueState(mergedRegistrationState))return;
    }
    appSyncPending=getSharedAppStateSnapshot();
    if(sharedSyncAvailable)flushSharedAppStateSync();
    return;
  }
  if(payload.clientId===sharedClientId&&!force){
    if(JSON.stringify(payload.state)===JSON.stringify(getSharedAppStateSnapshot()))clearLocalPendingSync(LOCAL_STATE_PENDING_SYNC_KEY,LOCAL_STATE_SAVED_AT_KEY,readLocalTimestamp(LOCAL_STATE_SAVED_AT_KEY));
    return;
  }
  appSyncPending=null;
  applyingRemoteAppState=true;
  try{
    const stateUnchanged=IS_QUEUEING_PAGE&&sharedStateMatchesCurrent(incomingState);
    const onlyDuprLabelsChanged=IS_QUEUEING_PAGE&&!stateUnchanged&&sharedStateMatchesCurrentExceptDuprLabelsEnabled(incomingState);
    if(stateUnchanged){
      // A new revision is not necessarily new data. Avoid tearing down the
      // queue, ranking list, and court DOM for no-op server updates.
      stampRemoteSave(LOCAL_STATE_SAVED_AT_KEY,LOCAL_STATE_PENDING_SYNC_KEY,payload.updatedAt);
    }else if(onlyDuprLabelsChanged){
      // A DUPR label toggle is presentation-only. Apply it in place on this
      // device instead of calling render(), which rebuilds Ready and Up Next.
      state.duprLabelsEnabled=isCurrentSessionDupr()&&incomingState.duprLabelsEnabled!==false;
      try{localStorage.setItem(STORAGE_KEY,JSON.stringify(getSharedAppStateSnapshot()));}catch(e){}
      stampRemoteSave(LOCAL_STATE_SAVED_AT_KEY,LOCAL_STATE_PENDING_SYNC_KEY,payload.updatedAt);
      syncQueueDuprLabelsToggle();
      publishLiveViewState();
    }else{
      localStorage.setItem(STORAGE_KEY,JSON.stringify(payload.state));
      stampRemoteSave(LOCAL_STATE_SAVED_AT_KEY,LOCAL_STATE_PENDING_SYNC_KEY,payload.updatedAt);
      loadState();
      syncLiveRankingAdminToggle(state.liveRankingEnabled!==false);
      syncLiveMatchesAdminToggle(state.liveMatchesEnabled!==false);
      render();
      publishLiveViewState();
    }
    syncLiveQueueStartScreen();
    if(isExplicitSessionEnd){
      const hasPendingCreateConfig=(()=>{try{return new URLSearchParams(location.search).get('create')==='1'&&!!sessionStorage.getItem('picklepoint.pending-live-queue-start-config');}catch(e){return false;}})();
      if(!hasPendingCreateConfig){
        if(document.body?.dataset.page==='queueing'){
          remoteSessionEndRedirectInProgress=true;
          try{sessionStorage.setItem('liveQueueView','start');}catch(e){}
          window.location.replace('/session');
        }else{
          showLiveQueueStartScreen();
        }
      }
    }
  }catch(e){console.warn('Could not apply shared queue state',e);}
  finally{applyingRemoteAppState=false;}
  // Queue membership determines the Cloud action state. Refresh an open Cloud
  // modal after organizer-scoped app-state events, including no-op revisions,
  // so a registration-page check-in immediately appears as checked in.
  if(isRegistrationQueueUpdate&&hasNewRegisteredQueuePlayer)revealRegisteredQueueItem();
  const cloudModal=$('cloudRecordsModal');
  if(IS_QUEUEING_PAGE&&cloudModal&&!cloudModal.classList.contains('hidden'))renderCloudRecords();
  syncOrganizerQrSessionStatus();
}
function redirectExpiredQueueSession(){
  const cleanPath=window.location.pathname.replace(/\.html$/i,'').replace(/^\//,'');
  const next=encodeURIComponent(cleanPath+window.location.search);
  window.location.replace(`/?next=${next}`);
}
function openSharedEventStream(){
  if(!isHttpApp()||!sharedSyncAvailable||typeof EventSource==='undefined')return;
  if(sharedEventStreamRetryTimer!==null){clearTimeout(sharedEventStreamRetryTimer);sharedEventStreamRetryTimer=null;}
  if(sharedEvents&&sharedEvents.readyState!==EventSource.CLOSED)return;
  let stream;
  try{stream=new EventSource(queueScopedApiUrl('/api/shared-events'));}
  catch(error){
    console.warn('Could not open the live shared-queue connection:',error);
    refreshQueueNetworkStatus();
    if(sharedEventStreamRetryTimer===null)sharedEventStreamRetryTimer=setTimeout(()=>{sharedEventStreamRetryTimer=null;openSharedEventStream();},5000);
    return;
  }
  sharedEvents=stream;
  stream.addEventListener('app-state',event=>{if(sharedEvents!==stream)return;try{applySharedAppState(JSON.parse(event.data));}catch(error){console.warn('Ignored an invalid shared queue event.',error);}});
  stream.addEventListener('cloud-records',event=>{if(sharedEvents!==stream)return;try{applySharedCloudRecords(JSON.parse(event.data));}catch(error){console.warn('Ignored an invalid Registered Player Cloud event.',error);}});
  stream.addEventListener('open',()=>{
    if(sharedEvents!==stream)return;
    const isReconnect=sharedEventStreamEverOpened;
    sharedEventStreamEverOpened=true;
    refreshQueueNetworkStatus();
    // Each new SSE connection receives a server snapshot. Reconcile once more
    // after a reconnect to cover events missed while this device was asleep.
    if(isReconnect)refreshSharedDataFromServer(true);
  });
  stream.addEventListener('error',()=>{
    if(sharedEvents!==stream)return;
    refreshQueueNetworkStatus();
    if(stream.readyState===EventSource.CLOSED&&sharedEventStreamRetryTimer===null){
      refreshSharedDataFromServer(true).then(()=>{
        if(sharedEvents!==stream||stream.readyState!==EventSource.CLOSED||sharedEventStreamRetryTimer!==null)return;
        // Back off permanent stream failures (for example, a temporary 429)
        // instead of creating a rapid reconnect loop on a busy network.
        sharedEventStreamRetryTimer=setTimeout(()=>{sharedEventStreamRetryTimer=null;openSharedEventStream();},5000);
      });
    }
  });
}
async function refreshSharedDataFromServer(force=false){
  if(!isHttpApp()||!sharedSyncAvailable)return false;
  if(sharedSyncRefreshPromise)return sharedSyncRefreshPromise;
  const now=Date.now();
  if(!force&&now-sharedSyncLastRefreshAt<2500)return false;
  sharedSyncLastRefreshAt=now;
  sharedSyncRefreshPromise=(async()=>{
    const responses=await Promise.all([
      fetch(queueScopedApiUrl(`/api/app-state?_=${Date.now()}`),{cache:'no-store',credentials:'same-origin'}),
      fetch(`/api/cloud-records?_=${Date.now()}`,{cache:'no-store',credentials:'same-origin'})
    ]);
    if(responses.some(response=>response.status===401)){
      redirectExpiredQueueSession();
      return false;
    }
    if(responses.some(response=>!response.ok))throw new Error('Shared data refresh failed');
    const [remoteApp,remoteCloud]=await Promise.all(responses.map(response=>response.json()));
    if(remoteApp.state&&typeof remoteApp.state==='object')applySharedAppState({revision:remoteApp.revision,updatedAt:remoteApp.updatedAt,clientId:remoteApp.clientId||null,state:remoteApp.state});
    if(remoteCloud.records&&typeof remoteCloud.records==='object')applySharedCloudRecords({revision:remoteCloud.revision,updatedAt:remoteCloud.updatedAt,clientId:null,records:remoteCloud.records});
    flushSharedAppStateSync();
    flushCloudRecordsSync();
    return true;
  })().catch(error=>{
    console.warn('Shared device sync refresh will retry:',error);
    return false;
  }).finally(()=>{
    sharedSyncRefreshPromise=null;
    refreshQueueNetworkStatus();
  });
  return sharedSyncRefreshPromise;
}
function resumeSharedSync(){
  if(!isHttpApp()||navigator.onLine===false)return;
  if(!sharedSyncAvailable){initializeSharedDataSync();return;}
  openSharedEventStream();
  refreshSharedDataFromServer();
  flushSharedAppStateSync();
  flushCloudRecordsSync();
}
function scheduleSharedSyncRetry(){if(sharedSyncRetryTimer!==null||!isHttpApp())return;sharedSyncRetryTimer=setTimeout(()=>{sharedSyncRetryTimer=null;if(!sharedSyncAvailable){initializeSharedDataSync();return;}flushSharedAppStateSync();flushCloudRecordsSync();refreshSharedDataFromServer();},5000);}
async function initializeSharedDataSync(){if(!isHttpApp()){sharedSyncReady=true;return;}if(sharedSyncInitializing||sharedSyncAvailable)return;sharedSyncInitializing=true;if(!sharedSyncStartedAt)sharedSyncStartedAt=Date.now();try{const responses=await Promise.all([fetch(queueScopedApiUrl(`/api/app-state?_=${Date.now()}`),{cache:'no-store',credentials:'same-origin'}),fetch(`/api/cloud-records?_=${Date.now()}`,{cache:'no-store',credentials:'same-origin'})]);if(responses.some(response=>response.status===401)){redirectExpiredQueueSession();return;}if(responses.some(response=>!response.ok))throw new Error('Shared data API is not available');const [remoteApp,remoteCloud]=await Promise.all(responses.map(response=>response.json()));
  if(remoteApp.state&&typeof remoteApp.state==='object'){applySharedAppState({revision:remoteApp.revision,updatedAt:remoteApp.updatedAt,clientId:remoteApp.clientId||null,state:remoteApp.state},true);}else{const response=await fetch(queueScopedApiUrl('/api/app-state'),{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:JSON.stringify({state:getSharedAppStateSnapshot(),clientId:sharedClientId,onlyIfEmpty:true})});if(response.status===401){redirectExpiredQueueSession();return;}if(!response.ok)throw new Error('Unable to initialize shared queue state');const seeded=await response.json();sharedAppRevision=Number(seeded.revision)||0;if(seeded.accepted===false&&seeded.state)applySharedAppState({revision:seeded.revision,updatedAt:seeded.updatedAt,clientId:null,state:seeded.state},true);}
  if(remoteCloud.records&&typeof remoteCloud.records==='object'){applySharedCloudRecords({revision:remoteCloud.revision,updatedAt:remoteCloud.updatedAt,clientId:null,records:remoteCloud.records},true);}else{const response=await fetch('/api/cloud-records',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body:JSON.stringify({records:cloneSharedData(cloudRecords),clientId:sharedClientId,onlyIfEmpty:true})});if(response.status===401){redirectExpiredQueueSession();return;}if(!response.ok)throw new Error('Unable to initialize Registered Player Cloud');const seeded=await response.json();sharedCloudRevision=Number(seeded.revision)||0;if(seeded.accepted===false&&seeded.records)applySharedCloudRecords({revision:seeded.revision,updatedAt:seeded.updatedAt,clientId:null,records:seeded.records},true);}
  sharedSyncAvailable=true;sharedSyncReady=true;openSharedEventStream();publishLiveViewState();flushSharedAppStateSync();flushCloudRecordsSync();refreshQueueNetworkStatus();
 }catch(error){sharedSyncReady=true;console.warn('Shared device sync is temporarily unavailable:',error);refreshQueueNetworkStatus();scheduleSharedSyncRetry();}finally{sharedSyncInitializing=false;}}
function upsertCloudPlayer(p){
  if(!p||!p.name)return;
  loadCloudRecords();

  // Prefer stable Registered Player identity over a name-only match. This keeps
  // a queue edit attached to the correct dashboard profile even when names
  // have aliases or the player has been renamed elsewhere.
  const cloudId=String(p.registeredCloudId||p.registrationCloudId||p.cloudId||'').trim();
  const ppmId=String(p.ppmId||p.registeredPlayerId||'').trim().toUpperCase();
  let a=cloudId?cloudRecords.players.find(item=>String(item?.cloudId??item?.id??'').trim()===cloudId):null;
  if(!a&&ppmId)a=cloudRecords.players.find(item=>String(item?.ppmId||item?.registeredPlayerId||'').trim().toUpperCase()===ppmId);
  if(!a)a=cloudRecords.players.find(item=>cloudPlayerNameMatches(item,p.name));
  if(!a){
    a={cloudId:Date.now()+Math.floor(Math.random()*100000),registeredAt:new Date().toISOString(),name:p.name,matches:0,wins:0,losses:0};
    cloudRecords.players.push(a);
  }

  const canonicalName=cloudPlayerNameKeys(a).includes(normalizeCloudPlayerName(p.name))?a.name:p.name;
  Object.assign(a,{
    name:canonicalName,
    nickname:p.nickname||a.nickname||'',
    gender:p.gender||a.gender||'',
    category:p.category||a.category||'',
    duprId:p.duprId||p.duprID||p.dupr_id||p.dupr||a.duprId||a.duprID||a.dupr_id||a.dupr||'',
    selfRating:p.selfRating||p.self_rating||a.selfRating||a.self_rating||''
  });
  const savedCloudId=String(a.cloudId??a.id??'').trim();
  if(savedCloudId)p.registeredCloudId=savedCloudId;
  const savedPpmId=String(a.ppmId||a.registeredPlayerId||'').trim();
  if(savedPpmId)p.ppmId=savedPpmId;
  const avatarId=getPlayerAvatarId(p);
  if(avatarId)a.avatarId=avatarId;
  saveCloudRecords();
}
function archiveLiveSession(){
  loadCloudRecords();
  const sid=String(state.sessionId||createSessionId());
  state.sessionId=sid;
  state.players.concat(state.left).forEach(upsertCloudPlayer);
  loadCloudRecords();
  const alreadyArchived=cloudRecords.sessions.some(session=>String(session?.id||'')===sid);
  const getName=id=>(state.players.find(p=>p.id===id)||state.left.find(p=>p.id===id)||{}).name;
  const normalizeName=value=>String(value||'').trim().toLowerCase();
  const logs=state.logs.map(l=>{
    const team1Names=Array.isArray(l.team1Names)&&l.team1Names.length?l.team1Names:(l.team1Ids||[]).map(getName).filter(Boolean);
    const team2Names=Array.isArray(l.team2Names)&&l.team2Names.length?l.team2Names:(l.team2Ids||[]).map(getName).filter(Boolean);
    const winners=String(l.winner||'').split(' & ').map(normalizeName).filter(Boolean);
    const losers=String(l.loser||'').split(' & ').map(normalizeName).filter(Boolean);
    const sc=String(l.score||'').split('-').map(Number);
    const scoreWinner=sc.length===2&&Number.isFinite(sc[0])&&Number.isFinite(sc[1])&&sc[0]!==sc[1]?(sc[0]>sc[1]?1:2):null;
    if(!alreadyArchived){
      [...team1Names.map(name=>({name,team:1})),...team2Names.map(name=>({name,team:2}))].forEach(v=>{
        const a=cloudRecords.players.find(p=>normalizeName(p.name)===normalizeName(v.name));
        if(!a)return;
        a.matches=(a.matches||0)+1;
        const isWinner=winners.includes(normalizeName(v.name));
        const isLoser=losers.includes(normalizeName(v.name));
        const won=isWinner&&!isLoser ? true : isLoser&&!isWinner ? false : scoreWinner!==null ? scoreWinner===v.team : null;
        if(won===true)a.wins=(a.wins||0)+1;
        else if(won===false)a.losses=(a.losses||0)+1;
      });
    }
    return {...l,sessionId:sid,organizerId:String(window.PPM_ORGANIZER_ID||''),team1Names,team2Names,endedAt:l.endedAt||new Date().toISOString(),sessionName:l.sessionName||state.sessionName||''};
  });
  // Replace this session's existing archive on retries instead of appending
  // duplicate match records when the first cloud request timed out.
  cloudRecords.logs=cloudRecords.logs.filter(log=>String(log?.sessionId||'')!==sid);
  cloudRecords.logs.push(...logs);
  const participantMap=new Map();
  const addSessionParticipant=(person,index)=>{
    if(!person||!String(person.name||'').trim())return;
    const playerId=person.id??`participant-${index+1}`;
    const identity=`id:${String(playerId).trim()}`.toLocaleLowerCase();
    const checkInTimestamp=playerCheckInValue(person);
    const snapshot={
      id:playerId,
      registeredCloudId:String(person.registeredCloudId||person.registrationCloudId||person.cloudId||''),
      ppmId:String(person.ppmId||person.registeredPlayerId||''),
      name:String(person.name||'').trim(),
      nickname:String(person.nickname||'').trim(),
      gender:String(person.gender||''),
      category:String(person.category||''),
      avatarId:String(person.avatarId||''),
      duprId:String(person.duprId||person.duprID||person.dupr_id||person.dupr||''),
      queuedAt:person.queuedAt||checkInTimestamp,
      checkInTimestamp
    };
    const existing=participantMap.get(identity);
    if(!existing){participantMap.set(identity,snapshot);return;}
    // Preserve the richer roster snapshot when the same player also appears
    // in a recorded match log (or fill fields missing from the roster copy).
    ['nickname','gender','category','avatarId','duprId','registeredCloudId','ppmId','queuedAt','checkInTimestamp'].forEach(key=>{
      if((existing[key]===undefined||existing[key]===null||existing[key]==='')&&snapshot[key])existing[key]=snapshot[key];
    });
  };
  state.players.concat(state.left).forEach(addSessionParticipant);
  // Include players who were already removed from both live lists after
  // playing. Their saved match snapshots still prove they attended.
  logs.forEach(log=>{
    [...(Array.isArray(log?.team1Players)?log.team1Players:[]),...(Array.isArray(log?.team2Players)?log.team2Players:[])].forEach(addSessionParticipant);
  });
  const sessionRecord={id:sid,organizerId:String(window.PPM_ORGANIZER_ID||''),startedAt:logs.map(log=>log.startedAt).filter(Boolean).sort()[0]||null,endedAt:new Date().toISOString(),playerCount:participantMap.size,matchCount:logs.length,sessionName:state.sessionName||'',duprLocation:String(state.duprLocation||'').trim(),duprLocationCoordinates:state.duprLocationCoordinates||null,tournamentResults:state.tournamentResults?cloneSharedData(state.tournamentResults):null,participants:Array.from(participantMap.values())};
  const existingSessionIndex=cloudRecords.sessions.findIndex(session=>String(session?.id||'')===sid);
  if(existingSessionIndex>=0)cloudRecords.sessions[existingSessionIndex]={...cloudRecords.sessions[existingSessionIndex],...sessionRecord};
  else cloudRecords.sessions.push(sessionRecord);
  saveCloudRecords();
}

/* Display full category names only inside the Registered Cloud and Left Players cloud modals. */
function playerGenderCode(gender){
  const value=String(gender||'').trim().toLowerCase();
  if(['female','f','woman','women'].includes(value))return 'Female';
  if(['male','m','man','men'].includes(value))return 'Male';
  return '';
}
function cloudCategoryCode(category){
  const value=String(category||'').trim().toUpperCase().replace(/[^A-Z]/g,'');
  if(/^(BEG|BEGINNER|BEGINNERS)/.test(value))return 'BEG';
  if(/^(NOV|NOVICE|NOVICES)/.test(value))return 'NOV';
  if(/^(INT|INTERMEDIATE)/.test(value))return 'INT';
  if(/^(ADV|ADVANCE|ADVANCED)/.test(value))return 'ADV';
  if(/^(EXP|EXPERT|EXPERTS)/.test(value))return 'EXP';
  return '';
}
function cloudCategoryLabel(category){
  const code=cloudCategoryCode(category);
  return ({BEG:'BEGINNERS',NOV:'NOVICE',INT:'INTERMEDIATE',ADV:'ADVANCE',EXP:'EXPERT'})[code]||String(category||'').trim()||'—';
}
function formatCloudRegisteredOn(player){
  const savedValue=player?.registeredAt||player?.registered_at||player?.createdAt||player?.created_at||'';
  let timestamp=toTimestamp(savedValue);
  // Older cloud IDs were generated from Date.now(); use that embedded creation time
  // only when no explicit registration timestamp was saved.
  if(!timestamp){
    const legacyId=Number(player?.cloudId);
    if(Number.isFinite(legacyId)&&legacyId>=1577836800000&&legacyId<=Date.now()+600000)timestamp=legacyId;
  }
  if(!timestamp)return '';
  const date=new Date(timestamp);
  if(!Number.isFinite(date.getTime()))return '';
  const dateLabel=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'}).format(date);
  const timeLabel=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:true}).format(date);
  return `Registered on: ${dateLabel} · ${timeLabel}`;
}
function normalizeCloudPlayerName(value){
  return String(value||'').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
}
function cloudPlayerNameKeys(playerOrName){
  const player=playerOrName&&typeof playerOrName==='object'?playerOrName:{name:playerOrName};
  const aliases=Array.isArray(player.nameAliases)?player.nameAliases:(typeof player.nameAliases==='string'?[player.nameAliases]:[]);
  return [...new Set([player.name,...aliases].map(normalizeCloudPlayerName).filter(Boolean))];
}
function cloudPlayerNameMatches(player,nameOrPlayer){
  if(player&&typeof player==='object'&&nameOrPlayer&&typeof nameOrPlayer==='object'){
    const ppmA=String(player.ppmId||player.registeredPlayerId||'').trim().toUpperCase();
    const ppmB=String(nameOrPlayer.ppmId||nameOrPlayer.registeredPlayerId||'').trim().toUpperCase();
    if(ppmA&&ppmB&&ppmA===ppmB)return true;
    const cloudA=String(player.cloudId||player.registeredCloudId||player.registrationCloudId||'').trim();
    const cloudB=String(nameOrPlayer.cloudId||nameOrPlayer.registeredCloudId||nameOrPlayer.registrationCloudId||'').trim();
    if(cloudA&&cloudB&&cloudA===cloudB)return true;
  }
  const target=new Set(cloudPlayerNameKeys(nameOrPlayer));
  return target.size>0&&cloudPlayerNameKeys(player).some(key=>target.has(key));
}
function rememberCloudPlayerPreviousName(player,previousName){
  if(!player||typeof player!=='object')return;
  const clean=String(previousName||'').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'').trim().replace(/\s+/g,' ').slice(0,120);
  const key=normalizeCloudPlayerName(clean);
  if(!key||key===normalizeCloudPlayerName(player.name))return;
  const aliases=Array.isArray(player.nameAliases)?player.nameAliases.slice():[];
  if(!aliases.some(alias=>normalizeCloudPlayerName(alias)===key))aliases.push(clean);
  player.nameAliases=aliases.filter(alias=>normalizeCloudPlayerName(alias)!==normalizeCloudPlayerName(player.name)).slice(-20);
}
function isCloudPlayerCheckedIn(cloudPlayer){
  const targetNames=new Set(cloudPlayerNameKeys(cloudPlayer));
  const cloudId=String(cloudPlayer?.cloudId||cloudPlayer?.id||'').trim();
  const ppmId=String(cloudPlayer?.ppmId||cloudPlayer?.registeredPlayerId||'').trim().toUpperCase();
  const queueIds=Array.isArray(state.queue)?state.queue:[];
  const courts=Array.isArray(state.courts)?state.courts:[];
  return (Array.isArray(state.players)?state.players:[]).some(activePlayer=>{
    const sameCloud=cloudId&&String(activePlayer?.registeredCloudId||activePlayer?.registrationCloudId||'').trim()===cloudId;
    const samePpm=ppmId&&String(activePlayer?.ppmId||activePlayer?.registeredPlayerId||'').trim().toUpperCase()===ppmId;
    if(!sameCloud&&!samePpm&&!targetNames.has(normalizeCloudPlayerName(activePlayer?.name)))return false;
    const playerId=activePlayer?.id;
    return queueIds.some(id=>String(id)===String(playerId)) || !!activePlayer?.court ||
      courts.some(court=>(Array.isArray(court?.players)?court.players:[]).some(id=>String(id)===String(playerId)));
  });
}
function renderCloudRecords(){
  loadCloudRecords();
  const count=$('cloudRecordsCount');
  if(count)count.textContent=`(${cloudRecords.players.length})`;
  const q=($('cloudRecordsSearch')?.value||'').trim().toLowerCase();
  const players=cloudRecords.players.filter(p=>
    (cloudRecordsCategoryFilter==='ALL'||cloudCategoryCode(p.category)===cloudRecordsCategoryFilter) &&
    (cloudRecordsGenderFilter==='ALL'||playerGenderCode(p.gender)===cloudRecordsGenderFilter) &&
    [p.name,p.nickname,p.gender,p.category,p.duprId,p.duprID,p.dupr_id,p.dupr].join(' ').toLowerCase().includes(q)
  );
  $('cloudRecordsContent').innerHTML=players.map((p,index)=>{
    const catCode=cloudCategoryCode(p.category);
    const cat=cloudCategoryLabel(p.category);
    const cls=({BEG:'beg',NOV:'nov',INT:'int',ADV:'adv',EXP:'exp'})[catCode]||'nov';
    const alreadyQueued=isCloudPlayerCheckedIn(p);
    const rawDuprId=String(p.duprId||p.duprID||p.dupr_id||p.dupr||'').replace(/\s+/g,'').toUpperCase();
    const duprId=rawDuprId==='NR'?'':rawDuprId;
    const playerId=Number(p.cloudId);
    const selectedForEdit=Number(editingCloudPlayerId)===playerId;
    const avatarId=getPlayerAvatarId(p);
    const avatarMarkup=avatarId?`<img class="cloud-avatar-image" src="/registration-${avatarId}.png" alt="" aria-hidden="true" loading="lazy" draggable="false">`:`<span class="cloud-avatar-initial">${esc((p.name||'?').charAt(0).toUpperCase())}</span>`;
    const previousCheckInState=cloudRecordCheckInStateById.get(playerId);
    const checkInStateChanged=previousCheckInState!==undefined&&previousCheckInState!==alreadyQueued;
    if(checkInStateChanged)cloudRecordCheckInAnimationAtById.set(playerId,Date.now());
    const checkInAnimationAt=cloudRecordCheckInAnimationAtById.get(playerId)||0;
    const animateCheckInState=checkInAnimationAt>0&&(Date.now()-checkInAnimationAt)<450;
    cloudRecordCheckInStateById.set(playerId,alreadyQueued);
    // Keep the original badge in the flex row in both modes. The editor overlays it,
    // so switching to edit mode cannot reflow the summary row or push the badge left.
    const duprBadge=`<span class="cloud-dupr-slot"><span class="cloud-dupr-badge cloud-dupr-slot-anchor ${duprId?'':'is-unrated'}" aria-label="DUPR ID" title="DUPR ID: ${esc(duprId||'NR')}"><span>DUPR: ${esc(duprId||'NR')}</span></span></span>`;
    const registeredOn=formatCloudRegisteredOn(p);
    return `<article class="cloud-player-card${selectedForEdit?' is-edit-selected':''}" data-cloud-player-id="${playerId}"><div class="cloud-player-main"><div class="cloud-avatar"><span class="cloud-avatar-number">${index+1}</span>${avatarMarkup}</div><div class="cloud-player-ident"><b><span class="cloud-player-name-and-nickname">${displayPlayerNameMarkup(p,q)}</span> <span class="cloud-gender ${p.gender==='Female'?'gender-female':'gender-male'}">${genderSvgIcon(p.gender)}</span></b>${p.ppmId?`<small class="cloud-player-ppm-id">${esc(p.ppmId)}</small>`:''}<small class="cloud-player-summary"><span class="cloud-category-badge skill-${cls}">${esc(cat)}</span>${duprBadge}</small>${registeredOn?`<small class="cloud-player-registered-on">${esc(registeredOn)}</small>`:''}</div><div class="cloud-player-actions">${selectedForEdit?'':`<button type="button" class="cloud-edit-btn cloud-icon-action" onclick="event.stopPropagation();openCloudPlayerEditModal(${playerId})" aria-label="Edit ${esc(p.name||'player')} details" title="Edit player"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg></button>`}<button type="button" class="cloud-checkin-btn cloud-icon-action" ${alreadyQueued?'disabled aria-disabled="true" title="Player is already checked in or playing on court"':''} aria-label="${alreadyQueued?'Checked in':'Check in'} ${esc(p.name||'player')}" onclick="checkInCloudPlayer(${playerId})"><span class="cloud-action-icon cloud-checkin-icon ${alreadyQueued?'is-checked-in':'is-check-in'}${animateCheckInState?' is-state-changing':''}" aria-hidden="true">${alreadyQueued?`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="m8 12.3 2.5 2.5 5.5-5.5"></path></svg>`:`<svg viewBox="0 0 24 24"><circle cx="9" cy="7" r="4"></circle><path d="M2.5 21v-2a4.5 4.5 0 0 1 4.5-4.5h4a4.5 4.5 0 0 1 4.5 4.5v2"></path><path d="M19 8v6M16 11h6"></path></svg>`}</span></button></div></div></article>`;
  }).join('')||(cloudRecords.players.length
    ? '<div class="cloud-empty"><div class="cloud-empty-icon">🏓</div><div>No registered players match this search or category.</div></div>'
    : '<div class="cloud-empty"><div class="cloud-empty-icon">🏓</div><div>No registered player records found.</div></div>');
}
function positionCloudPlayerEditPanel(){
  const modal=$('cloudRecordsModal');
  const box=modal?.querySelector('.cloud-records-modal-box');
  const panel=$('cloudPlayerEditModal');
  const form=$('cloudPlayerEditForm');
  if(!modal||!box||!panel||!form)return;

  const viewportWidth=Math.max(280,Math.round(document.documentElement.clientWidth||window.innerWidth||280));
  const viewportHeight=Math.max(280,Math.round(window.innerHeight||document.documentElement.clientHeight||280));
  const desktopGap=viewportWidth<=900?8:10;
  const desktopPanelWidth=Math.min(270,Math.max(175,Math.round(viewportWidth*.26)-10));
  // Use the side-by-side layout only when the unchanged 560px records panel,
  // editor drawer, gap and safe viewport margins all fit without resizing.
  const compact=viewportWidth<=640||viewportWidth<(560+desktopPanelWidth+desktopGap+24);
  const gap=compact?(viewportWidth<=360?5:7):desktopGap;
  const panelWidth=compact?Math.min(370,viewportWidth-38):desktopPanelWidth;
  modal.classList.toggle('cloud-player-edit-overlay-mode',compact);
  modal.style.setProperty('--cloud-player-edit-panel-width',`${panelWidth}px`);
  modal.style.setProperty('--cloud-player-edit-gap',`${gap}px`);
  panel.style.setProperty('width',`${panelWidth}px`,'important');

  // Fit the drawer to the form through its actions instead of stretching it to the cloud modal.
  // On short screens the panel is capped to the viewport and the form itself scrolls.
  const measuredContentHeight=Math.ceil(form.scrollHeight||form.getBoundingClientRect().height||460);
  const panelHeight=Math.max(1,Math.min(viewportHeight-16,measuredContentHeight+2));
  const modalRect=modal.getBoundingClientRect();
  const boxRect=box.getBoundingClientRect();
  let panelLeft=0;
  let panelTop=0;
  if(compact){
    panelLeft=Math.max(8,Math.round((viewportWidth-panelWidth)/2));
    panelTop=Math.max(8,Math.round((viewportHeight-panelHeight)/2));
  }else{
    const mainWidth=Math.max(1,Math.round(boxRect.width||560));
    panelLeft=Math.max(8,Math.round((viewportWidth-mainWidth-panelWidth-gap)/2));
    panelTop=Math.max(8,Math.round(boxRect.top-modalRect.top+modal.scrollTop));
  }
  panel.style.setProperty('left',`${panelLeft-modalRect.left+modal.scrollLeft}px`,'important');
  panel.style.setProperty('top',`${panelTop}px`,'important');
  panel.style.setProperty('height',`${panelHeight}px`,'important');
  panel.style.setProperty('--cloud-player-edit-panel-height',`${panelHeight}px`);
}
function scheduleCloudPlayerEditPanelPosition(){
  if(cloudPlayerEditPanelPositionFrame!==null)return;
  cloudPlayerEditPanelPositionFrame=requestAnimationFrame(()=>{
    cloudPlayerEditPanelPositionFrame=null;
    const panel=$('cloudPlayerEditModal');
    const modal=$('cloudRecordsModal');
    if((cloudPlayerEditPanelOpen||panel?.dataset.animationState==='closing')&&panel&&modal&&!modal.classList.contains('hidden'))positionCloudPlayerEditPanel();
  });
}
function observeCloudPlayerEditPanelSize(){
  const modal=$('cloudRecordsModal');
  const box=modal?.querySelector('.cloud-records-modal-box');
  if(!box||typeof ResizeObserver==='undefined')return;
  if(!cloudPlayerEditResizeObserver)cloudPlayerEditResizeObserver=new ResizeObserver(()=>scheduleCloudPlayerEditPanelPosition());
  cloudPlayerEditResizeObserver.disconnect();
  cloudPlayerEditResizeObserver.observe(box);
}
function syncCloudPlayerEditGenderChoice(gender){
  const value=['Male','Female'].includes(String(gender||''))?String(gender):'';
  const hidden=$('cloudPlayerEditGender');
  if(hidden)hidden.value=value;
  document.querySelectorAll('#cloudPlayerEditModal input[name="cloudPlayerEditGenderChoice"]').forEach(input=>{
    input.checked=input.value===value;
    const option=input.closest('.cloud-edit-gender-option');
    if(option){option.dataset.gender=input.value.toLowerCase();option.classList.toggle('selected',input.checked);}
  });
  syncCloudPlayerEditLivePreview();
}
function syncCloudPlayerEditCategory(value){
  const allowed=['BEG','NOV','INT','ADV','EXP'];
  const candidate=String(value||'').toUpperCase();
  const normalized=allowed.includes(candidate)?candidate:'';
  const hidden=$('cloudPlayerEditCategory');
  if(hidden)hidden.value=normalized;
  const panel=$('cloudPlayerEditModal');
  panel?.querySelectorAll('[data-cloud-edit-category-value]').forEach(button=>{
    const selected=button.dataset.cloudEditCategoryValue===normalized;
    button.classList.toggle('selected',selected);
    button.setAttribute('aria-pressed',selected?'true':'false');
  });
  syncCloudPlayerEditLivePreview();
}
function syncCloudPlayerEditDuprSlots(value){
  const normalized=String(value||'').replace(/\s+/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  const hidden=$('cloudPlayerEditDuprId');
  if(hidden)hidden.value=normalized;
  const row=document.querySelector('#cloudPlayerEditModal .cloud-edit-dupr-row');
  row?.classList.toggle('is-empty',!normalized);
  document.querySelectorAll('#cloudPlayerEditModal .cloud-edit-dupr-slot').forEach((slot,index)=>{slot.value=normalized[index]||'';});
  syncCloudPlayerEditLivePreview();
}
function updateCloudPlayerEditDuprValue(){
  const value=Array.from(document.querySelectorAll('#cloudPlayerEditModal .cloud-edit-dupr-slot')).map(slot=>String(slot.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(-1)).join('');
  const hidden=$('cloudPlayerEditDuprId');
  if(hidden)hidden.value=value;
  const row=document.querySelector('#cloudPlayerEditModal .cloud-edit-dupr-row');
  row?.classList.toggle('is-empty',!value);
  syncCloudPlayerEditLivePreview();
  return value;
}
function syncCloudPlayerEditLivePreview(){
  const id=Number(editingCloudPlayerId);
  if(!id)return;
  const card=document.querySelector(`#cloudRecordsModal .cloud-player-card[data-cloud-player-id="${id}"]`);
  if(!card)return;

  const fullName=String($('cloudPlayerEditFullName')?.value||'');
  const nickname=String($('cloudPlayerEditNickname')?.value||'').trim();
  const nameLine=card.querySelector('.cloud-player-name-and-nickname');
  if(nameLine)nameLine.innerHTML=displayPlayerNameMarkup({name:fullName,nickname});
  const initial=card.querySelector('.cloud-avatar-initial');
  if(initial)initial.textContent=(fullName.trim().charAt(0)||'?').toUpperCase();

  const gender=String($('cloudPlayerEditGender')?.value||'').trim();
  const genderIcon=card.querySelector('.cloud-player-ident .cloud-gender');
  if(genderIcon){
    genderIcon.classList.toggle('gender-female',gender==='Female');
    genderIcon.classList.toggle('gender-male',gender!=='Female');
    genderIcon.innerHTML=genderSvgIcon(gender);
    genderIcon.setAttribute('aria-label',gender||'Gender');
  }

  const category=String($('cloudPlayerEditCategory')?.value||'').trim().toUpperCase();
  const categoryBadge=card.querySelector('.cloud-player-summary .cloud-category-badge');
  if(categoryBadge){
    const knownCategory=['BEG','NOV','INT','ADV','EXP'].includes(category)?category:'';
    categoryBadge.textContent=cloudCategoryLabel(knownCategory);
    categoryBadge.classList.remove('skill-beg','skill-nov','skill-int','skill-adv','skill-exp');
    categoryBadge.classList.add(`skill-${(knownCategory||'NOV').toLowerCase()}`);
  }

  const duprId=String($('cloudPlayerEditDuprId')?.value||'').replace(/\s+/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  const duprBadge=card.querySelector('.cloud-player-summary .cloud-dupr-slot-anchor');
  if(duprBadge){
    const duprText=duprBadge.querySelector('span');
    if(duprText)duprText.textContent=`DUPR: ${duprId||'NR'}`;
    duprBadge.classList.toggle('is-unrated',!duprId);
    duprBadge.setAttribute('aria-label',`DUPR ID${duprId?`: ${duprId}`:''}`);
    duprBadge.title=`DUPR ID: ${duprId||'NR'}`;
  }
}
function initializeCloudPlayerEditControls(){
  const panel=$('cloudPlayerEditModal');
  if(!panel||panel.dataset.formControlsBound==='true')return;
  panel.dataset.formControlsBound='true';
  $('cloudPlayerEditFullName')?.addEventListener('input',syncCloudPlayerEditLivePreview);
  $('cloudPlayerEditNickname')?.addEventListener('input',syncCloudPlayerEditLivePreview);
  const syncGenderFromControl=radio=>{
    if(!radio||!['Male','Female'].includes(radio.value))return;
    const hidden=$('cloudPlayerEditGender');
    if(hidden)hidden.value=radio.value;
    panel.querySelectorAll('.cloud-edit-gender-option').forEach(option=>{
      const input=option.querySelector('input[name="cloudPlayerEditGenderChoice"]');
      if(input)option.dataset.gender=input.value.toLowerCase();
      option.classList.toggle('selected',!!input?.checked);
    });
    syncCloudPlayerEditLivePreview();
  };
  panel.addEventListener('change',event=>{
    const radio=event.target.closest('input[name="cloudPlayerEditGenderChoice"]');
    if(radio)syncGenderFromControl(radio);
  });
  panel.querySelectorAll('.cloud-edit-gender-option').forEach(option=>{
    option.addEventListener('click',()=>{
      const radio=option.querySelector('input[name="cloudPlayerEditGenderChoice"]');
      if(!radio)return;
      radio.checked=true;
      syncGenderFromControl(radio);
    });
  });
  panel.querySelectorAll('[data-cloud-edit-category-value]').forEach(button=>{
    button.addEventListener('click',()=>syncCloudPlayerEditCategory(button.dataset.cloudEditCategoryValue||''));
  });
  const slots=Array.from(panel.querySelectorAll('.cloud-edit-dupr-slot'));
  slots.forEach((slot,index)=>{
    // Clicking a populated character slot selects its whole value for quick replacement.
    slot.addEventListener('click',()=>slot.select());
    slot.addEventListener('input',()=>{
      slot.value=String(slot.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(-1);
      updateCloudPlayerEditDuprValue();
      if(slot.value&&slots[index+1])slots[index+1].focus();
    });
    slot.addEventListener('paste',event=>{
      const pasted=String(event.clipboardData?.getData('text')||'').replace(/\s+/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
      if(!pasted)return;
      event.preventDefault();
      const chars=slots.map(input=>input.value||'');
      pasted.slice(0,Math.max(0,slots.length-index)).split('').forEach((char,offset)=>{chars[index+offset]=char;});
      slots.forEach((input,slotIndex)=>{input.value=chars[slotIndex]||'';});
      updateCloudPlayerEditDuprValue();
      const nextIndex=Math.min(slots.length-1,index+pasted.length);
      slots[nextIndex]?.focus();
      slots[nextIndex]?.select();
    });
    slot.addEventListener('keydown',event=>{
      if(event.key==='Backspace'&&!slot.value&&slots[index-1]){event.preventDefault();slots[index-1].focus();slots[index-1].value='';updateCloudPlayerEditDuprValue();}
      else if(event.key==='ArrowLeft'&&slots[index-1]){event.preventDefault();slots[index-1].focus();}
      else if(event.key==='ArrowRight'&&slots[index+1]){event.preventDefault();slots[index+1].focus();}
    });
  });
}
function openCloudPlayerEditModal(id){
  loadCloudRecords();
  const player=cloudRecords.players.find(item=>Number(item.cloudId)===Number(id));
  const modal=$('cloudRecordsModal');
  const panel=$('cloudPlayerEditModal');
  if(!player||!modal||!panel)return;
  if(cloudPlayerEditPanelAnimationTimer){clearTimeout(cloudPlayerEditPanelAnimationTimer);cloudPlayerEditPanelAnimationTimer=null;}
  editingCloudPlayerId=Number(id);
  $('cloudPlayerEditFullName').value=String(player.name||'');
  $('cloudPlayerEditNickname').value=String(player.nickname||'');
  initializeCloudPlayerEditControls();
  syncCloudPlayerEditGenderChoice(['Male','Female'].includes(String(player.gender||''))?String(player.gender):'');
  syncCloudPlayerEditCategory(['BEG','NOV','INT','ADV','EXP'].includes(String(player.category||''))?String(player.category):'');
  const rawDuprId=String(player.duprId||player.duprID||player.dupr_id||player.dupr||'').replace(/\s+/g,'').toUpperCase();
  syncCloudPlayerEditDuprSlots(rawDuprId==='NR'?'':rawDuprId);

  cloudPlayerEditPanelOpen=true;
  modal.classList.add('has-cloud-player-edit-panel');
  panel.classList.add('is-open');
  panel.dataset.animationState='opening';
  panel.setAttribute('aria-hidden','false');
  panel.inert=false;
  renderCloudRecords();
  observeCloudPlayerEditPanelSize();
  positionCloudPlayerEditPanel();
  requestAnimationFrame(()=>{
    if(!cloudPlayerEditPanelOpen)return;
    positionCloudPlayerEditPanel();
    panel.dataset.animationState='open';
  });
}
function cancelCloudPlayerEdit(options={}){
  const panel=$('cloudPlayerEditModal');
  const modal=$('cloudRecordsModal');
  const wasOpen=cloudPlayerEditPanelOpen||panel?.classList.contains('is-open')||panel?.dataset.animationState==='closing';
  editingCloudPlayerId=null;
  if(cloudPlayerEditPanelAnimationTimer){clearTimeout(cloudPlayerEditPanelAnimationTimer);cloudPlayerEditPanelAnimationTimer=null;}
  if(!panel||options.immediate===true||!wasOpen||modal?.classList.contains('hidden')){
    cloudPlayerEditPanelOpen=false;
    panel?.classList.remove('is-open');
    if(panel){panel.dataset.animationState='closed';panel.setAttribute('aria-hidden','true');panel.inert=true;}
    modal?.classList.remove('has-cloud-player-edit-panel','cloud-player-edit-overlay-mode');
    if(modal&&!modal.classList.contains('hidden'))renderCloudRecords();
    return;
  }

  cloudPlayerEditPanelOpen=false;
  panel.dataset.animationState='closing';
  panel.classList.remove('is-open');
  panel.setAttribute('aria-hidden','true');
  panel.inert=true;
  // Return the records list at the same time the edit drawer slides away.
  // Keep the compact overlay sizing until the drawer's exit transition finishes.
  modal?.classList.remove('has-cloud-player-edit-panel');
  renderCloudRecords();
  const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  cloudPlayerEditPanelAnimationTimer=window.setTimeout(()=>{
    if(cloudPlayerEditPanelOpen)return;
    modal?.classList.remove('cloud-player-edit-overlay-mode');
    panel.dataset.animationState='closed';
    cloudPlayerEditPanelAnimationTimer=null;
  },reducedMotion?0:720);
}
async function saveCloudPlayerEdit(){
  if(cloudPlayerEditSaveInFlight)return;
  const id=Number(editingCloudPlayerId);
  if(!id)return;
  const panel=$('cloudPlayerEditModal');
  const name=String($('cloudPlayerEditFullName')?.value||'').trim().replace(/\s+/g,' ');
  const nickname=String($('cloudPlayerEditNickname')?.value||'').trim().replace(/\s+/g,' ');
  const gender=String($('cloudPlayerEditGender')?.value||'').trim();
  const category=String($('cloudPlayerEditCategory')?.value||'').trim().toUpperCase();
  const enteredDuprId=String($('cloudPlayerEditDuprId')?.value||'').replace(/\s+/g,'').toUpperCase();
  const duprId=enteredDuprId==='NR'?'':enteredDuprId;
  if(!name){toast('Please enter the player full name.');$('cloudPlayerEditFullName')?.focus();return;}
  if(gender&&!['Male','Female'].includes(gender)){toast('Please select a valid gender.');panel?.querySelector('.cloud-edit-gender-radio')?.focus();return;}
  if(category&&!['BEG','NOV','INT','ADV','EXP'].includes(category)){toast('Please select a valid category.');panel?.querySelector('[data-cloud-edit-category-value]')?.focus();return;}
  if(duprId&&!/^[A-Z0-9]{6}$/.test(duprId)){toast('DUPR ID must be exactly 6 letters or numbers.');$('cloudPlayerEditDuprSlot1')?.focus();return;}
  loadCloudRecords();
  const player=cloudRecords.players.find(item=>Number(item.cloudId)===id);
  if(!player){toast('This registered player could not be found.');cancelCloudPlayerEdit();renderCloudRecords();return;}
  const duplicate=cloudRecords.players.find(item=>Number(item.cloudId)!==id&&cloudPlayerNameMatches(item,name));
  if(duplicate){toast('Another registered player already uses this full name.');$('cloudPlayerEditFullName')?.focus();return;}

  const saveButton=panel?.querySelector('.cloud-player-edit-save');
  const saveLabel=saveButton?.querySelector('.cloud-player-edit-save-label');
  const cancelButton=panel?.querySelector('.cloud-player-edit-cancel');
  const saveStartedAt=Date.now();
  cloudPlayerEditSaveInFlight=true;
  if(saveButton){saveButton.classList.add('is-loading');saveButton.disabled=true;saveButton.setAttribute('aria-busy','true');if(saveLabel)saveLabel.textContent='Saving…';}
  if(cancelButton)cancelButton.disabled=true;

  try{
    // Let the spinner paint before local storage and queue state are updated.
    await new Promise(resolve=>window.setTimeout(resolve,50));
    const previousName=String(player.name||'').trim();
    player.name=name;
    // Store the former display name only after the canonical name changes so
    // the alias helper can distinguish the old name from the current one.
    rememberCloudPlayerPreviousName(player,previousName);
    player.nickname=nickname;
    player.gender=gender;
    player.category=category;
    player.duprId=duprId;player.duprID='';player.dupr_id='';player.dupr='';
    let changedLiveState=false;
    [...state.players,...state.left].filter(active=>normalizeCloudPlayerName(active.name)===normalizeCloudPlayerName(previousName)).forEach(active=>{
      active.name=name;
      active.nickname=nickname;
      active.gender=gender;
      active.category=category;
      active.duprId=duprId;active.duprID='';active.dupr_id='';active.dupr='';
      changedLiveState=true;
    });
    saveCloudRecords();
    if(changedLiveState){saveState();render();}

    // Keep the loading animation visible through the save-to-panel transition.
    const remainingLoading=Math.max(0,350-(Date.now()-saveStartedAt));
    if(remainingLoading)await new Promise(resolve=>window.setTimeout(resolve,remainingLoading));
    cancelCloudPlayerEdit();
    toast(`${name} details saved.`);
  }catch(error){
    toast('Could not save player details. Please try again.');
  }finally{
    cloudPlayerEditSaveInFlight=false;
    if(saveButton){saveButton.classList.remove('is-loading');saveButton.disabled=false;saveButton.removeAttribute('aria-busy');if(saveLabel)saveLabel.textContent='Save Change';}
    if(cancelButton)cancelButton.disabled=false;
  }
}
function closeCloudMatchModal(){const el=$('cloudMatchActionModal');if(el){el.classList.add('hidden');el.classList.remove('cloud-match-edit-modal');}window._cloudMatchAction=null;}
function checkInCloudPlayer(id,countAsCloudCheckin=true){
  if(!cloudRecordsHydratedFromServer)loadCloudRecords();
  const a=cloudRecords.players.find(p=>Number(p.cloudId)===Number(id));
  if(!a)return;
  if(isCloudPlayerCheckedIn(a)){renderCloudRecords();return;}
  const registeredCloudId=String(a.cloudId||a.id||'');
  const registeredPpmId=String(a.ppmId||a.registeredPlayerId||'');
  const registeredDuprId=a.duprId||a.duprID||a.dupr_id||a.dupr||'';
  let p=state.players.find(p=>String(p.registeredCloudId||p.registrationCloudId||'')===registeredCloudId)||state.players.find(p=>cloudPlayerNameMatches(a,p.name));
  if(!p){
    const left=state.left.find(p=>String(p.registeredCloudId||p.registrationCloudId||'')===registeredCloudId)||state.left.find(p=>cloudPlayerNameMatches(a,p.name));
    if(left){
      left.avatarId=left.avatarId||getPlayerAvatarId(a);
      left.registeredCloudId=registeredCloudId;
      left.ppmId=registeredPpmId||left.ppmId||'';
      left.name=a.name||left.name;
      left.nickname=a.nickname||left.nickname||'';
      left.duprId=left.duprId||registeredDuprId;
      checkIn(left.id,countAsCloudCheckin);
      if(countAsCloudCheckin)state.sessionMetrics.cloudCheckins=(Number(state.sessionMetrics.cloudCheckins)||0)+1;
      saveState();renderCloudRecords();return;
    }
    const checkedInAt=Date.now();
    p={id:state.nextPlayer++,registeredCloudId,ppmId:registeredPpmId,name:a.name,nickname:a.nickname||'',wins:a.wins||0,court:null,gender:a.gender||'Male',category:cloudCategoryCode(a.category)||'',avatarId:getPlayerAvatarId(a),duprId:registeredDuprId,selfRating:a.selfRating||a.self_rating||'',queuedAt:checkedInAt,checkInTimestamp:checkedInAt,waitingSince:checkedInAt};
    state.players.push(p);
  }else{
    p.registeredCloudId=registeredCloudId;
    p.ppmId=registeredPpmId||p.ppmId||'';
    p.name=a.name||p.name;
    p.nickname=a.nickname||p.nickname||'';
    p.category=cloudCategoryCode(p.category)||cloudCategoryCode(a.category)||'';
    p.avatarId=p.avatarId||getPlayerAvatarId(a);
    p.duprId=p.duprId||registeredDuprId;
    p.selfRating=p.selfRating||a.selfRating||a.self_rating||'';
  }
  if(p.court){toast('Player is already on court.');return;}
  if(!state.queue.includes(p.id))state.queue.push(p.id);
  if(countAsCloudCheckin||!playerCheckInValue(p)){
    const checkedInAt=Date.now();
    p.queuedAt=checkedInAt;
    p.checkInTimestamp=checkedInAt;
    p.waitingSince=checkedInAt;
  }else if(!p.checkInTimestamp){
    p.checkInTimestamp=normalizedPlayerCheckInValue(p);
  }
  if(countAsCloudCheckin)state.sessionMetrics.cloudCheckins=(Number(state.sessionMetrics.cloudCheckins)||0)+1;
  saveState();render();renderCloudRecords();toast(`${p.name} checked in.`);
}

let openCategoryPlayerId=null;
let openGenderPlayerId=null;
let registrationGender='';
let registrationSkillLevel='';
let bracketRegistrationGenders={player1:'',player2:''};
let bracketRegistrationSaving=false;
let courtSettingsDraft=null;

const $=id=>document.getElementById(id);

// Shared SVG gender symbols keep all player icons crisp and aligned across browsers.
function genderSvgIcon(gender){
  const value=String(gender||'').trim().toLowerCase();
  const isFemale=['female','f','woman','women'].includes(value);
  // Match Dashboard > Player Ranking artwork exactly. CSS keeps each queueing
  // placement at its existing rendered dimensions.
  return isFemale
    ? '<svg class="gender-symbol gender-symbol-female" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="8.5" r="5.5"/><path d="M11 14v7m-3.5-3.5h7"/></svg>'
    : '<svg class="gender-symbol gender-symbol-male" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9" cy="15" r="5.5"/><path d="m13 11 7-7m-5 0h5v5"/></svg>';
}
function renderRankingGenderIcon(person){
  const gender=playerGenderCode(person?.gender);
  if(!gender)return '';
  const genderClass=gender==='Female'?'female':'male';
  return `<span class="ranking-gender-inline ${genderClass}" role="img" aria-label="${gender}" title="${gender}">${genderSvgIcon(gender)}</span>`;
}

// The Queueing badge reports the actual shared connection, not only the
// browser's navigator.onLine hint. Queue operations remain local-first.
function refreshQueueNetworkStatus(){
  const badge=document.querySelector('.topbar .top-actions .online');
  if(!badge)return;
  const isOnline=navigator.onLine!==false;
  const streamOpen=!!(sharedEvents&&typeof EventSource!=='undefined'&&sharedEvents.readyState===EventSource.OPEN);
  const hasPending=!!(appSyncInFlight||appSyncPending||cloudSyncInFlight||cloudSyncPending);
  let label='Connecting…';
  let detail='Connecting to shared queue data. Local queue actions remain available.';
  if(!isOnline||(sharedSyncReady&&!sharedSyncAvailable)){
    label='Offline Queueing';
    detail='The shared server is unavailable. Queue actions are saved on this device and will sync when the connection returns.';
  }else if(sharedSyncAvailable&&streamOpen&&hasPending){
    label='Syncing…';
    detail='The live connection is active. Pending queue or player changes are syncing.';
  }else if(sharedSyncAvailable&&streamOpen){
    label='Live Sync';
    detail='Connected to the shared queue. Updates are being received from the server.';
  }else if(sharedSyncAvailable){
    label='Reconnecting…';
    detail='The shared live connection is reconnecting. Local queue actions remain available.';
  }
  const connected=isOnline&&streamOpen;
  badge.classList.toggle('offline',!connected);
  badge.innerHTML=`<i aria-hidden="true"></i> ${label}`;
  badge.setAttribute('role','status');
  badge.setAttribute('aria-live','polite');
  badge.setAttribute('aria-label',detail);
  badge.title=detail;
  badge.dataset.connectionState=(!isOnline||(sharedSyncReady&&!sharedSyncAvailable))?'offline':(streamOpen?(hasPending?'syncing':'connected'):(sharedSyncAvailable?'reconnecting':'connecting'));
}
function initQueueNetworkStatus(){
  window.addEventListener('online',()=>{refreshQueueNetworkStatus();resumeSharedSync();});
  window.addEventListener('offline',refreshQueueNetworkStatus);
  window.addEventListener('focus',()=>{refreshQueueNetworkStatus();resumeSharedSync();});
  window.addEventListener('pageshow',()=>{refreshQueueNetworkStatus();resumeSharedSync();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshQueueNetworkStatus();resumeSharedSync();}});
  refreshQueueNetworkStatus();
}

let endSessionAttendeePeople=[];
let endSessionAttendeePanelOpen=false;
let endSessionAttendeeResizeObserver=null;
let endSessionAttendeePositionFrame=null;
let endSessionAttendeeCloseTimer=null;
let endSessionModalCloseTimer=null;
function renderEndSessionAttendees(matches){
  loadCloudRecords();
  const avatarStack=$('endSessionAttendeeAvatars');
  const meta=$('endSessionAttendeeMeta');
  const candidates=[...(Array.isArray(state.players)?state.players:[]),...(Array.isArray(state.left)?state.left:[])];
  const people=[];
  const peopleByKey=new Map();
  candidates.forEach(player=>{
    if(!player||typeof player!=='object')return;
    const name=String(player.name||player.nickname||player.displayName||'').trim();
    const id=player.id!==undefined&&player.id!==null?String(player.id).trim():'';
    const key=id?`id:${id}`:`name:${name.toLocaleLowerCase()}`;
    if(!name)return;
    const gender=String(player.gender||'').trim();
    const category=String(player.category||'').trim().toUpperCase();
    const avatarId=getPlayerAvatarId(player);
    const existing=peopleByKey.get(key);
    if(existing){
      if(!existing.gender&&gender)existing.gender=gender;
      if(!existing.category&&category)existing.category=category;
      if(!existing.avatarId&&avatarId)existing.avatarId=avatarId;
      return;
    }
    const person={name,id,gender,category,avatarId};
    peopleByKey.set(key,person);
    people.push(person);
  });
  endSessionAttendeePeople=people;
  // The actual session roster includes Queue List and Left Players. Do not
  // use cloudCheckins here: that counter tracks only Registered Cloud check-ins.
  const total=people.length;
  if(avatarStack){
    avatarStack.replaceChildren();
    const visibleCount=Math.min(3,total);
    for(let index=0;index<visibleCount;index++){
      const person=people[index];
      const avatar=document.createElement('span');
      avatar.className='end-session-avatar';
      const name=person?.name||'Player';
      const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part.charAt(0)).join('').toLocaleUpperCase()||'P';
      if(REGISTRATION_AVATAR_ID_PATTERN.test(String(person?.avatarId||''))){const image=document.createElement('img');image.className='end-session-avatar-image';image.src=`/registration-${person.avatarId}.png`;image.alt='';image.setAttribute('aria-hidden','true');image.draggable=false;avatar.appendChild(image);}else avatar.textContent=initials;
      avatar.title=person?.name||'Checked-in player';
      avatar.setAttribute('aria-label',person?.name||'Checked-in player');
      avatarStack.appendChild(avatar);
    }
    if(total>3){
      // Display-only overflow count. The attendee roster is already visible
      // beside the End Session dialog whenever the dialog is open.
      const more=document.createElement('span');
      more.className='end-session-avatar end-session-avatar-overflow';
      more.textContent=`+${total-3}`;
      more.setAttribute('aria-hidden','true');
      avatarStack.appendChild(more);
    }
    avatarStack.setAttribute('aria-label',`${total} session players`);
  }
  if(meta){
    const matchLabel=matches===1?'match':'matches';
    const playerLabel=total===1?'attendee':'attendees';
    meta.textContent=`${matches} ${matchLabel} · ${total} session ${playerLabel}`;
  }
}

function renderEndSessionAttendeeList(){
  const list=$('endSessionAttendeeList');
  const count=$('endSessionAttendeePanelCount');
  const empty=$('endSessionAttendeeEmpty');
  if(!list)return;

  const query=String($('endSessionAttendeeSearch')?.value||'').trim().toLocaleLowerCase();
  const filtered=endSessionAttendeePeople.filter(person=>person.name.toLocaleLowerCase().includes(query));
  list.replaceChildren();

  filtered.forEach(person=>{
    const item=document.createElement('div');
    item.className='end-session-attendee-item';
    item.setAttribute('role','listitem');

    const initials=document.createElement('span');
    initials.className='end-session-attendee-list-avatar';
    initials.setAttribute('aria-hidden','true');
    if(REGISTRATION_AVATAR_ID_PATTERN.test(String(person.avatarId||''))){const image=document.createElement('img');image.className='end-session-avatar-image';image.src=`/registration-${person.avatarId}.png`;image.alt='';image.draggable=false;initials.appendChild(image);}else initials.textContent=person.name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part.charAt(0)).join('').toLocaleUpperCase()||'P';

    const info=document.createElement('div');
    info.className='end-session-attendee-info';

    const nameLine=document.createElement('div');
    nameLine.className='end-session-attendee-name-line';

    const name=document.createElement('span');
    name.className='end-session-attendee-name';
    name.textContent=person.name;
    nameLine.appendChild(name);

    if(person.gender){
      const gender=document.createElement('span');
      const isFemale=['female','f','woman','women'].includes(String(person.gender).trim().toLowerCase());
      gender.className=`end-session-attendee-gender ${isFemale?'gender-female':'gender-male'}`;
      gender.innerHTML=genderSvgIcon(person.gender);
      gender.title=`${person.gender} player`;
      gender.setAttribute('role','img');
      gender.setAttribute('aria-label',`${person.gender} player`);
      nameLine.appendChild(gender);
    }

    if(person.category){
      const category=document.createElement('span');
      const categoryCode=String(person.category).trim().toUpperCase();
      const validCategories=['BEG','NOV','INT','ADV','EXP'];
      category.className=`end-session-attendee-category${validCategories.includes(categoryCode)?` skill-${categoryCode.toLowerCase()}`:''}`;
      category.textContent=categoryCode;
      category.title=`${categoryCode} skill category`;
      category.setAttribute('aria-label',`${categoryCode} skill category`);
      nameLine.appendChild(category);
    }

    info.appendChild(nameLine);
    item.append(initials,info);
    list.appendChild(item);
  });

  // Match Paddle Stack's plain counter format, independent of the current search.
  if(count)count.textContent=`(${endSessionAttendeePeople.length})`;
  if(empty){
    empty.hidden=filtered.length>0;
    empty.textContent=query?'No attendee names match your search.':(endSessionAttendeePeople.length?'No attendee names found.':'No attendee names are available in this session.');
  }
}

function positionEndSessionAttendeePanel(){
  const modal=$('endSessionModal');
  const box=modal?.querySelector('.end-session-modal-box');
  const panel=$('endSessionAttendeePanel');
  if(!modal||!box||!panel)return;

  // Keep the separate attendee panel aligned with the dialog as the viewport changes.
  const viewportWidth=Math.max(280,Math.round(document.documentElement.clientWidth||window.innerWidth||280));
  const gap=viewportWidth<=560?6:(viewportWidth<=900?8:10);
  const panelWidth=Math.max(88,Math.min(280,Math.round(viewportWidth*0.30),viewportWidth-220));
  modal.style.setProperty('--end-session-attendee-panel-width',`${panelWidth}px`);
  modal.style.setProperty('--end-session-attendee-gap',`${gap}px`);
  panel.style.setProperty('width',`${panelWidth}px`,'important');
  panel.style.setProperty('max-width',`${panelWidth}px`,'important');

  // Measure both sibling elements so the dialog and attendee panel stay side by side.
  const modalRect=modal.getBoundingClientRect();
  const boxRect=box.getBoundingClientRect();
  const groupShift=(panelWidth+gap)/2;
  const centeredModalLeft=modalRect.left+(modalRect.width-boxRect.width)/2;
  const panelLeft=centeredModalLeft-groupShift;

  panel.style.setProperty('left',`${panelLeft-modalRect.left+modal.scrollLeft}px`,'important');
  panel.style.setProperty('top',`${boxRect.top-modalRect.top+modal.scrollTop}px`,'important');
  panel.style.setProperty('--end-session-attendee-panel-height',`${boxRect.height}px`);
}

function scheduleEndSessionAttendeePanelPosition(){
  // Coalesce resize, scroll, and ResizeObserver notifications into one layout pass.
  if(endSessionAttendeePositionFrame!==null)return;
  endSessionAttendeePositionFrame=requestAnimationFrame(()=>{
    endSessionAttendeePositionFrame=null;
    const modal=$('endSessionModal');
    const panel=$('endSessionAttendeePanel');
    const shouldTrack=endSessionAttendeePanelOpen||panel?.dataset.animationState==='closing';
    if(shouldTrack&&modal&&panel&&!modal.classList.contains('hidden')){
      positionEndSessionAttendeePanel();
    }
  });
}

function observeEndSessionAttendeeModalSize(){
  const modal=$('endSessionModal');
  const box=modal?.querySelector('.end-session-modal-box');
  if(!box||typeof ResizeObserver==='undefined')return;
  if(!endSessionAttendeeResizeObserver){
    endSessionAttendeeResizeObserver=new ResizeObserver(()=>{
      const panel=$('endSessionAttendeePanel');
      const shouldTrack=endSessionAttendeePanelOpen;
      if(shouldTrack&&panel)scheduleEndSessionAttendeePanelPosition();
    });
  }
  endSessionAttendeeResizeObserver.disconnect();
  endSessionAttendeeResizeObserver.observe(box);
}

function setEndSessionAttendeePanelOpen(shouldOpen){
  const panel=$('endSessionAttendeePanel');
  const modal=$('endSessionModal');
  if(!panel||!modal)return;

  const opening=Boolean(shouldOpen);
  const search=$('endSessionAttendeeSearch');
  const canFade=IS_QUEUEING_DESKTOP_OR_IPAD&&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches&&
    !modal.classList.contains('hidden');

  if(endSessionAttendeeCloseTimer!==null){
    clearTimeout(endSessionAttendeeCloseTimer);
    endSessionAttendeeCloseTimer=null;
  }

  endSessionAttendeePanelOpen=opening;
  if(opening)modal.classList.add('has-attendee-panel');
  const animateOpen=opening&&IS_QUEUEING_DESKTOP_OR_IPAD&&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.classList.toggle('is-open',opening&&!animateOpen);
  panel.dataset.animationState=opening?(animateOpen?'opening':'open'):(canFade?'closing':'closed');
  panel.setAttribute('aria-hidden',String(!opening));
  panel.inert=!opening;

  if(opening){
    const viewportWidth=Math.max(280,document.documentElement.clientWidth||window.innerWidth||280);
    if(search)search.placeholder=viewportWidth<=360?'Search…':(viewportWidth<=560?'Search names…':'Search player names…');
    renderEndSessionAttendeeList();
    observeEndSessionAttendeeModalSize();
    positionEndSessionAttendeePanel();
    requestAnimationFrame(()=>{
      if(endSessionAttendeePanelOpen&&!modal.classList.contains('hidden')){
        panel.classList.add('is-open');
        panel.dataset.animationState='open';
        positionEndSessionAttendeePanel();
      }
    });
  }else{
    if(search)search.value='';
    if(endSessionAttendeePositionFrame!==null){
      cancelAnimationFrame(endSessionAttendeePositionFrame);
      endSessionAttendeePositionFrame=null;
    }
    if(canFade){
      endSessionAttendeeCloseTimer=window.setTimeout(()=>{
        if(!endSessionAttendeePanelOpen&&panel.dataset.animationState==='closing'){
          panel.dataset.animationState='closed';
        }
        endSessionAttendeeCloseTimer=null;
      },290);
    }else{
      modal.classList.remove('has-attendee-panel');
    }
  }
}

function openEndSessionConfirmation(){
  const modal=$('endSessionModal');
  if(!modal)return;
  if(endSessionModalCloseTimer!==null){
    clearTimeout(endSessionModalCloseTimer);
    endSessionModalCloseTimer=null;
  }
  if(endSessionAttendeeCloseTimer!==null){
    clearTimeout(endSessionAttendeeCloseTimer);
    endSessionAttendeeCloseTimer=null;
  }
  modal.classList.remove('hidden','is-closing','is-open');
  // Reset the hidden state before the next frame so reopening always fades in.
  void modal.offsetWidth;
  const matches=Array.isArray(state.logs)?state.logs.length:0;
  const eventNameInput=$('endSessionCsvEventNameInput');
  const dateInput=$('endSessionCsvDateInput');
  const locationInput=$('endSessionCsvLocationInput');
  if(eventNameInput)eventNameInput.value=duprCsvDefaultEventName();
  if(locationInput)locationInput.value=String(state.duprLocation||'').trim();
  if(dateInput){
    const latestLog=Array.isArray(state.logs)?[...state.logs].reverse().find(log=>log&&(log.endedAt||log.startedAt)):null;
    dateInput.value=duprCsvDate(latestLog?.endedAt||latestLog?.startedAt||new Date());
  }

  // Start the dialog transition before building attendee lists. On large
  // sessions, the roster rendering can take long enough to make the click
  // feel unresponsive if it runs before the first visible frame.
  const prepareSessionDetails=()=>{
    if(modal.classList.contains('hidden')||modal.classList.contains('is-closing'))return;
    renderEndSessionAttendees(matches);
    // Show the separate attendee panel at the same time as the End Session dialog.
    setEndSessionAttendeePanelOpen(true);
    syncDuprCsvDownloadButtons();
  };
  if(IS_QUEUEING_DESKTOP_OR_IPAD&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    requestAnimationFrame(()=>{
      if(modal.classList.contains('hidden')||modal.classList.contains('is-closing'))return;
      modal.classList.add('is-open');
      // The dialog has now had a frame to begin opening; prepare heavier roster
      // content afterwards so it does not delay the initial transition.
      requestAnimationFrame(prepareSessionDetails);
    });
  }else{
    modal.classList.add('is-open');
    prepareSessionDetails();
  }
}

function closeEndSessionConfirmation(){
  const modal=$('endSessionModal');
  if(!modal)return;
  setEndSessionAttendeePanelOpen(false);
  if(IS_QUEUEING_DESKTOP_OR_IPAD&&
     !window.matchMedia('(prefers-reduced-motion: reduce)').matches&&
     !modal.classList.contains('hidden')){
    modal.classList.remove('is-open');
    modal.classList.add('is-closing');
    if(endSessionModalCloseTimer!==null)clearTimeout(endSessionModalCloseTimer);
    endSessionModalCloseTimer=window.setTimeout(()=>{
      if(modal.classList.contains('is-closing')){
        modal.classList.add('hidden');
        modal.classList.remove('is-closing','has-attendee-panel');
      }
      endSessionModalCloseTimer=null;
    },320);
  }else{
    modal.classList.remove('is-open','is-closing','has-attendee-panel');
    modal.classList.add('hidden');
  }
}

let endSessionSaveInProgress=false;
let endSessionSavingDotsTimer=null;
function startEndSessionSavingAnimation(button){
  if(!button)return;
  if(endSessionSavingDotsTimer!==null){
    clearInterval(endSessionSavingDotsTimer);
    endSessionSavingDotsTimer=null;
  }
  const label=document.createElement('span');
  label.className='end-session-saving-label';
  label.textContent='SAVING SESSION';
  const dots=document.createElement('span');
  dots.className='end-session-saving-dots';
  dots.setAttribute('aria-hidden','true');
  dots.textContent='.';
  button.replaceChildren(label,dots);
  button.classList.add('is-saving');
  button.setAttribute('aria-label','Saving session');
  let dotCount=1;
  endSessionSavingDotsTimer=window.setInterval(()=>{
    dotCount=dotCount%3+1;
    dots.textContent='.'.repeat(dotCount);
  },420);
}
function stopEndSessionSavingAnimation(){
  if(endSessionSavingDotsTimer!==null){
    clearInterval(endSessionSavingDotsTimer);
    endSessionSavingDotsTimer=null;
  }
}
function resetLocalQueueAfterEnd(endedAt){
  closeEndSessionConfirmation();
  try{LEGACY_STORAGE_KEYS.forEach(k=>localStorage.removeItem(k));}
  catch(e){console.warn('PickleQ reset cleanup failed',e);}
  state.players=[];
  state.left=[];
  state.queue=[];
  state.lockedPartners=[];
  state.courts=[];
  state.logs=[];
  state.nextPlayer=1;
  state.nextCourt=1;
  state.nextWaitingCourt=1;
  state.nextLog=1;
  state.selectedCourt=null;
  state.pendingLeftDelete=null;
  state.pendingRemoveCourt=null;
  state.eventRules={target:11,winBy:1,type:'Doubles'};
  state.sessionMetrics={cloudCheckins:0,newRegistered:0};
  state.sessionActive=false;
  state.sessionEndedAt=endedAt;
  state.sessionName='Open Play — Oct 6, 2026';
  state.duprMatch=false;
  state.duprLocation='';
  state.duprLocationCoordinates=null;
  state.duprLabelsEnabled=true;
  state.recordScores=false;
  state.matchingMode='balanced';
  state.tournamentResults=null;
  state.winnersLosersNextGroup='winners';
  openCategoryPlayerId=null;
  openGenderPlayerId=null;
  registrationGender='';
  document.querySelectorAll('#liveQueueMatchType .live-queue-choice').forEach(btn=>btn.classList.toggle('active',btn.dataset.value==='Doubles'));
  document.querySelectorAll('#liveQueueWinBy .live-queue-choice').forEach(btn=>btn.classList.toggle('active',btn.dataset.value==='1'));
  document.querySelectorAll('#liveQueueGameMode .live-queue-game').forEach(btn=>btn.classList.toggle('active',btn.dataset.target==='11'));
  if($('liveQueueRecordResults'))$('liveQueueRecordResults').checked=false;
  saveState();
  publishLiveViewState(true);
}
async function endSession(){
  if(endSessionSaveInProgress)return;
  endSessionSaveInProgress=true;
  const confirmButton=$('endSessionConfirm');
  const cancelButton=$('endSessionCancel');
  const originalButtonMarkup=confirmButton?.innerHTML||'End Session';
  if(confirmButton){
    confirmButton.disabled=true;
    startEndSessionSavingAnimation(confirmButton);
  }
  if(cancelButton)cancelButton.disabled=true;

  // Let the browser paint the saving state before archive preparation or any
  // synchronous local work. This removes the apparent pause after confirmation.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));

  const sessionId=String(state.sessionId||createSessionId());
  const endedAt=new Date().toISOString();
  state.sessionId=sessionId;
  try{
    // Keep the local/player-stat archive path intact. The server independently
    // archives its authoritative snapshot before it clears the live queue.
    archiveLiveSession();
  }catch(error){
    console.warn('End Session: local archive preparation failed; the server will still save its authoritative session snapshot:',error);
  }

  try{
    if(isHttpApp()){
      // The server now archives its latest authoritative queue snapshot as part
      // of /api/end-session. Do not block this request on the separate browser
      // cloud-sync queue; a slow upload must not delay or lose the session.
      const response=await fetch('/api/end-session',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        cache:'no-store',
        credentials:'same-origin',
        body:JSON.stringify({sessionId,endedAt})
      });
      const data=await response.json().catch(()=>({}));
      if(response.ok&&data.ok&&data.state){
        sharedAppRevision=Math.max(sharedAppRevision,Number(data.revision)||0);
        appSyncPending=null;
        stopEndSessionSavingAnimation();
        applySharedAppState({revision:data.revision,updatedAt:data.updatedAt,clientId:data.clientId||'end-session',state:data.state},true);
        // applySharedAppState performs the existing Queueing -> Session redirect
        // after persisting the confirmed terminal state in this browser.
        endSessionSaveInProgress=false;
        return;
      }
      if(data.state&&isExplicitSessionEndState(data.state)&&getSessionId(data.state)===sessionId){
        sharedAppRevision=Math.max(sharedAppRevision,Number(data.revision)||0);
        appSyncPending=null;
        stopEndSessionSavingAnimation();
        applySharedAppState({revision:data.revision,updatedAt:data.updatedAt,clientId:data.clientId||'end-session',state:data.state},true);
        endSessionSaveInProgress=false;
        return;
      }
      if(data.state&&sessionIdentityDiffers(data.state,{sessionId})){
        applySharedAppState({revision:data.revision,updatedAt:data.updatedAt,clientId:data.clientId||null,state:data.state},true);
      }
      throw new Error(data.error||'The server could not confirm the end of this live session. Please refresh Queueing and try again.');
    }

    // Local-file fallback: there is no shared server to coordinate with.
    stopEndSessionSavingAnimation();
    resetLocalQueueAfterEnd(endedAt);
    endSessionSaveInProgress=false;
    if(document.body?.dataset.page==='queueing')window.location.assign('/session');
    else showLiveQueueStartScreen();
  }catch(error){
    endSessionSaveInProgress=false;
    stopEndSessionSavingAnimation();
    if(confirmButton){
      confirmButton.disabled=false;
      confirmButton.classList.remove('is-saving');
      confirmButton.removeAttribute('aria-label');
      confirmButton.innerHTML=originalButtonMarkup;
    }
    if(cancelButton)cancelButton.disabled=false;
    toast(error?.message||'Unable to end the live session. Your queue is still available.');
  }
}

function isLiveRankingEnabled(){
  if(typeof state.liveRankingEnabled==='boolean')return state.liveRankingEnabled;
  try{return localStorage.getItem(LIVE_RANKING_ENABLED_KEY)==='true';}catch(e){return false;}
}
function syncLiveRankingAdminToggle(enabled=isLiveRankingEnabled()){
  const button=$('liveRankingAdminToggle');
  if(!button)return;
  const isEnabled=enabled!==false;
  button.classList.toggle('is-enabled',isEnabled);
  button.classList.toggle('is-disabled',!isEnabled);
  button.setAttribute('aria-pressed',String(isEnabled));
  button.setAttribute('aria-label',isEnabled?'Turn Live Standing off':'Turn Live Standing on');
  button.title=isEnabled?'Turn Live Standing off':'Turn Live Standing on';
  const label=button.querySelector('.live-ranking-admin-label');
  if(label)label.textContent=`Live Standing: ${isEnabled?'On':'Off'}`;
}
function initLiveRankingAdminToggle(){
  const button=$('liveRankingAdminToggle');
  if(!button)return;
  syncLiveRankingAdminToggle();
  button.addEventListener('click',()=>{
    const enabled=!isLiveRankingEnabled();
    state.liveRankingEnabled=enabled;
    try{localStorage.setItem(LIVE_RANKING_ENABLED_KEY,String(enabled));}catch(e){}
    syncLiveRankingAdminToggle(enabled);
    saveState();
    if(typeof toast==='function')toast(`Live Standing ${enabled?'enabled':'disabled'} on Live View.`);
  });
  window.addEventListener('storage',event=>{
    if(event.key===LIVE_RANKING_ENABLED_KEY){
      state.liveRankingEnabled=event.newValue==='true';
      syncLiveRankingAdminToggle(state.liveRankingEnabled);
      publishLiveViewState();
    }
  });
}
function isLiveMatchesEnabled(){
  if(typeof state.liveMatchesEnabled==='boolean')return state.liveMatchesEnabled;
  try{return localStorage.getItem(LIVE_MATCHES_ENABLED_KEY)==='true';}catch(e){return false;}
}
function syncLiveMatchesAdminToggle(enabled=isLiveMatchesEnabled()){
  const button=$('liveMatchesAdminToggle');
  if(!button)return;
  const isEnabled=enabled!==false;
  button.classList.toggle('is-enabled',isEnabled);
  button.classList.toggle('is-disabled',!isEnabled);
  button.setAttribute('aria-pressed',String(isEnabled));
  button.setAttribute('aria-label',isEnabled?'Turn Live Matches off':'Turn Live Matches on');
  button.title=isEnabled?'Turn Live Matches off':'Turn Live Matches on';
  const label=button.querySelector('.live-ranking-admin-label');
  if(label)label.textContent=`Live Matches: ${isEnabled?'On':'Off'}`;
}
function initLiveMatchesAdminToggle(){
  const button=$('liveMatchesAdminToggle');
  if(!button)return;
  syncLiveMatchesAdminToggle();
  button.addEventListener('click',()=>{
    const enabled=!isLiveMatchesEnabled();
    state.liveMatchesEnabled=enabled;
    try{localStorage.setItem(LIVE_MATCHES_ENABLED_KEY,String(enabled));}catch(e){}
    syncLiveMatchesAdminToggle(enabled);
    saveState();
    if(typeof toast==='function')toast(`Live Matches ${enabled?'enabled':'disabled'} on Live View.`);
  });
  window.addEventListener('storage',event=>{
    if(event.key===LIVE_MATCHES_ENABLED_KEY){
      state.liveMatchesEnabled=event.newValue==='true';
      syncLiveMatchesAdminToggle(state.liveMatchesEnabled);
      publishLiveViewState();
    }
  });
}
function resetLiveViewFeatureTogglesForNewSession(){
  // Every newly created session starts with both public Live View sections disabled.
  // Continuing an existing session does not call this helper, so its saved settings remain intact.
  state.liveRankingEnabled=false;
  state.liveMatchesEnabled=false;
  try{
    localStorage.setItem(LIVE_RANKING_ENABLED_KEY,'false');
    localStorage.setItem(LIVE_MATCHES_ENABLED_KEY,'false');
  }catch(e){}
  syncLiveRankingAdminToggle(false);
  syncLiveMatchesAdminToggle(false);
}

function buildLiveViewSnapshot(){
  const roster=[...(Array.isArray(state.players)?state.players:[]),...(Array.isArray(state.left)?state.left:[])];
  const byId=new Map(roster.map(p=>[String(p.id),p]));
  const playerRef=id=>{
    const p=byId.get(String(id));
    return p?{
      id:p.id,
      name:String(p.name||'Player'),
      nickname:String(p.nickname||''),
      gender:String(p.gender||''),
      category:String(p.category||''),
      avatarId:getPlayerAvatarId(p),
      queuedAt:p.queuedAt||null,
      waitingSince:p.waitingSince||p.queuedAt||null
    }:null;
  };
  const courts=(Array.isArray(state.courts)?state.courts:[]).map(c=>{
    const ids=Array.isArray(c.players)?c.players:[];
    const slots=ids.map(id=>playerRef(id));
    // A running match keeps the format it started with; ready courts follow
    // the current event rule so the public Live View updates before start.
    const courtType=(c.playing&&c.type?c.type:state.eventRules?.type)==='Singles'?'Singles':'Doubles';
    const singlesMode=courtType==='Singles';
    return {
      id:c.id,
      name:c.waitingOnly?(String(c.name||'').trim()||`Waiting Court #${c.waitingOrder||1}`):courtDisplayName(c),
      number:Number(c.number)||null,
      waitingOnly:!!c.waitingOnly,
      playing:!!c.playing,
      type:courtType,
      start:c.playing?(c.start||null):null,
      target:Number(c.target)||Number(state.eventRules?.target)||11,
      winBy:Number(c.winBy)||Number(state.eventRules?.winBy)||1,
      players:slots,
      team1:singlesMode?[slots[0]||null]:slots.slice(0,2),
      team2:singlesMode?[slots[1]||null]:slots.slice(2,4),
      scores:Array.isArray(c.scores)?c.scores.slice(0,2).map(v=>Number(v)||0):[0,0]
    };
  });
  const recentMatches=(Array.isArray(state.logs)?state.logs:[]).slice(-12).reverse().map(l=>{
    const displayTeams=getHistoryDisplayTeams(l);
    return {
      id:l.id,
      court:String(l.court|| (l.courtNumber?`Court ${l.courtNumber}`:'Court')),
      winner:String(displayTeams.winner||l.winner||''),
      loser:String(displayTeams.loser||l.loser||''),
      score:l.recordingMode==='win-only'?'WIN / LOSS':String(l.score||''),
      endedAt:l.endedAt||null,
      duration:String(l.duration||'')
    };
  });
  const rankingStats=getRankingStats();
  const rankingPlayers=[...new Map([...state.players,...state.left].map(p=>[String(p.id),p])).values()];
  const liveRanking=rankingPlayers
    .filter(p=>(rankingStats.get(p.id)?.matches||0)>0)
    .sort((a,b)=>compareLeaderboardPlayers(a,b,rankingStats))
    .map((p,index)=>{
      const st=rankingStats.get(p.id)||{matches:0,wins:0,losses:0,winRate:0,totalSeconds:0};
      const lockedPartnerId=getLockedPartnerId(p.id);
      const lockedPartner=lockedPartnerId!=null?(byId.get(String(lockedPartnerId))||null):null;
      const lockedPartnerFullName=lockedPartner?displayPlayerName(lockedPartner):'';
      const lockedPartnerName=lockedPartner
        ? (String(lockedPartner.name||'').trim().split(/\s+/)[0]||lockedPartnerFullName)
        : '';
      return {
        position:index+1,
        id:String(p.id),
        name:String(p.name||'Player'),
        nickname:String(p.nickname||''),
        gender:String(p.gender||''),
        category:String(p.category||''),
        avatarId:getPlayerAvatarId(p),
        matches:Number(st.matches)||0,
        wins:Number(st.wins)||0,
        losses:Number(st.losses)||0,
        winRate:Number(st.winRate)||0,
        totalSeconds:Number(st.totalSeconds)||0,
        playing:isPlayerPlaying(p),
        lockedIn:lockedPartnerId!=null,
        lockedPartnerName,
        lockedPartnerFullName
      };
    });
  return {
    sessionName:String(state.sessionName||'Pickle Point Match'),
    sessionId:state.sessionId||null,
    active:!!state.sessionActive,
    recordScores:!!state.recordScores,
    liveRankingEnabled:state.liveRankingEnabled!==false,
    liveMatchesEnabled:state.liveMatchesEnabled!==false,
    updatedAt:new Date().toISOString(),
    playerCount:roster.length,
    queue:(Array.isArray(state.queue)?state.queue:[]).map(id=>{
      const queuedPlayer=playerRef(id);
      if(!queuedPlayer)return null;
      const lockedPair=(Array.isArray(state.lockedPartners)?state.lockedPartners:[])
        .find(pair=>Array.isArray(pair)&&pair.map(Number).includes(Number(id)));
      const partnerId=lockedPair?.find(partnerId=>Number(partnerId)!==Number(id));
      const partner=partnerId!=null?byId.get(String(partnerId)):null;
      const partnerFirstName=String(partner?.name||'').trim().split(/\s+/)[0]||'';
      return {...queuedPlayer,lockedPartnerName:partnerFirstName};
    }).filter(Boolean),
    courts,
    activeCourtCount:courts.filter(c=>!c.waitingOnly&&c.playing).length,
    readyCourtCount:courts.filter(c=>!c.waitingOnly&&!c.playing).length,
    courtCount:courts.filter(c=>!c.waitingOnly).length,
    waitingCourtCount:courts.filter(c=>c.waitingOnly).length,
    matchCount:Array.isArray(state.logs)?state.logs.length:0,
    ranking:liveRanking,
    eventRules:{target:Number(state.eventRules?.target)||11,winBy:Number(state.eventRules?.winBy)||1,type:String(state.eventRules?.type||'Doubles')},
    recentMatches
  };
}
function flushLiveViewState(){
  if(!sharedSyncReady)return;
  if(liveViewPublishInFlight||!liveViewPendingSnapshot||(location.protocol!=='http:'&&location.protocol!=='https:'))return;
  const snapshot=liveViewPendingSnapshot;
  liveViewPendingSnapshot=null;
  const keepalive=liveViewPendingKeepalive;
  liveViewPendingKeepalive=false;
  liveViewPublishInFlight=true;
  const controller=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),30000);
  fetch(queueScopedApiUrl('/api/live-state'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(snapshot),keepalive:!!keepalive,cache:'no-store',signal:controller.signal})
    .then(response=>{if(!response.ok)throw new Error(`Live state publish failed (${response.status})`);liveViewPublishRetryDelay=3000;})
    .catch(()=>{
      // Keep only a fresh snapshot for the retry so an older request can never
      // replace newer queue/court state after a temporary connection failure.
      liveViewPendingSnapshot=buildLiveViewSnapshot();
      if(liveViewPublishRetryTimer===null){
        const delay=liveViewPublishRetryDelay;
        liveViewPublishRetryDelay=Math.min(30000,Math.round(liveViewPublishRetryDelay*1.7));
        liveViewPublishRetryTimer=window.setTimeout(()=>{
          liveViewPublishRetryTimer=null;
          flushLiveViewState();
        },delay);
      }
    })
    .finally(()=>{
      window.clearTimeout(timeout);
      liveViewPublishInFlight=false;
      if(liveViewPendingSnapshot&&liveViewPublishRetryTimer===null)flushLiveViewState();
    });
}
function publishLiveViewState(keepalive=false){
  const snapshot=buildLiveViewSnapshot();
  try{localStorage.setItem(LIVE_VIEW_STORAGE_KEY,JSON.stringify(snapshot));}catch(e){}
  try{liveViewBroadcastChannel?.postMessage(snapshot);}catch(e){}
  // Publish in sequence and retry transient failures. Only the latest pending
  // snapshot is retained, preventing overlapping requests from reverting state.
  if(location.protocol==='http:'||location.protocol==='https:'){
    liveViewPendingSnapshot=snapshot;
    liveViewPendingKeepalive=liveViewPendingKeepalive||!!keepalive;
    flushLiveViewState();
  }
  return snapshot;
}
function getLiveViewUrl(){
  const slug=String(window.PPM_ORGANIZER_SLUG||'').trim();
  const url=slug?new URL(`/${encodeURIComponent(slug)}/live`,window.location.origin):new URL('/live',window.location.origin);
  if(!slug&&window.PPM_ORGANIZER_ID)url.searchParams.set('organizer',window.PPM_ORGANIZER_ID);
  const sessionId=String(state.sessionId||QUEUE_SESSION_ID||'').trim();
  if(sessionId)url.searchParams.set('session',sessionId);
  return url;
}
function hasActiveOrganizerSession(){
  return state.sessionActive===true&&!!String(state.sessionId||'').trim()&&!state.sessionEndedAt;
}
function openLiveView(){
  const url=getLiveViewUrl();
  window.open(url.href,'_blank','noopener');
}
// Prepare the organizer mark for QR overlays: keep existing alpha, remove a
// plain edge-connected background of any color, and always export a PNG.
async function makeQrOrganizerLogoTransparentPng(source){
  const raw=String(source||'').trim();
  if(!/^data:image\/(?:png|jpeg|webp);base64,/i.test(raw))return raw;
  try{
    const image=await new Promise((resolve,reject)=>{
      const element=new Image();
      element.onload=()=>resolve(element);
      element.onerror=()=>reject(new Error('Organizer logo could not be decoded.'));
      element.src=raw;
    });
    if(!image.naturalWidth||!image.naturalHeight)return raw;
    const maxSide=512;
    const scale=Math.min(1,maxSide/Math.max(image.naturalWidth,image.naturalHeight));
    const width=Math.max(1,Math.round(image.naturalWidth*scale));
    const height=Math.max(1,Math.round(image.naturalHeight*scale));
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    if(!context)return raw;
    context.clearRect(0,0,width,height);
    context.drawImage(image,0,0,width,height);
    const imageData=context.getImageData(0,0,width,height);
    const pixels=imageData.data;
    const pixelCount=width*height;
    const edgeSamples=[];
    const stride=Math.max(1,Math.floor(Math.min(width,height)/350));
    for(let x=0;x<width;x+=stride)edgeSamples.push(x,x+(height-1)*width);
    for(let y=0;y<height;y+=stride)edgeSamples.push(y*width,y*width+width-1);
    let transparentEdges=0;
    const buckets=new Map();
    for(const index of edgeSamples){
      const offset=index*4;
      if(pixels[offset+3]<24){transparentEdges++;continue;}
      const r=pixels[offset],g=pixels[offset+1],b=pixels[offset+2];
      const key=((r>>5)<<6)|((g>>5)<<3)|(b>>5);
      let entry=buckets.get(key);
      if(!entry){entry={count:0,r:0,g:0,b:0};buckets.set(key,entry);}
      entry.count++;entry.r+=r;entry.g+=g;entry.b+=b;
    }
    // Existing transparent PNG/WebP logos remain untouched apart from PNG export.
    if(transparentEdges<=edgeSamples.length*.3){
      let dominant=null;
      for(const entry of buckets.values())if(!dominant||entry.count>dominant.count)dominant=entry;
      const validEdgeCount=Math.max(1,edgeSamples.length-transparentEdges);
      if(dominant&&dominant.count/validEdgeCount>=.13){
        const background={r:dominant.r/dominant.count,g:dominant.g/dominant.count,b:dominant.b/dominant.count};
        let spread=0;
        for(const index of edgeSamples){
          const offset=index*4;if(pixels[offset+3]<24)continue;
          const distance=Math.hypot(pixels[offset]-background.r,pixels[offset+1]-background.g,pixels[offset+2]-background.b);
          if(distance<=55)spread+=distance;
        }
        const averageSpread=spread/Math.max(1,dominant.count);
        const tolerance=Math.max(38,Math.min(72,38+averageSpread*1.25));
        const visited=new Uint8Array(pixelCount);
        const queue=new Int32Array(pixelCount);
        let head=0,tail=0;
        const visit=index=>{
          if(index<0||index>=pixelCount||visited[index])return;
          visited[index]=1;
          const offset=index*4;
          if(pixels[offset+3]<12){queue[tail++]=index;return;}
          const distance=Math.hypot(pixels[offset]-background.r,pixels[offset+1]-background.g,pixels[offset+2]-background.b);
          if(distance<=tolerance)queue[tail++]=index;
        };
        for(let x=0;x<width;x++){visit(x);visit((height-1)*width+x);}
        for(let y=0;y<height;y++){visit(y*width);visit(y*width+width-1);}
        while(head<tail){
          const index=queue[head++],x=index%width;
          if(x>0)visit(index-1);
          if(x<width-1)visit(index+1);
          if(index>=width)visit(index-width);
          if(index<pixelCount-width)visit(index+width);
        }
        if(tail/pixelCount>=.008){
          for(let i=0;i<pixelCount;i++){
            if(!visited[i])continue;
            const offset=i*4;
            if(pixels[offset+3]<12){pixels[offset+3]=0;continue;}
            const distance=Math.hypot(pixels[offset]-background.r,pixels[offset+1]-background.g,pixels[offset+2]-background.b);
            const t=Math.max(0,Math.min(1,(distance-tolerance*.32)/(tolerance*.68)));
            const feather=t*t*(3-2*t);
            pixels[offset+3]=Math.round(pixels[offset+3]*feather);
          }
          context.putImageData(imageData,0,0);
        }
      }
    }
    return canvas.toDataURL('image/png');
  }catch(_){
    // A failed conversion must never block QR generation; use the source image.
    return raw;
  }
}

function syncLiveViewOrganizerQrLogo(forceRefresh=false){
  const logo=$('liveViewOrganizerQrLogo');
  if(!logo)return;
  const organizerId=String(window.PPM_ORGANIZER_ID||'').trim();
  if(!organizerId){
    logo.src='pickleball-p-emblem.png';
    logo.dataset.organizerLogoReady='true';
    return;
  }
  if(!forceRefresh&&logo.dataset.organizerLogoId===organizerId&&['loading','true'].includes(logo.dataset.organizerLogoReady||''))return;
  logo.dataset.organizerLogoId=organizerId;
  logo.dataset.organizerLogoReady='loading';
  fetch(`/api/live-state?organizer=${encodeURIComponent(organizerId)}`,{cache:'no-store',credentials:'same-origin'})
    .then(response=>response.ok?response.json():null)
    .then(async data=>{
      if(logo.dataset.organizerLogoId!==organizerId)return;
      const organizerLogo=typeof data?.organizerLogo==='string'?data.organizerLogo.trim():'';
      const displayLogo=organizerLogo?await makeQrOrganizerLogoTransparentPng(organizerLogo):'pickleball-p-emblem.png';
      if(logo.dataset.organizerLogoId!==organizerId)return;
      logo.onerror=null;
      logo.src=displayLogo||'pickleball-p-emblem.png';
      logo.dataset.hasCustomOrganizerLogo=organizerLogo?'true':'false';
      logo.onerror=()=>{
        logo.onerror=null;
        logo.src='pickleball-p-emblem.png';
        logo.dataset.hasCustomOrganizerLogo='false';
      };
      logo.dataset.organizerLogoReady='true';
    })
    .catch(()=>{
      if(logo.dataset.organizerLogoId!==organizerId)return;
      logo.src='pickleball-p-emblem.png';
      logo.dataset.hasCustomOrganizerLogo='false';
      logo.dataset.organizerLogoReady='true';
    });
}
function syncEventOrganizerBadgeLogo(forceRefresh=false){
  const logo=$('eventOrganizerLogo');
  if(!logo)return;
  const organizerId=String(window.PPM_ORGANIZER_ID||'').trim();
  if(!organizerId){
    logo.hidden=true;
    logo.removeAttribute('src');
    logo.dataset.organizerLogoId='';
    logo.dataset.organizerLogoReady='true';
    return;
  }
  if(!forceRefresh&&logo.dataset.organizerLogoId===organizerId&&['loading','true'].includes(logo.dataset.organizerLogoReady||''))return;
  logo.dataset.organizerLogoId=organizerId;
  logo.dataset.organizerLogoReady='loading';
  logo.hidden=true;
  fetch(`/api/live-state?organizer=${encodeURIComponent(organizerId)}`,{cache:'no-store',credentials:'same-origin'})
    .then(response=>response.ok?response.json():null)
    .then(data=>{
      if(logo.dataset.organizerLogoId!==organizerId)return;
      const organizerLogo=typeof data?.organizerLogo==='string'?data.organizerLogo.trim():'';
      logo.onerror=null;
      if(organizerLogo){
        logo.src=organizerLogo;
        logo.hidden=false;
        logo.onerror=()=>{
          logo.onerror=null;
          logo.hidden=true;
          logo.removeAttribute('src');
        };
      }else{
        logo.hidden=true;
        logo.removeAttribute('src');
      }
      logo.dataset.organizerLogoReady='true';
    })
    .catch(()=>{
      if(logo.dataset.organizerLogoId!==organizerId)return;
      logo.hidden=true;
      logo.removeAttribute('src');
      logo.dataset.organizerLogoReady='true';
    });
}
function syncLiveViewQrNetworkState(forceQrRefresh=false){
  const modal=$('liveViewQrModal');
  const wrap=$('liveViewQrImageWrap');
  const image=$('liveViewQrImage');
  const unavailable=$('liveViewQrUnavailable');
  const loader=$('liveViewQrOfflineLoader');
  const statusTitle=$('liveViewQrStatusTitle');
  const statusNote=$('liveViewQrStatusNote');
  if(!modal||!wrap||!image||!unavailable||!loader)return;
  syncLiveViewOrganizerQrLogo();

  // Bind image events once so the QR becomes visible as soon as it loads,
  // and use a second QR endpoint automatically if the primary one fails.
  if(!image.dataset.qrNetworkEventsBound){
    image.dataset.qrNetworkEventsBound='true';
    image.addEventListener('load',()=>{
      if(navigator.onLine===false)return;
      image.hidden=false;
      loader.hidden=true;
      unavailable.hidden=true;
      const organizerLogo=$('liveViewOrganizerQrLogo');
      if(organizerLogo)organizerLogo.hidden=false;
    });
    image.addEventListener('error',()=>{
      const organizerLogo=$('liveViewOrganizerQrLogo');
      if(organizerLogo)organizerLogo.hidden=true;
      if(navigator.onLine===false){syncLiveViewQrNetworkState();return;}
      const target=image.dataset.qrTarget;
      if(target&&image.dataset.qrFallbackAttempted!=='true'){
        image.dataset.qrFallbackAttempted='true';
        image.src='https://quickchart.io/qr?size=280&margin=8&text='+encodeURIComponent(target);
        return;
      }
      image.hidden=true;
      loader.hidden=true;
      unavailable.textContent='QR preview could not load. It will retry automatically when the connection is restored.';
      unavailable.hidden=false;
    });
  }

  const isOnline=navigator.onLine!==false;
  wrap.classList.toggle('is-offline',!isOnline);
  if(!isOnline){
    image.hidden=true;
    const organizerLogo=$('liveViewOrganizerQrLogo');
    if(organizerLogo)organizerLogo.hidden=true;
    image.removeAttribute('src');
    delete image.dataset.qrTarget;
    image.dataset.qrFallbackAttempted='false';
    loader.hidden=false;
    unavailable.hidden=true;
    if(statusTitle)statusTitle.textContent='Offline mode';
    if(statusNote)statusNote.textContent='You are offline, so the QR preview is paused. Reconnect to restore QR sharing.';
    return;
  }

  loader.hidden=true;
  const url=getLiveViewUrl();
  const isHttp=['http:','https:'].includes(url.protocol);
  image.hidden=!isHttp;
  unavailable.hidden=isHttp;
  if(!isHttp){
    const organizerLogo=$('liveViewOrganizerQrLogo');
    if(organizerLogo)organizerLogo.hidden=true;
    image.removeAttribute('src');
    delete image.dataset.qrTarget;
    if(statusTitle)statusTitle.textContent=hasActiveOrganizerSession()?'Local / private link':'No active session';
    if(statusNote)statusNote.textContent=hasActiveOrganizerSession()
      ?'Open Pickle Point Match through a web server to generate a scannable QR code.'
      :'The organizer has ended the live session. The shared Live View will show no active session until a new session starts.';
    return;
  }

  // Prepare the QR as soon as the app detects an online connection, even
  // while this modal is closed, so opening it can show the QR immediately.
  const target=url.href;
  const imageFailed=image.complete&&image.naturalWidth===0;
  const needsRefresh=forceQrRefresh===true||image.dataset.qrTarget!==target||!image.getAttribute('src')||imageFailed;
  if(needsRefresh){
    const organizerLogo=$('liveViewOrganizerQrLogo');
    if(organizerLogo)organizerLogo.hidden=true;
    image.dataset.qrTarget=target;
    image.dataset.qrFallbackAttempted='false';
    image.src='https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data='+encodeURIComponent(target);
  }

  const host=url.hostname;
  const privateIpv4=/^(10\.|192\.168\.|127\.|169\.254\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(host);
  const localHost=host==='localhost'||host==='0.0.0.0'||host==='::1'||privateIpv4;
  const publicReady=url.protocol==='https:'&&!localHost;
  if(statusTitle)statusTitle.textContent=publicReady?'Public link ready':'Local / private link';
  if(statusNote)statusNote.textContent=publicReady
    ?'Anyone with this link can watch the live queue from a phone or browser.'
    :'This link is limited to this computer or local network. For access from anywhere, host the app on a public HTTPS address.';
  if(!hasActiveOrganizerSession()){
    if(statusTitle)statusTitle.textContent='No active session';
    if(statusNote)statusNote.textContent='The organizer has ended the live session. The shared Live View will show no active session until a new session starts.';
  }
}
function openLiveViewQrModal(){
  const modal=$('liveViewQrModal');
  const url=getLiveViewUrl();
  const urlField=$('liveViewQrUrl');
  if(!modal||!urlField)return;
  urlField.value=url.href;
  modal.classList.remove('hidden');
  syncLiveViewQrNetworkState();
}
window.addEventListener('online',()=>syncLiveViewQrNetworkState(true));
window.addEventListener('offline',()=>syncLiveViewQrNetworkState());
window.addEventListener('focus',()=>syncLiveViewQrNetworkState());
// Preload the Live View QR while online; its centered logo comes from the current organizer profile.
syncLiveViewQrNetworkState();
function closeLiveViewQrModal(){ $('liveViewQrModal')?.classList.add('hidden'); }
async function copyLiveViewQrLink(){
  const field=$('liveViewQrUrl');if(!field)return;
  try{await navigator.clipboard.writeText(field.value);toast('Live View link copied.');}
  catch(e){field.focus();field.select();let copied=false;try{copied=document.execCommand('copy');}catch(err){}toast(copied?'Live View link copied.':'Select and copy the Live View link.');}
}
function getRegistrationPageUrl(){const slug=String(window.PPM_ORGANIZER_SLUG||'').trim();const url=new URL(slug?`/${encodeURIComponent(slug)}/registration`:'/registration',window.location.origin);if(!slug&&window.PPM_ORGANIZER_ID)url.searchParams.set('organizer',window.PPM_ORGANIZER_ID);if(state.sessionId)url.searchParams.set('session',String(state.sessionId));url.searchParams.set('dupr',isCurrentSessionDupr()?'1':'0');return url;}
function syncRegistrationQrOrganizerLogo(forceRefresh=false){
  const logo=$('registrationQrBrandLogo');
  if(!logo)return;
  const organizerId=String(window.PPM_ORGANIZER_ID||'').trim();
  if(!organizerId){
    logo.onerror=null;
    logo.src='pickleball-p-emblem.png';
    logo.dataset.organizerLogoReady='true';
    logo.dataset.hasCustomOrganizerLogo='false';
    return;
  }
  if(!forceRefresh&&logo.dataset.organizerLogoId===organizerId&&['loading','true'].includes(logo.dataset.organizerLogoReady||''))return;
  logo.dataset.organizerLogoId=organizerId;
  logo.dataset.organizerLogoReady='loading';
  logo.hidden=true;
  fetch(`/api/live-state?organizer=${encodeURIComponent(organizerId)}`,{cache:'no-store',credentials:'same-origin'})
    .then(response=>response.ok?response.json():null)
    .then(async data=>{
      if(logo.dataset.organizerLogoId!==organizerId)return;
      const organizerLogo=typeof data?.organizerLogo==='string'?data.organizerLogo.trim():'';
      const displayLogo=organizerLogo?await makeQrOrganizerLogoTransparentPng(organizerLogo):'pickleball-p-emblem.png';
      if(logo.dataset.organizerLogoId!==organizerId)return;
      logo.onerror=null;
      logo.src=displayLogo||'pickleball-p-emblem.png';
      logo.dataset.hasCustomOrganizerLogo=organizerLogo?'true':'false';
      logo.onerror=()=>{
        logo.onerror=null;
        logo.src='pickleball-p-emblem.png';
        logo.dataset.hasCustomOrganizerLogo='false';
        logo.dataset.organizerLogoReady='true';
        const qr=$('registrationQrImage');
        logo.hidden=!(navigator.onLine!==false&&qr&&qr.complete&&qr.naturalWidth>0);
      };
      logo.dataset.organizerLogoReady='true';
      const qr=$('registrationQrImage');
      logo.hidden=!(navigator.onLine!==false&&qr&&qr.complete&&qr.naturalWidth>0);
    })
    .catch(()=>{
      if(logo.dataset.organizerLogoId!==organizerId)return;
      logo.onerror=null;
      logo.src='pickleball-p-emblem.png';
      logo.dataset.hasCustomOrganizerLogo='false';
      logo.dataset.organizerLogoReady='true';
      const qr=$('registrationQrImage');
      logo.hidden=!(navigator.onLine!==false&&qr&&qr.complete&&qr.naturalWidth>0);
    });
}
function syncRegistrationQrNetworkState(){
  const modal=$('registrationQrModal'),wrap=$('registrationQrImageWrap'),image=$('registrationQrImage'),unavailable=$('registrationQrUnavailable'),loader=$('registrationQrLoader'),title=$('registrationQrStatusTitle'),note=$('registrationQrStatusNote'),brandLogo=$('registrationQrBrandLogo');
  if(!modal||!wrap||!image||!unavailable||!loader)return;
  syncRegistrationQrOrganizerLogo();
  if(!image.dataset.brandLogoEventsBound){
    image.dataset.brandLogoEventsBound='true';
    image.addEventListener('load',()=>{
      if(navigator.onLine!==false&&brandLogo&&brandLogo.dataset.organizerLogoReady==='true')brandLogo.hidden=false;
    });
    image.addEventListener('error',()=>{if(brandLogo)brandLogo.hidden=true;});
  }
  const url=getRegistrationPageUrl();
  const online=navigator.onLine!==false;
  const activeSession=hasActiveOrganizerSession();
  const urlField=$('registrationQrUrl');
  const copyButton=$('registrationQrCopyBtn');
  const openButton=$('registrationQrOpenPageBtn');
  if(urlField)urlField.value=url.href;
  if(copyButton)copyButton.disabled=!activeSession;
  if(openButton)openButton.disabled=!activeSession;
  wrap.classList.toggle('is-offline',!online);
  if(!activeSession){
    image.hidden=true;
    if(brandLogo)brandLogo.hidden=true;
    image.removeAttribute('src');
    delete image.dataset.qrTarget;
    image.dataset.qrFallbackAttempted='false';
    loader.hidden=true;
    unavailable.textContent='No active live session. Registration is closed until the organizer starts a new session.';
    unavailable.hidden=false;
    if(title)title.textContent='No active session';
    if(note)note.textContent='The registration QR code will become available automatically when a new live session starts.';
    return;
  }
  if(!online){image.hidden=true;if(brandLogo)brandLogo.hidden=true;image.removeAttribute('src');delete image.dataset.qrTarget;image.dataset.qrFallbackAttempted='false';loader.hidden=false;unavailable.hidden=true;if(title)title.textContent='Offline mode';if(note)note.textContent='Reconnect to generate the registration QR code.';return;}
  loader.hidden=true;
  if(!['http:','https:'].includes(url.protocol)){image.hidden=true;if(brandLogo)brandLogo.hidden=true;image.removeAttribute('src');delete image.dataset.qrTarget;unavailable.textContent='Open Pickle Point Match through a web server to generate a QR code for phones.';unavailable.hidden=false;if(title)title.textContent='Web server required';if(note)note.textContent='The phone needs an HTTP or HTTPS registration link.';return;}
  const target=url.href;
  image.hidden=false;unavailable.hidden=true;
  if(image.dataset.qrTarget!==target){if(brandLogo)brandLogo.hidden=true;image.dataset.qrTarget=target;image.dataset.qrFallbackAttempted='false';image.onerror=()=>{if(image.dataset.qrFallbackAttempted!=='true'){image.dataset.qrFallbackAttempted='true';image.src='https://quickchart.io/qr?size=280&margin=8&text='+encodeURIComponent(target);return;}image.hidden=true;delete image.dataset.qrTarget;unavailable.textContent='QR preview could not load. Use the registration link below instead.';unavailable.hidden=false;};image.src='https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data='+encodeURIComponent(target);}
  const host=url.hostname;const localHost=host==='localhost'||host==='127.0.0.1'||host==='0.0.0.0'||host==='::1'||/^10\./.test(host)||/^192\.168\./.test(host)||/^172\.(1[6-9]|2[0-9]|3[01])\./.test(host);
  if(title)title.textContent= url.protocol==='https:'&&!localHost?'Registration link ready':'Local / private link';
  if(note)note.textContent=localHost?'Scan from a phone connected to the same Wi-Fi network, and use the computer’s reachable LAN address if this link contains localhost.':'Players can complete their details to save a profile to Registered Player Cloud. Check them in to the waiting queue from the cloud list when ready.';
}
function openRegistrationQrModal(){
  const modal=$('registrationQrModal'),field=$('registrationQrUrl');if(!modal||!field)return;
  field.value=getRegistrationPageUrl().href;modal.classList.remove('hidden');syncRegistrationQrNetworkState();
}
function closeRegistrationQrModal(){$('registrationQrModal')?.classList.add('hidden');}
async function copyRegistrationQrLink(){
  const field=$('registrationQrUrl');if(!field)return;
  if(!hasActiveOrganizerSession()){toast('No active live session. Registration is closed.');return;}
  try{await navigator.clipboard.writeText(field.value);toast('Registration link copied.');}
  catch(e){field.focus();field.select();let copied=false;try{copied=document.execCommand('copy');}catch(err){}toast(copied?'Registration link copied.':'Select and copy the registration link.');}
}
function openRegistrationPage(){if(!hasActiveOrganizerSession()){toast('No active live session. Registration is closed.');return;}window.open(getRegistrationPageUrl().href,'_blank','noopener');}
function syncOrganizerQrSessionStatus(){
  syncLiveViewQrNetworkState();
  syncRegistrationQrNetworkState();
}
window.addEventListener('online',()=>{if($('registrationQrModal')&&!$('registrationQrModal').classList.contains('hidden'))syncRegistrationQrNetworkState();});
window.addEventListener('offline',()=>{if($('registrationQrModal')&&!$('registrationQrModal').classList.contains('hidden'))syncRegistrationQrNetworkState();});

function syncQueueNoDuprIdNote(){
  if(!IS_QUEUEING_PAGE)return;
  const note=$('queueNoDuprIdNote');
  if(!note)return;
  const duprNoteEnabled=isCurrentSessionDupr()&&state.duprLabelsEnabled!==false;
  // The original selected-court guidance keeps its normal blue text color;
  // only the live missing-DUPR count uses the amber warning color.
  note.classList.toggle('is-dupr-count',duprNoteEnabled);
  // When DUPR labels are off, restore the original selected-court guidance in
  // this same note slot instead of leaving the panel blank.
  if(!duprNoteEnabled){
    note.hidden=false;
    const selectedCourt=state.selectedCourt?court(state.selectedCourt):null;
    const label=selectedCourt
      ? `${courtDisplayName(selectedCourt)} SELECTED — use an empty court slot to add players.`
      : 'Select an empty court slot to choose a player.';
    if(note.textContent!==label)note.textContent=label;
    return;
  }

  note.hidden=false;
  loadCloudRecords();
  const activePlayersById=new Map((Array.isArray(state.players)?state.players:[]).map(item=>[String(item.id),item]));
  const activeIds=new Set([
    ...(Array.isArray(state.queue)?state.queue:[]),
    ...(Array.isArray(state.courts)?state.courts.flatMap(item=>Array.isArray(item.players)?item.players:[]):[])
  ].map(id=>String(id)).filter(Boolean));
  let missingCount=0;
  activeIds.forEach(id=>{
    const activePlayer=activePlayersById.get(id);
    if(activePlayer&&!getPlayerDuprId(activePlayer))missingCount+=1;
  });
  const playerLabel=missingCount===1?'Player':'Players';
  const label=`${missingCount} ${playerLabel} no DUPR ID on Queue`;
  if(note.textContent!==label)note.textContent=label;
}

function syncQueueDuprLabelsToggle(){
  const toggle=$('queueDuprLabelsToggle');
  if(!toggle)return;
  const duprSession=isCurrentSessionDupr();
  // DUPR labels are unavailable in a non-DUPR session. A DUPR session starts
  // with them enabled; organizers may still hide them during that session.
  if(!duprSession)state.duprLabelsEnabled=false;
  // The DUPR label preference is relevant only during a DUPR session.
  // Keep the separator before the toggle so Win By and Matching Mode remain
  // separated in non-DUPR sessions (for example: “Win by 1 • FPD”).
  // Hide only the separator after the toggle together with the toggle itself.
  toggle.hidden=!duprSession;
  const separatorAfterToggle=toggle.nextElementSibling;
  if(separatorAfterToggle?.classList.contains('event-stat-sep')){
    separatorAfterToggle.hidden=!duprSession;
  }
  const enabled=duprSession&&state.duprLabelsEnabled!==false;
  // Keep the court/queue DOM intact when this display-only preference changes.
  // Hiding labels through one body class avoids rebuilding Ready and Up Next courts.
  document.body.classList.toggle('dupr-labels-hidden',!enabled);
  toggle.textContent=enabled?'Dupr on':'Dupr off';
  toggle.classList.toggle('is-off',!enabled);
  toggle.title=duprSession
    ? (enabled?'DUPR session — click to hide labels':'DUPR session — click to show labels')
    : 'Non-DUPR session — DUPR labels are off';
  toggle.setAttribute('aria-pressed',String(enabled));
  toggle.setAttribute('aria-label',toggle.title);
  toggle.disabled=!duprSession;
  toggle.setAttribute('aria-disabled',String(!duprSession));
  syncQueueNoDuprIdNote();
}

function saveState(){
  const snapshot=getSharedAppStateSnapshot();
  const savedAt=Date.now();
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify(snapshot));
    localStorage.setItem(LOCAL_STATE_SAVED_AT_KEY,String(savedAt));
    if(isHttpApp())localStorage.setItem(LOCAL_STATE_PENDING_SYNC_KEY,String(savedAt));
    else localStorage.removeItem(LOCAL_STATE_PENDING_SYNC_KEY);
  }catch(e){console.warn('PickleQ save failed',e);}
  queueSharedAppStateSync(snapshot);
  publishLiveViewState();
  syncOrganizerQrSessionStatus();
}

function loadState(){
  try{
    // Read the newest valid save first. A corrupt/newer save must not block recovery
    // from an older valid save.
    let data=null;
    for(const key of [STORAGE_KEY,...LEGACY_STORAGE_KEYS]){
      try{
        const raw=localStorage.getItem(key);
        if(!raw)continue;
        const parsed=JSON.parse(raw);
        if(parsed && typeof parsed==='object'){
          data=parsed;
          break;
        }
      }catch(err){
        console.warn(`PickleQ ignored invalid saved state: ${key}`,err);
      }
    }
    if(!data)return;
    state.players=Array.isArray(data.players)?data.players:[];
    state.left=Array.isArray(data.left)?data.left:[];
    state.queue=Array.isArray(data.queue)?data.queue:[];
    state.lockedPartners=Array.isArray(data.lockedPartners)?data.lockedPartners.filter(pair=>Array.isArray(pair)&&pair.length===2):[];
    state.courts=Array.isArray(data.courts)?data.courts:[];
    state.logs=Array.isArray(data.logs)?data.logs:[];
    state.sessionMetrics={cloudCheckins:Number(data.sessionMetrics?.cloudCheckins)||0,newRegistered:Number(data.sessionMetrics?.newRegistered)||0};
    state.sessionActive=typeof data.sessionActive==='boolean'?data.sessionActive:(state.players.length>0||state.left.length>0||state.queue.length>0||state.courts.length>0||state.logs.length>0);
    state.sessionId=QUEUE_SESSION_ID||(typeof data.sessionId==='string'&&data.sessionId.trim()?data.sessionId.trim():null);
    state.sessionEndedAt=typeof data.sessionEndedAt==='string'&&data.sessionEndedAt?data.sessionEndedAt:null;
    state.sessionName=String(data.sessionName||'Open Play — Oct 6, 2026');
    state.duprMatch=!!data.duprMatch;
    state.duprLocation=String(data.duprLocation||'').trim();
    state.duprLocationCoordinates=normalizeSavedPhilippinesCoordinates(data.duprLocationCoordinates || data.locationCoordinates);
    state.duprLabelsEnabled=isCurrentSessionDupr();
    state.recordScores=typeof data.recordScores==='boolean'?data.recordScores:false;
    state.liveRankingEnabled=typeof data.liveRankingEnabled==='boolean'?data.liveRankingEnabled:isLiveRankingEnabled();
    state.liveMatchesEnabled=typeof data.liveMatchesEnabled==='boolean'?data.liveMatchesEnabled:isLiveMatchesEnabled();
    state.autoPromoteWaitingCourts=typeof data.autoPromoteWaitingCourts==='boolean'?data.autoPromoteWaitingCourts:true;
    try{localStorage.setItem(LIVE_RANKING_ENABLED_KEY,String(state.liveRankingEnabled));localStorage.setItem(LIVE_MATCHES_ENABLED_KEY,String(state.liveMatchesEnabled));}catch(e){}
    state.matchingMode=['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(data.matchingMode)?data.matchingMode:'balanced';
    state.tournamentResults=data.tournamentResults&&typeof data.tournamentResults==='object'&&Array.isArray(data.tournamentResults.placements)?{sessionId:String(data.tournamentResults.sessionId||data.sessionId||''),finalized:data.tournamentResults.finalized===true,source:String(data.tournamentResults.source||(data.tournamentResults.finalized===true?'manual':'auto-match-results')),updatedAt:String(data.tournamentResults.updatedAt||''),placements:data.tournamentResults.placements.slice(0,3).map((placement,index)=>({place:Number(placement?.place)||index+1,teamIds:Array.isArray(placement?.teamIds)?placement.teamIds.slice(0,2).map(String):[],teamNames:Array.isArray(placement?.teamNames)?placement.teamNames.slice(0,2).map(name=>String(name||'')):[]})).filter(placement=>placement.teamIds.length===2&&placement.teamNames.length===2)}:null;
    state.winnersLosersNextGroup=data.winnersLosersNextGroup==='losers'?'losers':'winners';
    state.nextPlayer=Number(data.nextPlayer)||((state.players.reduce((m,p)=>Math.max(m,Number(p.id)||0),0))+1);
    state.nextCourt=Number(data.nextCourt)||((state.courts.reduce((m,c)=>Math.max(m,Number(c.number)||0),0))+1);
    state.nextWaitingCourt=Number(data.nextWaitingCourt)||1;
    state.nextLog=Number(data.nextLog)||((state.logs.reduce((m,l)=>Math.max(m,Number(l.id)||0),0))+1);
    const loadedTarget=Number(data.eventRules?.target); state.eventRules={target:[11,15,21].includes(loadedTarget)?loadedTarget:(loadedTarget===22?21:11),winBy:[1,2,3].includes(Number(data.eventRules?.winBy))?Number(data.eventRules.winBy):1,type:data.eventRules?.type==='Singles'?'Singles':'Doubles'};
    const normalizeLoadedPlayerCheckIn=p=>{
      const savedCheckIn=normalizedPlayerCheckInValue(p);
      if(savedCheckIn!==null){p.queuedAt=savedCheckIn;p.checkInTimestamp=p.checkInTimestamp||savedCheckIn;}
      else {p.queuedAt=Date.now();p.checkInTimestamp=p.queuedAt;}
      p.waitingSince=toTimestamp(p.waitingSince)||p.queuedAt;
    };
    state.players.forEach(p=>{ p.gender=(String(p.gender||'').toLowerCase()==='female'?'Female':(String(p.gender||'').toLowerCase()==='male'?'Male':'')); p.wins=Number(p.wins)||0; p.category=cloudCategoryCode(p.category)||''; normalizeLoadedPlayerCheckIn(p); p.nickname=p.nickname||''; });
    state.left.forEach(p=>{ p.gender=(String(p.gender||'').toLowerCase()==='female'?'Female':(String(p.gender||'').toLowerCase()==='male'?'Male':'')); p.wins=Number(p.wins)||0; p.category=cloudCategoryCode(p.category)||''; normalizeLoadedPlayerCheckIn(p); p.nickname=p.nickname||''; });
    state.logs.forEach(l=>{ l.recordingMode=l.recordingMode==='win-only'?'win-only':'score'; if(l.recordingMode==='win-only')l.score=null;else l.score=l.score||'0-0'; l.team1Ids=Array.isArray(l.team1Ids)?l.team1Ids:[]; l.team2Ids=Array.isArray(l.team2Ids)?l.team2Ids:[]; l.team1Names=Array.isArray(l.team1Names)?l.team1Names:[]; l.team2Names=Array.isArray(l.team2Names)?l.team2Names:[]; l.duration=l.duration||'--'; l.startedAt=l.startedAt||null; l.endedAt=l.endedAt||null; l.target=Number(l.target)||11; l.type=l.type||'Doubles'; });
    state.selectedCourt=null;
    state.pendingLeftDelete=null;
    state.pendingRemoveCourt=null;
    state.courts.forEach(c=>{
      c.players=Array.isArray(c.players)?c.players:[];
      c.scores=Array.isArray(c.scores)&&c.scores.length===2?c.scores:[0,0];
      // The event rule is the single source of truth for court mode.
      // Older saved states may have a stale court target (for example 15)
      // while the event-rule button is set to Race to 11.
      const selectedTarget=Number(state.eventRules?.target);
      const selectedWinBy=Number(state.eventRules?.winBy);
      c.target=[11,15,21].includes(selectedTarget)?selectedTarget:(Number(c.target)||11);
      c.winBy=[1,2,3].includes(selectedWinBy)?selectedWinBy:(Number(c.winBy)||1);
      c.playing=!!c.playing; c.waitingOnly=!!c.waitingOnly;
      c.allowedSkills=Array.isArray(c.allowedSkills)?c.allowedSkills.filter(x=>['BEG','NOV','INT','ADV','EXP'].includes(x)):[];
      if(c.waitingOnly){
        c.waitingOrder=Number(c.waitingOrder)||state.nextWaitingCourt++;
        c.name=`Waiting Court #${c.waitingOrder}`;
        c.number=null;
      }else{
        c.name=c.name?courtDisplayName(c):`Court ${c.number||1}`;
      }
    });
    state.courts.sort((a,b)=>a.waitingOnly?(b.waitingOnly?((a.waitingOrder||9999)-(b.waitingOrder||9999)):1):(b.waitingOnly?-1:((Number(a.number)||9999)-(Number(b.number)||9999))));
    // Rebuild player-to-court links after loading.
    state.players.forEach(p=>{p.court=null;p.wins=Number(p.wins)||0;});
    state.courts.forEach(c=>c.players.forEach(pid=>{const p=player(pid);if(p)p.court=c.id;}));
  }catch(e){
    console.warn('PickleQ load failed',e);
  }
}

function nextAvailableCourtNumber(){
  const used=new Set(state.courts.filter(c=>!c.waitingOnly).map(c=>Number(c.number)||Number(c.name)||0));
  let n=1;
  while(used.has(n))n++;
  return n;
}

function courtDisplayName(c){
  if(!c) return 'Court';
  const raw=String(c.name||'').trim();
  if(/^court\s*\d+$/i.test(raw)) return raw.replace(/court\s*/i,'Court ');
  if(/^\d+$/.test(raw)) return `Court ${raw}`;
  return raw || `Court ${c.number||''}`;
}

function normalizeCourtEntry(value){
  const raw=String(value||'').trim();
  const fallback=nextAvailableCourtNumber();
  if(!raw)return {number:fallback,name:`Court ${fallback}`};
  const match=raw.match(/\d+/);
  if(match){
    const number=Math.max(1,parseInt(match[0],10));
    const occupied=state.courts.some(c=>!c.waitingOnly && Number(c.number)===number);
    if(occupied)return {error:`Court ${number} already exists.`};
    return {number,name:`Court ${number}`};
  }
  return {number:fallback,name:raw};
}

function renameCourt(id,value){
  const c=court(id); if(!c)return;
  const raw=String(value||'').trim();
  if(!raw)return;
  const match=raw.match(/\d+/);
  if(match){
    const number=Math.max(1,parseInt(match[0],10));
    const occupied=state.courts.some(x=>!x.waitingOnly && x.id!==id && Number(x.number)===number);
    if(occupied){toast(`Court ${number} is already in use.`);render();return;}
    c.number=number; c.name=`Court ${number}`;
  }else{
    c.name=raw;
  }
  saveState(); render(); toast(`Court renamed to ${courtDisplayName(c)}.`);
}

function editCourtTitle(id,button){
  const c=court(id);
  if(!c || c.waitingOnly)return;
  const title=button?.closest('.court-title');
  const label=title?.querySelector('.court-title-text');
  if(!title || !label || label.isContentEditable)return;
  const original=courtDisplayName(c);
  label.contentEditable='true';
  label.dataset.originalTitle=original;
  label.setAttribute('role','textbox');
  label.setAttribute('aria-label','Edit court title');
  label.focus();
  try{
    const range=document.createRange();
    range.selectNodeContents(label);
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }catch(e){}
  const onKeyDown=e=>{
    if(e.key==='Enter'){
      e.preventDefault();
      label.blur();
    }else if(e.key==='Escape'){
      e.preventDefault();
      label.textContent=original;
      label.blur();
    }
  };
  const finish=()=>{
    if(!label.isContentEditable)return;
    label.contentEditable='false';
    label.removeAttribute('role');
    label.removeEventListener('keydown',onKeyDown);
    const value=label.textContent.trim();
    if(!value || value===original){
      label.textContent=original;
      return;
    }
    renameCourt(id,value);
  };
  label.addEventListener('blur',finish,{once:true});
  label.addEventListener('keydown',onKeyDown);
}

function renderCourtTitle(c){
  return `<div class="court-title"><span class="court-logo" aria-hidden="true">🏟️</span><b class="court-title-text">${esc(courtDisplayName(c))}</b><button type="button" class="court-title-edit" title="Edit court title" aria-label="Edit ${esc(courtDisplayName(c))}" onclick="event.stopPropagation();editCourtTitle(${c.id},this)">✎</button></div>`;
}

const esc=s=>String(s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#039;'}[c]));
const player=id=>state.players.find(p=>p.id===id);
const court=id=>state.courts.find(c=>c.id===id);
function isSinglesCourt(c=null){return String(c?.type||state.eventRules?.type||'Doubles')==='Singles';}
function courtPlayerLimit(c=null){return isSinglesCourt(c)?2:4;}
function courtTeamPlayers(c){
  const ids=Array.isArray(c?.players)?c.players:[];
  if(isSinglesCourt(c))return [[player(ids[0])].filter(Boolean),[player(ids[1])].filter(Boolean)];
  return [ids.slice(0,2).map(player).filter(Boolean),ids.slice(2,4).map(player).filter(Boolean)];
}
const PPM_QUEUE_ICON_DATA = window.PPM_QUEUE_ICON_DATA || {};
const PPM_QUEUE_MIX_LIVE_ICON = PPM_QUEUE_ICON_DATA.sync || '';
function courtMixActionLabel(c=null){return `<img class="mix-live-icon" src="${PPM_QUEUE_MIX_LIVE_ICON}" alt="" aria-hidden="true"><span>${isSinglesCourt(c)?'Swap Sides':'Mix Teams'}</span>`;}
function isCourtMixActionDisabled(c=null){return !!c && isBracketCourtMode(c) && !isSinglesCourt(c);}
function courtMixActionButtonMarkup(c=null,{disabled=false,uppercase=false}={}){
  const blockedByBracket=isCourtMixActionDisabled(c);
  const isDisabled=!!disabled||blockedByBracket;
  const label=uppercase
    ? `<img class="mix-live-icon" src="${PPM_QUEUE_MIX_LIVE_ICON}" alt="" aria-hidden="true">${isSinglesCourt(c)?'SWAP SIDES':'MIX TEAMS'}`
    : courtMixActionLabel(c);
  const disabledAttributes=isDisabled?' disabled aria-disabled="true"':'';
  const clickAttribute=isDisabled?'':` onclick="mixCourt(${Number(c?.id)})"`;
  return `<button class="mix-live${isDisabled?' mix-live-disabled':''}" type="button"${clickAttribute}${disabledAttributes}>${label}</button>`;
}

function toast(msg){
  const t=$('toast');
  t.textContent=msg;
  t.style.display='block';
  clearTimeout(window.__toast);
  window.__toast=setTimeout(()=>t.style.display='none',2200);
}

function cleanupGenderMenuPortal(){
  document.querySelectorAll('.gender-menu.gender-menu-portal').forEach(menu=>menu.remove());
}

function toggleGenderMenu(id){
  openGenderPlayerId=(openGenderPlayerId===id?null:id);
  openCategoryPlayerId=null;
  renderQueue();
}

function setPlayerGender(id,gender){
  const p=player(id);
  if(!p)return;
  const normalized=String(gender||'').trim().toLowerCase()==='female'?'Female':'Male';
  p.gender=normalized;
  // Queue edits must update the canonical Registered Player profile too.
  // The Dashboard player list reads this shared profile store, not only the
  // temporary active-session player snapshot.
  upsertCloudPlayer(p);
  syncQueuePlayerProfilesFromCloudRecords();
  openGenderPlayerId=null;
  cleanupGenderMenuPortal();
  saveState();
  renderQueue();
  renderCourts();
  renderResults();
}

function positionGenderMenu(id){
  const trigger=document.querySelector(`.queue-gender-inline .gender-inline[onclick*='toggleGenderMenu(${id})']`);
  const menu=document.querySelector(`.gender-menu.gender-menu-portal[data-player-id="${id}"]`);
  if(!trigger||!menu)return;
  const r=trigger.getBoundingClientRect();
  const menuRect=menu.getBoundingClientRect();
  const mw=menuRect.width||menu.offsetWidth||88;
  const mh=menuRect.height||menu.offsetHeight||58;
  const gap=6;
  const pad=8;

  // Open to the RIGHT of the gender icon by default. Flip left only when
  // there is not enough room on the right edge of a narrow viewport.
  let left=r.right+gap;
  if(left+mw>window.innerWidth-pad) left=r.left-mw-gap;

  // Keep the complete compact selector inside the visible viewport.
  left=Math.max(pad,Math.min(left,window.innerWidth-mw-pad));
  let top=r.top+(r.height/2)-(mh/2);
  top=Math.max(pad,Math.min(top,window.innerHeight-mh-pad));

  menu.style.setProperty('left',`${Math.round(left)}px`,'important');
  menu.style.setProperty('right','auto','important');
  menu.style.setProperty('top',`${Math.round(top)}px`,'important');
}

function setPlayerCategory(id,category){
  const p=player(id);
  if(!p)return;
  const allowed=['BEG','NOV','INT','ADV','EXP'];
  p.category=allowed.includes(category)?category:'';
  // Persist the selected skill category to Registered Player Cloud so the
  // Dashboard profile remains the source of truth after matchmaking/session refreshes.
  upsertCloudPlayer(p);
  syncQueuePlayerProfilesFromCloudRecords();
  openCategoryPlayerId=null;
  const menu=document.getElementById('queueCategoryPopup');
  if(menu) menu.style.display='none';
  saveState();
  renderQueue();
  renderCourts();
  renderResults();
}

function getCategoryMenu(){
  let menu=document.getElementById('queueCategoryPopup');
  if(menu)return menu;
  menu=document.createElement('div');
  menu.id='queueCategoryPopup';
  menu.className='category-menu category-menu-portal';
  menu.setAttribute('role','menu');
  menu.innerHTML=`
    <button type="button" class="skill-beg" data-category="BEG"><span>BEG - DUPR 2.0 - 2.5</span></button>
    <button type="button" class="skill-nov" data-category="NOV"><span>NOV - DUPR 2.5 - 3.0</span></button>
    <button type="button" class="skill-int" data-category="INT"><span>INT - DUPR 3.0 - 3.5</span></button>
    <button type="button" class="skill-adv" data-category="ADV"><span>ADV - DUPR 3.5 - 4.0</span></button>
    <button type="button" class="skill-exp" data-category="EXP"><span>EXP - DUPR 4.0+</span></button>`;
  menu.addEventListener('click',e=>{
    const btn=e.target.closest('button[data-category]');
    if(!btn || openCategoryPlayerId===null)return;
    e.stopPropagation();
    setPlayerCategory(openCategoryPlayerId,btn.dataset.category);
  });
  document.body.appendChild(menu);
  return menu;
}

function positionCategoryMenu(id){
  const trigger=document.querySelector(`.queue-cat-wrap .category-trigger[data-player-id="${id}"]`);
  const menu=getCategoryMenu();
  if(!trigger){menu.style.display='none';return;}
  const r=trigger.getBoundingClientRect();
  const gap=6;
  const mw=184;
  const mh=menu.offsetHeight||170;
  let left=r.right+gap;
  if(left+mw>window.innerWidth-8) left=r.left-mw-gap;
  left=Math.max(8,Math.min(left,window.innerWidth-mw-8));
  let top=r.top;
  if(top+mh>window.innerHeight-8) top=r.bottom-mh;
  top=Math.max(8,Math.min(top,window.innerHeight-mh-8));
  // The portal is position:fixed; force the coordinates to win over any legacy menu rules.
  menu.style.setProperty('left', `${Math.round(left)}px`, 'important');
  menu.style.setProperty('right', 'auto', 'important');
  menu.style.setProperty('top', `${Math.round(top)}px`, 'important');
  menu.style.display='flex';
}

function toggleCategoryMenu(id){
  if(openCategoryPlayerId===id){
    closeCategoryMenu();
    return;
  }
  openCategoryPlayerId=id;
  openGenderPlayerId=null;
  renderQueue();
  requestAnimationFrame(()=>positionCategoryMenu(id));
}

function closeCategoryMenu(){
  const menu=document.getElementById('queueCategoryPopup');
  const wasOpen=openCategoryPlayerId!==null;
  openCategoryPlayerId=null;
  if(menu)menu.style.display='none';
  if(wasOpen)renderQueue();
}

function formatWaitingDuration(minutes){
  const m=Math.max(0,Math.floor(Number(minutes)||0));
  if(m<60)return `${m}m`;
  const h=Math.floor(m/60);
  return `${h}h ${m%60}m`;
}
function checkInTime(ts){
  if(ts===null||ts===undefined||String(ts).trim()==='')return '--';
  if(typeof ts==='string'&&/^\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?$/i.test(ts.trim()))return ts.trim();
  const timestamp=toTimestamp(ts);
  if(!timestamp)return '--';
  try{return new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(timestamp));}catch(e){return '--';}
}
function waitingAfterCheckin(ts){
  const timestamp=toTimestamp(ts);
  if(!timestamp)return '';
  const sec=Math.max(0,Math.floor((Date.now()-timestamp)/1000));
  if(sec<60)return '0m waiting';
  const m=Math.floor(sec/60);
  if(m<60)return `${m}m waiting`;
  const h=Math.floor(m/60);
  return `${h}h ${m%60}m waiting`;
}
function waitingAfterCheckinCompact(ts){
  return waitingAfterCheckin(ts).replace(/\bwaiting\b/g,'wait');
}
function slotWaitingToneClass(ts){
  const timestamp=toTimestamp(ts);
  if(!timestamp)return 'slot-waiting-normal';
  const sec=Math.max(0,Math.floor((Date.now()-timestamp)/1000));
  if(sec>=900)return 'slot-waiting-red';
  if(sec>=600)return 'slot-waiting-amber';
  return 'slot-waiting-normal';
}
function slotWaitingClockMarkup(ts){
  if(!IS_QUEUEING_PAGE)return '';
  return QUEUEING_CLOCK_ICON_MARKUP.replace('queueing-clock-icon',`queueing-clock-icon ${slotWaitingToneClass(ts)}`);
}
function getPlayerDisplayNameParts(p){
  const normalizePart=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ');
  const full=normalizePart(p?.name);
  const rawNickname=normalizePart(p?.nickname);
  // Do not append a nickname that is only a case/spacing duplicate of the full name.
  const nickname=rawNickname&&full&&rawNickname.toLocaleLowerCase()===full.toLocaleLowerCase()?'':rawNickname;
  return {full,nickname};
}
function displayPlayerName(p){
  if(!p)return '';
  const {full,nickname}=getPlayerDisplayNameParts(p);
  if(!full)return nickname;
  return nickname?`${full} (${nickname})`:full;
}
// Keep the nickname as a separate, muted span while using exactly the same
// normalized name parts as the plain-text helper used by search and labels.
function displayPlayerNameMarkup(p, query=''){
  if(!p)return '';
  const {full,nickname}=getPlayerDisplayNameParts(p);
  const renderPart=value=>query?highlightSearchMatch(value,query):esc(value);
  if(!full)return nickname?renderPart(nickname):'';
  return `${renderPart(full)}${nickname?` <span class="queue-name-nickname">(${renderPart(nickname)})</span>`:''}`;
}
function assignOneToCourt(pid,c){
  const p=player(pid); if(!p||!c||c.playing||c.players.filter(Boolean).length>=courtPlayerLimit(c)||p.court)return false;
  // Fill the first empty slot without shifting any existing player between teams.
  let slot=c.players.findIndex(value=>!value);
  if(slot<0) slot=c.players.length;
  c.players[slot]=pid;p.court=c.id;state.queue=state.queue.filter(x=>x!==pid);return true;
}
function importPlayers(){
  const raw=$('importText').value.trim(); if(!raw){toast('Paste player names first.');return;}
  let added=0;
  raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).forEach(line=>{
    const parts=line.split(',').map(x=>x.trim()); const name=parts[0]; if(!name)return;
    const gender=(parts[1]||'Male').toLowerCase()==='female'?'Female':'Male';
    let p=state.players.find(x=>x.name.toLowerCase()===name.toLowerCase());
    if(!p){const checkedInAt=Date.now();p={id:state.nextPlayer++,name,wins:0,court:null,gender,category:'',queuedAt:checkedInAt,checkInTimestamp:checkedInAt,waitingSince:checkedInAt};state.players.push(p);}
    else {p.gender=gender;p.queuedAt=Date.now();p.checkInTimestamp=p.queuedAt;p.waitingSince=p.queuedAt;}
    if(!p.court&&!state.queue.includes(p.id)){state.queue.push(p.id);added++;}
  });
  $('importText').value='';$('importModal').classList.add('hidden');state.players.forEach(upsertCloudPlayer);saveState();render();toast(`${added} player${added===1?'':'s'} imported.`);
}

function isBracketFixedPartnerMode(){
  return state.matchingMode==='team-bracket';
}

function removePlayer(id){
  const p=player(id); if(!p)return;
  // Moving a player out of the queue also resets the registered-player filter.
  const registeredSearch=$('registeredPlayerSearch');
  if(registeredSearch)registeredSearch.value='';

  // Bracket mode treats a locked pair as one queueing unit. In all other modes,
  // keep the previous single-player Left Players behavior and unlink the pair.
  const playersToMove=[p];
  if(isBracketFixedPartnerMode()){
    const partnerId=getLockedPartnerId(id);
    const partner=partnerId===null?null:state.players.find(item=>Number(item.id)===Number(partnerId));
    if(partner&&partner!==p)playersToMove.push(partner);
  }

  // Process the partner first so the player whose X button was clicked stays
  // at the top of Left Players, matching the existing single-player ordering.
  playersToMove.slice().reverse().forEach(movingPlayer=>{
    state.queue=state.queue.filter(x=>Number(x)!==Number(movingPlayer.id));
    state.courts.forEach(c=>c.players=c.players.filter(x=>Number(x)!==Number(movingPlayer.id)));
    movingPlayer.court=null;
    state.players=state.players.filter(x=>Number(x.id)!==Number(movingPlayer.id));
    // Avoid duplicate Left Players entries if a synced snapshot already contains it.
    state.left=state.left.filter(x=>Number(x.id)!==Number(movingPlayer.id));
    state.left.unshift(movingPlayer);
  });

  if(!isBracketFixedPartnerMode()){
    state.lockedPartners=(state.lockedPartners||[]).filter(pair=>!pair.map(Number).includes(Number(id)));
  }
  state.selectedCourt=null;
  saveState(); render();
  toast(playersToMove.length>1
    ?`${playersToMove.map(item=>item.name).join(' & ')} moved to Left Players.`
    :`${p.name} moved to Left Players.`);
}

function checkIn(id, resetCheckInTime=false){
  const p=state.left.find(x=>Number(x.id)===Number(id)); if(!p)return;
  // In Bracket mode, checking in either member of a locked pair restores both
  // players together when the partner is also in Left Players.
  const playersToCheckIn=[p];
  if(isBracketFixedPartnerMode()){
    const partnerId=getLockedPartnerId(id);
    const partner=partnerId===null?null:state.left.find(item=>Number(item.id)===Number(partnerId));
    if(partner&&partner!==p)playersToCheckIn.push(partner);
  }

  const checkedInAt=Date.now();
  const idsToCheckIn=new Set(playersToCheckIn.map(item=>Number(item.id)));
  state.left=state.left.filter(item=>!idsToCheckIn.has(Number(item.id)));
  playersToCheckIn.forEach(checkInPlayer=>{
    checkInPlayer.court=null;
    // Preserve the original check-in timestamp when a player returns from Left Players.
    // Reset it only when the player is checked in from Cloud Records.
    if(resetCheckInTime){
      checkInPlayer.queuedAt=checkedInAt;
      checkInPlayer.checkInTimestamp=checkInPlayer.queuedAt;
    }else if(!playerCheckInValue(checkInPlayer)){
      checkInPlayer.queuedAt=checkedInAt;
      checkInPlayer.checkInTimestamp=checkInPlayer.queuedAt;
    }else{
      const savedCheckIn=normalizedPlayerCheckInValue(checkInPlayer);
      if(savedCheckIn)checkInPlayer.queuedAt=savedCheckIn;
      if(!checkInPlayer.checkInTimestamp)checkInPlayer.checkInTimestamp=checkInPlayer.queuedAt;
    }
    checkInPlayer.waitingSince=checkedInAt;
    if(!state.players.some(active=>Number(active.id)===Number(checkInPlayer.id)))state.players.push(checkInPlayer);
    if(!state.queue.some(queueId=>Number(queueId)===Number(checkInPlayer.id)))state.queue.push(checkInPlayer.id);
  });
  saveState(); render();
  toast(`${playersToCheckIn.map(item=>item.name).join(' & ')} checked in${playersToCheckIn.length>1?' together':''}.`);
}

function requestDeleteLeftPlayer(id){
  const p=state.left.find(x=>x.id===id);
  if(!p)return;
  state.pendingLeftDelete=id;
  render();
}

function cancelDeleteLeftPlayer(id){
  if(state.pendingLeftDelete===id)state.pendingLeftDelete=null;
  render();
}

function confirmDeleteLeftPlayer(id){
  if(state.pendingLeftDelete!==id)return;
  state.pendingLeftDelete=null;
  deleteLeftPlayer(id);
}

function getLeftPlayerLiveStats(p){
  const stats={matches:0,wins:0,losses:0};
  if(!p)return stats;
  const playerName=String(p.name||'').trim().toLowerCase();
  (state.logs||[]).forEach(log=>{
    const team1=Array.isArray(log.team1Ids)?log.team1Ids:[];
    const team2=Array.isArray(log.team2Ids)?log.team2Ids:[];
    const name1=String(log.winner||'').split(' & ').concat(String(log.loser||'').split(' & ')).map(n=>n.trim().toLowerCase());
    const idIn1=team1.some(id=>String(id)===String(p.id));
    const idIn2=team2.some(id=>String(id)===String(p.id));
    const nameInLog=playerName && name1.includes(playerName);
    if(!idIn1&&!idIn2&&!nameInLog)return;
    stats.matches++;
    const score=String(log.score||'').split('-').map(v=>Number(v.trim()));
    if(score.length===2&&Number.isFinite(score[0])&&Number.isFinite(score[1])&&score[0]!==score[1]){
      const wonByScore=(idIn1&&score[0]>score[1])||(idIn2&&score[1]>score[0]);
      if(wonByScore)stats.wins++;else stats.losses++;
    }else if(String(log.winner||'').toLowerCase().split(' & ').map(n=>n.trim()).includes(playerName)){
      stats.wins++;
    }else if(String(log.loser||'').toLowerCase().split(' & ').map(n=>n.trim()).includes(playerName)){
      stats.losses++;
    }
  });
  return stats;
}

function getVisibleLeftPlayers(){const activeNames=new Set(state.players.filter(sp=>state.queue.includes(sp.id)||!!sp.court||(state.courts||[]).some(c=>(c.players||[]).includes(sp.id))).map(sp=>String(sp.name||'').trim().toLowerCase()));return state.left.filter(p=>!activeNames.has(String(p.name||'').trim().toLowerCase()));}
function renderLeftPlayerRows(popup=false){
  const visibleLeft=getVisibleLeftPlayers();
  if(!visibleLeft.length)return '<div class="left-empty-state"><div class="left-empty-icon" aria-hidden="true">↩️</div><div class="left-empty-text">No left players yet</div></div>';
  const query=popup?String(($('leftPlayersSearch')&&$('leftPlayersSearch').value)||'').trim().toLowerCase():'';
  const duprSession=popup&&isCurrentSessionDupr();
  const cloudDuprByName=new Map();
  loadCloudRecords();
  if(duprSession){
    (cloudRecords.players||[]).forEach(record=>{
      const name=String(record.name||'').trim().toLowerCase();
      const rawId=String(record.duprId||record.duprID||record.dupr_id||record.dupr||'').trim().toUpperCase();
      if(name&&rawId&&rawId!=='NR'&&!cloudDuprByName.has(name))cloudDuprByName.set(name,rawId);
    });
  }
  const getLeftPlayerDuprId=p=>{
    const rawId=String(p.duprId||p.duprID||p.dupr_id||p.dupr||'').trim().toUpperCase();
    return rawId&&rawId!=='NR'?rawId:(cloudDuprByName.get(String(p.name||'').trim().toLowerCase())||'');
  };
  const filtered=popup?visibleLeft.filter(p=>{
    const duprId=duprSession?getLeftPlayerDuprId(p):'';
    const categoryMatches=leftPlayersCategoryFilter==='ALL'||cloudCategoryCode(p.category)===leftPlayersCategoryFilter;
    const genderMatches=leftPlayersGenderFilter==='ALL'||playerGenderCode(p.gender)===leftPlayersGenderFilter;
    return categoryMatches&&genderMatches&&[p.name,p.nickname,p.gender,p.category,duprId].join(' ').toLowerCase().includes(query);
  }):visibleLeft;
  if(!filtered.length)return '<div class="left-empty-state"><div class="left-empty-icon" aria-hidden="true">↩️</div><div class="left-empty-text">No matching left players found</div></div>';
  return filtered.map((p,index)=>{
    const pending=state.pendingLeftDelete===p.id;
    const liveStats=popup?null:getLeftPlayerLiveStats(p);
    if(popup){
      const category=cloudCategoryLabel(p.category);
      const catCode=cloudCategoryCode(p.category);
      const catClass=({'BEG':'beg','NOV':'nov','INT':'int','ADV':'adv','EXP':'exp'})[catCode]||'nov';
      const duprId=duprSession?getLeftPlayerDuprId(p):'';
      const duprBadge=duprId?`<span class="left-dupr-id-badge">DUPR: ${esc(duprId)}</span>`:'';
      return `<article class="cloud-player-card left-cloud-player-card ${pending?'delete-pending':''}">
        <div class="cloud-player-main">
          <div class="cloud-avatar"><span class="cloud-avatar-number">${index+1}</span>${playerAvatarMarkup(p,'cloud-avatar-image')}</div>
          <div class="cloud-player-ident"><b><span class="cloud-player-name-and-nickname">${displayPlayerNameMarkup(p,query)}</span> <span class="cloud-gender ${p.gender==='Female'?'gender-female':'gender-male'}">${genderSvgIcon(p.gender)}</span></b>
            <small class="cloud-player-summary"><span class="cloud-category-badge skill-${catClass}">${esc(category)}</span>${duprBadge}</small>
          </div>
          <div class="cloud-player-actions"><button class="cloud-checkin-btn" ${pending?'disabled':''} onclick="event.stopPropagation();checkIn(${p.id})">Check in</button>${pending?'':`<button class="cloud-delete-btn" onclick="event.stopPropagation();requestDeleteLeftPlayer(${p.id})">Remove</button>`}</div>
        </div>
        ${pending?`<div class="cloud-delete-warning">Remove this player from the Left Players list? Their player records will remain saved. <button onclick="event.stopPropagation();confirmDeleteLeftPlayer(${p.id})">Confirm</button> <button class="left-cloud-cancel-confirm" onclick="event.stopPropagation();cancelDeleteLeftPlayer(${p.id})">Cancel</button></div>`:''}
      </article>`;
    }
    return `<div class="left-row ${pending?'delete-pending':''}"><div class="left-person"><div class="left-name">${esc(p.name)}</div><div class="queue-meta"><span>${liveStats.wins} wins</span></div></div><div class="left-row-actions"><button class="mini check" ${pending?'disabled':''} onclick="event.stopPropagation();checkIn(${p.id})">CHECK IN</button>${pending?`<button class="mini cancel-delete" onclick="event.stopPropagation();cancelDeleteLeftPlayer(${p.id})">CANCEL</button>`:''}<button class="left-delete ${pending?'delete-confirm':''}" onclick="event.stopPropagation();${pending?`confirmDeleteLeftPlayer(${p.id})`:`requestDeleteLeftPlayer(${p.id})`}">DELETE</button></div></div>`;
  }).join('');
}

function openLeftPlayersPopup(){
  const search=$('leftPlayersSearch');
  if(search)search.value='';
  renderLeftPlayersPopup();
  $('leftPlayersModal').classList.remove('hidden');
  /* Keep search unfocused on open so mobile keyboards do not launch automatically. */
}
function closePopupCategoryFilter(toggleId,controlsId,label){
  const toggle=$(toggleId);
  const controls=$(controlsId);
  if(controls)controls.hidden=true;
  if(toggle){
    toggle.setAttribute('aria-expanded','false');
    toggle.setAttribute('aria-label',`Open ${label} filters`);
    toggle.setAttribute('title','Filter players');
    toggle.classList.remove('is-open');
  }
}
function closeLeftPlayersPopup(){
  const search=$('leftPlayersSearch');
  if(search)search.value='';
  closePopupCategoryFilter('leftPlayersFilterToggle','leftPlayersFilterControls','left players');
  $('leftPlayersModal').classList.add('hidden');
}
function renderLeftPlayersPopup(){
  const list=$('leftPlayersPopupList'); if(!list)return;
  const count=$('leftPopupCount'); if(count)count.textContent=`(${getVisibleLeftPlayers().length})`;
  list.innerHTML=renderLeftPlayerRows(true);
}

function deleteLeftPlayer(id){
  const p=state.left.find(x=>x.id===id);
  if(!p)return;
  // Remove only from the Left Players list; keep the player's saved records intact.
  state.left=state.left.filter(x=>x.id!==id);
  state.pendingLeftDelete=null;
  saveState(); render(); toast(`${p.name} removed from Left Players. Player records were kept.`);
}

function updateAddWaitingCourtButton(){
  const btn=$('addCourtBtn');
  if(!btn)return;
  const realCourtCount=state.courts.filter(c=>!c.waitingOnly).length;
  const canAdd=realCourtCount>0;
  btn.disabled=!canAdd;
  btn.setAttribute('aria-disabled',canAdd?'false':'true');
  btn.title=canAdd?'Add a Waiting Court':'Select a court from the Court List first.';
}

function addWaitingCourt(){
  // A Waiting Court can be added whenever at least one regular court exists in the Court List.
  // Selection is not required; only the existence of a regular court matters.
  const realCourtCount=state.courts.filter(c=>!c.waitingOnly).length;
  if(realCourtCount===0){
    toast('Add a court to the Court List first.');
    return;
  }
  const waitingOrder=Math.max(0,...state.courts.filter(c=>c.waitingOnly).map(c=>Number(c.waitingOrder)||0),Number(state.nextWaitingCourt||1)-1)+1;
  const name=`Waiting Court #${waitingOrder}`;
  const id=Date.now()+Math.floor(Math.random()*1000);
  state.courts.push({
    id, number:null, name, waitingOrder, players:[], playing:false, start:null, target:state.eventRules.target, winBy:state.eventRules.winBy, scores:[0,0], allowedSkills:[], waitingOnly:true
  });
  state.nextWaitingCourt=waitingOrder+1;
  state.selectedCourt=null;
  saveState();
  render();
  toast(`${name} added. Select ${courtPlayerLimit()} players for the next available court.`);
}

function closeCourt(){$('courtModal').classList.add('hidden')}

function saveCourt(){
  const requested=$('courtNameInput')?.value||'';
  const normalized=normalizeCourtEntry(requested);
  if(normalized?.error){toast(normalized.error);return;}
  const number=normalized?.number||nextAvailableCourtNumber();
  const name=normalized?.name||`Court ${number}`;
  state.courts.push({
    id:Date.now()+Math.floor(Math.random()*1000),
    number,
    name,
    players:[],
    playing:false,
    start:null,
    target:state.eventRules.target,
    winBy:state.eventRules.winBy,
    scores:[0,0],
    allowedSkills:[],
    waitingOnly:false
  });
  closeCourt(); saveState(); render(); toast(`Court ${name} added.`);
}

function selectCourt(id){
  const c=court(id); if(!c)return;
  if(c.playing){toast('This court is already LIVE.');return;}
  if(c.players.filter(Boolean).length===courtPlayerLimit(c)){
    state.selectedCourt=null;
    render();
    return;
  }
  if(state.selectedCourt===id){
    state.selectedCourt=null;
    render();
    toast('Court selector cancelled.');
    return;
  }
  state.selectedCourt=id;
  saveState();
  render();
}

function autoMatchHistoryContext(){
  const teammateCounts=new Map();
  const opponentCounts=new Map();
  const outcomeById=new Map();
  const makePairKey=(a,b)=>{const first=String(a),second=String(b);return first<second?`${first}|${second}`:`${second}|${first}`;};
  const queueIndexById=new Map((state.queue||[]).map((id,index)=>[Number(id),index]));
  const addPair=(map,a,b)=>{
    if(a==null||b==null||String(a)===String(b))return;
    const key=makePairKey(a,b);
    map.set(key,(map.get(key)||0)+1);
  };
  (state.logs||[]).forEach(log=>{
    const team1=[...new Set((Array.isArray(log.team1Ids)?log.team1Ids:[]).filter(id=>id!=null).map(String))];
    const team2=[...new Set((Array.isArray(log.team2Ids)?log.team2Ids:[]).filter(id=>id!=null).map(String))];
    for(let i=0;i<team1.length;i++)for(let j=i+1;j<team1.length;j++)addPair(teammateCounts,team1[i],team1[j]);
    for(let i=0;i<team2.length;i++)for(let j=i+1;j<team2.length;j++)addPair(teammateCounts,team2[i],team2[j]);
    team1.forEach(a=>team2.forEach(b=>addPair(opponentCounts,a,b)));

    let winnerTeam=Number(log.winnerTeam);
    if(winnerTeam!==1&&winnerTeam!==2){
      const score=String(log.score||'').split('-').map(value=>Number(value.trim()));
      if(score.length===2&&Number.isFinite(score[0])&&Number.isFinite(score[1])&&score[0]!==score[1])winnerTeam=score[0]>score[1]?1:2;
    }
    if(winnerTeam===1||winnerTeam===2){
      const winnerIds=winnerTeam===1?team1:team2;
      const loserIds=winnerTeam===1?team2:team1;
      winnerIds.forEach(id=>outcomeById.set(String(id),'winners'));
      loserIds.forEach(id=>outcomeById.set(String(id),'losers'));
    }
  });
  return {teammateCounts,opponentCounts,outcomeById,makePairKey,queueIndexById};
}

function autoMatchSkillLevel(p){
  if(!p)return null;
  const categoryLevel={BEG:1,NOV:2,INT:3,ADV:4,EXP:5}[String(p.category||'').toUpperCase()];
  if(categoryLevel)return categoryLevel;
  const rawValues=[p.rating,p.duprRating,p.dupr_rating,p.ratingLevel,p.rankLevel,p.level];
  for(const raw of rawValues){
    const value=Number.parseFloat(String(raw??'').trim());
    if(Number.isFinite(value)&&value>0&&value<10)return Math.max(1,Math.min(5,value-1));
  }
  return null;
}

function autoMatchRating(p){
  if(!p)return null;
  const rawValues=[p.rating,p.duprRating,p.dupr_rating,p.ratingLevel,p.rankLevel,p.level];
  for(const raw of rawValues){
    const value=Number.parseFloat(String(raw??'').trim());
    if(Number.isFinite(value)&&value>0&&value<10)return Math.max(1,Math.min(5,value-1));
  }
  return autoMatchSkillLevel(p);
}

function autoMatchAssignmentScore(slots,mode,history,selectedIds){
  const people=slots.map(id=>id==null?null:player(id));
  if(people.some(person=>!person))return Infinity;
  // Skill Separated must use actual skill information; unknown levels cannot be
  // assumed to match the known players. Other modes can still include them.
  if(mode==='skill-separated'&&people.some(person=>autoMatchSkillLevel(person)===null))return Infinity;

  // Never split a locked-in partner pair across teams when auto-matching.
  for(let index=0;index<slots.length;index++){
    const partnerId=getLockedPartnerId(slots[index]);
    if(partnerId==null)continue;
    const partnerIndex=slots.findIndex(id=>Number(id)===Number(partnerId));
    if(partnerIndex<0||Math.floor(index/2)!==Math.floor(partnerIndex/2))return Infinity;
  }

  const pairKey=history.makePairKey;
  const teammateCounts=[
    history.teammateCounts.get(pairKey(slots[0],slots[1]))||0,
    history.teammateCounts.get(pairKey(slots[2],slots[3]))||0
  ];
  const opponentPairs=[
    history.opponentCounts.get(pairKey(slots[0],slots[2]))||0,
    history.opponentCounts.get(pairKey(slots[0],slots[3]))||0,
    history.opponentCounts.get(pairKey(slots[1],slots[2]))||0,
    history.opponentCounts.get(pairKey(slots[1],slots[3]))||0
  ];
  const queuePenalty=(selectedIds||[]).reduce((sum,id)=>sum+Math.max(0,history.queueIndexById.get(Number(id))??0),0)*0.025;

  if(mode==='social-mix'){
    // Social Mix is deliberately independent of player ratings and skill labels.
    // An unused partner pairing always outranks a repeated pairing; opponent
    // exposure is then spread as evenly as the available history allows.
    const partnerPenalty=teammateCounts.reduce((sum,count)=>sum+(count>0?10000+count*250:0),0);
    const opponentSum=opponentPairs.reduce((sum,count)=>sum+count,0);
    const average=opponentSum/opponentPairs.length;
    const opponentVariance=opponentPairs.reduce((sum,count)=>sum+Math.pow(count-average,2),0);
    const opponentRange=Math.max(...opponentPairs)-Math.min(...opponentPairs);
    const opponentPenalty=opponentVariance*20+opponentRange*5+opponentSum*1.5;
    return partnerPenalty+opponentPenalty+queuePenalty;
  }

  if(mode==='team-bracket'){
    // Team Bracket requires two complete locked pairs, each kept on one side.
    const ids=slots.map(Number);
    const pairKeys=ids.map(id=>{const partnerId=getLockedPartnerId(id);return partnerId==null?null:[id,Number(partnerId)].sort((a,b)=>a-b).join('|');});
    if(pairKeys.some(key=>!key)||new Set(pairKeys).size!==2)return Infinity;
    for(let index=0;index<4;index++){
      const partnerId=getLockedPartnerId(ids[index]);
      const partnerIndex=ids.findIndex(id=>id===Number(partnerId));
      if(partnerIndex<0||Math.floor(index/2)!==Math.floor(partnerIndex/2))return Infinity;
    }
    // Prefer opponents that this pair has faced fewer times.
    return opponentPairs.reduce((sum,count)=>sum+count*100,0)+queuePenalty;
  }

  if(mode==='winners-losers'){
    const outcomes=people.map(person=>history.outcomeById.get(String(person.id))||null);
    let teamOutcomePenalty=0;
    [[0,1],[2,3]].forEach(([a,b])=>{
      if(outcomes[a]&&outcomes[b]&&outcomes[a]!==outcomes[b])teamOutcomePenalty+=1500;
      else if((outcomes[a]&&!outcomes[b])||(!outcomes[a]&&outcomes[b]))teamOutcomePenalty+=25;
    });
    return teamOutcomePenalty+teammateCounts.reduce((sum,count)=>sum+count*5,0)
      +opponentPairs.reduce((sum,count)=>sum+count*2,0)+queuePenalty;
  }

  const skillLevels=people.map(autoMatchSkillLevel).filter(value=>value!==null);
  const skillSpread=skillLevels.length>1?Math.max(...skillLevels)-Math.min(...skillLevels):0;
  if(mode==='skill-separated'&&skillSpread>1.01)return Infinity;

  // Every player contributes to the team average. A player without a rating
  // is treated as neutral (3/5), instead of being omitted and skewing teams
  // when the two sides have different numbers of rated players.
  const ratings=people.map(person=>autoMatchRating(person)??3);
  const ratingA=ratings.slice(0,2);
  const ratingB=ratings.slice(2,4);
  const teamRatingGap=Math.abs(
    ratingA.reduce((sum,value)=>sum+value,0)/ratingA.length
    -ratingB.reduce((sum,value)=>sum+value,0)/ratingB.length
  );

  if(mode==='skill-separated'){
    const teammateSkillGap=Math.abs(autoMatchSkillLevel(people[0])-autoMatchSkillLevel(people[1]))
      +Math.abs(autoMatchSkillLevel(people[2])-autoMatchSkillLevel(people[3]));
    return skillSpread*100+teammateSkillGap*20+teamRatingGap*10
      +teammateCounts.reduce((sum,count)=>sum+count*4,0)
      +opponentPairs.reduce((sum,count)=>sum+count,0)+queuePenalty;
  }

  // Balanced: pair the teams by combined skill/rating first, then prefer
  // players who have not already partnered or faced one another repeatedly.
  return teamRatingGap*100
    +teammateCounts.reduce((sum,count)=>sum+count*35,0)
    +opponentPairs.reduce((sum,count)=>sum+count*5,0)
    +queuePenalty;
}

function findBestAutoMatchAssignment(c,combos,mode,history){
  const baseSlots=[0,1,2,3].map(index=>Array.isArray(c.players)?(c.players[index]??null):null);
  const emptyIndexes=baseSlots.map((id,index)=>id==null?index:-1).filter(index=>index>=0);
  let best=null;
  combos.forEach(combo=>{
    const candidateIds=combo.map(person=>person.id);
    if(emptyIndexes.length===4&&combo.length===4){
      const [a,b,cPlayer,d]=combo;
      const partitions=[
        [a.id,b.id,cPlayer.id,d.id],
        [a.id,cPlayer.id,b.id,d.id],
        [a.id,d.id,b.id,cPlayer.id]
      ];
      partitions.forEach(slots=>{
        const score=autoMatchAssignmentScore(slots,mode,history,candidateIds);
        if(Number.isFinite(score)&&(!best||score<best.score))best={score,slots:slots.slice(),combo:combo.slice()};
      });
      return;
    }
    const remaining=combo.slice();
    function place(index){
      if(index===emptyIndexes.length){
        const score=autoMatchAssignmentScore(baseSlots,mode,history,candidateIds);
        if(Number.isFinite(score)&&(!best||score<best.score))best={score,slots:baseSlots.slice(),combo:combo.slice()};
        return;
      }
      const slotIndex=emptyIndexes[index];
      for(let i=0;i<remaining.length;i++){
        const person=remaining[i];
        remaining.splice(i,1);
        baseSlots[slotIndex]=person.id;
        place(index+1);
        remaining.splice(i,0,person);
        baseSlots[slotIndex]=null;
      }
    }
    place(0);
  });
  return best;
}

function buildAutoMatchCombinations(pool,needed){
  const combos=[];
  function collect(index,chosen){
    if(chosen.length===needed){combos.push(chosen.slice());return;}
    const stillNeeded=needed-chosen.length;
    for(let i=index;i<=pool.length-stillNeeded;i++)collect(i+1,chosen.concat(pool[i]));
  }
  collect(0,[]);
  return combos;
}

function autoMatchSingles(courtId){
  const c=court(courtId); if(!c||c.playing)return;
  if(state.matchingMode==='team-bracket'){
    toast('Bracket (Fixed Partners) is for Doubles only. Switch the match type to Doubles first.');
    return;
  }
  const limit=2;
  const slots=[c.players?.[0]??null,c.players?.[1]??null];
  const occupied=slots.filter(Boolean).length;
  const needed=limit-occupied;
  if(needed<=0){cancelReadyMatch(courtId);return;}

  const mode=['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(state.matchingMode)?state.matchingMode:'balanced';
  const allowedSkills=Array.isArray(c.allowedSkills)?c.allowedSkills:[];
  const available=state.queue.map(player).filter(Boolean).filter(p=>!allowedSkills.length||allowedSkills.includes(cloudCategoryCode(p.category)||''));
  if(available.length<needed){
    toast(mode==='skill-separated'
      ?'Skill Separated needs another player with a similar known skill level for Singles.'
      :`Need ${needed} more player${needed===1?'':'s'} in Queue. Only ${available.length} available.`);
    return;
  }

  const pool=available.slice(0,32);
  const combos=buildAutoMatchCombinations(pool,needed);
  const history=autoMatchHistoryContext();
  const fixedIds=slots.filter(Boolean).map(Number);
  const targetOutcome=state.winnersLosersNextGroup==='losers'?'losers':'winners';
  let best=null;
  combos.forEach(combo=>{
    const comboIds=combo.map(p=>Number(p.id));
    const allIds=[...fixedIds,...comboIds];
    if(new Set(allIds).size!==limit)return;
    // A lock-in is a partner relationship, so those two players should not be opponents in Singles.
    if(allIds.some(id=>{
      const partnerId=getLockedPartnerId(id);
      return partnerId!=null&&allIds.some(other=>Number(other)===Number(partnerId));
    }))return;

    const skillLevels=allIds.map(id=>autoMatchSkillLevel(player(id)));
    if(mode==='skill-separated'&&(skillLevels.some(value=>value===null)||Math.max(...skillLevels)-Math.min(...skillLevels)>1.01))return;

    const people=allIds.map(id=>player(id)).filter(Boolean);
    if(people.length!==limit)return;
    const ratings=people.map(autoMatchRating);
    let score=0;
    if(mode!=='social-mix'&&ratings.every(value=>value!==null))score+=Math.abs(ratings[0]-ratings[1])*10;
    if(mode==='social-mix')score+=0;
    const repeatCount=history.opponentCounts.get(history.makePairKey(allIds[0],allIds[1]))||0;
    score+=repeatCount*(mode==='social-mix'?30:18);
    combo.forEach(person=>{score+=(history.queueIndexById.get(Number(person.id))||0)*0.002;});
    if(mode==='winners-losers'){
      const outcomes=allIds.map(id=>history.outcomeById.get(String(id))||null);
      if(outcomes.every(outcome=>outcome===targetOutcome))score-=100;
      else if(outcomes.every(outcome=>outcome===null))score-=10;
      else if(outcomes[0]&&outcomes[1]&&outcomes[0]===outcomes[1])score-=35;
      else score+=25;
    }
    if(!best||score<best.score)best={score,combo:combo.slice()};
  });

  if(!best){
    toast(mode==='skill-separated'
      ?'Skill Separated could not find two players within the same or adjacent skill levels. This court is left waiting.'
      :'No Singles matchup fits the current player availability and partner locks.');
    return;
  }

  let index=0;
  for(let slot=0;slot<limit;slot++){
    if(slots[slot]!=null)continue;
    const person=best.combo[index++];
    slots[slot]=person.id;
    person.court=c.id;
    state.queue=state.queue.filter(id=>Number(id)!==Number(person.id));
  }
  c.players=slots;
  if(mode==='winners-losers'){
    const outcomes=slots.map(id=>history.outcomeById.get(String(id))||null);
    const actualGroup=outcomes[0]&&outcomes[0]===outcomes[1]?outcomes[0]:null;
    if(actualGroup)state.winnersLosersNextGroup=actualGroup==='winners'?'losers':'winners';
    else state.winnersLosersNextGroup=targetOutcome==='winners'?'losers':'winners';
  }
  if(c.players.filter(Boolean).length===limit&&state.selectedCourt===c.id)state.selectedCourt=null;
  saveState(); render();
  const modeLabel=({'balanced':'Balanced','social-mix':'Social Mix','skill-separated':'Skill Separated','winners-losers':'Winners / Losers','team-bracket':'Bracket (Fixed Partners)'})[mode];
  toast(`${courtDisplayName(c)} auto-matched for Singles using ${modeLabel}.`);
}

function autoMatchVariety(courtId){
  const c=court(courtId);
  if(!c||c.playing)return;
  if(c.players.filter(Boolean).length===courtPlayerLimit(c)){
    cancelReadyMatch(courtId);
    return;
  }
  if(isSinglesCourt(c)){autoMatchSingles(courtId);return;}

  const mode=['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(state.matchingMode)?state.matchingMode:'balanced';
  const needed=4-c.players.filter(Boolean).length;
  const allowedSkills=Array.isArray(c.allowedSkills)?c.allowedSkills:[];
  const available=state.queue.map(player).filter(Boolean).filter(p=>!allowedSkills.length||allowedSkills.includes(cloudCategoryCode(p.category)||''));
  if(available.length<needed){
    toast(mode==='skill-separated'
      ?'Skill Separated left this court waiting; more players at a similar skill level are needed.'
      :`Need ${needed} more player${needed===1?'':'s'} in Queue. Only ${available.length} available.`);
    return;
  }

  const history=autoMatchHistoryContext();
  const availableById=new Map(available.map(person=>[Number(person.id),person]));
  const pool=[];
  const poolLimit=24;
  const addToPool=person=>{
    if(!person||pool.length>=poolLimit||pool.some(existing=>Number(existing.id)===Number(person.id)))return false;
    pool.push(person);return true;
  };
  if(mode==='team-bracket'){
    // Build the sample as whole locked teams so a fixed partner is never left
    // outside the candidate pool just because they appear later in the queue.
    const seenTeamKeys=new Set();
    for(const person of available){
      if(pool.length>=poolLimit)break;
      const partnerId=getLockedPartnerId(person.id);
      if(partnerId==null||!availableById.has(Number(partnerId)))continue;
      const teamKey=[Number(person.id),Number(partnerId)].sort((a,b)=>a-b).join('|');
      if(seenTeamKeys.has(teamKey))continue;
      seenTeamKeys.add(teamKey);
      addToPool(person);
      addToPool(availableById.get(Number(partnerId)));
    }
  }else if(mode==='skill-separated'){
    // Sample every level rather than only the queue head, so a suitable skill
    // group is still found behind players from unrelated categories.
    ['BEG','NOV','INT','ADV','EXP'].forEach(category=>available.filter(person=>String(person.category||'').toUpperCase()===category).slice(0,4).forEach(addToPool));
    available.filter(person=>!autoMatchSkillLevel(person)).slice(0,2).forEach(addToPool);
  }else if(mode==='winners-losers'){
    ['winners','losers'].forEach(group=>available.filter(person=>history.outcomeById.get(String(person.id))===group).slice(0,4).forEach(addToPool));
    available.filter(person=>!history.outcomeById.has(String(person.id))).slice(0,4).forEach(addToPool);
    available.slice(0,8).forEach(addToPool);
  }else{
    available.slice(0,16).forEach(addToPool);
  }
  // Locked-in partners outside the queue sample must still be considered.
  for(let index=0;index<pool.length&&pool.length<poolLimit;index++){
    const partnerId=getLockedPartnerId(pool[index].id);
    if(partnerId!=null)addToPool(availableById.get(Number(partnerId)));
  }
  // Fill any remaining candidate slots in queue order, keeping the sample capped
  // so large queues do not make the combination search unresponsive.
  for(const person of available){
    if(pool.length>=poolLimit)break;
    if(pool.some(existing=>Number(existing.id)===Number(person.id)))continue;
    addToPool(person);
    const partnerId=getLockedPartnerId(person.id);
    if(partnerId!=null)addToPool(availableById.get(Number(partnerId)));
  }

  const combos=buildAutoMatchCombinations(pool,needed);

  const chosenIdsFor=combo=>new Set(combo.map(person=>Number(person.id)));
  const validCombos=combos.filter(combo=>{
    const ids=chosenIdsFor(combo);
    if(mode==='team-bracket'){
      const allIds=[...c.players.filter(Boolean).map(Number),...combo.map(person=>Number(person.id))];
      if(allIds.length!==4||new Set(allIds).size!==4)return false;
      const allIdSet=new Set(allIds);
      const pairKeys=allIds.map(id=>{
        const partnerId=getLockedPartnerId(id);
        if(partnerId==null||!allIdSet.has(Number(partnerId)))return null;
        return [Number(id),Number(partnerId)].sort((a,b)=>a-b).join('|');
      });
      if(pairKeys.some(key=>!key)||new Set(pairKeys).size!==2)return false;
    }
    for(const person of combo){
      const partnerId=getLockedPartnerId(person.id);
      if(partnerId==null)continue;
      if(c.players.some(id=>Number(id)===Number(partnerId)))continue;
      if(!availableById.has(Number(partnerId))||!ids.has(Number(partnerId)))return false;
    }
    for(const playerId of c.players.filter(Boolean)){
      const partnerId=getLockedPartnerId(playerId);
      if(partnerId!=null&&!c.players.some(id=>Number(id)===Number(partnerId))&&!ids.has(Number(partnerId)))return false;
    }
    if(mode==='skill-separated'){
      const allIds=[...c.players.filter(Boolean),...combo.map(person=>person.id)];
      const skillLevels=allIds.map(id=>autoMatchSkillLevel(player(id)));
      // Only accept a lineup when all four players have known, similar skill levels.
      if(skillLevels.length!==4||skillLevels.some(value=>value===null))return false;
      if(Math.max(...skillLevels)-Math.min(...skillLevels)>1.01)return false;
    }
    return true;
  });
  if(!validCombos.length){
    toast(mode==='team-bracket'
      ?'Bracket mode needs two complete locked partner pairs on this court. Lock in every partner and keep both players in the Queue.'
      :mode==='skill-separated'
        ?'Skill Separated could not find four players within the same or adjacent skill levels. This court is left waiting.'
        :'No matching combination fits the remaining court slots and locked partners.');
    return;
  }

  let best=null;
  let matchedOutcomeGroup=null;
  if(mode==='winners-losers'){
    const firstGroup=state.winnersLosersNextGroup==='losers'?'losers':'winners';
    for(const group of [firstGroup,firstGroup==='winners'?'losers':'winners']){
      const groupCombos=validCombos.filter(combo=>{
        const ids=[...c.players.filter(Boolean),...combo.map(person=>person.id)];
        const outcomes=ids.map(id=>history.outcomeById.get(String(id))||null);
        const targetCount=outcomes.filter(outcome=>outcome===group).length;
        const oppositeCount=outcomes.filter(outcome=>outcome&&outcome!==group).length;
        return targetCount>0&&oppositeCount===0;
      });
      if(!groupCombos.length)continue;
      const groupedBest=findBestAutoMatchAssignment(c,groupCombos,mode,history);
      if(groupedBest){best=groupedBest;matchedOutcomeGroup=group;break;}
    }
  }
  if(!best)best=findBestAutoMatchAssignment(c,validCombos,mode,history);
  if(!best){
    toast(mode==='team-bracket'
      ?'Could not form two complete fixed teams for this court. Check the locked partners and try again.'
      :mode==='skill-separated'
        ?'Skill Separated could not find four players within the same or adjacent skill levels. This court is left waiting.'
        :'No matching combination fits the selected mode and court slots.');
    return;
  }

  c.players=best.slots.slice();
  best.combo.forEach(person=>{
    person.court=c.id;
    state.queue=state.queue.filter(id=>Number(id)!==Number(person.id));
  });
  if(mode==='winners-losers'){
    const actualGroup=matchedOutcomeGroup;
    if(actualGroup)state.winnersLosersNextGroup=actualGroup==='winners'?'losers':'winners';
    else state.winnersLosersNextGroup=state.winnersLosersNextGroup==='losers'?'winners':'losers';
  }
  state.selectedCourt=null;
  saveState();
  render();
  const modeLabel=({'balanced':'Balanced','social-mix':'Social Mix','skill-separated':'Skill Separated','winners-losers':'Winners / Losers','team-bracket':'Bracket (Fixed Partners)'})[mode];
  toast(`${courtDisplayName(c)} auto-matched using ${modeLabel}.`);
}
function autoMatchEmptySlot(courtId,slotIndex){
  const c=court(courtId); if(!c||c.playing)return;
  // Empty slots are manual selection points: clicking one opens the player picker.
  state.selectedCourt=courtId;
  saveState();
  render();
}

// Keep the court-picker filters/search as UI state across queue renders.
// The court card is reconciled after each player assignment, so this state must
// live outside the rebuilt picker markup.
let courtPickerFilters=window.PPM_COURT_PICKER_FILTERS&&typeof window.PPM_COURT_PICKER_FILTERS==='object'
  ? window.PPM_COURT_PICKER_FILTERS
  : {category:'ALL',gender:'ALL',wait:0};
window.PPM_COURT_PICKER_FILTERS=courtPickerFilters;
let courtPickerSearchTerm=String(window.PPM_COURT_PICKER_SEARCH_TERM||'');

function resetCourtPickerFilters(){
  courtPickerFilters.category='ALL';
  courtPickerFilters.gender='ALL';
  courtPickerFilters.wait=0;
  courtPickerSearchTerm='';
  window.PPM_COURT_PICKER_FILTERS=courtPickerFilters;
  window.PPM_COURT_PICKER_SEARCH_TERM='';
}

function filterCourtPicker(){
  const input=$('courtPickerSearch');
  if(input){
    courtPickerSearchTerm=String(input.value||'');
    window.PPM_COURT_PICKER_SEARCH_TERM=courtPickerSearchTerm;
  }
  const term=courtPickerSearchTerm.trim().toLowerCase();
  let visibleCount=0;

  document.querySelectorAll('.picker-player').forEach(btn=>{
    const name=btn.getAttribute('data-player-name')||'';
    const category=btn.getAttribute('data-category')||'';
    const gender=btn.getAttribute('data-gender')||'';
    const queuedAt=Number(btn.getAttribute('data-queued-at')||0);
    const wait=Math.max(0,Math.floor((Date.now()-(queuedAt||Date.now()))/60000));
    const okName=!term||name.includes(term);
    const nameLabel=btn.querySelector('.picker-meta b');
    if(nameLabel){
      // Keep the original full-name / nickname markup intact while applying
      // search highlights. The old textContent -> innerHTML path flattened the
      // queue-name-nickname span, causing the picker to revert to one-size text.
      const playerId=btn.getAttribute('data-player-id');
      const pickerPlayer=playerId!==null?player(Number(playerId)):null;
      if(pickerPlayer){
        const nameMarkup=displayPlayerNameMarkup(pickerPlayer,term);
        if(nameLabel.innerHTML!==nameMarkup)nameLabel.innerHTML=nameMarkup;
      }
    }
    const okCategory=courtPickerFilters.category==='ALL'||category===courtPickerFilters.category;
    const okGender=courtPickerFilters.gender==='ALL'||gender===courtPickerFilters.gender;
    const okWait=!courtPickerFilters.wait||wait>=courtPickerFilters.wait;

    // Keep the wait badge live and automatically change its color by wait time.
    const waitBadge=btn.querySelector('.picker-wait');
    if(waitBadge){
      const waitValue=String(wait);
      if(waitBadge.dataset.waitValue!==waitValue){
        waitBadge.innerHTML=`${QUEUEING_CLOCK_ICON_MARKUP}${formatWaitingDuration(wait)}`;
        waitBadge.dataset.waitValue=waitValue;
      }
      const waitTone=wait>=15?'wait-red':wait>=10?'wait-yellow':'';
      if(waitTone){
        if(!waitBadge.classList.contains(waitTone)){
          waitBadge.classList.remove('wait-yellow','wait-red');
          waitBadge.classList.add(waitTone);
        }
      }else if(waitBadge.classList.contains('wait-yellow')||waitBadge.classList.contains('wait-red')){
        waitBadge.classList.remove('wait-yellow','wait-red');
      }
    }

    const visible=okName&&okCategory&&okGender&&okWait;
    btn.classList.toggle('picker-hidden', !visible);
    if(visible) visibleCount++;
  });

  const empty=document.querySelector('.picker-player-list');
  if(empty){
    let msg=empty.querySelector('.picker-filter-empty');
    if(!visibleCount){
      if(!msg){msg=document.createElement('div');msg.className='picker-empty picker-filter-empty';empty.appendChild(msg);}
      msg.textContent='No players match the selected filters.';
      msg.style.display='block';
    }else if(msg){
      msg.style.display='none';
    }
  }
}

function setCourtPickerFilter(type,value,button){
  courtPickerFilters[type]=value;
  const group=button?.closest('.picker-filter-row');
  if(group){
    group.querySelectorAll('.picker-filter').forEach(b=>{
      b.classList.toggle('active',
        b.dataset.filterType===type && String(b.dataset.filterValue)===String(value)
      );
    });
  }
  filterCourtPicker();
}

function cancelCourtPicker(courtId){
  const c=court(courtId);
  if(!c||c.playing)return;
  state.selectedCourt=null;
  saveState();
  render();
  toast('Court player picker cancelled.');
}

function cancelReadyMatch(courtId){
  const c=court(courtId);
  if(!c||c.playing||!c.players.length)return;
  c.players.forEach(pid=>{
    const p=player(pid);
    if(p){p.court=null;if(!p.queuedAt)p.queuedAt=Date.now();if(!state.queue.includes(pid))state.queue.push(pid);}
  });
  c.players=[];
  state.selectedCourt=null;
  saveState();
  render();
  toast(`${courtDisplayName(c)} players returned to Queue.`);
}

function announcePlayers(courtId){
  const c=court(courtId); if(!c||c.players.filter(Boolean).length!==courtPlayerLimit(c))return;
  // Using another live action dismisses a pending delete confirmation first.
  const pendingDeleteFooter=document.querySelector(`.live-footer[data-court="${courtId}"].delete-confirming`);
  if(pendingDeleteFooter)cancelDeleteMatch(courtId);
  const names=c.players.map(id=>player(id)).filter(Boolean).map(p=>p.name);
  const team1=isSinglesCourt(c)?names[0]:names.slice(0,2).join(' and ');
  const team2=isSinglesCourt(c)?names[1]:names.slice(2,4).join(' and ');
  const message=`Please Proceed to Court number ${c.number}. ${team1} Versus ${team2}.`;
  if('speechSynthesis' in window){
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(message);
    utterance.rate=0.95;
    window.speechSynthesis.speak(utterance);
  }
  toast(message);
}

function choosePlayerForCourt(playerId,courtId,targetSlotIndex=null){
  const p=player(playerId),c=court(courtId);
  if(!p||!c)return;
  if(c.playing){toast('The match is already LIVE.');return;}
  if(state.matchingMode==='team-bracket'&&!getLockedPartnerId(playerId)){
    toast('Bracket (Fixed Partners) requires every player to lock in a partner before court assignment.');
    return;
  }
  const playerLimit=courtPlayerLimit(c);
  if(c.players.filter(Boolean).length>=playerLimit){toast(`Maximum ${playerLimit} players on a court.`);return;}
  if(p.court){toast(`${p.name} is already on a court.`);return;}

  const hasRequestedSlot=targetSlotIndex!==null&&targetSlotIndex!==undefined;
  let slot=hasRequestedSlot?Number(targetSlotIndex):c.players.findIndex(value=>!value);
  if(!hasRequestedSlot&&slot<0)slot=c.players.length;
  if(!Number.isInteger(slot)||slot<0||slot>=playerLimit){toast('That court slot is not available.');return;}
  if(hasRequestedSlot&&c.players[slot]){toast('That slot is no longer empty. Choose another empty slot.');return;}
  if(isSinglesCourt(c)) {
    if(slot>=playerLimit){toast(`Maximum ${playerLimit} players on a court.`);return;}
    c.players[slot]=playerId; p.court=c.id;
    state.queue=state.queue.filter(x=>Number(x)!==Number(playerId));
    state.selectedCourt=c.players.filter(Boolean).length<playerLimit?c.id:null;
    saveState(); render(); toast(`${p.name} added to ${courtDisplayName(c)}.`); return;
  }
  const partnerId=getLockedPartnerId(playerId);
  const partner=partnerId?player(partnerId):null;
  const partnerAvailable=partner&&state.queue.includes(partnerId)&&!partner.court;
  const teammateSlot=slot%2===0?slot+1:slot-1;
  // A locked player may only enter a court together with their locked partner.
  // Unlocking removes this restriction and lets either player pair freely.
  if(partnerId && !partnerAvailable){
    toast(`${p.name} is locked with ${partner?.name||'their partner'}. Return both players to Queue and place them together, or unlock the pair first.`);return;
  }
  if(partnerAvailable){
    if(teammateSlot<0||teammateSlot>=4||c.players[teammateSlot]){
      toast(`${p.name} is locked with ${partner.name}. Choose an available team pair of court slots.`);return;
    }
    c.players[slot]=playerId;p.court=c.id;
    c.players[teammateSlot]=partnerId;partner.court=c.id;
    state.queue=state.queue.filter(id=>Number(id)!==Number(playerId)&&Number(id)!==Number(partnerId));
    toast(`${p.name} & ${partner.name} added to Court ${c.name} as locked partners.`);
  }else{
    c.players[slot]=playerId; p.court=c.id;
    state.queue=state.queue.filter(x=>x!==playerId);
    toast(`${p.name} added to Court ${c.name}.`);
  }
  state.selectedCourt=c.players.filter(Boolean).length<playerLimit?c.id:null;
  saveState(); render();
}

// Queue picker drag-and-drop uses Pointer Events so mouse, pen, and touch
// share the same drop behavior. A short hold starts touch dragging; a normal
// tap still uses the existing choosePlayerForCourt() click action.
let queuePickerDragState=null;
let queuePickerDragClickSuppressedUntil=0;
let queuePickerDragClickTimer=null;
function queuePickerCopyComputedStyles(source,clone){
  if(!source||!clone)return;
  const sourceNodes=[source,...source.querySelectorAll('*')];
  const cloneNodes=[clone,...clone.querySelectorAll('*')];
  sourceNodes.forEach((sourceNode,index)=>{
    const cloneNode=cloneNodes[index];
    if(!cloneNode)return;
    const computed=window.getComputedStyle(sourceNode);
    for(let propertyIndex=0;propertyIndex<computed.length;propertyIndex++){
      const property=computed[propertyIndex];
      // Keep child elements responsive to the preview's new slot width.
      if(index>0&&(property==='width'||property==='height'))continue;
      cloneNode.style.setProperty(property,computed.getPropertyValue(property),'important');
    }
  });
}
function queuePickerFindVisibleDropSlot(){
  return [...document.querySelectorAll('#courtsList .team-player.tap-slot.empty-slot[data-drop-court][data-drop-slot]')]
    .find(slot=>{
      const rect=slot.getBoundingClientRect();
      return rect.width>0&&rect.height>0&&window.getComputedStyle(slot).display!=='none';
    })||null;
}
function queuePickerSetPreviewWidth(preview,slot,fallbackWidth){
  if(!preview)return;
  const slotWidth=slot?.getBoundingClientRect?.().width||fallbackWidth||0;
  if(!(slotWidth>0))return;
  const width=`${slotWidth}px`;
  preview.style.setProperty('box-sizing','border-box','important');
  preview.style.setProperty('width',width,'important');
  preview.style.setProperty('min-width',width,'important');
  preview.style.setProperty('max-width',width,'important');
  preview.style.setProperty('height','auto','important');
}
function queuePickerSetMatchBeforePreviewHeight(preview,sourceHeight){
  if(!preview)return;
  const height=Number(sourceHeight)||0;
  if(!(height>0))return;
  const heightValue=`${height}px`;
  // Keep the Match Before clone as tall as its real picker-player row.
  preview.style.setProperty('height',heightValue,'important');
  preview.style.setProperty('min-height',heightValue,'important');
  preview.style.setProperty('max-height',heightValue,'important');
  preview.style.setProperty('flex','0 0 auto','important');
}
function queuePickerShowFullMatchBeforePreviewNames(preview){
  if(!preview?.classList.contains('match-before-player'))return;
  const setImportant=(element,styles)=>{
    if(!element)return;
    Object.entries(styles).forEach(([property,value])=>element.style.setProperty(property,value,'important'));
  };
  const info=preview.querySelector('.picker-info');
  const meta=preview.querySelector('.picker-meta');
  const playerName=meta?.querySelector(':scope > b');
  const partnerBadge=meta?.querySelector('.partner-inline-badge');
  const partnerName=partnerBadge?.querySelector('.partner-inline-name');

  // The regular picker intentionally truncates long names. Remove that limit
  // only on the floating Bracket Match Before preview so every name is legible.
  setImportant(info,{
    'min-width':'0',
    'overflow':'visible'
  });
  setImportant(meta,{
    'width':'max-content',
    'min-width':'0',
    'max-width':'none',
    'overflow':'visible',
    'white-space':'nowrap'
  });
  setImportant(playerName,{
    'flex':'0 0 auto',
    'width':'max-content',
    'min-width':'max-content',
    'max-width':'none',
    'overflow':'visible',
    'text-overflow':'clip',
    'white-space':'nowrap'
  });
  // Keep the locked-in partner badge at the same first-name-only value as the picker row.
  setImportant(partnerBadge,{
    'flex':'0 0 auto',
    'width':'max-content',
    'min-width':'max-content',
    'max-width':'none',
    'overflow':'visible',
    'white-space':'nowrap'
  });
  setImportant(partnerName,{
    'flex':'0 0 auto',
    'width':'max-content',
    'min-width':'max-content',
    'max-width':'none',
    'overflow':'visible',
    'text-overflow':'clip',
    'white-space':'nowrap'
  });
}

function queuePickerStartDragPreview(drag){
  if(!drag||drag.dragging)return;
  drag.dragging=true;
  const sourceRect=drag.source.getBoundingClientRect();
  drag.preview=drag.source.cloneNode(true);
  drag.preview.classList.add('queue-picker-drag-preview');
  drag.preview.removeAttribute('id');
  drag.preview.removeAttribute('onclick');
  drag.preview.setAttribute('aria-hidden','true');
  drag.preview.setAttribute('draggable','false');
  // The picker styles are scoped beneath .court-picker, so copy the live
  // computed appearance before moving this clone to document.body.
  queuePickerCopyComputedStyles(drag.source,drag.preview);
  // During drag, show only a compact elapsed-time value on Match Before labels.
  // The original picker row keeps its full descriptive label.
  const dragMatchBeforeLabel=drag.preview.querySelector('.match-before-label.picker-match-before[data-match-before-at]');
  if(dragMatchBeforeLabel){
    dragMatchBeforeLabel.textContent=formatBracketMatchBeforeDragAge(dragMatchBeforeLabel.dataset.matchBeforeAt);
  }
  queuePickerSetPreviewWidth(drag.preview,queuePickerFindVisibleDropSlot(),sourceRect.width);
  if(drag.source.classList.contains('match-before-player')){
    queuePickerShowFullMatchBeforePreviewNames(drag.preview);
    drag.previewHeight=sourceRect.height;
    queuePickerSetMatchBeforePreviewHeight(drag.preview,drag.previewHeight);
  }
  drag.preview.style.setProperty('position','fixed','important');
  drag.preview.style.setProperty('z-index','2147483000','important');
  drag.preview.style.setProperty('pointer-events','none','important');
  drag.preview.style.setProperty('opacity','.98','important');
  document.body.appendChild(drag.preview);
  drag.source.classList.add('queue-picker-drag-source');
  document.body.classList.add('queue-picker-drag-active');
}
function queuePickerUpdateDragPreview(drag,x,y){
  if(!drag)return;
  if(drag.preview){
    // queuePickerCopyComputedStyles() marks copied values as !important.
    // Keep the live pointer coordinates at the same priority so the preview
    // follows the mouse/finger instead of remaining at left/top: auto.
    drag.preview.style.setProperty('left',`${x+14}px`,'important');
    drag.preview.style.setProperty('top',`${y+14}px`,'important');
  }
  const hit=document.elementFromPoint(x,y);
  const target=hit?.closest?.('.team-player.tap-slot.empty-slot[data-drop-court][data-drop-slot]')||null;
  if(drag.dropTarget!==target){
    drag.dropTarget?.classList.remove('queue-drop-target');
    drag.dropTarget=target;
    drag.dropTarget?.classList.add('queue-drop-target');
  }
  if(target&&drag.preview){
    queuePickerSetPreviewWidth(drag.preview,target,drag.source?.getBoundingClientRect?.().width);
    if(drag.source?.classList.contains('match-before-player')){
      queuePickerSetMatchBeforePreviewHeight(drag.preview,drag.previewHeight);
    }
  }
}
function queuePickerFinishDrag(drag){
  if(!drag)return;
  if(drag.holdTimer)clearTimeout(drag.holdTimer);
  drag.source?.classList.remove('queue-picker-drag-source');
  drag.dropTarget?.classList.remove('queue-drop-target');
  drag.preview?.remove();
  document.body.classList.remove('queue-picker-drag-active');
}
function installQueuePickerDragDrop(){
  if(document.documentElement.dataset.queuePickerDragDropReady==='true')return;
  document.documentElement.dataset.queuePickerDragDropReady='true';

  document.addEventListener('pointerdown',event=>{
    const source=event.target?.closest?.('#courtsList .court-picker .picker-player');
    if(!source||source.disabled||event.isPrimary===false||(event.pointerType==='mouse'&&event.button!==0))return;
    if(queuePickerDragState)queuePickerFinishDrag(queuePickerDragState);
    const drag={
      source,
      pointerId:event.pointerId,
      pointerType:event.pointerType||'mouse',
      playerId:Number(source.dataset.playerId),
      startX:event.clientX,
      startY:event.clientY,
      dragging:false,
      moved:false,
      dropTarget:null,
      preview:null,
      holdTimer:null,
      scrolling:false
    };
    queuePickerDragState=drag;
    if(drag.pointerType==='touch'){
      drag.holdTimer=setTimeout(()=>{
        if(queuePickerDragState!==drag)return;
        drag.holdTimer=null;
        queuePickerStartDragPreview(drag);
        queuePickerUpdateDragPreview(drag,drag.startX,drag.startY);
      },420);
    }
  },{passive:true});

  document.addEventListener('pointermove',event=>{
    const drag=queuePickerDragState;
    if(!drag||event.pointerId!==drag.pointerId)return;
    const dx=event.clientX-drag.startX,dy=event.clientY-drag.startY;
    const distance=Math.hypot(dx,dy);
    const threshold=drag.pointerType==='touch'?8:5;
    if(!drag.dragging&&drag.pointerType==='touch'&&distance>=threshold){
      // A moving finger is scrolling the list, not starting a drag.
      if(drag.holdTimer)clearTimeout(drag.holdTimer);
      drag.holdTimer=null;
      drag.scrolling=true;
      return;
    }
    if(!drag.dragging&&distance>=threshold){
      queuePickerStartDragPreview(drag);
    }
    if(drag.dragging&&distance>=threshold){
      drag.moved=true;
      queuePickerUpdateDragPreview(drag,event.clientX,event.clientY);
      event.preventDefault();
    }
  },{passive:false});

  document.addEventListener('pointerup',event=>{
    const drag=queuePickerDragState;
    if(!drag||event.pointerId!==drag.pointerId)return;
    const completedDrag=drag.dragging&&drag.moved;
    const suppressTouchScrollClick=drag.scrolling;
    if(completedDrag)queuePickerUpdateDragPreview(drag,event.clientX,event.clientY);
    const target=drag.dropTarget;
    const playerId=drag.playerId;
    const courtId=target?Number(target.dataset.dropCourt):null;
    const slotIndex=target?Number(target.dataset.dropSlot):null;
    if(completedDrag||suppressTouchScrollClick){
      if(completedDrag){event.preventDefault();event.stopPropagation();}
      queuePickerDragClickSuppressedUntil=Date.now()+700;
      if(queuePickerDragClickTimer)clearTimeout(queuePickerDragClickTimer);
      queuePickerDragClickTimer=setTimeout(()=>{queuePickerDragClickSuppressedUntil=0;},750);
    }
    queuePickerFinishDrag(drag);
    queuePickerDragState=null;
    if(completedDrag&&target&&Number.isFinite(courtId)&&Number.isInteger(slotIndex)){
      choosePlayerForCourt(playerId,courtId,slotIndex);
    }
  },{passive:false});

  const cancelDrag=event=>{
    const drag=queuePickerDragState;
    if(!drag||(event?.pointerId!==undefined&&event.pointerId!==drag.pointerId))return;
    queuePickerFinishDrag(drag);
    queuePickerDragState=null;
  };
  document.addEventListener('pointercancel',cancelDrag,{passive:true});
  window.addEventListener('blur',()=>cancelDrag());
  document.addEventListener('click',event=>{
    if(Date.now()>queuePickerDragClickSuppressedUntil)return;
    if(event.target?.closest?.('.picker-player, .team-player.tap-slot.empty-slot')){
      event.preventDefault();
      event.stopImmediatePropagation();
      queuePickerDragClickSuppressedUntil=0;
      if(queuePickerDragClickTimer)clearTimeout(queuePickerDragClickTimer);
      queuePickerDragClickTimer=null;
    }
  },true);
}
installQueuePickerDragDrop();

function removePlayerFromCourt(playerId,courtId){
  const c=court(courtId), p=player(playerId);
  if(!c||!p||c.playing)return;

  // In Bracket (Fixed Partners), the two locked-in players are one court unit.
  // Removing either slot returns both partners to Queue and leaves both court
  // positions empty, without shifting players across team boundaries.
  const playersToRemove=[p];
  if(isBracketFixedPartnerMode()){
    const partnerId=getLockedPartnerId(playerId);
    const partner=partnerId==null?null:player(partnerId);
    if(partner&&partner!==p)playersToRemove.push(partner);
  }
  const removeIds=new Set(playersToRemove.map(item=>Number(item.id)));
  const affectedCourts=(Array.isArray(state.courts)?state.courts:[]).filter(matchCourt=>
    (Array.isArray(matchCourt?.players)?matchCourt.players:[]).some(id=>removeIds.has(Number(id)))
  );
  // Never pull a locked partner out from an already-playing court.
  if(affectedCourts.some(matchCourt=>matchCourt.playing)){
    toast('Cannot remove this locked-in pair while either partner is playing.');
    return;
  }

  // Clear the selected player and, in Bracket mode, their locked partner from
  // any non-playing court they occupy. Keep null slots in place.
  affectedCourts.forEach(matchCourt=>{
    matchCourt.players=matchCourt.players.map(id=>removeIds.has(Number(id))?null:id);
  });
  playersToRemove.forEach(returnedPlayer=>{
    returnedPlayer.court=null;
    if(!returnedPlayer.queuedAt)returnedPlayer.queuedAt=Date.now();
    if(!state.queue.some(id=>Number(id)===Number(returnedPlayer.id)))state.queue.push(returnedPlayer.id);
  });

  state.selectedCourt=c.id;
  saveState(); render();
  toast(playersToRemove.length>1
    ?`${playersToRemove.map(item=>item.name).join(' & ')} returned to Queue together.`
    :`${p.name} returned to Queue.`);
}

function mixCourt(id){
  const c=court(id); if(!c || (!c.playing && c.players.filter(Boolean).length!==courtPlayerLimit(c)))return;
  if(isCourtMixActionDisabled(c)){
    toast('Mix Teams is disabled in Bracket mode so locked partners stay together.');
    return;
  }
  if(isSinglesCourt(c)){
    if(c.players.length<2)return;
    [c.players[0],c.players[1]]=[c.players[1],c.players[0]];
    c.scores=[0,0]; saveState(); render(); toast(`${courtDisplayName(c)}: sides swapped.`); return;
  }
  // Using another live action dismisses a pending delete confirmation first.
  const pendingDeleteFooter=document.querySelector(`.live-footer[data-court="${id}"].delete-confirming`);
  if(pendingDeleteFooter)cancelDeleteMatch(id);
  // The manual MIX TEAMS action intentionally mixes all four court players,
  // even when a locked-in pair exists. Lock-in rules still apply to queue
  // selection and auto-match; this button is an explicit manual override.
  const mixedPlayers=c.players.slice();
  for(let i=mixedPlayers.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [mixedPlayers[i],mixedPlayers[j]]=[mixedPlayers[j],mixedPlayers[i]];
  }
  // Avoid a no-op shuffle when possible so the button visibly mixes teams.
  if(mixedPlayers.length===4 && mixedPlayers.every((pid,i)=>Number(pid)===Number(c.players[i]))){
    [mixedPlayers[0],mixedPlayers[2]]=[mixedPlayers[2],mixedPlayers[0]];
  }
  c.players=mixedPlayers;
  c.scores=[0,0];
  saveState(); render();
  toast(`Court ${c.name}: teams mixed.`);
}

function getEventRaceTarget(){
  const target=Number(state.eventRules?.target);
  return [11,15,21].includes(target)?target:11;
}

function scoreInputs(id){return [...document.querySelectorAll(`.score-input[data-court="${id}"]`)];}

function selectCourtScoreInput(input){
  if(!input||typeof input.select!=='function')return;
  try{input.select();}catch(e){}
}

function handleCourtScoreInput(input,id){
  const c=court(id);
  if(!input||!c)return;
  const target=getEventRaceTarget();
  const digits=String(input.value??'').replace(/\D/g,'').slice(0,2);
  const normalized=digits===''?'':String(Math.min(target,Number(digits)||0));
  if(input.value!==normalized)input.value=normalized;
  updateSubmitState(id);
}

function isRaceScoreComplete(nums,target=getEventRaceTarget()){
  if(!Array.isArray(nums)||nums.length!==2)return false;
  if(!nums.every(number=>Number.isInteger(number)&&number>=0&&number<=target))return false;
  // Exactly one side must reach the selected Race to target. The opponent's
  // score must remain below that target; tied target scores are not finished.
  return nums.filter(number=>number===target).length===1;
}

function scoreState(id){
  const values=scoreInputs(id).map(input=>input.value.trim());
  const nums=values.map(value=>value===''?0:Number(value));
  const target=getEventRaceTarget();
  const valid=nums.length===2&&nums.every(number=>Number.isInteger(number)&&number>=0&&number<=target);
  const hasScore=nums.some(number=>number>0);
  const tie=nums.length===2&&nums[0]===nums[1];
  const reachedTarget=isRaceScoreComplete(nums,target);
  return {nums,valid,hasScore,tie,reachedTarget,canSubmit:valid&&hasScore&&!tie&&reachedTarget};
}

function updateSubmitState(id){
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  const s=scoreState(id);
  const c=court(id);
  if(c && s.nums.length===2 && s.valid){c.scores=[s.nums[0],s.nums[1]]; saveState();}
  const validScore=s.canSubmit;
  const currentScore=`${s.nums[0]}-${s.nums[1]}`;

  // If the score changes while the Submit Score confirmation is open,
  // automatically close the confirmation and return to the normal footer.
  if(footer?.classList.contains('submit-confirming')){
    const confirmedScore=footer.dataset.confirmScore||'';
    if(confirmedScore!==currentScore){
      footer.classList.remove('submit-confirming');
      footer.dataset.confirmScore='';
      footer.innerHTML=`<button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button>${courtMixActionButtonMarkup(c)}<button class="submit-score" data-court="${c.id}" onclick="requestSubmitScore(${c.id})" ${validScore?'':'disabled'}>Submit Score</button>`;
      return;
    }
  }

  const btn=footer?.querySelector(`.submit-score[data-court="${id}"]`);
  if(!btn)return;

  // A cancelled confirmation keeps Submit Score disabled until the score is changed.
  const cancelledScore=btn.dataset.cancelledScore||'';
  const sameCancelledScore=cancelledScore!=='' && cancelledScore===currentScore;
  if(sameCancelledScore){
    btn.disabled=true;
  }else{
    if(cancelledScore && cancelledScore!==currentScore) btn.dataset.cancelledScore='';
    btn.disabled=!validScore;
  }

}

function setScore(id,team,delta){
  const c=court(id); if(!c||!c.playing)return;
  const input=document.querySelector(`.score-input[data-court="${id}"][data-team="${team}"]`);
  if(!input)return;
  const target=getEventRaceTarget();
  const current=Math.max(0,parseInt(input.value||'0',10)||0);
  input.value=Math.min(target,Math.max(0,current+delta));
  c.scores[team-1]=Number(input.value);
  // updateSubmitState persists the normalized two-sided score once.
  updateSubmitState(id);
}

// Score +/- controls: one immediate step on tap, then rapid repeat while held.
(function setupCourtScorePressControls(){
  if(window.__PPM_COURT_SCORE_PRESS_BOUND__)return;
  window.__PPM_COURT_SCORE_PRESS_BOUND__=true;

  const selector='.score-control > button.score-long-press';
  const repeatStartDelay=350;
  const repeatEvery=110;
  let activeButton=null;
  let activePointerId=null;
  let activeKey=null;
  let repeatStartTimer=null;
  let repeatTimer=null;

  function adjustScore(button){
    if(!button || !button.isConnected)return;
    const courtId=Number(button.dataset.court);
    const team=Number(button.dataset.team);
    const delta=Number(button.dataset.delta);
    if(!Number.isFinite(courtId) || ![1,2].includes(team) || ![-1,1].includes(delta))return;
    setScore(courtId,team,delta);
  }

  function stopPress(pointerId=null,key=null){
    if(pointerId!==null && pointerId!==activePointerId)return;
    if(key!==null && key!==activeKey)return;
    if(repeatStartTimer!==null){window.clearTimeout(repeatStartTimer);repeatStartTimer=null;}
    if(repeatTimer!==null){window.clearInterval(repeatTimer);repeatTimer=null;}
    activeButton=null;
    activePointerId=null;
    activeKey=null;
  }

  function startPress(button,pointerId=null,key=null){
    if(!button || button.disabled || !button.isConnected)return;
    stopPress();
    activeButton=button;
    activePointerId=pointerId;
    activeKey=key;

    // A normal click still changes the score exactly once, immediately.
    adjustScore(button);

    // Holding the control starts a faster, repeating score adjustment.
    repeatStartTimer=window.setTimeout(()=>{
      repeatStartTimer=null;
      if(activeButton!==button || !button.isConnected)return;
      repeatTimer=window.setInterval(()=>{
        if(activeButton!==button || !button.isConnected){stopPress();return;}
        adjustScore(button);
      },repeatEvery);
    },repeatStartDelay);
  }

  document.addEventListener('pointerdown',event=>{
    const button=event.target?.closest?.(selector);
    if(!button || event.isPrimary===false || (event.pointerType==='mouse' && event.button!==0))return;
    if(event.cancelable)event.preventDefault();
    try{button.setPointerCapture(event.pointerId);}catch(_){ }
    startPress(button,event.pointerId);
  },true);
  document.addEventListener('pointerup',event=>stopPress(event.pointerId),true);
  document.addEventListener('pointercancel',event=>stopPress(event.pointerId),true);
  document.addEventListener('lostpointercapture',event=>stopPress(event.pointerId),true);
  document.addEventListener('contextmenu',event=>{
    if(event.target?.closest?.(selector))event.preventDefault();
  },true);

  // Keyboard users get the same one-step tap and press-and-hold repeat behavior.
  document.addEventListener('keydown',event=>{
    const button=event.target?.closest?.(selector);
    if(!button || ![' ','Enter'].includes(event.key) || event.repeat)return;
    if(event.cancelable)event.preventDefault();
    startPress(button,null,event.key);
  },true);
  document.addEventListener('keyup',event=>{
    if([' ','Enter'].includes(event.key) && activeButton && event.target===activeButton){
      stopPress(null,event.key);
    }
  },true);
  window.addEventListener('blur',()=>stopPress());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPress();});
})();

function toggleCourtExpand(courtId){
  const c=court(courtId);
  const playerIds=Array.isArray(c?.players)?c.players:[];
  if(!c||!playerIds.some(id=>player(id)))return;
  openCourtPlayersModal(courtId);
}

function openCourtPlayersModal(courtId){
  const c=court(courtId);
  if(!c)return;
  const ps=(c.players||[]).map(player).filter(Boolean);
  const body=$('courtPlayersModalBody');
  if(!body)return;

  const target=Number(c.target)||11;
  const winBy=Number(c.winBy)||1;
  const playerLimit=courtPlayerLimit(c);
  const singlesMode=isSinglesCourt(c);
  const [team1Players,team2Players]=courtTeamPlayers(c);
  const isWaitingCourt=!!c.waitingOnly;
  const started=c.playing&&c.start ? elapsed(c.start) : (isWaitingCourt ? '0:00' : '--');
  const courtName=isWaitingCourt ? 'Court #' : courtDisplayName(c);
  const genderIcon=p=>genderSvgIcon(p?.gender);
  const courtStats=getRankingStats();
  const playerCard=(p,index)=>{
    if(!p)return `<div class="court-lineup-player court-lineup-empty"><span class="court-lineup-avatar">${index+1}</span><div class="court-lineup-player-info"><b>Open slot</b></div></div>`;
    const category=String(p.category||'CAT').toUpperCase();
    const categoryClass=category.toLowerCase().replace(/[^a-z0-9_-]/g,'');
    const genderClass=p.gender==='Female'?'female':'male';
    return `<div class="court-lineup-player">
      <span class="court-lineup-avatar ${genderClass}">${playerAvatarMarkup(p,'profile-avatar-image')}</span>
      <div class="court-lineup-player-info">
        <div class="court-lineup-name"><b>${displayPlayerNameMarkup(p)}</b><span class="court-lineup-gender ${genderClass}">${genderIcon(p)}</span><span class="court-lineup-category skill-${categoryClass}">${esc(category)}</span></div>
      </div>
    </div>`;
  };
  const detailPlayerRow=(p,teamClass)=>{
    if(!p)return '';
    const st=courtStats.get(p.id)||{wins:0,losses:0};
    const category=String(p.category||'CAT');
    const categoryClass=p.category?`skill-${String(p.category).toLowerCase().replace(/[^a-z0-9_-]/g,'')}`:'';
    return `<div class="detail-player-row ${teamClass}"><span class="dot"></span><div class="detail-player-info"><b>${displayPlayerNameMarkup(p)}</b><span class="detail-row-gender ${p.gender==='Female'?'female':'male'}" aria-label="${esc(p.gender||'Unknown')}">${genderIcon(p)}</span><span class="mini-badge ${categoryClass}">${esc(category)}</span></div><small>${Number(st.wins)||0}W · ${Number(st.losses)||0}L</small></div>`;
  };

  const lineupSlots=[0,1,2,3].map(i=>player(c.players[i]));
  const team1Cards=singlesMode?playerCard(team1Players[0],0):`${playerCard(lineupSlots[0],0)}${playerCard(lineupSlots[1],1)}`;
  const team2Cards=singlesMode?playerCard(team2Players[0],1):`${playerCard(lineupSlots[2],2)}${playerCard(lineupSlots[3],3)}`;
  body.innerHTML=`
    <div class="court-lineup-top">
      <div class="court-lineup-title"><span class="court-lineup-court-icon" aria-hidden="true">🏟️</span><b>${esc(courtName)}</b></div>
      <div class="court-lineup-count ${isWaitingCourt?'waiting':(c.playing?'playing':'ready')}"><span class="court-lineup-dot"></span><span>${isWaitingCourt?'Waiting':(c.playing?'Playing':'Ready')}</span><b>${ps.length}/${playerLimit}</b></div>
    </div>
    <div class="court-lineup-divider"></div>
    <div class="court-lineup-meta">
      <span class="court-lineup-time ${isWaitingCourt?'waiting':''}" id="courtLineupTime-${c.id}">${esc(started)}</span>
      <span class="court-lineup-rule">To ${target} (win by ${winBy})</span>
    </div>
    <div class="court-lineup-divider"></div>
    <div class="court-lineup-teams">
      <div class="court-lineup-team">
        ${team1Cards}
      </div>
      <div class="court-lineup-vs">VS</div>
      <div class="court-lineup-team">
        ${team2Cards}
      </div>
    </div>
    <div class="detail-players court-lineup-detail-players"><h4>PLAYERS</h4>${team1Players.map(p=>detailPlayerRow(p,'team-one-dot')).join('')}${team2Players.map(p=>detailPlayerRow(p,'team-two-dot')).join('')}</div>
    <div class="court-lineup-footer"><button class="court-lineup-close" type="button" onclick="closeCourtPlayersModal()">Close</button></div>
  `;
  body.dataset.courtId=String(c.id);
  $('courtPlayersModal').classList.remove('hidden');
  updateCourtPlayersModalTimer(c.id);
}
function courtLineupTimerClass(start){
  if(!start)return 'timer-blue';
  const sec=Math.max(0,Math.floor((Date.now()-new Date(start).getTime())/1000));
  if(sec>=900)return 'timer-red';
  if(sec>=600)return 'timer-amber';
  return 'timer-blue';
}

function updateCourtPlayersModalTimer(courtId){
  const c=court(courtId);
  if(!c)return;
  const timeEl=$(`courtLineupTime-${c.id}`);
  if(!timeEl)return;
  if(c.waitingOnly){
    if(timeEl.textContent!=='0:00')timeEl.textContent='0:00';
    if(!timeEl.classList.contains('waiting')){
      timeEl.classList.remove('timer-blue','timer-amber','timer-red');
      timeEl.classList.add('waiting');
    }
    return;
  }
  if(!c.playing)return;
  const nextTime=elapsed(c.start);
  if(timeEl.textContent!==nextTime)timeEl.textContent=nextTime;
  const nextTone=courtLineupTimerClass(c.start);
  if(!timeEl.classList.contains(nextTone)){
    timeEl.classList.remove('waiting','timer-blue','timer-amber','timer-red');
    timeEl.classList.add(nextTone);
  }
}

function closeCourtPlayersModal(){
  $('courtPlayersModal').classList.add('hidden');
}

function renderExpandedCourtPlayers(c){
  return '';
}

function requestSubmitScore(id){
  if(!state.recordScores)return;
  const c=court(id); if(!c||!c.playing)return;
  const s=scoreState(id);
  if(!s.hasScore){toast('Enter a score before submitting.');return;}
  if(!s.valid){toast('Scores must be whole numbers.');return;}
  if(s.tie){toast('Scores cannot be tied.');return;}
  if(!s.reachedTarget){toast(`One team must reach Race to ${getEventRaceTarget()} before submitting.`);return;}

  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  const btn=footer?.querySelector(`.submit-score[data-court="${id}"]`);
  if(!footer||!btn)return;

  const currentScore=`${s.nums[0]}-${s.nums[1]}`;

  // First click opens the inline Submit Score confirmation note.
  if(btn.dataset.confirming!=='true'){
    btn.dataset.confirming='true';
    btn.dataset.confirmScore=currentScore;
    footer.classList.add('submit-confirming');
    footer.dataset.confirmScore=currentScore;
    footer.innerHTML=`
      <button class="cancel-match delete-match-disabled" type="button" disabled aria-disabled="true">Delete Match</button>
      <button class="mix-live mix-live-disabled" type="button" disabled aria-disabled="true">${courtMixActionLabel(c)}</button>
      <button class="submit-score submit-score-disabled" data-court="${c.id}" type="button" disabled aria-disabled="true">Submit Score</button>
      <div class="submit-score-note">
        <span>Submit this score? This will end the live match.</span>
        <div class="submit-score-note-actions">
          <button class="submit-score-confirm-btn" type="button" onclick="confirmSubmitScore(${id})">Confirm</button>
          <button class="submit-score-cancel-btn" type="button" onclick="cancelSubmitScore(${id})">Cancel</button>
        </div>
      </div>`;
    return;
  }
}

function cancelSubmitScore(id){
  const c=court(id); if(!c||!c.playing)return;
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!footer)return;
  footer.classList.remove('submit-confirming');
  footer.innerHTML=`<button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button>${courtMixActionButtonMarkup(c)}<button class="submit-score" data-court="${c.id}" onclick="requestSubmitScore(${c.id})" disabled>Submit Score</button>`;
  updateSubmitState(id);
}

function confirmSubmitScore(id){
  const c=court(id); if(!c||!c.playing)return;
  const s=scoreState(id);
  const currentScore=`${s.nums[0]}-${s.nums[1]}`;
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!footer)return;
  const scoreAtConfirmation=footer.dataset.confirmScore || currentScore;
  if(scoreAtConfirmation!==currentScore){
    footer.classList.remove('submit-confirming');
    updateSubmitState(id);
    toast('Score changed. Please confirm the new score.');
    return;
  }
  submitScore(id);
}

function syncAutoPromoteWaitingCourtsToggle(){
  const button=$('autoPromoteWaitingCourtsBtn');
  if(!button)return;
  const enabled=state.autoPromoteWaitingCourts!==false;
  button.classList.toggle('is-on',enabled);
  button.classList.toggle('is-off',!enabled);
  button.setAttribute('aria-pressed',String(enabled));
  button.setAttribute('aria-label',`Thunder ${enabled?'On':'Off'} — automatic Up Next court promotion`);
  button.title=`Automatic Up Next → Ready Court: ${enabled?'On':'Off'}`;
  const label=button.querySelector('.thunder-toggle-label');
  if(label)label.textContent=enabled?'On':'Off';
}

function toggleAutoPromoteWaitingCourts(){
  const enabled=state.autoPromoteWaitingCourts===false;
  state.autoPromoteWaitingCourts=enabled;
  let promoted=null;
  if(enabled){
    const nextAvailable=state.courts
      .filter(c=>!c.waitingOnly&&!c.playing&&c.players.filter(Boolean).length===0)
      .sort((a,b)=>(Number(a.number)||9999)-(Number(b.number)||9999))[0];
    if(nextAvailable)promoted=promoteWaitingCourtTo(nextAvailable.id);
  }
  saveState();
  render();
  if(!enabled){
    toast('Thunder Off — Up Next courts will stay in the Waiting Court queue.');
  }else if(promoted){
    toast(`Thunder On — the next Up Next group moved to ${courtDisplayName(promoted)}.`);
  }else{
    toast('Thunder On — the next Up Next group will move when a Ready Court is empty.');
  }
}

function promoteWaitingCourtTo(courtId){
  if(state.autoPromoteWaitingCourts===false)return false;
  const preferred=court(courtId);
  // Waiting Courts are queue/holding slots. Once a playing court finishes,
  // promote the next waiting group as soon as it has at least one player.
  // Any group size (1/4 through 4/4 in Doubles, or 1/2 through 2/2 in Singles)
  // moves into the available regular Ready Court so matchmaking can continue.
  // The normal Ready Court controls and startMatch() keep START MATCHMAKING
  // disabled until every required player slot is filled.
  const available=state.courts
    .filter(c=>!c.waitingOnly && !c.playing && c.players.filter(Boolean).length===0)
    .sort((a,b)=>(Number(a.number)||9999)-(Number(b.number)||9999));
  if(!available.length)return false;

  const active=preferred && !preferred.waitingOnly && !preferred.playing && preferred.players.filter(Boolean).length===0
    ? preferred
    : available[0];

  const waiting=state.courts
    .filter(c=>c.waitingOnly && !c.playing && c.players.filter(Boolean).length>=1)
    .sort((a,b)=>(Number(a.waitingOrder)||9999)-(Number(b.waitingOrder)||9999))[0];
  if(!waiting)return false;

  // Keep the original slot positions. Filtering Boolean() here would shift
  // players across teams when a waiting group has an empty slot in the middle.
  const players=waiting.players.slice(0,courtPlayerLimit(waiting));
  active.type=waiting.type||state.eventRules?.type||'Doubles';
  active.target=Number(state.eventRules?.target)||Number(active.target)||11;
  active.winBy=Number(state.eventRules?.winBy)||Number(active.winBy)||1;
  active.players=players;
  active.playing=false;
  active.start=null;
  active.scores=[0,0];

  players.forEach(pid=>{
    if(pid==null)return;
    const p=player(pid);
    if(p){
      p.court=active.id;
      state.queue=state.queue.filter(x=>Number(x)!==Number(pid));
    }
  });

  // The waiting slot is consumed after its group moves to a real Ready Court,
  // even when the group still needs players to complete matchmaking.
  state.courts=state.courts.filter(x=>x.id!==waiting.id);

  // Keep remaining waiting slots compact and ordered.
  const remainingWaiting=state.courts
    .filter(c=>c.waitingOnly)
    .sort((a,b)=>(Number(a.waitingOrder)||9999)-(Number(b.waitingOrder)||9999));
  remainingWaiting.forEach((c,index)=>{
    c.waitingOrder=index+1;
    c.name=`Waiting Court #${index+1}`;
  });
  state.nextWaitingCourt=remainingWaiting.length+1;

  state.selectedCourt=null;
  return active;
}

function submitScore(id){
  if(!state.recordScores)return;
  const c=court(id); if(!c||!c.playing||c.players.filter(Boolean).length!==courtPlayerLimit(c))return;
  const s=scoreState(id);
  if(!s.hasScore){toast('SUBMIT is locked. Enter a score first.');return;}
  if(!s.valid){toast('Scores must be whole numbers.');return;}
  if(s.tie){toast('Scores cannot be tied.');return;}
  if(!s.reachedTarget){toast(`One team must reach Race to ${getEventRaceTarget()} before submitting.`);return;}
  const winningTeam=s.nums[0]>s.nums[1]?1:2;
  completeMatchResult(id,winningTeam,s.nums);
}

function recordMatchWin(id,winningTeam){
  if(state.recordScores)return;
  const c=court(id);
  if(!c||!c.playing||c.players.filter(Boolean).length!==courtPlayerLimit(c))return;
  const teamNumber=Number(winningTeam);
  if(teamNumber!==1&&teamNumber!==2)return;

  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!footer||footer.classList.contains('win-confirming'))return;
  if(footer.classList.contains('delete-confirming'))cancelDeleteMatch(id);

  const teamLabel=isSinglesCourt(c)?`Player ${teamNumber}`:`Team ${teamNumber}`;
  footer.classList.add('win-confirming');
  footer.dataset.pendingWinTeam=String(teamNumber);
  footer.innerHTML=`
    <button class="cancel-match delete-match-disabled" type="button" disabled aria-disabled="true">Delete Match</button>
    <div class="live-actions live-actions-win-only"><div class="mix-action-wrap"><button class="mix-live mix-live-disabled" type="button" disabled aria-disabled="true">${courtMixActionLabel(c)}</button></div></div>
    <div class="submit-score-note win-match-note">
      <span>Record ${teamLabel} as the winner? This will end the live match.</span>
      <div class="submit-score-note-actions">
        <button class="submit-score-confirm-btn" type="button" onclick="confirmRecordMatchWin(${id})">Confirm</button>
        <button class="submit-score-cancel-btn" type="button" onclick="cancelRecordMatchWin(${id})">Cancel</button>
      </div>
    </div>`;

  const courtCard=footer.closest('.court-card');
  courtCard?.querySelectorAll('.team-win-btn').forEach(button=>{
    button.disabled=true;
    button.setAttribute('aria-disabled','true');
  });
}

function confirmRecordMatchWin(id){
  if(state.recordScores)return;
  const c=court(id);
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!c||!c.playing||c.players.filter(Boolean).length!==courtPlayerLimit(c)||!footer?.classList.contains('win-confirming'))return;
  const teamNumber=Number(footer.dataset.pendingWinTeam);
  if(teamNumber!==1&&teamNumber!==2)return;
  completeMatchResult(id,teamNumber,null);
}

function cancelRecordMatchWin(id){
  const c=court(id);
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!c||!c.playing||!footer?.classList.contains('win-confirming'))return;
  restoreWinOnlyFooter(c,footer);
}

function restoreWinOnlyFooter(c,footer){
  if(!c||!footer)return;
  footer.classList.remove('delete-confirming','win-confirming');
  footer.classList.add('win-only-footer');
  footer.dataset.pendingWinTeam='';
  footer.innerHTML=`<button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button><div class="live-actions live-actions-win-only"><div class="mix-action-wrap">${courtMixActionButtonMarkup(c)}</div></div>`;
  const courtCard=footer.closest('.court-card');
  courtCard?.querySelectorAll('.team-win-btn').forEach(button=>{
    button.disabled=false;
    button.removeAttribute('aria-disabled');
  });
}

function completeMatchResult(id,winningTeamNumber,recordedScores=null){
  const c=court(id); if(!c||!c.playing||c.players.filter(Boolean).length!==courtPlayerLimit(c))return;
  const [team1,team2]=courtTeamPlayers(c);
  const playersPerTeam=isSinglesCourt(c)?1:2;
  if(team1.length!==playersPerTeam||team2.length!==playersPerTeam){toast(`All ${courtPlayerLimit(c)} match players must be present.`);return;}
  const winningTeam=winningTeamNumber===1?team1:team2;
  const losingTeam=winningTeamNumber===1?team2:team1;
  const winningNames=winningTeam.map(p=>p.name).join(' & ');
  const losingNames=losingTeam.map(p=>p.name).join(' & ');
  const completedMatchingMode=String(c.matchingMode||state.matchingMode||'balanced');
  winningTeam.forEach(p=>p.wins++);
  const endedAt=new Date();
  // Save the active event rule with the completed match, rather than a stale target.
  const savedRaceTarget=[11,15,21].includes(Number(state.eventRules?.target))
    ? Number(state.eventRules.target) : (Number(c.target)||11);
  c.target=savedRaceTarget;
  const team1Names=team1.map(p=>p.name), team2Names=team2.map(p=>p.name);
  state.logs.push({
    id:state.nextLog++, court:c.name, courtNumber:c.number,
    winner:winningNames, loser:losingNames,
    score:Array.isArray(recordedScores)?`${recordedScores[0]}-${recordedScores[1]}`:null,
    recordingMode:Array.isArray(recordedScores)?'score':'win-only',
    winnerTeam:winningTeamNumber,
    team1Ids:team1.map(p=>p.id), team2Ids:team2.map(p=>p.id),
    team1Names, team2Names,
    team1Players:team1.map(p=>({id:p.id,registeredCloudId:p.registeredCloudId||p.registrationCloudId||'',ppmId:p.ppmId||p.registeredPlayerId||'',name:p.name,nickname:p.nickname||'',gender:p.gender||'',category:p.category||'',duprId:p.duprId||p.duprID||p.dupr_id||p.dupr||'',queuedAt:p.queuedAt||playerCheckInValue(p)||null,checkInTimestamp:playerCheckInValue(p)})),
    team2Players:team2.map(p=>({id:p.id,registeredCloudId:p.registeredCloudId||p.registrationCloudId||'',ppmId:p.ppmId||p.registeredPlayerId||'',name:p.name,nickname:p.nickname||'',gender:p.gender||'',category:p.category||'',duprId:p.duprId||p.duprID||p.dupr_id||p.dupr||'',queuedAt:p.queuedAt||playerCheckInValue(p)||null,checkInTimestamp:playerCheckInValue(p)})),
    startedAt:c.start, endedAt:endedAt.toISOString(), duration:elapsed(c.start), target:savedRaceTarget, type:isSinglesCourt(c)?'Singles':'Doubles', matchingMode:completedMatchingMode, sessionName:state.sessionName||'', duprMatch:!!state.duprMatch, scoreType:savedRaceTarget===21?'Rally':'Sideout'
  });
  if(completedMatchingMode==='team-bracket')refreshAutomaticTournamentPodium({force:true});

  c.players.forEach(pid=>{
    const p=player(pid);
    if(p){p.court=null;p.queuedAt=p.queuedAt||Date.now();p.waitingSince=Date.now();if(!state.queue.includes(pid))state.queue.push(pid)}
  });
  c.players=[]; c.playing=false; c.start=null; c.scores=[0,0];
  c.type=state.eventRules?.type==='Singles'?'Singles':'Doubles';
  c.matchingMode=null;
  state.selectedCourt=null;

  const promoted=promoteWaitingCourtTo(c.id);
  saveState(); render();
  const scoreText=Array.isArray(recordedScores)?` (${recordedScores[0]}–${recordedScores[1]})`:'';
  if(promoted){
    const promotedCount=promoted.players.filter(Boolean).length;
    const promotedLimit=courtPlayerLimit(promoted);
    toast(`${winningNames} won${scoreText}! +1 win each. Next Up Next group moved to ${courtDisplayName(promoted)} (${promotedCount}/${promotedLimit}) — fill any open slots before START MATCHMAKING.`);
  }else{
    toast(`${winningNames} won${scoreText}! Result recorded.`);
  }
}

function startMatch(id){
  const c=court(id); if(!c)return;
  if(c.waitingOnly){toast(state.autoPromoteWaitingCourts===false?`${courtDisplayName(c)} is a Waiting Court. Thunder is Off, so it will stay here until automatic promotion is turned On.`:`${courtDisplayName(c)} is a Waiting Court. It will move to the next available matchmaking court automatically.`);return;}
  if(c.players.filter(Boolean).length!==courtPlayerLimit(c)){toast(`Choose exactly ${courtPlayerLimit(c)} players before starting matchmaking.`);return;}
  if(state.matchingMode==='team-bracket'){
    if(state.eventRules?.type==='Singles'||isSinglesCourt(c)){
      toast('Bracket (Fixed Partners) is for Doubles matches only.');
      return;
    }
    const ids=c.players.slice(0,4).map(Number);
    const idSet=new Set(ids);
    const pairKeys=ids.map(playerId=>{
      const partnerId=getLockedPartnerId(playerId);
      if(partnerId==null||!idSet.has(Number(partnerId)))return null;
      const partnerIndex=ids.findIndex(value=>value===Number(partnerId));
      if(partnerIndex<0||Math.floor(ids.indexOf(playerId)/2)!==Math.floor(partnerIndex/2))return null;
      return [playerId,Number(partnerId)].sort((a,b)=>a-b).join('|');
    });
    if(pairKeys.some(key=>!key)||new Set(pairKeys).size!==2){
      toast('Bracket mode needs two complete locked partner teams on the court before START MATCH.');
      return;
    }
  }
  // Snapshot the current top-bar rules when this match starts.
  c.target=[11,15,21].includes(Number(state.eventRules?.target))?Number(state.eventRules.target):(Number(c.target)||11);
  c.winBy=[1,2,3].includes(Number(state.eventRules?.winBy))?Number(state.eventRules.winBy):(Number(c.winBy)||1);
  c.type=state.eventRules?.type==='Singles'?'Singles':'Doubles';
  c.matchingMode=state.matchingMode||'balanced';
  c.playing=true; c.start=new Date(); c.scores=[0,0];
  if(state.selectedCourt===id)state.selectedCourt=null;
  saveState(); render(); toast(`${courtDisplayName(c)} is now LIVE.`);
}

function requestCancelMatch(id){
  const c=court(id); if(!c||!c.playing)return;
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!footer)return;
  footer.classList.add('delete-confirming');
  // Keep the original action buttons in place while showing the confirmation.
  // This prevents the footer grid from changing widths during confirmation.
  const actionButtons=state.recordScores
    ? `<button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button>${courtMixActionButtonMarkup(c)}<button class="submit-score" data-court="${c.id}" onclick="requestSubmitScore(${c.id})" disabled>Submit Score</button>`
    : `<button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button><div class="live-actions live-actions-win-only"><div class="mix-action-wrap">${courtMixActionButtonMarkup(c)}</div></div>`;
  footer.innerHTML=`${actionButtons}
    <div class="delete-match-note">
      <span>Delete this match? Players will be returned to the queue.</span>
      <div class="delete-match-note-actions">
        <button class="delete-match-confirm-btn" type="button" onclick="confirmCancelMatch(${id})">Confirm</button>
        <button class="delete-match-cancel-btn" type="button" onclick="cancelDeleteMatch(${id})">Cancel</button>
      </div>
    </div>`;
}

function cancelDeleteMatch(id){
  const c=court(id); if(!c||!c.playing)return;
  const footer=document.querySelector(`.live-footer[data-court="${id}"]`);
  if(!footer)return;
  footer.classList.remove('delete-confirming');
  if(state.recordScores){
    const s=scoreState(id);
    const canSubmit=s.valid && s.hasScore && !s.tie;
    footer.classList.remove('win-only-footer');
    footer.innerHTML=`<button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button>${courtMixActionButtonMarkup(c)}<button class="submit-score" data-court="${c.id}" onclick="requestSubmitScore(${c.id})" ${canSubmit?'':'disabled'}>Submit Score</button>`;
  }else{
    restoreWinOnlyFooter(c,footer);
  }
}
function confirmCancelMatch(id){
  const c=court(id); if(!c||!c.playing)return;
  cancelMatch(id);
}

function cancelMatch(id){
  const c=court(id); if(!c||!c.playing)return;
  c.players.forEach(pid=>{
    const p=player(pid);
    if(p){p.court=null;p.queuedAt=p.queuedAt||Date.now();p.waitingSince=Date.now();if(!state.queue.includes(pid))state.queue.push(pid)}
  });
  c.players=[]; c.playing=false; c.start=null; c.scores=[0,0];
  c.type=state.eventRules?.type==='Singles'?'Singles':'Doubles';
  c.matchingMode=null;
  state.selectedCourt=null;
  saveState(); render(); toast(`${courtDisplayName(c)} match cancelled. Players returned to Queue.`);
}

function requestRemoveCourt(id){
  const c=court(id); if(!c)return;
  if(c.playing){toast('Finish or cancel the LIVE match before removing the court.');return;}
  if(state.pendingRemoveCourt===id){
    removeCourtNow(id);
    return;
  }
  state.pendingRemoveCourt=id;
  render();
}

function cancelRemoveCourt(id){
  if(state.pendingRemoveCourt!==id)return;
  state.pendingRemoveCourt=null;
  render();
}

function removeCourtNow(id){
  const c=court(id); if(!c)return;
  state.pendingRemoveCourt=null;
  if(c.playing){toast('Finish or cancel the LIVE match before removing the court.');return;}
  c.players.forEach(pid=>{
    const p=player(pid);
    if(p){p.court=null;if(!p.queuedAt)p.queuedAt=Date.now();if(!state.queue.includes(pid))state.queue.push(pid)}
  });
  state.courts=state.courts.filter(x=>x.id!==id);
  if(state.selectedCourt===id)state.selectedCourt=null;
  saveState(); render(); toast(`${courtDisplayName(c)} removed.`);
}

function timerToneClass(start){
  if(!start)return 'timer-normal';
  const sec=Math.max(0,Math.floor((Date.now()-new Date(start).getTime())/1000));
  if(sec>=900)return 'timer-red';
  if(sec>=600)return 'timer-yellow';
  return 'timer-normal';
}

function elapsed(start){
  if(!start)return '00:00';
  const sec=Math.max(0,Math.floor((Date.now()-new Date(start).getTime())/1000));
  return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
}

function updateRegistrationDuplicateMessage(){
  const input=$('registerFullname');
  const message=$('registrationDuplicateMessage');
  if(!input||!message)return;
  const fullname=String(input.value||'').trim();
  if(!fullname){message.textContent='';message.hidden=true;return;}
  loadCloudRecords();
  const match=cloudRecords.players.find(p=>cloudPlayerNameMatches(p,fullname));
  if(match){message.textContent=`This user is already registered: ${match.name}`;message.hidden=false;}
  else{message.textContent='';message.hidden=true;}
}

function updateRegistrationSaveButton(){
  const fullname=String($('registerFullname')?.value||'').trim();
  loadCloudRecords();
  const duplicate=!!fullname&&cloudRecords.players.some(p=>cloudPlayerNameMatches(p,fullname));
  const saveBtn=$('registerSaveBtn');
  if(saveBtn) saveBtn.disabled=!(fullname && registrationGender && registrationSkillLevel) || duplicate;
  updateRegistrationDuplicateMessage();
}

function selectRegistrationSkill(level){
  const value=String(level||'').toUpperCase();
  if(!['BEG','NOV','INT','ADV','EXP'].includes(value))return;
  registrationSkillLevel=value;
  document.querySelectorAll('.registration-skill-btn').forEach(btn=>{
    const selected=btn.dataset.skill===value;
    btn.classList.toggle('selected',selected);
    btn.setAttribute('aria-pressed',selected?'true':'false');
  });
  updateRegistrationSaveButton();
}

function clearRegistrationSkill(){
  registrationSkillLevel='';
  document.querySelectorAll('.registration-skill-btn').forEach(btn=>{
    btn.classList.remove('selected');
    btn.setAttribute('aria-pressed','false');
  });
  updateRegistrationSaveButton();
}

function syncRegistrationModeUI(){
  const root=$('registrationArea');
  const standard=$('standardRegistrationFields');
  const bracket=$('bracketRegistrationFields');
  if(!root||!standard||!bracket)return;
  const bracketMode=isBracketFixedPartnerMode();
  root.classList.toggle('is-bracket-registration',bracketMode);
  standard.hidden=bracketMode;
  bracket.hidden=!bracketMode;
}

function getBracketRegistrationValues(){
  return [1,2].map(number=>({
    number,
    fullname:String($(`bracketPlayer${number}Fullname`)?.value||'').trim().replace(/\s+/g,' '),
    nickname:String($(`bracketPlayer${number}Nickname`)?.value||'').trim().replace(/\s+/g,' '),
    gender:bracketRegistrationGenders[`player${number}`]||''
  }));
}

function getBracketRegistrationIssue(players){
  const [player1,player2]=players;
  if(player1.fullname&&player2.fullname&&normalizeCloudPlayerName(player1.fullname)===normalizeCloudPlayerName(player2.fullname)){
    return 'Player 1 and Player 2 must have different full names.';
  }
  for(const entry of players){
    if(!entry.fullname)continue;
    const existingCloudPlayer=cloudRecords.players.find(record=>cloudPlayerNameMatches(record,entry.fullname));
    if(existingCloudPlayer)return `Player ${entry.number} is already registered: ${existingCloudPlayer.name}.`;
    const existingActivePlayer=[...state.players,...state.left].find(record=>normalizeCloudPlayerName(record?.name)===normalizeCloudPlayerName(entry.fullname));
    if(existingActivePlayer)return `Player ${entry.number} is already in this session: ${existingActivePlayer.name}.`;
  }
  return '';
}

function updateBracketRegistrationSaveButton(){
  const button=$('registerBracketPairSaveBtn');
  const message=$('bracketRegistrationMessage');
  if(!button||!message)return;
  loadCloudRecords();
  const players=getBracketRegistrationValues();
  const complete=players.every(entry=>entry.fullname&&entry.gender);
  const issue=getBracketRegistrationIssue(players);
  message.textContent=issue;
  message.hidden=!issue;
  button.disabled=bracketRegistrationSaving||!complete||!!issue;
}

function setBracketRegistrationGender(playerNumber,gender){
  const key=`player${Number(playerNumber)}`;
  if(!['player1','player2'].includes(key)||!['Male','Female'].includes(gender))return;
  bracketRegistrationGenders[key]=gender;
  document.querySelectorAll(`.bracket-gender-choice[data-bracket-player=\"${Number(playerNumber)}\"]`).forEach(button=>{
    const selected=button.dataset.gender===gender;
    button.classList.toggle('selected',selected);
    button.setAttribute('aria-pressed',selected?'true':'false');
  });
  updateBracketRegistrationSaveButton();
}

function clearBracketRegistrationForm(){
  [1,2].forEach(number=>{
    const fullname=$(`bracketPlayer${number}Fullname`);
    const nickname=$(`bracketPlayer${number}Nickname`);
    if(fullname)fullname.value='';
    if(nickname)nickname.value='';
  });
  bracketRegistrationGenders={player1:'',player2:''};
  document.querySelectorAll('.bracket-gender-choice').forEach(button=>{
    button.classList.remove('selected');
    button.setAttribute('aria-pressed','false');
  });
  updateBracketRegistrationSaveButton();
}

function createUniqueBracketCloudId(usedIds){
  let cloudId='';
  do{cloudId=String(Date.now()+Math.floor(Math.random()*1000000));}while(usedIds.has(cloudId));
  usedIds.add(cloudId);
  return cloudId;
}

function saveBracketRegisteredPair(){
  if(bracketRegistrationSaving)return;
  if(!isBracketFixedPartnerMode()){
    syncRegistrationModeUI();
    toast('Bracket team registration is only available in Bracket mode.');
    return;
  }
  loadCloudRecords();
  const players=getBracketRegistrationValues();
  if(players.some(entry=>!entry.fullname||!entry.gender)){
    toast('Enter both full names and select both genders.');
    updateBracketRegistrationSaveButton();
    return;
  }
  const issue=getBracketRegistrationIssue(players);
  if(issue){updateBracketRegistrationSaveButton();toast(issue);return;}

  const button=$('registerBracketPairSaveBtn');
  bracketRegistrationSaving=true;
  if(button){button.disabled=true;button.setAttribute('aria-busy','true');button.textContent='Saving…';}
  try{
    const usedIds=new Set(cloudRecords.players.map(record=>String(record?.cloudId??record?.id??'').trim()).filter(Boolean));
    const registeredAt=new Date().toISOString();
    const registeredPlayers=players.map(entry=>({
      cloudId:createUniqueBracketCloudId(usedIds),
      registeredAt,
      name:entry.fullname,
      nickname:entry.nickname,
      gender:entry.gender,
      category:'BEG',
      duprId:'',
      selfRating:'',
      matches:0,
      wins:0,
      losses:0
    }));

    // One Registered Player Cloud save carries both profiles. The existing
    // sync client persists locally first, uploads to /api/cloud-records, and
    // retains its retry/reconnect behavior if the network is interrupted.
    cloudRecords.players.push(...registeredPlayers);
    saveCloudRecords();

    // Build the two checked-in Queue List entries and their fixed partnership
    // in one shared app-state snapshot, avoiding a half-paired intermediate save.
    const queueIds=[];
    const checkInAt=Date.now();
    registeredPlayers.forEach(profile=>{
      const queuePlayer={
        id:state.nextPlayer++,
        registeredCloudId:String(profile.cloudId),
        ppmId:'',
        name:profile.name,
        nickname:profile.nickname||'',
        wins:0,
        court:null,
        gender:profile.gender,
        category:'BEG',
        avatarId:getPlayerAvatarId(profile),
        duprId:'',
        selfRating:'',
        queuedAt:checkInAt,
        checkInTimestamp:checkInAt,
        waitingSince:checkInAt
      };
      state.players.push(queuePlayer);
      state.queue.push(queuePlayer.id);
      queueIds.push(Number(queuePlayer.id));
    });
    state.lockedPartners=(Array.isArray(state.lockedPartners)?state.lockedPartners:[])
      .filter(pair=>!pair.some(id=>queueIds.includes(Number(id))));
    state.lockedPartners.push(queueIds);

    // Save the shared Queue List and the pair lock together; this uses the
    // existing app-state/SSE sync path and needs no new server route.
    saveState();
    render();
    if($('cloudRecordsModal')&&!$('cloudRecordsModal').classList.contains('hidden'))renderCloudRecords();

    const teamLabel=registeredPlayers.map(profile=>profile.name).join(' & ');
    clearBracketRegistrationForm();
    showQueueMain();
    toast(`${teamLabel} registered, checked in, and locked in as partners (BEG).`);
  }catch(error){
    console.error('Bracket pair registration failed:',error);
    toast('The bracket team could not be registered. Please check the connection and try again.');
  }finally{
    bracketRegistrationSaving=false;
    if(button){button.textContent='Save and Registered';button.removeAttribute('aria-busy');}
    updateBracketRegistrationSaveButton();
  }
}

function saveRegisteredPlayer(){
  const fullname=String($('registerFullname')?.value||'').trim().replace(/\s+/g,' ');
  const nickname=String($('registerNickname')?.value||'').trim().replace(/\s+/g,' ');
  if(!fullname){toast('Enter the full name.');return;}
  if(!registrationGender){toast('Select Male or Female.');return;}
  if(!registrationSkillLevel){toast('Select a skill level.');return;}

  loadCloudRecords();
  const duplicate=cloudRecords.players.find(p=>cloudPlayerNameMatches(p,fullname));
  if(duplicate){updateRegistrationSaveButton();toast(`This user is already registered: ${duplicate.name}`);return;}

  // Save the profile to Registered Player Cloud, then check the new player in.
  const registeredCloudPlayer={
    cloudId:Date.now()+Math.floor(Math.random()*100000),
    registeredAt:new Date().toISOString(),
    name:fullname,
    nickname,
    gender:registrationGender,
    category:registrationSkillLevel,
    duprId:'',
    selfRating:'',
    matches:0,
    wins:0,
    losses:0
  };
  cloudRecords.players.push(registeredCloudPlayer);
  saveCloudRecords();
  if($('cloudRecordsModal')&&!$('cloudRecordsModal').classList.contains('hidden'))renderCloudRecords();

  $('registerFullname').value='';
  $('registerNickname').value='';
  registrationGender='';
  clearRegistrationSkill();
  document.querySelectorAll('.gender-choice').forEach(button=>{
    button.classList.remove('selected');
    button.setAttribute('aria-pressed','false');
  });
  updateRegistrationSaveButton();
  showQueueMain();
  // A player registered from the Queue workspace is checked in immediately.
  // Do not count this as a separate Cloud Records check-in metric.
  checkInCloudPlayer(registeredCloudPlayer.cloudId,false);
}
let registeredSearchResultsDismissed=false;
function isRegisteredCloudSearchMode(){
  return $('registeredSearchSourceToggle')?.getAttribute('aria-checked')==='true';
}
let registeredCloudSearchRefreshPromise=null;
async function refreshRegisteredCloudSearch(){
  if(registeredCloudSearchRefreshPromise)return registeredCloudSearchRefreshPromise;
  registeredCloudSearchRefreshPromise=(async()=>{
    try{
      const response=await fetch(`/api/cloud-records?_=${Date.now()}`,{cache:'no-store',credentials:'same-origin'});
      if(!response.ok)throw new Error(`Registered Player Cloud could not be refreshed (HTTP ${response.status}).`);
      const payload=await response.json();
      if(payload.records&&typeof payload.records==='object'){
        applySharedCloudRecords({revision:payload.revision,updatedAt:payload.updatedAt,clientId:null,records:payload.records},true);
      }
      loadCloudRecords();
      renderRegisteredSearch();
      return true;
    }catch(error){
      loadCloudRecords();
      renderRegisteredSearch();
      toast('Cloud Records could not refresh. Showing the latest available cached list.');
      return false;
    }finally{
      registeredCloudSearchRefreshPromise=null;
    }
  })();
  return registeredCloudSearchRefreshPromise;
}
function positionRegisteredSearchResults(){
  const anchor=$('registeredSearchArea');
  const results=$('registeredPlayerResults');
  if(!anchor||!results||!results.childElementCount){
    if(results)results.style.setProperty('visibility','hidden','important');
    return;
  }
  const rect=anchor.getBoundingClientRect();
  const edge=8;
  const gap=6;
  const viewportWidth=Math.max(240,document.documentElement.clientWidth||window.innerWidth||240);
  const viewportHeight=Math.max(240,window.innerHeight||document.documentElement.clientHeight||240);
  const width=Math.min(Math.max(160,Math.round(rect.width)),viewportWidth-(edge*2));
  const left=Math.max(edge,Math.min(Math.round(rect.left),viewportWidth-width-edge));
  const preferredHeight=Math.min(280,Math.round(viewportHeight*.48));
  const spaceBelow=Math.max(0,Math.floor(viewportHeight-rect.bottom-gap-edge));
  const spaceAbove=Math.max(0,Math.floor(rect.top-gap-edge));
  // Keep the results attached to the search field. Use the side with enough
  // room instead of clamping the panel to an arbitrary point over the field.
  const placeBelow=spaceBelow>=Math.min(140,preferredHeight)||spaceBelow>=spaceAbove;
  const availableSpace=placeBelow?spaceBelow:spaceAbove;
  const maxHeight=Math.max(48,Math.min(preferredHeight,availableSpace||48));
  let top=placeBelow?rect.bottom+gap:rect.top-gap-maxHeight;
  top=Math.max(edge,Math.min(Math.round(top),viewportHeight-maxHeight-edge));
  results.style.setProperty('position','fixed','important');
  results.style.setProperty('left',`${left}px`,'important');
  results.style.setProperty('top',`${top}px`,'important');
  results.style.setProperty('right','auto','important');
  results.style.setProperty('bottom','auto','important');
  results.style.setProperty('width',`${width}px`,'important');
  results.style.setProperty('max-height',`${maxHeight}px`,'important');
  results.style.setProperty('visibility','visible','important');
}
function renderRegisteredSearch(){
  const area=$('registeredPlayerResults');
  const input=$('registeredPlayerSearch');
  if(!area||!input)return;
  const q=String(input.value||'').trim().toLocaleLowerCase();
  // Queue mode filters the visible Queue List directly; it does not open a second result list.
  if(!isRegisteredCloudSearchMode()||!q||registeredSearchResultsDismissed){
    area.innerHTML='';
    area.style.setProperty('visibility','hidden','important');
    return;
  }
  area.style.setProperty('visibility','hidden','important');
  loadCloudRecords();
  const normalize=value=>String(value??'').trim().toLocaleLowerCase();
  const matches=cloudRecords.players.filter(p=>{
    const aliases=Array.isArray(p.nameAliases)?p.nameAliases:(typeof p.nameAliases==='string'?[p.nameAliases]:[]);
    const searchable=[
      p.name,p.nickname,...aliases,
      p.ppmId,p.ppmID,p.ppm_id,
      p.duprId,p.duprID,p.dupr_id,p.dupr
    ];
    return searchable.some(value=>normalize(value).includes(q));
  }).slice(0,12);
  area.innerHTML=matches.map(p=>{
    const cloudId=Number(p.cloudId);
    const alreadyCheckedIn=isCloudPlayerCheckedIn(p);
    const avatarMarkup=playerAvatarMarkup(p,'registered-cloud-result-avatar-image');
    const genderCode=playerGenderCode(p.gender);
    const genderMarkup=genderCode?`<span class="registered-cloud-result-gender ${genderCode==='Female'?'gender-female':'gender-male'}" role="img" aria-label="${genderCode}">${genderSvgIcon(genderCode)}</span>`:'';
    const categoryCode=cloudCategoryCode(p.category);
    const categoryClass=({BEG:'beg',NOV:'nov',INT:'int',ADV:'adv',EXP:'exp'})[categoryCode]||'';
    const categoryLabel=cloudCategoryLabel(p.category);
    const rawDuprId=String(p.duprId||p.duprID||p.dupr_id||p.dupr||'').replace(/\s+/g,'').toUpperCase();
    const duprId=rawDuprId==='NR'?'':rawDuprId;
    const duprBadgeLabel=duprId?`DUPR ID: ${esc(duprId)}`:'DUPR ID: N/A';
    return `<div class="registered-cloud-result" role="group" aria-label="${esc(displayPlayerName(p))}">
      <span class="registered-cloud-result-avatar">${avatarMarkup}</span>
      <span class="registered-cloud-result-info">
        <span class="registered-cloud-result-name"><span class="registered-cloud-result-name-text">${displayPlayerNameMarkup(p,q)}</span>${genderMarkup}</span>
        <span class="registered-cloud-result-meta">
          <span class="registered-cloud-result-category ${categoryClass?`skill-${categoryClass}`:''}">${esc(categoryLabel)}</span>
          <span class="registered-cloud-result-meta-separator" aria-hidden="true">•</span>
          <span class="registered-cloud-result-dupr-badge ${duprId?'has-dupr':'is-unrated'}">${duprBadgeLabel}</span>
        </span>
      </span>
      <button type="button" class="registered-cloud-checkin-btn" ${alreadyCheckedIn?'disabled aria-disabled="true" title="Player is already checked in or playing on court"':''} onclick="checkInCloudPlayerFromSearch(${cloudId})">${alreadyCheckedIn?'Checked in':'Check in'}</button>
    </div>`;
  }).join('')||'<div class="registered-search-hint">No cloud player found.</div>';
  positionRegisteredSearchResults();
}
function syncRegisteredPlayerSearchClear(){
  const input=$('registeredPlayerSearch');
  const clearButton=$('registeredPlayerSearchClear');
  if(!clearButton)return;
  clearButton.hidden=!String(input?.value||'').length;
}

function setRegisteredSearchMode(useCloud){
  const toggle=$('registeredSearchSourceToggle');
  const input=$('registeredPlayerSearch');
  if(!toggle||!input)return;
  const cloudMode=!!useCloud;
  registeredSearchResultsDismissed=false;
  toggle.setAttribute('aria-checked',String(cloudMode));
  toggle.setAttribute('aria-label','Search Cloud Records');
  toggle.title=cloudMode?'Cloud search is on — switch to Queue List':'Switch to Cloud Records search';
  const updateButton=$('registeredSearchUpdateBtn');
  if(updateButton){
    updateButton.title=cloudMode?'Refresh Registered Player Cloud':'Update queue';
    updateButton.setAttribute('aria-label',cloudMode?'Refresh Registered Player Cloud':'Update queue');
  }
  input.placeholder=cloudMode?'Add Player on Queue...':'Search player in queue...';
  input.setAttribute('aria-label',cloudMode?'Search cloud players by PPM ID, name, or DUPR ID':'Search player in queue');
  input.value='';
  syncRegisteredPlayerSearchClear();
  renderQueue();
  renderRegisteredSearch();
  if(cloudMode){
    input.focus();
    refreshRegisteredCloudSearch();
  }
}
function checkInCloudPlayerFromSearch(id){
  const cloudPlayer=cloudRecords.players.find(p=>Number(p.cloudId)===Number(id));
  if(!cloudPlayer)return;
  if(isCloudPlayerCheckedIn(cloudPlayer)){renderRegisteredSearch();return;}
  checkInCloudPlayer(id);
  const input=$('registeredPlayerSearch');
  if(input)input.value='';
  syncRegisteredPlayerSearchClear();
  registeredSearchResultsDismissed=false;
  renderQueue();
  renderRegisteredSearch();
}
function getLockedPartnerId(playerId){
  const pair=(state.lockedPartners||[]).find(ids=>ids.map(Number).includes(Number(playerId)));
  return pair?Number(pair.find(id=>Number(id)!==Number(playerId))):null;
}
function isBracketPlayerMatchCommitted(playerId){
  if(!isBracketFixedPartnerMode())return false;
  const id=Number(playerId);
  if(!Number.isFinite(id)||id<=0)return false;
  // A player is committed as soon as they are assigned to a matchmaking court,
  // even before START MATCH. Keep the check tolerant of numeric/string IDs and
  // the player's own court pointer so synced snapshots are covered as well.
  const assignedPlayer=player(id);
  const isAssignedToCourt=(Array.isArray(state.courts)?state.courts:[]).some(matchCourt=>
    (Array.isArray(matchCourt?.players)&&matchCourt.players.some(value=>Number(value)===id))||
    (assignedPlayer?.court!=null&&Number(assignedPlayer.court)===Number(matchCourt?.id))
  );
  if(isAssignedToCourt)return true;
  // Completed Bracket matches remain committed after players return to Queue.
  return (Array.isArray(state.logs)?state.logs:[]).some(log=>
    log?.matchingMode==='team-bracket'&&
    [...(Array.isArray(log?.team1Ids)?log.team1Ids:[]),...(Array.isArray(log?.team2Ids)?log.team2Ids:[])]
      .some(value=>Number(value)===id)
  );
}
function toggleLockInPartner(playerId,partnerId){
  playerId=Number(playerId);partnerId=Number(partnerId);
  if(!playerId||!partnerId||playerId===partnerId)return;
  const a=player(playerId),b=player(partnerId);
  const existing=(state.lockedPartners||[]).find(pair=>pair.map(Number).includes(playerId)&&pair.map(Number).includes(partnerId));
  // Run this BEFORE the Queue List validation and before the unlock branch:
  // court-assigned/completed players are no longer both in Queue, but their
  // fixed Bracket partnership must still be protected from removal.
  if(isBracketFixedPartnerMode()&&(isBracketPlayerMatchCommitted(playerId)||isBracketPlayerMatchCommitted(partnerId))){
    toast('Bracket mode: You cannot remove or change this locked partner after matchmaking or Match 1. Keep your first locked-in partner.');
    return;
  }
  if(!a||!b||!state.queue.includes(playerId)||!state.queue.includes(partnerId)){
    toast('Both players must be in the Queue List to lock in partners.');return;
  }
  if(existing){
    state.lockedPartners=state.lockedPartners.filter(pair=>pair!==existing);
    document.querySelector(`.queue-player-details[data-queue-player-id="${playerId}"]`)?.removeAttribute('open');
    saveState();render();toast('Lock-in partner removed.');return;
  }
  // A player can only be locked with one partner at a time.
  state.lockedPartners=(state.lockedPartners||[]).filter(pair=>!pair.map(Number).includes(playerId)&&!pair.map(Number).includes(partnerId));
  state.lockedPartners.push([playerId,partnerId]);
  // Close the selector after choosing a partner; the locked pair remains visible in Queue List.
  document.querySelector(`.queue-player-details[data-queue-player-id="${playerId}"]`)?.removeAttribute('open');
  saveState();render();toast(`${a.name} & ${b.name} locked in as partners.`);
}
const lockPartnerSearchValues={};
function filterLockInPartnerOptions(playerId){
  const input=document.querySelector(`.queue-lock-partner-search[data-player-id="${Number(playerId)}"]`);
  const root=input?.closest('.queue-lock-partner');if(!root)return;
  const query=String(input.value||'').trim().toLowerCase();
  root.querySelectorAll('.queue-lock-partner-option').forEach(option=>{
    option.hidden=!option.querySelector('span')?.textContent.toLowerCase().includes(query);
    const name=option.querySelector('.queue-lock-partner-option-name');
    if(name){
      const original=name.dataset.searchName||name.textContent||'';
      name.dataset.searchName=original;
      name.innerHTML=highlightSearchMatch(original,query);
    }
  });
}
function openQueueLockPartnerList(playerId){
  const details=document.querySelector(`.queue-player-details[data-queue-player-id="${Number(playerId)}"]`);
  if(!details)return;
  // The lock button is a true toggle: open the picker on first click and
  // close it on the next click, without changing the queue row layout.
  const shouldOpen=!details.open;
  document.querySelectorAll('.queue-player-details[open]').forEach(openDetails=>{
    if(openDetails!==details) openDetails.removeAttribute('open');
  });
  if(shouldOpen){
    details.open=true;
    const list=details.querySelector('.queue-lock-partner-list');
    if(list) list.scrollTop=0;
    const search=details.querySelector('.queue-lock-partner-search');
    if(search) requestAnimationFrame(()=>search.focus({preventScroll:true}));
  }else{
    details.open=false;
  }
  const trigger=document.querySelector(`.queue-row-actions .queue-lock-open-btn[aria-controls="queue-lock-list-${Number(playerId)}"]`);
  if(trigger) trigger.setAttribute('aria-expanded',String(details.open));
}
// Shared cyan-to-blue lock silhouettes for all lock indicators rendered on Queueing.
// `uniqueKey` keeps each SVG gradient ID unique when many queue/ranking rows render.
function queueLockSvgMarkup(isLocked, uniqueKey='default'){
  const safeKey=String(uniqueKey||'default').replace(/[^a-zA-Z0-9_-]/g,'-');
  const gradientId=`queue-lock-gradient-${safeKey}`;
  const shacklePath=isLocked
    ? 'M170 244V166a86 86 0 0 1 172 0v78'
    : 'M170 244V166a86 86 0 0 1 172 0v2';
  return `<svg class="queue-lock-svg" viewBox="0 0 512 512" aria-hidden="true" focusable="false">
    <defs><linearGradient id="${gradientId}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#08d2e8"/><stop offset="100%" stop-color="#3884d5"/></linearGradient></defs>
    <path d="${shacklePath}" fill="none" stroke="url(#${gradientId})" stroke-width="50" stroke-linecap="round"/>
    <path fill="url(#${gradientId})" fill-rule="evenodd" d="M148 216H364C388.3 216 408 235.7 408 260V404C408 428.3 388.3 448 364 448H148C123.7 448 104 428.3 104 404V260C104 235.7 123.7 216 148 216Z M256 273a32 32 0 0 0 -14 60v51a14 14 0 0 0 28 0v-51a32 32 0 0 0 -14 -60Z"/>
  </svg>`;
}

function renderLockedPartnerNameBadge(playerId, uniqueKey){
  const partnerId=getLockedPartnerId(playerId);
  if(!partnerId)return '';
  const lockedPartner=player(partnerId)||{name:'partner'};
  const fullName=displayPlayerName(lockedPartner);
  const shortName=String(lockedPartner.name||'').trim().split(/\s+/)[0]||fullName;
  return `<span class="queue-locked-partner-inline queue-lock-icon-inline" title="Locked in with ${esc(fullName)}" aria-label="Locked in with ${esc(fullName)}" role="img">${queueLockSvgMarkup(true, uniqueKey)}<span class="queue-locked-partner-name">${esc(shortName)}</span></span>`;
}

function renderLockInPartnerChoices(playerId){
  const partnerId=getLockedPartnerId(playerId);
  // Only show Queue List players who do not already have a locked-in partner.
  const candidates=state.queue.filter(id=>Number(id)!==Number(playerId)&&getLockedPartnerId(id)==null).map(id=>player(id)).filter(Boolean);
  const searchValue=String(lockPartnerSearchValues[Number(playerId)]||'');
  const options=candidates.map(candidate=>`<button type="button" class="queue-lock-partner-option" title="Lock in ${esc(displayPlayerName(candidate))}" aria-label="Lock in ${esc(displayPlayerName(candidate))}" onclick="event.stopPropagation();toggleLockInPartner(${playerId},${candidate.id})"><span class="queue-lock-partner-option-ident"><span class="queue-lock-partner-option-name">${displayPlayerNameMarkup(candidate,searchValue)}</span><span class="queue-lock-partner-option-meta"><span class="queue-lock-partner-gender ${candidate.gender==='Female'?'female':'male'}" aria-label="${candidate.gender==='Female'?'Female':'Male'}">${genderSvgIcon(candidate.gender)}</span><span class="queue-lock-partner-category ${candidate.category?'skill-'+String(candidate.category).toLowerCase():''}">${esc(candidate.category||'—')}</span></span></span><span class="queue-lock-partner-option-state" aria-hidden="true">${queueLockSvgMarkup(false, `partner-option-${playerId}-${candidate.id}`)}</span></button>`).join('');
  return `<div class="queue-lock-partner"><div class="queue-lock-partner-heading">Lock in partner</div><span class="queue-lock-partner-divider" aria-hidden="true"></span><div class="queue-lock-partner-search-wrap"><svg class="queue-lock-partner-search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg><input class="queue-lock-partner-search" data-player-id="${Number(playerId)}" type="search" placeholder="Search players..." aria-label="Search lock in partner players" value="${esc(searchValue)}" oninput="lockPartnerSearchValues[${Number(playerId)}]=this.value;filterLockInPartnerOptions(${Number(playerId)})" onclick="event.stopPropagation()"></div><div class="queue-lock-partner-list ${candidates.length>=5?'has-scroll':''}">${options||'<small class="queue-lock-partner-empty">No other players in the Queue List.</small>'}</div></div>`;
}
function getPlayerDuprId(target){
  if(!target)return '';
  const normalize=value=>{
    const id=String(value||'').replace(/\s+/g,'').toUpperCase();
    return id==='NR'?'':id;
  };
  const directId=normalize(target.duprId||target.duprID||target.dupr_id||target.dupr||'');
  if(directId)return directId;
  loadCloudRecords();
  const matchingCloud=cloudRecords.players.find(item=>cloudPlayerNameMatches(item,target));
  return normalize(matchingCloud?.duprId||matchingCloud?.duprID||matchingCloud?.dupr_id||matchingCloud?.dupr||'');
}
function getCourtDuprDetails(target){
  return {duprId:getPlayerDuprId(target)};
}
function renderCourtDuprBadge(target,surface){
  // Live court is display-only; editable Queue/Ready court badges open the shared modal.
  if(!target)return '';
  const id=Number(target.id);
  const duprId=getCourtDuprDetails(target).duprId;
  if(surface==='match'){
    return `<span class="court-dupr-badge court-dupr-badge-static ${duprId?'':'is-unrated'}" aria-label="DUPR ID">DUPR: ${esc(duprId||'NR')}</span>`;
  }
  return `<button type="button" class="court-dupr-badge ${duprId?'':'is-unrated'}" onclick="event.stopPropagation();openQueueDuprModal(${id})" aria-label="Edit DUPR ID" title="Click to edit DUPR ID">DUPR: ${esc(duprId||'NR')}</button>`;
}
function queueDuprModalSlots(){
  return Array.from(document.querySelectorAll('#queueDuprEditModal .queue-dupr-modal-slot'));
}
function queueDuprModalValue(){
  return queueDuprModalSlots().map(slot=>String(slot.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,1)).join('');
}
function syncQueueDuprModalSlots(value){
  const normalized=String(value||'').replace(/\s+/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  queueDuprModalSlots().forEach((slot,index)=>{slot.value=normalized[index]||'';});
  $('queueDuprModalRow')?.classList.toggle('is-empty',!normalized);
}
function queueDuprModalSlotInput(input,index){
  if(!input)return;
  input.value=String(input.value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(-1);
  $('queueDuprModalRow')?.classList.toggle('is-empty',!queueDuprModalValue());
  if(input.value)queueDuprModalSlots()[index+1]?.focus();
}
function queueDuprModalSlotPaste(event,index){
  const pasted=String(event.clipboardData?.getData('text')||'').replace(/\s+/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  if(!pasted)return;
  event.preventDefault();
  const slots=queueDuprModalSlots();
  const chars=slots.map(slot=>slot.value||'');
  pasted.slice(0,Math.max(0,slots.length-index)).split('').forEach((char,offset)=>{chars[index+offset]=char;});
  slots.forEach((slot,slotIndex)=>{slot.value=chars[slotIndex]||'';});
  $('queueDuprModalRow')?.classList.toggle('is-empty',!queueDuprModalValue());
  const nextIndex=Math.min(slots.length-1,index+pasted.length);
  slots[nextIndex]?.focus();
  slots[nextIndex]?.select();
}
function queueDuprModalSlotKeydown(event,index){
  const slots=queueDuprModalSlots();
  if(event.key==='Enter'){event.preventDefault();saveQueueDuprModal();}
  else if(event.key==='Backspace'&&!event.currentTarget.value&&slots[index-1]){
    event.preventDefault();
    slots[index-1].focus();
    slots[index-1].value='';
    $('queueDuprModalRow')?.classList.toggle('is-empty',!queueDuprModalValue());
  }else if(event.key==='ArrowLeft'&&slots[index-1]){event.preventDefault();slots[index-1].focus();}
  else if(event.key==='ArrowRight'&&slots[index+1]){event.preventDefault();slots[index+1].focus();}
}
function renderQueueDuprModalProfile(target){
  const node=$('queueDuprModalProfile');
  if(!node||!target)return;
  const genderValue=String(target.gender||'').trim().toLowerCase();
  const gender=['female','f','woman','women'].includes(genderValue)?'Female':'Male';
  const categoryCode=cloudCategoryCode(target.category);
  const categoryLabel=categoryCode?cloudCategoryLabel(categoryCode):(String(target.category||'').trim()||'No category');
  const nickname=String(target.nickname||'').trim();
  const duprId=getCourtDuprDetails(target).duprId;
  const copyIdControl=duprId
    ? `<button type="button" class="queue-dupr-modal-copy-id" onclick="copyQueueDuprModalId(event)" aria-label="Copy DUPR ID ${esc(duprId)}" title="Copy DUPR ID: ${esc(duprId)}"><span>ID: ${esc(duprId)}</span><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="8" y="8" width="12" height="13" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3"></path></svg></button>`
    : `<span class="queue-dupr-modal-copy-id is-empty" aria-label="No DUPR ID"><span>ID: NR</span></span>`;
  const recordBadge=renderCourtRecordBadge(target,getRankingStats());
  node.innerHTML=`<div class="queue-dupr-modal-profile"><div class="queue-dupr-modal-avatar">${playerAvatarMarkup(target,'queue-dupr-modal-avatar-image')}</div><div class="queue-dupr-modal-player-copy"><div class="queue-dupr-modal-name-line"><strong>${esc(String(target.name||'Player'))}</strong>${nickname?`<span class="queue-dupr-modal-nickname">(${esc(nickname)})</span>`:''}<span class="queue-dupr-modal-gender ${gender==='Female'?'female':'male'}" aria-label="${gender}" title="${gender}">${genderSvgIcon(gender)}</span>${copyIdControl}</div><div class="queue-dupr-modal-meta-line"><span class="queue-dupr-modal-category ${categoryCode?`skill-${categoryCode.toLowerCase()}`:'is-empty'}">${esc(categoryLabel)}</span>${recordBadge}</div></div></div>`;
}
async function copyQueueDuprModalId(event){
  event?.preventDefault();
  event?.stopPropagation();
  const target=player(Number(queueDuprModalPlayerId));
  const duprId=getCourtDuprDetails(target).duprId;
  if(!duprId){toast('No DUPR ID to copy.');return;}
  try{
    if(navigator.clipboard?.writeText){
      await navigator.clipboard.writeText(duprId);
    }else{
      const temporary=document.createElement('textarea');
      temporary.value=duprId;
      temporary.setAttribute('readonly','');
      temporary.style.position='fixed';
      temporary.style.opacity='0';
      temporary.style.pointerEvents='none';
      document.body.appendChild(temporary);
      temporary.select();
      const copied=document.execCommand('copy');
      temporary.remove();
      if(!copied)throw new Error('Clipboard copy command was rejected.');
    }
    toast(`DUPR ID: ${duprId} Copied!`);
  }catch(error){
    toast('Unable to copy DUPR ID.');
    console.warn('Queue DUPR ID copy failed:',error);
  }
}
function queueDuprModalKeydown(event){
  if(event.key==='Escape'){
    event.preventDefault();
    closeQueueDuprModal();
  }
}
function openQueueDuprModal(id){
  const normalizedId=Number(id);
  const target=player(normalizedId);
  const modal=$('queueDuprEditModal');
  if(!target||!modal||queueDuprModalSaving)return;
  loadCloudRecords();
  if(queueDuprModalCloseTimer){clearTimeout(queueDuprModalCloseTimer);queueDuprModalCloseTimer=null;}
  queueDuprModalPlayerId=normalizedId;
  queueDuprModalReturnFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
  renderQueueDuprModalProfile(target);
  syncQueueDuprModalSlots(getCourtDuprDetails(target).duprId);
  modal.classList.remove('hidden','is-closing');
  modal.setAttribute('aria-hidden','false');
  modal.inert=false;
  document.body.classList.add('queue-dupr-modal-open');
  document.removeEventListener('keydown',queueDuprModalKeydown);
  document.addEventListener('keydown',queueDuprModalKeydown);
  requestAnimationFrame(()=>{
    if(queueDuprModalPlayerId!==normalizedId)return;
    modal.classList.add('is-open');
    const slots=queueDuprModalSlots();
    const lastSlot=slots[slots.length-1];
    lastSlot?.focus();
    lastSlot?.select();
  });
}
function closeQueueDuprModal(force=false){
  if(queueDuprModalSaving&&!force)return;
  const modal=$('queueDuprEditModal');
  if(!modal)return;
  queueDuprModalPlayerId=null;
  queueDuprModalSaving=false;
  modal.classList.remove('is-open');
  modal.classList.add('is-closing');
  modal.setAttribute('aria-hidden','true');
  modal.inert=true;
  document.body.classList.remove('queue-dupr-modal-open');
  document.removeEventListener('keydown',queueDuprModalKeydown);
  if(queueDuprModalCloseTimer)clearTimeout(queueDuprModalCloseTimer);
  const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const tabletOrDesktop=window.matchMedia?.('(min-width: 768px)').matches;
  const closeDuration=reducedMotion?0:(tabletOrDesktop?380:300);
  queueDuprModalCloseTimer=window.setTimeout(()=>{
    modal.classList.add('hidden');
    modal.classList.remove('is-closing');
    queueDuprModalCloseTimer=null;
    const returnFocus=queueDuprModalReturnFocus;
    queueDuprModalReturnFocus=null;
    if(returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
  },closeDuration);
}
function persistQueueDuprId(id,duprId){
  const target=player(Number(id));
  if(!target)return false;
  const normalizedName=String(target.name||'').trim().toLowerCase();
  [...state.players,...state.left].filter(item=>String(item.name||'').trim().toLowerCase()===normalizedName).forEach(item=>{
    item.duprId=duprId;item.duprID='';item.dupr_id='';item.dupr='';
  });
  loadCloudRecords();
  let record=cloudRecords.players.find(item=>cloudPlayerNameMatches(item,target.name));
  if(!record){
    record={cloudId:Date.now()+Math.floor(Math.random()*100000),registeredAt:new Date().toISOString(),name:target.name,nickname:target.nickname||'',gender:target.gender||'',category:target.category||'',avatarId:getPlayerAvatarId(target),matches:0,wins:0,losses:0};
    cloudRecords.players.push(record);
  }
  record.duprId=duprId;record.duprID='';record.dupr_id='';record.dupr='';
  saveCloudRecords();
  saveState();
  render();
  if($('cloudRecordsModal')&&!$('cloudRecordsModal').classList.contains('hidden'))renderCloudRecords();
  return true;
}
async function saveQueueDuprModal(){
  if(queueDuprModalSaving)return;
  const id=Number(queueDuprModalPlayerId);
  if(!id)return;
  const duprId=queueDuprModalValue();
  if(duprId&&!/^[A-Z0-9]{6}$/.test(duprId)){
    toast('DUPR ID must be exactly 6 letters or numbers.');
    const firstEmpty=queueDuprModalSlots().find(slot=>!slot.value);
    (firstEmpty||queueDuprModalSlots()[0])?.focus();
    return;
  }
  const target=player(id);
  if(!target){toast('This player could not be found.');closeQueueDuprModal(true);return;}
  const modal=$('queueDuprEditModal');
  const saveButton=modal?.querySelector('.cloud-player-edit-save');
  const saveLabel=saveButton?.querySelector('.cloud-player-edit-save-label');
  const cancelButton=modal?.querySelector('.cloud-player-edit-cancel');
  queueDuprModalSaving=true;
  if(saveButton){saveButton.classList.add('is-loading');saveButton.disabled=true;saveButton.setAttribute('aria-busy','true');if(saveLabel)saveLabel.textContent='Saving…';}
  if(cancelButton)cancelButton.disabled=true;
  try{
    // Keep the spinner visible long enough to read as a deliberate save action.
    await new Promise(resolve=>window.setTimeout(resolve,420));
    const saved=persistQueueDuprId(id,duprId);
    if(!saved)throw new Error('Player record is no longer available.');
    if(saveButton){saveButton.classList.remove('is-loading');saveButton.disabled=false;saveButton.removeAttribute('aria-busy');if(saveLabel)saveLabel.textContent='Save';}
    if(cancelButton)cancelButton.disabled=false;
    closeQueueDuprModal(true);
    toast('DUPR ID saved.');
  }catch(error){
    queueDuprModalSaving=false;
    if(saveButton){saveButton.classList.remove('is-loading');saveButton.disabled=false;saveButton.removeAttribute('aria-busy');if(saveLabel)saveLabel.textContent='Save';}
    if(cancelButton)cancelButton.disabled=false;
    toast('Unable to save DUPR ID. Please try again.');
    console.error('Queue DUPR save failed:',error);
  }
}

function queueRecordIconSvgMarkup(){
  return '<svg class="queue-record-icon lucide lucide-swatch-book preview-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 17a4 4 0 0 1-8 0V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2Z"/><path d="M16.7 13H19a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H7"/><path d="M 7 17h.01"/><path d="m11 8 2.3-2.3a2.4 2.4 0 0 1 3.404.004L18.6 7.6a2.4 2.4 0 0 1 .026 3.434L9.9 19.8"/></svg>';
}
function renderCourtRecordBadge(target,rankingStats){
  if(!target)return '';
  const stats=rankingStats?.get(target.id)||{matches:0,wins:0,losses:0};
  const matches=Math.max(0,Number(stats.matches)||0);
  const wins=Math.max(0,Number(stats.wins)||0);
  const losses=Math.max(0,Number(stats.losses)||0);
  const matchLabel=`${matches} match${matches===1?'':'es'}`;
  // Touch-first iPads use the shorter singular label; desktop keeps the full word.
  const compactMatchLabel=`${matches} match`;
  const resultLabel=`(${wins}W-${losses}L)`;
  const label=`${matchLabel} ${resultLabel}`;
  return `<span class="queue-record-badge" title="${esc(label)}" aria-label="${esc(label)}">${queueRecordIconSvgMarkup()}<span class="queue-record-count"><span class="queue-record-count-full">${esc(matchLabel)}</span><span class="queue-record-count-compact">${esc(compactMatchLabel)}</span></span><span class="queue-record-winloss">${esc(resultLabel)}</span></span>`;
}

function renderPickerRecordLine(target, rankingStats){
  // Keep the DUPR ID and match record as one inline row in every picker variant.
  return `<span class="slot-court-record-line picker-record-line">${renderCourtDuprBadge(target,'match')}${renderCourtRecordBadge(target,rankingStats)}</span>`;
}

// Queueing-page DOM stability helpers. Keep keyed rows/cards mounted across state
// refreshes so order updates do not reset scroll, focus, or expanded controls.
function queueingElementPath(root,element){
  const path=[];
  let current=element;
  while(current&&current!==root){
    const parent=current.parentElement;
    if(!parent)return null;
    path.unshift(Array.prototype.indexOf.call(parent.children,current));
    current=parent;
  }
  return current===root?path:null;
}
function queueingElementAtPath(root,path){
  if(!Array.isArray(path))return null;
  let current=root;
  for(const index of path){
    if(!current||!current.children||!current.children[index])return null;
    current=current.children[index];
  }
  return current;
}
function captureQueueingNodeUi(root){
  const focused=document.activeElement&&root.contains(document.activeElement)?document.activeElement:null;
  const focusedState=focused?{
    id:focused.id||'',
    path:queueingElementPath(root,focused),
    tag:focused.tagName,
    value:'value' in focused?focused.value:undefined,
    start:typeof focused.selectionStart==='number'?focused.selectionStart:null,
    end:typeof focused.selectionEnd==='number'?focused.selectionEnd:null,
    direction:focused.selectionDirection||'none'
  }:null;
  const openDetails=[...root.querySelectorAll('details[open]')].map(el=>({id:el.id||'',path:queueingElementPath(root,el)}));
  const scrollPositions=[root,...root.querySelectorAll('*')]
    .filter(el=>el.scrollTop>0||el.scrollLeft>0)
    .map(el=>({path:queueingElementPath(root,el),top:el.scrollTop,left:el.scrollLeft}));
  return {focusedState,openDetails,scrollPositions};
}
function restoreQueueingNodeUi(root,snapshot){
  if(!snapshot)return;
  (snapshot.openDetails||[]).forEach(saved=>{
    let target=saved.id?[...root.querySelectorAll('details[id]')].find(el=>el.id===saved.id):null;
    if(!target)target=queueingElementAtPath(root,saved.path);
    if(target&&target.tagName==='DETAILS')target.open=true;
  });
  (snapshot.scrollPositions||[]).forEach(saved=>{
    const target=queueingElementAtPath(root,saved.path);
    if(target){target.scrollTop=saved.top;target.scrollLeft=saved.left;}
  });
  const saved=snapshot.focusedState;
  if(saved){
    let target=saved.id?[...root.querySelectorAll('[id]')].find(el=>el.id===saved.id):null;
    if(!target)target=queueingElementAtPath(root,saved.path);
    if(target&&target.tagName===saved.tag&&typeof target.focus==='function'){
      if(saved.value!==undefined&&'value' in target)target.value=saved.value;
      try{target.focus({preventScroll:true});}catch(e){target.focus();}
      if(saved.start!==null&&typeof target.setSelectionRange==='function'){
        try{target.setSelectionRange(saved.start,saved.end,saved.direction);}catch(e){}
      }
    }
  }
}
function patchQueueingNode(current,desired){
  if(current.isEqualNode(desired))return current;
  const uiSnapshot=captureQueueingNodeUi(current);
  [...current.attributes].forEach(attribute=>{
    if(!desired.hasAttribute(attribute.name))current.removeAttribute(attribute.name);
  });
  [...desired.attributes].forEach(attribute=>{
    if(current.getAttribute(attribute.name)!==attribute.value)current.setAttribute(attribute.name,attribute.value);
  });
  if(current.innerHTML!==desired.innerHTML){
    const hasKeyedChildren=[...desired.children].some(child=>child.hasAttribute('data-queue-key'));
    if(hasKeyedChildren){
      reconcileQueueingChildren(current,desired.innerHTML);
    }else{
      current.innerHTML=desired.innerHTML;
    }
  }
  restoreQueueingNodeUi(current,uiSnapshot);
  return current;
}
function reconcileQueueingChildren(container,markup){
  if(!container)return;
  const template=document.createElement('template');
  template.innerHTML=String(markup||'');
  const desiredChildren=[...template.content.children];
  const existingByKey=new Map();
  [...container.children].forEach(child=>{
    const key=child.getAttribute('data-queue-key');
    if(!key)return;
    const matches=existingByKey.get(key)||[];
    matches.push(child);
    existingByKey.set(key,matches);
  });
  let cursor=container.firstElementChild;
  desiredChildren.forEach(desired=>{
    const key=desired.getAttribute('data-queue-key');
    const matches=key?existingByKey.get(key):null;
    const existing=matches?.shift()||null;
    const node=existing?patchQueueingNode(existing,desired):desired;
    if(node!==cursor)container.insertBefore(node,cursor);
    cursor=node.nextElementSibling;
    if(key&&matches&&!matches.length)existingByKey.delete(key);
  });
  while(cursor){
    const next=cursor.nextElementSibling;
    cursor.remove();
    cursor=next;
  }
}

function renderQueue(){
  const queueCountBadge=$('queueCountBadge');
  // Paddle Stack count = everyone currently active: players waiting in Queue
  // plus players currently playing on courts. A player is counted only once.
  const queueIds=IS_QUEUEING_PAGE
    ? [...new Set(state.queue.map(Number).filter(id=>Number.isSafeInteger(id)&&id>0))]
    : state.queue;
  const courtCountValues=state.courts.flatMap(c=>Array.isArray(c.players)?c.players:[]);
  const queuedIds=new Set(queueIds);
  const playingIds=new Set(IS_QUEUEING_PAGE
    ? courtCountValues.map(Number).filter(id=>Number.isSafeInteger(id)&&id>0)
    : courtCountValues
  );
  const activePlayerCount=new Set([...queuedIds,...playingIds]).size;
  if(queueCountBadge)queueCountBadge.textContent=`(${activePlayerCount})`;
  // The gender menu is portaled to <body> so no queue/panel overflow can clip it.
  cleanupGenderMenuPortal();
  const q=$('queueList');
  loadCloudRecords();
  syncQueueNoDuprIdNote();
  const search=isRegisteredCloudSearchMode()?'':String($('registeredPlayerSearch')?.value||'').trim().toLowerCase();
  // The same normalized IDs drive the count and rows so stale synced duplicates
  // cannot create extra items or move an existing row between refreshes.
  const ids=queueIds.filter(id=>{const p=player(id);const hay=`${p?.name||''} ${p?.nickname||''}`.toLowerCase();return p&&(!search||hay.includes(search));});
  const rankingStats=getRankingStats();
  // Preserve expanded player/lock-in details while the 1-second waiting timer refreshes the queue.
  const previouslyOpenQueueDetails=new Set([...q.querySelectorAll('.queue-player-details[open]')].map(d=>Number(d.dataset.queuePlayerId)));
  $('queueEmpty').style.display=ids.length?'none':'flex';
  const queueMarkup=ids.map((id,i)=>{
    const p=player(id);
    const genderValue=String(p.gender??'').trim().toLowerCase();
    const gender=['female','f','woman','women'].includes(genderValue)?'Female':'Male';
    const st=rankingStats.get(p.id)||{matches:0,wins:0,losses:0};
    const queueRecordLabel=`${st.matches} match${st.matches===1?'':'es'} (${st.wins}W-${st.losses}L)`;
    const queueRecordBadgeMarkup=`<span class="queue-record-badge" title="${esc(queueRecordLabel)}" aria-label="${esc(queueRecordLabel)}">${queueRecordIconSvgMarkup()}${esc(queueRecordLabel)}</span>`;
    const queueDuprId=getPlayerDuprId(p);
    const queueDuprBadge=`<button type="button" class="queue-dupr-badge ${queueDuprId?'':'is-unrated'}" onclick="event.stopPropagation();openQueueDuprModal(${id})" aria-label="Edit DUPR ID" title="Click to edit DUPR ID">DUPR: ${esc(queueDuprId||'NR')}</button>`;
    const lockedPartnerId=getLockedPartnerId(id);
    const lockedPartner=lockedPartnerId?player(lockedPartnerId):null;
    const queueAvatarMarkup=playerAvatarMarkup(p,'queue-profile-avatar');
    return `<div class="queue-item queue-modern-item ${lockedPartner?'has-locked-partner':''}" data-player-id="${id}" data-queue-key="player-${id}">
      <div class="queue-avatar-stack">
        <div class="queue-avatar ${gender==='Female'?'female':'male'}">${queueAvatarMarkup}</div>
        <span class="queue-position-badge">${i+1}</span>
      </div>
      <div class="queue-main-info">
        <div class="queue-name-line">
          <span class="queue-name" title="${esc(displayPlayerName(p))}">${displayPlayerNameMarkup(p,search)}</span>
          <span class="queue-gender-inline">
            <button type="button" class="gender-inline ${gender==='Female'?'female':'male'}" title="Change gender" aria-label="${gender}. Click to change gender" aria-haspopup="menu" aria-expanded="${openGenderPlayerId===id?'true':'false'}" onclick="event.stopPropagation();toggleGenderMenu(${id})">${genderSvgIcon(gender)}</button>
          </span>
        </div>
        <div class="queue-stats-line">
          <span class="queue-cat-stack">
            <span class="queue-cat-wrap"><button type="button" data-player-id="${id}" class="category-trigger ${p.category?'skill-'+p.category.toLowerCase():''}" title="Skill category" onclick="event.stopPropagation();toggleCategoryMenu(${id})">${p.category||'CAT'}</button></span>
          </span>
          ${queueRecordBadgeMarkup}
        </div>
        <div class="queue-dupr-time-line">
          <div class="queue-dupr-line">${queueDuprBadge}</div>
          <div class="queue-time-line">
            <span class="queue-checkin-inline">${QUEUEING_CLOCK_ICON_MARKUP}${esc(checkInTime(p.queuedAt))}</span>
            <span class="queue-time-separator">·</span>
            <span class="queue-waiting-line" data-player-id="${id}">${esc(waitingAfterCheckin(p.waitingSince||p.queuedAt))}</span>
            ${lockedPartner?`<button type="button" class="queue-locked-partner-inline" title="Click to unlock partner" aria-label="Unlock ${esc(String(lockedPartner.name||'').trim().split(/\s+/)[0]||displayPlayerName(lockedPartner))}" onclick="event.stopPropagation();toggleLockInPartner(${id},${lockedPartner.id})"><span class="queue-lock-icon queue-lock-icon-inline" aria-hidden="true">${queueLockSvgMarkup(true, `queue-${id}-partner`)}</span>${esc(String(lockedPartner.name||'').trim().split(/\s+/)[0]||displayPlayerName(lockedPartner))}</button>`:''}
          </div>
        </div>
      </div>
      ${openGenderPlayerId===id?`<div id="queueGenderPopup" class="gender-menu gender-menu-pending" data-player-id="${id}" role="menu" aria-label="Change gender">
        <button type="button" class="gender-menu-male ${gender==='Male'?'selected':''}" role="menuitemradio" aria-checked="${gender==='Male'}" onclick="event.stopPropagation();setPlayerGender(${id},'Male')"><span class="gender-menu-icon">${genderSvgIcon('Male')}</span><span>Male</span></button>
        <button type="button" class="gender-menu-female ${gender==='Female'?'selected':''}" role="menuitemradio" aria-checked="${gender==='Female'}" onclick="event.stopPropagation();setPlayerGender(${id},'Female')"><span class="gender-menu-icon">${genderSvgIcon('Female')}</span><span>Female</span></button>
      </div>`:''}
      <div class="queue-row-actions">
        <button type="button" class="queue-lock-open-btn ${lockedPartner?'is-locked':'is-unlocked'}" ${lockedPartner?'disabled aria-disabled="true" title="Disabled — player is locked in with a partner" aria-label="Lock-in partner selection disabled while partner is locked"':'title="No locked-in partner — click to choose one" aria-label="Open lock-in partner list"'} aria-expanded="${previouslyOpenQueueDetails.has(Number(id))?'true':'false'}" aria-controls="queue-lock-list-${id}" onclick="event.stopPropagation();openQueueLockPartnerList(${id})"><span class="queue-lock-icon" aria-hidden="true">${queueLockSvgMarkup(Boolean(lockedPartner), `queue-${id}-action`)}</span></button>
        <button class="xbtn player-x" title="Move to Left Players" aria-label="Move to Left Players" onclick="event.stopPropagation();removePlayer(${id})">❌</button>
      </div>
      <details class="queue-player-details" id="queue-lock-list-${id}" data-queue-player-id="${id}"${previouslyOpenQueueDetails.has(Number(id))?' open':''}>
        <summary aria-label="Show player and lock-in partner details"><span class="queue-player-details-line"></span></summary>
        ${renderLockInPartnerChoices(id)}
      </details>
    </div>`;
  }).join('');
  if(IS_QUEUEING_PAGE)reconcileQueueingChildren(q,queueMarkup);
  else q.innerHTML=queueMarkup;

  // Portal the selector to <body>, then position it against the actual trigger.
  if(openGenderPlayerId!==null){
    const menu=q.querySelector(`.gender-menu-pending[data-player-id="${openGenderPlayerId}"]`);
    if(menu){
      menu.classList.remove('gender-menu-pending');
      menu.classList.add('gender-menu-portal');
      document.body.appendChild(menu);
    }
    requestAnimationFrame(()=>positionGenderMenu(openGenderPlayerId));
  }

  const leftCount=$('leftCount');
  if(leftCount)leftCount.textContent=`(${state.left.length})`;
  const left=$('leftPlayersQueue');
  if(left)left.innerHTML=renderLeftPlayerRows(false);
  renderLeftPlayersPopup();
  const leftSection=$('leftSection');
  if(leftSection){
    // Hide the compact Left Player section completely when there are no visible
    // players assigned to it. The section returns automatically as soon as a
    // player is moved to Left Players; expanded/collapsed preference is preserved.
    const hasVisibleLeftPlayers=getVisibleLeftPlayers().length>0;
    leftSection.classList.toggle('left-section-empty',!hasVisibleLeftPlayers);
    if(IS_QUEUEING_PAGE){
      // Default to collapsed only once. Subsequent state renders must not override
      // the organizer's current expanded/collapsed choice or resize the panel.
      if(!leftSection.classList.contains('collapsed')&&!leftSection.classList.contains('expanded')){
        leftSection.classList.add('collapsed');
      }
    }else{
      leftSection.classList.add('collapsed');
      leftSection.classList.remove('expanded');
    }
    if(leftCount)leftCount.textContent=`(${state.left.length})`;
  }
}
function initial(name){ const n=String(name||'').trim(); return n ? esc(n.charAt(0).toUpperCase()) : 'P'; }


function werePairedBefore(playerAId, playerBId){
  // Match Log is the only source of truth. Pairing is recalculated on every render,
  // so removing/re-adding a player in picker-player-list or ready-match-sheet does
  // not erase historical pairing. Empty logs always mean no prior pairing.
  if(playerAId==null || playerBId==null || String(playerAId)===String(playerBId)) return false;
  const logs=Array.isArray(state.logs)?state.logs:[];
  if(!logs.length) return false;

  const findPlayer=(id)=>[...(state.players||[]),...(state.left||[])].find(p=>String(p.id)===String(id));
  const aliasesFor=(id)=>{
    const p=findPlayer(id);
    return new Set(p?[p.name,p.nickname,displayPlayerName(p)].filter(Boolean).map(normalizePairName).filter(Boolean):[]);
  };
  const aAliases=aliasesFor(playerAId), bAliases=aliasesFor(playerBId);
  const matchesEntry=(entry,id,aliases)=>{
    if(entry==null) return false;
    if(typeof entry==='object'){
      const eid=entry.id??entry.playerId??entry.player_id??entry.userId;
      if(eid!=null && String(eid)===String(id)) return true;
      return [entry.name,entry.fullName,entry.nickname,entry.displayName].filter(Boolean)
        .map(normalizePairName).some(n=>aliases.has(n));
    }
    const raw=String(entry).trim();
    return raw===String(id) || aliases.has(normalizePairName(raw));
  };
  const teamEntries=(log,team)=>{
    const ids=Array.isArray(log[`${team}Ids`])?log[`${team}Ids`]:[];
    const names=Array.isArray(log[`${team}Names`])?log[`${team}Names`]:[];
    const players=Array.isArray(log[`${team}Players`])?log[`${team}Players`]:[];
    const count=Math.max(ids.length,names.length,players.length);
    const entries=[];
    for(let i=0;i<count;i++){
      const obj=players[i] && typeof players[i]==='object' ? {...players[i]} : {};
      if(obj.id==null && ids[i]!=null) obj.id=ids[i];
      if(!obj.name && names[i]!=null) obj.name=names[i];
      // Keep each player's id/name paired by index; do not independently match
      // one player against an ID array and the other against a different name.
      if(obj.id!=null || obj.name || obj.nickname) entries.push(obj);
    }
    return entries;
  };
  return logs.some(log=>{
    if(!log) return false;
    // Entries in state.logs are match-log records; support older saved log formats
    // without endedAt, but require actual team membership data and a score/finish marker.
    const finished=!!log.endedAt || !!log.completed || !!log.finishedAt || (!!String(log.score||'').trim() && log.score!=='--');
    if(!finished) return false;
    for(const team of ['team1','team2']){
      const entries=teamEntries(log,team);
      const hasA=entries.some(e=>matchesEntry(e,playerAId,aAliases));
      const hasB=entries.some(e=>matchesEntry(e,playerBId,bAliases));
      if(hasA && hasB) return true;
    }
    return false;
  });
}

function normalizePairName(value){
  return String(value||'').trim().toLowerCase().replace(/\s+/g,' ');
}

function readySlot(p,courtId,slotIndex,showWaitingBadge=false,rankingStats=null){
  if(!p){
    return `<div class="team-player tap-slot empty-slot" data-drop-court="${Number(courtId)}" data-drop-slot="${Number(slotIndex)}" onclick="autoMatchEmptySlot(${courtId},${slotIndex})">Tap and select player below</div>`;
  }
  const genderClass=p.gender==='Female'?'female':'male';
  const category=p.category||'CAT';
  // Pairing is determined by the actual fixed slot beside this player, not partnerId.
  // This keeps the indicator stable when a player is removed and returned to the queue.
  const c=state.courts.find(x=>String(x.id)===String(courtId));
  const singlesMode=isSinglesCourt(c);
  const teammateSlot=singlesMode?-1:(slotIndex%2===0?slotIndex+1:slotIndex-1);
  const teammateId=c&&Array.isArray(c.players)?c.players[teammateSlot]:null;
  const paired=!isBracketCourtMode(c) && !singlesMode && teammateId!=null && !!player(teammateId) && werePairedBefore(p.id,teammateId);
  const lockedPartnerBadge=renderLockedPartnerNameBadge(p.id, `court-slot-${courtId}-${slotIndex}`);
  const courtDuprMarkup=renderCourtDuprBadge(p,'ready');
  const courtRecordMarkup=renderCourtRecordBadge(p,rankingStats);
  // Keep the Ready-court player identity on its own first line. DUPR and match
  // records live together on a dedicated second line; the waiting-court row
  // retains its existing DUPR + record + elapsed-wait arrangement.
  const readyCourtRecordLine=showWaitingBadge?'':`<span class="slot-court-record-line">${courtDuprMarkup}${courtRecordMarkup}</span>`;
  return `<div class="team-player tap-slot filled-slot ${paired?'paired-before-player':''}" onclick="selectCourt(${courtId})"><span class="slot-player-name"><span class="slot-gender ${genderClass}">${playerAvatarMarkup(p,'profile-avatar-image')}</span><span class="slot-player-identity"><span class="slot-player-primary-line"><span class="slot-player-text">${displayPlayerNameMarkup(p)}</span><span class="slot-gender-icon ${genderClass}" aria-label="${p.gender}">${genderSvgIcon(p.gender)}</span><span class="slot-category ${p.category?'skill-'+String(p.category).toLowerCase():''}">${esc(category)}</span>${lockedPartnerBadge}</span>${showWaitingBadge?`<span class="slot-waiting-line">${courtDuprMarkup}${courtRecordMarkup}${slotWaitingClockMarkup(p.waitingSince||p.queuedAt)}<span class="slot-waiting-time ${slotWaitingToneClass(p.waitingSince||p.queuedAt)}" data-player-id="${Number(p.id)}" aria-label="${esc(waitingAfterCheckin(p.waitingSince||p.queuedAt))}" title="${esc(waitingAfterCheckin(p.waitingSince||p.queuedAt))}"><span class="slot-waiting-time-full">${esc(waitingAfterCheckin(p.waitingSince||p.queuedAt))}</span><span class="slot-waiting-time-compact">${esc(waitingAfterCheckinCompact(p.waitingSince||p.queuedAt))}</span></span></span>`:readyCourtRecordLine}</span></span><button class="slot-remove" title="Remove player from court" onclick="event.stopPropagation();removePlayerFromCourt(${p.id},${courtId})">❌</button></div>`;
}

function pickerCandidatePairedBefore(courtId, candidateId){
  const c=state.courts.find(x=>String(x.id)===String(courtId));
  if(!c || isSinglesCourt(c) || !Array.isArray(c.players) || !Array.isArray(state.logs) || !state.logs.length) return false;
  // assignOneToCourt fills the first empty slot without shifting any other player.
  let targetSlot=c.players.findIndex(pid=>!pid);
  if(targetSlot<0) targetSlot=c.players.length;
  if(targetSlot>=courtPlayerLimit(c)) return false;
  const teammateSlot=targetSlot%2===0?targetSlot+1:targetSlot-1;
  const teammateId=c.players[teammateSlot];
  return teammateId!=null && String(teammateId)!==String(candidateId) && !!player(teammateId) && werePairedBefore(teammateId,candidateId);
}

function isBracketCourtMode(c){
  return state.matchingMode==='team-bracket'||c?.matchingMode==='team-bracket';
}

function bracketMatchLogTimestamp(log){
  const values=[log?.endedAt,log?.finishedAt,log?.completedAt,log?.startedAt,log?.timestamp,log?.createdAt];
  for(const value of values){
    if(value===null||value===undefined||value==='')continue;
    let timestamp=typeof value==='number'?value:Date.parse(value);
    if(!Number.isFinite(timestamp))continue;
    // Support both epoch seconds and epoch milliseconds in older saved records.
    if(timestamp>0&&timestamp<1000000000000)timestamp*=1000;
    if(timestamp>0)return timestamp;
  }
  return null;
}

function getBracketTeamsMatchHistory(team1Ids,team2Ids){
  const normalizeTeam=ids=>[...new Set((Array.isArray(ids)?ids:[])
    .filter(id=>id!==null&&id!==undefined&&String(id).trim()!=='')
    .map(id=>String(id).trim()))].sort();
  const first=normalizeTeam(team1Ids),second=normalizeTeam(team2Ids);
  if(first.length!==2||second.length!==2||new Set([...first,...second]).size!==4){
    return {matched:false,lastMatchAt:null};
  }
  const sameTeam=(a,b)=>a.length===2&&a[0]===b[0]&&a[1]===b[1];
  let matched=false;
  let lastMatchAt=null;
  (Array.isArray(state.logs)?state.logs:[]).forEach(log=>{
    if(!log||log.matchingMode!=='team-bracket')return;
    const finished=!!log.endedAt||!!log.completed||!!log.finishedAt||
      (!!String(log.score||'').trim()&&log.score!=='--');
    if(!finished)return;
    const priorTeam1=normalizeTeam(log.team1Ids);
    const priorTeam2=normalizeTeam(log.team2Ids);
    if(priorTeam1.length!==2||priorTeam2.length!==2)return;
    const sameMatch=(sameTeam(first,priorTeam1)&&sameTeam(second,priorTeam2))||
      (sameTeam(first,priorTeam2)&&sameTeam(second,priorTeam1));
    if(!sameMatch)return;
    matched=true;
    const timestamp=bracketMatchLogTimestamp(log);
    if(timestamp!==null&&(lastMatchAt===null||timestamp>lastMatchAt))lastMatchAt=timestamp;
  });
  return {matched,lastMatchAt};
}

function wereBracketTeamsMatchedBefore(team1Ids,team2Ids){
  return getBracketTeamsMatchHistory(team1Ids,team2Ids).matched;
}

function formatBracketMatchBeforeAge(timestamp,now=Date.now()){
  const matchAt=Number(timestamp);
  if(!Number.isFinite(matchAt)||matchAt<=0)return 'Match Before';
  const minutes=Math.max(0,Math.floor((now-matchAt)/60000));
  if(minutes<1)return 'Match Before less than a minute ago';
  if(minutes<60)return `Match Before ${minutes} minute${minutes===1?'':'s'} ago`;
  const days=Math.floor(minutes/1440);
  const hours=Math.floor((minutes%1440)/60);
  const remainingMinutes=minutes%60;
  const parts=[];
  if(days)parts.push(`${days}d`);
  if(hours)parts.push(`${hours}h`);
  if(remainingMinutes)parts.push(`${remainingMinutes} minute${remainingMinutes===1?'':'s'}`);
  return `Match Before ${parts.join(' ')} ago`;
}

// Compact duration used only by the floating Match Before drag preview.
function formatBracketMatchBeforeDragAge(timestamp,now=Date.now()){
  const matchAt=Number(timestamp);
  if(!Number.isFinite(matchAt)||matchAt<=0)return '';
  const minutes=Math.max(1,Math.floor((now-matchAt)/60000));
  if(minutes<60)return `${minutes}m`;
  const days=Math.floor(minutes/1440);
  const hours=Math.floor((minutes%1440)/60);
  const remainingMinutes=minutes%60;
  const parts=[];
  if(days)parts.push(`${days}d`);
  if(hours)parts.push(`${hours}h`);
  if(remainingMinutes)parts.push(`${remainingMinutes}m`);
  return parts.join(' ')||'1m';
}

function isBracketCourtMatchBefore(c){
  if(!isBracketCourtMode(c)||isSinglesCourt(c))return false;
  const ids=(Array.isArray(c?.players)?c.players:[]).slice(0,4);
  if(ids.length!==4||ids.some(id=>id===null||id===undefined))return false;
  return wereBracketTeamsMatchedBefore(ids.slice(0,2),ids.slice(2,4));
}

function pickerCandidateMatchBeforeHistory(courtId,candidateId){
  if(!isBracketFixedPartnerMode())return null;
  const c=state.courts.find(item=>String(item.id)===String(courtId));
  const partnerId=getLockedPartnerId(candidateId);
  if(!c||partnerId===null||partnerId===undefined)return null;
  const players=Array.isArray(c.players)?c.players:[];
  let targetSlot=players.findIndex(id=>id===null||id===undefined||id==='');
  if(targetSlot<0)targetSlot=players.length;
  if(targetSlot>=courtPlayerLimit(c))return null;
  const opposingStart=Math.floor(targetSlot/2)===0?2:0;
  const opposingTeam=players.slice(opposingStart,opposingStart+2);
  if(opposingTeam.length!==2||opposingTeam.some(id=>id===null||id===undefined||id===''))return null;
  const history=getBracketTeamsMatchHistory([candidateId,partnerId],opposingTeam);
  return history.matched?history:null;
}

function pickerCandidateMatchBefore(courtId,candidateId){
  return !!pickerCandidateMatchBeforeHistory(courtId,candidateId);
}

function pickerCandidateHistoryClass(courtId,candidateId){
  if(isBracketFixedPartnerMode())return pickerCandidateMatchBefore(courtId,candidateId)?'match-before-player':'';
  return pickerCandidatePairedBefore(courtId,candidateId)?'paired-before-player':'';
}

function pickerCandidateHistoryMarkup(courtId,candidateId){
  if(isBracketFixedPartnerMode()){
    const history=pickerCandidateMatchBeforeHistory(courtId,candidateId);
    if(!history)return '';
    const timestamp=history.lastMatchAt;
    const label=timestamp===null?'Match Before':formatBracketMatchBeforeAge(timestamp);
    const timestampAttr=timestamp===null?'':` data-match-before-at="${timestamp}"`;
    return `<span class="match-before-label picker-match-before"${timestampAttr}>${esc(label)}</span>`;
  }
  return pickerCandidatePairedBefore(courtId,candidateId)
    ? '<span class="paired-before-label picker-paired-before">(Paired Before)</span>' : '';
}

function updatePickerMatchBeforeAgeLabels(){
  if(!IS_QUEUEING_PAGE||!isBracketFixedPartnerMode())return;
  document.querySelectorAll('.picker-match-before[data-match-before-at]').forEach(label=>{
    const timestamp=Number(label.dataset.matchBeforeAt);
    // The floating drag clone must stay compact; only the original picker row
    // should receive the full descriptive "Match Before ... ago" label.
    const isDragPreview=!!label.closest('.queue-picker-drag-preview');
    const nextText=isDragPreview
      ? formatBracketMatchBeforeDragAge(timestamp)
      : formatBracketMatchBeforeAge(timestamp);
    if(label.textContent!==nextText)label.textContent=nextText;
  });
}

function moveWaitingCourt(courtId,direction){
  const waitingCourts=state.courts
    .filter(c=>c.waitingOnly)
    .sort((a,b)=>(Number(a.waitingOrder)||9999)-(Number(b.waitingOrder)||9999));
  const index=waitingCourts.findIndex(c=>String(c.id)===String(courtId));
  if(index<0)return;
  const targetIndex=index+(direction==='up'?-1:1);
  if(targetIndex<0||targetIndex>=waitingCourts.length)return;
  const current=waitingCourts[index];
  const target=waitingCourts[targetIndex];
  const currentOrder=Number(current.waitingOrder)||index+1;
  const targetOrder=Number(target.waitingOrder)||targetIndex+1;
  current.waitingOrder=targetOrder;
  current.name=`Waiting Court #${targetOrder}`;
  target.waitingOrder=currentOrder;
  target.name=`Waiting Court #${currentOrder}`;
  state.nextWaitingCourt=waitingCourts.length+1;
  saveState();
  render();
}

function renderMatchPlayer(p,fallback,avatarClass,second=false,rankingStats=null){
  const genderClass=p?.gender==='Female'?'female':'male';
  const category=p?.category||'CAT';
  const categoryClass=p?.category?'skill-'+String(p.category).toLowerCase():'';
  const courtRecordLine=`<span class="slot-court-record-line">${renderCourtDuprBadge(p,'match')}${renderCourtRecordBadge(p,rankingStats)}</span>`;
  const lockedPartnerBadge=p?renderLockedPartnerNameBadge(p.id, `match-player-${p.id}`):'';
  return `<div class="match-player ${second?'second':''}"><span class="avatar ${avatarClass}">${playerAvatarMarkup(p,'profile-avatar-image')}</span><div class="match-player-line"><div class="match-player-identity"><div class="match-player-primary-line"><b>${p?displayPlayerNameMarkup(p):esc(fallback)}</b><span class="match-gender ${genderClass}">${genderSvgIcon(p?.gender)}</span><span class="match-category ${categoryClass}">${esc(category)}</span>${lockedPartnerBadge}</div>${courtRecordLine}</div></div></div>`;
}

function queueingExpandIconMarkup(){
  return '<svg class="queueing-expand-icon-svg" viewBox="0 0 512 512" aria-hidden="true" focusable="false"><path d="M128 20H20V128 M20 20L192 192 M384 20H492V128 M492 20L320 192 M20 384V492H128 M20 492L192 320 M384 492H492V384 M492 492L320 320"/></svg>';
}

function renderCourts(){
  // Reset picker filters only when the picker is actually closed. Re-renders
  // after adding a player keep the active filters while the picker stays open.
  const courtsListForPicker=$('courtsList');
  const pickerWasOpen=!!courtsListForPicker?.querySelector('.court-picker');
  const nextSelectedCourt=state.selectedCourt!==null?court(state.selectedCourt):null;
  const pickerWillBeOpen=!!(nextSelectedCourt&&!nextSelectedCourt.playing&&
    (Array.isArray(nextSelectedCourt.players)?nextSelectedCourt.players.filter(Boolean).length:0)<courtPlayerLimit(nextSelectedCourt));
  if(pickerWasOpen&&!pickerWillBeOpen)resetCourtPickerFilters();

  loadCloudRecords();
  const realCourts=state.courts.filter(c=>!c.waitingOnly);
  const waitingCourts=state.courts.filter(c=>c.waitingOnly).sort((a,b)=>(Number(a.waitingOrder)||9999)-(Number(b.waitingOrder)||9999));
  // Reuse the same per-player match totals shown in the main Queue List for
  // both Ready court slots and Waiting court slots; calculate once per render.
  const courtRankingStats=(realCourts.length||waitingCourts.length)?getRankingStats():null;
  $('courtCount').textContent=`(${realCourts.length})`;
  const realCourtsHtml=realCourts.map(c=>{
    const slots=[0,1,2,3].map(i=>player(c.players[i]));
    const ps=slots.filter(Boolean);
    const playerLimit=courtPlayerLimit(c);
    const singlesMode=isSinglesCourt(c);
    const team1=singlesMode?[slots[0],null]:slots.slice(0,2), team2=singlesMode?[slots[1],null]:slots.slice(2,4);
    const matchBefore=isBracketCourtMatchBefore(c);
    const selected=state.selectedCourt===c.id;

    if(c.playing){
      const scoreLimit=getEventRaceTarget();
      const score1=Math.min(scoreLimit,Math.max(0,Math.trunc(Number(c.scores?.[0])||0)));
      const score2=Math.min(scoreLimit,Math.max(0,Math.trunc(Number(c.scores?.[1])||0)));
      if(!Array.isArray(c.scores)||Number(c.scores[0])!==score1||Number(c.scores[1])!==score2)c.scores=[score1,score2];
      const scoreCanSubmit=isRaceScoreComplete([score1,score2],scoreLimit);
      return `<div class="court-card court-live-card" data-queue-key="court-${c.id}">
        <div class="court-box live-box">
          <div class="court-head live-head">
            ${renderCourtTitle(c)}
            <div class="court-head-right"><button type="button" class="court-announce-icon" title="Announce Players" aria-label="Announce Players" onclick="announcePlayers(${c.id})"><svg class="court-announce-svg lucide lucide-megaphone preview-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/></svg><span class="court-announce-label">ANNOUNCE</span></button><button class="court-expand" ${ps.length ? '' : 'disabled'} title="${ps.length ? 'Expand court' : 'Court is empty'}" aria-label="${ps.length ? 'Expand court' : 'Court is empty'}" aria-disabled="${ps.length ? 'false' : 'true'}" onclick="toggleCourtExpand(${c.id})">${queueingExpandIconMarkup()}</button><span class="status live"><span class="status-dot"></span> Playing</span></div>
          </div>
          <div class="live-meta${matchBefore?' live-meta-match-before':''}"><span id="timer-${c.id}" class="live-timer ${timerToneClass(c.start)}">${elapsed(c.start)}</span>${matchBefore?'<span class="match-before-label live-match-before-label">(Match Before)</span>':''}<span>To ${c.target} (win by ${c.winBy})</span></div>
          ${renderExpandedCourtPlayers(c)}

          <div class="matchmaking-sheet${isBracketCourtMode(c)?' bracket-playing-sheet':''}">
            <div class="match-team team-one${matchBefore?' has-match-before':''}">
              <div class="match-players">
                ${renderMatchPlayer(team1[0],'Player 1','orange',false,courtRankingStats)}
                ${singlesMode?'':renderMatchPlayer(team1[1],'Player 2','orange-light',true,courtRankingStats)}
              </div>
              ${state.recordScores ? `<div class="score-control"><button type="button" class="score-minus score-long-press" data-court="${c.id}" data-team="1" data-delta="-1" title="Click to decrease Team 1 score; hold to repeat" aria-label="Decrease Team 1 score; hold to repeat">−</button><input class="score-input" data-court="${c.id}" data-team="1" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" aria-label="Team 1 score" value="${score1}" onfocus="selectCourtScoreInput(this)" oninput="handleCourtScoreInput(this,${c.id})" onblur="handleCourtScoreInput(this,${c.id})"><button type="button" class="score-plus score-long-press" data-court="${c.id}" data-team="1" data-delta="1" title="Click to increase Team 1 score; hold to repeat" aria-label="Increase Team 1 score; hold to repeat">+</button></div>` : `<button type="button" class="team-win-btn team-one-win-btn" onclick="recordMatchWin(${c.id},1)" aria-label="Record ${singlesMode?'Player 1':'Team 1'} win">🏆${singlesMode?'Player 1':'Team 1'} Win</button>`}
            </div>

            <div class="match-vs ${isBracketCourtMode(c)?'bracket-playing-vs':''}${matchBefore?' bracket-playing-vs-match-before':''}">VS</div>

            <div class="match-team team-two${matchBefore?' has-match-before':''}">
              <div class="match-players">
                ${renderMatchPlayer(team2[0],'Player 3','gray',false,courtRankingStats)}
                ${singlesMode?'':renderMatchPlayer(team2[1],'Player 4','gray-light',true,courtRankingStats)}
              </div>
              ${state.recordScores ? `<div class="score-control"><button type="button" class="score-minus score-long-press" data-court="${c.id}" data-team="2" data-delta="-1" title="Click to decrease Team 2 score; hold to repeat" aria-label="Decrease Team 2 score; hold to repeat">−</button><input class="score-input" data-court="${c.id}" data-team="2" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" aria-label="Team 2 score" value="${score2}" onfocus="selectCourtScoreInput(this)" oninput="handleCourtScoreInput(this,${c.id})" onblur="handleCourtScoreInput(this,${c.id})"><button type="button" class="score-plus score-long-press" data-court="${c.id}" data-team="2" data-delta="1" title="Click to increase Team 2 score; hold to repeat" aria-label="Increase Team 2 score; hold to repeat">+</button></div>` : `<button type="button" class="team-win-btn team-two-win-btn" onclick="recordMatchWin(${c.id},2)" aria-label="Record ${singlesMode?'Player 2':'Team 2'} win">🏆${singlesMode?'Player 2':'Team 2'} Win</button>`}
            </div>
          </div>

          <div class="live-footer ${state.recordScores?'':'win-only-footer'}" data-court="${c.id}"><button class="cancel-match" data-court="${c.id}" onclick="requestCancelMatch(${c.id})">Delete Match</button>${state.recordScores ? `${courtMixActionButtonMarkup(c)}<button class="submit-score" data-court="${c.id}" onclick="requestSubmitScore(${c.id})" ${scoreCanSubmit?'':'disabled'}>Submit Score</button>` : `<div class="live-actions live-actions-win-only"><div class="mix-action-wrap">${courtMixActionButtonMarkup(c)}</div></div>`}</div>
        </div>
      </div>`;
    }

    return `<div class="court-card court-ready-card" data-queue-key="court-${c.id}"><div class="court-box ready-box${ps.length===0?' empty-court-box':''}">
      <div class="court-head ready-head">${renderCourtTitle(c)}<div class="court-head-right"><button class="court-expand" ${ps.length ? '' : 'disabled'} title="${ps.length ? 'Expand court' : 'Court is empty'}" aria-label="${ps.length ? 'Expand court' : 'Court is empty'}" aria-disabled="${ps.length ? 'false' : 'true'}" onclick="event.stopPropagation();toggleCourtExpand(${c.id})">${queueingExpandIconMarkup()}</button>${state.pendingRemoveCourt===c.id ? '' : `<button class="court-remove court-x-delete" title="Delete court" aria-label="Delete court" onclick="event.stopPropagation();requestRemoveCourt(${c.id})">❌</button>`}<span class="status ready"><span class="status-dot ready"></span> Ready</span></div></div>
      ${state.pendingRemoveCourt===c.id ? `<div class="court-delete-confirm-row"><span class="court-delete-message">Remove this court?</span><button class="court-confirm-yes" onclick="event.stopPropagation();requestRemoveCourt(${c.id})">Yes, Remove</button><button class="court-confirm-no" onclick="event.stopPropagation();cancelRemoveCourt(${c.id})">No</button></div>` : ''}
      <div class="ready-meta"><div class="ready-meta-left"><span class="ready-selected">${ps.length}/${playerLimit} <b>players selected</b></span>${(c.allowedSkills||[]).length?`<span class="ready-skill-list">${['BEG','NOV','INT','ADV','EXP'].filter(cat=>(c.allowedSkills||[]).includes(cat)).map(cat=>`<span class="ready-skill-chip skill-${cat.toLowerCase()}">${cat}</span>`).join('')}</span>`:''}</div><span class="ready-meta-hint">${c.waitingOnly?'Next for available court':'Ready for matchmaking'}</span></div>
      ${renderExpandedCourtPlayers(c)}
      <div class="ready-match-sheet${isBracketCourtMode(c)?' bracket-ready-match-sheet':''}">
        <div class="ready-match-team ready-team-one ${!isBracketCourtMode(c) && !singlesMode && !!team1[0] && !!team1[1] && werePairedBefore(team1[0].id,team1[1].id)?'has-paired-before':''}${matchBefore?' has-match-before':''}">
          <div class="ready-team-heading">${singlesMode?'PLAYER 1':'TEAM 1'}${!isBracketCourtMode(c) && !singlesMode && !!team1[0] && !!team1[1] && werePairedBefore(team1[0].id,team1[1].id)?' <span class="paired-before-label">(Paired Before)</span>':''}${matchBefore?' <span class="match-before-label ready-team-match-before">(Match Before)</span>':''}</div>
          <div class="ready-team-players">
            ${readySlot(team1[0],c.id,0,false,courtRankingStats)}
            ${singlesMode?'':readySlot(team1[1],c.id,1,false,courtRankingStats)}
          </div>
        </div>
        <div class="ready-match-vs ${matchBefore?'match-before-vs':''}">VS</div>
        <div class="ready-match-team ready-team-two ${!isBracketCourtMode(c) && !singlesMode && !!team2[0] && !!team2[1] && werePairedBefore(team2[0].id,team2[1].id)?'has-paired-before':''}${matchBefore?' has-match-before':''}">
          <div class="ready-team-heading">${singlesMode?'PLAYER 2':'TEAM 2'}${!isBracketCourtMode(c) && !singlesMode && !!team2[0] && !!team2[1] && werePairedBefore(team2[0].id,team2[1].id)?' <span class="paired-before-label">(Paired Before)</span>':''}${matchBefore?' <span class="match-before-label ready-team-match-before">(Match Before)</span>':''}</div>
          <div class="ready-team-players">
            ${readySlot(team2[0],c.id,singlesMode?1:2,false,courtRankingStats)}
            ${singlesMode?'':readySlot(team2[1],c.id,3,false,courtRankingStats)}
          </div>
        </div>
      </div>
      ${selected && ps.length<playerLimit ? `<div class="court-picker"><div class="picker-title"><div class="picker-search-wrap"><span class="picker-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg></span><input id="courtPickerSearch" class="picker-search" type="search" placeholder="Search player..." autocomplete="off" value="${esc(courtPickerSearchTerm)}" oninput="filterCourtPicker()"></div><div class="picker-filter-row category-filters"><button type="button" class="picker-filter ${courtPickerFilters.category==='ALL'?'active':''}" data-filter-type="category" data-filter-value="ALL" onclick="setCourtPickerFilter('category','ALL',this)">All (${state.queue.length})</button>${['BEG','NOV','INT','ADV','EXP'].map(cat=>{const n=state.queue.filter(pid=>player(pid)?.category===cat).length;return `<button type="button" class="picker-filter skill-${cat.toLowerCase()} ${courtPickerFilters.category===cat?'active':''}" data-filter-type="category" data-filter-value="${cat}" onclick="setCourtPickerFilter('category','${cat}',this)">${cat} (${n})</button>`}).join('')}</div><div class="picker-filter-row gender-filters"><button type="button" class="picker-filter ${courtPickerFilters.gender==='ALL'?'active':''}" data-filter-type="gender" data-filter-value="ALL" onclick="setCourtPickerFilter('gender','ALL',this)">All (${state.queue.length})</button><button type="button" class="picker-filter gender-male ${courtPickerFilters.gender==='Male'?'active':''}" data-filter-type="gender" data-filter-value="Male" onclick="setCourtPickerFilter('gender','Male',this)">${genderSvgIcon('Male')} M (${state.queue.filter(pid=>player(pid)?.gender==='Male').length})</button><button type="button" class="picker-filter gender-female ${courtPickerFilters.gender==='Female'?'active':''}" data-filter-type="gender" data-filter-value="Female" onclick="setCourtPickerFilter('gender','Female',this)">${genderSvgIcon('Female')} F (${state.queue.filter(pid=>player(pid)?.gender==='Female').length})</button></div><div class="picker-filter-row wait-filters"><button type="button" class="picker-filter ${courtPickerFilters.wait===0?'active':''}" data-filter-type="wait" data-filter-value="0" onclick="setCourtPickerFilter('wait',0,this)">${QUEUEING_CLOCK_ICON_MARKUP}All (${state.queue.length})</button><button type="button" class="picker-filter ${courtPickerFilters.wait===5?'active':''}" data-filter-type="wait" data-filter-value="5" onclick="setCourtPickerFilter('wait',5,this)">${QUEUEING_CLOCK_ICON_MARKUP}5m+ (${state.queue.filter(pid=>{const q=player(pid);return q&&(Date.now()-(q.waitingSince||q.queuedAt||Date.now()))>=300000}).length})</button><button type="button" class="picker-filter ${courtPickerFilters.wait===10?'active':''}" data-filter-type="wait" data-filter-value="10" onclick="setCourtPickerFilter('wait',10,this)">${QUEUEING_CLOCK_ICON_MARKUP}10m+ (${state.queue.filter(pid=>{const q=player(pid);return q&&(Date.now()-(q.waitingSince||q.queuedAt||Date.now()))>=600000}).length})</button><button type="button" class="picker-filter ${courtPickerFilters.wait===15?'active':''}" data-filter-type="wait" data-filter-value="15" onclick="setCourtPickerFilter('wait',15,this)">${QUEUEING_CLOCK_ICON_MARKUP}15m+ (${state.queue.filter(pid=>{const q=player(pid);return q&&(Date.now()-(q.waitingSince||q.queuedAt||Date.now()))>=900000}).length})</button></div></div><div class="picker-player-list">${state.queue.slice().sort((a,b)=>{const pa=player(a),pb=player(b);return (Number(pa?.waitingSince||pa?.queuedAt||Date.now())-Number(pb?.waitingSince||pb?.queuedAt||Date.now()))||(Number(a)-Number(b));}).map(pid=>{const qp=player(pid);if(!qp)return '';const wait=Math.max(0,Math.floor((Date.now()-(qp.waitingSince||qp.queuedAt||Date.now()))/60000));return `<button class="picker-player ${pickerCandidateHistoryClass(c.id,qp.id)}" data-player-id="${Number(qp.id)}" data-player-name="${esc(`${displayPlayerName(qp)} ${qp.nickname||''}`).toLowerCase()}" data-category="${esc(qp.category||'')}" data-gender="${esc(qp.gender||'')}" data-queued-at="${Number(qp.waitingSince||qp.queuedAt||Date.now())}" data-wait="${wait}" onclick="choosePlayerForCourt(${pid},${c.id})"><span class="picker-info"><span class="picker-meta"><b>${displayPlayerNameMarkup(qp, $('courtPickerSearch')?.value||'')}</b><span class="picker-gender ${qp.gender==='Female'?'female':'male'}">${genderSvgIcon(qp.gender)}</span><span class="picker-category ${qp.category?'skill-'+qp.category.toLowerCase():''}">${esc(qp.category||'CAT')}</span>${getLockedPartnerId(qp.id)!=null?`<span class="partner-inline-badge" title="Locked-in partner"><span class="partner-inline-lock" aria-hidden="true">${queueLockSvgMarkup(true, `court-picker-ready-${c.id}-${qp.id}`)}</span><span class="partner-inline-name" data-full-name="${esc(displayPlayerName(player(getLockedPartnerId(qp.id))))}">${esc(String(player(getLockedPartnerId(qp.id))?.name||'').trim().split(/\s+/)[0]||displayPlayerName(player(getLockedPartnerId(qp.id))))}</span></span>`:''}${pickerCandidateHistoryMarkup(c.id,qp.id)}</span>${renderPickerRecordLine(qp,courtRankingStats)}</span><span class="picker-wait ${wait>=15?'wait-red':wait>=10?'wait-yellow':''}">${QUEUEING_CLOCK_ICON_MARKUP}${formatWaitingDuration(wait)}</span></button>`}).join('')||'<div class="picker-empty">No players waiting in Queue.</div>'}</div></div>` : ''}
      <div class="ready-actions ready-actions-v2">
        ${selected && ps.length<playerLimit
          ? `<button class="ready-cancel active picker-cancel" onclick="cancelCourtPicker(${c.id})">CANCEL</button>
             <button class="auto-match-ready" onclick="autoMatchVariety(${c.id})">AUTO-MATCH VARIETY</button>
             ${c.waitingOnly?`<button class="start" disabled>WAITING FOR COURT</button>`:`<button class="start" onclick="startMatch(${c.id})" disabled>START MATCHMAKING</button>`}`
          : `<button class="ready-cancel ${ps.length===playerLimit?'active':''}" onclick="${ps.length===playerLimit?`cancelReadyMatch(${c.id})`:`autoMatchVariety(${c.id})`}">${ps.length===playerLimit?'CANCEL MATCH':'AUTO-MATCH VARIETY'}</button>
             ${courtMixActionButtonMarkup(c,{disabled:ps.length!==playerLimit,uppercase:true})}
             ${c.waitingOnly?`<button class="start" disabled>${ps.length===playerLimit?'WAITING FOR COURT':'WAITING COURT'}</button>`:`<button class="start" onclick="startMatch(${c.id})" ${ps.length!==playerLimit?'disabled':''}>START MATCHMAKING</button>`}` }
      </div>
    </div></div>`;  }).join('')||'<div class="court-empty-state" data-queue-key="empty-courts"><div class="court-empty-icon" aria-hidden="true">🏟️</div><div class="court-empty-text">No courts yet. Click "Add Court" to set up your courts!</div></div>';

  const waitingHtml=waitingCourts.map(c=>{
    const slots=[0,1,2,3].map(i=>player(c.players[i]));
    const ps=slots.filter(Boolean), selected=state.selectedCourt===c.id;
    const playerLimit=courtPlayerLimit(c), singlesMode=isSinglesCourt(c);
    const team1=singlesMode?[slots[0],null]:slots.slice(0,2), team2=singlesMode?[slots[1],null]:slots.slice(2,4);
    const matchBefore=isBracketCourtMatchBefore(c);
    return `<div class="court-card waiting-court-card" data-queue-key="waiting-court-${c.id}"><div class="court-box ready-box waiting-box${ps.length===0?' empty-court-box':''}">
      <div class="court-head ready-head waiting-head"><div class="court-title"><span class="court-logo" aria-hidden="true">🏟️</span><b>Court #</b></div><div class="court-head-right"><span class="waiting-order-controls" role="group" aria-label="Reorder waiting court"><button type="button" class="waiting-order-btn waiting-order-up" ${waitingCourts.indexOf(c)===0?'disabled':''} title="Move waiting court up" aria-label="Move waiting court up" onclick="event.stopPropagation();moveWaitingCourt(${c.id},'up')"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 7.5 6 4.5l3 3"/></svg></button><button type="button" class="waiting-order-btn waiting-order-down" ${waitingCourts.indexOf(c)===waitingCourts.length-1?'disabled':''} title="Move waiting court down" aria-label="Move waiting court down" onclick="event.stopPropagation();moveWaitingCourt(${c.id},'down')"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 4.5 3 3 3-3"/></svg></button></span><button class="court-expand" ${ps.length ? '' : 'disabled'} title="${ps.length ? 'Expand court' : 'Court is empty'}" aria-label="${ps.length ? 'Expand court' : 'Court is empty'}" aria-disabled="${ps.length ? 'false' : 'true'}" onclick="event.stopPropagation();toggleCourtExpand(${c.id})">${queueingExpandIconMarkup()}</button>${state.pendingRemoveCourt===c.id ? '' : `<button class="court-remove court-x-delete" title="Delete waiting court" aria-label="Delete waiting court" onclick="event.stopPropagation();requestRemoveCourt(${c.id})">❌</button>`}<span class="status"><span class="status-dot ready"></span> UP NEXT</span></div></div>
      ${state.pendingRemoveCourt===c.id ? `<div class="court-delete-confirm-row"><span class="court-delete-message">Remove this court?</span><button class="court-confirm-yes" onclick="event.stopPropagation();requestRemoveCourt(${c.id})">Yes, Remove</button><button class="court-confirm-no" onclick="event.stopPropagation();cancelRemoveCourt(${c.id})">No</button></div>` : ''}
      <div class="ready-meta"><div class="ready-meta-left"><span class="ready-selected">${ps.length}/${playerLimit} <b>players selected</b></span></div><span class="ready-meta-hint">${state.autoPromoteWaitingCourts===false?'Auto move paused — Thunder is Off':'Moves to the next available court automatically'}</span></div>
      <div class="ready-match-sheet${isBracketCourtMode(c)?' bracket-ready-match-sheet':''}">
        <div class="ready-match-team ready-team-one ${!isBracketCourtMode(c) && !singlesMode && !!team1[0] && !!team1[1] && werePairedBefore(team1[0].id,team1[1].id)?'has-paired-before':''}${matchBefore?' has-match-before':''}"><div class="ready-team-heading">${singlesMode?'PLAYER 1':'TEAM 1'}${!isBracketCourtMode(c) && !singlesMode && !!team1[0] && !!team1[1] && werePairedBefore(team1[0].id,team1[1].id)?' <span class="paired-before-label">(Paired Before)</span>':''}${matchBefore?' <span class="match-before-label ready-team-match-before">(Match Before)</span>':''}</div><div class="ready-team-players">${readySlot(team1[0],c.id,0,true,courtRankingStats)}${singlesMode?'':readySlot(team1[1],c.id,1,true,courtRankingStats)}</div></div>
        <div class="ready-match-vs ${matchBefore?'match-before-vs':''}">VS</div>
        <div class="ready-match-team ready-team-two ${!isBracketCourtMode(c) && !singlesMode && !!team2[0] && !!team2[1] && werePairedBefore(team2[0].id,team2[1].id)?'has-paired-before':''}${matchBefore?' has-match-before':''}"><div class="ready-team-heading">${singlesMode?'PLAYER 2':'TEAM 2'}${!isBracketCourtMode(c) && !singlesMode && !!team2[0] && !!team2[1] && werePairedBefore(team2[0].id,team2[1].id)?' <span class="paired-before-label">(Paired Before)</span>':''}${matchBefore?' <span class="match-before-label ready-team-match-before">(Match Before)</span>':''}</div><div class="ready-team-players">${readySlot(team2[0],c.id,singlesMode?1:2,true,courtRankingStats)}${singlesMode?'':readySlot(team2[1],c.id,3,true,courtRankingStats)}</div></div>
      </div>
      ${selected && ps.length<playerLimit ? `<div class="court-picker"><div class="picker-title"><div class="picker-search-wrap"><span class="picker-search-icon" aria-hidden="true"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"></circle><path d="M16 16l4 4"></path></svg></span><input id="courtPickerSearch" class="picker-search" type="search" placeholder="Search player..." autocomplete="off" value="${esc(courtPickerSearchTerm)}" oninput="filterCourtPicker()"></div><div class="picker-filter-row category-filters"><button type="button" class="picker-filter ${courtPickerFilters.category==='ALL'?'active':''}" data-filter-type="category" data-filter-value="ALL" onclick="setCourtPickerFilter('category','ALL',this)">All (${state.queue.length})</button>${['BEG','NOV','INT','ADV','EXP'].map(cat=>{const n=state.queue.filter(pid=>player(pid)?.category===cat).length;return `<button type="button" class="picker-filter skill-${cat.toLowerCase()} ${courtPickerFilters.category===cat?'active':''}" data-filter-type="category" data-filter-value="${cat}" onclick="setCourtPickerFilter('category','${cat}',this)">${cat} (${n})</button>`}).join('')}</div><div class="picker-filter-row gender-filters"><button type="button" class="picker-filter ${courtPickerFilters.gender==='ALL'?'active':''}" data-filter-type="gender" data-filter-value="ALL" onclick="setCourtPickerFilter('gender','ALL',this)">All (${state.queue.length})</button><button type="button" class="picker-filter gender-male ${courtPickerFilters.gender==='Male'?'active':''}" data-filter-type="gender" data-filter-value="Male" onclick="setCourtPickerFilter('gender','Male',this)">${genderSvgIcon('Male')} M (${state.queue.filter(pid=>player(pid)?.gender==='Male').length})</button><button type="button" class="picker-filter gender-female ${courtPickerFilters.gender==='Female'?'active':''}" data-filter-type="gender" data-filter-value="Female" onclick="setCourtPickerFilter('gender','Female',this)">${genderSvgIcon('Female')} F (${state.queue.filter(pid=>player(pid)?.gender==='Female').length})</button></div><div class="picker-filter-row wait-filters"><button type="button" class="picker-filter ${courtPickerFilters.wait===0?'active':''}" data-filter-type="wait" data-filter-value="0" onclick="setCourtPickerFilter('wait',0,this)">${QUEUEING_CLOCK_ICON_MARKUP}All (${state.queue.length})</button><button type="button" class="picker-filter ${courtPickerFilters.wait===5?'active':''}" data-filter-type="wait" data-filter-value="5" onclick="setCourtPickerFilter('wait',5,this)">${QUEUEING_CLOCK_ICON_MARKUP}5m+</button><button type="button" class="picker-filter ${courtPickerFilters.wait===10?'active':''}" data-filter-type="wait" data-filter-value="10" onclick="setCourtPickerFilter('wait',10,this)">${QUEUEING_CLOCK_ICON_MARKUP}10m+</button><button type="button" class="picker-filter ${courtPickerFilters.wait===15?'active':''}" data-filter-type="wait" data-filter-value="15" onclick="setCourtPickerFilter('wait',15,this)">${QUEUEING_CLOCK_ICON_MARKUP}15m+</button></div></div><div class="picker-player-list">${state.queue.slice().sort((a,b)=>{const pa=player(a),pb=player(b);return (Number(pa?.waitingSince||pa?.queuedAt||Date.now())-Number(pb?.waitingSince||pb?.queuedAt||Date.now()))||(Number(a)-Number(b));}).map(pid=>{const qp=player(pid);if(!qp)return '';const wait=Math.max(0,Math.floor((Date.now()-(qp.waitingSince||qp.queuedAt||Date.now()))/60000));return `<button class="picker-player ${pickerCandidateHistoryClass(c.id,qp.id)}" data-player-id="${Number(qp.id)}" data-player-name="${esc(`${displayPlayerName(qp)} ${qp.nickname||''}`).toLowerCase()}" data-category="${esc(qp.category||'')}" data-gender="${esc(qp.gender||'')}" data-queued-at="${Number(qp.waitingSince||qp.queuedAt||Date.now())}" data-wait="${wait}" onclick="choosePlayerForCourt(${pid},${c.id})"><span class="picker-info"><span class="picker-meta"><b>${displayPlayerNameMarkup(qp, $('courtPickerSearch')?.value||'')}</b><span class="picker-gender ${qp.gender==='Female'?'female':'male'}">${genderSvgIcon(qp.gender)}</span><span class="picker-category ${qp.category?'skill-'+qp.category.toLowerCase():''}">${esc(qp.category||'CAT')}</span>${getLockedPartnerId(qp.id)!=null?`<span class="partner-inline-badge" title="Locked-in partner"><span class="partner-inline-lock" aria-hidden="true">${queueLockSvgMarkup(true, `court-picker-waiting-${c.id}-${qp.id}`)}</span><span class="partner-inline-name" data-full-name="${esc(displayPlayerName(player(getLockedPartnerId(qp.id))))}">${esc(String(player(getLockedPartnerId(qp.id))?.name||'').trim().split(/\s+/)[0]||displayPlayerName(player(getLockedPartnerId(qp.id))))}</span></span>`:''}${pickerCandidateHistoryMarkup(c.id,qp.id)}</span>${renderPickerRecordLine(qp,courtRankingStats)}</span><span class="picker-wait ${wait>=15?'wait-red':wait>=10?'wait-yellow':''}">${QUEUEING_CLOCK_ICON_MARKUP}${formatWaitingDuration(wait)}</span></button>`}).join('')||'<div class="picker-empty">No players waiting in Queue.</div>'}</div></div>` : ''}
      <div class="ready-actions ready-actions-v2">${selected && ps.length<playerLimit?`<button class="ready-cancel active picker-cancel" onclick="cancelCourtPicker(${c.id})">CANCEL</button><button class="auto-match-ready" onclick="autoMatchVariety(${c.id})">AUTO-MATCH VARIETY</button><button class="start" disabled>WAITING FOR COURT</button>`:`<button class="ready-cancel ${ps.length===playerLimit?'active':''}" onclick="${ps.length===playerLimit?`cancelReadyMatch(${c.id})`:`autoMatchVariety(${c.id})`}">${ps.length===playerLimit?'CANCEL MATCH':'AUTO-MATCH VARIETY'}</button>${courtMixActionButtonMarkup(c,{disabled:ps.length!==playerLimit,uppercase:true})}<button class="start" disabled>${ps.length===playerLimit?'WAITING FOR COURT':'WAITING COURT'}</button>`}</div>
    </div></div>`;
  }).join('');
  const waitingSectionHtml=waitingHtml
    ? `<div class="waiting-courts-section" data-queue-key="waiting-courts-group"><div class="waiting-courts-title" data-queue-key="waiting-courts-title">⏳ Waiting Courts<span>(${waitingCourts.length})</span><small>These are queue slots, not numbered matchmaking courts.</small></div>${waitingHtml}</div>`
    : '';
  const courtsMarkup=`${realCourtsHtml}${waitingSectionHtml}`;
  const courtsList=$('courtsList');
  if(IS_QUEUEING_PAGE)reconcileQueueingChildren(courtsList,courtsMarkup);
  else courtsList.innerHTML=courtsMarkup;

  // Reconciliation replaces picker controls when queue data changes. Restore
  // the search and active filters immediately instead of waiting for the timer.
  if(state.selectedCourt!==null&&courtsList.querySelector('.court-picker')){
    const search=courtsList.querySelector('.court-picker .picker-search');
    if(search&&search.value!==courtPickerSearchTerm)search.value=courtPickerSearchTerm;
    filterCourtPicker();
  }

  realCourts.filter(c=>c.playing).forEach(c=>updateSubmitState(c.id));
}

function cloneCourtSettings(){
  return state.courts.filter(c=>!c.waitingOnly).map(c=>({id:c.id,number:c.number,name:c.name,playing:!!c.playing,allowedSkills:Array.isArray(c.allowedSkills)?[...c.allowedSkills]:[]}));
}
function buildCourtSettingsQuickNumbers(){
  const existing=new Set((courtSettingsDraft||[]).map(c=>Number(c.number)||0));
  const result=[];
  for(let n=1;result.length<4;n++){
    if(!existing.has(n)) result.push(n);
  }
  return result;
}
function openCourtSettings(){
  courtSettingsDraft=cloneCourtSettings();
  if(!Array.isArray(courtSettingsDraft))courtSettingsDraft=[];
  courtSettingsQuickNumbers=buildCourtSettingsQuickNumbers();
  renderCourtSettings();
  $('courtSettingsModal').classList.remove('hidden');
  setTimeout(()=>{$('courtSettingsNameInput')?.focus();},0);
}
function closeCourtSettings(){ $('courtSettingsModal').classList.add('hidden'); courtSettingsDraft=null; if(IS_QUEUEING_PAGE&&new URLSearchParams(location.search).get('settings')==='1')window.location.replace('/manage'); }
function draftCourt(id){return courtSettingsDraft?.find(c=>c.id===id);}
function renderCourtSettings(){
  const pool=$('courtSettingsPool'), skills=$('courtSettingsSkills'), quick=$('courtSettingsQuickAdd');
  if(!pool||!skills||!quick)return;
  const courts=[...(courtSettingsDraft||[])].sort((a,b)=>(Number(a.number)||9999)-(Number(b.number)||9999));
  const count=$('courtSettingsPoolCount'); if(count)count.textContent=`(${courts.length} COURTS)`;
  pool.classList.toggle('court-pool-scroll', courts.length > 6);
  pool.innerHTML=courts.length?courts.map(c=>{
    const playing=!!c.playing;
    const statusText=playing?'Playing':'Waiting';
    return `<div class="court-pool-chip ${playing?'is-playing':'is-waiting'}" title="${statusText}"><span class="pool-dot" aria-label="${statusText}" title="${statusText}">•</span><b>${esc(courtDisplayName(c))}</b><button type="button" aria-label="Remove ${esc(courtDisplayName(c))}" onclick="removeCourtFromSettings(${c.id})" ${playing?'disabled title="Finish the match before removing this court"':''}>×</button></div>`;
  }).join(''):'<div class="settings-empty">No courts created yet.</div>';
  quick.innerHTML=[
    {start:1,end:3,label:'Court 1-3'},
    {start:1,end:5,label:'Court 1-5'},
    {start:3,end:5,label:'Court 3-5'},
    {start:1,end:8,label:'Court 1-8'}
  ].map(item=>`<button type="button" class="quick-court-btn" onclick="quickSetupCourts(${item.start},${item.end})">${item.label}</button>`).join('');
  skills.innerHTML=courts.length?courts.map(c=>{
    const allowed=new Set(c.allowedSkills||[]);
    return `<div class="court-skill-row"><div class="court-skill-name">${esc(courtDisplayName(c))}</div><div class="court-skill-buttons">${['BEG','NOV','INT','ADV','EXP'].map(cat=>`<button type="button" class="court-skill-btn ${allowed.has(cat)?'selected ':''}skill-${cat.toLowerCase()}" onclick="toggleCourtSkill(${c.id},'${cat}')">${cat}</button>`).join('')}</div></div>`;
  }).join(''):'<div class="settings-empty">Add a court to configure skill assignments.</div>';
}
function addCourtFromSettings(){
  const input=$('courtSettingsNameInput');
  const normalized=normalizeCourtEntry(input?.value||'');
  if(normalized?.error){toast(normalized.error);return;}
  const number=normalized.number||nextAvailableCourtNumber();
  const name=normalized.name||`Court ${number}`;
  if(courtSettingsDraft.some(c=>Number(c.number)===Number(number))){toast(`Court ${number} already exists.`);return;}
  courtSettingsDraft.push({id:Date.now()+Math.floor(Math.random()*1000),number,name,players:[],playing:false,start:null,target:state.eventRules.target,winBy:state.eventRules.winBy,scores:[0,0],allowedSkills:[],waitingOnly:false});
  if(Array.isArray(courtSettingsQuickNumbers)){
    const idx=courtSettingsQuickNumbers.indexOf(Number(number));
    if(idx>=0){
      courtSettingsQuickNumbers.splice(idx,1);
      const used=new Set([...(courtSettingsDraft||[]).map(c=>Number(c.number)||0),...courtSettingsQuickNumbers]);
      let next=Math.max(0,...courtSettingsQuickNumbers)+1;
      while(used.has(next))next++;
      courtSettingsQuickNumbers.push(next);
    }
  }
  if(input)input.value='';
  renderCourtSettings();
}
function quickSetupCourts(start,end){
  start=Number(start); end=Number(end);
  if(!Array.isArray(courtSettingsDraft))return;
  const existing=new Set(courtSettingsDraft.map(c=>Number(c.number)||0));
  let added=0;
  for(let number=start;number<=end;number++){
    if(existing.has(number))continue;
    courtSettingsDraft.push({id:Date.now()+Math.floor(Math.random()*100000)+number,number,name:`Court ${number}`,players:[],playing:false,start:null,target:state.eventRules.target,winBy:state.eventRules.winBy,scores:[0,0],allowedSkills:[],waitingOnly:false});
    existing.add(number); added++;
  }
  renderCourtSettings();
  toast(added?`Court setup ready. Save Changes to apply ${added} new court${added===1?'':'s'}.`:'All courts in that range already exist.');
}

function toggleCourtSkill(id,category){
  const c=draftCourt(id); if(!c)return;
  const set=new Set(c.allowedSkills||[]);
  if(set.has(category))set.delete(category);else set.add(category);
  c.allowedSkills=['BEG','NOV','INT','ADV','EXP'].filter(x=>set.has(x));
  renderCourtSettings();
}
function removeCourtFromSettings(id){
  const c=draftCourt(id); if(!c)return;
  if(c.playing){toast('Finish or cancel the LIVE match before removing the court.');return;}
  const players=Array.isArray(c.players)?c.players:[];
  if(players.length){
    // Draft courts normally mirror live courts; move players back only when the saved change is applied.
    const live=state.courts.find(x=>x.id===id);
    if(live?.players?.length){toast(`${courtDisplayName(live)} has players selected. Remove them from the court first.`);return;}
  }
  const removedNumber=Number(c.number);
  courtSettingsDraft=courtSettingsDraft.filter(x=>x.id!==id);
  if(!Array.isArray(courtSettingsQuickNumbers))courtSettingsQuickNumbers=buildCourtSettingsQuickNumbers();
  if(removedNumber>0 && !courtSettingsQuickNumbers.includes(removedNumber)){
    courtSettingsQuickNumbers.push(removedNumber);
    courtSettingsQuickNumbers.sort((a,b)=>a-b);
    if(courtSettingsQuickNumbers.length>4){
      courtSettingsQuickNumbers.pop();
    }
  }
  renderCourtSettings();
}
function saveCourtSettings(){
  if(!Array.isArray(courtSettingsDraft))return;
  const removed=state.courts.filter(c=>!c.waitingOnly && !courtSettingsDraft.some(d=>d.id===c.id));
  if(removed.some(c=>c.playing)){toast('A LIVE court cannot be removed.');return;}
  const removedWithPlayers=removed.find(c=>Array.isArray(c.players)&&c.players.length);
  if(removedWithPlayers){toast(`${courtDisplayName(removedWithPlayers)} still has players. Remove its players first.`);return;}
  courtSettingsDraft.forEach(d=>{
    const c=state.courts.find(x=>x.id===d.id);
    if(c)c.allowedSkills=[...(d.allowedSkills||[])];
  });
  removed.forEach(c=>{state.courts=state.courts.filter(x=>x.id!==c.id);if(state.selectedCourt===c.id)state.selectedCourt=null;});
  const newDrafts=courtSettingsDraft.filter(d=>!state.courts.some(c=>c.id===d.id));
  newDrafts.forEach(d=>state.courts.push({...d,players:[],playing:false,start:null,scores:[0,0],target:state.eventRules.target,winBy:state.eventRules.winBy,allowedSkills:[...(d.allowedSkills||[])]}));
  state.courts.sort((a,b)=>(Number(a.number)||9999)-(Number(b.number)||9999));
  saveState(); closeCourtSettings(); render(); toast('Court settings saved.');
}


function parseDurationSeconds(value){
  const raw=String(value||'').trim();
  const m=raw.match(/^(\d+):(\d{1,2})$/);
  if(m)return (Number(m[1])||0)*60+(Number(m[2])||0);
  const min=raw.match(/(\d+)\s*m/i);
  if(min)return (Number(min[1])||0)*60;
  return 0;
}

function formatTotalMatchMinutes(seconds){
  const totalMinutes=Math.floor(Math.max(0,Number(seconds)||0)/60);
  if(totalMinutes < 60) return `${totalMinutes}m`;
  const hours=Math.floor(totalMinutes/60);
  const minutes=totalMinutes%60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

function getRankingStats(){
  // Ranking includes every registered player, whether currently queued or in Left Players.
  // Match participation is counted independently from the result: a completed match
  // still counts even when an older/imported log has no resolvable winner information.
  const rankingPlayers=[...new Map([...state.players,...state.left].map(p=>[String(p.id),p])).values()];
  const stats=new Map(rankingPlayers.map(p=>[p.id,{matches:0,wins:0,losses:0,xp:0,totalSeconds:0}]));
  const statsById=new Map(rankingPlayers.map(p=>[String(p.id),stats.get(p.id)]));
  const normName=value=>String(value||'').trim().toLowerCase().replace(/\s+/g,' ');
  const asNames=value=>Array.isArray(value)?value.map(normName).filter(Boolean):[];
  const asIds=value=>Array.isArray(value)?value.filter(id=>id!==null&&id!==undefined&&String(id)!=='').map(id=>String(id)) : [];
  const splitTeamNames=value=>String(value||'').split(/\s*&\s*/).map(normName).filter(Boolean);

  (Array.isArray(state.logs)?state.logs:[]).forEach(log=>{
    if(!log||typeof log!=='object')return;
    const team1Players=Array.isArray(log.team1Players)?log.team1Players:[];
    const team2Players=Array.isArray(log.team2Players)?log.team2Players:[];
    const team1Ids=asIds(log.team1Ids?.length?log.team1Ids:team1Players.map(p=>p?.id));
    const team2Ids=asIds(log.team2Ids?.length?log.team2Ids:team2Players.map(p=>p?.id));
    const team1Names=asNames(log.team1Names?.length?log.team1Names:team1Players.map(p=>p?.name));
    const team2Names=asNames(log.team2Names?.length?log.team2Names:team2Players.map(p=>p?.name));
    const winnerNames=new Set(splitTeamNames(log.winner));
    const loserNames=new Set(splitTeamNames(log.loser));
    const team1IdSet=new Set(team1Ids),team2IdSet=new Set(team2Ids);
    const hasReliableTeamIds=team1Ids.length>0&&team2Ids.length>0;
    const hasTeamNames=team1Names.length>0&&team2Names.length>0;

    // Read both regular and typographic dash characters from older/imported scores.
    const scoreText=String(log.score??'').trim().replace(/[–—−]/g,'-');
    const scoreMatch=scoreText.match(/^(\d+)\s*-\s*(\d+)$/);
    const score1=scoreMatch?Number(scoreMatch[1]):NaN;
    const score2=scoreMatch?Number(scoreMatch[2]):NaN;
    const scoreWinner=scoreMatch&&Number.isFinite(score1)&&Number.isFinite(score2)&&score1!==score2?(score1>score2?1:2):null;
    const savedWinnerValue=String(log.winnerTeam??'').trim().toLowerCase();
    const numericWinner=Number(savedWinnerValue);
    const savedWinnerSide=numericWinner===1||numericWinner===2
      ? numericWinner
      : (/^(team\s*)?1$|^(team\s*)?one$/.test(savedWinnerValue)?1
        : (/^(team\s*)?2$|^(team\s*)?two$/.test(savedWinnerValue)?2:null));
    const winningSide=scoreWinner||savedWinnerSide;
    const durationSeconds=parseDurationSeconds(log.duration);

    rankingPlayers.forEach(playerRecord=>{
      const st=stats.get(playerRecord.id);
      const playerId=String(playerRecord.id);
      const pname=normName(playerRecord.name);
      const isWinner=winnerNames.has(pname);
      const isLoser=loserNames.has(pname);
      let side=0;
      if(hasReliableTeamIds){
        if(team1IdSet.has(playerId))side=1;
        else if(team2IdSet.has(playerId))side=2;
      }else if(hasTeamNames){
        const inTeam1=team1Names.includes(pname);
        const inTeam2=team2Names.includes(pname);
        if(inTeam1!==inTeam2)side=inTeam1?1:2;
      }

      // A player belongs to the match when their team membership is established,
      // or when the legacy record contains only explicit winner/loser name labels.
      const legacyNameParticipation=!hasReliableTeamIds&&!hasTeamNames&&(isWinner!==isLoser);
      const participated=side!==0||legacyNameParticipation;
      if(!participated)return;

      st.matches++;
      st.totalSeconds+=durationSeconds;

      // Resolve W/L separately so a missing/ambiguous result never erases a real match.
      let result='';
      if(side&&winningSide)result=side===winningSide?'win':'loss';
      else if(isWinner!==isLoser)result=isWinner?'win':'loss';
      if(result==='win'){st.wins++;st.xp+=20;}
      else if(result==='loss'){st.losses++;st.xp+=8;}
    });
  });

  // Include currently live match time without counting an unfinished match as a result.
  state.courts.filter(c=>c.playing&&c.start).forEach(c=>{
    const startedAt=new Date(c.start).getTime();
    const liveSeconds=Number.isFinite(startedAt)?Math.max(0,Math.floor((Date.now()-startedAt)/1000)):0;
    (c.players||[]).forEach(id=>{
      const st=statsById.get(String(id));
      if(st)st.totalSeconds+=liveSeconds;
    });
  });
  stats.forEach(st=>{st.winRate=st.matches?Math.round((st.wins/st.matches)*100):0;});
  return stats;
}
function isPlayerIdPlaying(playerId,playerRecord=null){
  const id=playerId===null||playerId===undefined?'':String(playerId).trim();
  const assignedCourtId=playerRecord?.court===null||playerRecord?.court===undefined?'':String(playerRecord.court).trim();
  if(!id&&!assignedCourtId)return false;
  // The active court's player list is authoritative. Keep the player.court
  // reference as a fallback for older snapshots that do not include that list.
  return (Array.isArray(state.courts)?state.courts:[]).some(court=>{
    if(!court?.playing)return false;
    const courtId=court.id===null||court.id===undefined?'':String(court.id).trim();
    const listedOnCourt=!!id&&Array.isArray(court.players)&&court.players.some(courtPlayerId=>String(courtPlayerId??'').trim()===id);
    const assignedToCourt=!!assignedCourtId&&!!courtId&&assignedCourtId===courtId;
    return listedOnCourt||assignedToCourt;
  });
}
function isPlayerPlaying(p){
  return !!p&&isPlayerIdPlaying(p.id,p);
}
function buildLeaderboardDisplayEntries(visiblePlayers,stats,leaderboardRankByMember){
  const visibleById=new Map(visiblePlayers.map(person=>[String(person.id),person]));
  const consumed=new Set();
  const entries=[];
  visiblePlayers.forEach(person=>{
    const id=String(person.id);
    if(consumed.has(id))return;
    const partnerId=getLockedPartnerId(person.id);
    const partner=partnerId!=null?visibleById.get(String(partnerId)):null;
    const personStats=stats.get(person.id)||null;
    // A locked-in pair is one visual ranking row in every matching mode.
    // The first member is already the higher-ranked player in this list, so
    // their existing individual stat line remains the row's ranking reference
    // when partners have different historical match records.
    const members=partner&&!consumed.has(String(partner.id))?[person,partner]:[person];
    members.forEach(member=>consumed.add(String(member.id)));
    const memberRanks=members.map(member=>Number(leaderboardRankByMember?.get?.(String(member.id))||0)).filter(Boolean);
    entries.push({members,stats:personStats||{winRate:0,wins:0,losses:0,matches:0,totalSeconds:0},rank:memberRanks.length?Math.min(...memberRanks):entries.length+1});
  });
  return entries;
}
function renderLeaderboardMemberLine(person,uniqueKey='ranking'){
  // Reuse Bracket Mode's exact member markup for locked-in players only;
  // keep the existing Solo row markup unchanged.
  if(getLockedPartnerId(person?.id))return renderTournamentMemberRow(person,'ranking');
  const level=person.level||person.rankLevel||person.levelName||'';
  return `<div class="ranking-name-line ranking-member-line"><b>${displayPlayerNameMarkup(person)}</b>${renderRankingGenderIcon(person)}${person.category?`<span class="rank-category skill-${String(person.category).toLowerCase()}">${esc(person.category)}</span>`:''}${level?`<span class="ranking-level">${esc(String(level).startsWith('Lv')?String(level):`Lv${level}`)}</span>`:''}</div>`;
}
function compareLeaderboardPlayers(a,b,stats){
  const sa=stats.get(a.id)||{winRate:0,wins:0,losses:0,matches:0};
  const sb=stats.get(b.id)||{winRate:0,wins:0,losses:0,matches:0};
  const rateA=sa.matches?sa.wins/sa.matches:0;
  const rateB=sb.matches?sb.wins/sb.matches:0;
  // Clear, predictable standings: most wins first; win percentage breaks ties,
  // followed by fewer losses and then a stable alphabetical order.
  return (Number(sb.wins)||0)-(Number(sa.wins)||0)
    || rateB-rateA
    || (Number(sa.losses)||0)-(Number(sb.losses)||0)
    || (Number(sb.matches)||0)-(Number(sa.matches)||0)
    || String(a.name||'').localeCompare(String(b.name||''));
}

function closePodiumExpandModal(){
  $('podiumExpandModal')?.classList.add('hidden');
  document.body.classList.remove('podium-modal-open');
}
function getRankingProgressFillClass(winRate){
  const percentage=Number(winRate);
  // Keep zero / missing percentages on the existing default teal color.
  if(!Number.isFinite(percentage)||percentage<=0)return 'ranking-progress-fill--normal';
  if(percentage<20)return 'ranking-progress-fill--red';
  if(percentage<40)return 'ranking-progress-fill--amber';
  if(percentage<60)return 'ranking-progress-fill--yellow';
  if(percentage<80)return 'ranking-progress-fill--light-green';
  return 'ranking-progress-fill--green';
}

function isTournamentBracketMode(){
  return state.matchingMode==='team-bracket' && state.eventRules?.type!=='Singles';
}
function getTournamentRosterPlayer(id){
  const key=String(id);
  return [...(Array.isArray(state.players)?state.players:[]),...(Array.isArray(state.left)?state.left:[])]
    .find(person=>String(person?.id)===key)||null;
}
function getTournamentTeams(){
  const seen=new Set();
  return (Array.isArray(state.lockedPartners)?state.lockedPartners:[]).map(pair=>{
    if(!Array.isArray(pair)||pair.length!==2)return null;
    const ids=pair.map(id=>String(id));
    if(!ids[0]||!ids[1]||ids[0]===ids[1])return null;
    const key=JSON.stringify(ids.slice().sort());
    if(seen.has(key))return null;
    seen.add(key);
    const players=ids.map(getTournamentRosterPlayer);
    if(players.some(person=>!person))return null;
    return {key,ids,players,label:players.map(person=>displayPlayerName(person)).join(' & ')};
  }).filter(Boolean);
}
function calculateTournamentStandingsFromLogs(logs,legacyTeamKeys=[]){
  const teams=new Map();
  const legacyKeys=new Set((Array.isArray(legacyTeamKeys)?legacyTeamKeys:[]).map(String));
  const idsForSide=(log,side)=>{
    const saved=Array.isArray(log?.[`team${side}Ids`])?log[`team${side}Ids`]:[];
    const snapshots=Array.isArray(log?.[`team${side}Players`])?log[`team${side}Players`]:[];
    const source=saved.length?saved:snapshots.map(person=>person?.id);
    return [...new Set(source.filter(id=>id!==null&&id!==undefined&&String(id).trim()!=='').map(String))];
  };
  const scoreForLog=log=>{
    const match=String(log?.score??'').trim().replace(/[–—−]/g,'-').match(/^(\d+)\s*-\s*(\d+)$/);
    return match?{team1:Number(match[1]),team2:Number(match[2])}:null;
  };
  const teamSnapshot=(log,side,ids)=>{
    const snapshots=Array.isArray(log?.[`team${side}Players`])?log[`team${side}Players`]:[];
    const names=Array.isArray(log?.[`team${side}Names`])?log[`team${side}Names`]:[];
    return ids.map((id,index)=>{
      const saved=snapshots.find(person=>String(person?.id)===String(id))||snapshots[index]||{};
      return {...saved,id:String(id),name:String(saved.name||names[index]||`Player ${id}`),nickname:String(saved.nickname||'')};
    });
  };
  const ensureTeam=(ids,players)=>{
    const key=JSON.stringify(ids.slice().sort());
    if(!teams.has(key)){
      const safePlayers=teamSnapshot({team1Players:players},1,ids);
      teams.set(key,{key,ids:ids.slice(),players:safePlayers,label:safePlayers.map(person=>String(person.nickname?`${person.name} (${person.nickname})`:person.name)).join(' & '),matches:0,wins:0,losses:0,pointsFor:0,pointsAgainst:0,totalSeconds:0});
    }else{
      const current=teams.get(key);
      current.players=current.ids.map((id,index)=>{
        const existing=current.players[index]||{};
        const incoming=players.find(person=>String(person?.id)===String(id))||{};
        return {...existing,...Object.fromEntries(Object.entries(incoming).filter(([,value])=>value!==''&&value!==null&&value!==undefined)),id:String(id)};
      });
      current.label=current.players.map(person=>String(person.nickname?`${person.name} (${person.nickname})`:person.name)).join(' & ');
    }
    return teams.get(key);
  };
  const normalized=value=>String(value||'').trim().toLocaleLowerCase().replace(/\s+/g,' ');
  (Array.isArray(logs)?logs:[]).forEach(log=>{
    if(!log||typeof log!=='object'||String(log.type||'Doubles')==='Singles')return;
    const team1Ids=idsForSide(log,1),team2Ids=idsForSide(log,2);
    if(team1Ids.length!==2||team2Ids.length!==2||new Set([...team1Ids,...team2Ids]).size!==4)return;
    const key1=JSON.stringify(team1Ids.slice().sort()),key2=JSON.stringify(team2Ids.slice().sort());
    const savedMode=String(log.matchingMode||'').trim();
    const isBracketMatch=savedMode==='team-bracket'||(!savedMode&&legacyKeys.has(key1)&&legacyKeys.has(key2));
    if(!isBracketMatch)return;
    const score=scoreForLog(log);
    let winner=Number(log.winnerTeam);
    if(winner!==1&&winner!==2&&score&&score.team1!==score.team2)winner=score.team1>score.team2?1:2;
    if(winner!==1&&winner!==2){
      const winnerText=normalized(log.winner);
      const names1=(Array.isArray(log.team1Names)?log.team1Names:log.team1Players?.map(person=>person?.name)||[]).map(normalized).join(' & ');
      const names2=(Array.isArray(log.team2Names)?log.team2Names:log.team2Players?.map(person=>person?.name)||[]).map(normalized).join(' & ');
      if(winnerText&&winnerText===names1)winner=1;
      else if(winnerText&&winnerText===names2)winner=2;
    }
    if(winner!==1&&winner!==2)return;
    const team1=ensureTeam(team1Ids,teamSnapshot(log,1,team1Ids));
    const team2=ensureTeam(team2Ids,teamSnapshot(log,2,team2Ids));
    team1.matches++;team2.matches++;
    if(winner===1){team1.wins++;team2.losses++;}else{team2.wins++;team1.losses++;}
    if(score){team1.pointsFor+=score.team1;team1.pointsAgainst+=score.team2;team2.pointsFor+=score.team2;team2.pointsAgainst+=score.team1;}
    const duration=parseDurationSeconds(log.duration);team1.totalSeconds+=duration;team2.totalSeconds+=duration;
  });
  return [...teams.values()].map(team=>({...team,winRate:team.matches?Math.round(team.wins/team.matches*100):0,pointDifferential:team.pointsFor-team.pointsAgainst}))
    .sort((a,b)=>(b.wins-a.wins)||(b.winRate-a.winRate)||(a.losses-b.losses)||(b.pointDifferential-a.pointDifferential)||(b.pointsFor-a.pointsFor)||(b.matches-a.matches)||String(a.label||'').localeCompare(String(b.label||'')));
}
function refreshAutomaticTournamentPodium({force=false,save=false}={}){
  if(!force&&!isTournamentBracketMode())return false;
  const legacyTeamKeys=getTournamentTeams().map(team=>tournamentTeamKey(team.ids));
  const standings=calculateTournamentStandingsFromLogs(state.logs,legacyTeamKeys);
  const placements=standings.slice(0,3).map((team,index)=>({place:index+1,teamIds:team.ids.slice(0,2).map(String),teamNames:team.players.slice(0,2).map(person=>displayPlayerName(person)||String(person.name||'Player'))}));
  if(!placements.length)return false;
  const current=state.tournamentResults;
  const samePlacements=Array.isArray(current?.placements)&&JSON.stringify(current.placements.map(item=>({place:Number(item.place),teamIds:(item.teamIds||[]).map(String),teamNames:(item.teamNames||[]).map(String)})))===JSON.stringify(placements);
  if(samePlacements&&current?.source==='auto-match-results'&&current?.sessionId===String(state.sessionId||''))return false;
  state.tournamentResults={sessionId:String(state.sessionId||''),finalized:false,source:'auto-match-results',updatedAt:new Date().toISOString(),placements};
  if(save)saveState();
  return true;
}
function getTournamentPlacements(){
  const placements=Array.isArray(state.tournamentResults?.placements)?state.tournamentResults.placements:[];
  return placements.slice().sort((a,b)=>(Number(a.place)||99)-(Number(b.place)||99)).filter(item=>[1,2,3].includes(Number(item.place)));
}
function tournamentTeamKey(ids){
  return JSON.stringify((Array.isArray(ids)?ids:[]).map(String).sort());
}
function tournamentTeamFromPlacement(placement){
  const names=Array.isArray(placement?.teamNames)?placement.teamNames.map(String):[];
  const ids=Array.isArray(placement?.teamIds)?placement.teamIds.map(String):[];
  const key=tournamentTeamKey(ids);
  const team=getTournamentTeams().find(item=>tournamentTeamKey(item.ids)===key);
  const players=ids.slice(0,2).map((id,index)=>getTournamentRosterPlayer(id)||{
    id,
    name:names[index]||'Player',
    nickname:'',
    category:''
  });
  const resolvedNames=players.map((person,index)=>displayPlayerName(person)||names[index]||'Player');
  return {
    place:Number(placement?.place)||0,
    teamIds:ids,
    teamNames:names,
    players:team?.players||players,
    ids,
    key,
    label:team?.label||resolvedNames.filter(Boolean).join(' & ')||names.filter(Boolean).join(' & ')||'Team'
  };
}
function tournamentSkillBadgeMarkup(person,fullLabel=false){
  const rawCategory=String(person?.category||'').trim().toUpperCase();
  const categoryCode=cloudCategoryCode(rawCategory);
  const category=fullLabel
    ? (categoryCode?cloudCategoryLabel(categoryCode):rawCategory)
    : (categoryCode||rawCategory);
  const skillClass=categoryCode?` skill-${categoryCode.toLowerCase()}`:(rawCategory?` skill-${rawCategory.toLowerCase()}`:'');
  return `<span class="queue-court-skill-badge${skillClass}">${esc(category||'CAT')}</span>`;
}
function renderTournamentLockedPartnerBadge(person,uniqueKey){
  const partnerId=getLockedPartnerId(person?.id);
  if(!partnerId)return '';
  const lockedPartner=getTournamentRosterPlayer(partnerId)||player(partnerId)||{name:'partner'};
  const fullName=displayPlayerName(lockedPartner);
  const shortName=String(lockedPartner.name||'').trim().split(/\s+/)[0]||fullName;
  return `<span class="queue-locked-partner-inline queue-lock-icon-inline" title="Locked in with ${esc(fullName)}" aria-label="Locked in with ${esc(fullName)}" role="img">${queueLockSvgMarkup(true, uniqueKey)}<span class="queue-locked-partner-name">${esc(shortName)}</span></span>`;
}
function renderTournamentMemberRow(person,variant='podium'){
  const extraClass=variant==='ranking'?' tournament-ranking-member':'';
  // Podium cards show the compact skill code and omit the lock-in badge; the
  // paired Leaderboard retains the compact category code and lock indicator.
  const partnerBadge=variant==='podium'?'':renderTournamentLockedPartnerBadge(person,`bracket-${variant}-${person?.id??'player'}`);
  return `<div class="podium-player tournament-member-row${extraClass}">
    <b>${displayPlayerNameMarkup(person)}</b>
    ${renderRankingGenderIcon(person)}
    ${tournamentSkillBadgeMarkup(person,false)}
    ${partnerBadge}
  </div>`;
}
function renderTournamentMemberRows(team,variant='podium'){
  const players=Array.isArray(team?.players)?team.players:[];
  return players.slice(0,2).map(person=>renderTournamentMemberRow(person,variant)).join('');
}
function getTournamentTeamRankingStats(team,stats,standings=null){
  const bracketStandings=Array.isArray(standings)?standings:calculateTournamentStandingsFromLogs(state.logs,getTournamentTeams().map(item=>tournamentTeamKey(item.ids)));
  const key=tournamentTeamKey(team?.ids||team?.teamIds||[]);
  const result=bracketStandings.find(item=>item.key===key);
  if(!result)return {matches:0,wins:0,losses:0,winRate:0,totalSeconds:0,pointDifferential:0,pointsFor:0};
  return {matches:result.matches,wins:result.wins,losses:result.losses,winRate:result.winRate,totalSeconds:result.totalSeconds,pointDifferential:result.pointDifferential,pointsFor:result.pointsFor};
}
function getTournamentLeaderboardTeams(stats){
  const placements=getTournamentPlacements().map(tournamentTeamFromPlacement);
  const bracketStandings=calculateTournamentStandingsFromLogs(state.logs,getTournamentTeams().map(item=>tournamentTeamKey(item.ids)));
  const placementsByKey=new Map(placements.map(item=>[item.key,item.place]));
  const teams=getTournamentTeams().map(team=>({
    ...team,
    teamIds:team.ids,
    officialPlace:placementsByKey.get(tournamentTeamKey(team.ids))||0
  }));
  const knownKeys=new Set(teams.map(team=>tournamentTeamKey(team.ids)));
  bracketStandings.forEach(team=>{
    if(!knownKeys.has(team.key)){
      teams.push({...team,teamIds:team.ids,officialPlace:placementsByKey.get(team.key)||0});
      knownKeys.add(team.key);
    }
  });
  placements.forEach(item=>{
    if(!knownKeys.has(item.key))teams.push({...item,officialPlace:item.place});
  });
  const entries=teams.map(team=>({...team,stats:getTournamentTeamRankingStats(team,stats,bracketStandings)}))
    .filter(team=>team.stats.matches>0||team.officialPlace>0)
    .sort((a,b)=>{
      if(a.officialPlace&&b.officialPlace)return a.officialPlace-b.officialPlace;
      if(a.officialPlace)return -1;
      if(b.officialPlace)return 1;
      return (b.stats.wins-a.stats.wins)
        || (b.stats.winRate-a.stats.winRate)
        || (a.stats.losses-b.stats.losses)
        || (b.stats.pointDifferential-a.stats.pointDifferential)
        || (b.stats.pointsFor-a.stats.pointsFor)
        || (b.stats.matches-a.stats.matches)
        || String(a.label||'').localeCompare(String(b.label||''));
    });
  const occupied=new Set(entries.map(team=>team.officialPlace).filter(Boolean));
  let nextPosition=1;
  return entries.map(team=>{
    let position=team.officialPlace;
    if(!position){while(occupied.has(nextPosition))nextPosition++;position=nextPosition;occupied.add(position);nextPosition++;}
    return {...team,rank:position};
  });
}
function isTournamentTeamPlaying(team){
  const ids=(Array.isArray(team?.ids)?team.ids:(Array.isArray(team?.teamIds)?team.teamIds:[]))
    .map(id=>String(id)).filter(Boolean);
  if(ids.length!==2)return false;
  const teamPlayers=Array.isArray(team?.players)?team.players:[];
  // Match the other leaderboard modes: a paired row gets the live edge when
  // either member is identified on an active court, using the shared check.
  return ids.some(id=>{
    const player=teamPlayers.find(person=>String(person?.id)===id)||getTournamentRosterPlayer(id);
    return isPlayerIdPlaying(id,player);
  });
}
function renderTournamentLeaderboardRows(entries,searchQuery=''){
  const visible=entries.filter(team=>{
    if(searchQuery){
      const searchable=(team.players||[]).map(person=>[displayPlayerName(person),person?.name,person?.nickname].filter(Boolean).join(' ')).join(' ').toLocaleLowerCase();
      if(!searchable.includes(searchQuery))return false;
    }
    return true;
  });
  const filterActive=!!searchQuery;
  const empty=filterActive
    ? '<div class="leaderboard-filter-empty" role="status">No players match these filters.</div>'
    : '<div class="ranking-empty" aria-label="Player performance will appear after a completed match"></div>';
  return visible.map(team=>{
    const st=team.stats||{winRate:0,wins:0,losses:0,matches:0,totalSeconds:0};
    const rank=Number(team.rank)||0;
    const memberRows=renderTournamentMemberRows(team,'ranking');
    const isPlaying=isTournamentTeamPlaying(team);
    const rowClasses=['ranking-row',rank<=3?`rank-${rank}`:'',isPlaying?'is-court-playing':''].filter(Boolean).join(' ');
    return `<div class="${rowClasses}"${isPlaying?' data-court-status="playing"':''}>
      <div class="ranking-position">${rank<=3?['🥇','🥈','🥉'][rank-1]:`#${rank}`}</div>
      <div class="ranking-player tournament-ranking-player">
        ${memberRows}
        <div class="ranking-secondary tournament-ranking-secondary">
          <div class="ranking-progress"><div class="progress-track"><span class="${getRankingProgressFillClass(st.winRate)}" style="width:${st.winRate}%"></span></div></div>
          <div class="ranking-meta"><span class="ranking-play-time"><span class="play-time-icon" aria-hidden="true">${QUEUEING_CLOCK_ICON_MARKUP}</span>${formatTotalMatchMinutes(st.totalSeconds)}</span></div>
        </div>
      </div>
      <div class="ranking-result"><strong>${st.winRate}%</strong><span>${st.wins}W - ${st.losses}L</span><small>${st.matches} match${st.matches===1?'':'es'}</small></div>
    </div>`;
  }).join('')||empty;
}
function renderTournamentPodiumMarkup(expanded=false){
  const placements=getTournamentPlacements().map(tournamentTeamFromPlacement);
  const medals=['🥇','🥈','🥉'];
  if(!placements.length){
    return '<div class="tournament-podium-empty"><span class="tournament-podium-empty-medal">🏆</span><strong>Waiting for completed Bracket matches</strong><span>The podium updates automatically from recorded match results.</span></div>';
  }
  if(expanded){
    const ordered=[placements.find(item=>item.place===2),placements.find(item=>item.place===1),placements.find(item=>item.place===3)].filter(Boolean);
    const stage=ordered.map(item=>{
      const memberRows=(item.players||[]).slice(0,2).map(person=>`<div class="tournament-expanded-member-row"><span class="tournament-expanded-identity"><b>${displayPlayerNameMarkup(person)}</b>${renderRankingGenderIcon(person)}</span>${tournamentSkillBadgeMarkup(person,false)}${renderTournamentLockedPartnerBadge(person,`bracket-expanded-${person?.id??'player'}`)}</div>`).join('');
      return `<div class="expanded-podium-place place-${item.place}">
        <div class="expanded-podium-player tournament-expanded-podium-player">
          <div class="expanded-podium-medal">${medals[item.place-1]}</div>
          <div class="tournament-expanded-members">${memberRows}</div>
          <span>${item.place===1?'TOURNAMENT CHAMPION':item.place===2?'RUNNER-UP':'THIRD PLACE'}</span>
        </div>
        <div class="expanded-podium-block"><strong>${item.place}</strong><small>${item.place===1?'CHAMPION':item.place===2?'RUNNER-UP':'THIRD'}</small></div>
      </div>`;
    }).join('');
    return `<div class="expanded-podium-stage tournament-expanded-podium-stage">${stage}</div><p class="tournament-podium-footnote">Automatically ranked from completed Bracket match results.</p>`;
  }
  const rankingStats=getRankingStats();
  const bracketStandings=calculateTournamentStandingsFromLogs(state.logs,getTournamentTeams().map(team=>tournamentTeamKey(team.ids)));
  return [1,2,3].map(place=>{
    const item=placements.find(entry=>entry.place===place);
    if(!item)return '';
    const teamStats=getTournamentTeamRankingStats(item,rankingStats,bracketStandings);
    return `<article class="podium-card podium-${place} tournament-podium-card">
      <div class="podium-medal">${medals[place-1]}</div>
      <div class="tournament-podium-members">
        ${renderTournamentMemberRows(item,'podium')}
      </div>
      <div class="podium-rank">${place}<sup>${place===1?'ST':place===2?'ND':'RD'}</sup></div>
      <div class="podium-stats"><span>${teamStats.wins}W-${teamStats.losses}L · ${teamStats.matches} match${teamStats.matches===1?'':'es'} · ${teamStats.winRate}%</span></div>
    </article>`;
  }).join('');
}
function renderTournamentPodiumEditor(){
  const target=$('tournamentPodiumEditor');
  if(!target)return;
  const teams=getTournamentTeams();
  if(!teams.length){
    target.innerHTML='<div class="tournament-podium-editor-empty">No locked teams found. Return to the Queue List and use <b>Lock in Partner</b> to create at least three Doubles teams.</div>';
    return;
  }
  const current=new Map(getTournamentPlacements().map(item=>[Number(item.place),JSON.stringify((item.teamIds||[]).map(String).slice().sort())]));
  const labels={1:'1st Place · Champion',2:'2nd Place · Runner-up',3:'3rd Place · Third place'};
  target.innerHTML=[1,2,3].map(place=>{
    const selected=current.get(place)||'';
    const options=['<option value="">Select a locked team…</option>',...teams.map(team=>{
      const value=esc(team.key);
      const label=esc(team.label);
      const isSelected=selected===JSON.stringify(team.ids.slice().sort());
      return `<option value="${value}"${isSelected?' selected':''}>${label}</option>`;
    })].join('');
    return `<label class="tournament-podium-editor-row"><span>${labels[place]}</span><select class="tournament-podium-select" data-tournament-place="${place}">${options}</select></label>`;
  }).join('');
}
function openTournamentPodiumModal(){
  if(!isTournamentBracketMode()){toast('Tournament Podium is available only in Bracket (Fixed Partners) mode.');return;}
  renderTournamentPodiumEditor();
  $('tournamentPodiumModal')?.classList.remove('hidden');
}
function closeTournamentPodiumModal(){
  $('tournamentPodiumModal')?.classList.add('hidden');
}
function saveTournamentPodium(){
  if(!isTournamentBracketMode()){toast('Switch to Bracket (Fixed Partners) mode to save tournament placements.');return;}
  const teams=getTournamentTeams();
  const selected=[1,2,3].map(place=>({place,key:$(`tournamentPodiumModal`)?.querySelector(`[data-tournament-place="${place}"]`)?.value||''}));
  if(selected.some(item=>!item.key)){toast('Select a team for 1st, 2nd, and 3rd place.');return;}
  if(new Set(selected.map(item=>item.key)).size!==3){toast('A team can only occupy one podium position. Choose three different teams.');return;}
  const placements=selected.map(item=>{
    const team=teams.find(entry=>entry.key===item.key);
    if(!team)return null;
    return {place:item.place,teamIds:team.ids.slice(),teamNames:team.players.map(person=>displayPlayerName(person))};
  });
  if(placements.some(item=>!item)){toast('One selected team is no longer available. Refresh the team selections and try again.');renderTournamentPodiumEditor();return;}
  state.tournamentResults={sessionId:String(state.sessionId||''),finalized:true,updatedAt:new Date().toISOString(),placements};
  saveState();
  render();
  closeTournamentPodiumModal();
  toast('Official Tournament Podium saved.');
}
function clearTournamentPodium(){
  if(!state.tournamentResults)return;
  if(!window.confirm('Clear the official tournament podium for this session?'))return;
  state.tournamentResults=null;
  saveState();
  render();
  renderTournamentPodiumEditor();
  toast('Tournament Podium cleared.');
}
function openPodiumExpandModal(){
  renderExpandedPodium();
  const modal=$('podiumExpandModal');
  if(!modal)return;
  modal.classList.remove('hidden');
  document.body.classList.add('podium-modal-open');
}
function renderExpandedPodium(){
  const target=$('podiumExpandedContent');
  if(!target)return;
  const tournamentMode=isTournamentBracketMode();
  const title=$('podiumExpandTitle');
  const kicker=$('podiumExpandModal')?.querySelector('.podium-modal-kicker');
  const note=$('podiumExpandModal')?.querySelector('.podium-modal-head .modal-note');
  if(title)title.textContent=tournamentMode?'Tournament Podium':'Open Play Podium';
  if(kicker)kicker.textContent=tournamentMode?'AUTO TEAM STANDINGS':'LIVE RANKING';
  if(note)note.textContent=tournamentMode?'Team podium updates automatically from completed Bracket match results.':'Top players ranked by win rate, wins, and match performance.';
  if(tournamentMode){target.innerHTML=renderTournamentPodiumMarkup(true);return;}
  const stats=getRankingStats();
  const rankingPlayers=[...new Map([...state.players,...state.left].map(p=>[String(p.id),p])).values()];
  const ranked=rankingPlayers.filter(p=>(stats.get(p.id)?.matches||0)>0).sort((a,b)=>compareLeaderboardPlayers(a,b,stats));
  const top=ranked.slice(0,3);
  const medals=['🥇','🥈','🥉'];
  const podiumOrder=[top[1],top[0],top[2]].filter(Boolean);
  const stage=podiumOrder.map((p,i)=>{
    const actualRank=ranked.indexOf(p)+1;
    const st=stats.get(p.id)||{winRate:0,wins:0,losses:0,matches:0};
    return `<div class="expanded-podium-place place-${actualRank}">
      <div class="expanded-podium-player">
        <div class="expanded-podium-medal">${medals[actualRank-1]||'🏅'}</div>
        <span class="expanded-podium-identity"><b>${displayPlayerNameMarkup(p)}</b>${renderRankingGenderIcon(p)}</span>
        <span>${st.winRate}% win rate</span>
      </div>
      <div class="expanded-podium-block"><strong>${actualRank}</strong><small>${st.wins}W · ${st.losses}L</small></div>
    </div>`;
  }).join('');
  const remaining=ranked.slice(3);
  const rows=remaining.map((p,i)=>{
    const st=stats.get(p.id)||{winRate:0,wins:0,losses:0,matches:0,totalSeconds:0};
    return `<div class="expanded-ranking-row">
      <div class="expanded-ranking-position">#${i+4}</div>
      <div class="expanded-ranking-player">
        <div class="ranking-player-main">
          <div class="ranking-name-line">
            <b>${displayPlayerNameMarkup(p)}</b>
            <span class="expanded-ranking-gender ${p.gender==='Female'?'female':'male'}" aria-label="${p.gender==='Female'?'Female':'Male'}">${genderSvgIcon(p.gender)}</span>
            ${p.category?`<span class="rank-category queue-court-skill-badge skill-${String(p.category).toLowerCase()}">${esc(p.category)}</span>`:''}
            ${renderLockedPartnerNameBadge(p.id, `expanded-ranking-${p.id}`)}
            
          </div>
          <div class="expanded-ranking-secondary">
            <div class="ranking-progress"><div class="progress-track"><span class="${getRankingProgressFillClass(st.winRate)}" style="width:${st.winRate}%"></span></div></div>
            <div class="ranking-meta"><span class="ranking-play-time"><span class="play-time-icon" aria-hidden="true">${QUEUEING_CLOCK_ICON_MARKUP}</span>${formatTotalMatchMinutes(st.totalSeconds)}</span></div>
          </div>
        </div>
      </div>
      <div class="expanded-ranking-result"><strong>${st.winRate}%</strong><span>${st.wins}W - ${st.losses}L</span><small>${st.matches} match${st.matches===1?'':'es'}</small></div>
    </div>`;
  }).join('');
  target.innerHTML=ranked.length
    ? `<div class="expanded-podium-stage">${stage}</div>${remaining.length?`<div class="expanded-list-head"><span>PLAYER RANKING</span><span>${remaining.length} player${remaining.length===1?'':'s'}</span></div><div class="expanded-ranking-list">${rows}</div>`:''}`
    : '<div class="expanded-podium-empty">🏆<b>No podium results yet</b><span>Complete a match to start the ranking.</span></div>';
}

function leaderboardMatchCountPassesFilter(matchCount, selectedFilter){
  const matches=Math.max(0,Math.floor(Number(matchCount)||0));
  if(selectedFilter==='ALL')return true;
  if(selectedFilter==='1-3')return matches>=1&&matches<=3;
  if(selectedFilter==='3-6')return matches>=3&&matches<=6;
  if(selectedFilter==='6-9')return matches>=6&&matches<=9;
  if(selectedFilter==='9+')return matches>=9;
  return true;
}

function leaderboardPlayerMatchesActiveFilters(playerRecord, stats, searchQuery){
  const category=String(playerRecord.category||'').trim().toUpperCase();
  if(leaderboardCategoryFilter!=='ALL'&&category!==leaderboardCategoryFilter)return false;

  const matches=Number(stats.get(playerRecord.id)?.matches)||0;
  if(!leaderboardMatchCountPassesFilter(matches,leaderboardMatchesFilter))return false;

  const isLockedIn=!!getLockedPartnerId(playerRecord.id);
  if(leaderboardScopeFilter==='SOLO'&&isLockedIn)return false;
  if(leaderboardScopeFilter==='LOCK_IN'&&!isLockedIn)return false;

  if(searchQuery){
    const searchable=[displayPlayerName(playerRecord),playerRecord.name,playerRecord.nickname]
      .filter(Boolean).join(' ').toLocaleLowerCase();
    if(!searchable.includes(searchQuery))return false;
  }
  return true;
}

function renderResults(){
  const tournamentMode=isTournamentBracketMode();
  if(tournamentMode&&refreshAutomaticTournamentPodium({force:true}))saveState();
  const rankingTitle=document.querySelector('#rankingView .ranking-heading h2 span');
  const podiumExpandBtn=$('podiumExpandBtn');
  if(rankingTitle)rankingTitle.textContent=tournamentMode?'Tournament Podium':'Open Play Podium';
  if(podiumExpandBtn){podiumExpandBtn.classList.toggle('hidden',tournamentMode);podiumExpandBtn.title=tournamentMode?'Expand tournament podium':'Expand podium ranking';podiumExpandBtn.setAttribute('aria-label',tournamentMode?'Expand tournament podium':'Expand podium ranking');podiumExpandBtn.setAttribute('aria-hidden',tournamentMode?'true':'false');}
  const leaderboardTitle=document.querySelector('#rankingView .leaderboard-heading h2');
  if(leaderboardTitle)leaderboardTitle.textContent='Leaderboard';
  const stats=getRankingStats();
  // Rank all known players, including those temporarily moved to Left Players.
  const rankingPlayers=[...new Map([...state.players,...state.left].map(p=>[String(p.id),p])).values()];
  const r=rankingPlayers.filter(p=>(stats.get(p.id)?.matches||0)>0).sort((a,b)=>compareLeaderboardPlayers(a,b,stats));
  const leaderboardHeading=document.querySelector('#rankingView .leaderboard-heading');
  const tournamentTeamsForRanking=tournamentMode?getTournamentLeaderboardTeams(stats):[];
  if(leaderboardHeading)leaderboardHeading.hidden=tournamentMode?tournamentTeamsForRanking.length===0:r.length===0;

  const podium=$('podiumList');
  if(podium){
    if(tournamentMode){
      podium.innerHTML=renderTournamentPodiumMarkup(false);
    }else{
    const medals=['🥇','🥈','🥉'];
    podium.innerHTML=r.slice(0,3).map((p,i)=>{
      const st=stats.get(p.id)||{winRate:0,wins:0,losses:0,matches:0,xp:0};
      return `<div class="podium-card podium-${i+1}">
        <div class="podium-medal">${medals[i]}</div>
        <div class="podium-player"><b>${displayPlayerNameMarkup(p)}</b>${renderRankingGenderIcon(p)}<span class="queue-court-skill-badge ${p.category?'skill-'+String(p.category).toLowerCase():''}">${p.category?esc(p.category):'CAT'}</span>${renderLockedPartnerNameBadge(p.id, `podium-${p.id}`)}</div>
        <div class="podium-rank">${i+1}<sup>${i===0?'ST':i===1?'ND':'RD'}</sup></div>
        <div class="podium-stats"><span>${st.wins}W-${st.losses}L · ${st.matches} match${st.matches===1?'':'es'} · ${st.winRate}%</span></div>
      </div>`;
    }).join('');
    }
  }

  const leaderboardQuery=String($('leaderboardSearchInput')?.value||'').trim().toLocaleLowerCase();
  const leaderboardFilterControls=$('leaderboardFilterControls');
  const categoryFilterRow=leaderboardFilterControls?.querySelector('.leaderboard-category-filters');
  const matchFilterRow=leaderboardFilterControls?.querySelector('.leaderboard-match-filters');
  const playerFilterRow=leaderboardFilterControls?.querySelector('.leaderboard-player-filters');
  if(categoryFilterRow)categoryFilterRow.hidden=tournamentMode;
  if(matchFilterRow)matchFilterRow.hidden=tournamentMode;
  if(playerFilterRow)playerFilterRow.hidden=tournamentMode;
  $('rankingView')?.classList.toggle('tournament-bracket-mode',tournamentMode);

  if(tournamentMode){
    // In Bracket Mode, rank complete fixed teams together. Official podium places
    // take priority; remaining teams follow their combined player performance.
    $('rankingTable').innerHTML=renderTournamentLeaderboardRows(tournamentTeamsForRanking,leaderboardQuery);
  }else{
    // Rank the selected player type independently: Everyone, Solo, and Lock-in
    // each have a complete ranking (1, 2, 3, 4, 5, 6, 7, 8, 9, and onward).
    const leaderboardScopePlayers=r.filter(p=>{
      const isLockedIn=!!getLockedPartnerId(p.id);
      if(leaderboardScopeFilter==='SOLO')return !isLockedIn;
      if(leaderboardScopeFilter==='LOCK_IN')return isLockedIn;
      return true;
    });
    const leaderboardRankById=new Map(leaderboardScopePlayers.map((p,index)=>[String(p.id),index+1]));
    // Apply the other active filters together without limiting the ranking positions.
    const visibleLeaderboardPlayers=leaderboardScopePlayers
      .filter(p=>leaderboardPlayerMatchesActiveFilters(p,stats,leaderboardQuery));

    const leaderboardFilterActive=!!(leaderboardQuery||leaderboardCategoryFilter!=='ALL'||leaderboardMatchesFilter!=='ALL'||leaderboardScopeFilter!=='EVERYONE');
    const leaderboardEmptyMarkup=leaderboardFilterActive
      ? '<div class="leaderboard-filter-empty" role="status">No players match these filters.</div>'
      : '<div class="ranking-empty" aria-label="Leaderboard will appear after the first game"></div>';
    const leaderboardDisplayEntries=buildLeaderboardDisplayEntries(visibleLeaderboardPlayers,stats,leaderboardRankById);
    $('rankingTable').innerHTML=leaderboardDisplayEntries.map((entry,index)=>{
      const members=entry.members;
      const st=entry.stats;
      // Locked-in partners use the same one-card team layout as Bracket Mode.
      const rank=Number(entry.rank)||index+1;
      const isPlaying=members.some(isPlayerPlaying);
      const paired=members.length===2;
      const lockedInRow=members.some(person=>getLockedPartnerId(person.id));
      const rowClasses=['ranking-row',rank<=3?`rank-${rank}`:'',paired?'has-paired-members':'',isPlaying?'is-court-playing':''].filter(Boolean).join(' ');
      const memberMarkup=members.map(person=>renderLeaderboardMemberLine(person,'ranking')).join('');
      const secondaryMarkup=`<div class="ranking-secondary${lockedInRow?' tournament-ranking-secondary':''}">
        <div class="ranking-progress"><div class="progress-track"><span class="${getRankingProgressFillClass(st.winRate)}" style="width:${st.winRate}%"></span></div></div>
        <div class="ranking-meta"><span class="ranking-play-time"><span class="play-time-icon" aria-hidden="true">${QUEUEING_CLOCK_ICON_MARKUP}</span>${formatTotalMatchMinutes(st.totalSeconds)}</span></div>
      </div>`;
      const playerMarkup=lockedInRow
        ? `<div class="ranking-player tournament-ranking-player">${memberMarkup}${secondaryMarkup}</div>`
        : `<div class="ranking-player"><div class="ranking-player-main">${memberMarkup}${secondaryMarkup}</div></div>`;
      return `<div class="${rowClasses}"${isPlaying?' data-court-status="playing"':''}>
        <div class="ranking-position">${rank<=3?['🥇','🥈','🥉'][rank-1]:`#${rank}`}</div>
        ${playerMarkup}
        <div class="ranking-result"><strong>${st.winRate}%</strong><span>${st.wins}W - ${st.losses}L</span><small>${st.matches} match${st.matches===1?'':'es'}</small></div>
      </div>`;
    }).join('')||leaderboardEmptyMarkup;
  }

  if($('historyCount')) $('historyCount').textContent=`(${state.logs.length})`;
  renderHistoryTable();
}

function highlightSearchMatch(value, query, className='search-match-highlight'){
  const text=String(value??'');
  const needles=[...new Set((Array.isArray(query)?query:[query]).map(value=>String(value??'').trim()).filter(Boolean))]
    .sort((a,b)=>b.length-a.length);
  if(!needles.length)return esc(text);
  // Highlight every supplied search term while escaping both the regular
  // expression and rendered text so player names cannot inject HTML.
  const escapedNeedles=needles.map(needle=>needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
  const matcher=new RegExp(`(${escapedNeedles.join('|')})`,'ig');
  return text.split(matcher).map(part=>
    needles.some(needle=>part.toLocaleLowerCase()===needle.toLocaleLowerCase())
      ? `<mark class="${className}">${esc(part)}</mark>`
      : esc(part)
  ).join('');
}
function highlightHistorySearchMatch(value, query){
  return highlightSearchMatch(value, query, 'history-search-highlight');
}

const DUPR_CSV_COLUMNS=[
  'matchType','event','date',
  'playerA1','playerA1DuprId','playerA1ExternalId',
  'playerA2','playerA2DuprId','playerA2ExternalId',
  'playerB1','playerB1DuprId','playerB1ExternalId',
  'playerB2','playerB2DuprId','playerB2ExternalId',
  'teamAGame1','teamBGame1','teamAGame2','teamBGame2',
  'teamAGame3','teamBGame3','teamAGame4','teamBGame4',
  'teamAGame5','teamBGame5','scoreType','location'
];
function isDuprMarkedSessionName(value){
  const name=String(value||'').trim();
  return /^\(DUPR\s+MATCH\)/i.test(name)&&!/^\(NON\s+DUPR\s+MATCH\)/i.test(name);
}
function duprCleanId(value){
  const id=String(value??'').trim().toUpperCase();
  return !id||id==='NR'?'':id;
}
function duprCsvEscape(value){
  const text=String(value??'');
  return /[",\r\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text;
}
function duprCsvDate(value){
  const date=value?new Date(value):new Date();
  if(!Number.isFinite(date.getTime()))return '';
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function duprCsvPlayerIdFrom(record){
  if(!record)return '';
  return duprCleanId(record.duprId||record.duprID||record.dupr_id||record.dupr||'');
}
function duprCsvNormalizeName(value){return String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase();}
function resolveDuprCsvPlayer(log,side,index){
  const playerArray=Array.isArray(log[`${side}Players`])?log[`${side}Players`]:[];
  const playerIds=Array.isArray(log[`${side}Ids`])?log[`${side}Ids`]:[];
  const playerNames=Array.isArray(log[`${side}Names`])?log[`${side}Names`]:[];
  const snapshot=playerArray[index]||{};
  const id=snapshot.id??playerIds[index]??'';
  const name=String(snapshot.name||playerNames[index]||snapshot.nickname||'').trim();
  const activePlayers=[...(Array.isArray(state.players)?state.players:[]),...(Array.isArray(state.left)?state.left:[])];
  const byId=id!==''?activePlayers.find(player=>String(player.id)===String(id)):null;
  loadCloudRecords();
  const normalizedName=duprCsvNormalizeName(name||snapshot.name||snapshot.nickname||byId?.name);
  const byName=normalizedName?activePlayers.find(player=>duprCsvNormalizeName(player.name)===normalizedName):null;
  const cloudByName=normalizedName?(cloudRecords.players||[]).find(player=>duprCsvNormalizeName(player.name)===normalizedName):null;
  const active=byId||byName;
  const duprId=duprCsvPlayerIdFrom(active)||duprCsvPlayerIdFrom(cloudByName)||duprCsvPlayerIdFrom(snapshot);
  return {name:name||String(active?.name||cloudByName?.name||''),duprId,id};
}
function getDuprCsvRows(){
  const allLogs=Array.isArray(state.logs)?state.logs:[];
  const markedLogs=allLogs.filter(log=>log&&(log.duprMatch===true||isDuprMarkedSessionName(log.sessionName||state.sessionName)));
  const rows=[];
  const skipped={score:0,ids:0,players:0,format:0};
  markedLogs.forEach(log=>{
    const scoreText=String(log.score??'').trim();
    const scoreMatch=scoreText.match(/^(\d+)\s*-\s*(\d+)$/);
    if(log.recordingMode==='win-only'||!scoreMatch){skipped.score++;return;}
    const scoreA=Number(scoreMatch[1]),scoreB=Number(scoreMatch[2]);
    if(!Number.isSafeInteger(scoreA)||!Number.isSafeInteger(scoreB)||scoreA<0||scoreB<0||scoreA===scoreB){skipped.score++;return;}
    const type=String(log.type||'Doubles').toLowerCase();
    const isSingles=type.includes('single');
    if(!isSingles&&!type.includes('double')){skipped.format++;return;}
    const teamSize=isSingles?1:2;
    const teamA=Array.from({length:teamSize},(_,index)=>resolveDuprCsvPlayer(log,'team1',index));
    const teamB=Array.from({length:teamSize},(_,index)=>resolveDuprCsvPlayer(log,'team2',index));
    if(teamA.some(player=>!player.name)||teamB.some(player=>!player.name)){skipped.players++;return;}
    if(teamA.some(player=>!player.duprId)||teamB.some(player=>!player.duprId)){skipped.ids++;return;}
    const sessionName=String(log.sessionName||state.sessionName||'').trim();
    const eventName=sessionName.replace(/^\((?:NON\s+)?DUPR\s+MATCH\)\s*/i,'').trim()||'Open Play';
    const output={
      matchType:isSingles?'S':'D',event:eventName,date:duprCsvDate(log.endedAt||log.startedAt),
      playerA1:teamA[0]?.name||'',playerA1DuprId:teamA[0]?.duprId||'',playerA1ExternalId:'',
      playerA2:teamA[1]?.name||'',playerA2DuprId:teamA[1]?.duprId||'',playerA2ExternalId:'',
      playerB1:teamB[0]?.name||'',playerB1DuprId:teamB[0]?.duprId||'',playerB1ExternalId:'',
      playerB2:teamB[1]?.name||'',playerB2DuprId:teamB[1]?.duprId||'',playerB2ExternalId:'',
      teamAGame1:scoreA,teamBGame1:scoreB,teamAGame2:'',teamBGame2:'',
      teamAGame3:'',teamBGame3:'',teamAGame4:'',teamBGame4:'',teamAGame5:'',teamBGame5:'',
      scoreType:String(log.scoreType||((Number(log.target)===21)?'Rally':'Sideout')),
      location:''
    };
    rows.push(DUPR_CSV_COLUMNS.map(column=>output[column]??''));
  });
  return {rows,markedCount:markedLogs.length,skipped};
}
function duprCsvDefaultEventName(){
  const raw=String(state.sessionName||'Open Play').trim();
  return raw.replace(/^\((?:NON\s+)?DUPR\s+MATCH\)\s*/i,'').trim()||'Open Play';
}
function showDuprCsvPreExportValidation(){
  const {rows,markedCount,skipped}=getDuprCsvRows();
  if(!markedCount){
    alert('Walang DUPR-tagged matches na makita. I-on ang DUPR Match sa session setup bago maglaro, pagkatapos i-record ang scores.');
    return false;
  }
  if(!rows.length){
    const reasons=[];
    if(skipped.score)reasons.push(`${skipped.score} walang valid numerical score`);
    if(skipped.ids)reasons.push(`${skipped.ids} kulang ang DUPR ID ng isa o higit pang players`);
    if(skipped.players)reasons.push(`${skipped.players} kulang ang player details`);
    if(skipped.format)reasons.push(`${skipped.format} hindi kilalang match type`);
    alert(`May ${markedCount} DUPR match record(s), pero walang puwedeng i-export.\n\n${reasons.join('\n')||'Suriin ang score at DUPR ID ng players.'}\n\nAyusin ang match score at DUPR ID bago mag-download.`);
    return false;
  }
  return true;
}
function isCurrentSessionDupr(){
  const sessionName=String(state.sessionName||'').trim();
  // The explicit NON DUPR label must win over a stale saved DUPR flag.
  if(/^\(NON\s+DUPR\s+MATCH\)/i.test(sessionName))return false;
  return !!state.duprMatch || isDuprMarkedSessionName(sessionName);
}
function syncDuprCsvDownloadButtons(){
  if(!IS_QUEUEING_PAGE)return;
  const visible=isCurrentSessionDupr();
  const endSessionButton=$('endSessionDuprCsvBtn');
  if(endSessionButton){
    endSessionButton.hidden=!visible;
    endSessionButton.setAttribute('aria-hidden',visible?'false':'true');
    endSessionButton.tabIndex=visible?0:-1;
  }
}
function exportDuprCsvWithDetails(eventName,locationName,dateOverride=''){
  eventName=String(eventName||'').trim();
  locationName=String(locationName||'').trim();
  dateOverride=String(dateOverride||'').trim();
  if(!eventName){
    alert('Ilagay muna ang Session Name.');
    return false;
  }
  if(!locationName){
    alert('Ilagay muna ang Location.');
    return false;
  }
  if(dateOverride&&!/^\d{4}-\d{2}-\d{2}$/.test(dateOverride)){
    alert('Pumili ng valid na date para sa CSV.');
    return false;
  }
  const {rows,markedCount,skipped}=getDuprCsvRows();
  if(!markedCount||!rows.length){
    showDuprCsvPreExportValidation();
    return false;
  }
  const eventColumnIndex=DUPR_CSV_COLUMNS.indexOf('event');
  const dateColumnIndex=DUPR_CSV_COLUMNS.indexOf('date');
  const locationColumnIndex=DUPR_CSV_COLUMNS.indexOf('location');
  const exportRows=rows.map(row=>{
    const output=row.slice();
    output[eventColumnIndex]=eventName;
    output[locationColumnIndex]=locationName;
    if(dateOverride&&dateColumnIndex>=0)output[dateColumnIndex]=dateOverride;
    return output;
  });
  if(String(state.duprLocation||'').trim().toLocaleLowerCase()!==locationName.toLocaleLowerCase()){
    // A manually edited CSV location no longer has the previously selected pin coordinates.
    state.duprLocationCoordinates=null;
  }
  state.duprLocation=locationName;
  saveState();
  const csv=[DUPR_CSV_COLUMNS.map(duprCsvEscape).join(','),...exportRows.map(row=>row.map(duprCsvEscape).join(','))].join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement('a');
  const safeEvent=eventName.replace(/[^a-z0-9_-]+/gi,'-').replace(/^-+|-+$/g,'')||'Pickle-Point-Match';
  anchor.href=url;
  anchor.download=`${duprCsvDate(new Date())}-${safeEvent}-DUPR-Matches.csv`;
  document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
  const skippedCount=markedCount-exportRows.length;
  const skippedText=skippedCount?` ${skippedCount} match(es) skipped because score, player details, or DUPR IDs are incomplete.`:'';
  toast(`${exportRows.length} DUPR match(es) exported.${skippedText}`);
  if(skippedCount){
    const reasons=[];
    if(skipped.score)reasons.push(`${skipped.score} missing/invalid score`);
    if(skipped.ids)reasons.push(`${skipped.ids} missing DUPR ID`);
    if(skipped.players)reasons.push(`${skipped.players} missing player details`);
    if(skipped.format)reasons.push(`${skipped.format} unknown match type`);
    alert(`Na-download ang ${exportRows.length} match(es).\n\nHindi isinama: ${reasons.join(', ')||skippedCount+' incomplete match(es)'}.\n\nAyusin ang mga missing score o DUPR ID para maisama ang mga ito sa susunod na export.`);
  }
  return true;
}
function downloadDuprCsvFromEndSession(){
  if(!isCurrentSessionDupr()){
    syncDuprCsvDownloadButtons();
    alert('DUPR CSV download is available only for DUPR sessions.');
    return;
  }
  const eventName=$('endSessionCsvEventNameInput')?.value||'';
  const dateValue=$('endSessionCsvDateInput')?.value||'';
  const locationName=$('endSessionCsvLocationInput')?.value||'';
  if(!dateValue){
    alert('Pumili muna ng date para sa CSV.');
    $('endSessionCsvDateInput')?.focus();
    return;
  }
  exportDuprCsvWithDetails(eventName,locationName,dateValue);
}
function historyMatchupTeamValues(log,side){
  const snapshots=Array.isArray(log?.[`${side}Players`])?log[`${side}Players`]:[];
  const names=Array.isArray(log?.[`${side}Names`])?log[`${side}Names`]:[];
  const values=[...names,...snapshots.flatMap(player=>[player?.name,player?.nickname])].filter(Boolean).map(value=>String(value));
  if(!values.length){
    const display=getHistoryDisplayTeams(log);
    values.push(side==='team1'?display.winner:display.loser);
  }
  return values;
}
function historyTeamHasName(log,side,query){
  const needle=String(query||'').trim().toLocaleLowerCase().replace(/\s+/g,' ');
  if(!needle)return true;
  return historyMatchupTeamValues(log,side).some(value=>String(value||'').toLocaleLowerCase().replace(/\s+/g,' ').includes(needle));
}
function historyMatchupPasses(log,first,second){
  const a=String(first||'').trim(),b=String(second||'').trim();
  if(!a&&!b)return true;
  const aOn1=historyTeamHasName(log,'team1',a),aOn2=historyTeamHasName(log,'team2',a);
  if(a&&b){
    const bOn1=historyTeamHasName(log,'team1',b),bOn2=historyTeamHasName(log,'team2',b);
    return (aOn1&&bOn2)||(aOn2&&bOn1);
  }
  return a?(aOn1||aOn2):([historyTeamHasName(log,'team1',b),historyTeamHasName(log,'team2',b)].some(Boolean));
}
function getBracketHistoryMatchupKey(log){
  if(!log||log.matchingMode!=='team-bracket')return '';
  const normalizeTeam=ids=>[...new Set((Array.isArray(ids)?ids:[])
    .filter(id=>id!==null&&id!==undefined&&String(id).trim()!=='')
    .map(id=>String(id).trim()))].sort();
  const team1=normalizeTeam(log.team1Ids),team2=normalizeTeam(log.team2Ids);
  if(team1.length!==2||team2.length!==2||new Set([...team1,...team2]).size!==4)return '';
  return [team1.join('|'),team2.join('|')].sort().join('::');
}
function getBracketMatchBeforeHistoryLogs(logs){
  const repeatedLogs=new Set();
  const seenMatchups=new Set();
  (Array.isArray(logs)?logs:[]).forEach(log=>{
    if(!log||log.matchingMode!=='team-bracket')return;
    const finished=!!log.endedAt||!!log.completed||!!log.finishedAt||
      (!!String(log.score||'').trim()&&log.score!=='--');
    if(!finished)return;
    const matchupKey=getBracketHistoryMatchupKey(log);
    if(!matchupKey)return;
    if(seenMatchups.has(matchupKey))repeatedLogs.add(log);
    seenMatchups.add(matchupKey);
  });
  return repeatedLogs;
}
function renderHistoryTable(){
  const table=$('historyTable');
  if(!table) return;
  const matchupControls=$('historySearchFilterControls');
  const matchupFilterOpen=!!(matchupControls&&!matchupControls.hidden);
  const query=matchupFilterOpen?'':String($('historySearchInput')?.value||'').trim().toLowerCase();
  const matchupNameOne=String($('historyMatchupNameOne')?.value||'').trim();
  const matchupNameTwo=String($('historyMatchupNameTwo')?.value||'').trim();
  const allLogs=(state.logs||[]).slice().reverse();
  const bracketMatchBeforeLogs=getBracketMatchBeforeHistoryLogs(state.logs);
  const historySearchWrap=$('historySearchWrap');
  if(historySearchWrap)historySearchWrap.hidden=allLogs.length===0;
  const rows=allLogs.filter(l=>{
    if(!historyMatchupPasses(l,matchupNameOne,matchupNameTwo))return false;
    if(!query)return true;
    const displayTeams=getHistoryDisplayTeams(l);
    const names=[
      displayTeams.winner,displayTeams.loser,
      ...(Array.isArray(l.team1Names)?l.team1Names:[]),
      ...(Array.isArray(l.team2Names)?l.team2Names:[]),
      ...(Array.isArray(l.team1Players)?l.team1Players.flatMap(p=>[p?.name,p?.nickname]):[]),
      ...(Array.isArray(l.team2Players)?l.team2Players.flatMap(p=>[p?.name,p?.nickname]):[])
    ].filter(Boolean);
    return names.some(name=>String(name).toLowerCase().includes(query));
  });

  if(!allLogs.length){
    if(matchupControls)matchupControls.hidden=true;
    historySearchWrap?.classList.remove('is-matchup-filter-open');
    const searchInput=$('historySearchInput');
    if(searchInput){searchInput.disabled=false;searchInput.value='';}
    const filterToggle=$('historySearchFilterToggle');
    if(filterToggle){
      filterToggle.classList.remove('is-open');
      filterToggle.setAttribute('aria-expanded','false');
      filterToggle.setAttribute('aria-label','Open matchup filters');
      filterToggle.title='Filter matches by two opposing players';
    }
    table.innerHTML='<div class="history-empty" aria-label="No matches completed yet"></div>';
    return;
  }
  if(!rows.length){
    const matchupLabel=[matchupNameOne,matchupNameTwo].filter(Boolean).join(' vs ');
    const emptyText=matchupLabel?`No match history found for ${esc(matchupLabel)}.`:'No match history found for that player.';
    table.innerHTML=`<div class="history-search-empty" role="status"><span class="history-search-empty-icon" aria-hidden="true">📜</span><span>${emptyText}</span></div>`;
    return;
  }
  table.innerHTML=rows.map(l=>{
    const winOnly=l.recordingMode==='win-only' || !String(l.score??'').trim();
    const sc=String(l.score||'').split('-');
    const displayTeams=getHistoryDisplayTeams(l);
    const winnerName=displayTeams.winner||l.winner||'Winner';
    const loserName=displayTeams.loser||l.loser||'Loser';
    const matchBeforeClass=bracketMatchBeforeLogs.has(l)?' history-card-match-before':'';
    return `<div class="history-card${winOnly?' history-card-win-only':''}${matchBeforeClass}" onclick="openHistoryDetail(${l.id})">
      <div class="history-index">${l.id}</div><div class="history-team winner-team"><b>${highlightHistorySearchMatch(winnerName,matchupFilterOpen?[matchupNameOne,matchupNameTwo]:query)}</b></div>
      <div class="history-score ${winOnly?'history-result-labels':''}">${winOnly?`<strong class="history-win-label">WIN</strong><span class="history-result-dash">-</span><strong class="history-loss-label">LOSS</strong>`:`<strong>${esc(sc[0]||'0')}</strong><span>-</span><strong>${esc(sc[1]||'0')}</strong>`}</div>
      <div class="history-team loser-team"><b>${highlightHistorySearchMatch(loserName,matchupFilterOpen?[matchupNameOne,matchupNameTwo]:query)}</b></div>
      <div class="history-time">${QUEUEING_CLOCK_ICON_MARKUP}${esc(l.duration||'--')}</div><div class="history-arrow">›</div>
    </div>`;
  }).join('');
}

function getHistoryWinnerTeam(log){
  if(Number(log?.winnerTeam)===1 || Number(log?.winnerTeam)===2)return Number(log.winnerTeam);
  const winnerNames=String(log?.winner||'').split(' & ').map(v=>String(v||'').trim().toLowerCase()).filter(Boolean);
  const t1=(Array.isArray(log?.team1Names)?log.team1Names:[]).map(v=>String(v||'').trim().toLowerCase());
  const t2=(Array.isArray(log?.team2Names)?log.team2Names:[]).map(v=>String(v||'').trim().toLowerCase());
  if(winnerNames.some(n=>t1.includes(n)))return 1;
  if(winnerNames.some(n=>t2.includes(n)))return 2;
  const scores=String(log?.score||'').split('-').map(v=>Number(v));
  return scores.length===2 && Number.isFinite(scores[0]) && scores[0]>scores[1]?1:2;
}

function getHistoryTeamDisplayName(log,side){
  const snapshots=Array.isArray(log?.[`${side}Players`])?log[`${side}Players`]:[];
  const ids=Array.isArray(log?.[`${side}Ids`])?log[`${side}Ids`]:[];
  const storedNames=Array.isArray(log?.[`${side}Names`])?log[`${side}Names`]:[];
  const names=storedNames.length?storedNames:snapshots.map(player=>player?.name||player?.nickname||'');
  const currentPlayers=[...(Array.isArray(state.players)?state.players:[]),...(Array.isArray(state.left)?state.left:[])];
  const normalize=value=>String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase();
  return names.map((rawName,index)=>{
    const name=String(rawName||snapshots[index]?.name||snapshots[index]?.nickname||'').trim();
    if(!name)return '';
    const normalizedName=normalize(name);
    const indexedSnapshot=snapshots[index]||null;
    const snapshot=indexedSnapshot&&normalize(indexedSnapshot.name||indexedSnapshot.nickname)===normalizedName
      ? indexedSnapshot
      : snapshots.find(player=>normalize(player?.name||player?.nickname)===normalizedName)||indexedSnapshot;
    const playerId=snapshot?.id??ids[index];
    const current=playerId!=null
      ? currentPlayers.find(player=>String(player?.id)===String(playerId))
      : currentPlayers.find(player=>normalize(player?.name)===normalizedName);
    const nickname=String(snapshot?.nickname||current?.nickname||'').trim();
    return nickname&&normalize(nickname)!==normalizedName?`${name} (${nickname})`:name;
  }).filter(Boolean).join(' & ');
}

function getHistoryDisplayTeams(log){
  const team1=getHistoryTeamDisplayName(log,'team1');
  const team2=getHistoryTeamDisplayName(log,'team2');
  const winnerTeam=getHistoryWinnerTeam(log);
  return winnerTeam===1
    ? {winner:team1||String(log?.winner||''),loser:team2||String(log?.loser||'')}
    : {winner:team2||String(log?.winner||''),loser:team1||String(log?.loser||'')};
}

function openHistoryDetail(logId,preservePendingWinner=false){
  const l=state.logs.find(x=>x.id===logId); if(!l)return;
  const winOnly=l.recordingMode==='win-only' || !String(l.score??'').trim();
  if(!preservePendingWinner || window.__historyEditingId!==logId || ![1,2].includes(Number(window.__historyPendingWinnerTeam))){
    window.__historyPendingWinnerTeam=getHistoryWinnerTeam(l);
  }
  // Match details reflect the active event-rule button as requested for Mode.
  const detailRaceTarget=[11,15,21].includes(Number(state.eventRules?.target))
    ? Number(state.eventRules.target) : (Number(l.target)||11);
  window.__historyEditingId=logId;
  const scores=String(l.score||'0-0').split('-').map(x=>Number(x)||0);
  const resolveHistoryPlayer=(id,teamSnapshots=[])=>{
    const live=[...(state.players||[]),...(state.left||[])].find(p=>String(p.id)===String(id));
    if(live)return live;
    const snap=(teamSnapshots||[]).find(p=>String(p.id)===String(id));
    return snap?{...snap}:null;
  };
  const t1=(l.team1Ids||[]).map(id=>resolveHistoryPlayer(id,l.team1Players||[])).filter(Boolean);
  const t2=(l.team2Ids||[]).map(id=>resolveHistoryPlayer(id,l.team2Players||[])).filter(Boolean);
  const snapshotFromName=(name,idx,gender='',category='')=>({id:`history-${l.id}-${idx}-${name}`,name,nickname:'',gender,category});
  if(!t1.length && Array.isArray(l.team1Names)) l.team1Names.forEach((name,i)=>{ if(name)t1.push(snapshotFromName(name,i)); });
  if(!t2.length && Array.isArray(l.team2Names)) l.team2Names.forEach((name,i)=>{ if(name)t2.push(snapshotFromName(name,i+100)); });
  const actualWinnerTeam=getHistoryWinnerTeam(l);
  const winnerTeamNumber=winOnly?Number(window.__historyPendingWinnerTeam||actualWinnerTeam):actualWinnerTeam;
  const winTeam=winnerTeamNumber===1?t1:t2, loseTeam=winnerTeamNumber===1?t2:t1;
  const winnerScore=winOnly?'':Math.max(scores[0],scores[1]);
  const loserScore=winOnly?'':Math.min(scores[0],scores[1]);
  const historyStats=getRankingStats();
  const getHistoryStats=p=>{
    const byId=historyStats.get(p?.id);
    if(byId)return byId;
    const target=String(p?.name||'').trim().toLowerCase();
    const st={wins:0,losses:0};
    if(!target)return st;
    state.logs.forEach(log=>{
      const winners=String(log.winner||'').split(' & ').map(v=>String(v||'').trim().toLowerCase()).filter(Boolean);
      const losers=String(log.loser||'').split(' & ').map(v=>String(v||'').trim().toLowerCase()).filter(Boolean);
      if(winners.includes(target))st.wins++;
      else if(losers.includes(target))st.losses++;
    });
    return st;
  };
  const renderDetailPlayer=p=>`<div class="detail-player"><span class="detail-player-name">${displayPlayerNameMarkup(p)}</span><span class="detail-gender-icon ${p.gender==='Female'?'female':'male'}" aria-label="${p.gender||'Unknown'}">${genderSvgIcon(p.gender)}</span><span class="mini-badge ${p.category?'skill-'+String(p.category).toLowerCase():''}">${esc(p.category||'CAT')}</span></div>`;
  const renderDetailRow=(p,teamClass)=>{const st=getHistoryStats(p);return `<div class="detail-player-row ${teamClass}"><span class="dot"></span><div class="detail-player-info"><b>${displayPlayerNameMarkup(p)}</b><span class="detail-row-gender ${p.gender==='Female'?'female':'male'}" aria-label="${p.gender||'Unknown'}">${genderSvgIcon(p.gender)}</span><span class="mini-badge ${p.category?'skill-'+String(p.category).toLowerCase():''}">${esc(p.category||'CAT')}</span></div><small>${Number(st.wins)||0}W · ${Number(st.losses)||0}L</small></div>`;};
  $('historyDetailBody').innerHTML=`<div class="detail-score-grid ${winOnly?'detail-winner-only':''}">
    <div class="detail-team winner"><div class="detail-label">WINNER</div>${winOnly?'':`<input id="editScoreWin" class="detail-score-input" type="number" min="0" value="${winnerScore}">`}${winTeam.map(renderDetailPlayer).join('')}</div>
    <div class="detail-vs"><span>VS</span>${winOnly?`<button type="button" class="history-swap-btn detail-history-swap-btn" title="Swap WIN and LOSS" aria-label="Swap WIN and LOSS" onclick="event.stopPropagation();toggleHistoryWinnerPreview(${l.id})">⇄</button>`:''}</div>
    <div class="detail-team loser"><div class="detail-label">${winOnly?'LOSS':'LOSER'}</div>${winOnly?'':`<input id="editScoreLose" class="detail-score-input" type="number" min="0" value="${loserScore}">`}${loseTeam.map(renderDetailPlayer).join('')}</div>
  </div>
  <div class="detail-meta-grid"><span>Mode <b>Race to ${detailRaceTarget}</b></span><span>Type <b>${esc(l.type||'Doubles')}</b></span><span>Court <b>${esc(l.court||'')}</b></span><span>Duration <b>${esc(l.duration||'--')}</b></span><span>Start <b>${l.startedAt?new Date(l.startedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'--'}</b></span><span>End <b>${l.endedAt?new Date(l.endedAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):'--'}</b></span></div>
  <div class="detail-players"><h4>PLAYERS</h4>${t1.map(p=>renderDetailRow(p,'team-one-dot')).join('')}${t2.map(p=>renderDetailRow(p,'team-two-dot')).join('')}</div>`;
  const note=document.querySelector('#historyDetailModal .modal-note');
  if(note)note.textContent=winOnly?'Swap WIN/LOSS below, then save the result.':'Tap a score to edit, then Save Score';
  const saveButton=$('historySaveBtn');
  if(saveButton){saveButton.style.display='';saveButton.textContent=winOnly?'Save Result':'Save Score';}
  const detailBox=document.querySelector('#historyDetailModal .history-detail-box');
  if(detailBox)detailBox.classList.toggle('winner-only-detail',winOnly);
  $('historyDetailModal').classList.remove('hidden');
}

function toggleHistoryWinnerPreview(logId){
  const log=state.logs.find(x=>x.id===logId);
  if(!log || !(log.recordingMode==='win-only' || !String(log.score??'').trim()))return;
  if(window.__historyEditingId!==logId)window.__historyPendingWinnerTeam=getHistoryWinnerTeam(log);
  const current=Number(window.__historyPendingWinnerTeam||getHistoryWinnerTeam(log));
  window.__historyPendingWinnerTeam=current===1?2:1;
  openHistoryDetail(logId,true);
}

function applyHistoryWinnerTeam(logId,newWinnerTeam,refreshUI=true){
  const log=state.logs.find(x=>x.id===logId);
  if(!log || !(log.recordingMode==='win-only' || !String(log.score??'').trim()))return false;
  const oldWinnerTeam=getHistoryWinnerTeam(log);
  newWinnerTeam=Number(newWinnerTeam);
  if(![1,2].includes(newWinnerTeam) || newWinnerTeam===oldWinnerTeam)return false;
  const resolveLivePlayer=id=>[...(state.players||[]),...(state.left||[])].find(p=>String(p.id)===String(id));
  const oldWinnerIds=oldWinnerTeam===1?(log.team1Ids||[]):(log.team2Ids||[]);
  const newWinnerIds=newWinnerTeam===1?(log.team1Ids||[]):(log.team2Ids||[]);
  oldWinnerIds.map(resolveLivePlayer).filter(Boolean).forEach(p=>{p.wins=Math.max(0,(Number(p.wins)||0)-1);});
  newWinnerIds.map(resolveLivePlayer).filter(Boolean).forEach(p=>{p.wins=(Number(p.wins)||0)+1;});
  const namesForTeam=(teamNumber)=>{
    const names=teamNumber===1?log.team1Names:log.team2Names;
    if(Array.isArray(names)&&names.length)return names;
    const ids=teamNumber===1?(log.team1Ids||[]):(log.team2Ids||[]);
    const snapshots=teamNumber===1?(log.team1Players||[]):(log.team2Players||[]);
    return ids.map(id=>resolveLivePlayer(id)?.name||snapshots.find(p=>String(p.id)===String(id))?.name||'').filter(Boolean);
  };
  const winningNames=namesForTeam(newWinnerTeam), losingNames=namesForTeam(newWinnerTeam===1?2:1);
  log.winnerTeam=newWinnerTeam;
  log.winner=winningNames.join(' & ');
  log.loser=losingNames.join(' & ');
  log.score=null;
  log.recordingMode='win-only';
  if(log.matchingMode==='team-bracket')refreshAutomaticTournamentPodium({force:true});
  saveState();
  if(refreshUI){
    render();
    if(!$('historyDetailModal').classList.contains('hidden'))openHistoryDetail(logId);
    toast(`${log.winner} now marked as the winner.`);
  }
  return true;
}

function closeHistoryDetail(){$('historyDetailModal').classList.add('hidden');window.__historyEditingId=null;window.__historyPendingWinnerTeam=null;}
function saveHistoryScore(){
  const id=window.__historyEditingId;
  const l=state.logs.find(x=>x.id===id);
  if(!l)return;
  if(l.recordingMode==='win-only' || !String(l.score??'').trim()){
    const actualWinnerTeam=getHistoryWinnerTeam(l);
    const pendingWinnerTeam=Number(window.__historyPendingWinnerTeam||actualWinnerTeam);
    const changed=applyHistoryWinnerTeam(id,pendingWinnerTeam,false);
    closeHistoryDetail();
    render();
    toast(changed?'Match result updated.':'Match result saved.');
    return;
  }
  const win=Number($('editScoreWin')?.value),lose=Number($('editScoreLose')?.value);
  if(!Number.isInteger(win)||!Number.isInteger(lose)||win<0||lose<0||win===lose){toast('Enter valid non-tied scores.');return;}
  const oldWinnerTeam=getHistoryWinnerTeam(l);
  const newWinnerTeam=win>lose?oldWinnerTeam:(oldWinnerTeam===1?2:1);
  const resolveHistoryPlayerForScore=(pid,teamSnapshots=[])=>{
    const live=[...(state.players||[]),...(state.left||[])].find(p=>String(p.id)===String(pid));
    if(live)return live;
    return (teamSnapshots||[]).find(p=>String(p.id)===String(pid))||null;
  };
  const oldWinnerIds=oldWinnerTeam===1?(l.team1Ids||[]):(l.team2Ids||[]);
  const newWinnerIds=newWinnerTeam===1?(l.team1Ids||[]):(l.team2Ids||[]);
  if(oldWinnerTeam!==newWinnerTeam){
    const oldSnapshots=oldWinnerTeam===1?(l.team1Players||[]):(l.team2Players||[]);
    const newSnapshots=newWinnerTeam===1?(l.team1Players||[]):(l.team2Players||[]);
    oldWinnerIds.map(pid=>resolveHistoryPlayerForScore(pid,oldSnapshots)).filter(Boolean).forEach(p=>{p.wins=Math.max(0,(Number(p.wins)||0)-1);});
    newWinnerIds.map(pid=>resolveHistoryPlayerForScore(pid,newSnapshots)).filter(Boolean).forEach(p=>{p.wins=(Number(p.wins)||0)+1;});
  }
  // The edit fields follow the currently displayed winner/loser teams; stored score remains team1-team2.
  l.score=oldWinnerTeam===1?`${win}-${lose}`:`${lose}-${win}`;
  l.recordingMode='score';
  l.winnerTeam=newWinnerTeam;
  const namesForTeam=(teamNumber)=>{
    const names=teamNumber===1?l.team1Names:l.team2Names;
    if(Array.isArray(names)&&names.length)return names;
    const ids=teamNumber===1?(l.team1Ids||[]):(l.team2Ids||[]);
    const snapshots=teamNumber===1?(l.team1Players||[]):(l.team2Players||[]);
    return ids.map(pid=>resolveHistoryPlayerForScore(pid,snapshots)?.name||'').filter(Boolean);
  };
  l.winner=namesForTeam(newWinnerTeam).join(' & ');
  l.loser=namesForTeam(newWinnerTeam===1?2:1).join(' & ');
  if(l.matchingMode==='team-bracket')refreshAutomaticTournamentPodium({force:true});
  saveState();closeHistoryDetail();render();toast('Match score updated.');
}
function syncEventRuleButtonAvailability(){
  // Event rules remain editable even when score recording is off.
  const race=$('eventRaceBtn'), win=$('eventWinByBtn'), matchType=$('eventMatchTypeBtn');
  [[race,'Change race target'],[win,'Change win-by rule']].forEach(([button,title])=>{
    if(!button)return;
    button.disabled=false;
    button.setAttribute('aria-disabled','false');
    button.title=title;
  });
  if(matchType){
    const current=state.eventRules?.type==='Singles'?'Singles':'Doubles';
    matchType.disabled=false;
    matchType.setAttribute('aria-disabled','false');
    matchType.setAttribute('aria-label',`Match type ${current}. Activate to switch between Singles and Doubles.`);
    matchType.title='Switch between Singles and Doubles';
  }
}
function matchingModeDisplayName(mode){
  return ({
    'balanced':'Balance',
    'social-mix':'Social Mix',
    'skill-separated':'Skill Separated',
    'winners-losers':'Winner / Loser',
    'team-bracket':'Fixed Partner Doubles'
  })[mode]||'Balance';
}
function matchingModeHeaderLabel(mode){
  // Keep the compact event header readable on phones and tablets.
  return mode==='team-bracket'?'FPD':matchingModeDisplayName(mode);
}
function bindEventRuleButtons(){
  const race=$('eventRaceBtn'), win=$('eventWinByBtn'), mode=$('eventMatchingModeBtn'), matchType=$('eventMatchTypeBtn');
  syncEventRuleButtonAvailability();
  if(race && !race.dataset.bound){race.dataset.bound='1';race.addEventListener('click',()=>cycleEventRule('target'));}
  if(win && !win.dataset.bound){win.dataset.bound='1';win.addEventListener('click',()=>cycleEventRule('winBy'));}
  if(mode && !mode.dataset.bound){mode.dataset.bound='1';mode.addEventListener('click',cycleEventMatchingMode);}
  if(matchType && !matchType.dataset.bound){matchType.dataset.bound='1';matchType.addEventListener('click',cycleEventMatchType);}
}
function cycleEventMatchType(){
  const current=state.eventRules?.type==='Singles'?'Singles':'Doubles';
  const next=current==='Singles'?'Doubles':'Singles';
  if(next==='Singles'&&state.matchingMode==='team-bracket'){
    toast('Bracket (Fixed Partners) requires Doubles. Change the Matching Mode first to use Singles.');
    return;
  }
  let returnedToQueue=0;
  const queuedIds=new Set((state.queue||[]).map(id=>String(id)));

  // Running matches keep the format they started with. Every ready court follows
  // the newly selected format so player limits and team slots stay consistent.
  state.courts.forEach(c=>{
    if(c.playing)return;
    const slots=[0,1,2,3].map(index=>Array.isArray(c.players)?(c.players[index]??null):null);
    if(next==='Singles'){
      // Keep one player from each doubles side; return extra teammates to Queue.
      // If a court only has players on one side so far, preserve up to two of
      // those selections as Singles opponents instead of unexpectedly dropping one.
      const teamOne=slots[0]??slots[1];
      const teamTwo=slots[2]??slots[3];
      const keep=(teamTwo!==null&&teamTwo!==undefined
        ? [teamOne,teamTwo]
        : slots.filter(id=>id!==null&&id!==undefined).slice(0,2)
      ).filter(id=>id!==null&&id!==undefined);
      const keepIds=new Set(keep.map(id=>String(id)));
      slots.filter(id=>id!==null&&id!==undefined&&!keepIds.has(String(id))).forEach(id=>{
        const p=player(id);
        if(p){p.court=null;p.queuedAt=p.queuedAt||Date.now();p.waitingSince=p.waitingSince||p.queuedAt;}
        if(!queuedIds.has(String(id))){state.queue.push(id);queuedIds.add(String(id));}
        returnedToQueue++;
      });
      c.players=keep;
      keep.forEach(id=>{const p=player(id);if(p)p.court=c.id;});
    }else{
      // In Singles, slot 1 is the opponent. Place the two players on opposite
      // doubles sides, leaving their teammates' slots open for later selection.
      const assigned=slots.filter(id=>id!==null&&id!==undefined);
      c.players=assigned.length>1?[assigned[0],null,assigned[1]]:assigned;
    }
    c.type=next;
  });

  state.eventRules={...state.eventRules,type:next};
  saveState();
  render();
  toast(`Match type: ${next}${returnedToQueue?` — ${returnedToQueue} extra player${returnedToQueue===1?'':'s'} returned to Queue.`:''}`);
}
function cycleEventMatchingMode(){
  const values=state.eventRules?.type==='Singles'
    ? ['balanced','social-mix','skill-separated','winners-losers']
    : ['balanced','social-mix','skill-separated','winners-losers','team-bracket'];
  const current=values.includes(state.matchingMode)?state.matchingMode:'balanced';
  state.matchingMode=values[(values.indexOf(current)+1)%values.length];
  // Start the winners/losers rotation from winners whenever that mode is selected.
  if(state.matchingMode==='winners-losers')state.winnersLosersNextGroup='winners';
  saveState();
  render();
  toast(`Matching mode: ${matchingModeDisplayName(state.matchingMode)}`);
}
function cycleEventRule(kind){
  const values=kind==='target'?[11,15,21]:[1,2,3];
  const current=Number(state.eventRules[kind])||values[0];
  state.eventRules[kind]=values[(values.indexOf(current)+1)%values.length];
  // Keep every court synchronized with the selected event rule, not only
  // courts that are already live. Otherwise a court prepared before the rule
  // changes can start with an old target and save the wrong Race to value in
  // the history detail-meta-grid.
  state.courts.forEach(c=>{
    if(kind==='target'){
      c.target=state.eventRules.target;
      if(c.playing){
        const target=getEventRaceTarget();
        c.scores=(Array.isArray(c.scores)?c.scores:[0,0]).slice(0,2).map(score=>Math.min(target,Math.max(0,Math.trunc(Number(score)||0))));
        while(c.scores.length<2)c.scores.push(0);
      }
    }
    if(kind==='winBy') c.winBy=state.eventRules.winBy;
  });
  saveState(); render();
  toast(kind==='target'?`Race to ${state.eventRules.target}`:`Win by ${state.eventRules.winBy}`);
}

function renderSessionTitleMarkup(value){
  const text=String(value??'');
  const match=text.match(/^(\s*)(\((?:NON\s+)?DUPR\s+(?:RATED|MATCH)\))/i);
  if(!match)return esc(text);
  return `${esc(match[1])}<span class="event-title-type-prefix">${esc(match[2])}</span>${esc(text.slice(match[0].length))}`;
}

function render(){
  syncRegistrationModeUI();
  syncAutoPromoteWaitingCourtsToggle();
  syncQueueDuprLabelsToggle();
  syncDuprCsvDownloadButtons();
  const activeResultsTab=IS_QUEUEING_PAGE?document.querySelector('.results-panel .tab.active')?.dataset.tab:null;
  const queueingScrollState=IS_QUEUEING_PAGE?{
    // Queue and court panels retain their items and scroll anchors through keyed updates.
    // Only the ranking/history tables still need scroll restoration after their contents refresh.
    containers:Array.from(document.querySelectorAll(IS_QUEUEING_PAGE
      ? '#rankingTable,#historyTable'
      : '#queueList,#courtsList,#rankingTable,#historyTable'
    )).map(el=>({id:el.id,top:el.scrollTop,left:el.scrollLeft}))
  }:null;
  renderQueue(); renderCourts(); renderResults(); renderRegisteredSearch();
  updateAddWaitingCourtButton();
  const realCourts=state.courts.filter(c=>!c.waitingOnly); const waitingCourts=state.courts.filter(c=>c.waitingOnly);
  const stats=$('topStats'); const organizerName=String(window.PPM_ORGANIZER_NAME||window.PPM_ORGANIZER_USERNAME||'').trim(); if(stats){ stats.innerHTML=`<span id="eventOrganizerStat" class="organizer-event-stat"${organizerName?'':' hidden'}><span id="eventOrganizerName" class="organizer-event-name">${esc(organizerName)}</span></span><span id="eventOrganizerStatSep" class="event-stat-sep organizer-stat-sep"${organizerName?'':' hidden'}>•</span><span class="event-stat-text">${state.players.length} players</span><span class="event-stat-sep">•</span><span class="event-stat-text">${realCourts.length} courts</span><span class="event-stat-sep">•</span><button type="button" class="event-rule-btn" id="eventRaceBtn" title="Change race target" aria-disabled="false">Race to ${state.eventRules.target}</button><span class="event-stat-sep">•</span><button type="button" class="event-stat-text event-match-type-btn" id="eventMatchTypeBtn" title="Switch between Singles and Doubles" aria-disabled="false">${esc(state.eventRules.type==='Singles'?'Singles':'Doubles')}</button><span class="event-stat-sep">•</span><button type="button" class="event-rule-btn" id="eventWinByBtn" title="Change win-by rule" aria-disabled="false">Win by ${state.eventRules.winBy}</button><span class="event-stat-sep">•</span><button type="button" class="event-rule-btn queue-dupr-header-toggle" id="queueDuprLabelsToggle" aria-pressed="true" aria-label="Dupr on — click to hide labels" title="Dupr on — click to hide labels">Dupr on</button><span class="event-stat-sep">•</span><button type="button" class="event-rule-btn" id="eventMatchingModeBtn" title="Change matching mode" aria-label="Change matching mode, current mode ${matchingModeDisplayName(state.matchingMode)}">${matchingModeHeaderLabel(state.matchingMode)}</button>`; bindEventRuleButtons(); syncQueueDuprLabelsToggle(); }
  const organizerStat=$('eventOrganizerStat'); const organizerNameLabel=$('eventOrganizerName'); if(organizerNameLabel)organizerNameLabel.textContent=organizerName; if(organizerStat){ organizerStat.hidden=!organizerName; organizerStat.title=organizerName; if(organizerName)organizerStat.setAttribute('aria-label',organizerName); else organizerStat.removeAttribute('aria-label'); } syncEventOrganizerBadgeLogo();
  const title=$('eventTitle'); if(title) title.innerHTML=renderSessionTitleMarkup(state.sessionName||'(DUPR MATCH) @PICKLE WORLD DOWNTOWN | 7PM - 11PM');
  if(activeResultsTab){
    document.querySelectorAll('.results-panel .tab').forEach(tab=>tab.classList.toggle('active',tab.dataset.tab===activeResultsTab));
    $('rankingView')?.classList.toggle('hidden',activeResultsTab!=='ranking');
    $('historyView')?.classList.toggle('hidden',activeResultsTab!=='history');
  }
  if(queueingScrollState){
    requestAnimationFrame(()=>{
      queueingScrollState.containers.forEach(saved=>{
        const el=$(saved.id);
        if(el){el.scrollTop=saved.top;el.scrollLeft=saved.left;}
      });
    });
  }
}

function syncQueueModeSlider(mode){
  $('queueModeButtons')?.classList.toggle('is-walkin',mode==='walkin');
}
function syncQueueModeButtons(mode){
  const searchIds=['searchPlayerModeBtn'];
  const walkIds=['walkInModeBtn'];
  searchIds.forEach(id=>$(id)?.classList.toggle('active',mode==='search'));
  walkIds.forEach(id=>$(id)?.classList.toggle('active',mode==='walkin'));
  syncQueueModeSlider(mode);
}
function showRegistration(){
  $('queueMainArea').classList.add('hidden'); $('registrationArea').classList.remove('hidden');
  clearBracketRegistrationForm();
  syncRegistrationModeUI();
  syncQueueModeButtons('walkin');
  registrationGender='';
  clearRegistrationSkill();
  $('registerFullname').value=''; $('registerNickname').value='';
  document.querySelectorAll('.gender-choice').forEach(x=>x.classList.remove('selected'));
  updateRegistrationSaveButton();
  setTimeout(()=>$('registerFullname').focus(),0);
}
function showQueueMain(){ $('registrationArea').classList.add('hidden'); $('queueMainArea').classList.remove('hidden'); syncRegistrationModeUI(); syncQueueModeButtons('search'); renderRegisteredSearch(); }
$('searchPlayerModeBtn').onclick=()=>showQueueMain();
$('walkInModeBtn').onclick=()=>showRegistration();
$('registerSaveBtn').onclick=saveRegisteredPlayer;
document.querySelectorAll('.registration-skill-btn').forEach(btn=>{
  btn.addEventListener('click',()=>selectRegistrationSkill(btn.dataset.skill));
});
function formatRegistrationName(value){
  return String(value||'').replace(/\S+/g, word=>{
    const chars=Array.from(word);
    if(!chars.length) return word;
    const first=chars[0];
    const normalizedFirst=(first==='ñ'||first==='Ñ')?'Ñ':first.toUpperCase();
    return normalizedFirst+chars.slice(1).join('').toLowerCase();
  });
}

function bindRegistrationTextHelpers(){
  ['registerFullname','registerNickname','bracketPlayer1Fullname','bracketPlayer1Nickname','bracketPlayer2Fullname','bracketPlayer2Nickname'].forEach(id=>{
    const input=$(id);
    if(!input || input.dataset.nameFormatBound==='1') return;
    input.dataset.nameFormatBound='1';
    input.addEventListener('input',()=>{
      const start=input.selectionStart ?? input.value.length;
      const end=input.selectionEnd ?? start;
      input.value=formatRegistrationName(input.value);
      input.setSelectionRange(start,end);
    });
  });
  document.querySelectorAll('.registration-enye-btn').forEach(btn=>{
    if(btn.dataset.enyeBound==='1') return;
    btn.dataset.enyeBound='1';
    btn.addEventListener('mousedown',e=>e.preventDefault());
    btn.addEventListener('click',()=>{
      const input=$(btn.dataset.target);
      if(!input) return;
      const start=input.selectionStart ?? input.value.length;
      const end=input.selectionEnd ?? start;
      input.focus();
      input.setRangeText('Ñ',start,end,'end');
      const caret=start+1;
      input.setSelectionRange(caret,caret);
      input.dispatchEvent(new Event('input',{bubbles:true}));
      // Re-assert the literal Ñ after formatting so it can never be reduced to N.
      if(input.value.slice(start,start+1)!=='Ñ'){
        const chars=Array.from(input.value);
        chars[start]='Ñ';
        input.value=chars.join('');
        input.setSelectionRange(caret,caret);
      }
    });
  });
}

document.querySelectorAll('.gender-choice').forEach(btn=>btn.onclick=()=>{registrationGender=btn.dataset.gender;document.querySelectorAll('.gender-choice').forEach(x=>x.classList.remove('selected'));btn.classList.add('selected');updateRegistrationSaveButton();});
document.querySelectorAll('.bracket-gender-choice').forEach(btn=>btn.addEventListener('click',()=>setBracketRegistrationGender(btn.dataset.bracketPlayer,btn.dataset.gender)));
$('registerBracketPairSaveBtn')?.addEventListener('click',saveBracketRegisteredPair);
['bracketPlayer1Fullname','bracketPlayer1Nickname','bracketPlayer2Fullname','bracketPlayer2Nickname'].forEach(id=>$(id)?.addEventListener('input',updateBracketRegistrationSaveButton));
$('registerFullname').addEventListener('input',updateRegistrationSaveButton);
bindRegistrationTextHelpers();
syncRegistrationModeUI();
updateBracketRegistrationSaveButton();
$('endSessionBtn').onclick=openEndSessionConfirmation;
$('endSessionAttendeeSearch')?.addEventListener('input',renderEndSessionAttendeeList);
window.addEventListener('resize',scheduleEndSessionAttendeePanelPosition,{passive:true});
$('endSessionModal')?.addEventListener('scroll',scheduleEndSessionAttendeePanelPosition,{passive:true});
$('endSessionModal')?.querySelector('.end-session-modal-box')?.addEventListener('scroll',scheduleEndSessionAttendeePanelPosition,{passive:true});
$('endSessionCancel').onclick=closeEndSessionConfirmation;
$('endSessionConfirm').onclick=endSession;
$('addCourtBtn').onclick=addWaitingCourt;
$('courtSettingsBtn').onclick=openCourtSettings;
$('autoPromoteWaitingCourtsBtn')?.addEventListener('click',toggleAutoPromoteWaitingCourts);
$('courtSettingsNameInput')?.addEventListener('keydown',e=>{if(e.key==='Enter')addCourtFromSettings();});
$('cancelCourt').onclick=closeCourt;
$('saveCourt').onclick=saveCourt;
$('historyCloseBtn').onclick=closeHistoryDetail;
$('historySaveBtn').onclick=saveHistoryScore;

$('importPlayersBtn').onclick=()=>{
  const search=$('cloudRecordsSearch');
  if(search)search.value='';
  loadCloudRecords();
  $('cloudRecordsModal').classList.remove('hidden');
  renderCloudRecords();
};
$('topStats')?.addEventListener('click',e=>{const toggle=e.target.closest('#queueDuprLabelsToggle');if(!toggle||!isCurrentSessionDupr())return;state.duprLabelsEnabled=state.duprLabelsEnabled===false;saveState();syncQueueDuprLabelsToggle();toast(state.duprLabelsEnabled?'DUPR labels are ON.':'DUPR labels are OFF.');});
$('cloudRecordsDone').onclick=()=>{
  cancelCloudPlayerEdit({immediate:true});
  const search=$('cloudRecordsSearch');
  if(search)search.value='';
  closePopupCategoryFilter('cloudRecordsFilterToggle','cloudRecordsFilterControls','registered player');
  $('cloudRecordsModal').classList.add('hidden');
  renderCloudRecords();
};$('cloudRecordsSearch').addEventListener('input',renderCloudRecords);window.addEventListener('resize',scheduleCloudPlayerEditPanelPosition,{passive:true});$('cloudRecordsModal')?.addEventListener('scroll',scheduleCloudPlayerEditPanelPosition,{passive:true});const leftPlayersSearch=$('leftPlayersSearch');if(leftPlayersSearch)leftPlayersSearch.addEventListener('input',renderLeftPlayersPopup);
$('importCancel').onclick=()=>$('importModal').classList.add('hidden');
$('importSave').onclick=importPlayers;

$('courtNameInput')?.addEventListener('keydown',e=>{if(e.key==='Enter')saveCourt();});
$('historySearchInput')?.addEventListener('input',renderHistoryTable);
(()=>{
  const toggle=$('historySearchFilterToggle');
  const controls=$('historySearchFilterControls');
  const wrap=$('historySearchWrap');
  const search=$('historySearchInput');
  const nameOne=$('historyMatchupNameOne');
  const nameTwo=$('historyMatchupNameTwo');
  if(!toggle||!controls||!wrap)return;
  const setMatchupFilterOpen=open=>{
    controls.hidden=!open;
    wrap.classList.toggle('is-matchup-filter-open',open);
    if(search)search.disabled=open;
    toggle.classList.toggle('is-open',open);
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label',open?'Close matchup filters':'Open matchup filters');
    toggle.title=open?'Hide matchup filters':'Filter matches by two opposing players';
    // Each opening starts with two fresh name fields. Closing also removes the
    // previous matchup constraint so the normal search is restored cleanly.
    if(nameOne)nameOne.value='';
    if(nameTwo)nameTwo.value='';
    renderHistoryTable();
    if(open)nameOne?.focus();
    else search?.focus();
  };
  toggle.addEventListener('click',()=>setMatchupFilterOpen(controls.hidden));
  controls.querySelectorAll('input').forEach(input=>input.addEventListener('input',renderHistoryTable));
})();
$('registeredPlayerSearch')?.addEventListener('input',()=>{registeredSearchResultsDismissed=false;syncRegisteredPlayerSearchClear();renderQueue();renderRegisteredSearch();});
$('registeredPlayerSearch')?.addEventListener('focus',()=>{registeredSearchResultsDismissed=false;syncRegisteredPlayerSearchClear();renderRegisteredSearch();});
$('registeredPlayerSearch')?.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.currentTarget.value='';syncRegisteredPlayerSearchClear();renderQueue();renderRegisteredSearch();}});
$('registeredPlayerSearchClear')?.addEventListener('click',()=>{
  const input=$('registeredPlayerSearch');
  if(!input)return;
  input.value='';
  registeredSearchResultsDismissed=false;
  syncRegisteredPlayerSearchClear();
  renderQueue();
  renderRegisteredSearch();
  input.focus();
});
syncRegisteredPlayerSearchClear();
$('registeredSearchSourceToggle')?.addEventListener('click',()=>setRegisteredSearchMode(!isRegisteredCloudSearchMode()));
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#registeredSearchArea')){registeredSearchResultsDismissed=true;const results=$('registeredPlayerResults');if(results)results.innerHTML='';}});
window.addEventListener('resize',positionRegisteredSearchResults,{passive:true});
window.addEventListener('scroll',positionRegisteredSearchResults,{passive:true,capture:true});
$('registeredSearchUpdateBtn')?.addEventListener('click',async()=>{
  const updateBtn=$('registeredSearchUpdateBtn');
  if(!updateBtn || updateBtn.classList.contains('is-loading')) return;
  const cloudMode=isRegisteredCloudSearchMode();
  updateBtn.classList.add('is-loading');
  updateBtn.setAttribute('aria-busy','true');
  updateBtn.disabled=true;
  try{
    if(cloudMode){
      const refreshed=await refreshRegisteredCloudSearch();
      if(refreshed)toast('Registered Player Cloud updated.');
    }else{
      renderQueue();
      toast('Queue updated.');
    }
  }finally{
    updateBtn.classList.remove('is-loading');
    updateBtn.removeAttribute('aria-busy');
    updateBtn.disabled=false;
  }
});
$('nextCourtPreview').textContent=`Next available: Court ${nextAvailableCourtNumber()}`;


document.addEventListener('click',e=>{
  if(openCategoryPlayerId!==null && !e.target.closest('.category-wrap,.category-menu-portal')) closeCategoryMenu();
  if(openGenderPlayerId!==null && !e.target.closest('.queue-gender-inline, .gender-inline-wrap, .gender-menu-portal')){openGenderPlayerId=null;renderQueue();}
});

$('queueList')?.addEventListener('scroll',()=>{
  if(openCategoryPlayerId!==null) closeCategoryMenu();
  if(openGenderPlayerId!==null) positionGenderMenu(openGenderPlayerId);
},{passive:true});
window.addEventListener('resize',()=>{
  if(openCategoryPlayerId!==null) positionCategoryMenu(openCategoryPlayerId);
  if(openGenderPlayerId!==null) positionGenderMenu(openGenderPlayerId);
});
window.addEventListener('scroll',()=>{
  if(openCategoryPlayerId!==null) closeCategoryMenu();
  if(openGenderPlayerId!==null) positionGenderMenu(openGenderPlayerId);
},{passive:true});

function bindPopupCategoryFilter(toggleId,controlsId,dataAttribute,onChange,label){
  const toggle=$(toggleId);
  const controls=$(controlsId);
  if(!toggle||!controls)return;
  const selector=`[${dataAttribute}]`;
  toggle.addEventListener('click',()=>{
    const isOpening=controls.hidden;
    controls.hidden=!isOpening;
    toggle.setAttribute('aria-expanded',String(isOpening));
    toggle.setAttribute('aria-label',`${isOpening?'Close':'Open'} ${label} filters`);
    toggle.setAttribute('title',isOpening?'Close filters':'Filter players');
    toggle.classList.toggle('is-open',isOpening);
  });
  controls.addEventListener('click',event=>{
    const selected=event.target.closest(selector);
    if(!selected)return;
    const category=selected.getAttribute(dataAttribute)||'ALL';
    controls.querySelectorAll(selector).forEach(button=>{
      const active=button===selected;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    onChange(category);
  });
}
bindPopupCategoryFilter('cloudRecordsFilterToggle','cloudRecordsFilterControls','data-cloud-records-category',category=>{
  cloudRecordsCategoryFilter=category;
  renderCloudRecords();
},'registered player');
bindPopupCategoryFilter('leftPlayersFilterToggle','leftPlayersFilterControls','data-left-player-category',category=>{
  leftPlayersCategoryFilter=category;
  renderLeftPlayersPopup();
},'left player');
function bindPopupGenderFilter(controlsId,dataAttribute,onChange){
  const controls=$(controlsId);
  if(!controls)return;
  const selector=`[${dataAttribute}]`;
  controls.addEventListener('click',event=>{
    const selected=event.target.closest(selector);
    if(!selected||!controls.contains(selected))return;
    const gender=selected.getAttribute(dataAttribute)||'ALL';
    controls.querySelectorAll(selector).forEach(button=>{
      const active=button===selected;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    onChange(gender);
  });
}
bindPopupGenderFilter('cloudRecordsFilterControls','data-cloud-records-gender',gender=>{
  cloudRecordsGenderFilter=gender;
  renderCloudRecords();
});
bindPopupGenderFilter('leftPlayersFilterControls','data-left-player-gender',gender=>{
  leftPlayersGenderFilter=gender;
  renderLeftPlayersPopup();
});

$('podiumExpandBtn')?.addEventListener('click',openPodiumExpandModal);
$('saveTournamentPodiumBtn')?.addEventListener('click',saveTournamentPodium);
$('cancelTournamentPodiumBtn')?.addEventListener('click',closeTournamentPodiumModal);
$('closeTournamentPodiumBtn')?.addEventListener('click',closeTournamentPodiumModal);
$('clearTournamentPodiumBtn')?.addEventListener('click',clearTournamentPodium);
$('tournamentPodiumModal')?.addEventListener('click',event=>{if(event.target?.id==='tournamentPodiumModal')closeTournamentPodiumModal();});
const leaderboardFilterToggle=$('leaderboardFilterToggle');
const leaderboardFilterControls=$('leaderboardFilterControls');
leaderboardFilterToggle?.addEventListener('click',()=>{
  if(!leaderboardFilterControls)return;
  const isOpening=leaderboardFilterControls.hidden;
  leaderboardFilterControls.hidden=!isOpening;
  leaderboardFilterToggle.setAttribute('aria-expanded',String(isOpening));
  leaderboardFilterToggle.setAttribute('aria-label',isOpening?'Close leaderboard filters':'Open leaderboard filters');
  leaderboardFilterToggle.setAttribute('title',isOpening?'Close leaderboard filters':'Open leaderboard filters');
  leaderboardFilterToggle.classList.toggle('is-open',isOpening);
});
leaderboardFilterControls?.addEventListener('click',e=>{
  const categoryButton=e.target.closest('[data-leaderboard-category]');
  const matchesButton=e.target.closest('[data-leaderboard-matches]');
  const scopeButton=e.target.closest('[data-leaderboard-scope]');
  if(categoryButton){
    leaderboardCategoryFilter=categoryButton.dataset.leaderboardCategory||'ALL';
    leaderboardFilterControls.querySelectorAll('[data-leaderboard-category]').forEach(button=>{
      const active=button===categoryButton;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    renderResults();
  }else if(matchesButton){
    leaderboardMatchesFilter=matchesButton.dataset.leaderboardMatches||'ALL';
    leaderboardFilterControls.querySelectorAll('[data-leaderboard-matches]').forEach(button=>{
      const active=button===matchesButton;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    renderResults();
  }else if(scopeButton){
    leaderboardScopeFilter=scopeButton.dataset.leaderboardScope||'EVERYONE';
    leaderboardFilterControls.querySelectorAll('[data-leaderboard-scope]').forEach(button=>{
      const active=button===scopeButton;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    renderResults();
  }
});
$('leaderboardSearchInput')?.addEventListener('input',renderResults);
function setResultsTab(tabName,persist=true){
  const selected=tabName==='history'?'history':'ranking';
  const current=document.querySelector('.results-panel .tab.active')?.dataset.tab;
  // Match History starts fresh whenever the user leaves it and returns later.
  if(current==='history'&&selected!=='history'){
    const search=$('historySearchInput');
    if(search)search.value='';
    ['historyMatchupNameOne','historyMatchupNameTwo'].forEach(id=>{const input=$(id);if(input)input.value='';});
    const matchupControls=$('historySearchFilterControls');
    const matchupToggle=$('historySearchFilterToggle');
    const matchupWrap=$('historySearchWrap');
    const matchupSearch=$('historySearchInput');
    if(matchupControls)matchupControls.hidden=true;
    matchupWrap?.classList.remove('is-matchup-filter-open');
    if(matchupSearch)matchupSearch.disabled=false;
    if(matchupToggle){matchupToggle.classList.remove('is-open');matchupToggle.setAttribute('aria-expanded','false');matchupToggle.setAttribute('aria-label','Open matchup filters');matchupToggle.title='Filter matches by two opposing players';}
    renderHistoryTable();
  }
  document.querySelectorAll('.tab').forEach(tab=>{
    const active=tab.dataset.tab===selected;
    tab.classList.toggle('active',active);
  });
  $('rankingView')?.classList.toggle('hidden',selected!=='ranking');
  $('historyView')?.classList.toggle('hidden',selected!=='history');
  if(persist){try{sessionStorage.setItem(RESULTS_TAB_STORAGE_KEY,selected)}catch(e){}}
}
document.querySelectorAll('.tab').forEach(tab=>tab.addEventListener('click',()=>setResultsTab(tab.dataset.tab)));
let savedResultsTab='ranking';
try{
  const storedResultsTab=sessionStorage.getItem(RESULTS_TAB_STORAGE_KEY);
  if(storedResultsTab==='ranking'||storedResultsTab==='history')savedResultsTab=storedResultsTab;
}catch(e){}
setResultsTab(savedResultsTab,false);

function hasVisibleQueueingModal(){
  return IS_QUEUEING_PAGE && !!document.querySelector(
    'body[data-page="queueing"] .modal:not(.hidden), body[data-page="queueing"] #queueDuprEditModal:not(.hidden), body[data-page="queueing"] #tabletResultsModal.is-open'
  );
}

setInterval(()=>{
  if(document.visibilityState==='hidden')return;

  // Updating content behind a translucent modal forces the browser to repaint the
  // blurred backdrop. Freeze background-only clocks while a dialog is open.
  if(hasVisibleQueueingModal()){
    const courtPlayersModal=$('courtPlayersModal');
    if(courtPlayersModal&&!courtPlayersModal.classList.contains('hidden')){
      const courtId=Number($('courtPlayersModalBody')?.dataset.courtId);
      if(courtId)updateCourtPlayersModalTimer(courtId);
    }
    return;
  }

  for(const c of state.courts){
    if(!c.playing)continue;
    const el=$(`timer-${c.id}`);
    if(el){
      const nextTime=elapsed(c.start);
      if(el.textContent!==nextTime)el.textContent=nextTime;
      const nextTone=timerToneClass(c.start);
      if(!el.classList.contains(nextTone)){
        el.classList.remove('timer-normal','timer-yellow','timer-red');
        el.classList.add(nextTone);
      }
    }
  }

  if(IS_QUEUEING_PAGE || openGenderPlayerId!==null || openCategoryPlayerId!==null || document.querySelector('.queue-lock-partner')){
    // Update only changed waiting labels. This avoids needless style/layout work
    // on every clock tick and keeps player rows and touch targets in place.
    document.querySelectorAll('.queue-waiting-line[data-player-id], .slot-waiting-time[data-player-id]').forEach(el=>{
      const p=player(Number(el.dataset.playerId));
      if(!p)return;
      const waitingText=waitingAfterCheckin(p.waitingSince||p.queuedAt);
      const isSlotWaitingTime=el.classList.contains('slot-waiting-time');
      if(isSlotWaitingTime){
        const fullLabel=el.querySelector('.slot-waiting-time-full');
        const compactLabel=el.querySelector('.slot-waiting-time-compact');
        if(fullLabel&&fullLabel.textContent!==waitingText)fullLabel.textContent=waitingText;
        const compactText=waitingText.replace(/\bwaiting\b/g,'wait');
        if(compactLabel&&compactLabel.textContent!==compactText)compactLabel.textContent=compactText;
        if(el.getAttribute('title')!==waitingText)el.setAttribute('title',waitingText);
        if(el.getAttribute('aria-label')!==waitingText)el.setAttribute('aria-label',waitingText);
        const waitingTone=slotWaitingToneClass(p.waitingSince||p.queuedAt);
        if(!el.classList.contains(waitingTone)){
          el.classList.remove('slot-waiting-normal','slot-waiting-amber','slot-waiting-red');
          el.classList.add(waitingTone);
        }
        const waitingClock=el.parentElement?.querySelector('.queueing-clock-icon');
        if(waitingClock&&!waitingClock.classList.contains(waitingTone)){
          waitingClock.classList.remove('slot-waiting-normal','slot-waiting-amber','slot-waiting-red');
          waitingClock.classList.add(waitingTone);
        }
      }else if(el.textContent!==waitingText){
        el.textContent=waitingText;
      }
    });
    if(openCategoryPlayerId!==null)positionCategoryMenu(openCategoryPlayerId);
    if(openGenderPlayerId!==null)positionGenderMenu(openGenderPlayerId);
  }else{
    renderQueue();
  }
  if(state.selectedCourt!==null&&document.querySelector('.picker-player-list'))filterCourtPicker();
  updatePickerMatchBeforeAgeLabels();
},1000);

function hasExistingLiveQueue(){
  return !!(state.sessionActive || state.players.length || state.left.length || state.queue.length || state.courts.length || state.logs.length);
}
function showLiveQueueWorkspace(shouldRender=true){
  try{sessionStorage.setItem('liveQueueView','workspace')}catch(e){}
  $('liveQueueStartScreen')?.classList.add('hidden');
  document.querySelector('.topbar')?.classList.remove('live-start-hidden');
  document.querySelector('.workspace')?.classList.remove('live-start-hidden');
  if(shouldRender)render();
}
function getLiveQueuePrefix(dupr){
  return `(${dupr?'DUPR MATCH':'NON DUPR MATCH'})`;
}
function getAutoLiveQueueSessionName(dupr){
  const today=new Date();
  const dateText=today.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  return `${getLiveQueuePrefix(dupr)} Open Play — ${dateText}`;
}
function syncLiveQueueSessionName(){
  const input=$('liveQueueSessionName');
  if(!input) return;
  const dupr=!!$('liveQueueDupr')?.checked;
  const prefix=getLiveQueuePrefix(dupr);
  const current=String(input.value||'').trim();
  const currentSuffix=current.replace(/^\((?:NON )?DUPR MATCH\)\s*/i,'').trim();
  const todaySuffix=`Open Play — ${new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}`;
  // Refresh the automatically generated Open Play date each time the start screen is shown,
  // while preserving any custom session name entered by the user.
  const isAutoOpenPlay=!currentSuffix || /^Open Play(?:\s*[—-]\s*[A-Za-z]{3}\s+\d{1,2},?\s+\d{4})?$/i.test(currentSuffix);
  const suffix=isAutoOpenPlay?todaySuffix:currentSuffix;
  input.value=`${prefix} ${suffix}`;
  input.dataset.lastValidSuffix=suffix;
}
function enforceLiveQueueSessionPrefix(){
  const input=$('liveQueueSessionName');
  if(!input) return;
  const prefix=getLiveQueuePrefix(!!$('liveQueueDupr')?.checked);
  const prefixWithSpace=`${prefix} `;
  const raw=String(input.value||'');
  let suffix='';
  if(raw.startsWith(prefixWithSpace)) {
    suffix=raw.slice(prefixWithSpace.length);
  } else {
    // Treat the match-type prefix as a fixed label; never allow edits inside it
    // to become part of the editable session name.
    suffix=raw.replace(/^\s*\([^)]*\)\s*/,'');
    if(!suffix && raw.includes('(')) suffix=input.dataset.lastValidSuffix||'Open Play';
  }
  // Strip repeated match labels from the editable portion to prevent duplication.
  // Preserve trailing spaces while typing (e.g. \"Open \") so users can enter multi-word names.
  // Only remove leading whitespace and duplicate match-type labels.
  suffix=suffix.replace(/\s*\((?:NON )?DUPR MATCH\)\s*/ig,' ').replace(/^\s+/, '');
  const next=suffix?`${prefixWithSpace}${suffix}`:prefixWithSpace;
  if(raw!==next){
    const oldStart=input.selectionStart ?? raw.length;
    input.value=next;
    const caret=Math.max(prefixWithSpace.length, Math.min(next.length, oldStart));
    try{input.setSelectionRange(caret,next.length)}catch(e){}
  }
  input.dataset.lastValidSuffix=suffix||input.dataset.lastValidSuffix||'Open Play';
}
function syncLiveQueueStartScreen(){
  const existing=hasExistingLiveQueue();
  const card=$('existingLiveQueueCard');
  if(card) card.classList.toggle('hidden',!existing);
  const stats=$('existingLiveQueueStats');
  if(stats) stats.classList.toggle('hidden',!existing);
  const queuedCount=$('existingLiveQueuePlayersCount');
  if(queuedCount) queuedCount.textContent=String(state.queue.length);
  const courtCount=$('existingLiveQueueCourtsCount');
  if(courtCount) courtCount.textContent=String(state.courts.filter(c=>!c.waitingOnly).length);
  const matchCount=$('existingLiveQueueMatchesCount');
  if(matchCount) matchCount.textContent=String(state.logs.length);
  const name=$('existingLiveQueueName');
  if(name) name.textContent=state.sessionName||'Existing live queue';
  const input=$('liveQueueSessionName');
  if(input && !existing) syncLiveQueueSessionName();
  const recordToggle=$('liveQueueRecordResults');
  if(recordToggle) recordToggle.checked=!!state.recordScores;
  const selectedMode=['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(state.matchingMode)?state.matchingMode:'balanced';
  document.querySelectorAll('#liveQueueMatchingMode .live-queue-matching-option').forEach(option=>{
    const active=option.dataset.mode===selectedMode;
    option.classList.toggle('active',active);
    option.setAttribute('aria-pressed',active?'true':'false');
    option.disabled=existing;
    option.setAttribute('aria-disabled',existing?'true':'false');
  });
  const create=$('createLiveQueueBtn');
  if(create){
    create.textContent='Create Live Queue';
    create.disabled=existing;
    create.setAttribute('aria-disabled',existing?'true':'false');
  }
}
function enterLiveQueueFromStart(){
  const name=getAutoLiveQueueSessionName(!!$('liveQueueDupr')?.checked);
  const type=document.querySelector('#liveQueueMatchType .live-queue-choice.active')?.dataset.value||'Doubles';
  const target=Number(document.querySelector('#liveQueueGameMode .live-queue-game.active')?.dataset.target)||11;
  const winBy=Number(document.querySelector('#liveQueueWinBy .live-queue-choice.active')?.dataset.value)||1;
  const matchingMode=document.querySelector('#liveQueueMatchingMode .live-queue-matching-option.active')?.dataset.mode||'balanced';
  const sessionInput=$('liveQueueSessionName');
  enforceLiveQueueSessionPrefix();
  state.sessionName=sessionInput?.value?.trim()||name;
  state.sessionId=String(QUEUE_SESSION_ID||createSessionId()).trim();
  resetLiveViewFeatureTogglesForNewSession();
  state.sessionActive=true;
  state.sessionEndedAt=null;
  state.duprMatch=!!$('liveQueueDupr')?.checked;
  state.duprLocation=String($('liveQueueDuprLocation')?.value||'').trim();
  state.duprLocationCoordinates=normalizeSavedPhilippinesCoordinates($('liveQueueDuprLocationCoordinates')?.value || null);
  state.duprLabelsEnabled=state.duprMatch;
  state.recordScores=!!$('liveQueueRecordResults')?.checked;
  state.eventRules={target,winBy,type};
  state.matchingMode=['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(matchingMode)&&!(type==='Singles'&&matchingMode==='team-bracket')?matchingMode:'balanced';
  state.tournamentResults=null;
  state.winnersLosersNextGroup='winners';
  saveState();
  showLiveQueueWorkspace();
}
function bindLiveQueueStartScreen(){
  document.querySelectorAll('#liveQueueMatchType .live-queue-choice').forEach(btn=>btn.addEventListener('click',()=>{
    if(btn.disabled) return;
    document.querySelectorAll('#liveQueueMatchType .live-queue-choice').forEach(x=>x.classList.remove('active')); btn.classList.add('active');
    if(btn.dataset.value==='Singles'&&document.querySelector('#liveQueueMatchingMode .live-queue-matching-option.active')?.dataset.mode==='team-bracket'){
      const balanced=document.querySelector('#liveQueueMatchingMode .live-queue-matching-option[data-mode="balanced"]');
      document.querySelectorAll('#liveQueueMatchingMode .live-queue-matching-option').forEach(option=>{
        const active=option===balanced;
        option.classList.toggle('active',active);
        option.setAttribute('aria-pressed',active?'true':'false');
      });
      toast('Bracket mode is Doubles only. Matching Mode reset to Balanced for Singles.');
    }
  }));
  document.querySelectorAll('#liveQueueWinBy .live-queue-choice').forEach(btn=>btn.addEventListener('click',()=>{
    if(btn.disabled) return;
    document.querySelectorAll('#liveQueueWinBy .live-queue-choice').forEach(x=>x.classList.remove('active')); btn.classList.add('active');
  }));
  document.querySelectorAll('#liveQueueMatchingMode .live-queue-matching-option').forEach(btn=>btn.addEventListener('click',()=>{
    const mode=btn.dataset.mode;
    const selectedType=document.querySelector('#liveQueueMatchType .live-queue-choice.active')?.dataset.value||'Doubles';
    if(!['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(mode))return;
    if(mode==='team-bracket'&&selectedType!=='Doubles'){
      toast('Bracket (Fixed Partners) is available for Doubles only.');
      return;
    }
    document.querySelectorAll('#liveQueueMatchingMode .live-queue-matching-option').forEach(option=>{
      const active=option===btn;
      option.classList.toggle('active',active);
      option.setAttribute('aria-pressed',active?'true':'false');
    });
  }));
  document.querySelectorAll('#liveQueueGameMode .live-queue-game').forEach(btn=>btn.addEventListener('click',()=>{
    if(btn.disabled) return;
    document.querySelectorAll('#liveQueueGameMode .live-queue-game').forEach(x=>x.classList.remove('active')); btn.classList.add('active');
  }));
  const recordToggle=$('liveQueueRecordResults');
  if(recordToggle){
    recordToggle.checked=!!state.recordScores;
    recordToggle.addEventListener('change',()=>{
      const next=!!recordToggle.checked;
      if(state.recordScores===next)return;
      state.recordScores=next;
      syncEventRuleButtonAvailability();
      // When switching to winner-only mode, discard any unfinished score entry.
      if(!next)state.courts.forEach(c=>{if(c.playing)c.scores=[0,0];});
      saveState();
      if(state.sessionActive)render();
    });
  }
  const duprToggle=$('liveQueueDupr');
  duprToggle?.addEventListener('change',syncLiveQueueSessionName);
  $('liveQueueSessionName')?.addEventListener('input',enforceLiveQueueSessionPrefix);
  $('liveQueueSessionName')?.addEventListener('focus',enforceLiveQueueSessionPrefix);
  $('liveQueueSessionName')?.addEventListener('keydown',e=>{
    const input=e.currentTarget;
    const prefixLength=getLiveQueuePrefix(!!$('liveQueueDupr')?.checked).length+1;
    if((input.selectionStart||0)<prefixLength && !['Tab','Shift','Control','Alt','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)){
      e.preventDefault();
      try{input.setSelectionRange(prefixLength,prefixLength)}catch(err){}
    }
  });
  $('createLiveQueueBtn')?.addEventListener('click',()=>{
    if(hasExistingLiveQueue()) return;
    enterLiveQueueFromStart();
  });
  $('continueLiveQueueBtn')?.addEventListener('click',showLiveQueueWorkspace);
}

function showLiveQueueStartScreen(){
  try{sessionStorage.setItem('liveQueueView','start')}catch(e){}
  $('liveQueueStartScreen')?.classList.remove('hidden');
  document.querySelector('.topbar')?.classList.add('live-start-hidden');
  document.querySelector('.workspace')?.classList.add('live-start-hidden');
  syncLiveQueueStartScreen();
}
function applyPendingLiveQueueStartConfig(){
  let raw=null;
  try{raw=sessionStorage.getItem('picklepoint.pending-live-queue-start-config')}catch(e){}
  if(!raw)return false;
  let config;
  try{config=JSON.parse(raw)}catch(e){config=null}
  try{sessionStorage.removeItem('picklepoint.pending-live-queue-start-config')}catch(e){}
  if(!config||typeof config!=='object')return false;
  // The Start Screen checks the server before creating. Check again after shared
  // state hydration so a queue started on another device is never overwritten.
  if(hasExistingLiveQueue()){
    showLiveQueueWorkspace(false);
    return false;
  }
  const target=Number(config.target)||11;
  const winBy=Number(config.winBy)||1;
  const matchingMode=['balanced','social-mix','skill-separated','winners-losers','team-bracket'].includes(config.matchingMode)&&!(config.type==='Singles'&&config.matchingMode==='team-bracket')?config.matchingMode:'balanced';
  state.sessionName=String(config.sessionName||getAutoLiveQueueSessionName(!!config.duprMatch)).trim()||getAutoLiveQueueSessionName(!!config.duprMatch);
  state.sessionId=String(config.sessionId||QUEUE_SESSION_ID||createSessionId()).trim();
  resetLiveViewFeatureTogglesForNewSession();
  state.sessionActive=true;
  state.sessionEndedAt=null;
  state.duprMatch=!!config.duprMatch;
  state.duprLocation=String(config.duprLocation||'').trim();
  state.duprLocationCoordinates=normalizeSavedPhilippinesCoordinates(config.duprLocationCoordinates);
  state.duprLabelsEnabled=state.duprMatch;
  state.recordScores=!!config.recordScores;
  state.eventRules={target:[11,15,21].includes(target)?target:11,winBy:[1,2,3].includes(winBy)?winBy:1,type:config.type==='Singles'?'Singles':'Doubles'};
  state.matchingMode=matchingMode;
  state.tournamentResults=null;
  state.winnersLosersNextGroup='winners';
  state.selectedCourt=null;
  saveState();
  render();
  publishLiveViewState();
  showLiveQueueWorkspace(false);
  return true;
}
function setupTopbarModalActionGuard(buttons){
  const guardedButtons=(Array.isArray(buttons)?buttons:[buttons]).filter(Boolean);
  if(!guardedButtons.length)return;
  // Use the same visibility rules for every topbar action that must be locked
  // while a dialog is open, including the tablet Results popup.
  const modalSelector='.modal, .tablet-results-modal, [role="dialog"], [aria-modal="true"], dialog[open]';
  const isVisibleModal=el=>{
    if(el.hidden||el.getAttribute('aria-hidden')==='true')return false;
    const style=window.getComputedStyle(el);
    return style.display!=='none'&&style.visibility!=='hidden'&&el.getClientRects().length>0;
  };
  const sync=()=>{
    const modalIsOpen=Array.from(document.querySelectorAll(modalSelector)).some(isVisibleModal);
    guardedButtons.forEach(button=>{
      button.disabled=modalIsOpen;
      button.setAttribute('aria-disabled',modalIsOpen?'true':'false');
    });
  };
  sync();
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{
    subtree:true,
    childList:true,
    attributes:true,
    attributeFilter:['class','style','hidden','aria-hidden','aria-modal','open']
  });
  window.addEventListener('resize',sync,{passive:true});
  document.addEventListener('transitionend',sync,true);
}
function bindTopbarBackButton(){
  const button=$('topbarBackToStartBtn');
  if(!button)return;
  button.addEventListener('click',()=>{
    if(button.disabled)return;
    if(document.body?.dataset.page==='queueing'){
      window.location.assign('/session');
      return;
    }
    showLiveQueueStartScreen();
  });
  setupTopbarModalActionGuard([
    button,
    $('endSessionBtn'),
    $('liveViewQrOpenBtn'),
    $('liveViewRegisterBtn'),
    // Keep the compact Queueing-page Results opener inactive while any modal
    // is open, preventing stacked dialogs/tap-through on iPad and tablets.
    document.body?.dataset.page==='queueing' ? $('tabletResultsOpenBtn') : null
  ]);
}

loadCloudRecords();
loadState();
syncOrganizerQrSessionStatus();
bindLiveQueueStartScreen();
bindTopbarBackButton();
initQueueNetworkStatus();
initLiveRankingAdminToggle();
initLiveMatchesAdminToggle();
$('liveViewQrOpenBtn')?.addEventListener('click',openLiveViewQrModal);
$('liveViewQrCopyBtn')?.addEventListener('click',copyLiveViewQrLink);
$('liveViewQrOpenPageBtn')?.addEventListener('click',openLiveView);
$('liveViewRegisterBtn')?.addEventListener('click',openRegistrationQrModal);
$('registrationQrCopyBtn')?.addEventListener('click',copyRegistrationQrLink);
$('registrationQrOpenPageBtn')?.addEventListener('click',openRegistrationPage);
document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeLiveViewQrModal();closeRegistrationQrModal();}});
// Paint the cached state immediately so the page layout is stable on refresh.
// Shared sync below only re-renders when the incoming state actually differs.
render();
publishLiveViewState();
const sharedDataSyncReady = initializeSharedDataSync();
if(IS_QUEUEING_PAGE&&new URLSearchParams(location.search).get('settings')==='1'){
  Promise.resolve(sharedDataSyncReady).catch(()=>{}).finally(()=>setTimeout(()=>{if(typeof openCourtSettings==='function')openCourtSettings();},120));
}
// Keep the shared live snapshot available while an active event is running.
// The server ignores unchanged heartbeats, so this does not repeatedly write data.
setInterval(()=>{
  if(state.sessionActive && (location.protocol==='http:'||location.protocol==='https:')) publishLiveViewState();
},30000);
if(IS_QUEUEING_PAGE){
  // Keep the workspace visible while sync runs; don't trigger a second full
  // render merely because the initial sync promise has completed.
  showLiveQueueWorkspace(false);
  const finishQueueingStartup=()=>{
    if(remoteSessionEndRedirectInProgress)return;
    applyPendingLiveQueueStartConfig();
    if(!remoteSessionEndRedirectInProgress){
      showLiveQueueWorkspace(false);
      // Release after any final startup render has had a chance to paint.
      if(typeof window.__PPM_RELEASE_QUEUEING_STARTUP==='function'){
        window.__PPM_RELEASE_QUEUEING_STARTUP();
      }else{
        document.documentElement.classList.remove('queueing-startup-pending');
      }
    }
  };
  sharedDataSyncReady.then(finishQueueingStartup,finishQueueingStartup);
}else{
  let savedLiveQueueView=null;
  try{
    const storedLiveQueueView=sessionStorage.getItem('liveQueueView');
    if(storedLiveQueueView==='start'||storedLiveQueueView==='workspace')savedLiveQueueView=storedLiveQueueView;
  }catch(e){}
  if(savedLiveQueueView==='workspace'){
    showLiveQueueWorkspace();
  }else if(savedLiveQueueView==='start'){
    showLiveQueueStartScreen();
  }else if(hasExistingLiveQueue()){
    showLiveQueueWorkspace();
  }else{
    showLiveQueueStartScreen();
  }
}


// Mobile/tablet Results modal; preserve the original results panel location on desktop.
(function setupTabletResultsModal(){
  const panel=document.querySelector('.results-panel');
  const modal=document.getElementById('tabletResultsModal');
  const modalBody=document.getElementById('tabletResultsModalBody');
  const openBtn=document.getElementById('tabletResultsOpenBtn');
  const closeBtn=document.getElementById('tabletResultsCloseBtn');
  const courtsPanel=document.querySelector('.courts-panel');
  const courtsList=document.getElementById('courtsList');
  if(!panel||!modal||!modalBody||!openBtn||!courtsPanel||!courtsList)return;
  const marker=document.createComment('results-panel-original-location');
  panel.parentNode.insertBefore(marker,panel);
  const compactScreen=()=>window.matchMedia('(max-width: 1100px)').matches;
  function syncLayout(){
    if(compactScreen()){
      if(panel.parentNode!==modalBody) modalBody.appendChild(panel);
      openBtn.style.display='inline-flex';
    }else{
      if(panel.parentNode!==marker.parentNode) marker.parentNode.insertBefore(panel,marker.nextSibling);
      openBtn.style.removeProperty('display');
      closeModal();
    }
    syncWaitingScroll();
  }
  function openModal(){if(!compactScreen())return;modal.classList.add('is-open');modal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';closeBtn?.focus();}
  function closeTabletResultsPopup(){modal.classList.remove('is-open');modal.setAttribute('aria-hidden','true');document.body.style.removeProperty('overflow');}
  function closeModal(){closeTabletResultsPopup();}
  function syncWaitingScroll(){
    const realCourtCount=courtsList.querySelectorAll(':scope > .court-card').length;
    const waitingCount=courtsList.querySelectorAll(':scope > .waiting-courts-section > .court-card, :scope > .waiting-courts-section > .waiting-court-card, :scope > .waiting-court-card').length;
    // Tablet panels stay balanced to the court content, not the number of queued players.
    // When the combined visible court cards exceed two, both panels get their own scrollbar.
    const needsScroll=(realCourtCount + waitingCount) > 2;
    courtsPanel.classList.toggle('tablet-court-overflow',needsScroll);
    courtsPanel.classList.toggle('tablet-many-waiting',waitingCount>2);
    const queuePanel=document.querySelector('.workspace > .queue-panel');
    queuePanel?.classList.toggle('tablet-court-overflow',needsScroll);
  }
  openBtn.addEventListener('click',openModal);
  closeBtn?.addEventListener('click',closeModal);
  modal.querySelectorAll('[data-close-tablet-results]').forEach(el=>el.addEventListener('click',closeModal));
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.classList.contains('is-open'))closeModal();});
  window.addEventListener('resize',syncLayout);
  new MutationObserver(syncWaitingScroll).observe(courtsList,{childList:true,subtree:true});
  syncLayout();
})();
