import { Field, FieldType, Model, Section } from '../../../domain/dynamic-form-model';
import { diffAnswers } from './answer-diff';

function field(name: string, type: FieldType = FieldType.string, options: { multiple?: boolean; subFields?: Field[] } = {}): Field {
  const result = new Field(name, type) as Field;
  result.typeInfo.multiplicity = options.multiple ?? false;
  result.subFields = options.subFields ?? [];
  return result;
}

function section(id: string, fields: Field[]): Section {
  return { id, name: id, order: 0, subType: null, subSections: null, fields } as unknown as Section;
}

function chapter(id: string, subSections: Section[], subType: string | null = null): Section {
  return { id, name: id, order: 0, subType, subSections, fields: null } as unknown as Section;
}

function model(...chapters: Section[]): Model {
  const result = new Model();
  result.id = 'model';
  result.name = 'model';
  result.sections = chapters;
  return result;
}

describe('diffAnswers', () => {
  const simple = () => model(chapter('C', [section('S1', [field('a'), field('b')]), section('S2', [field('c')])]));

  it('finds no differences between equal answers', () => {
    const answer = { C: { a: 'x', b: 'y', c: 'z' } };
    const diff = diffAnswers(simple(), null, answer, structuredClone(answer));
    expect(diff.paths.size).toBe(0);
    expect(diff.first).toBeNull();
  });

  it('classifies added, removed and edited values', () => {
    const diff = diffAnswers(simple(), null, { C: { a: 'x', b: 'y' } }, { C: { a: 'x2', c: 'z' } });
    expect(diff.paths).toEqual(new Map([['C.a', 'edited'], ['C.b', 'removed'], ['C.c', 'added']]));
  });

  it('counts changed fields by chapter and subsection and points to the first change', () => {
    const diff = diffAnswers(simple(), null, { C: { c: 'z' } }, { C: { c: 'w' } });
    expect(diff.chapterCounts).toEqual(new Map([['C', 1]]));
    expect(diff.subSectionCounts).toEqual(new Map([['S2', 1]]));
    expect(diff.changedFields).toEqual(new Set(['c']));
    expect(diff.first).toEqual({ chapter: 0, subSection: 1 });
  });

  it('treats missing, null, blank and empty lists alike', () => {
    const m = model(chapter('C', [section('S', [field('a'), field('b', FieldType.string, { multiple: true }), field('c')])]));
    const diff = diffAnswers(m, null, { C: { a: null, b: [] } }, { C: { a: '  ', b: [null, ''], c: undefined } });
    expect(diff.paths.size).toBe(0);
  });

  it('compares numbers and their text alike', () => {
    const m = model(chapter('C', [section('S', [field('n', FieldType.number)])]));
    expect(diffAnswers(m, null, { C: { n: 5 } }, { C: { n: '5' } }).paths.size).toBe(0);
  });

  it('treats rich text without visible content as empty', () => {
    const m = model(chapter('C', [section('S', [field('r', FieldType.richText)])]));
    expect(diffAnswers(m, null, { C: { r: '<p>&nbsp;</p>' } }, { C: {} }).paths.size).toBe(0);
    expect(diffAnswers(m, null, { C: {} }, { C: { r: '<p><img src="x"></p>' } }).paths.get('C.r')).toBe('added');
  });

  it('compares a multi-value field as a whole', () => {
    const m = model(chapter('C', [section('S', [field('list', FieldType.string, { multiple: true })])]));
    const diff = diffAnswers(m, null, { C: { list: ['a', 'b'] } }, { C: { list: ['a', 'c'] } });
    expect(diff.paths).toEqual(new Map([['C.list', 'edited']]));
  });

  it('marks the changed sub-fields of a composite and the composite itself', () => {
    const composite = field('org', FieldType.composite, { subFields: [field('name'), field('url')] });
    const m = model(chapter('C', [section('S', [composite])]));
    const diff = diffAnswers(m, null, { C: { org: { name: 'A', url: 'u' } } }, { C: { org: { name: 'B', url: 'u' } } });
    expect(diff.paths).toEqual(new Map([['C.org.name', 'edited'], ['C.org', 'contains']]));
    expect(diff.changedFields).toEqual(new Set(['org']));
  });

  it('compares the items of a composite list by position', () => {
    const composite = field('people', FieldType.composite, { multiple: true, subFields: [field('name'), field('role')] });
    const m = model(chapter('C', [section('S', [composite])]));
    const diff = diffAnswers(m, null,
      { C: { people: [{ name: 'A', role: 'r' }, { name: 'B', role: 'r' }] } },
      { C: { people: [{ name: 'A', role: 's' }, { name: 'B', role: 'r' }, { name: 'C', role: null }] } });
    expect(diff.paths).toEqual(new Map([
      ['C.people.[0].role', 'edited'],
      ['C.people.[0]', 'contains'],
      ['C.people.[2].name', 'added'],
      ['C.people.[2]', 'contains'],
      ['C.people', 'contains']
    ]));
  });

  it('marks every filled sub-field of a removed composite item', () => {
    const composite = field('people', FieldType.composite, { multiple: true, subFields: [field('name'), field('role')] });
    const m = model(chapter('C', [section('S', [composite])]));
    const diff = diffAnswers(m, null, { C: { people: [{ name: 'A', role: 'r' }] } }, { C: { people: [] } });
    expect(diff.paths).toEqual(new Map([
      ['C.people.[0].name', 'removed'],
      ['C.people.[0].role', 'removed'],
      ['C.people.[0]', 'contains'],
      ['C.people', 'contains']
    ]));
  });

  it('skips deprecated and hidden fields', () => {
    const deprecated = field('a');
    deprecated.deprecated = true;
    const hidden = field('b');
    hidden.form.display.visible = false;
    const m = model(chapter('C', [section('S', [deprecated, hidden])]));
    expect(diffAnswers(m, null, { C: { a: 'x', b: 'y' } }, { C: {} }).paths.size).toBe(0);
  });

  it('skips chapters of another sub-type', () => {
    const m = model(chapter('C1', [section('S1', [field('a')])], 'other'), chapter('C2', [section('S2', [field('b')])]));
    const diff = diffAnswers(m, 'mine', { C1: { a: 'x' }, C2: { b: 'x' } }, { C1: { a: 'y' }, C2: { b: 'y' } });
    expect(diff.paths).toEqual(new Map([['C2.b', 'edited']]));
    expect(diff.first).toEqual({ chapter: 1, subSection: 0 });
  });

  it('reads the answers of a model without chapters under the model name', () => {
    const m = model(section('S', [field('a')]));
    const diff = diffAnswers(m, null, { model: { a: 'x' } }, { model: { a: 'y' } });
    expect(diff.paths).toEqual(new Map([['model.a', 'edited']]));
  });

  it('splits an edited text into the words each side changed', () => {
    const m = model(chapter('C', [section('S', [field('t', FieldType.largeText)])]));
    const text = diffAnswers(m, null, { C: { t: 'The old answer' } }, { C: { t: 'The new answer, longer' } }).texts.get('C.t');
    const marked = (segments: { text: string; changed: boolean }[]) =>
      segments.filter(segment => segment.changed).map(segment => segment.text.trim()).join('|');
    expect(marked(text.older)).toBe('old');
    expect(marked(text.newer)).toBe('new|, longer');
  });

  it('keeps the exact text of each side, whitespace included', () => {
    const m = model(chapter('C', [section('S', [field('t', FieldType.largeText)])]));
    const older = 'First line\n\nsecond  line';
    const newer = 'First line\nsecond line!';
    const text = diffAnswers(m, null, { C: { t: older } }, { C: { t: newer } }).texts.get('C.t');
    expect(text.older.map(segment => segment.text).join('')).toBe(older);
    expect(text.newer.map(segment => segment.text).join('')).toBe(newer);
  });

  it('compares the visible text of rich text', () => {
    const m = model(chapter('C', [section('S', [field('r', FieldType.richText)])]));
    const diff = diffAnswers(m, null, { C: { r: '<p>One &amp; two</p>' } }, { C: { r: '<p>One &amp; <b>three</b></p>' } });
    const text = diff.texts.get('C.r');
    expect(text.older.map(segment => segment.text).join('')).toBe('One & two');
    expect(text.newer.filter(segment => segment.changed).map(segment => segment.text)).toEqual(['three']);
  });

  it('leaves a formatting-only change of rich text to the field', () => {
    const m = model(chapter('C', [section('S', [field('r', FieldType.richText)])]));
    const diff = diffAnswers(m, null, { C: { r: '<p>Same words</p>' } }, { C: { r: '<p><b>Same</b> words</p>' } });
    expect(diff.paths.get('C.r')).toBe('edited');
    expect(diff.texts.has('C.r')).toBe(false);
  });

  it('splits only single texts, not lists, numbers or choices', () => {
    const m = model(chapter('C', [section('S', [
      field('list', FieldType.string, { multiple: true }), field('n', FieldType.number), field('choice', FieldType.radio)
    ])]));
    const diff = diffAnswers(m, null, { C: { list: ['a'], n: 1, choice: 'yes' } }, { C: { list: ['b'], n: 2, choice: 'no' } });
    expect(diff.paths.size).toBe(3);
    expect(diff.texts.size).toBe(0);
  });
});
