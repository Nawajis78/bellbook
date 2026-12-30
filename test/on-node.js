export async function start() {
  Object.assign(process.env, { DATABASE_URL: 'file:' + (process.env.TMPDIR || '/tmp') + `/bellbook-test-${process.pid}.db`, PORT: '0', QUIET: '1', PROXY_HOPS: '1' });
  const { server } = await import('../server/index.js'), { outbox } = await import('../server/mail.js'), { one, all, run } = await import('../server/db.js'), { newCode } = await import('../server/routes.js');
  if (!server.listening) await new Promise(r => server.once('listening', r));
  return { base: 'http://localhost:' + server.address().port, outbox, one, all, run, newCode, stop: () => server.close() };
}
