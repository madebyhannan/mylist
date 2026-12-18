import {
  BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer,
  MultiFormatOneDReader, RGBLuminanceSource
} from '@zxing/library';

// The barcodes on a grocery shelf, and nothing else. Narrowing it this far
// makes a read both quicker and less likely to be wrong.
const hints = new Map();
hints.set(DecodeHintType.POSSIBLE_FORMATS, [
  BarcodeFormat.EAN_13, BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A, BarcodeFormat.UPC_E
]);
hints.set(DecodeHintType.TRY_HARDER, true);

// The reader wants one grey value per pixel. A canvas gives four bytes per
// pixel, so handing it over untouched would have it reading the colours as
// pixels and finding nothing at all.
export function greyscale({ data, width, height }) {
  const grey = new Uint8ClampedArray(width * height);
  for (let at = 0, pixel = 0; pixel < grey.length; at += 4, pixel++) {
    grey[pixel] = (data[at] + 2 * data[at + 1] + data[at + 2]) / 4;
  }
  return grey;
}

export const makeReader = () => new MultiFormatOneDReader(hints);

// Nothing found is the ordinary case, not a problem: most frames are a blur
// of shelf. So it answers with nothing rather than throwing.
export function readGrey(reader, grey, width, height) {
  const source = new RGBLuminanceSource(grey, width, height);
  try {
    return reader.decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
  } catch {
    return null;
  } finally {
    reader.reset();
  }
}

// Map the on-screen guide to the source pixels of an object-fit: cover
// video. The camera can deliver a landscape image even on a portrait phone.
// Preserve the quiet zones on either side of a code with a small margin.
export function scanCrop(wide, tall, video, guide) {
  if (!wide || !tall || !video.width || !video.height || !guide.width || !guide.height) return null;
  const scale = Math.max(video.width / wide, video.height / tall);
  const left = video.left + (video.width - wide * scale) / 2;
  const top = video.top + (video.height - tall * scale) / 2;
  const marginX = guide.width * .1, marginY = guide.height * .1;
  const x = Math.max(0, Math.floor((Math.max(video.left, guide.left - marginX) - left) / scale));
  const y = Math.max(0, Math.floor((Math.max(video.top, guide.top - marginY) - top) / scale));
  const right = Math.min(wide, Math.ceil((Math.min(video.left + video.width, guide.left + guide.width + marginX) - left) / scale));
  const bottom = Math.min(tall, Math.ceil((Math.min(video.top + video.height, guide.top + guide.height + marginY) - top) / scale));
  if (right <= x || bottom <= y) return null;
  return { x, y, width: right - x, height: bottom - y };
}

// A short tick the moment a barcode is read, so you can scan down a shelf
// without watching the screen. The phone's own mute switch silences it, so
// there is no setting for it in the app.
let sound;

function wakeSound() {
  try {
    const Maker = window.AudioContext || window.webkitAudioContext;
    if (!Maker) return;
    sound = sound || new Maker();
    if (sound.state === 'suspended') sound.resume();
  } catch { /* a quiet phone is no worse than before */ }
}

export function beep(at = sound) {
  if (!at) return false;
  try {
    const now = at.currentTime;
    const tone = at.createOscillator();
    const level = at.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(1046, now);
    // Eased in and out rather than switched on, which would click.
    level.gain.setValueAtTime(0.0001, now);
    level.gain.exponentialRampToValueAtTime(0.14, now + 0.012);
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    tone.connect(level).connect(at.destination);
    tone.start(now);
    tone.stop(now + 0.11);
    return true;
  } catch {
    return false;
  }
}

