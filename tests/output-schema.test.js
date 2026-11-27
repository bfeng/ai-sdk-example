import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createAmazonBedrock } from '@ai-sdk/amazon-bedrock';
import { generateText } from 'ai';
import { fetchStructuredOutput, loadOutputSchema } from '../dist/output-schema.js';

const output = await loadOutputSchema(fileURLToPath(new URL('../examples/defects.schema.json', import.meta.url)));
const kimi = 'us.moonshotai.kimi-k3.1';
const mistral = 'mistral.mistral-large-3-675b-instruct';
const emptyResult = { boxes: [] };
const detectedResult = { boxes: [{ xMin: 100, yMin: 200, xMax: 300, yMax: 400 }] };

function jsonTool(toolUseId, input) {
  return { toolUse: { toolUseId, name: 'json', input } };
}

function generateWithResponse(t, modelId, content, stopReason = 'tool_use') {
  t.mock.method(globalThis, 'fetch', async () => Response.json({
    output: { message: { role: 'assistant', content } },
    stopReason,
    usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 },
    metrics: { latencyMs: 1 },
  }));

  const bedrock = createAmazonBedrock({ region: 'us-east-1', apiKey: 'test-key', fetch: fetchStructuredOutput });
  return generateText({ model: bedrock(modelId), output, prompt: 'Return a detection result.', maxRetries: 0 });
}

test('parses the JSON tool result when Kimi also returns a JSON text block', async t => {
  const result = await generateWithResponse(t, kimi, [
    { text: JSON.stringify(emptyResult) },
    jsonTool('tool-result', detectedResult),
  ]);
  assert.deepEqual(result.output, detectedResult);
});

test('parses the final JSON tool result when Mistral calls the tool twice', async t => {
  const result = await generateWithResponse(t, mistral, [
    jsonTool('first-result', emptyResult),
    jsonTool('final-result', detectedResult),
  ]);
  assert.deepEqual(result.output, detectedResult);
});

test('rejects an invalid final JSON tool result even when an earlier result is valid', async t => {
  await assert.rejects(generateWithResponse(t, mistral, [
    jsonTool('first-result', detectedResult),
    jsonTool('final-result', { boxes: 'invalid' }),
  ]), /response did not match schema/);
});

test('rejects truncated JSON when no tool result is available', async t => {
  await assert.rejects(generateWithResponse(t, kimi, [
    { text: '{"boxes": []' },
  ], 'max_tokens'), /could not parse the response/);
});
