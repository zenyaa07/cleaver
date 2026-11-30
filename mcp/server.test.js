import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fc from 'fast-check';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { z } from 'zod';
import { createServer, makeHandler, LIMITS } from './server.js';
import { cutAndChoose, describeCut, roundRobin, evaluateEF1, totalCost } from '../kit/fair.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const serverPath = path.join(here, 'server.js');

async function connect() {
  const server = createServer();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverT), client.connect(clientT)]);
  return { server, client };
}

let ctx;
beforeEach(async () => {
  ctx = await connect();
});
afterEach(async () => {
  await ctx.client.close();
  await ctx.server.close();
});

const call = (name, args) => ctx.client.callTool({ name, arguments: args });
const textOf = (res) => res.content.map((c) => c.text).join('\n');

const validCut = {
  items: ['a', 'b', 'c', 'd'],
  ratingsA: [1, 5, 3, 2],
  ratingsB: [4, 1, 2, 6],
  splitByA: [true, false, true, false],
};
const validRR = {
  items: ['t1', 't2', 't3', 't4', 't5'],
  costsPerAgent: [
    [1, 5, 3, 2, 4],
    [4, 1, 2, 6, 3],
    [2, 2, 5, 1, 1],
  ],
};

describe('tool listing', () => {
  it('lists all four tools', async () => {
    const { tools } = await ctx.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['auto_fill_plates', 'cut_and_choose', 'round_robin', 'total_cost']);
  });
});

describe('cut_and_choose', () => {
  it('returns the kit result for a valid example', async () => {
    const res = await call('cut_and_choose', validCut);
    expect(res.isError).toBeFalsy();
    const { items, ratingsA, ratingsB, splitByA } = validCut;
    const { A, B } = cutAndChoose(items, ratingsA, ratingsB, splitByA);
    expect(res.structuredContent).toEqual({ A, B, cut: describeCut(items, ratingsA, ratingsB, splitByA) });
    expect(JSON.parse(textOf(res))).toEqual(res.structuredContent);
  });

  it('accepts empty items', async () => {
    const res = await call('cut_and_choose', { items: [], ratingsA: [], ratingsB: [], splitByA: [] });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.A).toEqual([]);
  });

  it('matches the kit for any valid input (property)', async () => {
    // **Validates: Requirements 16.2**
    const arb = fc.integer({ min: 0, max: 8 }).chain((n) =>
      fc.record({
        items: fc.uniqueArray(fc.string({ minLength: 1, maxLength: 10 }), { minLength: n, maxLength: n }),
        ratingsA: fc.array(fc.integer({ min: 0, max: 100 }), { minLength: n, maxLength: n }),
        ratingsB: fc.array(fc.integer({ min: 0, max: 100 }), { minLength: n, maxLength: n }),
        splitByA: fc.array(fc.boolean(), { minLength: n, maxLength: n }),
      }),
    );
    await fc.assert(
      fc.asyncProperty(arb, async (input) => {
        const res = await call('cut_and_choose', input);
        expect(res.isError).toBeFalsy();
        const { A, B } = cutAndChoose(input.items, input.ratingsA, input.ratingsB, input.splitByA);
        expect(res.structuredContent.A).toEqual(A);
        expect(res.structuredContent.B).toEqual(B);
      }),
      { numRuns: 30 },
    );
  });
});

