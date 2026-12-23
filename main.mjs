import { SceneController } from './scripts/scene-controller.mjs';
import { GmConnection } from './scripts/gm-connection.mjs';
import { SceneView } from './scripts/view.mjs';
import { StoryframeLink } from './scripts/storyframe-link.mjs';
import { registerRpKeybindings } from './scripts/keybindings.mjs';
import { SpeakerHighlight, createPixiRing, drawPixiRing } from './scripts/speaker-highlight.mjs';
import { applyFrame, canEditFrame, getFrame } from './scripts/avatar-frame.mjs';
import { openFrameEditor } from './scripts/avatar-frame-app.mjs';
import { DEFAULT_THRESHOLD_DB } from './scripts/voice-detector.mjs';
import { VoiceRoster } from './scripts/voice-roster.mjs';
import { browserVoiceMic } from './scripts/voice-mic.mjs';
import { VoiceService } from './scripts/voice-service.mjs';
import { VoiceGlow, createPixiGlow, drawPixiGlow, fadeGlow, applyVoiceCameras, voiceGlowIds, glowStyle, normalizeAppearances, DEFAULT_APPEARANCES } from './scripts/voice-glow.mjs';
import { voiceSettingsApp, refreshVoiceSettings, refreshVoiceMeter } from './scripts/voice-settings-app.mjs';
import { PushToTalk, PTT_MOUSE } from './scripts/voice-ptt.mjs';
import { POLL_RULES } from './scripts/poll-state.mjs';
import { TimeMarks, formatMinutes, overtime } from './scripts/time-marks.mjs';
import { SceneRequests } from './scripts/scene-requests.mjs';
import { pollApp } from './scripts/poll-app.mjs';
import { ModuleSocket } from './scripts/module-socket.mjs';

export const MODULE_ID = 'rp-frame';
let socket, controller, polls, connection, view, spotlight, highlight, pollTimer, voice, voiceGlow, appearances = normalizeAppearances();
const seenPolls = new Set();
const roster = new VoiceRoster();
const timeMarks = new TimeMarks();
const sceneRequests = new SceneRequests();
const session = Date.now() + Math.random();
let initialized = false;
const isAuthority = () => game.user?.isGM && game.users.activeGM?.id === game.user.id;
const isPlayer = id => Boolean(game.users.get(id) && !game.users.get(id).isGM);
const inCombat = () => game.combats?.some(combat => combat.active && combat.started) ?? false;
const connected = () => isAuthority() ? Boolean(controller?.ready) : Boolean(connection?.connected);
const report = error => { console.error('RP Frame |', error); ui.notifications?.error(`RP Frame: ${error.message}`); };
const setting = key => game.settings.get(MODULE_ID, key);
const sender = context => context?.socketdata?.userId;
const updateVoice = () => voice?.update().catch(report);
const CONSENT_HTML = '<p>Your GM turned on voice glow: your character\'s token glows while you talk.</p><p>Foundry will listen to your mic\'s <strong>volume level only</strong>. Nothing is recorded or sent; only "talking / not talking" is shared.</p>';
const packet = () => ({ session, ready: Boolean(controller?.ready && isAuthority()), state: controller?.state, poll: polls?.state });
// Push-to-talk: with voicePtt on, voice glow needs the talk key or mouse button held as well as speech.
const ptt = new PushToTalk({ onChange: () => { voice?.refreshGate(); refreshVoiceMeter(); } });
// DOM events can arrive before init registers the setting.
const pttOn = () => { try { return Boolean(setting('voicePtt')); } catch { return false; } };
const voiceGate = () => !pttOn() || ptt.held;

/** Apply saved portrait framing to camera tiles and add the align button where allowed. */
function decorateCameras() {
  for (const tile of document.querySelectorAll?.('.camera-view[data-user]') ?? []) {
    const user = game.users?.get(tile.dataset.user);
    if (!user) continue;
    const img = tile.querySelector('img.user-avatar');
    if (img) applyFrame(img, getFrame(user));
    // Own corner button: Foundry's left control bar is already full on small tiles and clips extras.
    if (tile.querySelector(':scope > .rp-frame-avatar-btn') || !canEditFrame(game.user, user)) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ui-control icon fa-solid fa-fw fa-crop-simple rp-frame-avatar-btn';
    button.dataset.tooltip = 'Align camera portrait';
    button.setAttribute('aria-label', 'Align camera portrait');
    button.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); openFrameEditor(user); });
    tile.append(button);
  }
}

