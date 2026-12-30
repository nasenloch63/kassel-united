document.getElementById('hr-play')?.addEventListener('click',function(){
  const frame=document.createElement('iframe');
  frame.title='hessenschau – Kassel United';
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.src='https://www.youtube-nocookie.com/embed/Vsw0IEXzbGE?autoplay=1&playsinline=1';
  this.replaceWith(frame);
  frame.focus();
});
(() => {
  const MONTHS_DE = [
    'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
    'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
  ];

  const dialog = document.getElementById('lightbox');
  const img = document.getElementById('viewer-image');
  const caption = document.getElementById('viewer-caption');
  const count = document.getElementById('viewer-count');
  const filtersEl = document.getElementById('day-filters');
  const daysEl = document.getElementById('gallery-days');
  const totalEl = document.getElementById('gallery-total');

  const requestedDay = () => new URLSearchParams(location.search).get('tag') || 'all';
  let activeFilter = requestedDay();
  let current = 0;
  let opener = null;
  let visiblePhotos = [];

  function formatShortDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  }

  function formatLongDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
    const [y, m, d] = iso.split('-');
    return `${d}. ${MONTHS_DE[Number(m) - 1] || m} ${y}`;
  }

  function refreshPhotoList() {
    visiblePhotos = [...document.querySelectorAll('.gallery-day:not([hidden]) [data-photo]')];
  }

  function showPhoto(index) {
    refreshPhotoList();
    if (!visiblePhotos.length) return;
    current = (index + visiblePhotos.length) % visiblePhotos.length;
    const a = visiblePhotos[current];
    const thumb = a.querySelector('img');
    img.src = a.href;
    img.dataset.preview = thumb?.currentSrc || thumb?.src || '';
    img.hidden = false;
    img.alt = thumb?.alt || '';
    caption.textContent = img.alt;
    count.textContent = `${current + 1} / ${visiblePhotos.length}`;
  }

  img.addEventListener('error', () => {
    if (img.dataset.preview && img.src !== img.dataset.preview) {
      img.src = img.dataset.preview;
    } else {
      img.hidden = true;
      caption.textContent = 'Das Foto ist gerade nicht verfügbar.';
    }
  });

  // Preserve native zoom and vertical gestures. Change photos on horizontal swipes only.
  let start;
  img.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  img.addEventListener('touchcancel', () => { start = null; });
  img.addEventListener('touchend', event => {
    if (!start || event.touches.length || window.visualViewport?.scale > 1) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    start = null;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) showPhoto(current + (dx < 0 ? 1 : -1));
  }, { passive: true });

  document.getElementById('viewer-close')?.addEventListener('click', () => dialog.close());
  document.getElementById('viewer-prev')?.addEventListener('click', () => showPhoto(current - 1));
  document.getElementById('viewer-next')?.addEventListener('click', () => showPhoto(current + 1));

  dialog?.addEventListener('close', () => {
    document.body.classList.remove('scroll-locked');
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });

  dialog?.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      showPhoto(current - 1);
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      showPhoto(current + 1);
    }
  });

  function bindInteractiveMedia() {
    refreshPhotoList();
    document.querySelectorAll('[data-photo]').forEach(a => {
      if (a.dataset.bound === '1') return;
      a.dataset.bound = '1';
      a.addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        refreshPhotoList();
        const idx = visiblePhotos.indexOf(a);
        if (idx === -1) return;
        document.querySelectorAll('.media-card video').forEach(video => video.pause());
        opener = a;
        showPhoto(idx);
        dialog.showModal();
        document.body.classList.add('scroll-locked');
        document.getElementById('viewer-close')?.focus();
      });
    });

    const videos = [...document.querySelectorAll('.media-card video')];
    videos.forEach(video => {
      if (video.dataset.bound === '1') return;
      video.dataset.bound = '1';
      video.addEventListener('play', () => {
        video.classList.add('has-played');
        document.querySelectorAll('.media-card video').forEach(other => {
          if (other !== video) other.pause();
        });
      });
      video.addEventListener('error', () => {
        if (video.parentElement.querySelector('.media-status')) return;
        const message = document.createElement('p');
        message.className = 'media-status';
        message.setAttribute('role', 'status');
        message.textContent = 'Das Video konnte nicht geladen werden. Öffne es über den Link „Video ↗“.';
        video.after(message);
      });
    });
  }

  function applyFilter(dayKey) {
    const sections = [...document.querySelectorAll('.gallery-day')];
    const hasMatch = dayKey === 'all' || sections.some(s => s.dataset.day === dayKey);
    activeFilter = hasMatch ? dayKey : 'all';

    filtersEl?.querySelectorAll('.day-pill').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === activeFilter));
    });

    sections.forEach(sec => {
      const show = activeFilter === 'all' || sec.dataset.day === activeFilter;
      sec.hidden = !show;
      if (!show) {
        sec.querySelectorAll('video').forEach(v => v.pause());
      }
    });

    refreshPhotoList();
    const shown = sections.filter(section => !section.hidden);
    const count = shown.reduce((n, section) => n + section.querySelectorAll('.media-card').length, 0);
    if (totalEl) totalEl.textContent = count + (count === 1 ? ' Moment' : ' Momente') + ' · ' +
      (activeFilter === 'all' ? shown.length + (shown.length === 1 ? ' Tag' : ' Tage') : formatLongDate(activeFilter));
  }

  function bindFilters() {
    filtersEl?.querySelectorAll('.day-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.filter === activeFilter) return;
        applyFilter(btn.dataset.filter);
        const url = new URL(location.href);
        if (activeFilter === 'all') url.searchParams.delete('tag');
        else url.searchParams.set('tag', activeFilter);
        history.pushState(null, '', url);
      });
    });
  }

  function buildMediaCard(item) {
    const fig = document.createElement('figure');
    fig.className = `media-card ${item.type === 'video' ? 'is-video' : 'is-photo'}`;
    const label = item.caption || 'Kassel United Moment';

    if (item.type === 'video') {
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'none';
      if (item.poster) video.poster = item.poster;
      video.width = item.width || 720;
      video.height = item.height || 1280;
      video.setAttribute('aria-label', `${label} – Video vom ${formatShortDate(item.day)}`);
      const source = document.createElement('source');
      source.src = item.src;
      source.type = 'video/mp4';
      video.append(source, document.createTextNode('Dein Browser unterstützt dieses Video nicht.'));

      const fallback = document.createElement('a');
      fallback.className = 'media-fallback';
      fallback.href = item.src;
      fallback.target = '_blank';
      fallback.rel = 'noopener noreferrer';
      fallback.textContent = 'Video ↗';
      fallback.setAttribute('aria-label', `${label}: Video separat öffnen (neuer Tab)`);

      fig.append(video, fallback);
    } else {
      const a = document.createElement('a');
      a.href = item.src;
      a.setAttribute('data-photo', '');
      a.setAttribute('aria-label', `${label}: Foto vergrößern`);

      const image = document.createElement('img');
      image.src = item.thumb || item.src;
      image.width = item.width || 640;
      image.height = item.height || 853;
      image.loading = 'lazy';
      image.decoding = 'async';
      image.alt = label;

      const zoom = document.createElement('span');
      zoom.className = 'zoom';
      zoom.setAttribute('aria-hidden', 'true');
      zoom.textContent = '↗';

      a.append(image, zoom);
      fig.append(a);
    }
    return fig;
  }

  function renderFromCms(cms) {
    if (!daysEl || !filtersEl || !Array.isArray(cms?.media)) return;

    const grouped = new Map();
    const dayMeta = new Map();
    (cms.days || []).forEach(d => {
      if (d?.date) dayMeta.set(d.date, d.title || '');
    });

    cms.media.forEach(item => {
      if (!item?.day || !item.src) return;
      if (!grouped.has(item.day)) grouped.set(item.day, []);
      grouped.get(item.day).push(item);
      if (!dayMeta.has(item.day)) dayMeta.set(item.day, '');
    });

    const sortedDates = [...grouped.keys()].sort((a, b) => b.localeCompare(a));
    const totalCount = sortedDates.reduce((sum, d) => sum + grouped.get(d).length, 0);
    if (!totalCount) return;
    filtersEl.replaceChildren();
    const makePill = (key, label, num) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-pill';
      btn.dataset.filter = key;
      btn.setAttribute('aria-pressed', 'false');
      btn.append(document.createTextNode(label + ' '));
      const c = document.createElement('span');
      c.className = 'day-pill-count';
      c.textContent = String(num);
      btn.append(c);
      return btn;
    };

    filtersEl.append(makePill('all', 'Alle Tage', totalCount));
    sortedDates.forEach(date => {
      filtersEl.append(makePill(date, formatShortDate(date), grouped.get(date).length));
    });

    daysEl.replaceChildren();
    sortedDates.forEach(date => {
      const items = grouped.get(date);
      const sec = document.createElement('section');
      sec.className = 'gallery-day';
      sec.dataset.day = date;
      sec.setAttribute('aria-labelledby', `day-${date}`);

      const head = document.createElement('div');
      head.className = 'day-head';

      const main = document.createElement('div');
      main.className = 'day-head-main';

      const h2 = document.createElement('h2');
      h2.id = `day-${date}`;
      h2.textContent = formatLongDate(date);
      main.append(h2);

      const title = dayMeta.get(date);
      if (title) {
        const tag = document.createElement('span');
        tag.className = 'day-tag';
        tag.textContent = title;
        main.append(tag);
      }

      head.append(main);

      const grid = document.createElement('div');
      grid.className = 'day-grid';
      items.forEach(item => grid.append(buildMediaCard(item)));

      sec.append(head, grid);
      daysEl.append(sec);
    });

    bindFilters();
    bindInteractiveMedia();
    applyFilter(requestedDay());
  }

  window.addEventListener('popstate', () => {
    if (dialog.open) dialog.close();
    applyFilter(requestedDay());
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      document.querySelectorAll('.media-card video').forEach(v => v.pause());
    }
  });

  bindFilters();
  bindInteractiveMedia();
  applyFilter(activeFilter);

  fetch('/api/cms?action=public', { headers: { Accept: 'application/json' } })
    .then(r => (r.ok ? r.json() : null))
    .then(cms => {
      if (!cms?.media?.length) return;
      // Do not remove the opener, playing media or focused controls during a late refresh.
      if (dialog.open || daysEl.contains(document.activeElement) || filtersEl.contains(document.activeElement) ||
          [...daysEl.querySelectorAll('video')].some(video => !video.paused)) return;
      renderFromCms(cms);
    })
    .catch(() => {});
})();
