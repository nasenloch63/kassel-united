import {provision} from './legacy-cards.mjs';
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {linkedCard} from './checkin.mjs';
import card from '../run-card/server.cjs';
import registration from './registration.mjs';
import cms from './cms.mjs';
import { getSqlite } from './_shared.mjs';

const { KU_DATA, KU_ORIGIN, PORT } = process.env;
process.umask(0o077);
function secret(name) {
  const file = join(KU_DATA, name);
  if (!existsSync(file)) writeFileSync(file, randomBytes(24).toString('base64url'), {flag:'wx', mode:0o600});
  const value = readFileSync(file, 'utf8').trim();
  if (value.length < 16) throw Error('Invalid secret configuration');
  return value;
}

process.env.SESSION_SECRET ||= secret('registration-session.key');
process.env.ADMIN_EMAIL ||= 'admin@kassel-united.de';
if (!process.env.ADMIN_PASSWORD_HASH) {
  const salt = randomBytes(16).toString('hex');
  process.env.ADMIN_PASSWORD_HASH = salt + ':' + scryptSync(secret('registration-admin.txt'), salt, 64).toString('hex');
}
getSqlite().exec('PRAGMA busy_timeout=5000');
const hosts = new Set([new URL(KU_ORIGIN).host, 'www.kassel-united.de']);
function api(req,res) {
  const path = req.url.split('?')[0];
  if (hosts.has(req.headers.host)) {
    if (path === '/stempelkarte/api/run-register') {
      req.card = linkedCard(getSqlite(),req);
      return registration(req,res);
    }
    if (path === '/api/registration') return registration(req,res);
    if (path === '/api/cms') return cms(req,res);
  }
  res.writeHead(404, {'Content-Type':'application/json'});
  res.end('{"error":"Nicht gefunden"}');
}

const server = card({
  file: join(KU_DATA, 'run-card.sqlite'),
  admin: process.env.KU_ADMIN_PASSWORD || secret('admin.txt'),
  origin: KU_ORIGIN,
  api
});
getSqlite().prepare('ATTACH DATABASE ? AS cards').run(join(KU_DATA,'run-card.sqlite'));
try{console.log('Legacy run cards created:',provision(getSqlite()))}catch{console.error('Run card import rolled back')}
server.listen(Number(PORT), '127.0.0.1');
