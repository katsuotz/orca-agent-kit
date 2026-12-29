import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';

const models = [
  {
    dir: 'bge',
    source: 'onnx-community/bge-m3-ONNX/resolve/25b9af8e87a38eb120cfe87125383677b9cd309e',
    files: {
      'onnx/model_int8.onnx': '2237f770aad5c71bbc1fc2d361a57f9a37400574cc9eff32626f0cdb49234730',
      'tokenizer.json': '249df0778f236f6ece390de0de746838ef25b9d6954b68c2ee71249e0a9d8fd4',
      'tokenizer_config.json': 'b87c8703482b0300d3da30e201519aa641f6a450f5eb5bf1e624afbf70c74d80',
    },
  },
  {
    dir: 'mmarco',
    source: 'cross-encoder/mmarco-mMiniLMv2-L12-H384-v1/resolve/1427fd652930e4ba29e8149678df786c240d8825',
    files: {
      'onnx/model_qint8_avx512_vnni.onnx': '1825907d6c1a9001ff78124780bbde20a614a8c3df3b63409cf3c72c6fe5c8b4',
      'tokenizer.json': '62c24cdc13d4c9952d63718d6c9fa4c287974249e16b7ade6d5a85e7bbb75626',
      'tokenizer_config.json': 'e7fbfbfa6347b4e414c1cee50d142e2c2f9a895dad68b068ae83a8b564c3837e',
    },
  },
];

async function verify(file, expected) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest('hex') !== expected) throw Error(`Checksum mismatch: ${file}`);
}

for (const { dir, source, files } of models) {
  const root = new URL(`models/${dir}/`, import.meta.url);
  mkdirSync(root, { recursive: true });
  for (const [path, expected] of Object.entries(files)) {
    const name = path.split('/').at(-1);
    const file = new URL(name, root);
    if (existsSync(file)) {
      await verify(file, expected);
    } else {
      const part = new URL(`${name}.${process.pid}.part`, root);
      const response = await fetch(`https://huggingface.co/${source}/${path}`);
      if (!response.ok) throw Error(`${path}: HTTP ${response.status}`);
      try {
        await pipeline(response.body, createWriteStream(part, { flags: 'wx' }));
        await verify(part, expected);
        renameSync(part, file);
      } finally {
        rmSync(part, { force: true });
      }
    }
    console.log(`Verified ${dir}/${name}`);
  }
}
