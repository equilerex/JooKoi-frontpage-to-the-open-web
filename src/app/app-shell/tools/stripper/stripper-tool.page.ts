import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HardwareKeyComponent } from '../../../shared/design-system/actions/hardware-key/hardware-key.component';
import {
  ChromeSelectComponent,
  type SelectOption,
} from '../../../shared/design-system/form-controls/chrome-select/chrome-select.component';
import {
  SegmentSelectorComponent,
  type SegmentOption,
} from '../../../shared/design-system/form-controls/segment-selector/segment-selector.component';
import { StompboxToggleComponent } from '../../../shared/design-system/form-controls/stompbox-toggle/stompbox-toggle.component';
import {
  autoLabel,
  changeGeneral,
  changeSetting,
  changeText,
  chooseLevel,
  chooseOutput,
  chooseType,
  clean,
  controlsFor,
  createSession,
  detect,
  estimateTokens,
  LEVELS,
  parsePreferences,
  reportParts,
  resetFineTune,
  shortLabel,
  SOURCE_TYPES,
  toRequest,
  wrongTypeNotice,
  type CleanResult,
  type Detection,
  type Session,
  type SettingId,
} from './engine';

const PREFERENCES_KEY = 'fluff-preferences';
const TYPING_DELAY_MS = 200;
const WORKING_AFTER_MS = 300;
/** Longer texts keep the browser busy, so "Cleaning..." is drawn before the work starts. */
const LONG_TEXT = 300_000;
const MIN_TOKEN_LIMIT = 50;

const SAMPLE_LOG = `[HMR] connected
[HMR] connected
10:41:02 INFO  route changed to /orders
Uncaught TypeError: Cannot read properties of undefined (reading 'name')
    at UserCard (http://localhost:4200/src/user-card.ts:42:13)
    at renderWithHooks (http://localhost:4200/node_modules/react-dom/index.js:100:1)
10:41:03 INFO  request sent, Authorization: Bearer example-8f2k-example
Failed to load resource: the server responded with a status of 404 ()
Failed to load resource: the server responded with a status of 404 ()
10:41:04 INFO  heartbeat
10:41:05 INFO  heartbeat
10:41:06 INFO  heartbeat
`;

/**
 * `/tools/stripper`: cuts pasted logs, JSON, HTML and similar to what an LLM needs.
 * Every rule (what is visible, what resets, what is remembered) lives in `./engine`, a synced
 * copy of the standalone project. This page draws the state and passes input on.
 */
@Component({
  selector: 'joo-stripper-tool-page',
  imports: [
    ChromeSelectComponent,
    HardwareKeyComponent,
    SegmentSelectorComponent,
    StompboxToggleComponent,
  ],
  templateUrl: './stripper-tool.page.html',
  styleUrl: './stripper-tool.page.css',
})
export class StripperToolPage {
  private readonly sourceBox = viewChild.required<ElementRef<HTMLTextAreaElement>>('sourceBox');
  private readonly outputBox = viewChild<ElementRef<HTMLTextAreaElement>>('outputBox');
  private readonly fineTuneTitle = viewChild<ElementRef<HTMLElement>>('fineTuneTitle');

  protected readonly session = signal<Session>(createSession());
  protected readonly detection = signal<Detection | null>(null);
  protected readonly result = signal<CleanResult>({ status: 'empty' });
  protected readonly isWorking = signal(false);
  protected readonly sourceMessage = signal('');
  protected readonly copyLabel = signal('Copy');
  /** Kept as typed. The session holds the split terms, and writing those back moves the cursor. */
  protected readonly keepTermsText = signal('');