describe('round_robin', () => {
  it('returns the kit result for a valid example', async () => {
    const res = await call('round_robin', validRR);
    expect(res.isError).toBeFalsy();
    const { items, costsPerAgent } = validRR;
    const bundles = roundRobin(items, costsPerAgent);
    const ev = evaluateEF1(items, costsPerAgent, bundles);
    expect(res.structuredContent).toEqual({
      bundles: bundles.map((tasks, agent) => ({ agent, tasks, totalCost: ev.totals[agent] })),
      totals: ev.totals,
      ef1: { ef1: ev.ef1, pairs: ev.pairs },
    });
    expect(res.structuredContent.ef1.ef1).toBe(true);
  });

  it('accepts one agent and zero items', async () => {
    const res = await call('round_robin', { items: [], costsPerAgent: [[]] });
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent.bundles).toEqual([{ agent: 0, tasks: [], totalCost: 0 }]);
  });

  it('gives every item to exactly one agent and reports EF1 (property)', async () => {
    // **Validates: Requirements 16.2**
    const arb = fc
      .tuple(fc.integer({ min: 0, max: 8 }), fc.integer({ min: 1, max: 5 }))
      .chain(([n, agents]) =>
        fc.record({
          items: fc.uniqueArray(fc.integer({ min: 0, max: 1000 }), { minLength: n, maxLength: n }),
          costsPerAgent: fc.array(
            fc.array(fc.integer({ min: 0, max: 50 }), { minLength: n, maxLength: n }),
            { minLength: agents, maxLength: agents },
          ),
        }),
      );
    await fc.assert(
      fc.asyncProperty(arb, async (input) => {
        const res = await call('round_robin', input);
        expect(res.isError).toBeFalsy();
        const all = res.structuredContent.bundles.flatMap((b) => b.tasks);
        expect([...all].sort((x, y) => x - y)).toEqual([...input.items].sort((x, y) => x - y));
        expect(res.structuredContent.ef1.ef1).toBe(true);
      }),
      { numRuns: 30 },
    );
  });
});

describe('total_cost', () => {
  it('returns { perAgent, total } for a valid example', async () => {
    // **Validates: Requirements 12.1**
    const args = {
      items: ['a', 'b', 'c'],
      costsPerAgent: [
        [1, 2, 3],
        [4, 5, 6],
      ],
      bundles: [['a', 'c'], ['b']],
    };
    const res = await call('total_cost', args);
    expect(res.isError).toBeFalsy();
    expect(res.structuredContent).toEqual({ perAgent: [4, 5], total: 9 });
    expect(res.structuredContent).toEqual(totalCost(args.items, args.costsPerAgent, args.bundles));
    expect(JSON.parse(textOf(res))).toEqual(res.structuredContent);
  });

  it('returns an errorResult-shaped response for invalid input', async () => {
    const res = await call('total_cost', {
      items: ['a', 'b'],
      costsPerAgent: [[1, 2]],
      bundles: [['a']],
    });
    expect(res.isError).toBe(true);
    expect(res.content).toHaveLength(1);
    expect(res.content[0].type).toBe('text');
    expect(res.content[0].text).toContain('bundles');
  });
});

