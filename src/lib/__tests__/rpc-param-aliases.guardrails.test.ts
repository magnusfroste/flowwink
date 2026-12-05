/**
 * Guardrail: the names agents reach for reach an `rpc:` skill's parameter.
 *
 * Optic, 2026-12-02/03: Peter's Hermes called find_in_content with `phrase`
 * and with `query` and was refused MISSING_REQUIRED_PARAMETER three times —
 * the platform's other searches all read `query`. The table maps an alias to
 * the declared parameter; every canonical name must be one the skill declares,
 * and every aliased function must be an `rpc:` handler.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  RPC_PARAM_ALIASES,
  applyRpcParamAliases,
} from '../../../supabase/functions/_shared/execute/rpc-param-aliases';

const ROOT = resolve(__dirname, '../../..');
const core = readFileSync(join(ROOT, 'supabase/functions/_shared/execute/core.ts'), 'utf8');
const seeds = readFileSync(join(ROOT, 'src/lib/platform-seeds.ts'), 'utf8');

describe('rpc parameter aliases', () => {
  it('find_in_content reads phrase, query, search and q as p_text', () => {
    for (const alias of ['p_phrase', 'p_query', 'p_search', 'p_q']) {
      expect(applyRpcParamAliases('find_in_content', { [alias]: 'Edge Colocation', p_limit: 5 }))
        .toEqual({ p_text: 'Edge Colocation', p_limit: 5 });
    }
  });

  it('never overwrites the declared parameter the caller also sent, and drops the alias', () => {
    expect(applyRpcParamAliases('find_in_content', { p_text: 'a', p_query: 'b' })).toEqual({ p_text: 'a' });
  });

  it('keeps find_in_content p_limit as its own parameter (it is mcp_global_search that renames it)', () => {
    expect(applyRpcParamAliases('find_in_content', { p_text: 'x', p_limit: 3 })).toEqual({ p_text: 'x', p_limit: 3 });
    expect(applyRpcParamAliases('mcp_global_search', { p_query: 'x', p_limit: 3 }))
      .toEqual({ p_search_query: 'x', p_result_limit: 3 });
  });

  it('leaves a function without aliases untouched', () => {
    const args = { p_query: 'x' };
    expect(applyRpcParamAliases('some_other_rpc', args)).toBe(args);
  });

  it('every canonical name of find_in_content is a parameter its seed declares', () => {
    const block = seeds.slice(seeds.indexOf("name: 'find_in_content'"));
    for (const canonical of new Set(Object.values(RPC_PARAM_ALIASES.find_in_content))) {
      expect(block.slice(0, 6000)).toContain(`${canonical}: {`);
    }
    expect(seeds).toContain("handler: 'rpc:find_in_content'");
  });

  it('the rpc branch of the executor applies the table after p_-prefixing and before the call', () => {
    const prefix = core.indexOf("rpcArgs[k.startsWith('p_') ? k : `p_${k}`] = v;");
    const apply = core.indexOf('rpcArgs = applyRpcParamAliases(fnName, rpcArgs);');
    const call = core.indexOf('await supabase.rpc(fnName, rpcArgs)');
    expect(prefix).toBeGreaterThan(0);
    expect(apply).toBeGreaterThan(prefix);
    expect(call).toBeGreaterThan(apply);
    expect(core).not.toContain("if (fnName === 'mcp_global_search')");
  });
});
