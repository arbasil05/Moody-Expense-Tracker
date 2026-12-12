import { useSyncExternalStore } from 'react';
import { getSaveError, subscribeSaveError } from '../../core/transactionWrites.js';

export function TransactionSaveError() {
  const message = useSyncExternalStore(subscribeSaveError, getSaveError);
  return message ? <p className="add-field-error" role="alert">{message}</p> : null;
}
