import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import type { StructuredResponse } from './output-schema.js';

interface PostProcessorInput {
  response: string | StructuredResponse;
  image: Buffer;
  destination: string;
}

type PostProcessor = (input: PostProcessorInput) => Promise<void>;

function isCoordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1000;
}

function readBoxes(response: string | StructuredResponse) {
  let output: unknown = response;
  if (typeof response === 'string') {
    try {
      output = JSON.parse(response);
    } catch (error) {
      throw new Error('Expected the model response to be a JSON object.', { cause: error });
    }
  }
  if (!output || typeof output !== 'object' || !('boxes' in output) || !Array.isArray(output.boxes)) {
    throw new Error('Expected a boxes array in the model response.');
  }

  return output.boxes.map((box: unknown, index: number) => {
    if (!box || typeof box !== 'object') throw new Error(`Box ${index + 1} must be an object.`);
    const { xMin, yMin, xMax, yMax } = box as Record<string, unknown>;
    if (!isCoordinate(xMin) || !isCoordinate(yMin) || !isCoordinate(xMax) || !isCoordinate(yMax)) {
      throw new Error(`Box ${index + 1} must have integer coordinates from 0 to 1000.`);
    }
    if (xMin >= xMax || yMin >= yMax) throw new Error(`Box ${index + 1} must have positive width and height.`);
    return { xMin, yMin, xMax, yMax };
  });
}

const drawBoxes: PostProcessor = async ({ response, image, destination }) => {
  const boxes = readBoxes(response);
  if (boxes.length === 0) {
    await writeFile(destination, image, { flag: 'wx' });
    return;
  }

  const { default: sharp } = await import('sharp');
  const source = sharp(image, { autoOrient: true, pages: 1 });
  const { autoOrient: { width, height }, format } = await source.metadata();
  if (!format) throw new Error('Could not identify the source image format.');

  const rectangles = boxes.map(({ xMin, yMin, xMax, yMax }) => {
    const x = xMin * width / 1000;
    const y = yMin * height / 1000;
    const boxWidth = (xMax - xMin) * width / 1000;
    const boxHeight = (yMax - yMin) * height / 1000;
    return `<rect x="${x}" y="${y}" width="${boxWidth}" height="${boxHeight}"/>`;
  });
  const overlay = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">`
      + `<g fill="none" stroke="red" stroke-width="2">${rectangles.join('')}</g></svg>`,
  );
  const annotated = await source.composite([{ input: overlay }]).toFormat(format).toBuffer();
  await writeFile(destination, annotated, { flag: 'wx' });
};

const processors = new Map<string, PostProcessor>([['draw-boxes', drawBoxes]]);

export async function preparePostProcessor(name: string) {
  const processor = processors.get(name);
  if (!processor) {
    throw new Error(`Unknown post-processor ${JSON.stringify(name)}. Available: ${[...processors.keys()].join(', ')}.`);
  }

  const outputDirectory = resolve('Output');
  await mkdir(outputDirectory, { recursive: true });
  const runDirectory = await mkdtemp(join(outputDirectory, 'run-'));

  return async (imagePath: string, image: Buffer, response: string | StructuredResponse): Promise<string> => {
    const destination = join(runDirectory, basename(imagePath));
    try {
      await processor({ response, image, destination });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Post-processor ${name} failed for ${JSON.stringify(basename(imagePath))}. ${message}`, { cause: error });
    }
    return destination;
  };
}
