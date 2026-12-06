import assert from 'node:assert/strict';
import test from 'node:test';
import { SceneRequests } from '../scripts/scene-requests.mjs';

const idle = (...participants) => ({ active: false, participants });
const live = (...participants) => ({ active: true, participants });

test('first look only records who is waiting, so a reload stays quiet', () => {
  const requests = new SceneRequests();
  assert.deepEqual(requests.check(idle('a')), []);
  assert.deepEqual(requests.check(idle('a')), []);
});

test('a player asking for a scene while none is active is new', () => {
  const requests = new SceneRequests();
  requests.check(idle());
  assert.deepEqual(requests.check(idle('a')), ['a']);
  assert.deepEqual(requests.check(idle('a', 'b')), ['b']);
});

test('joining an active scene is not a request to start one', () => {
  const requests = new SceneRequests();
  requests.check(live('a'));
  assert.deepEqual(requests.check(live('a', 'b')), []);
});

test('waiting players left over when a scene ends do not count, but asking again does', () => {
  const requests = new SceneRequests();
  requests.check(idle());
  requests.check(idle('a'));
  requests.check(live('a'));
  assert.deepEqual(requests.check(idle()), []);
  assert.deepEqual(requests.check(idle('a')), ['a']);
  requests.check(idle());
  assert.deepEqual(requests.check(idle('a')), ['a']);
});
