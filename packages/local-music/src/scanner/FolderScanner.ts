export interface ScannedFileEntry {
  file: File;
  relativePath: string;
}

export interface ScanOptions {
  recursive?: boolean;
  exclusions?: string[];
  signal?: AbortSignal;
}

function isExcluded(path: string, exclusions: string[]): boolean {
  const lower = path.toLowerCase();
  return exclusions.some((pattern) => {
    const clean = pattern.trim().toLowerCase();
    return clean.length > 0 && lower.includes(clean);
  });
}

export function scanFileList(
  files: FileList | File[],
  options: ScanOptions = {}
): ScannedFileEntry[] {
  const exclusions = options.exclusions ?? [];
  const recursive = options.recursive ?? true;
  const results: ScannedFileEntry[] = [];
  const seenPaths = new Set<string>();

  for (const file of Array.from(files)) {
    if (options.signal?.aborted) break;
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (!recursive && rel.includes('/')) {
      const depth = rel.split('/').length - 1;
      if (depth > 1) continue;
    }
    if (isExcluded(rel, exclusions) || seenPaths.has(rel)) continue;
    seenPaths.add(rel);
    results.push({ file, relativePath: rel });
  }

  return results;
}

export async function scanDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  options: ScanOptions = {},
  prefix = '',
  visitedDirs = new Set<string>()
): Promise<ScannedFileEntry[]> {
  if (options.signal?.aborted) return [];
  const currentPath = prefix ? `${prefix}/${dirHandle.name}` : dirHandle.name;
  if (visitedDirs.has(currentPath)) return [];
  visitedDirs.add(currentPath);

  const exclusions = options.exclusions ?? [];
  if (isExcluded(currentPath, exclusions)) return [];

  const entries: ScannedFileEntry[] = [];
  const iterator = (
    dirHandle as FileSystemDirectoryHandle & {
      values(): AsyncIterable<FileSystemHandle>;
    }
  ).values();

  for await (const handle of iterator) {
    if (options.signal?.aborted) break;
    if (handle.kind === 'file') {
      const file = await (handle as FileSystemFileHandle).getFile();
      const relativePath = `${currentPath}/${file.name}`;
      if (!isExcluded(relativePath, exclusions)) {
        entries.push({ file, relativePath });
      }
    } else if (handle.kind === 'directory' && (options.recursive ?? true)) {
      const nested = await scanDirectoryHandle(
        handle as FileSystemDirectoryHandle,
        options,
        currentPath,
        visitedDirs
      );
      entries.push(...nested);
    }
  }

  return entries;
}
