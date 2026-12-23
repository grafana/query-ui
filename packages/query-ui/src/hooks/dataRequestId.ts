/**
 * The request id `useDataQuery` sends with a query: a 64-bit hash of the
 * query's React Query hash (`query.queryHash`), as 16 hex characters.
 *
 * Grafana appends the request id to the `/api/ds/query` URL. The query hash
 * holds every query in full, so using it as the id would make the URL as long
 * as the queries, and proxies answer 414 past about 8 KB. Grafana also cancels
 * an in-flight request when another one starts with the same id, so the id has
 * to stay unique per query. At 64 bits, collisions stay out of reach.
 *
 * To find the query behind a result, compare
 * `dataRequestId(query.queryHash)` with `data.request?.requestId`.
 */
export function dataRequestId(queryHash: string): string {
  // The cyrb53 mix (public domain, https://github.com/bryc/code), keeping both
  // 32-bit halves instead of folding them to 53 bits.
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;

  for (let i = 0; i < queryHash.length; i++) {
    const ch = queryHash.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);

  return toHex(h2) + toHex(h1);
}

function toHex(value: number): string {
  return (value >>> 0).toString(16).padStart(8, '0');
}
