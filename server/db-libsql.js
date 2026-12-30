import { createClient } from '@libsql/client';
import { mkdirSync } from 'node:fs';
import { config } from './config.js';

export function openDatabase() {
  if (config.dbUrl === 'file:data/bellbook.db') mkdirSync('data', { recursive: true });
  const c = createClient({ url: config.dbUrl, authToken: config.dbToken });
  return {
    all: async (sql, args) => (await c.execute({ sql, args })).rows,
    batch: list => c.batch(list.map(([sql, ...args]) => ({ sql, args })), 'write'),
    script: sql => c.executeMultiple(sql),
  };
}
