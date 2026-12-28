import { validate, type Recipe } from '../identity/recipe.ts';

// Bound the session history. No browser storage or source pixels are needed.
export class History {
  private past: Recipe[] = [];
  private future: Recipe[] = [];
  private current: Recipe;
  private group: string | undefined;

  constructor(recipe: Recipe) {
    this.current = validate(recipe);
  }
  get value() { return this.current; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  apply(recipe: Recipe, group?: string) {
    const clean = validate(recipe);
    if (JSON.stringify(this.current) !== JSON.stringify(clean)) {
      if (!group || group !== this.group) {
        this.past.push(this.current);
        if (this.past.length > 60) this.past.shift();
      }
      this.future.length = 0;
      this.current = clean;
      this.group = group;
    }
    if (!group) this.group = undefined;
  }
  undo() {
    this.group = undefined;
    const previous = this.past.pop();
    if (previous) { this.future.push(this.current); this.current = previous; }
  }
  redo() {
    this.group = undefined;
    const next = this.future.pop();
    if (next) { this.past.push(this.current); this.current = next; }
  }
}
