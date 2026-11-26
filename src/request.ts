import { readFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { generateText } from 'ai';

export interface RequestOptions {
  image: string;
  prompt: string;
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

  const region = process.env.AWS_REGION?.trim();
  if (!region) throw new Error(`Set AWS_REGION in ${envFile}.`);

  const model = (options.model ?? process.env.BEDROCK_MODEL_ID)?.trim();
  if (!model) throw new Error(`Pass --model or set BEDROCK_MODEL_ID in ${envFile}.`);

  const image = await readFile(options.image);
  if (!image.length) throw new Error('The image file is empty.');

  const bedrock = createAmazonBedrock({ apiKey, region });
  const { text } = await generateText({
    model: bedrock(model),
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', image },
          { type: 'text', text: options.prompt },
        ],
      },
    ],
  });

  return text;
}
