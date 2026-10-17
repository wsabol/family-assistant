export type D1Value = ArrayBuffer | boolean | number | string | null;

export interface D1ResultLike {
  success: boolean;
  meta: {
    changes?: number;
    last_row_id?: number;
  };
}

export interface D1RowsLike<T> {
  results: T[];
}

export interface D1PreparedStatementLike {
  bind(...values: D1Value[]): D1PreparedStatementLike;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<D1RowsLike<T>>;
  run(): Promise<D1ResultLike>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export function changedRows(result: D1ResultLike): number {
  return result.meta.changes ?? 0;
}

export function insertedId(result: D1ResultLike): number {
  const id = result.meta.last_row_id;
  if (id === undefined) {
    throw new Error("D1 did not return an inserted row ID");
  }
  return id;
}
