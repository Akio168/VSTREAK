// Runs the example requests against the real model, which costs money: by hand, and again when the prompt or the model
// changes. The requests go through the function's own handler, so it need not be deployed. All data here is made up.
//
// List and check them, without any network:  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON supabase/evals/assistant/run.mjs --list
// Run all, or those whose name holds a word:  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON supabase/evals/assistant/run.mjs [word]
//
// Needs Node 24, and MODEL_API_KEY in the environment; MODEL_BASE_URL, MODEL_NAME, MODEL_EXTRA_BODY and
// ASSISTANT_MAX_TOKENS are read as by the function. No .env file is loaded.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { wholeNumber } from '../../functions/_shared/env.ts';
import { readModelConfig, requestTools } from '../../functions/_shared/modelClient.ts';
import { assistant } from '../../functions/assistant/handler.ts';
import { readRequest } from '../../functions/assistant/request.ts';
import { requestOf, score } from './score.ts';

const json = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const { context, examples } = json('./cases.json');
const tools = json('./tools.json');

const args = process.argv.slice(2);
const list = args.includes('--list');
const word = args.find((a) => a !== '--list');
const chosen = word ? examples.filter((e) => e.name.includes(word)) : examples;
if (chosen.length === 0) throw new Error(`No example is called "${word}".`);

if (list) {
  for (const example of chosen) {
    const ok = readRequest(JSON.stringify(requestOf(example, context, tools))) !== null;
    console.log(`${ok ? '  ' : '! '}${example.name}`);
    if (!ok) process.exitCode = 1;
  }
  process.exit();
}

const env = (name) => process.env[name];
const config = readModelConfig(env);
if (!config) {
  console.error('Set MODEL_API_KEY in the environment first.');
  process.exit(1);
}
const maxTokens = wholeNumber(env, 'ASSISTANT_MAX_TOKENS', 2000);

let failed = 0;
for (const example of chosen) {
  const codes = [];
  const { status, body } = await assistant(JSON.stringify(requestOf(example, context, tools)), {
    reserve: async () => 1,
    ask: (messages, offered) => requestTools(config, { messages, tools: offered, maxTokens, timeoutMs: 45_000 }),
    newId: randomUUID,
    log: (code) => codes.push(code),
  });
  const problems = status === 200 ? score(example.expect, body) : [`no answer: ${codes.join(', ') || status}`];
  if (problems.length > 0) failed++;
  console.log(`\n${problems.length > 0 ? 'FAIL' : 'pass'}  ${example.name}`);
  for (const problem of problems) console.log(`      ${problem}`);
  for (const call of body.toolCalls ?? []) console.log(`      ${call.name} ${JSON.stringify(call.arguments)}`);
  if (body.text) console.log(`      "${body.text}"`);
}
console.log(`\n${chosen.length - failed} of ${chosen.length} passed with ${config.model}. Read the texts: only patterns were checked.`);
process.exitCode = failed > 0 ? 1 : 0;
