import notice from '../NOTICE.md?raw';
import license from '../LICENSE?raw';
import thirdParty from '../THIRD_PARTY_NOTICES.md?raw';
import { portableCredits } from './credit-text.ts';

export function creditedFiles() {
  const credits = new Blob([portableCredits(notice,license,thirdParty)],{type:'text/markdown'});
  return new Map<string,Blob>([['credits.md',credits]]);
}

// The two viewers share one local citation list. External links are only opened on request.
export function appendCredits(parent: HTMLElement) {
  const section = document.createElement('section');
  section.className = 'provenance';
  const link = (label: string, url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.textContent = label;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  };
  const git = 'https://github.com/EddizEge';
  const lab = 'https://lab.edizegemercan.com';
  const p = (...parts: (string | Node)[]) => {
    const line = document.createElement('p');
    line.append(...parts);
    section.append(line);
  };
  p(link('Ediz Ege Mercan', git), ' directed ', link('Nobody', git + '/nobody'),
    '. His original simulation, fitted face and behavior engine are the foundation of this studio.');
  p(link('Meet him', lab + '/play/nobody/'), '  ·  ', link('Watch the film', lab + '/posts/nobody/#film'),
    '  ·  ', link('Read the article', lab + '/posts/nobody/'));
  p('Mercan credits Claude Opus 5.6 in Claude Code for the original code and measurement scripts. ',
    'Gemini generated the portraits of one fictional person at ages 8, 24, 58 and 90. Only the measurements are included.');
  p('The ', link('original credits', git + '/nobody#credits'), ' include Paul Ekman and Wallace Friesen’s Facial Action Coding System.');
  const details = document.createElement('details'), summary = document.createElement('summary');
  summary.textContent = 'All research and code credits';
  details.append(summary);
  const list = document.createElement('ul');
  for (const line of notice.split('\n## Credits\n')[1].split('\n')) {
    if (!line.startsWith('- ')) continue;
    const li = document.createElement('li');
    li.textContent = line.slice(2).replace(/[*`]/g, '');
    list.append(li);
  }
  details.append(list);
  section.append(details);
  parent.append(section);
}