/** Glow talking players' tokens and cameras (remote roster plus this client's own detector). */
function renderVoice() {
  if (!voiceGlow) return;
  const shown = setting('voiceGlow') && setting('voiceShow');
  const talkingIds = shown ? roster.talkingIds() : new Set();
  if (shown && voice?.talking) talkingIds.add(game.user.id);
  const state = controller?.state;
  voiceGlow.sync({ talkingIds, state });
  if (typeof document.querySelectorAll !== 'function') return;
  const cameraIds = setting('voiceShowCamera') ? voiceGlowIds(talkingIds, state) : new Set();
  applyVoiceCameras(document, cameraIds, game.user.isGM && setting('voiceGlow') ? roster.noMicIds() : null);
}

/** Open the poll window when an open poll appears that this user hasn't answered (also after a refresh); otherwise repaint it. */
function pollChanged(state) {
  // GMs don't answer, so their window opens once per new poll to watch results.
  const fresh = state.polls.some(poll => poll.open && !seenPolls.has(poll.id) && !Object.hasOwn(poll.answers, game.user.id));
  for (const poll of state.polls) seenPolls.add(poll.id);
  if (fresh && initialized) openPoll();
  globalThis.foundry?.applications?.instances?.get?.('rp-frame-poll')?.pollsChanged?.(state.polls);
  Hooks.callAll('rpFramePollChanged', structuredClone(state));
}

/** Authoritative GM only: post "RP scene: 20 minutes" to chat for everyone at each interval of the scene. */
function postTimeMark() {
  const every = Number(setting('timeMarks'));
  const mark = timeMarks.check(controller.state.startedAt, Date.now(), every * 60000);
  if (!mark) return;
  const content = `<div class="rp-frame-time-mark"><i class="fa-solid fa-hourglass-half"></i> RP scene: <strong>${formatMinutes(mark * every)}</strong></div>`;
  void globalThis.ChatMessage?.create({ speaker: { alias: 'RP Frame' }, content })?.catch?.(report);
}

let overtimePreviewUntil = 0;

/** Show the overtime border for a few seconds so a GM can see what it looks like; the 1-second poll turns it off. */
function previewOvertime() {
  overtimePreviewUntil = Date.now() + 5000;
  updateOvertime();
}

/** Settings window: a Preview button beside the scene time limit (GMs only). */
function addOvertimePreview(_app, html) {
  if (!game.user?.isGM) return;
  const root = html?.querySelector ? html : html?.[0];
  const fields = root?.querySelector?.(`[name="${MODULE_ID}.sceneLimit"]`)?.closest?.('.form-group')?.querySelector?.('.form-fields');
  if (!fields) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.classList?.add?.('rp-frame-overtime-preview');
  button.innerHTML = '<i class="fa-solid fa-eye"></i> Preview';
  button.dataset.tooltip = 'Show the red border for 5 seconds';
  button.addEventListener('click', event => { event.preventDefault(); previewOvertime(); });
  fields.append(button);
}

/** GM screens only: pulse the screen border red while the scene runs past the GM's time limit. */
function updateOvertime() {
  const late = controller && overtime(controller.state, Date.now(), Number(setting('sceneLimit')) * 60000);
  const on = Boolean(game.user?.isGM && (late || Date.now() < overtimePreviewUntil));
  globalThis.document?.documentElement?.classList?.toggle('rp-frame-overtime', on);
}

export function openPoll() {
  const App = pollApp();
  if (!App) return;
  const app = globalThis.foundry?.applications?.instances?.get?.('rp-frame-poll') ?? new App();
  void app.render({ force: true });
}


/** Fade a glow out, then remove it; the token or glow may be destroyed meanwhile. */
function detachGlow(token, glow) {
  if (glow.destroyed) return;
  fadeGlow(glow, 1, 0, 150, () => {
    if (!token.destroyed) token.removeChild?.(glow);
    if (!glow.destroyed) glow.destroy();
  });
}

