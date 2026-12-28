import { MAX_BYTES, parseRecipe, shotSetup, validate, resolve, type Recipe } from './recipe.ts';
import { arrange, degrees, type Plan, type Shot } from './shots.ts';

export const LINEUP = 'hapa-nobody/lineup@1';
export const LINEUP_FILE = 'lineup.nobody.json';
export const MAX_DOCUMENT = MAX_BYTES * 6;
export interface Lineup {
  schema: typeof LINEUP;
  members: Recipe[];
  turns: boolean;
  ownAges: boolean;
}

/** Retain order and IDs, including intentional A/B comparisons of revisions.
 * The first recipe supplies all camera, material and lighting settings. */
export function lineup(members: Recipe[], turns = false, ownAges = false): Lineup {
  if (!Array.isArray(members) || members.length < 2 || members.length > 5)
    throw Error('Choose one to four saved faces to add to the current one.');
  if (typeof turns !== 'boolean' || typeof ownAges !== 'boolean') throw Error('Invalid comparison controls.');
  return { schema: LINEUP, members: members.map(validate), turns, ownAges };
}

export function parseDocument(text: string): Recipe | Lineup {
  if (text.length > MAX_DOCUMENT || new TextEncoder().encode(text).length > MAX_DOCUMENT)
    throw Error('This file exceeds the document limit.');
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== 'object' || !('schema' in data) || data.schema !== LINEUP) return parseRecipe(text);
  if (!('members' in data && 'turns' in data && 'ownAges' in data) || Object.keys(data).length !== 4)
    throw Error('Invalid lineup file.');
  const group = data as Lineup;
  return lineup(group.members, group.turns, group.ownAges);
}

export function lineupSetup(group: Lineup) {
  const setup = shotSetup(group.members[0]);
  setup.sheet.layout = 'turn';
  if (!group.turns) setup.sheet.angles = [setup.view.yaw];
  return setup;
}
export function planLineup(group: Lineup): Plan {
  const { members } = lineup(group.members, group.turns, group.ownAges);
  const { view, sheet } = lineupSetup(group);
  const columns = sheet.angles.length;
  const shots: Shot[] = [];
  members.forEach((r, i) => {
    const person = resolve(r);
    const age = group.ownAges ? r.view.age : view.age;
    for (const yaw of sheet.angles) {
      const label = '0' + (i + 1) + ' / Age ' + age + (columns > 1 ? ' / ' + degrees(yaw) : '');
      shots.push({ member: i + 1, person, title: label, view: { ...view, age, yaw } });
    }
  });
  return arrange('lineup', shots, columns === 1 ? members.length : columns, sheet);
}
