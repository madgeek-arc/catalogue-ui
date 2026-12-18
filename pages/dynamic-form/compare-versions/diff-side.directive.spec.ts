import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AnswerDiff, DiffKind } from './answer-diff';
import { DiffSide, DiffSideDirective } from './diff-side.directive';

@Component({
  template: `<div [appDiffSide]="side" [diff]="diff"></div>`,
  imports: [DiffSideDirective]
})
class HostComponent {
  side: DiffSide = 'old';
  diff: AnswerDiff = {
    paths: new Map<string, DiffKind>([
      ['C.a', 'edited'], ['C.b', 'added'], ['C.c', 'removed'], ['C.d', 'contains'], ['C.d.[0].e', 'contains']
    ]),
    changedFields: new Set(), chapterCounts: new Map(), subSectionCounts: new Map(), first: null
  };
  directive = viewChild.required(DiffSideDirective);
}

describe('DiffSideDirective', () => {
  const marker = (side: DiffSide, path: string) => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.side = side;
    fixture.detectChanges();
    return fixture.componentInstance.directive().marker(path);
  };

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
});
