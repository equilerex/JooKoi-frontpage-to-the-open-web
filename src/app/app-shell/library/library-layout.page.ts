import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import type { TreeNode } from 'primeng/api';
import { Drawer } from 'primeng/drawer';
import { filter, map, startWith } from 'rxjs';
import { TopicTreeComponent } from '../../shared/design-system/data-display/topic-tree/topic-tree.component';
import { ConsoleInputComponent } from '../../shared/design-system/form-controls/console-input/console-input.component';
import {
  BreadcrumbTrailComponent,
  Crumb,
} from '../../shared/design-system/navigation/breadcrumb-trail/breadcrumb-trail.component';
import { ReadoutPanelComponent } from '../../shared/design-system/surfaces/readout-panel/readout-panel.component';
import { SegmentSelectorComponent } from '../../shared/design-system/form-controls/segment-selector/segment-selector.component';
import {
  LIBRARY_TRANSLATION_LANGUAGES,
  LibraryLanguage,
} from '../../shared/library-content/library-languages.generated';
import { findLibraryDoc, findLibraryFolder } from '../../shared/library-content/library-lookup';
import {
  injectLibraryLanguage,
  libraryCommands,
  libraryUrl,
  withoutLanguagePrefix,
} from './library-language';
import { LIBRARY_STRINGS } from '../../shared/library-content/library-strings.generated';
import { LibraryLayoutStore } from './library-layout.store';
import { buildFullLibraryTree, entryDocForFolder, expandAncestors } from './library-tree';

/**
 * Library frame: breadcrumb, file tree on the left (always), right pane renders
 * the active folder or document route.
 */
@Component({
  selector: 'joo-library-layout-page',
  imports: [
    RouterOutlet,
    BreadcrumbTrailComponent,
    ReadoutPanelComponent,
    TopicTreeComponent,
    ConsoleInputComponent,
    Drawer,
    SegmentSelectorComponent,
  ],
  templateUrl: './library-layout.page.html',
  styleUrl: './library-layout.page.css',
  host: { '[attr.lang]': 'language' },
})
export class LibraryLayoutPage {
  private readonly router = inject(Router);
  protected readonly language = injectLibraryLanguage();
  protected readonly strings = LIBRARY_STRINGS[this.language];
  protected readonly languageOptions = (['en', ...LIBRARY_TRANSLATION_LANGUAGES] as const).map(
    (value) => ({ value, label: LIBRARY_STRINGS[value].languageName }),
  );
  protected readonly layoutStore = inject(LibraryLayoutStore);
  protected readonly isMobileDrawerOpen = signal(false);

  private readonly treePanel = viewChild('treePanel', { read: ElementRef });

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly libraryPath = computed(() => {
    const url = withoutLanguagePrefix(this.currentUrl()).split(/[?#]/)[0] ?? '';
    return url.replace(/^\/library\/?/, '');
  });

  /** Folder path to fan out fully; set by landing tiles as `?expand=`. */
  protected readonly expandFolder = computed(() => {
    const expand = this.router.parseUrl(this.currentUrl()).queryParams['expand'];
    return typeof expand === 'string' ? expand : '';
  });

  protected readonly crumbs = computed<readonly Crumb[]>(() =>
    crumbsFor(this.libraryPath(), this.language),
  );

  protected readonly treeNodes = computed(() => {
    const nodes = buildFullLibraryTree(this.language, this.libraryPath(), this.expandFolder());
    // Hand-toggled folders keep their state across navigations; the focused
    // document's ancestors still open.
    applyFolderOpen(nodes, this.layoutStore.folderOpen());
    expandAncestors(nodes, this.libraryPath());
    return nodes;
  });

  protected readonly selectionKeys = computed<Record<string, boolean> | null>(() => {
    const path = this.libraryPath();
    if (!path || !findLibraryDoc(path)) return null;
    return { [path]: true };
  });

  protected readonly treeFilter = computed(() => this.layoutStore.treeFilter());

  /** Restore tree scroll after navigations that rebuild the panel content. */
  private readonly restoreScroll = afterRenderEffect(() => {
    this.treeNodes();
    const top = this.layoutStore.treeScrollTop();
    const el = this.treePanel()?.nativeElement;
    untracked(() => {
      if (el && Math.abs(el.scrollTop - top) > 1) el.scrollTop = top;
    });
  });

  protected onTreeScroll(event: Event): void {
    const el = event.target;
    if (!(el instanceof HTMLElement)) return;
    this.layoutStore.setTreeScrollTop(el.scrollTop);
  }

  protected onTreeFilter(value: string): void {
    this.layoutStore.setTreeFilter(value);
  }

  protected onNodeActivate(node: TreeNode): void {
    if (typeof node.key !== 'string') return;
    this.isMobileDrawerOpen.set(false);
    const queryParams = this.expandQueryParams(node.key);
    if (node.leaf) {
      void this.router.navigate(libraryCommands(this.language, node.key), { queryParams });
      return;
    }
    const entry = entryDocForFolder(node.key);
    if (entry) {
      void this.router.navigate(libraryCommands(this.language, entry), { queryParams });
      return;
    }
    if (findLibraryFolder(node.key)) {
      void this.router.navigate(libraryCommands(this.language, node.key), { queryParams });
    }
  }

  /** Same page in another language, keeping `?expand=` and the heading. */
  protected onLanguageChange(language: string): void {
    const tree = this.router.parseUrl(this.currentUrl());
    void this.router.navigate(libraryCommands(language as LibraryLanguage, this.libraryPath()), {
      queryParams: tree.queryParams,
      fragment: tree.fragment ?? undefined,
    });
  }

  /** Keep `?expand=` while navigating inside that folder; drop it otherwise. */
  private expandQueryParams(targetPath: string): { expand: string } | undefined {
    const expand = this.expandFolder();
    if (!expand) return undefined;
    if (targetPath === expand || targetPath.startsWith(`${expand}/`)) {
      return { expand };
    }
    return undefined;
  }
}

function crumbsFor(path: string, language: LibraryLanguage): readonly Crumb[] {
  const strings = LIBRARY_STRINGS[language];
  const home: Crumb = { label: strings.home, routerLink: '/' };
  if (!path) return [home, { label: strings.library }];
  const crumbs: Crumb[] = [home, { label: strings.library, routerLink: libraryUrl(language) }];
  const parts = path.split('/').filter((part) => part.length > 0);
  let acc = '';
  for (let i = 0; i < parts.length; i++) {
    acc = acc ? `${acc}/${parts[i]}` : (parts[i] ?? '');
    const isLast = i === parts.length - 1;
    const doc = findLibraryDoc(acc, language);
    const folder = findLibraryFolder(acc, language);
    const label = doc?.title ?? folder?.title ?? parts[i] ?? acc;
    crumbs.push(isLast ? { label } : { label, routerLink: libraryUrl(language, acc) });
  }
  return crumbs;
}

function applyFolderOpen(
  nodes: readonly TreeNode[],
  open: Readonly<Record<string, boolean>>,
): void {
  for (const node of nodes) {
    const state = typeof node.key === 'string' ? open[node.key] : undefined;
    if (state !== undefined) node.expanded = state;
    if (node.children) applyFolderOpen(node.children, open);
  }
}