/** Show voice glow appearances ({ token, camera }) on this screen: camera halo CSS var plus token glow redraw. */
function applyAppearance(value) {
  appearances = normalizeAppearances(value);
  globalThis.document?.documentElement?.style?.setProperty?.('--rp-frame-voice-shadow', glowStyle(appearances.camera).cameraShadow);
  voiceGlow?.redrawAll();
}

function createGlow() {
  const glow = createPixiGlow();
  glow.alpha = 0;
  fadeGlow(glow, 0, 1, 150);
  return glow;
}

function refresh() {
  decorateCameras();
  if (!controller) return;
  view?.render(controller.state);
  highlight?.sync(controller.state);
  renderVoice();
  void ui.controls?.render?.({ reset: true });
}

function changed(state) {
  refresh();
  updateOvertime();
  alertSceneRequest(state);
  if (isAuthority()) void spotlight?.sync(state);
  Hooks.callAll('rpFrameStateChanged', structuredClone(state));
}

/** On GM screens, play a sound when a player asks to start an RP scene. */
function alertSceneRequest(state) {
  if (!game.user?.isGM) return;
  const src = String(setting('requestSound') ?? '').trim();
  if (!sceneRequests.check(state).length || !src) return;
  // A missing or broken sound file must never stop the scene from updating.
  Promise.resolve()
    .then(() => foundry.audio.AudioHelper.play({ src, channel: 'interface', volume: 1, autoplay: true, loop: false }, false))
    .catch(error => console.warn('RP Frame | scene request sound failed', error));
}

export function registerSettings() {
  const register = (key, data) => game.settings.register(MODULE_ID, key, data);
  register('scene', { scope: 'world', config: false, type: Object, default: {} });
  register('spotlightLink', { scope: 'world', config: false, type: Object, default: {} });
  register('layout', { scope: 'client', config: false, type: Object, default: {} });
  register('banner', { name: 'RP Frame: speaker banner', hint: 'Show the active speaker and queue. Drag to move, use the corner to resize.', scope: 'client', config: true, type: Boolean, default: true, onChange: refresh });
  register('badges', { name: 'RP Frame: player and camera badges', scope: 'client', config: true, type: Boolean, default: true, onChange: refresh });
  register('tokenHighlight', { name: 'RP Frame: highlight speaker token', hint: 'Draw a green ring around the speaking player\'s character tokens.', scope: 'client', config: true, type: Boolean, default: true, onChange: refresh });
  register('linkSpotlight', { name: 'RP Frame: follow StoryFrame spotlight', hint: 'When optional StoryFrame is enabled, highlight existing speakers matching each player character. Restore the previous spotlight when the RP scene ends.', scope: 'world', config: true, type: Boolean, default: true, onChange: () => { if (controller) void spotlight?.sync(controller.state); } });
  register('poll', { scope: 'world', config: false, type: Object, default: {} });
  register('timeMarks', { name: 'RP Frame: scene time marks in chat', hint: 'Post a chat message for everyone every this many minutes of an RP scene (10 minutes, 20 minutes, …). 0 turns it off.', scope: 'world', config: true, type: Number, range: { min: 0, max: 60, step: 5 }, default: 10 });
  register('requestSound', { name: 'RP Frame: scene request sound (GM)', hint: 'Played on your screen when you are a GM and a player asks to start an RP scene. Clear it to turn the sound off.', scope: 'client', config: true, type: String, filePicker: 'audio', default: 'modules/rp-frame/assets/scene-request.ogg' });
  register('sceneLimit', { name: 'RP Frame: scene time limit (GM warning)', hint: 'Once an RP scene runs this many minutes, the screen border pulses red on GM screens until the scene ends. Players do not see it. 0 turns it off.', scope: 'world', config: true, type: Number, range: { min: 0, max: 180, step: 5 }, default: 0, onChange: () => updateOvertime() });
  register('stopForCombat', { name: 'RP Frame: end scene when combat starts', scope: 'world', config: true, type: Boolean, default: true });
  register('voiceGlow', { name: 'RP Frame: voice glow', hint: 'Players\' character tokens and camera tiles glow while they talk. Each player\'s browser measures their own mic level; no audio is sent or recorded.', scope: 'world', config: false, type: Boolean, default: false, onChange: () => { updateVoice(); renderVoice(); refreshVoiceSettings(); } });
  register('voiceOptOut', { name: 'RP Frame: don\'t use my mic for voice glow', scope: 'client', config: false, type: Boolean, default: false, onChange: () => { updateVoice(); refreshVoiceSettings(); } });
  register('voiceShow', { name: 'RP Frame: show voice glow', scope: 'client', config: false, type: Boolean, default: true, onChange: () => { renderVoice(); refreshVoiceSettings(); } });
  register('voiceShowToken', { name: 'RP Frame: show token voice glow', scope: 'client', config: false, type: Boolean, default: true, onChange: () => { renderVoice(); refreshVoiceSettings(); } });
  register('voiceShowCamera', { name: 'RP Frame: show camera voice glow', scope: 'client', config: false, type: Boolean, default: true, onChange: () => { renderVoice(); refreshVoiceSettings(); } });
  register('voiceConsent', { scope: 'client', config: false, type: Boolean, default: false });
  register('voiceThreshold', { scope: 'client', config: false, type: Number, default: DEFAULT_THRESHOLD_DB });
  register('voiceAppearance', { scope: 'client', config: false, type: Object, default: structuredClone(DEFAULT_APPEARANCES), onChange: applyAppearance });
  register('voicePtt', { scope: 'client', config: false, type: Boolean, default: false, onChange: () => { voice?.refreshGate(); refreshVoiceSettings(); } });
  register('voicePttMouse', { scope: 'client', config: false, type: String, default: 'none', onChange: value => { ptt.mouse = value; refreshVoiceSettings(); } });
  ptt.mouse = setting('voicePttMouse');
  const voiceApp = voiceSettingsApp({ onAppearance: applyAppearance, gate: voiceGate });
  if (voiceApp) game.settings.registerMenu(MODULE_ID, 'voiceSettings', { name: 'RP Frame: voice glow', label: 'Open', hint: 'Turn voice glow on for the table (GM), set up your mic, and choose how the glow looks on your screen.', icon: 'fa-solid fa-microphone-lines', restricted: false, type: voiceApp });
  applyAppearance(setting('voiceAppearance'));
}

