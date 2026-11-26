import { readFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { parseEnv } from 'node:util';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { generateText } from 'ai';

export interface RequestOptions {
  image: string;
  prompt: string;
  region?: string;
  model?: string;
}

export async function request(options: RequestOptions, prod: boolean): Promise<string> {
  if (!options.prompt.trim()) {
    throw new Error('The prompt must contain text.');
  }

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

  const image = await readFile(options.image);
  if (!image.length) throw new Error('The image file is empty.');

  const bedrock = createAmazonBedrock({ apiKey, region });
  const { text } = await generateText({
    model: bedrock(model),
    messages: [
      {
        role: 'user',
        content: [
          { type: 'file', data: image, mediaType: 'image' },
          { type: 'text', text: options.prompt },
        ],
      },
    ],
  });

  return text;
}
