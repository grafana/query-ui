import { isPlainObject } from 'lodash';
import type { DataFrame, FieldConfigSource } from '@grafana/data';

import { VARIABLE_REGEX } from '../../variables/constants';

// Without the global flag, so `test` keeps no position between calls.
const variableExpression = new RegExp(VARIABLE_REGEX.source);

/**
 * The strings that hold a variable expression, in the panel's field config and
 * in the config the frames came with. These are the strings
 * `applyFieldOverrides` interpolates: some right away, like a display name, and
 * some later, like a data link.
 */
export function findTemplates(
  fieldConfig: FieldConfigSource | undefined,
  frames: DataFrame[] | undefined,
): string[] {
  const templates = new Set<string>();

  collectTemplates(fieldConfig, templates);

  for (const frame of frames ?? []) {
    for (const field of frame.fields) {
      collectTemplates(field.config, templates);
    }
  }

  return [...templates];
}

function collectTemplates(value: unknown, templates: Set<string>) {
  if (typeof value === 'string') {
    if (variableExpression.test(value)) {
      templates.add(value);
    }
    return;
  }

  if (Array.isArray(value) || isPlainObject(value)) {
    for (const item of Object.values(value as object)) {
      collectTemplates(item, templates);
    }
  }
}
