import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { isIconName, type ThemeSpacingTokens } from '@grafana/data';
import {
  GridPanelLayout,
  GridPanelLayoutItem,
  useDataQuery,
  VizPanel,
} from '@grafana/query-ui';
import {
  Alert,
  Badge,
  Box,
  Button,
  InlineSwitch,
  RadioButtonGroup,
  Stack,
  Text,
} from '@grafana/ui';

import type { ScriptNode, ScriptQuery } from '../sandbox/api';
import {
  bool,
  cssSize,
  flex,
  flexBasis,
  isFnRef,
  isNodesRef,
  num,
  oneOf,
  responsive,
  str,
  toDataQuery,
  type RawProps,
} from './props';
import { buildVizConfig, VIZ_CONFIG_PROPS } from './vizConfig';

export type HandlerArg = string | number | boolean | null;

export interface ScriptRuntime {
  /** Calls a script handler. Arguments must be plain data; never pass DOM events or host objects. */
  invoke(handlerId: string, args: HandlerArg[]): void;
  /** Data source for script queries that don't name one. */
  defaultDatasourceUid?: string;
}

export const ScriptRuntimeContext = createContext<ScriptRuntime>({
  invoke: () => {},
});

interface HostProps {
  props: RawProps;
  children: ReactNode;
  childCount: number;
}

/**
 * Renders a serialized sandbox tree. Strings become React text nodes, which
 * React escapes. Elements must name an allowlisted host component; anything
 * else renders as an error box instead of reaching the DOM.
 */
export function ScriptNodes({ nodes }: { nodes: ScriptNode[] }) {
  return (
    <>
      {nodes.map((node, i) => {
        if (typeof node === 'string') {
          return node;
        }
        const key = node.key ?? `${node.type}-${i}`;
        const Host = Object.hasOwn(HOST_RENDERERS, node.type)
          ? HOST_RENDERERS[node.type]
          : undefined;
        if (!Host) {
          return (
            <Alert
              key={key}
              severity="error"
              title={`Unknown component <${node.type.slice(0, 40)}>`}
            >
              Scripts can only render components from @grafana/ui and
              @grafana/query-ui.
            </Alert>
          );
        }
        return (
          <Host key={key} props={node.props} childCount={node.children.length}>
            <ScriptNodes nodes={node.children} />
          </Host>
        );
      })}
    </>
  );
}

function useHandler<A extends HandlerArg[]>(ref: unknown) {
  const runtime = useContext(ScriptRuntimeContext);
  return isFnRef(ref)
    ? (...args: A) => runtime.invoke(ref.$fn, args)
    : undefined;
}

function nodesProp(value: unknown): ReactNode {
  return isNodesRef(value) ? <ScriptNodes nodes={value.$nodes} /> : undefined;
}

const SPACING: ThemeSpacingTokens[] = [
  0, 0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10,
];

function spacing(value: unknown): ThemeSpacingTokens | undefined {
  return SPACING.includes(value as ThemeSpacingTokens)
    ? (value as ThemeSpacingTokens)
    : undefined;
}

function responsiveSpacing(value: unknown) {
  return responsive(value, spacing);
}

function responsiveOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
) {
  return responsive(value, (v) => oneOf(v, allowed));
}

function responsiveNum(value: unknown, min: number, max: number) {
  return responsive(value, (v) => num(v, min, max));
}

/** @grafana/ui's flex and size props, which `Stack` and `Box` share. */
function flexAndSize(props: RawProps) {
  return {
    grow: responsiveNum(props.grow, 0, 10),
    shrink: responsiveNum(props.shrink, 0, 10),
    basis: responsive(props.basis, flexBasis),
    flex: responsive(props.flex, flex),
    width: responsive(props.width, cssSize),
    minWidth: responsive(props.minWidth, cssSize),
    maxWidth: responsive(props.maxWidth, cssSize),
    height: responsive(props.height, cssSize),
    minHeight: responsive(props.minHeight, cssSize),
    maxHeight: responsive(props.maxHeight, cssSize),
  };
}

function icon(value: unknown) {
  return isIconName(value) ? value : undefined;
}

const ALIGN = [
  'stretch',
  'flex-start',
  'flex-end',
  'center',
  'baseline',
  'start',
  'end',
  'self-start',
  'self-end',
] as const;
const JUSTIFY = [
  'flex-start',
  'flex-end',
  'center',
  'space-between',
  'space-around',
  'space-evenly',
  'stretch',
  'start',
  'end',
  'left',
  'right',
] as const;
const DIRECTION = ['row', 'row-reverse', 'column', 'column-reverse'] as const;
const STATUS = ['error', 'success', 'warning', 'info'] as const;

