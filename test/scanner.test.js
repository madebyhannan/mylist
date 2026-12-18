import test from 'node:test';
import assert from 'node:assert/strict';
import { beep, greyscale, makeReader, readGrey, scanCrop } from '../src/scanner.js';
import { barcodeForms, canonicalBarcode } from '../src/products.js';

import { modulesFor } from './barcode-fixture.js';

function drawBarcode(digits, moduleWidth = 3, height = 110) {
  const bars = modulesFor(digits);
  const width = bars.length * moduleWidth;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (bars[Math.floor(x / moduleWidth)] !== '1') continue;
      const at = (y * width + x) * 4;
      data[at] = data[at + 1] = data[at + 2] = 0;
    }
  }
  for (let at = 3; at < data.length; at += 4) data[at] = 255;
  return { data, width, height };
}

const read = picture =>
  readGrey(makeReader(), greyscale(picture), picture.width, picture.height);

test('a barcode drawn as a picture reads back as the same digits', () => {
  for (const digits of ['3017624010701', '5000112637922']) {
    assert.equal(read(drawBarcode(digits)), digits);
  }
});

// An American barcode is a thirteen digit one with a nought on the front,
// and the reader hands back the twelve digit form it is printed as. The
// lookup has to put the nought back or half a shop's shelves never match.
test('an American barcode reads as its printed twelve digits', () => {
  assert.equal(read(drawBarcode('0012000161155')), '012000161155');
  assert.equal(canonicalBarcode('012000161155'), '0012000161155');
  assert.deepEqual(barcodeForms('012000161155'), ['0012000161155', '012000161155']);
});

test('a barcode still reads when it is small in the frame', () => {
  const digits = '3017624010701';
  assert.equal(read(drawBarcode(digits, 2, 60)), digits);
});

test('a picture with no barcode in it comes back as nothing', () => {
  const width = 200;
  const height = 80;
  const data = new Uint8ClampedArray(width * height * 4).fill(200);
  for (let at = 3; at < data.length; at += 4) data[at] = 255;
  assert.equal(read({ data, width, height }), null);
});

test('one reader keeps working over many frames, found or not', () => {
  const reader = makeReader();
  const digits = '3017624010701';
  const picture = drawBarcode(digits);
  const blankData = new Uint8ClampedArray(200 * 80 * 4).fill(200);
  for (let at = 3; at < blankData.length; at += 4) blankData[at] = 255;
  const blank = { data: blankData, width: 200, height: 80 };
  for (let round = 0; round < 3; round++) {
    assert.equal(readGrey(reader, greyscale(blank), blank.width, blank.height), null);
    assert.equal(readGrey(reader, greyscale(picture), picture.width, picture.height), digits);
  }
});

// The beep is the one bit of a shop you hear rather than see, so it has to
// make a sound when it can and never get in the way when it cannot.
function fakeSound() {
  const played = [];
  const param = () => ({ setValueAtTime(){}, exponentialRampToValueAtTime(){} });
  return {
    played,
    currentTime: 0,
    destination: {},
    createGain: () => ({ gain: param(), connect: to => to }),
    createOscillator() {
      const tone = {
        type: '', frequency: { setValueAtTime(hz) { tone.hz = hz; } },
        connect: to => to, start: () => played.push(tone), stop(){}
      };
      return tone;
    }
  };
}

test('a read makes one short tone you can hear across an aisle', () => {
  const sound = fakeSound();
  assert.equal(beep(sound), true);
  assert.equal(sound.played.length, 1);
  assert.equal(sound.played[0].type, 'sine');
  assert.ok(sound.played[0].hz >= 800 && sound.played[0].hz <= 1500, String(sound.played[0].hz));
});

test('a phone that will not make a sound is not a problem', () => {
  assert.equal(beep(undefined), false);
  assert.equal(beep({ createOscillator() { throw new Error('no sound here'); } }), false);
});


test('scan crop follows the visible portrait guide for a landscape camera', () => {
  const video = { left: 0, top: 0, width: 375, height: 812 };
  const crop = scanCrop(1280, 720, video, { left: 45, top: 283, width: 285, height: 171 });
  assert.ok(crop.x > 470 && crop.x < 500);
  assert.ok(crop.width >= 300 && crop.width < 340);
  assert.ok(crop.y < 305 && crop.y + crop.height >= 360);
  assert.ok(crop.x < 523 && crop.x + crop.width > 757);
});
test('scan crop clamps to visible video and awaits valid dimensions', () => {
  const video = {left: 0, top: 0, width: 320, height: 640};
  assert.equal(scanCrop(0, 0, video, video), null);
  assert.deepEqual(scanCrop(320, 640, video, video), {x:0,y:0,width:320,height:640});
});