describe('R6 validation', () => {
  const expectError = async (name, args, ...fragments) => {
    const res = await call(name, args);
    expect(res.isError).toBe(true);
    expect(res.content).toHaveLength(1);
    expect(res.content[0].type).toBe('text');
    for (const f of fragments) expect(res.content[0].text).toContain(f);
    return res;
  };

  it('R6.2 rejects more than 100 items', async () => {
    const items = Array.from({ length: LIMITS.maxItems + 1 }, (_, i) => `i${i}`);
    const zeros = items.map(() => 0);
    await expectError('round_robin', { items, costsPerAgent: [zeros] }, 'items');
  });

  it('R6.2 accepts exactly 100 items', async () => {
    const items = Array.from({ length: LIMITS.maxItems }, (_, i) => `i${i}`);
    const res = await call('round_robin', { items, costsPerAgent: [items.map(() => 1)] });
    expect(res.isError).toBeFalsy();
  });

  it('R6.2 rejects empty and over-long strings, and non-finite numbers', async () => {
    await expectError('round_robin', { items: [''], costsPerAgent: [[1]] }, 'items[0]');
    await expectError('round_robin', { items: ['x'.repeat(201)], costsPerAgent: [[1]] }, 'items[0]');
    const ok = await call('round_robin', { items: ['x'.repeat(200)], costsPerAgent: [[1]] });
    expect(ok.isError).toBeFalsy();
    await expectError('round_robin', { items: [{}], costsPerAgent: [[1]] }, 'items[0]');
    await expectError('round_robin', { items: [true], costsPerAgent: [[1]] }, 'items[0]');
  });

  it('R6.2 rejects duplicate items', async () => {
    await expectError('cut_and_choose', { ...validCut, items: ['a', 'a', 'c', 'd'] }, 'items', 'duplicate');
    await expectError('round_robin', { items: [1, 1], costsPerAgent: [[1, 1]] }, 'items', 'duplicate');
  });

  it('R6.3 rejects out-of-range and non-numeric ratings and costs, with the field path', async () => {
    await expectError('cut_and_choose', { ...validCut, ratingsA: [1, -1, 3, 2] }, 'ratingsA[1]');
    await expectError('cut_and_choose', { ...validCut, ratingsB: [1, 2, 3, 1_000_001] }, 'ratingsB[3]');
    await expectError('cut_and_choose', { ...validCut, ratingsB: [1, 'x', 3, 1] }, 'ratingsB[1]');
    await expectError('round_robin', { items: ['a', 'b'], costsPerAgent: [[1, 2], [3, -4]] }, 'costsPerAgent[1][1]');
    const edge = await call('round_robin', { items: ['a', 'b'], costsPerAgent: [[0, 1_000_000]] });
    expect(edge.isError).toBeFalsy();
  });

  it('R6.3 rejects non-boolean splitByA entries', async () => {
    await expectError('cut_and_choose', { ...validCut, splitByA: [true, 1, true, false] }, 'splitByA[1]');
  });

  it('R6.4 rejects zero agents and more than 20', async () => {
    await expectError('round_robin', { items: ['a'], costsPerAgent: [] }, 'costsPerAgent');
    const rows = Array.from({ length: LIMITS.maxAgents + 1 }, () => [1]);
    await expectError('round_robin', { items: ['a'], costsPerAgent: rows }, 'costsPerAgent');
    const twenty = Array.from({ length: LIMITS.maxAgents }, () => [1]);
    const ok = await call('round_robin', { items: ['a'], costsPerAgent: twenty });
    expect(ok.isError).toBeFalsy();
  });

  it('R6.5 rejects length mismatches and names each bad field', async () => {
    const res = await expectError(
      'cut_and_choose',
      { ...validCut, ratingsA: [1], splitByA: [true] },
      'ratingsA',
      'splitByA',
    );
    expect(res.content[0].text).not.toContain('ratingsB');
    await expectError(
      'round_robin',
      { items: ['a', 'b'], costsPerAgent: [[1, 2], [3]] },
      'costsPerAgent[1]',
    );
  });

  it('R6.6 rejects unknown argument names', async () => {
    await expectError('cut_and_choose', { ...validCut, extra: 1 }, 'extra', 'unknown');
    await expectError('round_robin', { ...validRR, bogus: true }, 'bogus', 'unknown');
  });

  it('R6.7 rejects missing arguments with the field name', async () => {
    await expectError('round_robin', { items: ['a'] }, 'costsPerAgent');
    await expectError('cut_and_choose', {}, 'items', 'ratingsA', 'ratingsB', 'splitByA');
  });

  it('R6.7 reports every bad field in one text block', async () => {
    const res = await expectError(
      'cut_and_choose',
      { ...validCut, ratingsA: [-1, 5, 3, 2], ratingsB: [4, 1, 2, -6] },
      'ratingsA[0]',
      'ratingsB[3]',
    );
    expect(res.content[0].text.split('\n').length).toBeGreaterThanOrEqual(2);
  });

  it('never throws or returns a stack trace for arbitrary input (property)', async () => {
    // **Validates: Requirements 6.10**
    await fc.assert(
      fc.asyncProperty(fc.anything(), fc.anything(), async (a, b) => {
        for (const [name, args] of [
          ['round_robin', { items: a, costsPerAgent: b }],
          ['cut_and_choose', { items: a, ratingsA: b, ratingsB: b, splitByA: b }],
        ]) {
          const res = await call(name, args);
          if (res.isError) {
            const text = textOf(res);
            expect(text).not.toMatch(/\bat .*\(.*:\d+:\d+\)/);
            expect(text).not.toMatch(/[A-Za-z]:\\|node_modules/);
          }
        }
      }),
      { numRuns: 40 },
    );
  });
});

describe('auto_fill_plates validation', () => {
  const bad = async (args, ...fragments) => {
    const res = await call('auto_fill_plates', args);
    expect(res.isError).toBe(true);
    for (const f of fragments) expect(res.content[0].text).toContain(f);
  };
  it('rejects an unknown argument', async () => {
    await bad({ ratings: [1], plateCount: 1, extra: 1 }, 'extra', 'unknown');
  });
  it('rejects plateCount 0 and 21, accepts 1 and 20', async () => {
    await bad({ ratings: [1], plateCount: 0 }, 'plateCount');
    await bad({ ratings: [1], plateCount: 21 }, 'plateCount');
    for (const plateCount of [1, 20]) {
      expect((await call('auto_fill_plates', { ratings: [1], plateCount })).isError).toBeFalsy();
    }
  });
  it('rejects a negative rating with its path', async () => {
    await bad({ ratings: [1, -1], plateCount: 2 }, 'ratings[1]');
  });
  it('rejects wrong types with paths', async () => {
    await bad({ ratings: [1, 'x'], plateCount: 2 }, 'ratings[1]');
    await bad({ ratings: 'abc', plateCount: 2 }, 'ratings');
    await bad({ ratings: [1], plateCount: '2' }, 'plateCount');
    await bad({ ratings: [1], plateCount: 1.5 }, 'plateCount');
  });
  it('rejects more than 100 ratings', async () => {
    await bad({ ratings: new Array(101).fill(1), plateCount: 2 }, 'ratings');
  });
});

