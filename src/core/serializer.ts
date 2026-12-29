import type { GameState, SavePayload } from './types';

export const SAVE_SCHEMA_VERSION = 1;

export function serializeGameState(
  state: GameState,
  savedAtMs: number = Date.now(),
): string {
  const payload: SavePayload = {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAtMs,
    state,
  };
  return JSON.stringify(payload);
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function deserializeGameState(raw: string): SavePayload | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isObjectRecord(parsed)) {
      return null;
    }
    if (
      typeof parsed.schemaVersion !== 'number' ||
      parsed.schemaVersion !== SAVE_SCHEMA_VERSION ||
      typeof parsed.savedAtMs !== 'number' ||
      !isObjectRecord(parsed.state)
    ) {
      return null;
    }

    const st = parsed.state;
    if (
      typeof st.cash !== 'number' ||
      !isObjectRecord(st.sites) ||
      !isObjectRecord(st.warehouse) ||
      !isObjectRecord(st.coreCutting) ||
      !isObjectRecord(st.crushing) ||
      !isObjectRecord(st.laboratory) ||
      !isObjectRecord(st.kontora) ||
      !Array.isArray(st.trucks)
    ) {
      return null;
    }

    return {
      schemaVersion: parsed.schemaVersion,
      savedAtMs: parsed.savedAtMs,
      state: parsed.state as unknown as GameState,
    };
  } catch {
    return null;
  }
}
