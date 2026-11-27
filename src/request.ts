import { readFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { parseEnv } from 'node:util';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { generateText, NoObjectGeneratedError } from 'ai';
import { loadOutputSchema, type StructuredResponse } from './output-schema.js';

export interface RequestSettings {
  prompt?: string;
  promptFile?: string;
  outputSchema?: string;
  region?: string;
  model?: string;
}

export interface RequestOptions extends RequestSettings {
  image: string;
}

export async function request(options: RequestOptions, prod: boolean): Promise<string | StructuredResponse> {
  const requestImage = await createImageRequester(options, prod);
  return requestImage(options.image);
}

export async function createImageRequester(options: RequestSettings, prod: boolean) {
  const prompt = options.promptFile === undefined
    ? options.prompt
    : await readFile(options.promptFile, 'utf8');
  if (prompt === undefined) {
    throw new Error('Pass --prompt <text> or --prompt-file <path>.');
  }
  if (!prompt.trim()) {
    throw new Error('The prompt must contain text.');
  }

  const output = options.outputSchema === undefined ? undefined : await loadOutputSchema(options.outputSchema);
  const envFile = prod ? '.env.prod' : '.env.local';
  try {
    loadEnvFile(envFile);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const apiKey = process.env.AWS_BEARER_TOKEN_BEDROCK?.trim();
  if (!apiKey) throw new Error(`Set AWS_BEARER_TOKEN_BEDROCK in ${envFile}.`);

  const defaults = parseEnv(await readFile(new URL('../.env.example', import.meta.url), 'utf8'));
  const region = options.region?.trim() || process.env.AWS_REGION?.trim() || defaults.AWS_REGION?.trim();
  const model = options.model?.trim() || process.env.BEDROCK_MODEL_ID?.trim() || defaults.BEDROCK_MODEL_ID?.trim();
  if (!region || !model) {
    throw new Error('Specify an AWS region and Bedrock model with flags or env settings.');
  }

  const languageModel = createAmazonBedrock({ apiKey, region })(model);
  return async (imagePath: string): Promise<string | StructuredResponse> => {
    const image = await readFile(imagePath);
    if (!image.length) throw new Error('The image file is empty.');

    const generate = (instruction: string, maxOutputTokens?: number) => generateText({
      model: languageModel,
      output,
      maxOutputTokens,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'file', data: image, mediaType: 'image' },
            { type: 'text', text: instruction },
          ],
        },
      ],
    });

    try {
      const result = await generate(prompt);
      return output ? result.output : result.text;
    } catch (error) {
      if (!output || !NoObjectGeneratedError.isInstance(error)) throw error;

      const maxOutputTokens = error.finishReason === 'length'
        ? Math.max(4096, (error.usage?.outputTokens ?? 0) * 2)
        : undefined;
      const retry = await generate(
        `${prompt}\n\nReturn one complete JSON object matching the output schema, with no surrounding text.`,
        maxOutputTokens,
      );
      return retry.output;
    }
  };
}
