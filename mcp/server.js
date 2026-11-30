// cleaver-fair MCP server scaffold.
// Tools are added in later tasks. All fairness logic stays in ../kit/fair.js.
//
// STDOUT RULE: with the stdio transport, stdout carries protocol messages only.
// Never call console.log or process.stdout.write in this file. Use log() below.

import { pathToFileURL } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { cutAndChoose, describeCut, roundRobin, evaluateEF1, autoFillPlates, plateTotals, totalCost } from '../kit/fair.js';

export const SERVER_NAME = 'cleaver-fair';
export const SERVER_VERSION = '1.0.0';

// R6 limits
export const LIMITS = Object.freeze({
  maxItems: 100,
  maxItemLength: 200,
  maxValue: 1_000_000,
  minAgents: 1,
  maxAgents: 20,
});

// ---- logging (stderr only) ----

export function log(...parts) {
  const text = parts
    .map((p) => (typeof p === 'string' ? p : p instanceof Error ? (p.stack ?? p.message) : safeJson(p)))
    .join(' ');
  process.stderr.write(`[${SERVER_NAME}] ${text}\n`);
}

function safeJson(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

// ---- schemas (R6.2 to R6.6) ----

const itemSchema = z.union([
  z.string().min(1).max(LIMITS.maxItemLength),
  z.number().finite(),
]);

export const itemsSchema = z
  .array(itemSchema)
  .max(LIMITS.maxItems)
  .refine((items) => new Set(items).size === items.length, {
    message: 'items must not contain duplicates',
  });

const scoreSchema = z.number().finite().min(0).max(LIMITS.maxValue);

export const scoresSchema = z.array(scoreSchema);
export const flagsSchema = z.array(z.boolean());
export const costsPerAgentSchema = z
  .array(z.array(scoreSchema))
  .min(LIMITS.minAgents)
  .max(LIMITS.maxAgents);

function lengthIssue(ctx, path, expected) {
  ctx.addIssue({
    code: 'custom',
    path,
    message: `must have the same length as items (${expected})`,
  });
}

export const cutAndChooseInputSchema = z
  .strictObject({
    items: itemsSchema,
    ratingsA: scoresSchema,
    ratingsB: scoresSchema,
    splitByA: flagsSchema,
  })
  .superRefine((v, ctx) => {
    for (const key of ['ratingsA', 'ratingsB', 'splitByA']) {
      if (v[key].length !== v.items.length) lengthIssue(ctx, [key], v.items.length);
    }
  });

export const roundRobinInputSchema = z
  .strictObject({
    items: itemsSchema,
    costsPerAgent: costsPerAgentSchema,
  })
  .superRefine((v, ctx) => {
    v.costsPerAgent.forEach((row, i) => {
      if (row.length !== v.items.length) lengthIssue(ctx, ['costsPerAgent', i], v.items.length);
    });
  });

// One array of items per agent, in agent order.
export const bundlesSchema = z
  .array(z.array(itemSchema).max(LIMITS.maxItems))
  .min(LIMITS.minAgents)
  .max(LIMITS.maxAgents);

export const totalCostInputSchema = z
  .strictObject({
    items: itemsSchema,
    costsPerAgent: costsPerAgentSchema,
    bundles: bundlesSchema,
  })
  .superRefine((v, ctx) => {
    v.costsPerAgent.forEach((row, i) => {
      if (row.length !== v.items.length) lengthIssue(ctx, ['costsPerAgent', i], v.items.length);
    });
    if (v.bundles.length !== v.costsPerAgent.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['bundles'],
        message: `must have one array per agent (${v.costsPerAgent.length})`,
      });
    }
    const seen = new Set();
    let problem = null;
    v.bundles.forEach((bundle, a) => {
      bundle.forEach((item, k) => {
        if (!v.items.includes(item)) {
          ctx.addIssue({ code: 'custom', path: ['bundles', a, k], message: 'is not in items' });
        } else if (seen.has(item)) {
          problem = 'duplicate';
          ctx.addIssue({ code: 'custom', path: ['bundles', a, k], message: 'appears more than once' });
        }
        seen.add(item);
      });
    });
    if (!problem && v.items.some((item) => !seen.has(item))) {
      ctx.addIssue({ code: 'custom', path: ['bundles'], message: 'must hold every item exactly once' });
    }
  });

export const autoFillPlatesInputSchema = z.strictObject({
  ratings: z.array(scoreSchema).max(100),
  plateCount: z.number().int().min(1).max(LIMITS.maxAgents),
});

// ---- error formatting (R6.7) ----

