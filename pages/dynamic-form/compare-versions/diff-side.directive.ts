import { Directive, InjectionToken, input } from '@angular/core';
import { AnswerDiff, DiffKind, TextSegment } from './answer-diff';

export type DiffSide = 'old' | 'new';

export interface DiffMarker {
  kind: DiffKind;
  /** CSS class for the field: `diff-old`, `diff-new` or `diff-contains`. */
  cssClass: string;
  /** Text naming the change; null for a composite nested in another, whose outer composite is labelled already. */
  label: string | null;
}

const LABELS: Record<DiffKind, string> = {
  added: 'Added',
  removed: 'Removed',
  edited: 'Edited',
  contains: 'Changes inside'
};

/** The side of a comparison the current field is rendered in, if any. */
export const DIFF_SIDE = new InjectionToken<DiffSideDirective>('DIFF_SIDE');

/**
 * Marks the fields rendered inside it as one side of a comparison, so that each field can show how it differs from
 * the other side. Fields find it through {@link DIFF_SIDE}.
 */
@Directive({
  selector: '[appDiffSide]',
  providers: [{ provide: DIFF_SIDE, useExisting: DiffSideDirective }],
  host: { class: 'diff-side' }
})
export class DiffSideDirective {
  readonly side = input.required<DiffSide>({ alias: 'appDiffSide' });
  readonly diff = input<AnswerDiff | null>(null);
  /** Whether descriptions and suggestions are left out, as they are the same on both sides. */
  readonly compact = input(false);
  /** Whether fields without changes are hidden, down to the sub-fields and list items of composites. */
  readonly onlyChanges = input(false);

  /** The words of the edited text at `path` as this side shows them, with its changed words marked, or null. */
  textSegments(path: string | undefined): TextSegment[] | null {
    const text = path ? this.diff()?.texts.get(path) : undefined;
    if (!text) return null;
    return this.side() === 'old' ? text.older : text.newer;
  }

  /** Whether the control at `path` is left out because only changes are shown and it has none on either side. */
  isHidden(path: string | undefined): boolean {
    return this.onlyChanges() && !!this.diff() && !(path && this.diff().paths.has(path));
  }

  /**
   * The marker for the control at `path` on this side, or null when it is unchanged or holds nothing to show here:
   * an added value is marked on the new side only and a removed one on the old side only.
   */
  marker(path: string | undefined): DiffMarker | null {
    const kind = path ? this.diff()?.paths.get(path) : undefined;
    if (!kind) return null;
    const side = this.side();
    if ((kind === 'added' && side === 'old') || (kind === 'removed' && side === 'new')) return null;
    const cssClass = kind === 'contains' ? 'diff-contains' : side === 'old' ? 'diff-old' : 'diff-new';
    const nested = kind === 'contains' && path.split('.').length > 2;
    return { kind, cssClass, label: nested ? null : LABELS[kind] };
  }
}
