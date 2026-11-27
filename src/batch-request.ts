import { readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import type { StructuredResponse } from './output-schema.js';
import { createImageRequester, type RequestSettings } from './request.js';

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

export interface BatchRequestOptions extends RequestSettings {
  folder: string;
}

type BatchResult =
  | { image: string; text: string }
  | { image: string; output: StructuredResponse }
  | { image: string; error: string };

export async function* batchRequest(options: BatchRequestOptions, prod: boolean): AsyncGenerator<BatchResult> {
  const entries = await readdir(options.folder, { withFileTypes: true });
  const images = entries
    .filter(entry => entry.isFile() && IMAGE_EXTENSIONS.has(extname(entry.name).toLowerCase()))
    .map(entry => entry.name)
    .sort();

  if (images.length === 0) {
    throw new Error(`No PNG, JPEG, GIF, or WebP files found in ${options.folder}.`);
  }

  const requestImage = await createImageRequester(options, prod);
  for (const image of images) {
    let result: string | StructuredResponse;
    try {
      result = await requestImage(join(options.folder, image));
    } catch (error) {
      yield { image, error: error instanceof Error ? error.message : String(error) };
      continue;
    }
    yield typeof result === 'string' ? { image, text: result } : { image, output: result };
  }
}