// ['costsPerAgent', 1, 3] -> 'costsPerAgent[1][3]'
export function formatPath(path) {
  if (!path || path.length === 0) return 'input';
  let out = '';
  for (const seg of path) {
    if (typeof seg === 'number') out += `[${seg}]`;
    else out += out === '' ? String(seg) : `.${String(seg)}`;
  }
  return out;
}

// One line per problem: "<path>: <message>".
export function formatZodError(error) {
  const lines = [];
  for (const issue of error.issues) {
    if (issue.code === 'unrecognized_keys') {
      for (const key of issue.keys) {
        lines.push(`${formatPath([...issue.path, key])}: unknown argument`);
      }
    } else {
      lines.push(`${formatPath(issue.path)}: ${issue.message}`);
    }
  }
  return lines.join('\n');
}

// Shared by every tool. Returns { ok: true, data } or { ok: false, text }.
export function safeParse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, text: formatZodError(result.error) };
}

// ---- tool results ----

export function errorResult(text) {
  return { isError: true, content: [{ type: 'text', text }] };
}

// Structured result plus one JSON text block (R4.2, R5.4).
export function okResult(value) {
  return {
    structuredContent: value,
    content: [{ type: 'text', text: JSON.stringify(value) }],
  };
}

// Maps a thrown value to a tool error (R6.8, R6.9). Never leaks stacks or paths.
export function errorToResult(toolName, err) {
  if (err instanceof TypeError || err instanceof RangeError) {
    return errorResult(err.message);
  }
  log(`Internal error in ${toolName}:`, err);
  return errorResult(`Internal error in ${toolName}`);
}

// Wraps a handler: safeParse, then run, all inside one try (design, handler flow).
// `run(data)` returns the result value. The kit is only called after validation.
export function makeHandler(toolName, schema, run) {
  return async (args) => {
    try {
      const parsed = safeParse(schema, args);
      if (!parsed.ok) return errorResult(parsed.text);
      return okResult(run(parsed.data));
    } catch (err) {
      return errorToResult(toolName, err);
    }
  };
}

// ---- cut_and_choose (R4) ----

// The SDK validates against the registered schema before the handler runs, and its
// message has no field paths. So the registered shape is loose (names and
// descriptions for Kiro to show) and the strict zod schema runs in the handler.
const cutAndChooseShape = {
  items: z.unknown().describe(
    `Array of 0 to ${LIMITS.maxItems} distinct items, each a string of 1 to ${LIMITS.maxItemLength} characters or a finite number.`,
  ),
  ratingsA: z.unknown().describe(
    `Person A's dislike score for each item, same order as items. Higher is worse. Finite numbers from 0 to ${LIMITS.maxValue}.`,
  ),
  ratingsB: z.unknown().describe(
    `Person B's dislike score for each item, same order as items. Higher is worse. Finite numbers from 0 to ${LIMITS.maxValue}.`,
  ),
  splitByA: z.unknown().describe(
    'Array of booleans, same order as items. A puts each item on plate 1 (true) or plate 2 (false). B then picks a plate.',
  ),
};

export const CUT_AND_CHOOSE_DESCRIPTION =
  'Fair split of items between two people by cut and choose. Person A cuts the items into two plates, ' +
  'person B takes the plate B prefers. ratingsA and ratingsB are dislike scores: higher is worse, ' +
  'so each person wants the plate with the lower total. Returns { A, B, cut }, where A and B are the ' +
  'items each person gets and cut holds totalsA, totalsB (the dislike total of plate 1 and plate 2 for each person) and bPlate (the plate B took, 1 or 2).';

export function registerCutAndChoose(server) {
  const handler = makeHandler('cut_and_choose', cutAndChooseInputSchema, (v) => {
    const { A, B } = cutAndChoose(v.items, v.ratingsA, v.ratingsB, v.splitByA);
    const cut = describeCut(v.items, v.ratingsA, v.ratingsB, v.splitByA);
    return { A, B, cut };
  });
  server.registerTool(
    'cut_and_choose',
    {
      description: CUT_AND_CHOOSE_DESCRIPTION,
      inputSchema: z.object(cutAndChooseShape).passthrough(),
    },
    handler,
  );
}

// ---- round_robin (R5) ----

// Loose registered shape for the same reason as cut_and_choose.
const roundRobinShape = {
  items: z.unknown().describe(
    `Array of 0 to ${LIMITS.maxItems} distinct tasks, each a string of 1 to ${LIMITS.maxItemLength} characters or a finite number.`,
  ),
  costsPerAgent: z.unknown().describe(
    `Array of ${LIMITS.minAgents} to ${LIMITS.maxAgents} rows, one per agent. Each row has one cost per item, same order as items. ` +
    `Finite numbers from 0 to ${LIMITS.maxValue}. Lower is better. Row order is turn order.`,
  ),
};

