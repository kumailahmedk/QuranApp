import { Directory, File, Paths } from 'expo-file-system';

import { contentBaseUrl } from './config';
import { ContentError } from './manifest';
import { useContent } from './store';
import type { PackFile } from './types';

export const packDir = new Directory(Paths.document, 'packs');

export function packFile(name: string): File {
  return new File(packDir, name);
}

/** Installs under way, by file name, so two screens never write the same file at once. */
const inFlight = new Map<string, Promise<void>>();

/**
 * Downloads one pack and checks its SHA-256 against the signed manifest.
 * A file that does not match is deleted and never opened.
 * A second call for a pack that is already downloading waits for the first one.
 */
export function installPack(pack: PackFile): Promise<void> {
  const running = inFlight.get(pack.file);
  if (running) return running;
  const job = installPackOnce(pack).finally(() => inFlight.delete(pack.file));
  inFlight.set(pack.file, job);
  return job;
}

async function installPackOnce(pack: PackFile): Promise<void> {
  packDir.create({ idempotent: true, intermediates: true });
  const target = packFile(pack.file);

  if (target.exists && (await target.digest('SHA-256')) === pack.sha256) {
    useContent.getState().markInstalled(pack.file, pack.sha256);
    return;
  }

  const tmp = packFile(`${pack.file}.part`);
  if (tmp.exists) tmp.delete();
  try {
    await File.downloadFileAsync(`${contentBaseUrl}${pack.file}`, tmp, { idempotent: true });
  } catch {
    throw new ContentError('network', `Download failed: ${pack.file}`);
  }

  const digest = await tmp.digest('SHA-256');
  if (digest !== pack.sha256) {
    tmp.delete();
    throw new ContentError('invalid', `Fingerprint mismatch for ${pack.file}`);
  }
  if (target.exists) target.delete();
  await tmp.move(target);
  useContent.getState().markInstalled(pack.file, pack.sha256);
}

/** Installs packs one after another, reporting progress from 0 to 1. */
export async function installPacks(
  packs: PackFile[],
  onProgress: (done: number, total: number, current: string) => void,
): Promise<void> {
  for (let i = 0; i < packs.length; i++) {
    onProgress(i, packs.length, packs[i].file);
    await installPack(packs[i]);
  }
  onProgress(packs.length, packs.length, '');
}
