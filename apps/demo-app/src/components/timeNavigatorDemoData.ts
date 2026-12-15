const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** How far back the data goes, wider than the navigator's two days so it can zoom out a step. */
const SPAN = 3 * 24 * HOUR;
const STEP = MINUTE;

/**
 * The `rawFrameContent` of the demo's testdata `raw_frame` queries: one frame
 * of one-minute points per panel, ending at the minute the demo opened.
 */
export interface TimeNavigatorDemoData {
  /** Requests per second. The navigator and the Requests panel both show it. */
  requests: string;
  /** Latency of three routes, in milliseconds. */
  latency: string;
  /** 4xx and 5xx responses per second. */
  errors: string;
  /** CPU usage, in percent. */
  cpu: string;
  /** The four incidents, as region annotations for an annotation query. */
  incidents: string;
}

/**
 * Fake service metrics for the time navigator demo: a daily traffic cycle with
 * four incidents that show up in every metric at the same time.
 *
 * - A traffic surge 40 hours ago: requests, latency and CPU spike.
 * - An outage 26 hours ago: requests drop for 20 minutes while 5xx errors and
 *   checkout latency soar, then retries cause a short burst of traffic.
 * - A slow degradation 14 hours ago: for 90 minutes, traffic rises a bit and
 *   gets noisy, and latency, errors and CPU stay high.
 * - A bot scan 3 hours ago: two short bursts of requests and 4xx errors, and
 *   slow logins. It falls in the panels' default range of the last 6 hours.
 *
 * The data is the same on every load, apart from the times, which end at `now`.
 */
export function createTimeNavigatorDemoData(now: number): TimeNavigatorDemoData {
  const end = Math.floor(now / MINUTE) * MINUTE;
  const random = mulberry32(13);
  const noise = (amount: number) => (random() * 2 - 1) * amount;

  const time: number[] = [];
  const requests: number[] = [];
  const checkout: number[] = [];
  const search: number[] = [];
  const login: number[] = [];
  const clientErrors: number[] = [];
  const serverErrors: number[] = [];
  const cpu: number[] = [];

  // Slow wander in traffic, so the curve isn't a plain sine wave
  let drift = 0;

  for (let t = end - SPAN; t <= end; t += STEP) {
    const day = dailyLoad(t);
    const { surge, outage, retries, degradation, scan } = incidentsAt(t, end);
    drift = drift * 0.99 + noise(0.6);

    // Incidents add a fixed amount of traffic, so they stand out at any time of day
    const traffic = 70 + 130 * day + 4 * drift + noise(4);
    const incidentTraffic = 300 * surge + 180 * retries + (60 + noise(25)) * degradation + 250 * scan;
    const idleCpu = 22 + 38 * day;

    time.push(t);
    requests.push(round((traffic + incidentTraffic) * (1 - 0.9 * outage), 1));
    checkout.push(
      round((170 + 60 * day + noise(12)) * (1 + 1.2 * surge + 1.5 * degradation) + (1100 + noise(150)) * outage, 0)
    );
    search.push(round((80 + 30 * day + noise(6)) * (1 + 3 * surge + 1.2 * degradation) + 350 * outage, 0));
    login.push(round((45 + 10 * day + noise(4)) * (1 + 2.5 * scan + 0.8 * degradation), 0));
    clientErrors.push(round(Math.max(0, 1.5 + 2.5 * day + noise(0.6)) + 28 * scan + 2 * surge, 2));
    serverErrors.push(
      round(
        Math.max(0, 0.15 + 0.35 * day + noise(0.15)) +
          6 * surge +
          (40 + noise(6)) * outage +
          (4 + noise(1.5)) * degradation,
        2
      )
    );
    cpu.push(
      round(
        clamp(
          idleCpu + noise(3) + 55 * surge + 30 * retries + 30 * degradation + 25 * scan - 0.7 * idleCpu * outage,
          0,
          100
        ),
        1
      )
    );
  }

  return {
    requests: toRawFrame(time, [{ name: 'Requests', values: requests }]),
    latency: toRawFrame(time, [
      { name: '/api/checkout', values: checkout },
      { name: '/api/search', values: search },
      { name: '/api/login', values: login },
    ]),
    errors: toRawFrame(time, [
      { name: '4xx', values: clientErrors },
      { name: '5xx', values: serverErrors },
    ]),
    cpu: toRawFrame(time, [{ name: 'CPU', values: cpu }]),
    incidents: toAnnotationFrame(incidentRegions(end)),
  };
}

