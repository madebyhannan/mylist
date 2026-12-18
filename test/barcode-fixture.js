// A real EAN 13, drawn bar by bar. The library can only write QR codes, so
// the pattern is built here from the published tables. If either the drawing
// or the reading were wrong, nothing would come back, so a pass says both
// ends of the join are right.
const left = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011'
];
const flipped = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111'
];
const right = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100'
];
// The first digit is not drawn. It is said by which of the next six are
// flipped, which is how thirteen digits fit in twelve digits of bars.
const parity = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'
];

export function modulesFor(digits) {
  const figure = index => Number(digits[index]);
  const pattern = parity[figure(0)];
  let bars = '00000000000' + '101';
  for (let at = 1; at <= 6; at++) {
    bars += pattern[at - 1] === 'L' ? left[figure(at)] : flipped[figure(at)];
  }
  bars += '01010';
  for (let at = 7; at <= 12; at++) bars += right[figure(at)];
  return bars + '101' + '00000000000';
}

