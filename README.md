# Bedrock CLI

A TypeScript command-line tool that sends an image and a prompt to Amazon Bedrock through the Vercel AI SDK.

## Setup

Use Node.js 22 or newer. Run these commands from the project directory.

```sh
npm ci
npm run build
cp .env.example .env.local
```

Set `AWS_BEARER_TOKEN_BEDROCK` in `.env.local` to your Bedrock API key. [Amazon Bedrock API keys](https://docs.aws.amazon.com/bedrock/latest/userguide/api-keys.html)

`AWS_REGION` and `BEDROCK_MODEL_ID` are optional. The CLI reads their defaults from the shipped `.env.example`. Set either variable to use another region or image-capable model available to your AWS account.

## Send a request

```sh
npm start --silent -- request --image ./photo.png --prompt "Describe this image."
```

The command prints the model's text to standard output. Pass `--region <region>` or `--model <id>` to override the corresponding setting for one request. Each setting uses the CLI flag first, then the shell environment, then the selected env file, then `.env.example`.

The Converse API accepts PNG, JPEG, GIF, and WebP images, subject to the selected model's limits. [Bedrock image format reference](https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_ImageBlock.html)

For production, create `.env.prod` from `.env.example` and fill in the production key. Use `--prod` or set `NODE_ENV=production` to select that file. The CLI looks for the selected file in the current working directory. Existing shell variables take precedence over file values.

```sh
npm start --silent -- --prod request --image ./photo.png --prompt "Describe this image."
```

Run `npm start -- request --help` to see the command options. After building, you can run `npm link` to make the `bedrock-cli` command available directly.

## Send a batch of requests

```sh
npm start --silent -- batch-request --folder ./photos --prompt "Describe this image."
```

The command sends one independent request per PNG, JPEG, GIF, or WebP file in the folder. It matches extensions case-insensitively and skips subfolders and other file types. Use `--concurrency <count>` to change the limit for one run. `--region`, `--model`, and `--prod` work the same way as for `request`.

Set `DEFAULT_BATCH_CONCURRENCY` to a positive safe integer to change the default. The CLI uses `--concurrency` first, then looks for `DEFAULT_BATCH_CONCURRENCY` in the shell environment, the selected `.env.local` or `.env.prod`, and `.env` in the current directory. If the environment setting is missing or invalid, requests run one at a time.

Standard output contains one JSON object per line in filename order, with the filename under `image` and the model response under `text`. If a request fails, its line contains `error` in place of `text`. The command processes the remaining files and exits with status `1` if any file failed. A folder with no eligible images also exits with status `1`.

## Read the prompt from a file

```sh
npm start --silent -- request --image ./photo.png --prompt-file ./prompt.txt
npm start --silent -- batch-request --folder ./photos --prompt-file ./prompt.txt
```

Both commands require `--prompt` or `--prompt-file`. When both are supplied, the CLI uses the UTF-8 file contents, including line breaks, as the prompt. An unreadable or blank prompt file exits with an error.

## Return structured JSON

Pass `--output-schema <path>` to either command. Use a local JSON Schema Draft 7 file with `"type": "object"` at the root and keywords supported by your Bedrock model. The CLI reads and compiles the schema before sending any model requests and validates each response against it.

The CLI retries invalid structured model output once. `request` prints the validated JSON object on success or a JSON object with an `error` field on failure. `batch-request` prints one JSON object per image with `image` and `output` fields on success or `image` and `error` fields on failure, and continues processing. Both commands exit with status `1` if a request fails.

The defect-detection example returns a `boxes` array with integer corner coordinates from `0` to `1000`, relative to the full image and measured from the top-left corner. An empty array represents no visible defects. The schema checks coordinate bounds. Use downstream checks for corner ordering and localization accuracy.

```sh
npm start --silent -- request --image ./photo.png \
  --prompt-file ./examples/detect-defects.txt --output-schema ./examples/defects.schema.json
```

## Save annotated images

Add `--post-processor draw-boxes` to `request` or `batch-request` to draw red rectangles after each successful model response.

```sh
npm start --silent -- batch-request --folder ./photos \
  --prompt-file ./examples/detect-defects.txt \
  --output-schema ./examples/defects.schema.json \
  --post-processor draw-boxes
```

The processor accepts a structured response or plain JSON text with a `boxes` array. It draws boxes in the displayed orientation of the image and annotates the first frame for animated images. An empty array saves a byte-for-byte copy.

Both commands send the source image and prompt to Bedrock. The post-processor draws and saves the copies locally in a new `Output/run-<id>/` directory, using the original filenames. Saved paths go to stderr so stdout retains the model response format. A post-processing failure is reported as an image error, and a batch continues processing the other images.