export function installScanner({ onBarcode, onName, onConfirm }) {
  const el = id => document.getElementById(id);
  const screen = el('scan-screen');
  const view = el('scan-view');
  const say = el('scan-say');
  const where = el('scan-where');
  const nameForm = el('scan-name');
  const nameNote = el('scan-ask-note');
  const foundSheet = el('scan-found');
  const foundName = el('scan-found-name');
  const foundNote = el('scan-found-note');
  const credit = el('scan-credit');
  const creditLinks = el('scan-credit-links');
  const reader = makeReader();
  // In a home screen app the bar at the top of the phone is painted from the
  // page's own colour. Left alone it stays pale while the rest of the screen
  // goes dark, which reads as a stripe across the top.
  const bar = document.querySelector('meta[name="theme-color"]');
  const restingColour = bar?.content || '#f4f7fb';
  const paintBar = colour => { if (bar) bar.content = colour; };
  // While the camera is up, the list underneath is out of reach, including
  // for anyone working by voice. Otherwise it is still there to be read.
  const behind = () => document.querySelectorAll('header, main, #tabs, .dock');
  const setBehind = inert => { for (const part of behind()) part.inert = inert; };
  const frame = document.createElement('canvas');
  const paper = frame.getContext('2d', { willReadFrequently: true });

  let stream, lookup;
  let cameraRequest = 0, session = 0, animationFrame;
  const canScan = () => !screen.hidden && !document.hidden && !asking && !offering;
  let looking = false;
  let asking;
  let lastCode = '';
  let lastCodeAt = 0;
  let nextLookAt = 0;
  let offering;
  // Packets you have already turned down. Without this, saying no would
  // just make it ask again a second later about the thing in your hand.
  const turnedDown = new Set();

  function tell(message) {
    say.textContent = message;
  }

  // getUserMedia and video.play are asynchronous. A stream arriving after
  // a close, another open, or backgrounding must release every track.
  async function startCamera() {
    stopCamera();
    if (!canScan()) return false;
    const request = cameraRequest;
    const current = () => request === cameraRequest && canScan();
    let acquired;
    try {
      acquired = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false
      });
    } catch (error) {
      if (current()) tell(error?.name === 'NotAllowedError'
        ? 'The camera was refused. Allow it and try again.'
        : 'The camera wouldn’t open.');
      return false;
    }
    if (!current()) {
      for (const track of acquired.getTracks()) track.stop();
      return false;
    }
    stream = acquired;
    view.srcObject = acquired;
    try { await view.play(); } catch { /* some phones start it themselves */ }
    if (!current()) return false;
    return true;
  }

  function stopCamera() {
    cameraRequest++;
    looking = false;
    cancelAnimationFrame(animationFrame);
    animationFrame = undefined;
    for (const track of stream?.getTracks() || []) track.stop();
    stream = undefined;
    view.pause();
    view.srcObject = null;
  }

  function beginLooking() {
    lastCode = '';
    looking = true;
    animationFrame = requestAnimationFrame(look);
  }

  // Read the actual scan window at native resolution. Downscaling a
  // landscape camera frame to 640px erased the narrow bars of small UPCs.
  function readFrame() {
    if (view.readyState < 2) return null;
    const crop = scanCrop(view.videoWidth, view.videoHeight,
      view.getBoundingClientRect(), el('scan-window').getBoundingClientRect());
    if (!crop) return null;
    if (frame.width !== crop.width) frame.width = crop.width;
    if (frame.height !== crop.height) frame.height = crop.height;
    try {
      paper.drawImage(view, crop.x, crop.y, crop.width, crop.height,
        0, 0, crop.width, crop.height);
      const picture = paper.getImageData(0, 0, crop.width, crop.height);
      return readGrey(reader, greyscale(picture), crop.width, crop.height);
    } catch {
      // A frame can disappear during camera startup or orientation changes.
      return null;
    }
  }

  async function look(now) {
    if (!looking) return;
    animationFrame = requestAnimationFrame(look);
    if (now < nextLookAt) return;
    nextLookAt = now + 110;

    const code = readFrame();
    if (!code) return;
    // Holding still over one barcode reads it many times a second. Without
    // this you would get ten of the same thing on your list.
    if (code === lastCode && now - lastCodeAt < 2500) return;
    if (turnedDown.has(code)) return;
    lastCode = code;
    lastCodeAt = now;
    beep();

    stopCamera();
    tell('Looking that up…');
    const request = new AbortController();
    lookup = request;
    const answer = await onBarcode(code, request.signal);
    if (request.signal.aborted) return;
    lookup = undefined;
    if (answer?.ask) {
      askForName(code, answer.note);
      return;
    }
    offerIt(code, answer.name, answer.note, answer.aisle, answer.source);
  }

  // Nothing goes on the list until you have seen the name and said yes. The
  // names on a packet are written by the maker, and some of them are a mess.
  function offerIt(code, name, note, aisle, source) {
    offering = { code, name, aisle };
    stopCamera();
    foundName.textContent = name;
    foundNote.textContent = note || '';
    credit.open = false;
    credit.hidden = !source;
    creditLinks.replaceChildren();
    if (source) {
      const link = (label, href) => {
        const a = document.createElement('a');
        a.textContent = label;
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        return a;
      };
      creditLinks.replaceChildren('Product data from ', link(source.name, source.url),
        ' · ', link('Open Database License', 'https://opendatacommons.org/licenses/odbl/1-0/'));
    }
    foundSheet.hidden = false;
    screen.classList.add('is-asking');
    tell('');
  }

  function askForName(code, note) {
    asking = code;
    stopCamera();
    nameNote.textContent = note || '';
    nameForm.hidden = false;
    nameForm.elements.name.value = '';
    screen.classList.add('is-asking');
    tell('');
    nameForm.elements.name.focus();
  }

  async function resumeLooking() {
    if (screen.hidden) return false;
    lookup?.abort();
    lookup = undefined;
    asking = undefined;
    offering = undefined;
    nameForm.hidden = true;
    foundSheet.hidden = true;
    screen.classList.remove('is-asking');
    if (!(await startCamera())) return false;
    beginLooking();
    return true;
  }

  nameForm.onsubmit = async event => {
    event.preventDefault();
    const name = nameForm.elements.name.value.trim();
    if (!name || !asking) return;
    const code = asking;
    const button = nameForm.querySelector('button[type="submit"]');
    button.disabled = true;
    const activeSession = session;
    try {
      const answer = await onName(code, name);
      if (session === activeSession && await resumeLooking()) tell(answer?.say || '');
    } finally {
      button.disabled = false;
    }
  };

  el('scan-yes').onclick = async () => {
    if (!offering) return;
    const { name, aisle } = offering;
    const activeSession = session;
    const added = await onConfirm(name, aisle);
    if (session === activeSession && await resumeLooking()) tell(added?.say || '');
  };

  el('scan-no').onclick = async () => {
    if (offering) turnedDown.add(offering.code);
    if (await resumeLooking()) tell('Point at a barcode. New codes are checked with Open Food Facts.');
  };

  el('scan-skip').onclick = async () => {
    if (asking) turnedDown.add(asking);
    if (await resumeLooking()) tell('Point at a barcode. New codes are checked with Open Food Facts.');
  };

  el('scan-close').onclick = () => close();

  // Backgrounding the app should put the camera down. Leaving it running
  // behind a home screen is both rude and a waste of battery.
  document.addEventListener('visibilitychange', () => {
    if (screen.hidden) return;
    if (document.hidden) {
      lookup?.abort();
      lookup = undefined;
      stopCamera();
    } else if (!asking && !offering) {
      resumeLooking();
    }
  });

  window.addEventListener('pagehide', () => { if (!screen.hidden) close(); });

  function close() {
    session++;
    if (screen.contains(document.activeElement)) document.activeElement.blur();
    lookup?.abort();
    lookup = undefined;
    stopCamera();
    asking = undefined;
    offering = undefined;
    turnedDown.clear();
    nameForm.hidden = true;
    foundSheet.hidden = true;
    screen.classList.remove('is-asking');
    screen.hidden = true;
    document.documentElement.classList.remove('scanning');
    paintBar(restingColour);
    setBehind(false);
    el('scan').focus({ preventScroll: true });
  }

  async function open(listName) {
    if (!screen.hidden) close();
    session++;
    where.textContent = listName || '';
    nameForm.hidden = true;
    foundSheet.hidden = true;
    turnedDown.clear();
    screen.classList.remove('is-asking');
    screen.hidden = false;
    document.documentElement.classList.add('scanning');
    paintBar('#0B0F14');
    setBehind(true);
    tell('Point at a barcode. New codes are checked with Open Food Facts.');
    lastCode = '';
    // Your tap on the scan button is what lets the phone make a sound at
    // all, so the first beep is got ready here rather than mid shop.
    wakeSound();
    if (await startCamera()) beginLooking();
  }

  return { open, close, isOpen: () => !screen.hidden };
}
