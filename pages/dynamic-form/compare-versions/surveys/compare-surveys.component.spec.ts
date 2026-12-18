import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { APP_ENV } from '../../../../config/app-env.token';
import { Field, FieldType, Model, Section } from '../../../../domain/dynamic-form-model';
import { CompareSurveysComponent } from './compare-surveys.component';

/** UIkit attaches itself to the rendered markup and needs the observers jsdom lacks. */
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function chapter(index: number): Section {
  const required = {topLevel: 0, total: 0};
  const subSections = [0, 1].map(i => {
    const field = new Field(`question${index}-${i}`, FieldType.string);
    field.label.text = field.name;
    return {id: `sub${index}-${i}`, name: `Sub ${index}-${i}`, order: i, subSections: null, fields: [field], required};
  });
  return {id: `chapter${index}`, name: `Chapter ${index}`, order: index, subSections, fields: null, required} as unknown as Section;
}

const payload = (text: string) => ({
  answer: Object.fromEntries([0, 1].map(i => [`Chapter ${i}`, {[`question${i}-0`]: text, [`question${i}-1`]: text}]))
});

describe('CompareSurveysComponent', () => {
  let fixture: ComponentFixture<CompareSurveysComponent>;
  const count = (selector: string) => fixture.nativeElement.querySelectorAll(selector).length;
  const entry = { time: 0, version: 'v' };

  const create = (inputs: object) => {
    const model = new Model();
    model.sections = [0, 1].map(chapter);
    fixture = TestBed.createComponent(CompareSurveysComponent);
    Object.entries({ model, ...inputs }).forEach(([name, value]) => fixture.componentRef.setInput(name, value));
    fixture.autoDetectChanges();
  };

  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', ObserverStub);
    vi.stubGlobal('ResizeObserver', ObserverStub);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: Router, useValue: { url: '/history' } },
        { provide: APP_ENV, useValue: { API_ENDPOINT: '/api', WS_ENDPOINT: '/api/websocket', production: false, beta: false } }
      ]
    });
  });

  it('renders the first subsection at once and leaves no editable input at the end', async () => {
    create({ payloadA: payload('a') });
    expect(count('app-field')).toBe(1);

    await vi.waitFor(() => expect(count('app-field')).toBe(4));
    await vi.waitFor(() => expect(fixture.componentInstance.formA.disabled).toBe(true));
    expect(count('app-field input')).toBeGreaterThan(0);
    expect(count('app-field input:not([disabled])')).toBe(0);
  });

  it('renders both versions and disables both forms', async () => {
    create({ payloadA: payload('a'), payloadB: payload('b'), entryA: entry, entryB: entry });

    await vi.waitFor(() => expect(count('app-field')).toBe(8));
    await vi.waitFor(() => expect(fixture.componentInstance.formB.disabled).toBe(true));
    expect(fixture.componentInstance.formA.getRawValue()).toEqual(payload('a').answer);
    expect(fixture.componentInstance.formB.getRawValue()).toEqual(payload('b').answer);
  });

  it('highlights the changed fields on both sides and counts them on the chapter tabs', async () => {
    const changed = payload('a');
    changed.answer['Chapter 1']['question1-1'] = 'b';
    create({ payloadA: payload('a'), payloadB: changed, entryA: entry, entryB: entry });

    await vi.waitFor(() => expect(count('app-field')).toBe(8));
    expect(count('.diff-old')).toBe(1);
    expect(count('.diff-new')).toBe(1);
    expect(fixture.nativeElement.querySelector('.diff-new .diff-label').textContent).toContain('Edited');
    const chapterBadges = fixture.nativeElement.querySelectorAll('.uk-tab:not(.uk-tab-left) .diff-count');
    expect(Array.from(chapterBadges, (badge: Element) => badge.textContent.trim())).toEqual(['1']);
  });

  it('hides unchanged fields when only changes are shown', async () => {
    const changed = payload('a');
    changed.answer['Chapter 0']['question0-0'] = 'b';
    create({ payloadA: payload('a'), payloadB: changed, entryA: entry, entryB: entry });
    await vi.waitFor(() => expect(count('app-field')).toBe(8));

    fixture.componentInstance.onlyChanges.set(true);
    await fixture.whenStable();
    expect(count('app-field')).toBe(2);
  });

  it('leaves a single version unmarked', async () => {
    create({ payloadA: payload('a') });
    await vi.waitFor(() => expect(count('app-field')).toBe(4));
    expect(count('.diff-old, .diff-new, .diff-count')).toBe(0);
  });

  it('starts from the first subsection again when another version is shown', async () => {
    create({ payloadA: payload('a') });
    await vi.waitFor(() => expect(count('app-field')).toBe(4));

    fixture.componentRef.setInput('payloadA', null);
    fixture.detectChanges();
    fixture.componentRef.setInput('payloadA', payload('b'));
    fixture.detectChanges();
    expect(count('app-field')).toBe(1);

    await vi.waitFor(() => expect(count('app-field')).toBe(4));
    expect(fixture.componentInstance.formA.getRawValue()).toEqual(payload('b').answer);
  });
});
