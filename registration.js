(() => {
  function getUpcomingSundayIso() {
    try {
      const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Berlin',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        weekday: 'short',
        hour12: false
      });
      const map = Object.fromEntries(fmt.formatToParts(new Date()).map(p => [p.type, p.value]));
      const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[map.weekday] ?? 0;
      const h = Number(map.hour === '24' ? '0' : map.hour);
      const min = Number(map.minute);
      let add = (7 - wd) % 7;
      if (add === 0 && (h > 14 || (h === 14 && min >= 45))) add = 7;
      const d = new Date(Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day) + add));
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    } catch {
      return '';
    }
  }

  function formatDeDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  }

  let runBtnPaused = false;
  const runCard = document.getElementById('lauf-anmeldung');
  if (runCard) {
    const titleEl = document.getElementById('run-title');
    const metaEl = document.getElementById('run-meta');
    const descEl = document.getElementById('run-desc');
    const raffleEl = document.getElementById('run-raffle-note');
    const runForm = runCard.querySelector('form[data-registration="run"]');
    const runBtn = runForm?.querySelector('button[type="submit"]');
    const runFeedback = runForm?.querySelector('[role="status"]');

    const applyRunBanner = (isoDate, banner) => {
      const dateStr = formatDeDate(isoDate);
      if (metaEl) {
        const when = document.createElement('span');
        when.textContent = (dateStr ? 'Sonntag, ' + dateStr : 'Jeden Sonntag') + ' · Schloss Orangerie';
        const times = document.createElement('span');
        times.textContent = 'Treffen um 14:30 Uhr · Start um 14:45 Uhr';
        metaEl.replaceChildren(when, times);
        if (banner?.specialNote) {
          const note = document.createElement('span');
          note.textContent = banner.specialNote;
          metaEl.append(note);
        }
      }
      if (titleEl && banner?.title) titleEl.textContent = banner.title;
      if (descEl && banner?.description) descEl.textContent = banner.description;
      if (raffleEl && banner?.raffleNote) raffleEl.textContent = banner.raffleNote;
      if (banner && banner.registrationOpen === false && runBtn) {
        runBtnPaused = true;
        runBtn.disabled = true;
        runBtn.textContent = 'Anmeldung aktuell pausiert';
        if (runFeedback) runFeedback.textContent = 'Die Anmeldung für diesen Sonntag ist aktuell pausiert.';
      }
    };

    applyRunBanner(getUpcomingSundayIso(), null);

    fetch('/api/cms?action=public', { headers: { Accept: 'application/json' } })
      .then(r => (r.ok ? r.json() : null))
      .then(payload => {
        if (payload?.runBanner) applyRunBanner(payload.activeRun || getUpcomingSundayIso(), payload.runBanner);
      })
      .catch(() => {});
  }

  document.querySelectorAll('[data-registration]').forEach(form => {
    if(form.dataset.registration==='run' && location.hostname==='www.kassel-united.de'){
      location.replace('https://kassel-united.de/'+location.search+location.hash);
      return;
    }
    let cardAlias,account;
    function connected(alias){
      cardAlias=alias;
      account.disabled=true;account.hidden=true;
      account.querySelector('input[type=password]').value='';
      const entry=document.getElementById('card-entry');
      entry.textContent='Deine Karte @'+alias+' wird automatisch verknüpft. ';
      const a=document.createElement('a');a.href='/stempelkarte/';a.textContent='QR-Code öffnen ↗';entry.append(a);
      const login=document.querySelector('.ku-login');if(login)login.textContent='Meine Karte';
    }
    if(form.dataset.registration==='run'){
      account=document.createElement('fieldset');
      account.id='ku-account';
      account.innerHTML='<legend>Meine Stempelkarte</legend><label>Laufkonto<select><option value="register">Neue Karte erstellen</option><option value="login">Ich habe eine Karte</option></select></label><label>Laufname<input required autocomplete="username" autocapitalize="none" pattern="[a-zA-Z0-9_\\\\-]{2,24}" maxlength="24" placeholder="z. B. leonie_runs"></label><label>Passwort<input type="password" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="Mindestens 10 Zeichen"></label><a href="/stempelkarte/?login">Passwort vergessen?</a>';
      account.querySelector('select').onchange=e=>account.querySelector('[type=password]').autocomplete=e.target.value==='login'?'current-password':'new-password';
      form.elements.privacy.closest('label').before(account);
      fetch('/stempelkarte/api/card',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(c=>{if(c?.alias)connected(c.alias)}).catch(()=>{});
    }
    const contact = form.querySelector('#contact-hint');
    const contacts = contact ? [form.elements.email, form.elements.instagram] : [];
    const contactHelp = contact?.textContent;
    function clearError() {
      if (!contact?.classList.contains('field-error')) return;
      contacts.forEach(input => input.removeAttribute('aria-invalid'));
      contact.classList.remove('field-error');
      contact.textContent = contactHelp;
    }
    if (contact) contacts.forEach(input => input.addEventListener('input', clearError));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const status = form.querySelector('[role=status]');
      const button = form.querySelector('[type=submit]');
      const body = Object.fromEntries(new FormData(form));
      body.kind = form.dataset.registration;
      body.privacy = form.elements.privacy.checked;
      body.whatsapp = form.elements.whatsapp?.checked || false;
      if (body.kind === 'run' && !body.email.trim() && !body.instagram.trim()) {
        if (!contact) {
          status.textContent = 'Bitte E-Mail oder Instagram angeben.';
          form.elements.email.focus();
          return;
        }
        status.textContent = '';
        contacts.forEach(input => input.setAttribute('aria-invalid', 'true'));
        contact.classList.add('field-error');
        contact.textContent = 'Bitte fülle eines der beiden Felder aus, damit wir dich erreichen können.';
        form.elements.email.focus();
        return;
      }
      if (button.disabled) return;
      clearError();
      button.disabled = true;
      form.setAttribute('aria-busy', 'true');
      status.textContent = 'Anmeldung wird gespeichert …';
      try {
        if(body.kind==='run'){
          if(!cardAlias){
            const [alias,password]=account.querySelectorAll('input');
            const mode=account.querySelector('select').value;
            const auth=await fetch('/stempelkarte/api/'+mode,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({alias:alias.value,password:password.value})});
            if(!auth.ok)throw Error((await auth.json()).error);
            connected(alias.value.trim().toLowerCase());
          }
          body.linkCard=cardAlias;
        }
        const response = await fetch(body.linkCard?'/stempelkarte/api/run-register?action=register':'/api/registration?action=register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body)
        });
        const data = await response.json().catch(() => null);
        if (!data) throw new Error('Die Anmeldung ist gerade nicht erreichbar. Deine Angaben bleiben im Formular.');
        if (!response.ok) throw Error(data.error);
        form.reset();
        const runDateStr = formatDeDate(data.run);
        status.textContent =
          body.kind === 'run'
            ? `Du bist angemeldet! Wir sehen uns am Sonntag${runDateStr ? ` (${runDateStr})` : ''} um 14:30 Uhr am Schloss Orangerie.`
            : 'Anmeldung gespeichert! Wir melden uns zur Abstimmung bei dir.';
        if(body.kind==='run'){
          const a=document.createElement('a');a.href='/stempelkarte/';a.textContent=' Meine QR-Stempelkarte öffnen ↗';a.style.textDecoration='underline';status.append(a);
        }
      } catch (e) {
        status.textContent = e instanceof TypeError
          ? 'Verbindung unterbrochen. Prüfe dein Internet und versuche es erneut.'
          : e.message || 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.';
      } finally {
        form.removeAttribute('aria-busy');
        button.disabled = body.kind === 'run' && runBtnPaused;
      }
    });
  });
})();
