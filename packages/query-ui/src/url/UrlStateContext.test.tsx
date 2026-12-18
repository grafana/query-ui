import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { UrlKeyManager } from './UrlKeyMapper';
import {
  UrlStateProvider,
  type UrlValues,
  useUrlState,
} from './UrlStateContext';

/** The shape a consumer declares, which its keys and writes go by. */
interface Filters {
  query?: string;
  page?: string;
}

/** What the hook hands back: the values it read, and the way to write them. */
type Sync = ReturnType<typeof useUrlState<Filters>>;

const keys = ['query', 'page'] as const;

interface SyncedOptions {
  /** The query string the consumer mounts on. */
  entry?: string;
  /** A registry to hand the provider, instead of the one it makes itself. */
  registry?: UrlKeyManager;
  /** Claims the same keys above the consumer, so it takes numbered ones. */
  nested?: boolean;
  /** Mounts the tree twice over, the way StrictMode does in development. */
  strict?: boolean;
}

/**
 * Mounts a consumer under a provider inside a router, and hands back what a
 * test does with it: read the values it was given, write through it, and move
 * around the way the rest of the app would.
 */
function renderSynced({
  entry = '/',
  registry,
  nested,
  strict,
}: SyncedOptions = {}) {
  const { result } = renderHook(
    () => ({
      sync: useUrlState<Filters>(keys),
      location: useLocation(),
      navigate: useNavigate(),
    }),
    {
      reactStrictMode: strict,
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter initialEntries={[entry]}>
          <UrlStateProvider registry={registry}>
            {nested ? <OuterConsumer>{children}</OuterConsumer> : children}
          </UrlStateProvider>
        </MemoryRouter>
      ),
    },
  );

  return {
    ...consumer(() => result.current.sync),
    /** The query string as it stands, which is where a write lands. */
    search: () => result.current.location.search,
    /** Changes the query string from outside, the way a `Link` would. */
    goTo: (search: string) =>
      act(() => {
        result.current.navigate({ search });
      }),
    /** Steps back through the history, the way the back button would. */
    goBack: () =>
      act(() => {
        result.current.navigate(-1);
      }),
  };
}

/**
 * Mounts two consumers with no provider above them, which is where they fall
 * back to a query string of their own.
 */
function renderLocal() {
  const { result, rerender } = renderHook(() => [
    useUrlState<Filters>(keys),
    useUrlState<Filters>(keys),
  ]);

  return {
    first: consumer(() => result.current[0]),
    second: consumer(() => result.current[1]),
    /** Renders the consumers again, the way a parent re-render would. */
    rerender: () => act(() => rerender()),
  };
}

/** The reads and writes of one mounted consumer, with `act` taken care of. */
function consumer(read: () => Sync) {
  return {
    /** The values the consumer was last given. */
    state: () => read()[0],
    /** Writes through the consumer. Several updates land in the same tick. */
    update: (...updates: Filters[]) =>
      act(() => {
        for (const values of updates) {
          read()[1](values);
        }
      }),
  };
}

/**
 * Mounts a consumer that records the values it was handed on every render, and
 * hands back the way to move it around.
 *
 * Nothing above the consumer reads the location, so React only renders it when
 * something it subscribed to told it to. That is what makes the recorded
 * renders worth counting.
 */
function renderCounted(entry: string) {
  const renders: Array<UrlValues<Filters>> = [];

  function Consumer() {
    const [state] = useUrlState<Filters>(keys);

    renders.push(state);

    return null;
  }

  // The consumer sits beside the hook rather than in it, so that reading the
  // location to navigate with is not itself a reason for the consumer to render.
  const { result } = renderHook(() => useNavigate(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[entry]}>
        <UrlStateProvider>
          <Consumer />
          {children}
        </UrlStateProvider>
      </MemoryRouter>
    ),
  });

  return {
    /** The values the consumer was handed, one entry per render. */
    renders,
    /** Changes the query string from outside, the way a `Link` would. */
    goTo: (search: string) =>
      act(() => {
        result.current({ search });
      }),
  };
}

/** A consumer above the one under test, holding the unnumbered keys. */
function OuterConsumer({ children }: { children: ReactNode }) {
  useUrlState<Filters>(keys);

  return <>{children}</>;
}

