import { Field, Model, Section } from '../../../domain/dynamic-form-model';

/**
 * How an answer differs between an older and a newer version. `contains` marks a composite whose own value is not
 * compared as a whole but has changes among its sub-fields.
 */
export type DiffKind = 'added' | 'removed' | 'edited' | 'contains';

export interface AnswerDiff {
  /**
   * Changes by control path, written as the form writes it: `chapter.field.[0].subField`. The items of a composite
   * list with changes inside are listed too, as `chapter.field.[0]`.
   */
  readonly paths: ReadonlyMap<string, DiffKind>;
  /** Ids of the top-level fields with any change. */
  readonly changedFields: ReadonlySet<string>;
  /** Number of changed top-level fields, by chapter id. */
  readonly chapterCounts: ReadonlyMap<string, number>;
  /** Number of changed top-level fields, by subsection id. */
  readonly subSectionCounts: ReadonlyMap<string, number>;
  /** Positions of the first chapter with changes and of its first subsection with changes, or null without changes. */
  readonly first: { chapter: number; subSection: number } | null;
}

/**
 * Compares two answers of a survey field by field, following the model. Composite fields are compared sub-field by
 * sub-field and their list items by position. Deprecated and hidden fields, and chapters of another sub-type, are
 * skipped. Missing values, blank text and lists or groups holding only such values all count as empty.
 */
export function diffAnswers(model: Model, subType: string | null, older: object | null, newer: object | null): AnswerDiff {
  const paths = new Map<string, DiffKind>();
  const changedFields = new Set<string>();
  const chapterCounts = new Map<string, number>();
  const subSectionCounts = new Map<string, number>();
  let first: AnswerDiff['first'] = null;

  // A model without chapters keeps all of its answers under the model's name
  const chapters: { key: string; id: string; subSections: Section[]; skip: boolean }[] =
    model.sections?.[0]?.subSections === null
      ? [{ key: model.name, id: model.id, subSections: model.sections, skip: false }]
      : (model.sections ?? []).map(section => ({
        key: section.name,
        id: section.id,
        subSections: section.subSections ?? [],
        skip: !!section.subType && section.subType !== subType
      }));

  chapters.forEach((chapter, chapterIndex) => {
    if (chapter.skip) return;
    let chapterCount = 0;
    chapter.subSections.forEach((subSection, subSectionIndex) => {
      let count = 0;
      for (const field of subSection.fields ?? []) {
        if (!isShown(field)) continue;
        const path = `${chapter.key}.${field.name}`;
        if (compareField(field, path, older?.[chapter.key]?.[field.name], newer?.[chapter.key]?.[field.name], paths)) {
          changedFields.add(field.id);
          count++;
        }
      }
      if (count > 0) {
        subSectionCounts.set(subSection.id, count);
        first ??= { chapter: chapterIndex, subSection: subSectionIndex };
        chapterCount += count;
      }
    });
    if (chapterCount > 0) {
      chapterCounts.set(chapter.id, chapterCount);
    }
  });

  return { paths, changedFields, chapterCounts, subSectionCounts, first };
}

/** Records the changes of one field under `path`. Returns whether there are any. */
function compareField(field: Field, path: string, older: unknown, newer: unknown, paths: Map<string, DiffKind>): boolean {
  const subFields = (field.subFields ?? []).filter(isShown);
  const isGroup = (field.typeInfo.type === 'composite' || field.typeInfo.type === 'chooseOne') && subFields.length > 0;

  if (!isGroup) {
    const kind = compareValues(field, older, newer);
    if (kind) paths.set(path, kind);
    return kind !== null;
  }

  let changed = false;
  if (field.typeInfo.multiplicity) {
    const olderItems = asArray(older);
    const newerItems = asArray(newer);
    for (let i = 0; i < Math.max(olderItems.length, newerItems.length); i++) {
      if (compareGroup(subFields, `${path}.[${i}]`, olderItems[i], newerItems[i], paths)) {
        paths.set(`${path}.[${i}]`, 'contains');
        changed = true;
      }
    }
  } else {
    changed = compareGroup(subFields, path, older, newer, paths);
  }
  if (changed) paths.set(path, 'contains');
  return changed;
}

function compareGroup(subFields: Field[], path: string, older: unknown, newer: unknown, paths: Map<string, DiffKind>): boolean {
  let changed = false;
  for (const subField of subFields) {
    changed = compareField(subField, `${path}.${subField.name}`, older?.[subField.name], newer?.[subField.name], paths) || changed;
  }
  return changed;
}

function compareValues(field: Field, older: unknown, newer: unknown): DiffKind | null {
  const a = normalise(older, field.typeInfo.type === 'richText');
  const b = normalise(newer, field.typeInfo.type === 'richText');
  if (a === null && b === null) return null;
  if (a === null) return 'added';
  if (b === null) return 'removed';
  return JSON.stringify(a) === JSON.stringify(b) ? null : 'edited';
}

/**
 * The comparable form of a value: null when empty, text for scalars (so that 5 and "5" are equal), lists without
 * their empty items and objects without their empty members, with sorted keys.
 */
function normalise(value: unknown, html: boolean): unknown {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) {
    const items = value.map(item => normalise(item, html)).filter(item => item !== null);
    return items.length > 0 ? items : null;
  }
  if (typeof value === 'object') {
    const entries = Object.keys(value).sort()
      .map(key => [key, normalise(value[key], html)] as const)
      .filter(([, member]) => member !== null);
    return entries.length > 0 ? Object.fromEntries(entries) : null;
  }
  const text = String(value);
  return isBlank(text, html) ? null : text;
}

function isBlank(text: string, html: boolean): boolean {
  if (html && /<(img|iframe|video)\b/i.test(text)) return false;
  const visible = html ? text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ') : text;
  return visible.trim() === '';
}

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === null || value === undefined ? [] : [value];
}

function isShown(field: Field): boolean {
  return !field.deprecated && field.form?.display?.visible !== false;
}