describe('error mapping (R6.8, R6.9)', () => {
  const schema = z.strictObject({ x: z.number() });
  let stderrSpy;
  beforeEach(() => {
    stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  });
  afterEach(() => stderrSpy.mockRestore());

  it('passes a kit RangeError message through', async () => {
    const h = makeHandler('t', schema, () => {
      throw new RangeError('costsPerAgent must have at least one agent');
    });
    const res = await h({ x: 1 });
    expect(res).toEqual({
      isError: true,
      content: [{ type: 'text', text: 'costsPerAgent must have at least one agent' }],
    });
  });

  it('passes a kit TypeError message through', async () => {
    const h = makeHandler('t', schema, () => {
      throw new TypeError('items must be an array');
    });
    expect((await h({ x: 1 })).content[0].text).toBe('items must be an array');
  });

  it('masks other errors, hides stack and path, and logs to stderr', async () => {
    const h = makeHandler('round_robin', schema, () => {
      throw new Error('secret C:\\Users\\me\\file.js boom');
    });
    const res = await h({ x: 1 });
    expect(res.isError).toBe(true);
    expect(res.content).toEqual([{ type: 'text', text: 'Internal error in round_robin' }]);
    const logged = stderrSpy.mock.calls.map((c) => String(c[0])).join('');
    expect(logged).toContain('Internal error in round_robin');
    expect(logged).toContain('boom');
  });

  it('does not call the kit when validation fails', async () => {
    const run = vi.fn(() => ({}));
    const h = makeHandler('t', schema, run);
    const res = await h({ x: 'no' });
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('x');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('stdout hygiene', () => {
  it('createServer and tool calls write nothing to stdout', async () => {
    const outSpy = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const errSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    try {
      const c = await connect();
      await c.client.callTool({ name: 'cut_and_choose', arguments: validCut });
      await c.client.callTool({ name: 'round_robin', arguments: validRR });
      await c.client.callTool({ name: 'round_robin', arguments: { nope: 1 } });
      await c.client.close();
      await c.server.close();
      expect(outSpy).not.toHaveBeenCalled();
    } finally {
      outSpy.mockRestore();
      errSpy.mockRestore();
    }
  });
});

describe('stdio smoke test', () => {
  it('spawns node mcp/server.js and lists all three tools', async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [serverPath],
      stderr: 'pipe',
    });
    const client = new Client({ name: 'smoke', version: '1.0.0' });
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(['auto_fill_plates', 'cut_and_choose', 'round_robin', 'total_cost']);
    } finally {
      await client.close();
    }
  }, 20000);

  it('calls auto_fill_plates over stdio and keeps stdout protocol-only', async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [serverPath],
      stderr: 'pipe',
    });
    const client = new Client({ name: 'smoke', version: '1.0.0' });
    const stdoutLines = [];
    try {
      await client.connect(transport);
      transport.onmessage = ((orig) => (msg) => {
        stdoutLines.push(msg);
        orig?.(msg);
      })(transport.onmessage);
      const res = await client.callTool({
        name: 'auto_fill_plates',
        arguments: { ratings: [5, 4, 3, 3, 2, 1], plateCount: 2 },
      });
      expect(res.isError).toBeFalsy();
      expect(res.structuredContent).toEqual({ plateOf: [0, 1, 1, 0, 1, 0], totals: [9, 9] });
      expect(JSON.parse(res.content[0].text)).toEqual(res.structuredContent);
      expect(stdoutLines.every((m) => m.jsonrpc === '2.0')).toBe(true);
    } finally {
      await client.close();
    }
  }, 20000);
});
