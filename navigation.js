(() => {
  const header = document.querySelector('.header');
  const links = header.querySelector('.mobile-pages, .navlinks');
  const row = header.querySelector('.nav');
  if(!header.querySelector('.ku-login')){
    const account=document.createElement('a');
    account.href='/stempelkarte/?login';
    account.textContent='Anmelden';
    links.prepend(account);
  }
  const compact = matchMedia(links.matches('.mobile-pages') ? '(max-width: 1150px)' : '(max-width: 820px)');
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'menu-toggle';
  links.id = 'navigation-links';
  toggle.setAttribute('aria-controls', links.id);
  toggle.innerHTML = '<span></span><span></span>';
  // Keep the keyboard order identical to the layout when the menu opens.
  if (row.contains(links)) links.before(toggle);
  else row.append(toggle);

  function setOpen(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Menü schließen' : 'Menü öffnen');
    header.classList.toggle('menu-open', open);
    links.toggleAttribute('inert', compact.matches && !open);
  }
  setOpen(false);
  header.classList.add('has-menu');
  toggle.addEventListener('click', () => setOpen(!header.classList.contains('menu-open')));
  links.addEventListener('click', e => {
    if (e.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && header.classList.contains('menu-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
  for (const event of ['pointerdown', 'focusin']) {
    document.addEventListener(event, e => {
      if (header.classList.contains('menu-open') && !header.contains(e.target)) setOpen(false);
    });
  }
  compact.addEventListener('change', () => setOpen(false));
})();