export function registerKeybindings() {
  registerRpKeybindings({
    register: (id, data) => game.keybindings.register(MODULE_ID, id, data),
    context: () => ({ state: controller?.state, user: game.user, ready: controller?.ready, combat: setting('stopForCombat') && inCombat() }),
    command
  });
  // No default key: players pick the same one as their voice app. Returning false leaves the key unconsumed.
  game.keybindings.register(MODULE_ID, 'voicePushToTalk', {
    name: 'RP Frame: push-to-talk',
    hint: 'Hold while talking when voice glow push-to-talk is on. Use the same key as your voice app.',
    editable: [], repeat: false,
    onDown: () => { ptt.keyDown(); return false; },
    onUp: () => { ptt.keyUp(); return false; }
  });
}

export function registerSocket() {
  if (socket) return;
  socket = new ModuleSocket(MODULE_ID, { io: game.socket, user: () => game.user });
  socket.register('command', async function(command, expectedSession) {
    if (!isAuthority() || !controller?.ready || expectedSession !== session) return;
    const actor = game.users.get(sender(this));
    if (actor) {
      // Nothing awaits a socket handler; contain rejected writes here.
      try { await controller.enqueue(command, { id: actor.id, isGM: actor.isGM }); }
      catch (error) { report(error); }
    }
  });
  socket.register('pollCommand', async function(command, expectedSession) {
    if (!isAuthority() || !polls?.ready || expectedSession !== session) return;
    const actor = game.users.get(sender(this));
    if (actor) {
      try { await polls.enqueue(command, { id: actor.id, isGM: actor.isGM }); }
      catch (error) { report(error); }
    }
  });
  socket.register('state', function(data) {
    const from = sender(this);
    if (!isAuthority() && controller && connection?.accept(from, data, game.users.activeGM?.id)) accept(data);
  });
  socket.register('ping', async function(nonce) {
    if (!isAuthority() || !controller?.ready) return;
    // A GM elected after another disconnects must first recover durable state.
    if (!controller.authority) {
      try { await controller.initialize(); await polls?.initialize(); }
      catch (error) { report(error); return; }
      if (!isAuthority()) return;
    }
    const requester = sender(this);
    if (requester) socket.executeForUsers('pong', [requester], nonce, packet());
  });
  socket.register('pong', function(nonce, data) {
    if (connection?.accept(sender(this), data, game.users.activeGM?.id, nonce)) accept(data);
  });
  // Only {talking, mic} ever arrives here; Foundry's server names the sender, not the payload.
  // Handlers exist from init, before game.users does: other players' heartbeats can arrive while this client loads.
  socket.register('voice', function(payload) {
    const from = sender(this);
    if (from && game.users?.get(from) && roster.update(from, payload, Date.now())) renderVoice();
  });
  // A newcomer's userConnected fires elsewhere before its handlers exist; it asks for statuses once ready.
  socket.register('voiceHello', function() {
    if (setting('voiceGlow')) voice?.announce();
  });
  socket.register('unavailable', function(previousSession) {
    connection?.unavailable(sender(this), previousSession);
    connection?.poll(game.users.activeGM?.id, true);
  });
  if (game.ready) void initialize();
}

