import { css } from '@emotion/css';
import { useCallback, useState } from 'react';
import type { GrafanaTheme2 } from '@grafana/data';
import { ScriptedDashboard, type RenderStats } from '@grafana/query-ui-scripthost';
import { Button, CodeEditor, RadioButtonGroup, Stack, Text, useStyles2 } from '@grafana/ui';

import { PageWrapper } from 'components/PageWrapper';
import { DATASOURCE_UID } from './scripts/datasource';
import { escapeAttemptsScript, infiniteLoopScript } from './scripts/sandboxProbes';
import { serviceHealthScript } from './scripts/serviceHealth';

const SCRIPTS: Record<string, string> = {
  serviceHealth: serviceHealthScript,
  escapeAttempts: escapeAttemptsScript,
  infiniteLoop: infiniteLoopScript,
};

const SCRIPT_OPTIONS = [
  { label: 'Service health', value: 'serviceHealth' },
  { label: 'Escape attempts', value: 'escapeAttempts' },
  { label: 'Runaway script', value: 'infiniteLoop' },
];

interface LogLine {
  level: string;
  message: string;
}

export function ScriptedDashboardDemo() {
  const styles = useStyles2(getStyles);
  const [scriptId, setScriptId] = useState('serviceHealth');
  const [draft, setDraft] = useState(SCRIPTS.serviceHealth);
  const [source, setSource] = useState(SCRIPTS.serviceHealth);
  const [showEditor, setShowEditor] = useState(false);
  const [stats, setStats] = useState<RenderStats>();
  const [logs, setLogs] = useState<LogLine[]>([]);

  const onLog = useCallback((level: string, message: string) => {
    setLogs((current) => [...current.slice(-49), { level, message }]);
  }, []);

  const selectScript = (id: string) => {
    setScriptId(id);
    setDraft(SCRIPTS[id]);
    setSource(SCRIPTS[id]);
    setLogs([]);
  };

  return (
    <PageWrapper title="Scripted dashboard (QuickJS sandbox)">
      <Stack direction="column" gap={2}>
        <Stack alignItems="center" justifyContent="space-between" wrap>
          <RadioButtonGroup options={SCRIPT_OPTIONS} value={scriptId} onChange={selectScript} />
          <Stack alignItems="center" gap={2}>
            {stats && (
              <Text color="secondary" variant="bodySmall">
                render {stats.renderMs.toFixed(1)} ms · {stats.renders} renders · {stats.queries} queries
              </Text>
            )}
            <Button
              icon="brackets-curly"
              variant="secondary"
              fill={showEditor ? 'solid' : 'outline'}
              onClick={() => setShowEditor(!showEditor)}
            >
              {showEditor ? 'Hide script' : 'Edit script'}
            </Button>
          </Stack>
        </Stack>

        <div className={showEditor ? styles.split : undefined}>
          <div className={styles.dashboard}>
            <ScriptedDashboard source={source} defaultDatasourceUid={DATASOURCE_UID} onLog={onLog} onStats={setStats} />
          </div>
          {showEditor && (
            <div className={styles.editor}>
              <Stack direction="column" gap={1}>
                <Stack justifyContent="space-between" alignItems="center">
                  <Text color="secondary" variant="bodySmall">
                    TSX, compiled with sucrase and run in QuickJS
                  </Text>
                  <Button icon="play" size="sm" onClick={() => setSource(draft)} disabled={draft === source}>
                    Run
                  </Button>
                </Stack>
                <CodeEditor
                  value={draft}
                  language="typescript"
                  height="70vh"
                  showLineNumbers
                  showMiniMap={false}
                  onChange={setDraft}
                  onBlur={setDraft}
                  onSave={(value) => {
                    setDraft(value);
                    setSource(value);
                  }}
                />
                {logs.length > 0 && (
                  <pre className={styles.console}>
                    {logs.map((l, i) => (
                      <div key={i}>
                        [{l.level}] {l.message}
                      </div>
                    ))}
                  </pre>
                )}
              </Stack>
            </div>
          )}
        </div>
      </Stack>
    </PageWrapper>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  split: css({
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 2fr)',
    gap: theme.spacing(2),
    alignItems: 'start',
  }),
  dashboard: css({
    minWidth: 0,
  }),
  editor: css({
    position: 'sticky',
    top: theme.spacing(1),
  }),
  console: css({
    maxHeight: 160,
    overflow: 'auto',
    fontSize: theme.typography.bodySmall.fontSize,
    margin: 0,
  }),
});
