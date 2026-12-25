<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/leap-ai/text-to-3d/main/artwork/mobile-dark.webp">
  <source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/leap-ai/text-to-3d/main/artwork/mobile.webp">
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/leap-ai/text-to-3d/main/artwork/desktop-dark.webp">
  <img src="https://raw.githubusercontent.com/leap-ai/text-to-3d/main/artwork/desktop.webp" width="100%" alt="Text to 3D. A brass gramophone from the Leap Meshy 6 gallery.">
</picture>

# Text to 3D with TypeScript and the Leap API

[See the brass gramophone turn on Leap](https://www.tryleap.ai/models/meshy/meshy-6-text?utm_source=github&utm_medium=referral&utm_campaign=leap_examples&utm_content=text-to-3d_gallery). Try a local mesh first. Then check the price of your own prompt, run Meshy 6 and save the GLB for Blender.

[Use this template](https://github.com/leap-ai/text-to-3d/generate) · [Meshy 6 setup](https://www.tryleap.ai/docs/examples/github?utm_source=github&utm_medium=referral&utm_campaign=leap_examples&utm_content=text-to-3d_docs#text-to-3d-with-meshy-6) · [Meshy 6 models](https://www.tryleap.ai/models/meshy/meshy-6-text?utm_source=github&utm_medium=referral&utm_campaign=leap_examples&utm_content=text-to-3d_product) · [Get an API key](https://app.tryleap.ai/go/api?utm_source=github&utm_medium=referral&utm_campaign=leap_examples&utm_content=text-to-3d_readme)

## Open a sample mesh offline

Node.js 24.2 or later builds a crystal from the included data. You need no API key or extra packages. [Make your own GLB](#make-your-own-glb) with a workspace key. Quotes are free. A successful run uses paid credit.

```sh
git clone https://github.com/leap-ai/text-to-3d.git
cd text-to-3d
node mesh.mts sample
node --test mesh.test.mts
```

In Blender, choose **File → Import → glTF 2.0**. Open `jade.glb` and switch to Material Preview. You should see a green crystal with twelve triangular faces. [sample.mts](sample.mts) builds this file offline. The gramophone in the header is a separate example from Leap.

## Check the model

This curl request reads the public catalog without a key. Check the model status and the price per output before you proceed.

```sh
curl -fsS https://api.tryleap.ai/v1/public/models/meshy/meshy-6-text \
  | jq '{id, status, pricing, prompt: .input_schema.properties.prompt.maxLength}'
```

For a free quote, set `LEAP_API_KEY` in your local shell with a key that has read access. Keep it out of source control and browser code. The CLI reads the environment directly. The quote sends the prompt to Leap. Avoid private details in shell history.

```sh
node mesh.mts quote "A vintage gramophone with a flared brass horn and a walnut base"
```

## Make your own GLB

**A successful generation spends credit.** Use a key with generation read and write access. The CLI asks you to type `GENERATE` after it shows the quote. It checks the price again and stops if it changed. The quote is an estimate. It does not lock the price.

```sh
node mesh.mts generate "A vintage gramophone with a flared brass horn and a walnut base"
```

Keep the resume command that the CLI prints. It reads the same run and gets a fresh download link. If the connection fails before you get an ID, check your runs in Leap before you start another one. A second invocation creates a new request.

The script saves the first self-contained GLB up to 128 MiB as `model.glb`. It checks the header and mesh list. It refuses to overwrite files. Use the same import steps as above. Remove local GLBs when you finish. This does not remove results from your Leap workspace.

[How polling and retries work](https://www.tryleap.ai/docs/generations) · [Rig a character](https://www.tryleap.ai/docs/examples/rig-and-animate-3d) · [More examples](https://github.com/leap-ai)

The tests simulate quotes, job status and downloads. They never start a paid run. [MIT](LICENSE) covers the code and crystal. The header uses Leap's public Meshy 6 catalog artwork.

[Leap API and MCP](https://www.tryleap.ai/developers?utm_source=github&utm_medium=referral&utm_campaign=leap_examples&utm_content=text-to-3d_developers)
