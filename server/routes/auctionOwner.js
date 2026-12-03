import { Router } from 'express';
import {
  ownerCreateLeague,
  ownerLeagueAction,
  ownerListLeagues,
  ownerLogin,
  ownerLogout,
} from '../services/auctionService.js';

const router = Router();

function handleError(res, err) {
  const status = err?.status || 500;
  if (status >= 500) console.error('Auction Owner API error:', err);
  return res.status(status).json({ error: err?.message || 'Server error.' });
}

function getToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return req.body?.token || req.query?.token || '';
}

router.post('/login', async (req, res) => {
  try {
    const token = await ownerLogin(req.body?.pass);
    return res.json({ token });
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/logout', async (req, res) => {
  try {
    await ownerLogout(getToken(req));
    return res.json({ ok: true });
  } catch (err) {
    return handleError(res, err);
  }
});

router.get('/leagues', async (req, res) => {
  try {
    const list = await ownerListLeagues(getToken(req));
    return res.json(list);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues', async (req, res) => {
  try {
    const created = await ownerCreateLeague(getToken(req), {
      name: req.body?.name,
      settings: req.body?.settings,
      customer: Boolean(req.body?.customer),
      customerName: req.body?.customerName,
      phone: req.body?.phone,
    });
    return res.status(201).json(created);
  } catch (err) {
    return handleError(res, err);
  }
});

router.post('/leagues/:id/action', async (req, res) => {
  try {
    const result = await ownerLeagueAction(getToken(req), {
      leagueId: req.params.id,
      action: req.body?.action,
      value: req.body?.value,
    });
    return res.json(result);
  } catch (err) {
    return handleError(res, err);
  }
});

export default router;
