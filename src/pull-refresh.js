// A finger resting on a tile to cross it off still moves a little, and the
// phone itself allows about ten pixels of that before it treats a touch as a
// swipe. Claiming the pull any sooner than this threw away taps that were
// only ever meant to cross an item off.
const claimDistance = 18;
const releaseDistance = 72;
const refreshOffset = 64;
const settleDuration = 580;
const minimumRefreshTime = 620;

// Native apps track the finger one to one until the release point, then push
// back harder the further you go. That resistance is what makes it feel real.
function followFinger(down) {
  if (down <= releaseDistance) return down;
  return releaseDistance + (down - releaseDistance) * 0.42;
}

export function installPullRefresh(surface, indicator, canRefresh, refresh) {
  const label = indicator.querySelector('span');
  let gesture;
  let refreshing = false;
  let settleTimer;

  // The arc is drawn from how far through the pull you are, so it answers the
  // thumb the whole way down instead of flipping at one point.
  function move(distance, part) {
    surface.style.setProperty('--pull-offset', distance + 'px');
    surface.style.setProperty('--pull-opacity', String(Math.min(1, distance / 26)));
    surface.style.setProperty('--pull-part', String(Math.min(1, Math.max(0, part ?? distance / refreshOffset))));
  }

  function finishSettle() {
    clearTimeout(settleTimer);
    delete surface.dataset.pullState;
    delete indicator.dataset.state;
  }

  function settle() {
    gesture = undefined;
    if (refreshing) return;
    clearTimeout(settleTimer);
    surface.dataset.pullState = 'settling';
    move(0);
    settleTimer = setTimeout(finishSettle, settleDuration);
  }

  function resetGesture() {
    if (surface.dataset.pullState === 'dragging') settle();
    else gesture = undefined;
  }

  surface.addEventListener('touchstart', event => {
    resetGesture();
    if (refreshing || !canRefresh() || window.scrollY > 0 ||
        event.touches.length !== 1 || event.target.closest('input, textarea, select, [contenteditable]')) return;
    const touch = event.touches[0];
    gesture = { x: touch.clientX, y: touch.clientY, distance: 0 };
  }, { passive: true });

  surface.addEventListener('touchmove', event => {
    if (!gesture) return;
    if (event.touches.length !== 1 || !event.cancelable || window.scrollY > 0 || !canRefresh()) {
      resetGesture();
      return;
    }
    const touch = event.touches[0];
    const down = touch.clientY - gesture.y;
    const sideways = Math.abs(touch.clientX - gesture.x);
    if (!gesture.distance) {
      if (Math.max(Math.abs(down), sideways) < claimDistance) return;
      if (down <= sideways) {
        resetGesture();
        return;
      }
      // Measured from here on, so the arc starts from nothing instead of
      // jumping to wherever the finger had already reached.
      gesture.from = down;
    }
    event.preventDefault();
    clearTimeout(settleTimer);
    const travelled = down - gesture.from;
    gesture.distance = Math.max(1, travelled);
    const ready = gesture.distance >= releaseDistance;
    surface.dataset.pullState = 'dragging';
    const state = ready ? 'ready' : 'pulling';
    if (indicator.dataset.state !== state) {
      indicator.dataset.state = state;
      label.textContent = ready ? 'Release to refresh' : 'Pull to refresh';
    }

    move(followFinger(Math.max(0, travelled)), gesture.distance / releaseDistance);
  }, { passive: false });

  surface.addEventListener('touchend', async event => {
    if (!gesture) return;
    const shouldRefresh = gesture.distance >= releaseDistance && canRefresh();
    if (gesture.distance && event.cancelable) event.preventDefault();
    if (!shouldRefresh) {
      resetGesture();
      return;
    }

    gesture = undefined;
    refreshing = true;
    surface.dataset.pullState = 'refreshing';
    indicator.dataset.state = 'refreshing';
    label.textContent = 'Refreshing…';
    move(refreshOffset, 1);
    const started = performance.now();
    let updated = false;
    try {
      updated = await refresh();
    } finally {
      const remaining = minimumRefreshTime - (performance.now() - started);
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      refreshing = false;
      indicator.dataset.state = updated ? 'settling' : 'pulling';
      label.textContent = updated ? 'Up to date' : 'Couldn’t refresh';
      settle();
    }
  }, { passive: false });

  surface.addEventListener('touchcancel', resetGesture, { passive: true });
}
