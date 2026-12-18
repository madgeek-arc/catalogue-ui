import {Component, Input, OnChanges, SimpleChanges, ChangeDetectionStrategy} from "@angular/core";
import { UntypedFormGroup, FormsModule, ReactiveFormsModule } from "@angular/forms";
import {Section} from "../../../../domain/dynamic-form-model";
import { NgStyle, NgClass, DatePipe } from "@angular/common";
import { DynamicFormFieldsComponent } from "../../fields/dynamic-form-fields.component";
import { AnswerDiff } from "../answer-diff";
import { DiffSideDirective } from "../diff-side.directive";

@Component({
    selector: 'app-chapter-compare',
    templateUrl: 'compare-chapter.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgStyle, NgClass, FormsModule, ReactiveFormsModule, DynamicFormFieldsComponent, DatePipe, DiffSideDirective]
})

export class CompareChapterComponent implements OnChanges {

  @Input() formA: UntypedFormGroup = null;
  @Input() formB: UntypedFormGroup = null;
  @Input() entryA: any = null;
  @Input() entryB: any = null;
  @Input() tabsHeader: string;
  @Input() chapter: Section = null;
  @Input() fields: Section[] = null;
  @Input() vocabularies: Map<string, object[]> = null;
  @Input() subVocabularies: Map<string, object[]> = null;
  @Input() chapterIndex: number = 0;
  @Input() sectionsCount: number = 1;
  /** How many subsections to render. The others show a loader. */
  @Input() renderedSubSections: number = Infinity;
  /** Differences between the two versions, when two are compared. */
  @Input() diff: AnswerDiff | null = null;
  /** Whether unchanged fields are hidden. */
  @Input() onlyChanges = false;
  /** Whether descriptions are left out. */
  @Input() compact = false;
  /** The subsection to open first. */
  @Input() initialTab = 0;

  protected String = String;

  ready = false;

  tabIndex= 0;

  ngOnChanges(changes: SimpleChanges) {
    if (changes['initialTab']) {
      this.tabIndex = this.initialTab;
    }
    if (this.fields) {
      this.ready = true
    }
  }


  /** Whether the field is shown with the current filter. */
  isShown(fieldId: string): boolean {
    return !this.onlyChanges || !this.diff || this.diff.changedFields.has(fieldId);
  }

  /** tab prev next buttons **/
  setTabIndex(i: number) {
    this.tabIndex = i;
  }

  goToTab(i: number) {
    if (i === -1 || i === this.fields?.length) {
      return;
    }
    this.tabIndex = i;
    let element: HTMLElement = document.getElementById(this.chapter.id + '-tab' + i) as HTMLElement
    element.click();
    // console.log(element)
  }
}
