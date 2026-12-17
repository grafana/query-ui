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
  isFnRef,
  isNodesRef,
  num,
  oneOf,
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

function icon(value: unknown) {
  return isIconName(value) ? value : undefined;
}

const ALIGN = [
  'flex-start',
  'flex-end',
  'center',
  'baseline',
  'stretch',
] as const;
const JUSTIFY = [
  'flex-start',
  'flex-end',
  'center',
  'space-between',
  'space-around',
] as const;

function GridHost({ props, children }: HostProps) {
  const columns = num(props.columns, 1, 12);
  const minColumnWidth = num(props.minColumnWidth, 120, 1200) ?? 360;
  const rowHeight = num(props.rowHeight, 60, 1200) ?? 300;
  return (
    <GridPanelLayout
      templateColumns={
        columns
          ? `repeat(${Math.round(columns)}, minmax(0, 1fr))`
          : `repeat(auto-fit, minmax(${minColumnWidth}px, 1fr))`
      }
      autoRows={`${rowHeight}px`}
      rowGap={num(props.gap, 0, 6) ?? 1}
      columnGap={num(props.gap, 0, 6) ?? 1}
      md={{ templateColumns: '1fr' }}
    >
      {children}
    </GridPanelLayout>
  );
}

function GridItemHost({ props, children }: HostProps) {
  const colSpan = num(props.colSpan, 1, 12);
  const rowSpan = num(props.rowSpan, 1, 12);
  return (
    <GridPanelLayoutItem
      gridColumn={colSpan ? `span ${Math.round(colSpan)}` : undefined}
      gridRow={rowSpan ? `span ${Math.round(rowSpan)}` : undefined}
    >
      {children}
    </GridPanelLayoutItem>
  );
}

function StackHost({ props, children }: HostProps) {
  return (
    <Stack
      direction={oneOf(props.direction, ['row', 'column'] as const) ?? 'row'}
      gap={spacing(props.gap) ?? 1}
      alignItems={oneOf(props.alignItems, ALIGN)}
      justifyContent={oneOf(props.justifyContent, JUSTIFY)}
      wrap={bool(props.wrap)}
      grow={num(props.grow, 0, 10)}
    >
      {children}
    </Stack>
  );
}

function BoxHost({ props, children }: HostProps) {
  return (
    <Box
      padding={spacing(props.padding)}
      backgroundColor={oneOf(props.backgroundColor, [
        'primary',
        'secondary',
        'canvas',
      ] as const)}
      borderStyle={oneOf(props.borderStyle, ['solid', 'dashed'] as const)}
      borderColor={oneOf(props.borderColor, [
        'weak',
        'medium',
        'strong',
      ] as const)}
      borderRadius={oneOf(props.borderRadius, [
        'default',
        'sm',
        'md',
        'lg',
        'pill',
        'circle',
      ] as const)}
      grow={num(props.grow, 0, 10)}
    >
      {children}
    </Box>
  );
}

const TEXT_VARIANTS = [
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
        'error',
        'success',
        'warning',
        'info',
      ] as const)}
      weight={oneOf(props.weight, ['regular', 'medium', 'bold'] as const)}
      italic={bool(props.italic)}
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
        'destructive',
        'success',
      ] as const)}
      fill={oneOf(props.fill, ['solid', 'outline', 'text'] as const)}
      size={oneOf(props.size, ['sm', 'md', 'lg'] as const)}
      icon={icon(props.icon)}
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

  // In a Grid the cell sets the height; elsewhere the script has to give one.
  const height = num(props.height, 80, 1200);
  return height ? <div style={{ height }}>{panel}</div> : panel;
}

const HOST_RENDERERS: Record<string, (props: HostProps) => ReactNode> = {
  Grid: GridHost,
  GridItem: GridItemHost,
  Stack: StackHost,
  Box: BoxHost,
  Text: TextHost,
  Badge: BadgeHost,
  Button: ButtonHost,
  RadioButtonGroup: RadioButtonGroupHost,
  Switch: SwitchHost,
  Panel: PanelHost,
};
