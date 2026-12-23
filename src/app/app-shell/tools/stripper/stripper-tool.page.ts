import { Component, computed, effect, signal } from '@angular/core';
import type { ModeId, PipelineOptions, PipelineResult } from './engine/core/pipeline';
import {
  ChromeSelectComponent,
  type SelectOption,
} from '../../../shared/design-system/form-controls/chrome-select/chrome-select.component';
import { StompboxToggleComponent } from '../../../shared/design-system/form-controls/stompbox-toggle/stompbox-toggle.component';
import { StatusLightComponent } from '../../../shared/design-system/indicators/status-light/status-light.component';
import { HardwareKeyComponent } from '../../../shared/design-system/actions/hardware-key/hardware-key.component';
import {
  SINGLE_RUN_MODES,
  STRIPPER_MODES,
  type StripperMode,
  type StripperSettingId,
} from './stripper-modes';

type ResultView = 'readable' | 'minified';
type PhonePane = 'input' | 'result';

const MODE_STORAGE_KEY = 'fluff-mode';
const DEBOUNCE_MS = 200;

const SAMPLE = `[HMR] connected
[HMR] connected
Uncaught TypeError: Cannot read properties of undefined (reading 'name')
    at UserCard (user-card.ts:42)
    at renderWithHooks (react-dom.js:100)
    at updateFunctionComponent (react-dom.js:200)
Failed to load resource: 404
Failed to load resource: 404
`;

/**
 * `/tools/stripper`: cuts pasted logs, JSON, HTML and similar to what an LLM needs.
 * The pipeline is ported from the standalone fluffy-stripper project into `./engine` and loaded
 * with this page only. Text never leaves the browser.
 */
@Component({
  selector: 'joo-stripper-tool-page',
  imports: [
    ChromeSelectComponent,
    HardwareKeyComponent,
    StatusLightComponent,
    StompboxToggleComponent,
  ],
  templateUrl: './stripper-tool.page.html',
  styleUrl: './stripper-tool.page.css',
})
export class StripperToolPage {
  protected readonly modes = STRIPPER_MODES;
  protected readonly jsonArrayOptions: readonly SelectOption[] = [
    { value: 'sample', label: 'Show few examples' },
    { value: 'table', label: 'Keep all rows, compact' },
  ];

  protected readonly source = signal('');
  protected readonly modeId = signal<ModeId>(readStoredMode());
  protected readonly view = signal<ResultView>('readable');
  protected readonly pane = signal<PhonePane>('input');
  protected readonly flashLabel = signal('');

  protected readonly keepInfo = signal(false);
  protected readonly jsonArrays = signal<'sample' | 'table'>('sample');
  protected readonly sample = signal(1);
  protected readonly textOnly = signal(false);
  protected readonly keepClass = signal(false);
  protected readonly mainOnly = signal(false);
  protected readonly smartRename = signal(false);
  protected readonly maxLen = signal(200);
  protected readonly redact = signal(true);
  protected readonly pins = signal('');
  protected readonly budget = signal(0);

  protected readonly readable = signal('');
  protected readonly minified = signal('');
  protected readonly detected = signal('');
  protected readonly notes = signal<readonly string[]>([]);
  protected readonly inputTokens = signal(0);
  protected readonly readableTokens = signal(0);
  protected readonly minifiedTokens = signal(0);

  protected readonly mode = computed<StripperMode>(
    () => this.modes.find((m) => m.id === this.modeId()) ?? this.modes[0]!,
  );
  protected readonly shown = computed(() =>
    this.view() === 'readable' ? this.readable() : this.minified(),
  );
  protected readonly savedPercent = computed(() => {
    const before = this.inputTokens();
    return before === 0 ? 0 : Math.max(0, Math.round((1 - this.minifiedTokens() / before) * 100));
  });

  /** Bumped per run so a slow older run cannot overwrite a newer result. */
  private runSequence = 0;

