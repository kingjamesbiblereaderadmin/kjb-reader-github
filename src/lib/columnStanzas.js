// Which stanza each column of the two-column Read view has reached. `line` is
// the foot of the pinned heading band. Returns the verse numbers that open the
// two stanzas; `right` is null while the right column's own printed name is
// still on screen at its head, so no name is shown twice.
export default function columnStanzas(container, stanzas, line) {
  const bounds = container.getBoundingClientRect();
  const midX = bounds.left + bounds.width / 2;
  const printed = stanzas.map((stanza) => {
    const el = container.querySelector(`#v${stanza.verse} .kjb-stanza-heading`);
    const rect = el?.getBoundingClientRect();
    return { verse: stanza.verse, rect: rect && rect.height ? rect : null };
  });
  const inRight = (item) => !!item.rect && item.rect.left >= midX - 1;
  const rightHeads = printed.filter(inRight);
  // Reading order runs down the left column, then down the right, so every
  // stanza before the first name printed on the right belongs to the left.
  const firstRight = rightHeads.length ? printed.indexOf(rightHeads[0]) : printed.length;
  const leftHeads = printed.slice(0, firstRight);
  const passed = (items) => items.filter((item) => item.rect && item.rect.bottom <= line);

  const left = passed(leftHeads).pop()?.verse ?? stanzas[0].verse;
  // Until it passes a name of its own, the right column carries on the last
  // stanza of the left, unless it opens directly with a new name.
  const carried = leftHeads[leftHeads.length - 1]?.verse ?? stanzas[0].verse;
  const opensWithName = !!rightHeads.length && rightHeads[0].rect.top - bounds.top < rightHeads[0].rect.height * 2;
  const right = passed(rightHeads).pop()?.verse ?? (opensWithName ? null : carried);
  return { left, right };
}
