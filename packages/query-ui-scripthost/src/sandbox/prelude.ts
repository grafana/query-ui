import { HOST_COMPONENTS, SCRIPT_MODULES } from './api';

/**
 * Source evaluated inside the QuickJS context before any dashboard script.
 *
 * It gives the script a tiny React-like component model: `h()` builds element
 * descriptors, function components are expanded during `__render`, and hooks
 * keep state per component path. The output is plain JSON that the host maps
 * onto allowlisted React components, so nothing created in here ever reaches
 * the DOM directly.
 *
 * Effects run at the end of `__render`, children's before their parents',
 * with cleanups first. `__render` reports whether the render or its effects
 * changed state, and the host renders again until it doesn't. Handler ids from
 * a render take effect when the host calls `__commit`.
 *
 * Functions found in props become `{ $fn: id }` references. The host calls
 * `__invoke(id, argsJson)` when the user interacts, then renders again if the
 * script changed state.
 *
 * `require` serves one object per entry in `SCRIPT_MODULES`. Every export is
 * also a global, so scripts that skip the imports still work.
 */
export const PRELUDE = `
(function () {
  var g = globalThis;
  var MAX_NODES = 5000;
  var MAX_DEPTH = 64;

  var FRAGMENT = '#fragment';
  var runtime = { Fragment: FRAGMENT };

  function h(type, props) {
    var children = [];
    for (var i = 2; i < arguments.length; i++) children.push(arguments[i]);
    props = props || {};
    var key = props.key;
    if (key !== undefined) {
      props = Object.assign({}, props);
      delete props.key;
    }
    return { $$el: true, type: type, key: key, props: props, children: children };
  }
  runtime.h = h;

  var hookStore = new Map();
  var visited = null;
  var current = null;
  var handlers = new Map();
  var nextHandlers = new Map();
  var pendingEffects = [];
  var queryResults = new Map();
  var queryRequests = {};
  var dirty = false;
  var nodeCount = 0;
  var hostContext = {};

  function stableStringify(value) {
    if (value === null || typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    return '{' + Object.keys(value).sort().map(function (k) {
      return JSON.stringify(k) + ':' + stableStringify(value[k]);
    }).join(',') + '}';
  }

  function assertInRender(name) {
    if (!current) throw new Error(name + ' can only be called while a component renders');
  }

  runtime.useState = function (initial) {
    assertInRender('useState');
    var slots = current.slots;
    var i = current.index++;
    if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
    var setState = function (next) {
      var value = typeof next === 'function' ? next(slots[i]) : next;
      if (!Object.is(value, slots[i])) {
        slots[i] = value;
        dirty = true;
      }
    };
    return [slots[i], setState];
  };

  function depsChanged(before, after) {
    if (before === undefined || after === undefined || before.length !== after.length) return true;
    for (var i = 0; i < after.length; i++) if (!Object.is(before[i], after[i])) return true;
    return false;
  }

  function checkHookArgs(name, fn, deps) {
    if (typeof fn !== 'function') throw new Error(name + ' takes a function');
    if (deps !== undefined && !Array.isArray(deps)) throw new Error(name + ' takes an array of dependencies, or none');
  }

  runtime.useEffect = function (fn, deps) {
    assertInRender('useEffect');
    checkHookArgs('useEffect', fn, deps);
    var slots = current.slots;
    var i = current.index++;
    if (!(i in slots)) slots[i] = { $$effect: true, ran: false, deps: undefined, cleanup: undefined };
    var effect = slots[i];
    if (!effect.ran || depsChanged(effect.deps, deps)) {
      current.effects.push({ effect: effect, fn: fn, deps: deps && deps.slice() });
    }
  };

  // useMemo calls fn again only when its deps change, or on every render
  // without deps. useCallback is useMemo of the function itself.
  function memo(name, fn, deps) {
    assertInRender(name);
    checkHookArgs(name, fn, deps);
    var slots = current.slots;
    var i = current.index++;
    var slot = slots[i];
    if (!slot || !slot.$$memo || depsChanged(slot.deps, deps)) {
      slot = { $$memo: true, deps: deps && deps.slice(), value: name === 'useCallback' ? fn : fn() };
      slots[i] = slot;
    }
    return slot.value;
  }

  runtime.useMemo = function (fn, deps) { return memo('useMemo', fn, deps); };
  runtime.useCallback = function (fn, deps) { return memo('useCallback', fn, deps); };

  function cleanUp(effect) {
    var cleanup = effect.cleanup;
    effect.cleanup = undefined;
    if (typeof cleanup === 'function') cleanup();
  }

  runtime.useQuery = function (query) {
    assertInRender('useQuery');
    var key = stableStringify(query);
    queryRequests[key] = query;
    return queryResults.get(key) || { state: 'loading', series: [] };
  };

  runtime.useTimeRange = function () {
    return hostContext.timeRange;
  };

  function componentName(fn) {
    return fn.displayName || fn.name || 'Anonymous';
  }

  function serializeProp(value, path, depth) {
    if (typeof value === 'function') {
      nextHandlers.set(path, value);
      return { $fn: path };
    }
    if (value && value.$$el) {
      return { $nodes: resolveChildren([value], path, depth + 1) };
    }
    if (Array.isArray(value)) {
      if (value.some(function (v) { return v && v.$$el; })) {
        return { $nodes: resolveChildren(value, path, depth + 1) };
      }
      return value.map(function (v, i) { return serializeProp(v, path + '[' + i + ']', depth + 1); });
    }
    if (value && typeof value === 'object') {
      var out = {};
      Object.keys(value).forEach(function (k) { out[k] = serializeProp(value[k], path + '.' + k, depth + 1); });
      return out;
    }
    return value;
  }

  function resolveChildren(children, parentPath, depth) {
    var out = [];
    var index = 0;
    function visit(child) {
      if (child === null || child === undefined || child === false || child === true) return;
      if (Array.isArray(child)) { child.forEach(visit); return; }
      if (typeof child === 'string' || typeof child === 'number') { out.push(String(child)); index++; return; }
      if (!child.$$el) throw new Error('Objects are not valid as a child. Did you mean to render an element?');
      var segment = child.key !== undefined ? 'k' + child.key : 'i' + index;
      index++;
      resolveElement(child, parentPath + '/' + segment, depth, out);
    }
    children.forEach(visit);
    return out;
  }

  function resolveElement(el, path, depth, out) {
    if (depth > MAX_DEPTH) throw new Error('Element tree is deeper than ' + MAX_DEPTH + ' levels');
    if (++nodeCount > MAX_NODES) throw new Error('Element tree has more than ' + MAX_NODES + ' nodes');

    if (typeof el.type === 'function') {
      var fullPath = path + ':' + componentName(el.type);
      var slots = hookStore.get(fullPath);
      if (!slots) { slots = []; hookStore.set(fullPath, slots); }
      visited.add(fullPath);

      var previous = current;
      var effects = [];
      current = { slots: slots, index: 0, effects: effects };
      var props = Object.assign({}, el.props, { children: el.children.length === 1 ? el.children[0] : el.children });
      var rendered;
      try {
        rendered = el.type(props);
      } finally {
        current = previous;
      }
      resolveChildren([rendered], fullPath, depth + 1).forEach(function (n) { out.push(n); });
      // After the children's, as in React.
      effects.forEach(function (e) { pendingEffects.push(e); });
      return;
    }

    if (el.type === FRAGMENT) {
      resolveChildren(el.children, path, depth + 1).forEach(function (n) { out.push(n); });
      return;
    }

    var props = {};
    Object.keys(el.props).forEach(function (k) {
      props[k] = serializeProp(el.props[k], path + '#' + k, depth);
    });
    out.push({
      type: String(el.type),
      key: el.key !== undefined ? String(el.key) : undefined,
      props: props,
      children: resolveChildren(el.children, path, depth + 1),
    });
  }

  var hostComponents = new Set(${JSON.stringify(HOST_COMPONENTS)});
  var moduleExports = ${JSON.stringify(SCRIPT_MODULES)};
  var exportedBy = new Map();
  var modules = new Map();

  Object.keys(moduleExports).forEach(function (moduleName) {
    moduleExports[moduleName].forEach(function (name) { exportedBy.set(name, moduleName); });
  });

  Object.keys(moduleExports).forEach(function (moduleName) {
    var exports = {};
    moduleExports[moduleName].forEach(function (name) {
      var value = hostComponents.has(name) ? name : runtime[name];
      if (value === undefined) throw new Error('Module "' + moduleName + '" lists "' + name + '", which the prelude does not define');
      exports[name] = value;
      g[name] = value;
    });
    // Sucrase reads named imports as properties at the point of use. Without
    // this check, a name imported from the wrong module renders as an unknown
    // component or fails as "not a function", which doesn't say what to fix.
    modules.set(moduleName, new Proxy(exports, {
      get: function (target, key) {
        if (typeof key === 'string' && !(key in target) && exportedBy.has(key)) {
          throw new Error('"' + key + '" is not exported by "' + moduleName + '". Import it from "' + exportedBy.get(key) + '".');
        }
        return target[key];
      },
    }));
  });

  var Root = null;

  g.__load = function (code) {
    var module = { exports: {} };
    var factory = new Function('require', 'module', 'exports', code);
    factory(function (name) {
      if (modules.has(name)) return modules.get(name);
      throw new Error('Cannot import "' + name + '". Scripts can import ' + Array.from(modules.keys()).map(function (m) { return '"' + m + '"'; }).join(', ') + '.');
    }, module, module.exports);
    Root = module.exports.default || module.exports;
    if (typeof Root !== 'function') throw new Error('The script must export a default function component');
  };

  g.__render = function (contextJson) {
    hostContext = JSON.parse(contextJson);
    nextHandlers = new Map();
    pendingEffects = [];
    queryRequests = {};
    visited = new Set();
    dirty = false;
    nodeCount = 0;
    var tree = resolveChildren([h(Root, {})], '', 0);
    hookStore.forEach(function (slots, path) {
      if (visited.has(path)) return;
      hookStore.delete(path);
      slots.forEach(function (slot) { if (slot && slot.$$effect) cleanUp(slot); });
    });
    // As in React, every cleanup runs before any effect.
    var effects = pendingEffects;
    pendingEffects = [];
    effects.forEach(function (e) { cleanUp(e.effect); });
    effects.forEach(function (e) {
      e.effect.ran = true;
      e.effect.deps = e.deps;
      e.effect.cleanup = e.fn();
    });
    return JSON.stringify({ tree: tree, queries: queryRequests, settled: !dirty });
  };

  g.__commit = function () {
    handlers = nextHandlers;
  };

  g.__invoke = function (id, argsJson) {
    var fn = handlers.get(id);
    if (!fn) return false;
    dirty = false;
    fn.apply(null, JSON.parse(argsJson));
    return dirty;
  };

  g.__setQueryResult = function (key, resultJson) {
    queryResults.set(key, JSON.parse(resultJson));
  };

  function format(args) {
    return Array.prototype.map.call(args, function (a) {
      if (typeof a === 'string') return a;
      try { return JSON.stringify(a); } catch (e) { return String(a); }
    }).join(' ');
  }
  g.console = {
    log: function () { __hostLog('log', format(arguments)); },
    warn: function () { __hostLog('warn', format(arguments)); },
    error: function () { __hostLog('error', format(arguments)); },
  };
})();
`;