/** A GM packet carries the scene and, from GMs running 1.1.0 or later, the poll. */
function accept(data) {
  controller?.accept(data.state);
  if (data.poll) polls?.accept(data.poll);
}

/** Poll commands: ask {question, options, anonymous}, answer {pollId, value}, close {pollId}, clear {pollId}. */
export async function pollCommand(type, data = {}) {
  if (!polls?.ready) return false;
  const command = { ...data, type };
  if (isAuthority()) {
    try { return await polls.enqueue(command, { id: game.user.id, isGM: true }); }
    catch (error) { report(error); return false; }
  }
  if (!connected()) { ui.notifications?.warn('Waiting for GM'); return false; }
  socket.executeForAllGMs('pollCommand', command, connection?.session);
  return true;
}

export async function command(type, userId = null) {
  if (!controller?.ready) return;
  if (isAuthority()) {
    try { return await controller.enqueue({ type, userId }, { id: game.user.id, isGM: true }); }
    catch (error) { report(error); return false; }
  }
  if (!connected()) { ui.notifications?.warn('Waiting for GM'); return false; }
  socket.executeForAllGMs('command', { type, userId }, connection?.session);
  return true;
}

export async function initialize() {
  if (initialized || !socket || !game.ready) return;
  initialized = true;
  spotlight = new StoryframeLink({
    isAuthority, enabled: () => Boolean(game.modules.get('storyframe')?.active && setting('linkSpotlight')),
    manager: () => game.modules.get('storyframe')?.active ? game.storyframe?.stateManager : null,
    sceneId: () => game.scenes.current?.id, user: id => game.users.get(id),
    load: () => setting('spotlightLink'), save: data => game.settings.set(MODULE_ID, 'spotlightLink', data),
    render: () => { game.storyframe?.gmSidebar?.render(); game.storyframe?.playerViewer?.render(); }, error: report
  });
  connection = new GmConnection({
    sendPing: (_gm, nonce) => socket.executeForAllGMs('ping', nonce), changed: refresh
  });
  view = new SceneView({
    context: () => ({ users: game.users, userId: game.user.id, isGM: game.user.isGM, connected: connected() }),
    // The turn timer is for the GM: players don't see a clock on their own turn.
    command, showBanner: () => setting('banner'), showTimer: () => game.user.isGM, showBadges: () => setting('badges'),
    layout: () => setting('layout'), saveLayout: data => game.settings.set(MODULE_ID, 'layout', data)
  });
  highlight = new SpeakerHighlight({
    tokens: () => globalThis.canvas?.tokens?.placeables ?? [], users: () => game.users,
    enabled: () => setting('tokenHighlight'), createRing: createPixiRing, drawRing: drawPixiRing
  });
  voiceGlow = new VoiceGlow({
    tokens: () => globalThis.canvas?.tokens?.placeables ?? [], users: () => game.users,
    enabled: () => setting('voiceGlow') && setting('voiceShow') && setting('voiceShowToken'),
    createRing: createGlow, drawRing: (glow, token) => drawPixiGlow(glow, token, appearances.token), detachRing: detachGlow
  });
  voice = new VoiceService({
    enabled: () => setting('voiceGlow'), optedOut: () => setting('voiceOptOut'), consented: () => setting('voiceConsent'),
    askConsent: async () => Boolean(await foundry.applications.api.DialogV2.confirm({
      window: { title: 'Voice glow' }, content: CONSENT_HTML,
      yes: { label: 'Allow' }, no: { label: 'No thanks' }, rejectClose: false
    })),
    setOptOut: value => game.settings.set(MODULE_ID, 'voiceOptOut', value),
    setConsent: () => game.settings.set(MODULE_ID, 'voiceConsent', true),
    threshold: () => setting('voiceThreshold'), gate: voiceGate, mic: browserVoiceMic(),
    // Local transitions re-render so the speaker sees their own glow.
    send: payload => { socket.executeForOthers('voice', payload); renderVoice(); },
    now: () => Date.now(), setInterval: (fn, ms) => globalThis.setInterval(fn, ms), clearInterval: id => globalThis.clearInterval(id)
  });
  // Browsers may start the AudioContext suspended until the first user gesture.
  for (const type of ['pointerdown', 'keydown']) document.addEventListener?.(type, () => voice.mic.resume(), { once: true, capture: true });
  controller = new SceneController({
    isAuthority, isPlayer, inCombat: () => setting('stopForCombat') && inCombat(), now: () => Date.now(),
    load: () => setting('scene'), save: data => game.settings.set(MODULE_ID, 'scene', data),
    changed, publish: () => socket.executeForOthers('state', packet()), error: report
  });
  polls = new SceneController({
    isAuthority, isPlayer: id => Boolean(game.users.get(id)), inCombat: () => false, now: () => Date.now(),
    load: () => setting('poll'), save: data => game.settings.set(MODULE_ID, 'poll', data),
    changed: pollChanged, publish: () => socket.executeForOthers('state', packet()), error: report
  }, POLL_RULES);
  pollApp({
    polls: () => polls.state.polls, userId: () => game.user.id, isGM: () => game.user.isGM, users: () => game.users,
    voters: () => game.users.filter(user => user.active && !user.isGM).length, command: pollCommand
  });
  try { await controller.initialize(); await polls.initialize(); }
  catch (error) { initialized = false; report(error); return; }
  const api = game.modules.get(MODULE_ID).api = {
    getState: () => structuredClone(controller.state), isGmConnected: connected,
    command, start: () => command('start'), end: () => command('end'),
    join: () => command('join'), finish: () => command('finish'), urgent: () => command('urgent'), hold: () => command('hold'),
    getPolls: () => structuredClone(polls.state.polls), poll: pollCommand, openPoll
  };
  if (game.modules.get('storyframe')?.active && game.storyframe) game.storyframe.rpFrame = api;
  const poll = () => {
    updateOvertime();
    if (roster.prune(Date.now())) renderVoice();
    if (!isAuthority()) {
      controller.authority = polls.authority = false;
      connection.poll(game.users.activeGM?.id);
    } else if (!controller.authority || !polls.authority) void controller.initialize().then(() => polls.initialize()).catch(report);
    else if (controller.state.active) {
      void spotlight.sync(controller.state);
      postTimeMark();
    }
  };
  poll();
  pollTimer = globalThis.setInterval(poll, 1000);
  // Warn once; do not alter another module's settings.
  if (game.user.isGM && game.modules.get('raise-my-hand')?.active && game.settings.get('raise-my-hand', 'enableQueue')) {
    ui.notifications.warn('RP Frame: disable Raise My Hand\'s queue to avoid two RP scene systems.');
  }
  refresh();
  updateVoice();
  socket.executeForOthers('voiceHello');
}

