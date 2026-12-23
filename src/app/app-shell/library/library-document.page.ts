import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  linkedSignal,
  resource,
} from '@angular/core';
import { Location } from '@angular/common';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PaperSheetComponent } from '../../shared/design-system/surfaces/paper-sheet/paper-sheet.component';
import { ProseContentComponent } from '../../shared/design-system/data-display/prose-content/prose-content.component';
import { PagerComponent } from '../../shared/design-system/navigation/pager/pager.component';
import { LIBRARY_DOCS } from '../../shared/library-content/library-index.generated';
import {
  findLibraryDoc,
  hasLibraryTranslation,
  loadLibraryDocHtml,
} from '../../shared/library-content/library-lookup';
import {
  injectLibraryLanguage,
  libraryCommands,
  libraryUrl,
  withoutLanguagePrefix,
} from './library-language';
import { LIBRARY_STRINGS } from '../../shared/library-content/library-strings.generated';

/** Links the content pipeline emits: `/library/...` between documents, `#id` within one. */
const INTERNAL_LINK = /(<a\b[^>]*?\shref=")((?:\/library(?:\/|#)|#)[^"]*)"/g;

/** Document pane to the right of the persistent file tree. */
@Component({
  selector: 'joo-library-document-page',
  imports: [PaperSheetComponent, ProseContentComponent, PagerComponent, RouterLink],
  templateUrl: './library-document.page.html',
  styleUrl: './library-document.page.css',
  host: { '(click)': 'onClick($event)' },
})
export class LibraryDocumentPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly location = inject(Location);
  private readonly language = injectLibraryLanguage();
  protected readonly strings = LIBRARY_STRINGS[this.language];
  protected readonly libraryLink = libraryCommands(this.language);

  private readonly routeData = toSignal(this.route.data, {
    initialValue: this.route.snapshot.data,
  });
  private readonly fragment = toSignal(this.route.fragment, {
    initialValue: this.route.snapshot.fragment,
  });

  protected readonly path = computed(() => (this.routeData()['libraryPath'] as string) ?? '');
  protected readonly doc = computed(() => LIBRARY_DOCS.find((d) => d.path === this.path()));

  protected readonly isTranslated = computed(() =>
    hasLibraryTranslation(this.path(), this.language),
  );
  /** Language of the text on screen, which is English when untranslated. */
  protected readonly contentLanguage = computed(() => (this.isTranslated() ? this.language : 'en'));

  protected readonly lastEdited = computed(() => {
    const date = findLibraryDoc(this.path())?.lastEdited;
    if (!date) return '';
    const locale = this.language === 'en' ? 'en-GB' : this.language;
    return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(
      new Date(date),
    );
  });

  private readonly folderPath = computed(() => this.path().split('/').slice(0, -1).join('/'));

  private readonly siblingDocs = computed(() => {
    const parent = this.folderPath();
    const prefix = `${parent}/`;
    return LIBRARY_DOCS.filter((d) => {
      if (!d.path.startsWith(prefix)) return false;
      return !d.path.slice(prefix.length).includes('/');
    }).sort((a, b) => a.order - b.order);
  });

  protected readonly page = computed(() => {
    const index = this.siblingDocs().findIndex((d) => d.path === this.path());
    return index + 1;
  });
  protected readonly pageCount = computed(() => this.siblingDocs().length);

  /**
   * `id` caches the SSR result in TransferState so hydration does not blank the
   * page and re-show a loading label (that flash was slower than the real paint).
   * `defaultValue: ''` keeps the ref defined while loading.
   */
  protected readonly html = resource({
    params: () => this.path(),
    loader: ({ params }) => loadLibraryDocHtml(params, this.language),
    defaultValue: '',
    id: 'library-doc-html',
  });

  /** Keep the last HTML while the next path loads (stale-while-revalidate). */
  protected readonly displayedHtml = linkedSignal<string, string>({
    source: () => this.html.value(),
    computation: (current, previous) => (current !== '' ? current : (previous?.value ?? '')),
  });

  /**
   * Designed docs (`custom`) are repo-authored HTML with their own <style> and
   * inline SVG, which Angular's sanitizer would strip. Trusted because the
   * files live in this repo, never user input.
   */
  protected readonly renderedHtml = computed<string | SafeHtml>(() => {
    // The base path is only known at run time (a subfolder on GitHub Pages), and
    // `#id` alone would resolve against <base>, which is the home page.
    const content = this.displayedHtml().replace(
      INTERNAL_LINK,
      (_match, open: string, href: string) =>
        `${open}${this.location.prepareExternalUrl(this.localizedHref(href))}"`,
    );
    return this.doc()?.trusted ? this.sanitizer.bypassSecurityTrustHtml(content) : content;
  });

  /** `#id` points into this document; `/library...` gets the language prefix. */
  private localizedHref(href: string): string {
    if (href.startsWith('#')) return `${libraryUrl(this.language, this.path())}${href}`;
    return this.language === 'en' ? href : `/${this.language}${href}`;
  }

  private readonly mermaidEffect = afterRenderEffect(() => {
    const content = this.displayedHtml();
    const path = this.path();
    if (!content || !this.doc()?.hasDiagrams || this.html.isLoading()) return;
    const nodes = this.host.nativeElement.querySelectorAll('.mermaid');
    if (nodes.length === 0) return;
    void import('mermaid').then(({ default: mermaid }) => {
      if (this.path() !== path) return;
      mermaid.initialize({ startOnLoad: false, theme: 'neutral' });
      void mermaid.run({ nodes, suppressErrors: true });
    });
  });

  /** The router cannot scroll to a heading that loads after navigation ends. */
  private readonly scrollToFragment = afterRenderEffect(() => {
    const fragment = this.fragment();
    if (!fragment || !this.displayedHtml() || this.html.isLoading()) return;
    this.scrollToHeading(fragment);
  });

  /** Document links are innerHTML, so RouterLink cannot handle them. */
  protected onClick(event: MouseEvent): void {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    if (!link || link.target === '_blank' || link.origin !== window.location.origin) return;
    const path = this.location.normalize(link.pathname);
    const libraryPath = withoutLanguagePrefix(path);
    if (libraryPath !== '/library' && !libraryPath.startsWith('/library/')) return;

    event.preventDefault();
    if (link.hash && path === libraryUrl(this.language, this.path())) {
      this.location.go(`${path}${link.hash}`);
      this.scrollToHeading(decodeURIComponent(link.hash.slice(1)));
      return;
    }
    void this.router.navigateByUrl(`${path}${link.search}${link.hash}`);
  }

  private scrollToHeading(id: string): void {
    const heading = this.host.nativeElement.querySelector(`[id="${CSS.escape(id)}"]`);
    heading?.scrollIntoView();
  }

  protected onPageChange(page: number): void {
    const target = this.siblingDocs()[page - 1];
    if (target) {
      void this.router.navigate(libraryCommands(this.language, target.path));
    }
  }
}
