import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyScene, transition, waitingOrder } from '../scripts/scene-state.mjs';

const gm = { id: 'gm', isGM: true };
const player = id => ({ id, isGM: false });
const step = (state, actor, type, userId) => transition(state, { type, userId }, actor);

function queue() {
  let state = emptyScene();
  for (const id of ['a', 'b', 'c', 'd']) state = step(state, player(id), 'join');
  return step(state, gm, 'start');
}

test('delay hands the turn to the next player and puts the delayer first in line', () => {
  const state = step(queue(), player('a'), 'delay');
  assert.equal(state.speaker, 'b');
  assert.deepEqual(waitingOrder(state), ['a', 'c', 'd']);
});

test('delaying to an urgent player still puts the delayer first, not where the urgent player waited', () => {
  const state = step(step(queue(), player('c'), 'urgent'), player('a'), 'delay');
  assert.equal(state.speaker, 'c');
  assert.deepEqual(waitingOrder(state), ['a', 'b', 'd']);
});

test('delaying after the GM chose someone mid-queue puts the delayer first', () => {
  const state = step(step(queue(), gm, 'choose', 'c'), player('c'), 'delay');
  assert.equal(state.speaker, 'a');
  assert.deepEqual(waitingOrder(state), ['c', 'b', 'd']);
});

test('other urgent requests still go ahead of the delayer; everyone else keeps their order', () => {
  const state = step(step(step(queue(), player('c'), 'urgent'), player('d'), 'urgent'), player('a'), 'delay');
  assert.equal(state.speaker, 'c');
  assert.deepEqual(waitingOrder(state), ['d', 'a', 'b']);
});

test('when the new speaker finishes, the delayer speaks next', () => {
  let state = step(queue(), player('a'), 'delay');
  state = step(state, player('b'), 'finish');
  assert.equal(state.speaker, 'a');
});
