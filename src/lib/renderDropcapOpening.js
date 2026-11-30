// Style the whole opening word, including soft hyphens and text split by
// italics/search marks. Each text run is wrapped once, never just its first
// letter, and the scripture characters and existing tags stay unchanged.
export default function renderDropcapOpening(html, renderCap) {
  let started = false;
  let ended = false;
  const remainder = (text) => {
    const word = text.match(/^[\p{L}\p{M}\u00AD'’-]*/u)[0];
    if (word.length < text.length) ended = true;
    return (word ? `<span class="kjb-dropcap-rest">${word}</span>` : '') + text.slice(word.length);
  };
  return html.split(/(<[^>]+>)/g).map((part) => {
    if (ended || part.startsWith('<')) return part;
    if (started) return remainder(part);
    const first = part.match(/\p{L}/u);
    if (!first) return part;
    started = true;
    return part.slice(0, first.index) + renderCap(first[0])
      + remainder(part.slice(first.index + first[0].length));
  }).join('');
}