import { readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { parseEnv } from 'node:util';
import type { StructuredResponse } from './output-schema.js';
import { createImageRequester, type RequestSettings } from './request.js';

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);
export const DEFAULT_BATCH_CONCURRENCY = 1;

export interface BatchRequestOptions extends RequestSettings {
  folder: string;
  concurrency?: string;
}

type BatchResult =
  | { image: string; text: string }
  | { image: string; output: StructuredResponse }
  | { image: string; error: string };

function parseBatchConcurrency(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value)) return undefined;
  const concurrency = Number(value);
  return Number.isSafeInteger(concurrency) && concurrency > 0 ? concurrency : undefined;
}

async function loadBatchConcurrency(): Promise<number> {
  let value = process.env.DEFAULT_BATCH_CONCURRENCY;
  if (value === undefined) {
    try {
      value = parseEnv(await readFile('.env', 'utf8')).DEFAULT_BATCH_CONCURRENCY;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return parseBatchConcurrency(value) ?? DEFAULT_BATCH_CONCURRENCY;
}

export async function* batchRequest(
  options: BatchRequestOptions,
  prod: boolean,
  onArtifact?: (path: string) => void,
): AsyncGenerator<BatchResult> {
  const concurrencyOverride = parseBatchConcurrency(options.concurrency);
  if (options.concurrency !== undefined && concurrencyOverride === undefined) {
    throw new Error('--concurrency must be a positive safe integer.');
  }
  const entries = await readdir(options.folder, { withFileTypes: true });
  const images = entries
    .filter(entry => entry.isFile() && IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase()))
    .map(entry => entry.name)
    .sort();

  if (images.length === 0) {
    throw new Error(`No PNG, JPEG, GIF, or WebP files found in ${options.folder}.`);
  }

  const requestImage = await createImageRequester(options, prod, onArtifact);
  const concurrency = concurrencyOverride ?? await loadBatchConcurrency();
  const completed = new Map<number, BatchResult>();
  let resultReady = Promise.withResolvers<void>();
  let nextIndex = 0;
  let stopped = false;

  async function worker() {
    while (!stopped && nextIndex < images.length) {
      const index = nextIndex++;
      const image = images[index];
      let result: BatchResult;
      try {
        const response = await requestImage(join(options.folder, image));
        result = typeof response === 'string' ? { image, text: response } : { image, output: response };
      } catch (error) {
        result = { image, error: error instanceof Error ? error.message : String(error) };
      }
      completed.set(index, result);
      resultReady.resolve();
    }
  }

  const workers = Promise.all(Array.from({ length: Math.min(concurrency, images.length) }, worker));
  try {
    for (let index = 0; index < images.length; index++) {
      let result = completed.get(index);
      while (result === undefined) {
        resultReady = Promise.withResolvers<void>();
        await resultReady.promise;
        result = completed.get(index);
      }
      completed.delete(index);
      yield result;
    }
  } finally {
    stopped = true;
    await workers;
  }
}
