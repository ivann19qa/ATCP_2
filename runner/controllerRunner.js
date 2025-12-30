#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createLogger } from './logger.js';
import { loadControllers } from './controllerLoader.js';
import { resolveFromRepo } from '../lib/common/env.js';
import { writeJson } from './artifacts.js';

const __filename = fileURLToPath(import.meta.url);

function parseArgs(argv) {
  const args = { endpointId: null, out: null, body: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--endpoint' || a === '-e') { args.endpointId = argv[++i]; continue; }
    if (a === '--out' || a === '-o')     { args.out = argv[++i]; continue; }
    if (a === '--body' || a === '-b')    { args.body = argv[++i]; continue; }
  }
  return args;
}

(async () => {
  const args = parseArgs(process.argv);
  if (!args.endpointId) {
    console.error('Usage: node controllerRunner.js -e <endpointId> [-b \'{"foo":"bar"}\'] [-o result.json]');
    process.exit(2);
  }

  const logger = createLogger({});
  logger.info(`Running endpoint: ${args.endpointId}`);

  // 1. загружаем контроллеры
  await loadControllers();

  // 2. получаем endpoint
  const { getEndpointById } = await import('./endpointRegistry.js');
  const ep = await getEndpointById(args.endpointId);
  if (!ep) throw new Error(`Endpoint not found: ${args.endpointId}`);

  // 3. готовим аргументы
  let callArg = {};
  if (args.body) {
    try { callArg = JSON.parse(args.body); }
    catch (e) { throw new Error('Body is not valid JSON'); }
  }

  // 4. вызываем
  const started = Date.now();
  const result = await ep.execute(callArg);
  const durationMs = Date.now() - started;

  // 5. вывод
  const clean = result?.response ?? result;
  delete clean.request;
  console.log(JSON.stringify(clean, null, 2));

  // 6. сохраняем артефакт
  const outFile = args.out
    ? (path.isAbsolute(args.out) ? args.out : resolveFromRepo(args.out))
    : resolveFromRepo('artifacts', `ctrl_${args.endpointId}_${Date.now()}.json`);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  writeJson(outFile, clean);
  logger.info(`Result saved to ${outFile} (${durationMs} ms)`);
})().catch(err => {
  console.error('Controller run failed:', err.message);
  process.exitCode = 1;
});