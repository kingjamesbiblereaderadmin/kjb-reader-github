// A discretionary hyphen at a column cut is now at the end of a block, where
// browsers no longer draw it. Paint a measured, copy-safe dash there instead.
export default function markBookHyphen(fragment) {
  const walker = document.createTreeWalker(fragment, NodeFilter.SHOW_TEXT);
  let node, last;
  while ((node = walker.nextNode())) if (node.length) last = node;
  if (!last?.nodeValue.endsWith('\u00ad')) return;
  last.nodeValue = last.nodeValue.slice(0, -1);
  if (!last.length) return;
  const letter = last.splitText(last.length - 1);
  const unit = document.createElement('span');
  unit.className = 'kjb-fb-hyphen-end';
  const dash = document.createElement('span');
  dash.className = 'kjb-fb-break-mark';
  dash.setAttribute('aria-hidden', 'true');
  letter.replaceWith(unit);
  unit.append(letter, dash);
}