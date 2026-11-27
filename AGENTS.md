# Project purpose

Build a TypeScript CLI demo for Amazon Bedrock through the Vercel AI SDK that is safe to publish. Use it to demonstrate a range of model-supported inputs and outputs. Document the formats each command accepts, the model capabilities it requires, and the output it produces.

## Keep the demo generic

- Build reusable capabilities around input formats, output formats, and Bedrock features. Keep application-specific prompts, schemas, and sample workflows in `examples/`.
- Let callers supply inputs, prompts, schemas, and relevant options. Keep the AWS region and model configurable through the existing CLI and environment settings. Use public model IDs for documented defaults.
- Keep post-processing optional and reusable. Document the data it expects and where it writes outputs. Preserve the CLI's stdout format for piping and automation, with diagnostics on stderr.
- Prefer the existing CLI and SDK integration. Document new options and model limitations, and give runnable examples with safe sample data.

## Keep the repository safe to publish

- Keep credentials, real environment files, AWS account IDs, private resource identifiers, and internal URLs out of Git. Use shell environment variables or ignored local configuration for credentials, and leave secret values blank in `.env.example`.
- Keep private prompts, schemas, datasets, images, logs, and generated outputs in ignored local paths. Commit only synthetic examples or assets cleared for public redistribution. Record the source and required attribution for third-party assets.
- Keep credentials and raw request or response payloads out of diagnostics. Make it clear in the README which input data each command sends to Bedrock and which artifacts it saves locally.
- Review the staged diff and intended branch history for secrets and private material before publishing. Ignore rules only prevent new accidental tracking. If a secret enters Git history, revoke or rotate it and remove it from the history intended for publication.
- For local checks, run `npm run build` and exercise changed CLI paths with safe inputs. Use synthetic data for any live Bedrock smoke test.
