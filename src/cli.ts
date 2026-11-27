#!/usr/bin/env node
import { Command } from 'commander';
import { batchRequest, DEFAULT_BATCH_CONCURRENCY, type BatchRequestOptions } from './batch-request.js';
import { request, type RequestOptions } from './request.js';

const program = new Command()
  .name('bedrock-cli')
  .description('Run Amazon Bedrock requests from the command line.')
  .option('--prod', 'Load .env.prod instead of .env.local')
  .showHelpAfterError();

function reportArtifact(path: string) {
  console.error(`Saved ${JSON.stringify(path)}`);
}

program
  .command('request')
  .description('Send a local image and a prompt to an Amazon Bedrock model.')
  .requiredOption('-i, --image <path>', 'Path to the image file')
  .option('-p, --prompt <text>', 'Prompt to send with the image')
  .option('--prompt-file <path>', 'Read the prompt from a UTF-8 file (overrides --prompt)')
  .option('--output-schema <path>', 'Return JSON validated against a Draft 7 schema file')
  .option('--post-processor <name>', 'Process the response and image after a request (draw-boxes)')
  .option('-r, --region <region>', 'AWS region for the request')
  .option('-m, --model <id>', 'Bedrock model or inference profile ID')
  .action(async (options: RequestOptions, command: Command) => {
    const { prod } = command.optsWithGlobals<{ prod?: boolean }>();
    try {
      const result = await request(options, prod || process.env.NODE_ENV === 'production', reportArtifact);
      process.stdout.write(`${typeof result === 'string' ? result : JSON.stringify(result)}\n`);
    } catch (error) {
      if (options.outputSchema === undefined) throw error;
      const message = error instanceof Error ? error.message : String(error);
      process.stdout.write(`${JSON.stringify({ error: message })}\n`);
      process.exitCode = 1;
    }
  });

program
  .command('batch-request')
  .description('Send the same prompt to Amazon Bedrock for each image in a folder.')
  .requiredOption('-f, --folder <path>', 'Folder containing image files')
  .option('--concurrency <count>', `Maximum simultaneous image requests (default: ${DEFAULT_BATCH_CONCURRENCY}, configurable via DEFAULT_BATCH_CONCURRENCY)`)
  .option('-p, --prompt <text>', 'Prompt to send with each image')
  .option('--prompt-file <path>', 'Read the prompt from a UTF-8 file (overrides --prompt)')
  .option('--output-schema <path>', 'Return JSON validated against a Draft 7 schema file')
  .option('--post-processor <name>', 'Process the response and image after each request (draw-boxes)')
  .option('-r, --region <region>', 'AWS region for the requests')
  .option('-m, --model <id>', 'Bedrock model or inference profile ID')
  .action(async (options: BatchRequestOptions, command: Command) => {
    const { prod } = command.optsWithGlobals<{ prod?: boolean }>();
    for await (const result of batchRequest(options, prod || process.env.NODE_ENV === 'production', reportArtifact)) {
      process.stdout.write(`${JSON.stringify(result)}\n`);
      if ('error' in result) process.exitCode = 1;
    }
  });

try {
  await program.parseAsync();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Error: ${message}`);
  process.exitCode = 1;
}