export const ROUND_ROBIN_DESCRIPTION =
  'Fair split of tasks among several agents by round robin. Agents take turns in row order, ' +
  'and each picks the remaining task that costs it least. costsPerAgent is one row per agent, lower is better, ' +
  'row order is turn order. Returns { bundles, totals, ef1 }: bundles is [{ agent, tasks, totalCost }] in agent order ' +
  '(agent counts from 0, tasks in pick order), totals is each agent\'s total cost, and ef1 is { ef1, pairs } ' +
  '(envy-free up to one task, checked for every pair of agents).';

export function registerRoundRobin(server) {
  const handler = makeHandler('round_robin', roundRobinInputSchema, (v) => {
    const bundles = roundRobin(v.items, v.costsPerAgent);
    const { totals, ef1, pairs } = evaluateEF1(v.items, v.costsPerAgent, bundles);
    return {
      bundles: bundles.map((tasks, agent) => ({ agent, tasks, totalCost: totals[agent] })),
      totals,
      ef1: { ef1, pairs },
    };
  });
  server.registerTool(
    'round_robin',
    {
      description: ROUND_ROBIN_DESCRIPTION,
      inputSchema: z.object(roundRobinShape).passthrough(),
    },
    handler,
  );
}

// ---- auto_fill_plates ----
// Loose registered shape for the same reason as cut_and_choose.
const autoFillPlatesShape = {
  ratings: z.unknown().describe(
    `Array of 0 to 100 bite ratings (how much each bite is disliked), finite numbers from 0 to ${LIMITS.maxValue}.`,
  ),
  plateCount: z.unknown().describe(
    `Number of plates to fill, an integer from 1 to ${LIMITS.maxAgents}.`,
  ),
};

export const AUTO_FILL_PLATES_DESCRIPTION =
  'Fill plates evenly for the Cut, Pick, Own rule. Bites go in order of rating, highest first, ' +
  'each onto the plate with the lowest running total. Returns { plateOf, totals }: plateOf is the plate ' +
  'index (from 0) of each bite in input order, and totals is the rating total of each plate.';

export function registerAutoFillPlates(server) {
  const handler = makeHandler('auto_fill_plates', autoFillPlatesInputSchema, (v) => {
    const plateOf = autoFillPlates(v.ratings, v.plateCount);
    const totals = plateTotals(v.ratings, plateOf, v.plateCount);
    return { plateOf, totals };
  });
  server.registerTool(
    'auto_fill_plates',
    {
      description: AUTO_FILL_PLATES_DESCRIPTION,
      inputSchema: z.object(autoFillPlatesShape).passthrough(),
    },
    handler,
  );
}

// ---- total_cost ----
// Loose registered shape for the same reason as cut_and_choose.
const totalCostShape = {
  items: z.unknown().describe(
    `Array of 0 to ${LIMITS.maxItems} distinct tasks, each a string of 1 to ${LIMITS.maxItemLength} characters or a finite number.`,
  ),
  costsPerAgent: z.unknown().describe(
    `Array of ${LIMITS.minAgents} to ${LIMITS.maxAgents} rows, one per agent. Each row has one cost per item, same order as items. ` +
    `Finite numbers from 0 to ${LIMITS.maxValue}.`,
  ),
  bundles: z.unknown().describe(
    'Array with one array of items per agent, same order as costsPerAgent. Every item appears exactly once across all bundles.',
  ),
};

export const TOTAL_COST_DESCRIPTION =
  'Total cost of a split. For each agent, adds up that agent\'s cost for every item in its bundle. ' +
  'bundles holds one array of items per agent, in the same order as the rows of costsPerAgent, ' +
  'and every item must appear exactly once. Returns { perAgent, total }: perAgent is the cost each agent carries ' +
  'and total is the sum over all agents.';

export function registerTotalCost(server) {
  const handler = makeHandler('total_cost', totalCostInputSchema, (v) =>
    totalCost(v.items, v.costsPerAgent, v.bundles));
  server.registerTool(
    'total_cost',
    {
      description: TOTAL_COST_DESCRIPTION,
      inputSchema: z.object(totalCostShape).passthrough(),
    },
    handler,
  );
}

// ---- server ----

export function createServer() {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  registerCutAndChoose(server);
  registerRoundRobin(server);
  registerAutoFillPlates(server);
  registerTotalCost(server);
  return server;
}

export async function main() {
  // Guard against stray console.log calls corrupting the protocol stream.
  console.log = (...args) => log(...args);
  console.info = (...args) => log(...args);
  const server = createServer();
  await server.connect(new StdioServerTransport());
  log('running on stdio');
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  main().catch((err) => {
    log('fatal:', err);
    process.exit(1);
  });
}
