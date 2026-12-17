/**
 * Versioned data envelope migrations.
 * CURRENT_SCHEMA_VERSION is bumped whenever file shapes change; migrateXxx
 * functions upgrade older payloads step by step.
 */

export const CURRENT_SCHEMA_VERSION = 1;

export interface Envelope {
  schemaVersion: number;
  [key: string]: unknown;
}

export function migrateEnvelope<T>(data: unknown): { data: T; migrated: boolean; fromVersion: number } {
  if (typeof data !== "object" || data === null) {
    throw new Error("Invalid data file: not an object");
  }
  const obj = data as Record<string, unknown>;
  const version = typeof obj.schemaVersion === "number" ? obj.schemaVersion : 0;
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(`Data schema version ${version} is newer than supported ${CURRENT_SCHEMA_VERSION}`);
  }
  // v0 -> v1: assume raw arrays or partial envelopes; wrap them.
  if (version === 0) {
    const wrapped = { schemaVersion: 1, updatedAt: new Date().toISOString(), ...obj };
    return { data: wrapped as T, migrated: true, fromVersion: 0 };
  }
  return { data: obj as T, migrated: false, fromVersion: version };
}
