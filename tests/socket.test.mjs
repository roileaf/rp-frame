import assert from 'node:assert/strict';
import test from 'node:test';
import { ModuleSocket } from '../scripts/module-socket.mjs';

/** Stands in for Foundry's server: relays to everyone but the sender and names the sender itself. */
function table(...users) {
  const clients = users.map(user => ({ user, listeners: new Map() }));
  for (const client of clients) {
    client.io = {
      on: (channel, listener) => client.listeners.set(channel, listener),
      emit: (channel, message) => {
        for (const other of clients) if (other !== client) other.listeners.get(channel)?.(structuredClone(message), client.user.id);
      }
    };
    client.socket = new ModuleSocket('rp-frame', { io: client.io, user: () => client.user });
    client.heard = [];
    client.socket.register('note', function(...args) { client.heard.push([this.socketdata.userId, ...args]); });
  }
  return Object.fromEntries(clients.map(client => [client.user.id, client]));
}
const gm = { id: 'gm', isGM: true }, other = { id: 'other', isGM: true }, a = { id: 'a', isGM: false }, b = { id: 'b', isGM: false };

test('a message for others reaches everyone else with its real sender', () => {
  const at = table(gm, a, b);
  at.a.socket.executeForOthers('note', 1, { two: 2 });
  assert.deepEqual(at.gm.heard, [['a', 1, { two: 2 }]]);
  assert.deepEqual(at.b.heard, [['a', 1, { two: 2 }]]);
  assert.deepEqual(at.a.heard, []);
});

test('a message for GMs is ignored by players', () => {
  const at = table(gm, other, a, b);
  at.a.socket.executeForAllGMs('note', 'hi');
  assert.deepEqual([at.gm.heard.length, at.other.heard.length, at.b.heard.length], [1, 1, 0]);
});

test('a message for named users is ignored by the rest', () => {
  const at = table(gm, a, b);
  at.gm.socket.executeForUsers('note', ['b'], 'hi');
  assert.deepEqual([at.a.heard.length, at.b.heard.length], [0, 1]);
});

test('a sender written into the message is not believed', () => {
  const at = table(gm, a);
  at.a.io.emit('module.rp-frame', { type: 0, handlerName: 'note', args: [], recipient: 2, userId: 'gm', socketdata: { userId: 'gm' } });
  assert.deepEqual(at.gm.heard, [['a']]);
});

test('messages keep the format socketlib used, so clients not yet reloaded still understand them', () => {
  const sent = [];
  const socket = new ModuleSocket('rp-frame', { io: { on() {}, emit: (...args) => sent.push(args) }, user: () => gm });
  socket.executeForAllGMs('ping', 1);
  socket.executeForOthers('voiceHello');
  socket.executeForUsers('pong', ['a'], 1);
  assert.deepEqual(sent, [
    ['module.rp-frame', { type: 0, handlerName: 'ping', args: [1], recipient: 1 }],
    ['module.rp-frame', { type: 0, handlerName: 'voiceHello', args: [], recipient: 2 }],
    ['module.rp-frame', { type: 0, handlerName: 'pong', args: [1], recipient: ['a'] }]
  ]);
});

test('unknown or malformed messages are ignored', () => {
  const at = table(gm, a);
  for (const message of [{ handlerName: 'missing', args: [], recipient: 2 }, { handlerName: 'note', recipient: 2 }, {}, null]) {
    assert.doesNotThrow(() => at.a.io.emit('module.rp-frame', message));
  }
  assert.deepEqual(at.gm.heard, []);
});
