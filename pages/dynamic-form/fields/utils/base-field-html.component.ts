import {
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  OnInit,
  Output,
  SimpleChanges,
  ChangeDetectionStrategy,
  signal
} from "@angular/core";
import { Field } from "../../../../domain/dynamic-form-model";
import { FormsModule, ReactiveFormsModule, UntypedFormGroup } from "@angular/forms";
import { NgClass } from "@angular/common";
import { SafeUrlPipe } from "../../../../shared/pipes/safeUrlPipe";
import {
  ReadMoreTextComponent
} from "../../../../shared/reusable-components/read-more.component";
import { CommentAnchorDirective } from "../../../../shared/directives/comment-anchor.directive";
import { CommentingWebsocketService } from "../../../../services/commenting-websocket.service";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { DIFF_SIDE } from "../../compare-versions/diff-side.directive";

@Component({
  selector: 'app-base-field-html',
  standalone: true,
  templateUrl: './base-field-html.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    NgClass,
    SafeUrlPipe,
    CommentAnchorDirective,
    ReadMoreTextComponent,
    FormsModule
  ]
})

export class BaseFieldHtmlComponent implements OnInit, OnChanges {
  private destroyRef = inject(DestroyRef);
  protected commentingService = inject(CommentingWebsocketService);
  /** Set when the field is shown as one side of a comparison of two versions. */
  protected diffSide = inject(DIFF_SIDE, { optional: true });

  @Input() form!: UntypedFormGroup;
  @Input() fieldData!: Field;
  @Input() editMode: boolean | undefined;
  @Input() readonly = false;
  @Input() hideField: boolean | undefined;
  @Input() scrollContainer: HTMLElement | null = null;
  @Input() inputId?: string;

  @Output() emitPush: EventEmitter<void> = new EventEmitter();

  label = signal('');
  comment: string = '';
  position: string | null = null;
  hasComment: boolean = false;
  commentFocused: boolean = false;

  ngOnInit(): void {

    this.commentingService.threadSubject.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        if (!this.commentingService.hasCommenting())
          return;

        if (value.some((item) => item.fieldId === this.fieldData.id)) {
          this.hasComment = true;
          this.label.set(this.highlight());
        } else {
          this.hasComment = false;
          if (this.label())
            this.label.set(this.removeHighlight());
        }
      }
    });

    this.commentingService.focusedField.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        if (!this.commentingService.hasCommenting())
          return;

        if (value === this.fieldData.id) {
          this.label.set(this.strongHighlightToggle(true));
          this.commentFocused = true;
        } else {
          this.label.set(this.strongHighlightToggle(false));
          this.commentFocused = false;
        }
      }
    });
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['inputId']) {
      let matches = this.inputId?.match(/\[(.*?)\]/g);  // all matches
      this.position = matches ? matches[matches.length - 1].replace(/[\[\]]/g, "") : null;
    }

    if (changes['fieldData']) {
      const text = this.fieldData.label?.text ?? '';
      this.label.set(this.fieldData.form?.mandatory ? this.appendAsterisk(text) : text);
    }
  }

  appendAsterisk(content: string): string {
    const closingTag = '</p>';

    if (!content) return ' (*)';

    if (content.trim().endsWith(closingTag)) // Insert (*) before the </p>
      return content.replace(/<\/p>\s*$/, ' (*)</p>');
    else // Just append (*) at the end
      return content + ' (*)';
  }

  removeHighlight() {
    if (this.label().includes('label-highlight-strong')) {
      return this.label().replace(/<span class="label-highlight-strong">(.*?)<\/span>/g, '$1');
    } else if (this.label().includes('label-highlight')) {
      return this.label().replace(/<span class="label-highlight">(.*?)<\/span>/g, '$1');
    }
    return this.label();
  }

  highlight() {
    if (this.label().includes('label-highlight'))
      return this.label();

    const openingTag = '<p>';
    const closingTag = '</p>';
    if (this.label().trim().startsWith(openingTag)) {
      let tmp = this.label().replace(openingTag, `${openingTag}<span class="label-highlight">`);
      return tmp.replace(closingTag, `</span>${closingTag}`);
    } else {
      return `<span class="label-highlight">${this.label()}</span>`;
    }
  }

  strongHighlightToggle(strong: boolean) {
    if (strong) {
      if (this.commentFocused)
        return this.label();

      return this.label().replace('label-highlight', 'label-highlight-strong');
    } else
      return this.label()?.replace('label-highlight-strong', 'label-highlight');
  }

  push() {
    this.emitPush.emit();
  }

  createThread() {
    this.commentingService.temporaryThreadAdd(this.fieldData.id);
  }

}
