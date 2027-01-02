import { Router, type Request, type Response } from 'express';
import { accountOf, deleteData, googleClientId, signIn, signOut, syncItems } from './accountService.ts';
import { refreshBetano } from './betanoService.ts';
import { prepareNext } from './dayClock.ts';
import { forgetDevice, hasPush, isClock, markSeen, pushKey, runClock, saveDevice, sendTest } from './pushService.ts';

export const accountRoutes = Router();

const handle = (what: string, run: (req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
  try {
    res.set('Cache-Control', 'no-store');
    await run(req, res);
  } catch (err) {
    console.error(`${what} failed:`, String(err));
    if (!res.headersSent) res.status(502).json({ error: 'No se pudo completar. Inténtalo de nuevo en un momento.' });
  }
};

const withAccount = (what: string, run: (sub: string, req: Request, res: Response) => Promise<unknown>) =>
  handle(what, async (req, res) => {
    const account = await accountOf(req);
    return account ? run(account.sub, req, res) : res.status(401).json({ error: 'Inicia sesión de nuevo.' });
  });

// What this installation has available, and who is signed in
accountRoutes.get('/api/account', handle('Account', async (req, res) => {
  const [account, key] = await Promise.all([accountOf(req), pushKey()]);
  res.json({ googleClientId, pushKey: key, account });
}));

accountRoutes.post('/api/account/google', handle('Sign in', async (req, res) => {
  const credential = req.body?.credential;
  const account = typeof credential === 'string' && credential.length < 5000 ? await signIn(req, res, credential) : null;
  if (!account) return res.status(401).json({ error: 'Google no confirmó tu cuenta. Inténtalo de nuevo.' });
  res.json({ account });
}));

accountRoutes.post('/api/account/sign-out', handle('Sign out', async (req, res) => {
  await signOut(req, res);
  res.json({ success: true });
}));

accountRoutes.post('/api/account/sync', withAccount('Sync', async (sub, req, res) => {
  const items = await syncItems(sub, req.body?.items);
  if (!items) return res.status(400).json({ error: 'Datos no válidos.' });
  res.json({ items });
}));

accountRoutes.post('/api/account/delete-data', withAccount('Delete data', async (sub, req, res) => {
  await deleteData(sub);
  await signOut(req, res);
  res.json({ success: true });
}));

accountRoutes.post('/api/push/device', handle('Device', async (req, res) => {
  if (!hasPush) return res.status(404).json({ error: 'Avisos no configurados.' });
  const account = await accountOf(req);
  if (!(await saveDevice(req.body?.subscription, req.body?.tracked, account?.sub ?? null, req.body?.deviceId))) return res.status(400).json({ error: 'Dispositivo no válido.' });
  res.json({ success: true });
}));

accountRoutes.post('/api/push/seen', handle('Seen alerts', async (req, res) => {
  const { endpoint, keys } = req.body || {};
  const isValid = typeof endpoint === 'string' && Array.isArray(keys) && keys.length > 0 && keys.length <= 50 && keys.every((k) => typeof k === 'string' && k.length < 300);
  if (!isValid) return res.status(400).json({ error: 'Datos no válidos.' });
  if (hasPush) await markSeen(endpoint, keys);
  res.json({ success: true });
}));

accountRoutes.post('/api/push/forget', handle('Forget device', async (req, res) => {
  if (typeof req.body?.endpoint === 'string' && hasPush) await forgetDevice(req.body.endpoint);
  res.json({ success: true });
}));

accountRoutes.post('/api/push/test', handle('Test alert', async (req, res) => {
  const isSent = hasPush && typeof req.body?.endpoint === 'string' && (await sendTest(req.body.endpoint));
  if (!isSent) return res.status(502).json({ error: 'El aviso de prueba no se pudo enviar.' });
  res.json({ success: true });
}));

accountRoutes.post('/api/push/tick', handle('Clock', async (req, res) => {
  if (!(await isClock(req.headers.authorization))) return res.status(401).json({ error: 'Unauthorized' });
  const startedAt = Date.now();
  const alerts = await runClock().catch((err) => void console.error('Alerts round failed:', String(err)));
  // With what is left of the minute, the picks of the day are kept ready
  const prepared = (await refreshBetano().catch((err) => void console.error('Betano round failed:', String(err)))) || (await prepareNext(startedAt + 40 * 1000));
  const result = { ...alerts, prepared, ms: Date.now() - startedAt };
  console.log('Clock round:', JSON.stringify(result));
  res.json(result);
}));
