import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AnswerDiff, DiffKind } from './answer-diff';
import { DiffSide, DiffSideDirective } from './diff-side.directive';

@Component({
  template: `<div [appDiffSide]="side" [diff]="diff" [onlyChanges]="onlyChanges"></div>`,
  imports: [DiffSideDirective]
})
class HostComponent {
  side: DiffSide = 'old';
  onlyChanges = false;
  diff: AnswerDiff = {
    paths: new Map<string, DiffKind>([
      ['C.a', 'edited'], ['C.b', 'added'], ['C.c', 'removed'], ['C.d', 'contains'], ['C.d.[0].e', 'contains']
    ]),
    texts: new Map([['C.a', {
      older: [{ text: 'old', changed: true }, { text: ' text', changed: false }],
      newer: [{ text: 'new', changed: true }, { text: ' text', changed: false }]
    }]]),
    changedFields: new Set(), chapterCounts: new Map(), subSectionCounts: new Map(), first: null
  };
  directive = viewChild.required(DiffSideDirective);
}

describe('DiffSideDirective', () => {
  const directive = (setup: Partial<HostComponent>) => {
    const fixture = TestBed.createComponent(HostComponent);
    Object.assign(fixture.componentInstance, setup);
    fixture.detectChanges();
    return fixture.componentInstance.directive();
  };
  const marker = (side: DiffSide, path: string) => directive({ side }).marker(path);

  it('colours an edited value on both sides', () => {
    expect(marker('old', 'C.a')).toEqual({ kind: 'edited', cssClass: 'diff-old', label: 'Edited' });
    expect(marker('new', 'C.a')).toEqual({ kind: 'edited', cssClass: 'diff-new', label: 'Edited' });
  });

  it('marks an added value on the new side only and a removed one on the old side only', () => {
    expect(marker('old', 'C.b')).toBeNull();
    expect(marker('new', 'C.b')?.cssClass).toBe('diff-new');
    expect(marker('old', 'C.c')?.cssClass).toBe('diff-old');
    expect(marker('new', 'C.c')).toBeNull();
  });

  it('labels only the outermost composite with changes inside', () => {
    expect(marker('old', 'C.d')?.label).toBe('Changes inside');
    expect(marker('old', 'C.d.[0].e')).toEqual({ kind: 'contains', cssClass: 'diff-contains', label: null });
  });

  it('leaves unchanged and unknown paths unmarked', () => {
    expect(marker('new', 'C.z')).toBeNull();
    expect(marker('new', undefined)).toBeNull();
  });

  it('hides the unchanged controls only when only changes are shown', () => {
    expect(directive({}).isHidden('C.z')).toBe(false);
    const filtered = directive({ onlyChanges: true });
    expect(filtered.isHidden('C.z')).toBe(true);
    expect(filtered.isHidden('C.b')).toBe(false);
    expect(filtered.isHidden('C.d.[0].e')).toBe(false);
  });

  it('gives each side its own words of an edited text', () => {
    expect(directive({ side: 'old' }).textSegments('C.a')[0].text).toBe('old');
    expect(directive({ side: 'new' }).textSegments('C.a')[0].text).toBe('new');
    expect(directive({ side: 'new' }).textSegments('C.b')).toBeNull();
  });
});
