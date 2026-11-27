import { readFile } from 'node:fs/promises';
import { jsonSchema, Output } from 'ai';
import { Ajv } from 'ajv';
import type { JSONSchema7 } from 'json-schema';

export type StructuredResponse = Record<string, unknown>;

export const fetchStructuredOutput: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (!response.ok) return response;

  const body = await response.clone().json().catch(() => undefined) as {
    stopReason?: string;
    output?: { message?: { content?: { text?: unknown; toolUse?: { name?: string } }[] } };
  } | undefined;
  const message = body?.output?.message;
  const content = message?.content;
  if (body?.stopReason !== 'tool_use' || !message || !Array.isArray(content)) return response;

  const tools = content.filter(part => part?.toolUse != null);
  const finalTool = tools.at(-1);
  if (!finalTool || tools.some(part => part.toolUse?.name !== 'json')) return response;

  // The adapter concatenates text and JSON tool inputs. Keep the final tool
  // result as the single object the SDK will parse and validate.
  const normalizedContent = content.filter(part =>
    part === finalTool || (part?.toolUse == null && typeof part?.text !== 'string'),
  );
  if (normalizedContent.length === content.length) return response;

  message.content = normalizedContent;
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  await response.body?.cancel();
  return Response.json(body, { status: response.status, statusText: response.statusText, headers });
};

export async function loadOutputSchema(path: string) {
  try {
    const schema: unknown = JSON.parse(await readFile(path, 'utf8'));
    if (!schema || typeof schema !== 'object' || !('type' in schema) || schema.type !== 'object') {
      throw new Error('The schema must declare "type": "object" at the root.');
    }

    const definition = schema as JSONSchema7;
    const ajv = new Ajv({ strictTypes: false, strictTuples: false, allErrors: true });
    const validate = ajv.compile<StructuredResponse>(definition);
    if ('$async' in validate && validate.$async) {
      throw new Error('The schema must use synchronous validation.');
    }

    return Output.object({
      schema: jsonSchema(definition, {
        validate: value => validate(value)
          ? { success: true, value }
          : { success: false, error: new Error(ajv.errorsText(validate.errors)) },
      }),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not load output schema ${JSON.stringify(path)}. ${message}`, { cause: error });
  }
}
