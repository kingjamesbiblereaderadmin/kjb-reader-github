import bookFragmentWords from '@/lib/tts/bookFragmentWords';

// A verse may span columns, including a hyphenated word across their boundary.
// Include every tail and retain the recording's original whole-word indices.
export default function bookFlowWords(flow, selector) {
  const belongs = (element) => !element.closest('[data-fb-next], [data-fb-previous]');
  const heads = [...(flow?.querySelectorAll(selector) || [])].filter(belongs);
  const verses = new Set(heads.map((element) => element.getAttribute('data-fbv') ?? element.getAttribute('data-fbv-tail')).filter(Boolean));
  const elements = verses.size
    ? [...flow.querySelectorAll(`${selector}, [data-fbv-tail]`)].filter((element) => belongs(element)
      && (element.matches(selector) || verses.has(element.getAttribute('data-fbv-tail'))))
    : heads;
  return { words: bookFragmentWords(elements), elements };
}