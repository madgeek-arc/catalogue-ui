import { Component, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { APP_ENV } from '../../../../config/app-env.token';
import { Field, FieldType } from '../../../../domain/dynamic-form-model';
import { RadioButtonFieldComponent } from './radio-button-field.component';

const choice = new Field('choice', FieldType.radio);
choice.label.text = 'Choice';
choice.typeInfo.values = [{ id: 'yes', label: 'Yes' }, { id: 'no', label: 'No' }] as typeof choice.typeInfo.values;

@Component({
  imports: [ReactiveFormsModule, RadioButtonFieldComponent],
  template: `
    <form [formGroup]="form">
      <app-radio-button-field [fieldData]="choice" [readonly]="readonly()"></app-radio-button-field>
    </form>
  `
})
class HostComponent {
  readonly = input(false);
  choice = choice;
  form = new UntypedFormGroup({ choice: new UntypedFormControl('yes') });
}

describe('RadioButtonFieldComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: APP_ENV, useValue: { API_ENDPOINT: '/api', WS_ENDPOINT: '/api/websocket', production: false, beta: false } }]
    });
  });

  const render = (setup: (host: HostComponent, fixture: ReturnType<typeof TestBed.createComponent<HostComponent>>) => void = () => {}) => {
    const fixture = TestBed.createComponent(HostComponent);
    setup(fixture.componentInstance, fixture);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent;
  };

  it('offers to clear a selection that can be edited', () => {
    expect(render()).toContain('Clear selection');
  });

  it('does not offer to clear the selection of a read-only field', () => {
    expect(render((_, fixture) => fixture.componentRef.setInput('readonly', true))).not.toContain('Clear selection');
  });

  it('does not offer to clear the selection of a disabled field', () => {
    expect(render(host => host.form.disable())).not.toContain('Clear selection');
  });

  it('marks a read-only field to be shown for reading, and leaves an editable one as it is', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-readonly')).toBeNull();

    fixture.componentRef.setInput('readonly', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.field-readonly')).not.toBeNull();
  });
});