  protected readonly levelOptions: readonly SegmentOption[] = LEVELS.map(({ id, label }) => ({
    value: id,
    label,
  }));
  protected readonly typeOptions = computed<readonly SelectOption[]>(() => [
    { value: 'auto', label: autoLabel(this.detection()) },
    ...SOURCE_TYPES.map(({ id, label }) => ({ value: id, label })),
  ]);
  protected readonly sourceTokens = computed(() => {
    const { text } = this.session();
    return text.trim() ? estimateTokens(text).toLocaleString() : '';
  });
  protected readonly runnerUp = computed(() => {
    const id = this.session().typeChoice === 'auto' ? this.detection()?.runnerUp : undefined;
    return id ? { id, label: shortLabel(id) } : null;
  });
  protected readonly wrongType = computed(() => {
    const result = this.result();
    return result.status === 'wrong-type' ? wrongTypeNotice(result) : null;
  });
  protected readonly controls = computed(() => {
    const detection = this.detection();
    if (!detection || this.result().status === 'wrong-type') return null;
    return controlsFor(this.session(), detection);
  });
  protected readonly outputOptions = computed<readonly SegmentOption[]>(
    () => this.controls()?.outputs.map(({ id, label }) => ({ value: id, label })) ?? [],
  );
  protected readonly done = computed(() => {
    const result = this.result();
    return result.status === 'done' ? result : null;
  });
  /** Why there is no output. */
  protected readonly emptyText = computed(() => {
    const result = this.result();
    if (result.status === 'failed') return result.reason;
    if (result.status === 'wrong-type')
      return `Nothing cleaned. The source could not be read as ${shortLabel(result.source)}.`;
    return 'The cleaned text shows up here as soon as you paste.';
  });
  /** Set together with the result, so it always describes the text on screen. */
  protected readonly report = signal<ReturnType<typeof reportParts>>([]);
  protected readonly nextLevel = computed(() => {
    const at = LEVELS.findIndex(({ id }) => id === this.controls()?.level?.value);
    return this.done()?.unchanged && at >= 0 ? (LEVELS[at + 1] ?? null) : null;
  });

