# Bedrock CLI

A TypeScript command-line tool that sends an image and a prompt to Amazon Bedrock through the Vercel AI SDK.

## Setup

Use Node.js 22 or newer. Run these commands from the project directory.

```sh
npm ci
npm run build
cp .env.example .env.local
```

Set `AWS_BEARER_TOKEN_BEDROCK` in `.env.local` to your [Amazon Bedrock API key](https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html). Set `AWS_REGION` and `BEDROCK_MODEL_ID` to a region and image-capable model or inference profile available to your AWS account.

## Send a request

```sh
npm start --silent -- request --image ./photo.png --prompt "Describe this image."
```

The command prints the model's text to standard output. Use `--model <id>` to override `BEDROCK_MODEL_ID` for a single request. The Converse API accepts PNG, JPEG, GIF, and WebP images, subject to the selected model's limits. [Bedrock image format reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_ImageBlock.html)

For production, create `.env.prod` from `.env.example` and fill in the production key, region, and model ID. Use `--prod` or set `NODE_ENV=production` to select that file. The CLI looks for the selected file in the current working directory. Existing shell variables take precedence over file values.

```sh
npm start --silent -- --prod request --image ./photo.png --prompt "Describe this image."
```

Run `npm start -- request --help` to see the command options. After building, you can run `npm link` to make the `bedrock-cli` command available directly.
