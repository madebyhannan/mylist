export function installSettings({ read, save }) {
  const el = id => document.getElementById(id);
  const doubleTap = el('double-tap');
  const visibility = el('show-done-default');

  function render() {
    const now = read();
    doubleTap.checked = now.tapMode === 'double';
    visibility.checked = now.showDoneDefault;
  }

  function animateChoice(control) {
    const row = control.closest('.settings-row');
    row?.classList.remove('setting-changed');
    void row?.offsetWidth;
    row?.classList.add('setting-changed');
  }

  // A switch means it. Flicking it saves it, and if saving fails the switch
  // goes back to where it was rather than lying to you.
  function apply(control, change) {
    const next = { ...read(), ...change };
    try {
      save(next);
    } catch {
      render();
      el('settings-error').textContent = 'Couldn’t save that. Try again.';
      return;
    }
    el('settings-error').textContent = '';
    animateChoice(control);
    render();
  }

  doubleTap.onchange = () =>
    apply(doubleTap, { tapMode: doubleTap.checked ? 'double' : 'single' });
  visibility.onchange = () =>
    apply(visibility, { showDoneDefault: visibility.checked });

  function reset() {
    el('settings-error').textContent = '';
  }

  return { reset, sync: render };
}
