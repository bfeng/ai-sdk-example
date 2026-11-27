import { readFile } from 'node:fs/promises';
import { jsonSchema, Output } from 'ai';
import { Ajv } from 'ajv';
import type { JSONSchema7 } from 'json-schema';

export type StructuredResponse = Record<string, unknown>;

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
