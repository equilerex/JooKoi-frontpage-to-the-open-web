import {
  LIBRARY_DOC_LOADERS,
  LIBRARY_DOCS,
  LIBRARY_FOLDERS,
  LIBRARY_LABELS,
  LIBRARY_ROOT,
  LIBRARY_TRANSLATED_LOADERS,
  LibraryDocMeta,
  LibraryFolderMeta,
} from './library-index.generated';
import { LibraryLanguage } from './library-languages.generated';

/** Hand-written (not generated, see the generator's header comment): builds
 *  Map lookups over the generated data so pages don't linear-scan on every
 *  navigation. Anything without a translation stays English. */
const docsByPath = new Map<string, LibraryDocMeta>(LIBRARY_DOCS.map((d) => [d.path, d]));
const foldersByPath = new Map<string, LibraryFolderMeta>(LIBRARY_FOLDERS.map((f) => [f.path, f]));
foldersByPath.set('', LIBRARY_ROOT);

export function findLibraryDoc(
  path: string,
  language: LibraryLanguage = 'en',
): LibraryDocMeta | undefined {
  const doc = docsByPath.get(path);
  const title = LIBRARY_LABELS[language]?.titles[path];
  return doc && title ? { ...doc, title } : doc;
}

export function findLibraryFolder(
  path: string,
  language: LibraryLanguage = 'en',
): LibraryFolderMeta | undefined {
  const folder = foldersByPath.get(path);
  const labels = LIBRARY_LABELS[language];
  if (!folder || !labels) return folder;
  return {
    ...folder,
    title: labels.titles[path] ?? folder.title,
    summary: labels.summaries[path] ?? folder.summary,
    introHtml: labels.introHtml[path] ?? folder.introHtml,
    collections: folder.collections?.map((collection) => ({
      ...collection,
      title: labels.titles[collection.path] ?? collection.title,
      summary: labels.summaries[collection.path] ?? collection.summary,
    })),
  };
}

/** True when the document body exists in `language`. English always does. */
export function hasLibraryTranslation(path: string, language: LibraryLanguage): boolean {
  return language === 'en' || LIBRARY_TRANSLATED_LOADERS[language]?.[path] !== undefined;
}

export function loadLibraryDocHtml(
  path: string,
  language: LibraryLanguage = 'en',
): Promise<string> {
  const loader = LIBRARY_TRANSLATED_LOADERS[language]?.[path] ?? LIBRARY_DOC_LOADERS[path];
  if (!loader) return Promise.reject(new Error(`No content for library doc: ${path}`));
  return loader().then((m) => m.HTML);
}
