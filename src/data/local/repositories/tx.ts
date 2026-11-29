import { Table, TransactionMode } from 'dexie';
import { MarginDB, db as defaultDb } from '../db';
import { StorageErrorCode, TxResult } from '../../../domain/types';

export class DomainTxError extends Error {
  constructor(
    public readonly code: StorageErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'DomainTxError';
  }
}

export function normalizeStorageError(err: unknown): {
  code: StorageErrorCode;
  message: string;
} {
  if (err instanceof DomainTxError) {
    return { code: err.code, message: err.message };
  }

  const anyErr = err as { name?: string; inner?: { name?: string }; message?: string };
  const errName = anyErr?.name || anyErr?.inner?.name || '';

  if (errName === 'QuotaExceededError') {
    return {
      code: 'QUOTA_EXCEEDED',
      message:
        'Device storage quota is full. Your change was not saved. Export a CSV backup or free up browser storage before retrying.',
    };
  }

  if (errName === 'BlockedError' || errName === 'VersionError') {
    return {
      code: 'STORAGE_BLOCKED',
      message:
        'Local storage is blocked by another open tab or incompatible schema version. Close other Margin tabs and reload.',
    };
  }

  return {
    code: 'TX_FAILED',
    message:
      anyErr?.message ||
      'Unable to commit local change to IndexedDB. Your previous data remains intact.',
  };
}

export async function runLocalTx<T>(
  database: MarginDB = defaultDb,
  mode: TransactionMode,
  tables: Table[],
  fn: () => Promise<T>
): Promise<TxResult<T>> {
  try {
    const data = await database.transaction(mode, tables, fn);
    return { ok: true, data };
  } catch (err) {
    const normalized = normalizeStorageError(err);
    return {
      ok: false,
      code: normalized.code,
      message: normalized.message,
    };
  }
}
