/**
 * A dashboard script as an AI agent would write it. It runs inside the QuickJS
 * sandbox, so it can only use what `@grafana/react`, `@grafana/ui` and
 * `@grafana/query-ui` export.
 *
 * Kept as a string because the app never executes it with the page's own
 * JavaScript engine. Avoid template literals in the script: this file wraps
 * it in one.
 */
export const serviceHealthScript = String.raw`import { useState } from '@grafana/react';
import { Badge, Box, Button, RadioButtonGroup, Stack, Switch, Text } from '@grafana/ui';
import { GridPanelLayout, GridPanelLayoutItem, Panel, useQuery } from '@grafana/query-ui';

const SERVICES = ['checkout', 'payments', 'search', 'auth', 'catalog', 'shipping'];

type Health = 'ok' | 'warning' | 'critical';

const ERROR_THRESHOLDS = [
  { value: null, color: 'green' },
  { value: 3, color: 'orange' },
  { value: 5, color: 'red' },
];

// TestData random walks stand in for real metrics. TestData seeds the walk
// from the time range, so a hash of env and service varies the start value
// and spread to give each service its own numbers. TestData ignores the env
// and service fields; they keep each query's cache entry separate.
function hash(text: string) {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 1000003;
  return h;
}

function errorRateQuery(env: string, service: string) {
  const h = hash(env + service);
  return {
    scenarioId: 'random_walk',
    seriesCount: 1,
    alias: service,
    env,
    service,
    startValue: 0.5 + (h % 70) / 10,
    min: 0,
    max: 10,
    spread: 0.3 + (h % 5) / 10,
  };
}

function latencyQuery(env: string, service: string) {
  const h = hash(env + service);
  return {
    scenarioId: 'random_walk',
    seriesCount: 3,
    alias: '__server_names',
    env,
    service,
    startValue: 80 + (h % 300),
    min: 20,
    max: 600,
    spread: 10 + (h % 30),
  };
}

function healthOf(errorRate: number | null): Health {
  if (errorRate === null) return 'ok';
  if (errorRate >= 5) return 'critical';
  if (errorRate >= 3) return 'warning';
  return 'ok';
}

const HEALTH_BADGE = { ok: 'green', warning: 'orange', critical: 'red' };

export default function ServiceHealth() {
  const [env, setEnv] = useState('prod');
  const [onlyUnhealthy, setOnlyUnhealthy] = useState(false);
  const [open, setOpen] = useState<string[]>([]);

  // Ask for every service's error rate. The script only sees reduced stats;
  // the Stat panels below run the same queries and share the result.
  const health: Record<string, Health> = {};
  const errorRate: Record<string, number | null> = {};
  for (const service of SERVICES) {
    const result = useQuery(errorRateQuery(env, service));
    errorRate[service] = result.series.length ? result.series[0].last : null;
    health[service] = healthOf(errorRate[service]);
  }

  const critical = SERVICES.filter((s) => health[s] === 'critical');
  const visible = onlyUnhealthy ? SERVICES.filter((s) => health[s] !== 'ok') : SERVICES;

  const toggle = (service: string) =>
    setOpen((current) =>
      current.includes(service) ? current.filter((s) => s !== service) : current.concat([service])
    );

  return (
    <Stack direction="column" gap={2}>
      <Stack alignItems="center" justifyContent="space-between" wrap>
        <Stack alignItems="center" gap={2}>
          <Text element="h3" variant="h3">Checkout platform</Text>
          <RadioButtonGroup
            size="sm"
            value={env}
            options={[{ label: 'Production', value: 'prod' }, { label: 'Staging', value: 'staging' }]}
            onChange={(value) => setEnv(value)}
          />
          <Switch label="Only unhealthy" value={onlyUnhealthy} onChange={setOnlyUnhealthy} />
        </Stack>
        {open.length > 0 && (
          <Button variant="secondary" size="sm" icon="times" fill="text" onClick={() => setOpen([])}>
            Close all drilldowns
          </Button>
        )}
      </Stack>

      {critical.length > 0 && (
        <Box padding={1.5} borderStyle="solid" borderColor="weak" borderRadius="default" backgroundColor="secondary">
          <Stack alignItems="center" gap={1} wrap>
            <Badge color="red" icon="exclamation-triangle" text={critical.length + ' critical'} />
            <Text>Error rate above 5% for</Text>
            {critical.map((s) => (
              <Text key={s} weight="bold">{s}</Text>
            ))}
            <Button
              size="sm"
              icon="search-plus"
              onClick={() => setOpen((current) => current.concat(critical.filter((s) => !current.includes(s))))}
            >
              Investigate all
            </Button>
          </Stack>
        </Box>
      )}

      {visible.length === 0 ? (
        <Box padding={3} borderStyle="dashed" borderColor="weak" borderRadius="default">
          <Text color="success">All services in {env} are healthy.</Text>
        </Box>
      ) : (
        <GridPanelLayout minColumnWidth={220} rowHeight={150}>
          {visible.map((service) => (
            <Panel
              key={service}
              viz="stat"
              title={service}
              description={'Error rate for ' + service + ' in ' + env}
              query={errorRateQuery(env, service)}
              unit="percent"
              decimals={1}
              thresholds={ERROR_THRESHOLDS}
              options={{ colorMode: 'background', graphMode: 'area' }}
              actions={
                <Button
                  variant="secondary"
                  size="sm"
                  fill="text"
                  icon={open.includes(service) ? 'angle-up' : 'search-plus'}
                  tooltip={open.includes(service) ? 'Hide details' : 'Show details'}
                  onClick={() => toggle(service)}
                />
              }
            />
          ))}
        </GridPanelLayout>
      )}

      {open.map((service) => (
        <ServiceDetail
          key={service}
          service={service}
          env={env}
          health={health[service]}
          errorRate={errorRate[service]}
          onClose={() => toggle(service)}
        />
      ))}
    </Stack>
  );
}

interface ServiceDetailProps {
  service: string;
  env: string;
  health: Health;
  errorRate: number | null;
  onClose: () => void;
}

// Each drilldown keeps its own tab and instance selection. Closing it drops
// that state, like unmounting a React component.
function ServiceDetail({ service, env, health, errorRate, onClose }: ServiceDetailProps) {
  const [tab, setTab] = useState('latency');
  const [instance, setInstance] = useState<string | null>(null);

  const latency = useQuery(latencyQuery(env, service));
  const slowest = latency.series.slice().sort((a, b) => (b.last ?? 0) - (a.last ?? 0))[0];

  return (
    <Box padding={2} borderStyle="solid" borderColor="weak" borderRadius="default">
      <Stack direction="column" gap={2}>
        <Stack alignItems="center" justifyContent="space-between" wrap>
          <Stack alignItems="center" gap={1}>
            <Text element="h4" variant="h4">{service}</Text>
            <Badge color={HEALTH_BADGE[health]} text={health} />
            {errorRate !== null && <Text color="secondary">{errorRate.toFixed(1)}% errors</Text>}
          </Stack>
          <Stack alignItems="center" gap={1}>
            <RadioButtonGroup
              size="sm"
              value={tab}
              options={[
                { label: 'Latency', value: 'latency', icon: 'clock-nine' },
                { label: 'Errors', value: 'errors', icon: 'bug' },
                { label: 'Saturation', value: 'saturation', icon: 'dashboard' },
              ]}
              onChange={setTab}
            />
            <Button variant="secondary" size="sm" icon="times" fill="text" tooltip="Close drilldown" onClick={onClose} />
          </Stack>
        </Stack>

        {tab === 'latency' && (
          <GridPanelLayout columns={3} rowHeight={260}>
            <GridPanelLayoutItem colSpan={2}>
              <Panel
                viz="timeseries"
                title={'Latency by instance: ' + service}
                query={latencyQuery(env, service)}
                unit="ms"
                legend="table"
                custom={{ fillOpacity: 10, lineWidth: 2 }}
                thresholds={[{ value: null, color: 'green' }, { value: 400, color: 'red' }]}
              />
            </GridPanelLayoutItem>
            <Panel
              viz="bargauge"
              title="Current latency"
              query={latencyQuery(env, service)}
              unit="ms"
              reducer="lastNotNull"
              max={600}
              thresholds={[{ value: null, color: 'green' }, { value: 250, color: 'orange' }, { value: 400, color: 'red' }]}
              options={{ displayMode: 'gradient', orientation: 'horizontal' }}
            />
          </GridPanelLayout>
        )}

        {tab === 'errors' && (
          <GridPanelLayout columns={3} rowHeight={260}>
            <GridPanelLayoutItem colSpan={2}>
              <Panel
                viz="timeseries"
                title={'Error rate: ' + service}
                query={errorRateQuery(env, service)}
                unit="percent"
                thresholds={ERROR_THRESHOLDS}
                custom={{ fillOpacity: 25, drawStyle: 'bars' }}
              />
            </GridPanelLayoutItem>
            <Panel
              viz="gauge"
              title="Error budget used"
              query={errorRateQuery(env, service)}
              unit="percent"
              min={0}
              max={10}
              thresholds={ERROR_THRESHOLDS}
            />
          </GridPanelLayout>
        )}

        {tab === 'saturation' && (
          <GridPanelLayout columns={2} rowHeight={240}>
            <Panel
              viz="timeseries"
              title="CPU"
              query={{ scenarioId: 'random_walk', seriesCount: 3, alias: '__server_names', service, metric: 'cpu', min: 0, max: 100, startValue: 40 }}
              unit="percent"
              stack="normal"
              custom={{ fillOpacity: 40 }}
            />
            <Panel
              viz="timeseries"
              title="Memory"
              query={{ scenarioId: 'random_walk', seriesCount: 3, alias: '__server_names', service, metric: 'memory', min: 0, max: 8, startValue: 3 }}
              unit="decgbytes"
            />
          </GridPanelLayout>
        )}

        <Stack alignItems="center" gap={1} wrap>
          <Text color="secondary">Instances:</Text>
          {latency.state === 'loading' && <Text color="secondary" italic>loading</Text>}
          {latency.series.map((s) => (
            <Button
              key={s.name}
              size="sm"
              variant={instance === s.name ? 'primary' : 'secondary'}
              icon={s === slowest ? 'fire' : 'server'}
              tooltip={'Last ' + Math.round(s.last ?? 0) + ' ms'}
              onClick={() => setInstance(instance === s.name ? null : s.name)}
            >
              {s.name}
            </Button>
          ))}
        </Stack>

        {instance && <InstanceDetail service={service} instance={instance} onClose={() => setInstance(null)} />}
      </Stack>
    </Box>
  );
}

// Second drilldown level, opened from an instance button.
function InstanceDetail({ service, instance, onClose }: { service: string; instance: string; onClose: () => void }) {
  const [showRaw, setShowRaw] = useState(false);
  const query = { scenarioId: 'random_walk', seriesCount: 4, alias: '__house_locations', instance, min: 0, startValue: 50 };

  return (
    <Box padding={1.5} borderStyle="dashed" borderColor="weak" borderRadius="default" backgroundColor="secondary">
      <Stack direction="column" gap={1}>
        <Stack alignItems="center" justifyContent="space-between">
          <Text element="h5" variant="h5">{instance} ({service})</Text>
          <Stack alignItems="center" gap={1}>
            <Switch label="Show table" value={showRaw} onChange={setShowRaw} />
            <Button variant="secondary" icon="times" fill="text" size="sm" onClick={onClose} />
          </Stack>
        </Stack>
        <GridPanelLayout columns={showRaw ? 2 : 1} rowHeight={220}>
          <Panel viz="timeseries" title="Requests by region" query={query} unit="reqps" stack="normal" custom={{ fillOpacity: 30 }} />
          {showRaw && <Panel viz="table" title="Raw samples" query={query} />}
        </GridPanelLayout>
      </Stack>
    </Box>
  );
}
`;
