/**
 * Hands out the query-string keys that state providers sync to.
 *
 * Two providers cannot both own the same key, so the second one to ask for it
 * is given a numbered key instead: the first `TimeRangeContextProvider` on the
 * page syncs to `from`/`to`, and one nested inside it syncs to `from2`/`to2`.
 * An owner holds its keys until it releases them, at which point the numbers
 * go back to whoever asks next.
 *
 * With a `namespace`, every key is handed out as `<namespace>-<key>`, so an
 * app embedded in another keeps its keys apart from the host's. The keys in
 * `excludeFromNamespace` keep their names. Numbers go after the prefix:
 * `gmd-metric`, then `gmd-metric2`.
 *
 * The registry only allocates names. Reading and writing them is the job of
 * `UrlStateProvider`, which goes through the router so that a write reaches
 * everyone subscribed to the location.
 */
export interface UrlKeyManagerOptions {
  /** Prefix for every key, as `<namespace>-<key>`. */
  namespace?: string;
  /** Keys that keep their name. Defaults to `from`, `to` and `timezone`. */
  excludeFromNamespace?: readonly string[];
}

/** The keys a namespace leaves alone unless told otherwise, as in Scenes. */
const DEFAULT_EXCLUDE_FROM_NAMESPACE: readonly string[] = [
  'from',
  'to',
  'timezone',
];

export class UrlKeyManager {
  readonly #namespace: string | undefined;

  readonly #excludeFromNamespace: ReadonlySet<string>;

  /** Owner id to the keys it asked for, mapped to the keys it was given. */
  #claims = new Map<string, Readonly<Record<string, string>>>();

  /** Every url key currently held by an owner. */
  #taken = new Set<string>();

  /** Owners that have committed, as opposed to ones that only rendered. */
  #committed = new Set<string>();

  constructor(options: UrlKeyManagerOptions = {}) {
    this.#namespace = options.namespace || undefined;
    this.#excludeFromNamespace = new Set(
      options.excludeFromNamespace ?? DEFAULT_EXCLUDE_FROM_NAMESPACE,
    );
  }

  /**
   * Reserves a url key for each entry in `keys` and returns the mapping from
   * the requested key to the one this owner got.
   *
   * Claiming again under the same `owner` returns the mapping from the first
   * call, so a re-render never allocates a second set of keys. Release the
   * owner first to claim a different set.
   *
   * @param previous A mapping this owner held before, which it gets back as
   * long as every key in it is still free. An owner that releases and claims
   * again keeps the keys it had, whatever order the claims come back in.
   */
  public claim(
    owner: string,
    keys: readonly string[],
    previous?: Readonly<Record<string, string>>,
  ): Readonly<Record<string, string>> {
    const existing = this.#claims.get(owner);

    if (existing) {
      return existing;
    }

    const retaken = previous && this.#retake(keys, previous);

    if (retaken) {
      this.#claims.set(owner, retaken);

      return retaken;
    }

    const claimed: Record<string, string> = {};

    for (const key of keys) {
      claimed[key] = this.#allocate(key);
    }

    this.#claims.set(owner, claimed);

    return claimed;
  }

  /**
   * Marks `owner` as mounted and returns the keys it holds now. Those can
   * differ from what `claim` returned while it rendered: see `release`.
   */
  public commit(owner: string): Readonly<Record<string, string>> | undefined {
    this.#committed.add(owner);

    return this.#claims.get(owner);
  }

  /**
   * Gives up every key held by `owner`. Values already in the URL stay there.
   *
   * An owner that has claimed but not yet committed takes over a released key
   * it got a higher-numbered copy of. That is the owner that replaces this one
   * in the same commit, such as the page under a new route: it rendered, and
   * claimed, while the old page still held the key, and without the handover it
   * would read `refresh2` while the URL carries `refresh`.
   */
  public release(owner: string): void {
    const claimed = this.#claims.get(owner);

    if (!claimed) {
      return;
    }

    for (const urlKey of Object.values(claimed)) {
      this.#taken.delete(urlKey);
    }

    this.#claims.delete(owner);
    this.#committed.delete(owner);

    for (const urlKey of Object.values(claimed)) {
      this.#handOver(urlKey);
    }
  }

  /**
   * Moves the first uncommitted owner holding a higher-numbered copy of the
   * free `urlKey` onto it, then hands over the key that owner left.
   */
  #handOver(urlKey: string): void {
    for (const [owner, claimed] of this.#claims) {
      if (this.#committed.has(owner)) {
        continue;
      }

      for (const [key, held] of Object.entries(claimed)) {
        const freeNumber = this.#numberOf(key, urlKey);
        const heldNumber = this.#numberOf(key, held);

        if (
          freeNumber === undefined ||
          heldNumber === undefined ||
          heldNumber <= freeNumber
        ) {
          continue;
        }

        this.#taken.delete(held);
        this.#taken.add(urlKey);
        this.#claims.set(owner, { ...claimed, [key]: urlKey });
        this.#handOver(held);

        return;
      }
    }
  }

  /**
   * The number `urlKey` carries as a copy of `key`: 1 for the key itself, 2
   * for `key2` and so on. Undefined when it isn't a copy of `key`.
   */
  #numberOf(key: string, urlKey: string): number | undefined {
    const base = this.#namespaced(key);

    if (urlKey === base) {
      return 1;
    }

    const suffix = urlKey.slice(base.length);

    return urlKey.startsWith(base) && /^[1-9]\d*$/.test(suffix)
      ? Number(suffix)
      : undefined;
  }

  /**
   * Takes back every key in `previous`, or nothing at all when it covers a
   * different set of keys than `keys` or one of them has gone to someone else.
   */
  #retake(
    keys: readonly string[],
    previous: Readonly<Record<string, string>>,
  ): Readonly<Record<string, string>> | undefined {
    const urlKeys = Object.values(previous);

    if (urlKeys.length !== keys.length) {
      return undefined;
    }

    for (const key of keys) {
      const urlKey = previous[key];

      if (urlKey === undefined || this.#taken.has(urlKey)) {
        return undefined;
      }
    }

    for (const urlKey of urlKeys) {
      this.#taken.add(urlKey);
    }

    return previous;
  }

  /**
   * Takes `key`, with the namespace in front, when it is free, or the first
   * free `key2`, `key3`, …
   */
  #allocate(key: string): string {
    const base = this.#namespaced(key);
    let candidate = base;
    let suffix = 1;

    while (this.#taken.has(candidate)) {
      suffix++;
      candidate = `${base}${suffix}`;
    }

    this.#taken.add(candidate);

    return candidate;
  }

  /** `key` with the namespace in front, unless it is excluded or there is none. */
  #namespaced(key: string): string {
    if (this.#namespace && !this.#excludeFromNamespace.has(key)) {
      return `${this.#namespace}-${key}`;
    }

    return key;
  }
}