  constructor() {
    effect((onCleanup) => {
      const text = this.source();
      const options = this.collectOptions(false);
      const compactOptions = this.collectOptions(true);
      const modeId = this.modeId();
      const handle = setTimeout(
        () => void this.run(text, modeId, options, compactOptions),
        DEBOUNCE_MS,
      );
      onCleanup(() => clearTimeout(handle));
    });
  }

  protected showsSetting(setting: StripperSettingId): boolean {
    return this.mode().settings.includes(setting);
  }

  protected selectMode(id: ModeId): void {
    this.modeId.set(id);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, id);
    } catch {
      /* storage unavailable */
    }
  }

  protected onSource(event: Event): void {
    if (event.target instanceof HTMLTextAreaElement) this.source.set(event.target.value);
  }

  protected onNumber(target: { set(value: number): void }, event: Event): void {
    if (event.target instanceof HTMLInputElement) target.set(Number(event.target.value));
  }

  protected onText(target: { set(value: string): void }, event: Event): void {
    if (event.target instanceof HTMLInputElement) target.set(event.target.value);
  }

  protected onJsonArrays(value: string | null): void {
    this.jsonArrays.set(value === 'table' ? 'table' : 'sample');
  }

  protected loadSample(): void {
    this.source.set(SAMPLE);
    this.pane.set('result');
  }

  protected async copyShown(): Promise<void> {
    this.flash((await writeClipboard(this.shown())) ? 'Copied' : 'Copy failed');
  }

  protected async copyMinified(): Promise<void> {
    this.flash((await writeClipboard(this.minified())) ? 'Copied' : 'Copy failed');
  }

  private flash(message: string): void {
    this.flashLabel.set(message);
    setTimeout(() => this.flashLabel.set(''), 1400);
  }

  private collectOptions(compact: boolean): PipelineOptions {
    const budget = this.budget();
    return {
      compact,
      keepInfo: this.keepInfo(),
      sample: this.sample() || 1,
      jsonArrays: this.jsonArrays(),
      maxLen: this.maxLen() || 200,
      textOnly: this.textOnly(),
      keepClass: this.keepClass(),
      mainOnly: this.mainOnly(),
      pins: this.pins()
        .split(',')
        .map((term) => term.trim().toLowerCase())
        .filter(Boolean),
      bias: 1,
      redact: this.redact(),
      budgetTokens: budget > 0 ? budget : null,
      smartRename: this.smartRename(),
    };
  }

  private async run(
    text: string,
    modeId: ModeId,
    options: PipelineOptions,
    compactOptions: PipelineOptions,
  ): Promise<void> {
    const sequence = ++this.runSequence;
    const [{ runPipeline }, { estimateTokens }] = await Promise.all([
      import('./engine/core/pipeline'),
      import('./engine/core/util'),
    ]);
    const attempt = async (runOptions: PipelineOptions): Promise<PipelineResult> => {
      try {
        return await runPipeline(modeId, text, runOptions);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { output: `Error: ${message}`, detected: '', notes: [] };
      }
    };
    const first = await attempt(options);
    const second = SINGLE_RUN_MODES.has(modeId) ? first : await attempt(compactOptions);
    if (sequence !== this.runSequence) return;

    this.readable.set(first.output);
    this.minified.set(second.output);
    this.detected.set(modeId === 'auto' ? first.detected : '');
    this.notes.set(first.notes);
    this.inputTokens.set(text ? estimateTokens(text) : 0);
    this.readableTokens.set(text ? estimateTokens(first.output) : 0);
    this.minifiedTokens.set(text ? estimateTokens(second.output) : 0);
  }
}

function readStoredMode(): ModeId {
  try {
    const stored = localStorage.getItem(MODE_STORAGE_KEY);
    if (stored && STRIPPER_MODES.some((m) => m.id === stored)) return stored as ModeId;
  } catch {
    /* storage unavailable or prerendering */
  }
  return 'auto';
}

/** False when the browser blocks clipboard access. */
async function writeClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
