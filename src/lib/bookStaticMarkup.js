// Runtime reading marks must never enter a pagination cache or carried page.
const STATE_CLASS = /^(kjb-speaking|kjb-fb-(speaking|tapped|selected|jumped|flush|first-speaking|verse-speaking))$/;
export default function bookStaticMarkup(html) {
  return html.replace(/\sdata-fb-colour="[^"]*"/g, '')
    .replace(/\sdata-kjb-measured-speaking(?:="[^"]*")?/g, '')
    .replace(/\sclass="([^"]*)"/g, (_, names) => {
      const kept = names.split(/\s+/).filter((name) => name && !STATE_CLASS.test(name));
      return kept.length ? ` class="${kept.join(' ')}"` : '';
    });
}