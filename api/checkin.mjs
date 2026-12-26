import {createHash, randomUUID} from 'node:crypto';
import {fail} from './_shared.mjs';

export const berlinDay = (now=Date.now()) =>
  new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(now);

export function linkedCard(db, req) {
  const token = (req.headers.cookie || '').match(/(?:^|;\s*)ku_card=([^;]+)/)?.[1];
  if (!token) return;
  return db.prepare(`SELECT m.id,m.alias FROM cards.session s JOIN cards.member m ON m.id=s.member
    WHERE s.token=? AND s.expires>? AND m.program='kassel-united'`)
    .get(createHash('sha256').update(token).digest('hex'),Date.now());
}

export function checkIn(db, input, now=Date.now()) {
  const day = berlinDay(now);
  if (input.run!==day || new Date(day).getUTCDay()!==0)
    fail('Check-in ist nur am jeweiligen Sonntag möglich.',409);
  const code = String(input.code||'').toUpperCase().replace(/^KU:/,'').replace(/[\s-]/g,'');
  if (!/^[0-9A-F]{10}$/.test(code)) fail('Bitte den zehnstelligen Kartencode eingeben.');
  db.exec('BEGIN IMMEDIATE');
  try {
    const member = db.prepare(`SELECT m.id,m.alias FROM cards.member m JOIN cards.ticket t ON m.id=t.member
      WHERE t.code=? AND t.expires>? AND m.program='kassel-united'`).get(code,now);
    if (!member) fail('Code abgelaufen oder ungültig. Bitte die Karte neu öffnen.',404);
    const state = JSON.parse(db.prepare('SELECT value FROM state WHERE id=1').get().value);
    const runs = state.registrations.filter(r=>r.kind==='run' && r.event===day);
    let row = runs.find(r=>r.cardId===member.id);
    if (row && input.id && row.id!==input.id) fail('Diese Karte gehört zu einer anderen Anmeldung.',409);
    if (!row && !input.id) {
      if (state.draws[day]) fail('Die Verlosung ist abgeschlossen.',409);
      const options = runs.filter(r=>!r.cardId).map(r=>({id:r.id,name:r.name,suffix:r.phone.slice(-4)}));
      if (!options.length) fail('Keine freie Anmeldung für heute. Bitte die Anmeldung prüfen.',409);
      db.exec('ROLLBACK');
      return {alias:member.alias,options};
    }
    row ||= runs.find(r=>r.id===input.id && !r.cardId);
    if (!row) fail('Anmeldung nicht verfügbar. Bitte erneut scannen.',409);
    const result = {name:row.name,alias:member.alias,day};
    if (row.checkedIn && row.attended) {
      db.exec('ROLLBACK');
      return {...result, duplicate:true};
    }
    if (state.draws[day]) fail('Die Verlosung ist abgeschlossen.',409);
    db.prepare("INSERT OR IGNORE INTO cards.run VALUES(?,'kassel-united',?)").run(randomUUID(),day);
    const stamp = db.prepare(`INSERT OR IGNORE INTO cards.stamp(member,run)
      SELECT ?,id FROM cards.run WHERE program='kassel-united' AND day=?`).run(member.id,day);
    Object.assign(row,{cardId:member.id,cardAlias:member.alias,attended:true,checkedIn:true});
    db.prepare('UPDATE state SET value=? WHERE id=1').run(JSON.stringify(state));
    db.exec('COMMIT');
    return {...result,added:!!stamp.changes};
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