export function tokenControls(controls) {
  const tokens = Array.isArray(controls) ? controls.find(control => control.name === 'token') : controls.tokens;
  if (!tokens) return;
  const state = controller?.state;
  const tools = [];
  if (game.user.isGM) tools.push({ name: 'rp-frame-scene', title: state?.active ? 'RP Frame — end scene' : 'RP Frame — start scene', icon: state?.active ? 'fas fa-stop' : 'fas fa-play', visible: Boolean(state?.active || state?.participants.length), onClick: () => command(state?.active ? 'end' : 'start') });
  else {
    const speaking = state?.speaker === game.user.id;
    const joined = state?.participants.includes(game.user.id);
    tools.push({ name: 'rp-frame-join', title: speaking ? 'RP Frame — finish speaking' : joined ? 'RP Frame — leave queue' : 'RP Frame — join scene', icon: speaking ? 'fas fa-microphone' : 'fas fa-hand', onClick: () => command(speaking ? 'finish' : joined ? 'leave' : 'join') },
      { name: 'rp-frame-urgent', title: 'RP Frame — urgent speak', icon: 'fas fa-exclamation', onClick: () => command('urgent') },
      { name: 'rp-frame-hold', title: 'RP Frame — hold on, don\'t go on yet', icon: 'fas fa-pause', visible: !speaking, onClick: () => command('hold') },
      { name: 'rp-frame-delay', title: 'RP Frame — delay turn', icon: 'fas fa-forward', visible: speaking, onClick: () => command('delay') });
  }
  tools.push({ name: 'rp-frame-poll', title: 'RP Frame — table poll', icon: 'fas fa-square-poll-vertical', onClick: openPoll });
  for (const tool of tools) {
    tool.button = true;
    tool.visible ??= true;
    if (Array.isArray(tokens.tools)) tokens.tools.push(tool);
    else {
      // Foundry 13+ invokes BOTH callbacks if present; register only its native API.
      const action = tool.onClick;
      delete tool.onClick;
      tool.onChange = (_event, active) => active ? action() : undefined;
      tokens.tools ??= {};
      tool.order = Object.keys(tokens.tools).length;
      tokens.tools[tool.name] = tool;
    }
  }
}

