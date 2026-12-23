import { inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  LIBRARY_TRANSLATION_LANGUAGES,
  LibraryLanguage,
} from '../../shared/library-content/library-languages.generated';

/**
 * The language of the current library route. Each language has its own route
 * tree, so a component instance never changes language: switching recreates it.
 */
export function injectLibraryLanguage(): LibraryLanguage {
  return (inject(ActivatedRoute).snapshot.data['language'] as LibraryLanguage | undefined) ?? 'en';
}

/** Router commands for a library path, keeping the language prefix. */
export function libraryCommands(language: LibraryLanguage, path = ''): string[] {
  const parts = path.split('/').filter((part) => part.length > 0);
  return language === 'en' ? ['/library', ...parts] : ['/', language, 'library', ...parts];
}

export function libraryUrl(language: LibraryLanguage, path = ''): string {
  const prefix = language === 'en' ? '' : `/${language}`;
  return path ? `${prefix}/library/${path}` : `${prefix}/library`;
}

/** Drops a leading language segment: `/et/library/x` becomes `/library/x`. */
export function withoutLanguagePrefix(url: string): string {
  const prefix = LIBRARY_TRANSLATION_LANGUAGES.find(
    (language) =>
      url === `/${language}/library` ||
      url.startsWith(`/${language}/library/`) ||
      url.startsWith(`/${language}/library?`),
  );
  return prefix ? url.slice(prefix.length + 1) : url;
}