describe('useUrlState', () => {
  describe('under a provider', () => {
    it('hands over the values the consumer mounted on', () => {
      const synced = renderSynced({ entry: '/?query=cpu&page=3' });

      expect(synced.state()).toEqual({ query: 'cpu', page: '3' });
    });

    it('leaves out keys the query string has no value for', () => {
      const synced = renderSynced({ entry: '/?page=3&unrelated=1' });

      expect(synced.state()).toEqual({ page: '3' });
    });

    it('hands over the new values when the location changes', () => {
      const synced = renderSynced();

      expect(synced.state()).toEqual({});

      synced.goTo('?query=mem&page=1');

      expect(synced.state()).toEqual({ query: 'mem', page: '1' });
    });

    it('writes a value to the query string', () => {
      const synced = renderSynced({ entry: '/?unrelated=1' });

      synced.update({ query: 'cpu' });

      expect(synced.state()).toEqual({ query: 'cpu' });
      expect(synced.search()).toBe('?unrelated=1&query=cpu');
    });

    it('removes a key written as undefined', () => {
      const synced = renderSynced({ entry: '/?query=cpu&page=3' });

      synced.update({ query: undefined });

      expect(synced.state()).toEqual({ page: '3' });
      expect(synced.search()).toBe('?page=3');
    });

    it('stacks two writes made in the same tick', () => {
      const synced = renderSynced();

      synced.update({ query: 'cpu' }, { page: '2' });

      expect(synced.state()).toEqual({ query: 'cpu', page: '2' });
      expect(synced.search()).toBe('?query=cpu&page=2');
    });

    it('leaves the history alone for a write that changes nothing', () => {
      const synced = renderSynced();

      synced.update({ query: 'cpu' });
      synced.update({ query: 'cpu' });
      synced.goBack();

      // One entry for the write that changed something, and none for the one
      // that did not, or the back button would look broken.
      expect(synced.search()).toBe('');
    });

    it('gives a nested consumer numbered keys', () => {
      const synced = renderSynced({
        entry: '/?query=outer&query2=inner',
        nested: true,
      });

      expect(synced.state()).toEqual({ query: 'inner' });

      synced.update({ query: 'mem' });

      expect(synced.state()).toEqual({ query: 'mem' });
      expect(synced.search()).toBe('?query=outer&query2=mem');
    });

    it('keeps the numbered keys across a StrictMode remount', () => {
      // The remount releases both consumers and claims again child before
      // parent, the reverse of the order the keys went out in. Without the
      // re-claim by name, the two swap keys on the next render and the nested
      // consumer starts reading `query` out from under its parent.
      const synced = renderSynced({
        entry: '/?query=outer&query2=inner',
        nested: true,
        strict: true,
      });

      expect(synced.state()).toEqual({ query: 'inner' });

      synced.update({ query: 'mem' });

      expect(synced.state()).toEqual({ query: 'mem' });
      expect(synced.search()).toBe('?query=outer&query2=mem');
    });

    it('leaves a consumer alone when the location change misses its keys', () => {
      const counted = renderCounted('/?query=cpu&page=2');

      expect(counted.renders).toHaveLength(1);

      counted.goTo('?query=cpu&page=2&from=now');

      // `from` is nothing to this consumer and its own keys did not move, so it
      // has no new values to render and no reason to render again. The values it
      // already holds come back as the same object, so neither does anything
      // below it that has them in a dependency array.
      expect(counted.renders).toHaveLength(1);
      expect(counted.renders[0]).toEqual({ query: 'cpu', page: '2' });
    });

    it('renders a consumer again when one of its keys moves', () => {
      const counted = renderCounted('/?query=cpu&page=2');

      counted.goTo('?query=mem&page=2');

      expect(counted.renders).toHaveLength(2);
      expect(counted.renders[1]).toEqual({ query: 'mem', page: '2' });
      expect(counted.renders[1]).not.toBe(counted.renders[0]);
    });

    it('takes a registry from the provider', () => {
      const registry = new UrlKeyManager();

      renderSynced({ registry });

      // The consumer's keys came out of the registry passed in, so the next
      // owner to ask for them is given numbered ones.
      expect(registry.claim('other', keys)).toEqual({
        query: 'query2',
        page: 'page2',
      });
    });
  });

  describe('across a route change', () => {
    // Each route renders a consumer of its own for the same keys, the way a
    // page component under each tab would. The new route renders, and claims
    // its keys, before the old route's consumer releases them.
    function Page() {
      const [state] = useUrlState<Filters>(keys);
      const navigate = useNavigate();
      const { search } = useLocation();

      return (
        <>
          <span data-testid="query">{state.query ?? ''}</span>
          <button onClick={() => navigate(`/b${search}`)}>to b</button>
        </>
      );
    }

    // Two component types, so React mounts a new consumer on the route change
    // instead of reusing the old one.
    const PageA = () => <Page />;
    const PageB = () => <Page />;

    function renderRoutes(strict?: boolean) {
      return render(
        <MemoryRouter initialEntries={['/a?query=kept']}>
          <UrlStateProvider>
            <Routes>
              <Route path="a" element={<PageA />} />
              <Route path="b" element={<PageB />} />
            </Routes>
          </UrlStateProvider>
        </MemoryRouter>,
        { reactStrictMode: strict },
      );
    }

    it('should hand the new route the keys the old one held', () => {
      renderRoutes();

      act(() => screen.getByRole('button', { name: 'to b' }).click());

      expect(screen.getByTestId('query').textContent).toBe('kept');
    });

    it('should hand the new route the keys the old one held in StrictMode', () => {
      renderRoutes(true);

      act(() => screen.getByRole('button', { name: 'to b' }).click());

      expect(screen.getByTestId('query').textContent).toBe('kept');
    });
  });

  describe('under a provider with a namespace', () => {
    function MetricProbe() {
      const [state] = useUrlState<{ metric?: string }>(['metric']);

      return <>{state.metric}</>;
    }

    it('should read a namespaced key from the url', () => {
      render(
        <MemoryRouter initialEntries={['/?gmd-metric=up&metric=host']}>
          <UrlStateProvider namespace="gmd">
            <MetricProbe />
          </UrlStateProvider>
        </MemoryRouter>,
      );

      expect(screen.getByText('up')).toBeInTheDocument();
    });

    it('should write a namespaced key and leave the time range keys alone', () => {
      const { result } = renderHook(
        () => ({
          sync: useUrlState<{ metric?: string; from?: string }>([
            'metric',
            'from',
          ]),
          location: useLocation(),
        }),
        {
          wrapper: ({ children }: { children: ReactNode }) => (
            <MemoryRouter initialEntries={['/']}>
              <UrlStateProvider namespace="gmd">{children}</UrlStateProvider>
            </MemoryRouter>
          ),
        },
      );

      act(() => {
        result.current.sync[1]({ metric: 'up', from: 'now-1h' });
      });

      expect(result.current.location.search).toBe('?gmd-metric=up&from=now-1h');
    });
  });

  describe('without a provider', () => {
    it('keeps the values in React state and out of the query string', () => {
      const { search } = window.location;
      const local = renderLocal();

      expect(local.first.state()).toEqual({});

      local.first.update({ query: 'cpu' });

      expect(local.first.state()).toEqual({ query: 'cpu' });
      expect(window.location.search).toBe(search);
    });

    it('keeps the values it holds through a re-render', () => {
      const local = renderLocal();

      local.first.update({ query: 'cpu' });
      local.rerender();

      // The query string a consumer falls back to is made on its first render
      // and kept. A second one made on a later render would come up empty and
      // drop the values the consumer had already written.
      expect(local.first.state()).toEqual({ query: 'cpu' });
    });

    it('keeps two consumers from seeing each other', () => {
      const local = renderLocal();

      local.first.update({ query: 'cpu' });
      local.second.update({ page: '2' });

      expect(local.first.state()).toEqual({ query: 'cpu' });
      expect(local.second.state()).toEqual({ page: '2' });
    });
  });
});