/** When the incidents happen, for data that ends at `end`. */
function incidentTimes(end: number) {
  const outage = end - 26 * HOUR;

  return {
    surge: end - 40 * HOUR,
    outage: { start: outage, end: outage + 20 * MINUTE },
    retries: outage + 26 * MINUTE,
    degradation: { start: end - 14 * HOUR, end: end - 12.5 * HOUR },
    scan: [end - 3 * HOUR, end - 2 * HOUR - 40 * MINUTE],
  };
}

/** How strongly each incident is under way at `t`, from 0 to 1. */
function incidentsAt(t: number, end: number) {
  const { surge, outage, retries, degradation, scan } = incidentTimes(end);

  return {
    surge: bump(t, surge, 8 * MINUTE),
    outage: plateau(t, outage.start, outage.end, 2 * MINUTE),
    retries: bump(t, retries, 5 * MINUTE),
    degradation: plateau(t, degradation.start, degradation.end, 20 * MINUTE),
    scan: bump(t, scan[0], 4 * MINUTE) + bump(t, scan[1], 3 * MINUTE),
  };
}

interface IncidentRegion {
  time: number;
  timeEnd: number;
  text: string;
}

/** Each incident as a region that covers what it does to the metrics. */
function incidentRegions(end: number): IncidentRegion[] {
  const { surge, outage, retries, degradation, scan } = incidentTimes(end);

  return [
    { time: surge - 16 * MINUTE, timeEnd: surge + 16 * MINUTE, text: 'Traffic surge' },
    { time: outage.start, timeEnd: retries + 10 * MINUTE, text: 'Outage, then a burst of retries' },
    { time: degradation.start, timeEnd: degradation.end, text: 'Slow degradation' },
    { time: scan[0] - 8 * MINUTE, timeEnd: scan[1] + 6 * MINUTE, text: 'Bot scan' },
  ];
}

/** Traffic over the local day, from 0 at 02:00 to 1 at 14:00. */
function dailyLoad(t: number) {
  const date = new Date(t);
  const hours = date.getHours() + date.getMinutes() / 60;
  return (1 - Math.cos((2 * Math.PI * (hours - 2)) / 24)) / 2;
}

/** A bell curve that peaks at 1 at `center`. */
function bump(t: number, center: number, width: number) {
  return Math.exp(-0.5 * ((t - center) / width) ** 2);
}

/** 1 from `start` to `end`, easing in and out over `ramp`. */
function plateau(t: number, start: number, end: number, ramp: number) {
  return smoothstep((t - start) / ramp) * smoothstep((end - t) / ramp);
}

function smoothstep(x: number) {
  const v = clamp(x, 0, 1);
  return v * v * (3 - 2 * v);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** A small seeded random number generator, so every load gets the same data. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Serializes regions as the data frame JSON that `raw_frame` reads. An
 * annotation query turns the `time`, `timeEnd` and `text` fields into region
 * annotations.
 */
function toAnnotationFrame(regions: IncidentRegion[]) {
  const timeField = (name: string) => ({ name, type: 'time', typeInfo: { frame: 'time.Time' }, config: {} });

  return JSON.stringify([
    {
      schema: {
        fields: [
          timeField('time'),
          timeField('timeEnd'),
          { name: 'text', type: 'string', typeInfo: { frame: 'string' }, config: {} },
        ],
      },
      data: {
        values: [regions.map((r) => r.time), regions.map((r) => r.timeEnd), regions.map((r) => r.text)],
      },
    },
  ]);
}

/** Serializes one wide frame as the data frame JSON that `raw_frame` reads. */
function toRawFrame(time: number[], series: Array<{ name: string; values: number[] }>) {
  return JSON.stringify([
    {
      schema: {
        fields: [
          { name: 'time', type: 'time', typeInfo: { frame: 'time.Time' }, config: { interval: STEP } },
          ...series.map(({ name }) => ({
            name,
            type: 'number',
            typeInfo: { frame: 'float64', nullable: true },
            config: {},
          })),
        ],
      },
      data: { values: [time, ...series.map(({ values }) => values)] },
    },
  ]);
}