  /** Bumped per run so a slow older run cannot overwrite a newer result. */
  private latestRun = 0;
  private delay: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // After hydration: the prerendered page cannot know what this browser stored.
    afterNextRender(() => {
      const preferences = parsePreferences(readStored());
      this.session.update((session) => ({ ...session, preferences }));
    });
    inject(DestroyRef).onDestroy(() => {
      this.latestRun++;
      clearTimeout(this.delay);
    });
  }

  protected onSource(text: string): void {
    const isPaste = Math.abs(text.length - this.session().text.length) > 1;
    this.session.update((session) => changeText(session, text));
    this.sourceMessage.set('');
    this.schedule(isPaste || !text.trim() ? 0 : TYPING_DELAY_MS, () =>
      this.detection.set(text.trim() ? detect(text) : null),
    );
  }

  protected async paste(): Promise<void> {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) this.replaceSource(text);
      else this.sourceMessage.set('The clipboard holds no text.');
    } catch {
      // Not allowed or not supported. The keyboard always works.
      const box = this.sourceBox().nativeElement;
      box.focus();
      box.select();
      this.sourceMessage.set(
        `The browser does not allow reading the clipboard. Press ${shortcut('V')} to paste.`,
      );
    }
  }

  protected clear(): void {
    this.replaceSource('');
    this.sourceBox().nativeElement.focus();
  }

  protected loadSample(): void {
    this.replaceSource(SAMPLE_LOG);
    this.sourceBox().nativeElement.focus();
  }

  protected onType(value: string | null): void {
    const type = SOURCE_TYPES.find(({ id }) => id === value)?.id ?? 'auto';
    this.change(chooseType(this.session(), type));
  }

  /** For the buttons that disappear once pressed: focus moves to the text they act on. */
  protected useType(value: string): void {
    this.onType(value);
    this.sourceBox().nativeElement.focus();
  }

  protected onOutput(value: string): void {
    const controls = this.controls();
    const output = controls?.outputs.find(({ id }) => id === value)?.id;
    if (controls && controls.type !== 'mixed' && output)
      this.change(chooseOutput(this.session(), controls.type, output));
  }

  protected onLevel(value: string): void {
    const type = this.controls()?.type;
    const level = LEVELS.find(({ id }) => id === value)?.id;
    if (type && level) this.change(chooseLevel(this.session(), type, level));
  }

  protected useNextLevel(value: string): void {
    this.onLevel(value);
    this.outputBox()?.nativeElement.focus();
  }

  protected onSetting(id: SettingId, value: boolean | number): void {
    const type = this.controls()?.type;
    if (type && type !== 'mixed') this.change(changeSetting(this.session(), type, id, value));
  }

  protected onSettingNumber(id: SettingId, input: HTMLInputElement): void {
    if (input.value && input.validity.valid) this.onSetting(id, Number(input.value));
  }

  protected onGeneral(change: Parameters<typeof changeGeneral>[1]): void {
    this.change(changeGeneral(this.session(), change));
  }

  protected onKeepTerms(text: string): void {
    this.keepTermsText.set(text);
    const keepTerms = text
      .split(',')
      .map((term) => term.trim())
      .filter(Boolean);
    this.change(changeGeneral(this.session(), { keepTerms }), TYPING_DELAY_MS);
  }

  protected onTokenLimit(value: string): void {
    const limit = Number(value);
    if (limit && limit < MIN_TOKEN_LIMIT) return;
    this.change(changeGeneral(this.session(), { tokenLimit: limit || null }), TYPING_DELAY_MS);
  }

  protected resetSettings(): void {
    const type = this.controls()?.type;
    if (!type) return;
    this.keepTermsText.set('');
    this.fineTuneTitle()?.nativeElement.focus();
    this.change(resetFineTune(this.session(), type));
  }

  protected async copy(): Promise<void> {
    const text = this.done()?.text;
    if (text === undefined) return;
    try {
      await navigator.clipboard.writeText(text);
      this.flashCopy('Copied');
    } catch {
      const box = this.outputBox()?.nativeElement;
      box?.focus();
      box?.select();
      this.flashCopy(`Press ${shortcut('C')}`);
    }
  }

  private flashCopy(message: string): void {
    this.copyLabel.set(message);
    setTimeout(() => this.copyLabel.set('Copy'), 1500);
  }

  /** A paste from a button: always a new source, whatever was there before. */
  private replaceSource(text: string): void {
    this.session.update((session) => changeText(changeText(session, ''), text));
    this.sourceMessage.set('');
    this.schedule(0, () => this.detection.set(text.trim() ? detect(text) : null));
  }

  private change(next: Session, delay = 0): void {
    this.session.set(next);
    writeStored(JSON.stringify(next.preferences));
    if (!delay && this.result().status === 'wrong-type') this.result.set({ status: 'empty' });
    this.schedule(delay);
  }

  /** Text typed a moment ago may not be detected yet, so a pending detection is never dropped. */
  private pendingDetection: (() => void) | null = null;

  private schedule(delay: number, detection?: () => void): void {
    clearTimeout(this.delay);
    if (detection) this.pendingDetection = detection;
    const start = () => {
      this.pendingDetection?.();
      this.pendingDetection = null;
      void this.run();
    };
    if (delay) this.delay = setTimeout(start, delay);
    else start();
  }

  private async run(): Promise<void> {
    const mine = ++this.latestRun;
    const session = this.session();
    const detection = this.detection();
    let next: CleanResult = { status: 'empty' };
    if (detection) {
      const working = setTimeout(() => this.isWorking.set(true), WORKING_AFTER_MS);
      if (session.text.length > LONG_TEXT) {
        this.isWorking.set(true);
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
      if (mine === this.latestRun) next = await clean(toRequest(session, detection));
      clearTimeout(working);
    }
    if (mine !== this.latestRun) return; // a newer change is being handled
    this.isWorking.set(false);
    this.result.set(next);
    this.report.set(
      next.status === 'done' ? reportParts(session.text, next, session.tokenLimit) : [],
    );
  }
}

const shortcut = (key: string): string =>
  (/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl+') + key;

function readStored(): string | null {
  try {
    return localStorage.getItem(PREFERENCES_KEY);
  } catch {
    return null; // storage blocked
  }
}

/** Output and level per source type. The pasted text and the type choice are never stored. */
function writeStored(json: string): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, json);
  } catch {
    /* storage blocked: the choice lasts until the page closes */
  }
}