Hooks.once('init', () => { registerSettings(); registerKeybindings(); registerSocket(); });
Hooks.once('ready', initialize);
Hooks.on('getSceneControlButtons', tokenControls);
for (const hook of ['renderPlayers', 'renderCameraViews', 'renderCameraPopout', 'canvasReady']) Hooks.on(hook, refresh);
Hooks.on('updateUser', refresh);
Hooks.on('renderSettingsConfig', addOvertimePreview);
Hooks.on('canvasTearDown', () => { highlight?.reset(); voiceGlow?.reset(); });
Hooks.on('refreshToken', token => { highlight?.redraw(token); voiceGlow?.redraw(token); });
Hooks.on('createToken', () => refresh());
Hooks.on('userConnected', (user, isConnected) => {
  if (!isConnected) { if (roster.remove(user?.id)) renderVoice(); }
  else if (setting('voiceGlow')) voice?.announce();
  if (!controller?.ready) return;
  if (!isAuthority()) controller.authority = polls.authority = false;
  if (!isAuthority()) connection.poll(game.users.activeGM?.id, true);
  refresh();
});
Hooks.on('updateCombat', combat => {
  if (combat.started && setting('stopForCombat') && isAuthority()) void command('end');
});
// Push-to-talk mouse button: tracked on the window in capture so canvas or sheet handlers can't hide it.
// mousedown/mouseup too: a second button pressed while another is down fires no pointerdown/pointerup.
const pttButton = event => pttOn() && event.button === PTT_MOUSE[ptt.mouse];
const capture = { capture: true };
for (const type of ['pointerdown', 'mousedown']) globalThis.addEventListener?.(type, event => ptt.pointerDown(event.button), capture);
for (const type of ['pointerup', 'mouseup', 'auxclick']) {
  globalThis.addEventListener?.(type, event => {
    if (type !== 'auxclick') ptt.pointerUp(event.button);
    // Keep the browser's Back/Forward from firing on the talk button.
    if (pttButton(event)) event.preventDefault();
  }, capture);
}
// Foundry skips keybindings while a text field has focus, so a key released there would stay held.
const pttKeys = () => { try { return game.keybindings.get(MODULE_ID, 'voicePushToTalk').map(binding => binding.key); } catch { return []; } };
globalThis.addEventListener?.('keyup', event => { if (pttKeys().includes(event.code)) ptt.keyUp(); }, capture);
// Up events never arrive while Foundry is unfocused or hidden.
globalThis.addEventListener?.('blur', () => ptt.release());
globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') ptt.release(); });
globalThis.addEventListener?.('pagehide', () => {
  globalThis.clearInterval(pollTimer);
  voice?.stop();
  if (isAuthority() && controller?.ready) socket?.executeForOthers('unavailable', session);
});
