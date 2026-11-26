#!/usr/bin/env node
import { Command } from 'commander';
import { request, type RequestOptions } from './request.js';

const program = new Command()
  .name('bedrock-cli')
  .description('Run Amazon Bedrock requests from the command line.')
  .option('--prod', 'Load .env.prod instead of .env.local')
  .showHelpAfterError();

program
  .command('request')
  .description('Send a local image and a prompt to an Amazon Bedrock model.')
  .requiredOption('-i, --image <path>', 'Path to the image file')
  .requiredOption('-p, --prompt <text>', 'Prompt to send with the image')
  .option('-r, --region <region>', 'AWS region for the request')
  .option('-m, --model <id>', 'Bedrock model or inference profile ID')
  .action(async (options: RequestOptions, command: Command) => {
    const { prod } = command.optsWithGlobals<{ prod?: boolean }>();
    const text = await request(options, prod || process.env.NODE_ENV === 'production');
    process.stdout.write(`${text}\n`);
  });

try {
  await program.parseAsync();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Error: ${message}`);
  process.exitCode = 1;
}