function GridPanelLayoutHost({ props, children }: HostProps) {
  return (
    <GridPanelLayout
      columns={num(props.columns, 1, 12)}
      minColumnWidth={num(props.minColumnWidth, 120, 1200)}
      rowHeight={num(props.rowHeight, 60, 1200)}
      gap={num(props.gap, 0, 6)}
      fillHeight={bool(props.fillHeight)}
    >
      {children}
    </GridPanelLayout>
  );
}

function GridPanelLayoutItemHost({ props, children }: HostProps) {
  return (
    <GridPanelLayoutItem
      colSpan={num(props.colSpan, 1, 12)}
      rowSpan={num(props.rowSpan, 1, 12)}
    >
      {children}
    </GridPanelLayoutItem>
  );
}

function StackHost({ props, children }: HostProps) {
  return (
    <Stack
      direction={responsiveOneOf(props.direction, DIRECTION)}
      gap={responsiveSpacing(props.gap)}
      rowGap={responsiveSpacing(props.rowGap)}
      columnGap={responsiveSpacing(props.columnGap)}
      alignItems={responsiveOneOf(props.alignItems, ALIGN)}
      justifyContent={responsiveOneOf(props.justifyContent, JUSTIFY)}
      wrap={responsive(
        props.wrap,
        (v) => bool(v) ?? oneOf(v, ['nowrap', 'wrap', 'wrap-reverse'] as const),
      )}
      {...flexAndSize(props)}
    >
      {children}
    </Stack>
  );
}

function BoxHost({ props, children }: HostProps) {
  return (
    <Box
      margin={responsiveSpacing(props.margin)}
      marginX={responsiveSpacing(props.marginX)}
      marginY={responsiveSpacing(props.marginY)}
      marginTop={responsiveSpacing(props.marginTop)}
      marginBottom={responsiveSpacing(props.marginBottom)}
      marginLeft={responsiveSpacing(props.marginLeft)}
      marginRight={responsiveSpacing(props.marginRight)}
      padding={responsiveSpacing(props.padding)}
      paddingX={responsiveSpacing(props.paddingX)}
      paddingY={responsiveSpacing(props.paddingY)}
      paddingTop={responsiveSpacing(props.paddingTop)}
      paddingBottom={responsiveSpacing(props.paddingBottom)}
      paddingLeft={responsiveSpacing(props.paddingLeft)}
      paddingRight={responsiveSpacing(props.paddingRight)}
      gap={responsiveSpacing(props.gap)}
      direction={responsiveOneOf(props.direction, DIRECTION)}
      alignItems={responsiveOneOf(props.alignItems, ALIGN)}
      justifyContent={responsiveOneOf(props.justifyContent, JUSTIFY)}
      display={responsiveOneOf(props.display, [
        'flex',
        'block',
        'inline',
        'inline-block',
        'none',
      ] as const)}
      backgroundColor={responsiveOneOf(props.backgroundColor, [
        'primary',
        'secondary',
        'canvas',
        'elevated',
        ...STATUS,
      ] as const)}
      borderStyle={responsiveOneOf(props.borderStyle, [
        'solid',
        'dashed',
      ] as const)}
      borderColor={responsiveOneOf(props.borderColor, [
        'weak',
        'medium',
        'strong',
        ...STATUS,
      ] as const)}
      borderRadius={responsiveOneOf(props.borderRadius, [
        'default',
        'sm',
        'md',
        'lg',
        'pill',
        'circle',
      ] as const)}
      boxShadow={responsiveOneOf(props.boxShadow, ['z1', 'z2', 'z3'] as const)}
      {...flexAndSize(props)}
    >
      {children}
    </Box>
  );
}

const TEXT_VARIANTS = [
  'xxl',
  'xl',
  'lg',
  'md',
  'base',
  'sm',
  'code',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'body',
  'bodySmall',
] as const;
const TEXT_ELEMENTS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'span',
  'p',
  'li',
] as const;

function TextHost({ props, children }: HostProps) {
  return (
    <Text
      element={oneOf(props.element, TEXT_ELEMENTS)}
      variant={oneOf(props.variant, TEXT_VARIANTS)}
      color={oneOf(props.color, [
        'primary',
        'secondary',
        'disabled',
        'link',
        'maxContrast',
        ...STATUS,
      ] as const)}
      weight={oneOf(props.weight, [
        'light',
        'regular',
        'medium',
        'bold',
      ] as const)}
      italic={bool(props.italic)}
      truncate={bool(props.truncate)}
      tabular={bool(props.tabular)}
      textAlignment={oneOf(props.textAlignment, [
        'left',
        'right',
        'center',
        'justify',
        'start',
        'end',
      ] as const)}
    >
      <>{children}</>
    </Text>
  );
}

