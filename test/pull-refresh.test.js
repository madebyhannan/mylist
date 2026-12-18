import test from 'node:test';
import assert from 'node:assert/strict';
import { installPullRefresh } from '../src/pull-refresh.js';

// Crossing an item off is a tap, and pulling the page down to refresh starts
// as a touch in the same place. Once the pull takes over it has to stop the
// page scrolling, and that throws the tap away. So the line between the two
// is the whole of this file: too eager and double tap stops working, too lazy
// and the page scrolls instead of refreshing.

globalThis.window = { scrollY: 0 };

function surface() {
  const heard = new Map();
  return {
    dataset: {},
    properties: {},
    style: { setProperty(name, value) { heard.get('self').properties[name] = value; } },
    querySelector: () => ({ textContent: '' }),
    addEventListener(type, listener) { heard.set(type, listener); },
    tell(type, event) { return heard.get(type)?.(event); },
    register() { heard.set('self', this); return this; }
  };
}

function rig() {
  const page = surface().register();
  page.style.setProperty = (name, value) => { page.properties[name] = value; };
  const pill = surface().register();
  installPullRefresh(page, pill, () => true, async () => true);
  return { page, pill };
}

function finger(y, x = 100) {
  return { clientX: x, clientY: y };
}

function move(page, y) {
  let stopped = false;
  page.tell('touchmove', {
    touches: [finger(y)],
    cancelable: true,
    preventDefault() { stopped = true; }
  });
  return stopped;
}

function start(page, y = 300) {
  page.tell('touchstart', { touches: [finger(y)], target: { closest: () => null } });
}

test('a tap that wobbles is still a tap, not a pull', () => {
  const { page } = rig();
  start(page);
  // A finger pressing a tile moves. The phone itself allows about ten pixels
  // of that before it calls a touch a swipe, so nothing under that may be
  // taken as a pull or the tap is lost.
  for (const wobble of [1, 3, 6, 9, 12, 15, 17]) {
    const { page: fresh } = rig();
    start(fresh);
    assert.equal(move(fresh, 300 + wobble), false, wobble + 'px of wobble ate the tap');
    assert.equal(fresh.dataset.pullState, undefined);
  }
});

test('a deliberate pull down is taken as a pull', () => {
  const { page } = rig();
  start(page);
  assert.equal(move(page, 330), true);
  assert.equal(page.dataset.pullState, 'dragging');
});

test('the pull starts from nothing, so the arc does not jump', () => {
  const { page } = rig();
  start(page);
  move(page, 330);
  assert.equal(page.properties['--pull-offset'], '0px');
  move(page, 360);
  assert.equal(page.properties['--pull-offset'], '30px');
});

test('a sideways swipe is left alone', () => {
  const { page } = rig();
  start(page);
  let stopped = false;
  page.tell('touchmove', {
    touches: [finger(305, 160)],
    cancelable: true,
    preventDefault() { stopped = true; }
  });
  assert.equal(stopped, false);
  assert.equal(page.dataset.pullState, undefined);
});

test('a pull that goes far enough asks for a refresh', async () => {
  const page = surface().register();
  page.style.setProperty = (name, value) => { page.properties[name] = value; };
  const pill = surface().register();
  let asked = false;
  installPullRefresh(page, pill, () => true, async () => { asked = true; return true; });
  start(page);
  move(page, 330);
  // The pull is measured from where it took over, so the finger has to travel
  // the eighteen pixels that prove it is a pull plus the seventy two that ask
  // for the refresh.
  move(page, 420);
  await page.tell('touchend', { cancelable: true, preventDefault() {} });
  assert.equal(asked, true);
});

test('a pull let go too early asks for nothing', async () => {
  const page = surface().register();
  page.style.setProperty = (name, value) => { page.properties[name] = value; };
  const pill = surface().register();
  let asked = false;
  installPullRefresh(page, pill, () => true, async () => { asked = true; return true; });
  start(page);
  move(page, 330);
  await page.tell('touchend', { cancelable: true, preventDefault() {} });
  assert.equal(asked, false);
});
