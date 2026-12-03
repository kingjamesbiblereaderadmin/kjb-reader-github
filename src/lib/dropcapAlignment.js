// Calibrate the actual rendered face and letter, not a fixed font-size or a
// different view's font stack. Values are in the surrounding text's em units.
export function calculateDropcapAlignment({ firstBaseline, secondBaseline, firstAscent, capAscent, capDescent, capHalf, boxHeight }) {
  const values = [firstBaseline, secondBaseline, firstAscent, capAscent, capDescent, capHalf, boxHeight];
  if (!values.every(Number.isFinite) || secondBaseline <= firstBaseline || capAscent <= 0 || capDescent < 0 || boxHeight <= 0) return null;
  const size = (secondBaseline - firstBaseline + firstAscent) / (capAscent + capDescent);
  const baseline = secondBaseline - size * capDescent;
  return { size, leading: boxHeight / size, offset: (baseline - boxHeight / 2 - size * capHalf) / size, height: boxHeight };
}

const cache = new Map();
let canvas;
const font = (style) => `${style.fontStyle} ${style.fontWeight} 100px ${style.fontFamily}`;
const marker = () => {
  const element = document.createElement('span');
  element.style.cssText = 'display:inline-block;width:0;height:0;font-size:0;line-height:0;vertical-align:baseline;margin:0;padding:0;border:0;position:static;';
  return element;
};
const setFont = (element, style, scale = 1) => {
  element.style.font = font(style);
  element.style.fontSize = `${100 * scale}px`;
};

function measure(text, rest, letter) {
  const body = getComputedStyle(text), opening = getComputedStyle(rest), capStyle = getComputedStyle(letter);
  const em = parseFloat(body.fontSize);
  const lineHeight = parseFloat(body.lineHeight) / em;
  const scale = parseFloat(opening.fontSize) / em;
  const openingHeight = parseFloat(opening.lineHeight) / em;
  const character = letter.textContent.trim();
  const key = [font(body), lineHeight, font(opening), scale, openingHeight, font(capStyle), character].join('|');
  if (cache.has(key)) return cache.get(key);
  canvas ||= document.createElement('canvas').getContext('2d');
  if (!canvas || !Number.isFinite(lineHeight) || !Number.isFinite(openingHeight)) return null;
  const host = document.createElement('div');
  host.className = 'notranslate'; host.setAttribute('translate', 'no'); host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:absolute;left:-99999px;top:0;width:10000px;visibility:hidden;pointer-events:none;margin:0;padding:0;border:0;text-indent:0;';
  setFont(host, body);
  const lines = document.createElement('div');
  lines.style.lineHeight = `${lineHeight * 100}px`;
  const first = document.createElement('span');
  setFont(first, opening, scale); first.style.lineHeight = `${openingHeight * 100}px`; first.textContent = 'H';
  const one = marker(), two = marker(), capBaseline = marker();
  lines.append(first, document.createTextNode('H'), one, document.createElement('br'), document.createTextNode('H'), two);
  const cap = document.createElement('span');
  setFont(cap, capStyle);
  Object.assign(cap.style, { display: 'inline-block', lineHeight: '100px', verticalAlign: 'top' });
  cap.append(document.createTextNode(character), capBaseline); host.append(lines, cap);
  document.body.appendChild(host);
  let result;
  try {
    const top = lines.getBoundingClientRect().top;
    canvas.font = font(opening);
    const firstAscent = canvas.measureText('H').actualBoundingBoxAscent / 100 * scale;
    canvas.font = font(capStyle);
    const ink = canvas.measureText(character);
    result = calculateDropcapAlignment({
      firstBaseline: (one.getBoundingClientRect().top - top) / 100,
      secondBaseline: (two.getBoundingClientRect().top - top) / 100,
      firstAscent, capAscent: ink.actualBoundingBoxAscent / 100, capDescent: Math.max(0, ink.actualBoundingBoxDescent / 100),
      capHalf: (capBaseline.getBoundingClientRect().top - cap.getBoundingClientRect().top) / 100 - 0.5,
      boxHeight: lines.getBoundingClientRect().height / 100 - 0.03,
    });
  } finally { host.remove(); }
  if (cache.size >= 64) cache.clear();
  if (result) cache.set(key, result);
  return result;
}

export default function alignDropcaps(root) {
  if (!root) return;
  for (const group of root.querySelectorAll('.kjb-dropcap-group, .kjb-fb-dropcap-group')) {
    if (group.closest('.cursive-em-style')) continue;
    const letter = group.querySelector('.kjb-dropcap-letter, .kjb-fb-dropcap');
    const text = group.closest('.kjb-verse-text');
    if (!letter || !text) continue;
    const result = measure(text, text.querySelector('.kjb-dropcap-rest') || text, letter);
    if (!result) continue;
    group.style.setProperty('--kjb-dc-f', `${result.size.toFixed(6)}em`);
    group.style.setProperty('--kjb-dc-lh', result.leading.toFixed(6));
    group.style.setProperty('--kjb-dc-dy', `${result.offset.toFixed(6)}em`);
    group.style.setProperty('--kjb-dc-height', `${result.height.toFixed(6)}em`);
    group.style.setProperty('--kjb-dc-margin-top', '0em');
  }
}

// A font's name stays the same when its downloaded face replaces a fallback.
if (typeof document !== 'undefined') document.fonts?.addEventListener?.('loadingdone', () => cache.clear());