const BADGE_COLORS = [
  'blue',
  'red',
  'green',
  'orange',
  'purple',
  'darkgrey',
  'brand',
] as const;
type BadgeColor = (typeof BADGE_COLORS)[number];

function BadgeHost({ props }: HostProps) {
  return (
    <Badge
      text={str(props.text, 80) ?? ''}
      // @grafana/ui's types require a color, but its Badge draws without one.
      color={oneOf(props.color, BADGE_COLORS) as BadgeColor}
      icon={icon(props.icon)}
      tooltip={str(props.tooltip)}
    />
  );
}

function ButtonHost({ props, children, childCount }: HostProps) {
  const onClick = useHandler(props.onClick);
  return (
    <Button
      variant={oneOf(props.variant, [
        'primary',
        'secondary',
        'accent',
        'destructive',
        'success',
      ] as const)}
      fill={oneOf(props.fill, ['solid', 'outline', 'text'] as const)}
      size={oneOf(props.size, ['xs', 'sm', 'md', 'lg'] as const)}
      icon={icon(props.icon)}
      iconPlacement={oneOf(props.iconPlacement, ['left', 'right'] as const)}
      fullWidth={bool(props.fullWidth)}
      tooltip={str(props.tooltip)}
      // Icon-only buttons need a name for screen readers; the tooltip is the closest one.
      aria-label={childCount === 0 ? str(props.tooltip) : undefined}
      disabled={bool(props.disabled)}
      // The DOM event stays on the host side; the script handler gets no arguments.
      onClick={onClick ? () => onClick() : undefined}
    >
      {children}
    </Button>
  );
}

type OptionValue = string | number;

function isOptionValue(value: unknown): value is OptionValue {
  return typeof value === 'string' || typeof value === 'number';
}

function RadioButtonGroupHost({ props }: HostProps) {
  const onChange = useHandler<[OptionValue]>(props.onChange);
  const options = Array.isArray(props.options)
    ? props.options.slice(0, 20).flatMap((o: RawProps) => {
        const value =
          typeof o?.value === 'string' || typeof o?.value === 'number'
            ? o.value
            : undefined;
        return value === undefined
          ? []
          : [
              {
                value,
                label: str(o.label, 80) ?? String(value),
                icon: icon(o.icon),
              },
            ];
      })
    : [];
  return (
    <RadioButtonGroup<OptionValue>
      options={options}
      value={
        typeof props.value === 'string' || typeof props.value === 'number'
          ? props.value
          : undefined
      }
      size={oneOf(props.size, ['sm', 'md'] as const)}
      disabled={bool(props.disabled)}
      disabledOptions={
        Array.isArray(props.disabledOptions)
          ? props.disabledOptions.slice(0, 20).filter(isOptionValue)
          : undefined
      }
      fullWidth={bool(props.fullWidth)}
      onChange={(v) => onChange?.(v)}
    />
  );
}

function SwitchHost({ props }: HostProps) {
  const onChange = useHandler<[boolean]>(props.onChange);
  return (
    <InlineSwitch
      label={str(props.label, 80)}
      showLabel={Boolean(props.label)}
      value={bool(props.value) ?? false}
      disabled={bool(props.disabled)}
      invalid={bool(props.invalid)}
      onChange={(e) => onChange?.(e.currentTarget.checked)}
    />
  );
}

function PanelHost({ props }: HostProps) {
  const configKey = JSON.stringify(VIZ_CONFIG_PROPS.map((k) => props[k]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const vizConfig = useMemo(() => buildVizConfig(props), [configKey]);

  const { defaultDatasourceUid } = useContext(ScriptRuntimeContext);
  const query = toDataQuery(props.query as ScriptQuery, defaultDatasourceUid);
  const data = useDataQuery({
    queries: query ? [query] : [],
    enabled: Boolean(query),
    maxDataPoints: num(props.maxDataPoints, 10, 2000) ?? 200,
  });

  const panel = (
    <VizPanel
      title={str(props.title, 200)}
      description={str(props.description, 2000)}
      vizConfig={vizConfig}
      data={data.data}
      actions={nodesProp(props.actions)}
    />
  );

  // In a GridPanelLayout the cell sets the height; elsewhere the script has to give one.
  const height = num(props.height, 80, 1200);
  return height ? <div style={{ height }}>{panel}</div> : panel;
}

const HOST_RENDERERS: Record<string, (props: HostProps) => ReactNode> = {
  GridPanelLayout: GridPanelLayoutHost,
  GridPanelLayoutItem: GridPanelLayoutItemHost,
  Stack: StackHost,
  Box: BoxHost,
  Text: TextHost,
  Badge: BadgeHost,
  Button: ButtonHost,
  RadioButtonGroup: RadioButtonGroupHost,
  Switch: SwitchHost,
  Panel: PanelHost,
};
