# @grafana/query-ui-scripthost

## 0.2.0

### Minor Changes

- [#160](https://github.com/grafana/query-ui/pull/160) [`2f9b2a7`](https://github.com/grafana/query-ui/commit/2f9b2a751e876a3a203b3e0e59bc810f816eae5c) Thanks [@stevesg](https://github.com/stevesg)! - Script components exported from `@grafana/ui` now take the prop names and defaults of the components they're named after. Breaking changes for scripts:
  
  - `Box` takes `backgroundColor`, `borderStyle`, `borderColor` and `borderRadius` in place of `background` and `border`. `borderStyle` no longer sets a border color and radius of its own.
  - `Stack`'s `grow` sets flex-grow, as in `@grafana/ui`, rather than `flex`.
  - `Text` takes `element` and renders a span unless it's set. The element no longer follows a heading `variant`.
  - `Button`, `RadioButtonGroup` and `Badge` use `@grafana/ui`'s defaults: `Button` is primary and medium, `RadioButtonGroup` is medium, and `Badge` has no default color.

- [#170](https://github.com/grafana/query-ui/pull/170) [`db7d9d4`](https://github.com/grafana/query-ui/commit/db7d9d41cfcf70aa29a21d4c9c8c8253a478faba) Thanks [@stevesg](https://github.com/stevesg)! - Script components exported from `@grafana/ui` accept more of their components' values and props:
  
  - `Stack` takes `rowGap`, `columnGap`, the reverse directions, `wrap` values and the full `alignItems` and `justifyContent` lists.
  - `Box` takes margins, per-side padding, `gap`, `direction`, `alignItems`, `justifyContent`, `display`, `boxShadow`, the `elevated` background, and status background and border colors.
  - `Text` takes the newer variants (`xxl` to `sm`, `code`), the `light` weight, the `link` and `maxContrast` colors, `truncate`, `tabular` and `textAlignment`.
  - `Button` takes the `accent` variant, the `xs` size, `iconPlacement` and `fullWidth`.
  - `Badge` takes the `brand` color.
  - `RadioButtonGroup` takes `disabled`, `disabledOptions` and `fullWidth`.
  - `Switch` takes `disabled` and `invalid`.

### Patch Changes

- Updated dependencies [[`64b941e`](https://github.com/grafana/query-ui/commit/64b941ec238bd73e176f67d5ee1468a09f426f67), [`ca54c98`](https://github.com/grafana/query-ui/commit/ca54c98f0be58f0878743a74712f7ddd3ae9abfb), [`005110b`](https://github.com/grafana/query-ui/commit/005110baefad6771a3f84136af6578395fc4ca2c), [`3a15b78`](https://github.com/grafana/query-ui/commit/3a15b7879fbfe4502bd1278154d5a0b138027d76), [`72c4f3d`](https://github.com/grafana/query-ui/commit/72c4f3d1ff7479160ee6d6eaa4d3269b819a1f4f), [`3a15b78`](https://github.com/grafana/query-ui/commit/3a15b7879fbfe4502bd1278154d5a0b138027d76), [`c196372`](https://github.com/grafana/query-ui/commit/c196372f5a2b8966d18ab49db66bc278beece893), [`3a15b78`](https://github.com/grafana/query-ui/commit/3a15b7879fbfe4502bd1278154d5a0b138027d76), [`526603c`](https://github.com/grafana/query-ui/commit/526603c57b4588c530e9ae941b1b28b8d7ad379c), [`69b843b`](https://github.com/grafana/query-ui/commit/69b843b8be16189bf184275ec918b9c097a56169), [`9d25a70`](https://github.com/grafana/query-ui/commit/9d25a70c831e15e139e048534d8257e25b9a07cc), [`0aaa7e0`](https://github.com/grafana/query-ui/commit/0aaa7e0a7e3c8b021768ccaf25379fea079a70ce), [`49ee5ff`](https://github.com/grafana/query-ui/commit/49ee5ffc1e3863ed7f518a8d1e8e30ab62fd2c60)]:
  - @grafana/query-ui@0.3.0

## 0.1.0

### Minor Changes

- [#117](https://github.com/grafana/query-ui/pull/117) [`8a89dc0`](https://github.com/grafana/query-ui/commit/8a89dc0f63101a26ef916fae21de7a2d8b38a282) Thanks [@torkelo](https://github.com/torkelo)! - New package: run dashboard scripts in a QuickJS sandbox and render them with query-ui and Grafana UI components. Scripts import from `@grafana/react`, `@grafana/ui` and `@grafana/query-ui`.

### Patch Changes

- Updated dependencies [[`a261fd1`](https://github.com/grafana/query-ui/commit/a261fd1fb20eb9cb9ef73f7b39c3398e97244e9a), [`1145fb9`](https://github.com/grafana/query-ui/commit/1145fb9bbd0e5f01b14b1f28e6dab32b274391ac), [`e4bc705`](https://github.com/grafana/query-ui/commit/e4bc705880512fd330fcb5d14963170ccda4c3ad), [`3c25450`](https://github.com/grafana/query-ui/commit/3c25450f3816369f48a8f9bd445a68039f195faa), [`90ecca9`](https://github.com/grafana/query-ui/commit/90ecca9d6e01cfb51dfd6d5b70364edebf144567)]:
  - @grafana/query-ui@0.2.0
