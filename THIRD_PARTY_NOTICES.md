# Third-party notices

Survai itself is licensed under the MIT License (see [`LICENSE`](./LICENSE)).
This file records third-party code redistributed or adapted in this repository,
plus notable runtime model licenses that affect redistribution.

## Compatibility summary (OSS-friendly)

| Component | License (typical) | Notes |
| --- | --- | --- |
| Survai application code | MIT | This repo |
| Kiranism dashboard starter (adapted UI) | MIT | See below |
| FastAPI / Next.js / most npm & PyPI deps | MIT / Apache-2.0 / BSD | Verify with your lockfile before redistribution |
| `BAAI/bge-small-en-v1.5` embeddings | MIT (model card) | Downloaded at runtime via FastEmbed; not vendored in-repo |
| Google `google-genai` client | Apache-2.0 | Optional; needs your own API key |
| CfA / Bedrock model access | Provider terms | Not redistributed; self-hosters supply their own keys |

Always confirm current upstream licenses when you ship a binary image that
**vendors** model weights or fonts.

## Kiranism shadcn dashboard (frontend UI starter)

Portions of `frontend/` are adapted from the [Kiranism Next.js Shadcn
Dashboard](https://github.com/Kiranism/next-shadcn-dashboard-starter) starter.

```
MIT License

Copyright (c) 2023 Kiranism

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## BAAI / bge-small-en-v1.5 (org assistant embeddings)

Survai’s default local embedding model is
[`BAAI/bge-small-en-v1.5`](https://huggingface.co/BAAI/bge-small-en-v1.5),
loaded through FastEmbed. Weights are **not** committed to this repository.
As of the project’s last review, the Hugging Face model card lists an
**MIT** license — confirm on the model card before bundling weights into a
public Docker image or release artifact.

## Optional AI providers

- **Code for Africa AI sandbox / Bedrock aliases** — access and model use are
  governed by CfA / cloud-provider terms. Survai only stores configuration
  hooks (`CFA_SANDBOX_*`).
- **Google Gemini** — governed by Google AI / Gemini API terms. Survai only
  stores configuration hooks (`GEMINI_*`).
