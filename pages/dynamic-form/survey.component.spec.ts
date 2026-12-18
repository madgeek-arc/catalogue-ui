import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { APP_ENV } from '../../config/app-env.token';
import { Field, FieldType, Model, Section } from '../../domain/dynamic-form-model';
import { SurveyComponent } from './survey.component';

function textField(name: string): Field {
  const field = new Field(name, FieldType.string);
  field.label.text = name;
  return field;
}

/** A chapter with two subsections. The field of the second only applies when the one of the first is 'Yes'. */
function chapter(index: number): Section {
  const dependent = textField(`details${index}`);
  dependent.form.dependsOn = {name: `question${index}`, value: ['Yes']} as any;
  const required = {topLevel: 0, total: 0};
  const subSections = [textField(`question${index}`), dependent].map((field, i) =>
    ({id: `sub${index}-${i}`, name: `Sub ${index}-${i}`, order: i, subSections: null, fields: [field], required}));
  return {id: `chapter${index}`, name: `Chapter ${index}`, order: index, subSections, fields: null, required} as unknown as Section;
}

/** UIkit attaches itself to the rendered markup and needs the observers jsdom lacks. */
class ObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe('SurveyComponent', () => {
  let fixture: ComponentFixture<SurveyComponent>;
  let url: string;
  const chapters = () => fixture.nativeElement.querySelectorAll('app-chapter').length;
  const fields = () => fixture.nativeElement.querySelectorAll('app-field').length;
  const subSectionItems = () => fixture.nativeElement.querySelectorAll('[id^=side-tab-] > li').length;
  const items = () => fixture.nativeElement.querySelectorAll(`#${fixture.componentInstance.topTabsId} > li`).length;

  const create = (validated = false) => {
    const model = new Model();
    model.sections = [0, 1, 2].map(chapter);
    const answer = Object.fromEntries([0, 1, 2].map(i =>
      [`Chapter ${i}`, {[`question${i}`]: i === 2 ? 'No' : 'Yes', [`details${i}`]: 'text'}]));
    fixture = TestBed.createComponent(SurveyComponent);
    fixture.componentRef.setInput('payload', {answer, validated});
    fixture.componentRef.setInput('model', model);
    fixture.autoDetectChanges();
  };

  const renderAll = () => vi.waitFor(() => expect(fixture.componentInstance.fullyRendered()).toBe(true));

  beforeEach(() => {
    url = '/answer';
    vi.stubGlobal('IntersectionObserver', ObserverStub);
    vi.stubGlobal('ResizeObserver', ObserverStub);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        {provide: Router, useValue: {get url() { return url; }}},
        {provide: APP_ENV, useValue: {API_ENDPOINT: '/api', WS_ENDPOINT: '/api/websocket', production: false, beta: false}}
      ]
    });
  });

  it('renders the first subsection at once and the others afterwards, keeping a tab for each', async () => {
    create();
    expect(chapters()).toBe(1);
    expect(fields()).toBe(1);
    expect(subSectionItems()).toBe(2);
    expect(items()).toBe(3);

    await renderAll();
    expect(chapters()).toBe(3);
    expect(fields()).toBe(6);
    expect(subSectionItems()).toBe(6);
    expect(items()).toBe(3);
  });

  it('does not submit until the chapters that were never opened have settled the form', async () => {
    create();
    const submitted = vi.fn();
    fixture.componentInstance.submitForm.subscribe(form => submitted(form.value));

    fixture.componentInstance.parentSubmit();
    expect(submitted).not.toHaveBeenCalled();

    await renderAll();
    fixture.componentInstance.parentSubmit();
    expect(submitted).toHaveBeenCalledWith({
      'Chapter 0': {question0: 'Yes', details0: 'text'},
      'Chapter 1': {question1: 'Yes', details1: 'text'},
      'Chapter 2': {question2: 'No'}
    });
  });

  it('leaves no editable input in a read-only view', async () => {
    url = '/answer/view';
    create();
    await renderAll();

    expect(fixture.nativeElement.querySelectorAll('app-chapter input').length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelectorAll('app-chapter input:not([disabled])').length).toBe(0);
  });

  it('leaves no editable input in a validated answer, nor sends edits from it', async () => {
    create(true);
    await renderAll();

    expect(fixture.componentInstance.editMode).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('app-chapter input').length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelectorAll('app-chapter input:not([disabled])').length).toBe(0);
  });

  it('stops rendering when destroyed', async () => {
    create();
    const rendered = vi.fn();
    fixture.componentInstance.rendered.subscribe(rendered);
    fixture.destroy();

    await new Promise(resolve => setTimeout(resolve, 50));
    expect(rendered).not.toHaveBeenCalled();
  });
});