describe('useUrlState with multiple values', () => {
  interface Tags {
    tag?: string[];
    page?: string;
  }

  function renderTags(entry = '/') {
    const { result } = renderHook(
      () => ({
        sync: useUrlState<Tags>(['tag', 'page'], {
          multiValueKeys: ['tag'],
        }),
        location: useLocation(),
      }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <MemoryRouter initialEntries={[entry]}>
            <UrlStateProvider>{children}</UrlStateProvider>
          </MemoryRouter>
        ),
      },
    );

    return {
      state: () => result.current.sync[0],
      update: (values: Tags) =>
        act(() => {
          result.current.sync[1](values);
        }),
      search: () => result.current.location.search,
    };
  }

  it('reads every parameter of a multi-value key as a list', () => {
    const tags = renderTags('/?tag=a&tag=b&page=2');

    expect(tags.state()).toEqual({ tag: ['a', 'b'], page: '2' });
  });

  it('reads a single parameter of a multi-value key as a list of one', () => {
    const tags = renderTags('/?tag=a');

    expect(tags.state()).toEqual({ tag: ['a'] });
  });

  it('writes a list as one parameter for each value', () => {
    const tags = renderTags('/?page=2');

    tags.update({ tag: ['a', 'b'] });

    expect(tags.state()).toEqual({ tag: ['a', 'b'], page: '2' });
    expect(tags.search()).toBe('?page=2&tag=a&tag=b');
  });

  it('replaces the parameters a list had, and removes them for an empty one', () => {
    const tags = renderTags('/?tag=a&tag=b');

    tags.update({ tag: ['c'] });

    expect(tags.search()).toBe('?tag=c');

    tags.update({ tag: [] });

    expect(tags.state()).toEqual({});
    expect(tags.search()).toBe('');
  });

  it('keeps an empty value as a list of one empty string', () => {
    const tags = renderTags();

    tags.update({ tag: [''] });

    expect(tags.state()).toEqual({ tag: [''] });
    expect(tags.search()).toBe('?tag=');
  });

  it('hands back the same list while the parameters stay put', () => {
    const tags = renderTags('/?tag=a&tag=b');
    const before = tags.state();

    tags.update({ page: '2' });

    expect(tags.state().tag).toBe(before.tag);
  });

  it('leaves the history alone for a write of the same list', () => {
    const tags = renderTags('/?tag=a&tag=b');

    tags.update({ tag: ['a', 'b'] });

    expect(tags.search()).toBe('?tag=a&tag=b');
  });
});
