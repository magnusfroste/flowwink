/**
 * The names an agent reaches for, mapped to the parameter an `rpc:` skill
 * declares (applied after the generic `p_` prefixing, so keys and values are
 * both `p_`-names).
 *
 * The rule: an alias is added for a name agents were SEEN sending and that can
 * mean nothing else for that function. It never overwrites a canonical value
 * the caller also sent, and the alias key is removed so PostgREST does not
 * answer PGRST202 for an unknown parameter.
 *
 * find_in_content (optic, 2026-12-02/03): Peter's Hermes sent `phrase` and
 * `query` for the phrase three times and was refused
 * MISSING_REQUIRED_PARAMETER each time; `search_wiki`, `browse_blog` and the
 * generic list all read `query`, so the guess is the platform's own habit.
 */
export const RPC_PARAM_ALIASES: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.freeze({
  find_in_content: Object.freeze({
    p_phrase: 'p_text',
    p_query: 'p_text',
    p_search: 'p_text',
    p_q: 'p_text',
  }),
  // Kept from before this table: query/limit → search_query/result_limit.
  mcp_global_search: Object.freeze({
    p_query: 'p_search_query',
    p_limit: 'p_result_limit',
  }),
});

/** Renames the aliases of `fnName` in place of their canonical names; returns a new object. */
export function applyRpcParamAliases(
  fnName: string,
  rpcArgs: Record<string, unknown>,
): Record<string, unknown> {
  const aliases = RPC_PARAM_ALIASES[fnName];
  if (!aliases) return rpcArgs;
  const out: Record<string, unknown> = { ...rpcArgs };
  for (const [alias, canonical] of Object.entries(aliases)) {
    if (!(alias in out)) continue;
    if (out[canonical] === undefined) out[canonical] = out[alias];
    delete out[alias];
  }
  return out;
}
