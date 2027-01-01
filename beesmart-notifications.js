/* BeeSmart v58.7 — Built-in reminders, optional device GPS, and school fallback.
 * Preserves the v58.3 notification flow and remains isolated from v54 reader and v55 Realtime.
 */
(function (w, d) {
  'use strict';

  const CONFIG = Object.freeze({
    FUNCTION_URL: 'https://wijuktbztiujpyqqtrqr.supabase.co/functions/v1/beesmart-notifications',
    VAPID_PUBLIC_KEY: 'BNKkaHejRgAk6vNdAG13OzrLERq_2qKjbW1Ymx12ntHu9sMj7Egd5ZEM2SLm4vBCodW4Z7VUlgoeAdDP0L2Zrh0',
    APP_URL: './'
  });

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  // Turn only explicit HTTP(S) URLs into safe, tappable links. All other content is escaped.
  function linkify(value) {
    const source = String(value == null ? '' : value);
    const pattern = /https?:\/\/[^\s<>\"'`]+/gi;
    let result = '';
    let cursor = 0;
    let match;
    while ((match = pattern.exec(source)) !== null) {
      const raw = match[0];
      let linkText = raw;
      let trailing = '';
      while (/[.,!?;:)\]}]$/.test(linkText)) {
        trailing = linkText.slice(-1) + trailing;
        linkText = linkText.slice(0, -1);
      }
      result += esc(source.slice(cursor, match.index));
      let safeHref = '';
      try {
        const parsed = new URL(linkText);
        if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname) safeHref = parsed.href;
      } catch (_) {}
      if (safeHref) {
        result += `<a data-bs-external-link="1" href="${esc(safeHref)}" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer" style="color:#087f5b;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere">${esc(linkText)}</a>`;
      } else {
        result += esc(linkText);
      }
      result += esc(trailing);
      cursor = match.index + raw.length;
    }
    result += esc(source.slice(cursor));
    return result;
  }
  const fmtDate = value => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('id-ID', {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(date);
  };
  const localDateTimeValue = value => {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };
  function toast(message, type) {
    if (typeof w.showToastS7_ === 'function') w.showToastS7_(message, type || 'info');
    else console[(type === 'error' ? 'error' : 'info')]('[BeeSmart Notifikasi]', message);
  }
  function base64UrlToBytes(base64Url) {
    const padding = '='.repeat((4 - base64Url.length % 4) % 4);
    const raw = atob(String(base64Url).replace(/-/g, '+').replace(/_/g, '/') + padding);
    return Uint8Array.from(raw, char => char.charCodeAt(0));
  }
  function currentUser() {
    const client = w.BeeSmartDB;
    if (!client || typeof client.getClient !== 'function') throw new Error('Modul login BeeSmart belum siap.');
    return client;
  }
  async function call(action, payload) {
    const db = currentUser();
    const sessionResult = await db.getClient().auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    const session = sessionResult.data && sessionResult.data.session;
    if (!session || !session.access_token) throw new Error('Sesi login berakhir. Silakan login kembali.');
    const response = await fetch(CONFIG.FUNCTION_URL, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'apikey': db.config.SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + session.access_token
      },
      body: JSON.stringify(Object.assign({action}, payload || {}))
    });
    let result = {};
    try { result = await response.json(); } catch (_) {}
    if (!response.ok || result.error) throw new Error(result.error || result.message || ('Permintaan gagal (' + response.status + ').'));
    return result;
  }
  function pushSupported() {
    return !!(w.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in w && 'Notification' in w);
  }
  async function readyRegistration() {
    const registration = await navigator.serviceWorker.ready;
    if (!registration || !registration.pushManager) throw new Error('Service Worker belum siap untuk notifikasi.');
    return registration;
  }
  async function getSubscription() {
    const reg = await readyRegistration();
    return reg.pushManager.getSubscription();
  }
  async function status() {
    const sub = pushSupported() ? await getSubscription().catch(() => null) : null;
    const server = await call('subscription_status', {endpoint:sub && sub.endpoint || null});
    return {supported:pushSupported(), permission:('Notification' in w ? Notification.permission : 'unsupported'), subscribed:!!sub && !!server.endpointActive, devices:server.devices || 0};
  }
  function requestDeviceLocation() {
    return new Promise(resolve => {
      if (!navigator.geolocation || !w.isSecureContext) return resolve(null);
      navigator.geolocation.getCurrentPosition(position => {
        const coords = position && position.coords;
        if (!coords || !Number.isFinite(coords.latitude) || !Number.isFinite(coords.longitude)) return resolve(null);
        resolve({latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy || null});
      }, error => {
        console.info('[BeeSmart Notifications] Lokasi GPS tidak diizinkan/tersedia:', error && error.code);
        resolve(null);
      }, {enableHighAccuracy:false,timeout:8000,maximumAge:30*60*1000});
    });
  }
  async function enable(options) {
    if (!pushSupported()) throw new Error('Notifikasi Push memerlukan HTTPS dan browser/PWA yang mendukung Web Push.');
    if (!CONFIG.VAPID_PUBLIC_KEY || CONFIG.VAPID_PUBLIC_KEY === 'CONFIGURE_VAPID_PUBLIC_KEY') throw new Error('Kunci publik notifikasi belum dikonfigurasi pada rilis BeeSmart.');
    let permission = Notification.permission;
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error(permission === 'denied' ? 'Izin notifikasi ditolak. Aktifkan melalui pengaturan browser/perangkat.' : 'Izin notifikasi belum diberikan.');
    const reg = await readyRegistration();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:base64UrlToBytes(CONFIG.VAPID_PUBLIC_KEY)});
    }
    // GPS tidak diwajibkan untuk mengaktifkan Push. Jika halaman peran sudah memperoleh
    // lokasi secara opsional, gunakan koordinat cache itu untuk perangkat ini tanpa meminta izin ulang.
    // Permintaan GPS eksplisit tetap tersedia melalui opsi requestLocation.
    const cachedPrayerLocation = typeof w.BeeSmartPrayerGetCachedLocation_ === 'function'
      ? w.BeeSmartPrayerGetCachedLocation_()
      : null;
    let location = options && options.requestLocation === true
      ? await requestDeviceLocation()
      : (cachedPrayerLocation || null);
    // If the browser already granted geolocation earlier, refresh a single position
    // silently (no new permission prompt). Prompt/denied states stay on school fallback.
    if (!location && !(options && options.requestLocation === true) &&
        navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const permission = await navigator.permissions.query({name:'geolocation'});
        if (permission && permission.state === 'granted') location = await requestDeviceLocation();
      } catch (_) {}
    }
    await call('subscribe', {subscription:sub.toJSON(), userAgent:navigator.userAgent.slice(0,500), location});
    return {success:true,locationSaved:!!location};
  }
  // Logout memutus kaitan akun di server, tetapi mempertahankan PushSubscription browser.
  // Dengan begitu akun berikutnya pada perangkat yang sama dapat mengambil alih endpoint secara aman.
  async function detachCurrentDevice() {
    if (!pushSupported()) return true;
    const sub = await getSubscription().catch(() => null);
    if (sub) await call('unsubscribe', {endpoint:sub.endpoint});
    return true;
  }
  async function disable() { return detachCurrentDevice(); }

  function isInstalledPwa() {
    return !!((w.matchMedia && w.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true);
  }
  function canReceivePushRole(profile) {
    const role = String(profile && profile.role || '').trim().toLowerCase();
    // The server validates that this Auth user maps to a real BeeSmart profile.
    // Do not hard-code only Siswa/Admin/Orang Tua: WaliKelas and future roles are eligible too.
    return !!role && role !== 'public' && role !== 'publik' && role !== 'guest';
  }
  let permissionGestureArmed = false;
  function armPermissionPromptOnNextInteraction() {
    if (permissionGestureArmed || !isInstalledPwa() || !pushSupported() || Notification.permission !== 'default') return;
    permissionGestureArmed = true;
    const requestFromGesture = () => {
      // Browser mensyaratkan aktivasi pengguna; requestPermission dipanggil langsung
      // dari pointerdown pertama, bukan dari timer/refresh yang akan diblokir browser.
      let permissionRequest;
      try { permissionRequest = Notification.requestPermission(); }
      catch (error) { console.warn('[BeeSmart Notifications] Browser menolak permintaan izin:', error); return; }
      Promise.resolve(permissionRequest).then(async permission => {
        if (permission === 'granted') {
          try { await autoRegisterGrantedPermission(); }
          catch (error) { console.warn('[BeeSmart Notifications] Izin diberikan, tetapi pendaftaran perangkat gagal:', error); }
          refreshUnreadCount().catch(() => {});
        } else if (permission === 'denied') {
          toast('Izin notifikasi diblokir oleh browser. Ubah izin situs melalui pengaturan perangkat untuk mengaktifkannya.', 'info');
        }
      }).catch(error => console.warn('[BeeSmart Notifications] Permintaan izin tidak selesai:', error));
    };
    d.addEventListener('click', requestFromGesture, {once:true, capture:true});
  }
  async function autoRegisterGrantedPermission() {
    if (!pushSupported() || Notification.permission !== 'granted') return false;
    const session = await w.BeeSmartDB.getCurrentSession().catch(() => null);
    if (!session || !session.profile || !canReceivePushRole(session.profile)) return false;
    await enable({requestLocation:false});
    return true;
  }
  async function autoSetupDevice() {
    try {
      if (!w.BeeSmartDB || !isInstalledPwa() || !pushSupported()) return;
      const session = await w.BeeSmartDB.getCurrentSession().catch(() => null);
      if (!session || !session.profile || !canReceivePushRole(session.profile)) return;
      if (Notification.permission === 'granted') await autoRegisterGrantedPermission();
      else if (Notification.permission === 'default') armPermissionPromptOnNextInteraction();
      // Permission 'denied' can only be changed by the user in browser/device settings.
    } catch (error) { console.warn('[BeeSmart Notifications] Setup perangkat:', error); }
  }

  function ensureBellBadge() {
    const bell = d.getElementById('btnNotifications');
    if (!bell) return null;
    bell.style.position = 'relative';
    bell.style.overflow = 'visible';
    let badge = bell.querySelector('[data-bs-notif-badge]');
    if (!badge) {
      badge = d.createElement('span');
      badge.dataset.bsNotifBadge = '1';
      badge.setAttribute('aria-live', 'polite');
      badge.setAttribute('aria-atomic', 'true');
      badge.style.cssText = 'position:absolute;right:-2px;top:-2px;z-index:5;min-width:18px;height:18px;padding:0 4px;border:2px solid var(--bs-header-bg,#fff);border-radius:999px;background:#dc2626;color:#fff;font:800 10px/14px system-ui;text-align:center;display:none;box-sizing:border-box;box-shadow:0 1px 4px rgba(0,0,0,.2);pointer-events:none';
      bell.appendChild(badge);
    }
    return badge;
  }
  function setBellAuthenticated(isAuthenticated) {
    const bell = d.getElementById('btnNotifications');
    if (bell) bell.hidden = !isAuthenticated;
  }
  let inboxSnapshotSequence = 0;
  let appliedInboxSnapshotSequence = 0;
  async function fetchInboxSnapshot(limit) {
    const sequence = ++inboxSnapshotSequence;
    const result = await call('inbox_list', {limit:limit || 100});
    return {sequence, result};
  }
  async function applyInboxSnapshot(snapshot) {
    if (!snapshot || snapshot.sequence < appliedInboxSnapshotSequence) return null;
    appliedInboxSnapshotSequence = snapshot.sequence;
    const result = snapshot.result || {};
    const count = Math.max(0, Number(result.unreadCount || 0));
    const badge = ensureBellBadge();
    if (badge) {
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.style.display = count ? 'block' : 'none';
      badge.setAttribute('aria-label', count ? count + ' notifikasi belum dibaca' : 'Tidak ada notifikasi belum dibaca');
    }
    await syncAppBadge(count);
    syncSystemNotifications(result.unreadNotifications || result.unreadNotificationIds || []);
    return count;
  }
  async function refreshUnreadCount() {
    const badge = ensureBellBadge();
    try {
      const session = await w.BeeSmartDB.getCurrentSession();
      const authenticated = !!(session && session.profile);
      setBellAuthenticated(authenticated);
      if (!authenticated) {
        if (badge) { badge.textContent = ''; badge.style.display = 'none'; }
        await syncAppBadge(0);
        syncSystemNotifications([]);
        return 0;
      }
      // Fetch all unread details, not only a count, so the Service Worker can restore
      // a missing Android notification while its corresponding message is still unread.
      const snapshot = await fetchInboxSnapshot(100);
      const count = await applyInboxSnapshot(snapshot);
      return count == null ? (badge && badge.textContent ? Number(String(badge.textContent).replace('+','')) || 0 : 0) : count;
    } catch (error) {
      // Keep the last known state during a transient network/session error.
      console.warn('[BeeSmart Notifications] Gagal memperbarui status; mempertahankan nilai terakhir:', error);
      return badge && badge.textContent ? Number(String(badge.textContent).replace('+','')) || 0 : 0;
    }
  }
  function dismissSystemNotification(notificationId) {
    const id = String(notificationId || '');
    if (!id || !navigator.serviceWorker) return;
    navigator.serviceWorker.ready.then(registration => {
      const worker = registration.active || navigator.serviceWorker.controller;
      if (worker) worker.postMessage({ type: 'BEESMART_NOTIFICATION_DISMISS', notificationId: id });
    }).catch(error => console.warn('[BeeSmart Notifications] Gagal menutup notifikasi perangkat:', error));
  }
  async function syncAppBadge(unreadCount) {
    const count = Math.max(0, Number(unreadCount || 0));
    try {
      if (count > 0 && typeof navigator.setAppBadge === 'function') await navigator.setAppBadge(count);
      else if (count === 0 && typeof navigator.clearAppBadge === 'function') await navigator.clearAppBadge();
    } catch (error) {
      // Badge launcher tidak didukung semua browser/launcher; badge dalam aplikasi tetap diperbarui.
      console.warn('[BeeSmart Notifications] Badge ikon aplikasi tidak didukung/gagal diperbarui:', error);
    }
  }
  function syncSystemNotifications(unreadNotifications) {
    if (!navigator.serviceWorker) return;
    const items = Array.isArray(unreadNotifications) ? unreadNotifications.map(value => {
      if (typeof value === 'string') return {notificationId:value,title:'Notifikasi BeeSmart',body:''};
      const id = String(value && (value.notification_id || value.notificationId) || '');
      if (!id) return null;
      return {
        notificationId:id,
        title:String(value.title || 'Notifikasi BeeSmart').slice(0,100),
        body:String(value.body || '').slice(0,150),
        category:String(value.category || 'Umum').slice(0,60)
      };
    }).filter(Boolean) : [];
    navigator.serviceWorker.ready.then(registration => {
      const worker = registration.active || navigator.serviceWorker.controller;
      if (worker) worker.postMessage({ type: 'BEESMART_NOTIFICATION_SYNC', unreadNotifications: items });
    }).catch(error => console.warn('[BeeSmart Notifications] Sinkronisasi notifikasi perangkat gagal:', error));
  }
  function previewMessage(value, maxLength) {
    const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    const max = maxLength || 150;
    if (text.length <= max) return text;
    let cut = text.slice(0, max);
    // Do not leave a broken half-URL visible in the preview.
    const urlStart = cut.search(/https?:\/\/[^ ]*$/i);
    if (urlStart >= 0) cut = cut.slice(0, urlStart).trimEnd();
    return cut.replace(/[\s.,;:!?-]+$/, '') + '…';
  }
  function closeInbox() { d.getElementById('bsNotificationInboxOverlay')?.remove(); }
  function showNotificationDetail(item) {
    d.getElementById('bsNotificationDetail')?.remove();
    const overlay = d.createElement('div');
    overlay.id = 'bsNotificationDetail';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10120;background:rgba(4,20,14,.66);display:grid;place-items:center;padding:18px;';
    const expiryNote = item.retention_type === 'announcement' ? '<p style="font-size:10px;opacity:.58;margin-top:16px">Pesan atau pengumuman ini akan dihapus otomatis setelah 2 hari.</p>' : '';
    overlay.innerHTML = `<section role="dialog" aria-modal="true" style="width:min(460px,100%);max-height:80dvh;overflow:auto;background:var(--bs-panel,#fff);color:var(--bs-text,#173d2d);border-radius:20px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,.25)"><div style="font-size:10px;font-weight:900;letter-spacing:.14em;text-transform:uppercase;color:#087f5b">${esc(item.category || 'Umum')}</div><h2 style="font-size:19px;font-weight:900;margin:8px 0">${esc(item.title)}</h2><p style="font-size:11px;opacity:.62;margin-bottom:14px">${esc(fmtDate(item.sent_at || item.created_at))}</p><div style="font-size:14px;line-height:1.75;white-space:pre-wrap;overflow-wrap:anywhere">${linkify(item.body)}</div>${expiryNote}<div style="display:flex;justify-content:flex-end;margin-top:20px"><button type="button" data-close style="background:#087f5b;color:#fff;padding:10px 18px;border-radius:11px;font-weight:900">Tutup</button></div></section>`;
    overlay.addEventListener('click', event => { if (event.target === overlay || event.target.closest('[data-close]')) overlay.remove(); });
    d.body.appendChild(overlay);
  }
  const openingInboxItems = new Set();
  async function openInboxItem(identifier, byNotificationId, options) {
    const cleanId = String(identifier || '');
    if (!cleanId) return null;
    const lockKey = (byNotificationId ? 'notification:' : 'inbox:') + cleanId;
    if (openingInboxItems.has(lockKey)) return null;
    openingInboxItems.add(lockKey);
    try {
      const result = await call('inbox_open', byNotificationId ? {notification_id:cleanId} : {inbox_id:cleanId});
      if (!result || !result.item || !result.item.notification_id) throw new Error('Detail notifikasi tidak dikembalikan server. Periksa koneksi lalu coba lagi.');
      const item = result.item;
      // Close the OS notification only after the server has confirmed the read operation
      // and returned the full message body.
      dismissSystemNotification(item.notification_id);
      if (!(options && options.showDetail === false)) showNotificationDetail(item);
      // Refresh the bell, app icon, system notification shade and current list independently.
      // A slow refresh must never prevent the user from seeing the detail already returned.
      const panel = d.getElementById('bsNotificationInboxOverlay');
      const refreshes = [refreshUnreadCount()];
      if (panel) refreshes.push(refreshInboxPanel(panel));
      await Promise.allSettled(refreshes);
      return item;
    } finally {
      openingInboxItems.delete(lockKey);
    }
  }
  async function refreshInboxPanel(overlay) {
    const list = overlay && overlay.querySelector('#bsNotifInboxList');
    if (!list) return;
    list.innerHTML = '<p style="padding:14px;opacity:.7">Memuat notifikasi…</p>';
    const panelSequence = (overlay.__bsInboxSequence || 0) + 1;
    overlay.__bsInboxSequence = panelSequence;
    try {
      const snapshot = await fetchInboxSnapshot(100);
      if (overlay.__bsInboxSequence !== panelSequence) return;
      const result = snapshot.result;
      const appliedUnread = await applyInboxSnapshot(snapshot);
      if (overlay.__bsInboxSequence !== panelSequence || snapshot.sequence < appliedInboxSnapshotSequence) return;
      overlay.__items = result.items || [];
      const unreadOnly = overlay.dataset.filter !== 'all';
      const items = overlay.__items.filter(x => !unreadOnly || !x.read_at);
      if (!items.length) {
        list.innerHTML = `<div style="padding:24px 12px;text-align:center;color:var(--bs-muted,#718477)"><div style="font-size:28px;margin-bottom:8px">✓</div><strong>${unreadOnly ? 'Tidak ada notifikasi baru' : 'Belum ada notifikasi'}</strong><p style="font-size:12px;margin-top:5px">Pengumuman dan pengingat BeeSmart akan tampil di sini.</p></div>`;
      } else {
        list.innerHTML = items.map(x => `<article data-inbox-card="${esc(x.id)}" data-retention="${esc(x.retention_type || 'temporary')}" tabindex="0" aria-label="Buka notifikasi: ${esc(x.title)}" style="border:1px solid rgba(16,120,78,.13);border-radius:14px;background:${x.read_at ? 'rgba(130,150,140,.06)' : 'rgba(16,130,82,.08)'};margin:0 0 9px;padding:13px 14px;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent"><div class="bs-notif-card-head" style="display:block;width:100%;margin:0 0 8px;padding:0;border:0;background:transparent!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;text-align:left;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent"><div style="display:flex;align-items:center;gap:8px;background:transparent!important"><strong style="font-size:13px;flex:1;background:transparent!important">${esc(x.title)}</strong>${x.read_at ? '<span style="font-size:9px;opacity:.55;background:transparent!important">DIBACA</span>' : '<span style="width:7px;height:7px;background:#0b9b65;border-radius:50%"></span>'}</div><div style="font-size:10px;opacity:.65;margin:4px 0 6px;background:transparent!important">${esc(x.category || 'Umum')} · ${esc(fmtDate(x.created_at))}</div></div><div style="font-size:12px;line-height:1.5;opacity:.86;white-space:pre-wrap;overflow-wrap:anywhere;cursor:pointer">${linkify(previewMessage(x.body,150))}</div><button type="button" data-open-inbox="${esc(x.id)}" style="display:inline-flex;align-items:center;gap:5px;margin-top:9px;padding:0;border:0;background:transparent;color:#087f5b;font-size:10px;font-weight:900;cursor:pointer;text-decoration:underline;text-underline-offset:3px">BACA SELENGKAPNYA <span aria-hidden="true">→</span></button>${x.retention_type === 'announcement' ? '<div style="font-size:9px;opacity:.58;margin-top:6px">Pesan atau pengumuman ini akan dihapus otomatis setelah 2 hari.</div>' : ''}</article>`).join('');
      }
      // Bind each visible action directly. This remains reliable even if the app shell
      // has other delegated click handlers or a page-level navigation listener.
      list.querySelectorAll('[data-open-inbox]').forEach(button => {
        button.addEventListener('click', async event => {
          event.preventDefault();
          event.stopPropagation();
          if (button.dataset.opening === '1') return;
          button.dataset.opening = '1';
          button.disabled = true;
          try {
            const item = await openInboxItem(button.dataset.openInbox, false);
            if (!item) throw new Error('Isi notifikasi belum berhasil dimuat. Silakan ketuk sekali lagi.');
          } catch (error) { toast(error.message || String(error), 'error'); }
          finally { if (button.isConnected) { button.disabled = false; button.dataset.opening = '0'; } }
        }, {capture:true});
      });
      list.querySelectorAll('[data-inbox-card]').forEach(card => {
        card.addEventListener('click', async event => {
          const target = event.target instanceof Element ? event.target : (event.target && event.target.parentElement);
          if (!target || target.closest('a,button,[data-filter],[data-close]')) return;
          event.preventDefault();
          event.stopPropagation();
          try {
            const item = await openInboxItem(card.dataset.inboxCard, false);
            if (!item) throw new Error('Isi notifikasi belum berhasil dimuat. Silakan ketuk sekali lagi.');
          } catch (error) { toast(error.message || String(error), 'error'); }
        }, {capture:true});
      });
      const visibleUnread = appliedUnread == null ? Number(result.unreadCount || 0) : appliedUnread;
      const summary = overlay.querySelector('#bsNotifInboxSummary');
      if (summary) summary.textContent = visibleUnread + ' belum dibuka · ' + (result.totalCount || 0) + ' tersimpan';
    } catch (error) { list.innerHTML = `<p style="padding:14px;color:#be123c">${esc(error.message || error)}</p>`; }
  }
  async function openInbox() {
    const session = await w.BeeSmartDB.getCurrentSession();
    if (!session || !session.profile) { toast('Silakan login terlebih dahulu.', 'error'); return; }
    closeInbox();
    const overlay = d.createElement('div');
    overlay.id = 'bsNotificationInboxOverlay';
    overlay.dataset.filter = 'unread';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10100;background:rgba(4,20,14,.58);display:flex;justify-content:flex-end;';
    overlay.innerHTML = `<style id="bs-notif-inbox-card-reset">#bsNotificationInboxOverlay .bs-notif-card-head,#bsNotificationInboxOverlay .bs-notif-card-head *{background:transparent!important;background-color:transparent!important;background-image:none!important;box-shadow:none!important;border-color:transparent!important}#bsNotificationInboxOverlay [data-inbox-card]:focus-visible{outline:2px solid rgba(8,127,91,.55);outline-offset:2px}</style><section role="dialog" aria-modal="true" aria-labelledby="bsNotifInboxTitle" style="width:min(460px,100%);height:100%;overflow:hidden;display:flex;flex-direction:column;background:var(--bs-panel,#fff);color:var(--bs-text,#173d2d);box-shadow:-18px 0 60px rgba(0,0,0,.2)"><header style="padding:20px 18px 14px;border-bottom:1px solid rgba(16,120,78,.13)"><div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><div><h2 id="bsNotifInboxTitle" style="font-size:19px;font-weight:900">Notifikasi</h2><p id="bsNotifInboxSummary" style="font-size:11px;opacity:.65;margin-top:3px">Memuat…</p></div><button type="button" data-close aria-label="Tutup" style="font-size:25px;padding:4px 9px">×</button></div><div style="display:flex;gap:7px;margin-top:14px"><button type="button" data-filter="unread" style="padding:8px 12px;border-radius:999px;background:#087f5b;color:#fff;font-size:11px;font-weight:900">Belum dibuka</button><button type="button" data-filter="all" style="padding:8px 12px;border-radius:999px;background:#eef3f0;color:#315b49;font-size:11px;font-weight:900">Semua</button></div><div style="display:flex;align-items:center;gap:8px;margin-top:11px;padding:9px 10px;border:1px solid rgba(16,120,78,.15);border-radius:10px;background:rgba(16,130,82,.045)"><div style="flex:1;min-width:0"><strong style="font-size:10px">Lokasi pengingat shalat</strong><div id="bsNotifLocationStatus" style="font-size:9px;opacity:.68;margin-top:2px">Menggunakan lokasi sekolah. Izin GPS opsional untuk jadwal sesuai lokasi perangkat.</div></div><button type="button" data-save-prayer-location style="padding:7px 9px;border-radius:8px;background:#087f5b;color:#fff;font-size:10px;font-weight:900;white-space:nowrap">Gunakan GPS</button></div></header><div id="bsNotifInboxList" style="padding:14px;overflow:auto;flex:1"></div></section>`;
    overlay.addEventListener('click', async event => {
      const target = event.target instanceof Element ? event.target : event.target && event.target.parentElement;
      if (!target) return;
      if (event.target === overlay || target.closest('[data-close]')) { closeInbox(); return; }
      const gpsButton=target.closest('[data-save-prayer-location]');
      if(gpsButton){
        gpsButton.disabled=true;gpsButton.textContent='Mengambil lokasi…';
        const statusEl=overlay.querySelector('#bsNotifLocationStatus');
        try{
          await enable({requestLocation:false});
          const subscription=await getSubscription();
          if(!subscription) throw new Error('Langganan notifikasi perangkat belum tersedia.');
          const location=await requestDeviceLocation();
          if(!location) throw new Error('Lokasi tidak diperoleh. Izinkan akses lokasi perangkat lalu coba lagi.');
          await call('save_location',{endpoint:subscription.endpoint,latitude:location.latitude,longitude:location.longitude,accuracy:location.accuracy,label:'Lokasi GPS perangkat'});
          if(statusEl) statusEl.textContent='Lokasi GPS perangkat tersimpan. Jadwal salat menggunakan Digital Falak KHGT Muhammadiyah.';
          toast('Lokasi perangkat tersimpan untuk pengaturan pengingat shalat.','success');
          gpsButton.textContent='Perbarui GPS';
        }catch(error){
          if(statusEl) statusEl.textContent=error.message||String(error);
          toast(error.message||String(error),'error');
          gpsButton.textContent='Coba lagi';
        }finally{gpsButton.disabled=false;}
        return;
      }
      const filter = target.closest('[data-filter]');
      if (filter) {
        overlay.dataset.filter = filter.dataset.filter;
        overlay.querySelectorAll('[data-filter]').forEach(btn => { const active = btn.dataset.filter === overlay.dataset.filter; btn.style.background = active ? '#087f5b' : '#eef3f0'; btn.style.color = active ? '#fff' : '#315b49'; });
        await refreshInboxPanel(overlay); return;
      }
      const messageLink = target.closest('a[data-bs-external-link]');
      if (messageLink) {
        const card = messageLink.closest('[data-inbox-card]');
        if (card && card.dataset.inboxCard) {
          // Keep the URL's normal new-tab navigation; mark the parent item opened as well.
          openInboxItem(card.dataset.inboxCard, false, {showDetail:false})
            .catch(error => toast(error.message || String(error), 'error'));
        }
        return;
      }
    });
    overlay.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target instanceof Element ? event.target : event.target && event.target.parentElement;
      const card = target && target.closest('[data-inbox-card]');
      if (!card || target.closest('a,button,[data-filter],[data-close]')) return;
      event.preventDefault();
      openInboxItem(card.dataset.inboxCard, false).catch(error => toast(error.message || String(error), 'error'));
    });
    d.body.appendChild(overlay);
    await refreshInboxPanel(overlay);
    try {
      const subscription=await getSubscription();
      if(subscription){
        const device=await call('subscription_status',{endpoint:subscription.endpoint});
        const statusEl=overlay.querySelector('#bsNotifLocationStatus');
        if(statusEl) statusEl.textContent=device.locationSaved ? ('Lokasi GPS tersimpan'+(device.locationUpdatedAt?' · diperbarui '+fmtDate(device.locationUpdatedAt):'')+'.') : 'GPS tidak tersimpan; pengingat otomatis memakai koordinat sekolah.';
      }
    } catch(error) { console.info('[BeeSmart Notifications] Status GPS belum tersedia:',error); }
  }

  function installAuthLifecycleHooks() {
    const auth = w.BeeSmartAuth;
    if (!auth || auth.__bsNotificationHooksInstalled) return;
    const originalLogin = auth.login;
    const originalLogout = auth.logout;
    const wrapped = {
      ...auth,
      login: async function () {
        const result = await originalLogin.apply(this, arguments);
        setTimeout(() => { autoSetupDevice(); refreshUnreadCount(); if (typeof processPendingNotification === 'function') processPendingNotification(); }, 250);
        return result;
      },
      logout: async function () {
        // Lepaskan endpoint di server sebelum token Supabase dihapus.
        try { await detachCurrentDevice(); }
        catch (error) {
          console.warn('[BeeSmart Notifications] Gagal melepas perangkat saat logout; subscription lokal dinonaktifkan sebagai pengaman:', error);
          try { const sub = await getSubscription(); if (sub) await sub.unsubscribe(); } catch (_) {}
        }
        await syncAppBadge(0);
        syncSystemNotifications([]);
        return originalLogout.apply(this, arguments);
      },
    };
    Object.defineProperty(wrapped, '__bsNotificationHooksInstalled', {value:true});
    w.BeeSmartAuth = Object.freeze(wrapped);
  }

  function renderRecipientRoleChecks(root, roles, selected) {
    const host = root.querySelector('#bsNotifRoleChoices');
    if (!host) return;
    const chosen = new Set((selected && selected.length ? selected : ['Siswa','Orang Tua']).map(x => String(x).toLowerCase()));
    host.innerHTML = (roles || []).map((role, index) => `<label style="display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid #d6e7dd;border-radius:999px;background:#fff;font-size:11px;font-weight:800"><input type="checkbox" name="recipient_role" value="${esc(role)}" ${chosen.has(String(role).toLowerCase()) ? 'checked' : (index===0 && !chosen.size ? 'checked' : '')} style="width:15px;height:15px">${esc(role)}</label>`).join('');
  }
  function updateRecurrenceFields(root) {
    const type = root.querySelector('[name="recurrence_type"]')?.value || 'once';
    const weekly = root.querySelector('#bsNotifWeeklyDays');
    const interval = root.querySelector('#bsNotifIntervalWrap');
    const monthly = root.querySelector('#bsNotifMonthlyWrap');
    const end = root.querySelector('#bsNotifEndWrap');
    if (weekly) weekly.style.display = type === 'weekly' ? 'grid' : 'none';
    if (interval) interval.style.display = type !== 'once' ? 'grid' : 'none';
    if (monthly) monthly.style.display = type === 'monthly' ? 'grid' : 'none';
    if (end) end.style.display = type !== 'once' ? 'grid' : 'none';
    const unit = root.querySelector('#bsNotifIntervalUnit');
    if (unit) unit.textContent = type === 'daily' ? 'hari' : (type === 'weekly' ? 'minggu' : 'bulan');
    const mode = root.querySelector('[name="recurrence_month_mode"]')?.value || 'date';
    const dateWrap = root.querySelector('#bsNotifMonthDateWrap');
    const weekdayWrap = root.querySelector('#bsNotifMonthWeekdayWrap');
    if (dateWrap) dateWrap.style.display = type === 'monthly' && mode === 'date' ? 'grid' : 'none';
    if (weekdayWrap) weekdayWrap.style.display = type === 'monthly' && mode === 'weekday' ? 'grid' : 'none';
  }
  function recurrenceLabel(n) {
    const type = n.recurrence_type || 'once';
    if (type === 'once') return 'Satu kali · ' + fmtDate(n.scheduled_at);
    const interval = Number(n.recurrence_interval || 1);
    if (type === 'daily') return (interval === 1 ? 'Setiap hari' : 'Setiap ' + interval + ' hari') + ' · ' + fmtDate(n.next_run_at || n.scheduled_at);
    if (type === 'weekly') {
      const dayNames = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
      const days = (n.recurrence_days || []).map(x => dayNames[Number(x)-1]).filter(Boolean).join(', ');
      return (interval === 1 ? 'Mingguan' : 'Setiap ' + interval + ' minggu') + ' · ' + days + ' · ' + fmtDate(n.next_run_at || n.scheduled_at);
    }
    if (n.recurrence_month_mode === 'weekday') {
      const dayNames = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
      const ordinals = n.recurrence_week_ordinals && n.recurrence_week_ordinals.length ? n.recurrence_week_ordinals : [n.recurrence_week_ordinal || 1];
      const ordinalNames = ordinals.map(x => Number(x) === -1 ? 'terakhir' : 'ke-' + x).join(' & ');
      const days = (n.recurrence_days || []).map(x => dayNames[Number(x)-1]).filter(Boolean).join(', ');
      return 'Bulanan · minggu ' + ordinalNames + ' · ' + days + ' · ' + fmtDate(n.next_run_at || n.scheduled_at);
    }
    return 'Bulanan · tanggal ' + (n.recurrence_month_day || '—') + ' · ' + fmtDate(n.next_run_at || n.scheduled_at);
  }

  function targetFieldsChanged(root) {
    const target = root.querySelector('#bsNotifTargetType');
    const cls = root.querySelector('#bsNotifClassWrap');
    const person = root.querySelector('#bsNotifPersonWrap');
    if (cls) cls.style.display = target && target.value === 'class' ? 'grid' : 'none';
    if (person) person.style.display = target && target.value === 'individual' ? 'grid' : 'none';
  }

  function setAdminMessage(root, message, isError) {
    const el = root.querySelector('#bsNotifAdminMessage');
    if (!el) return;
    el.textContent = message || '';
    el.style.color = isError ? '#be123c' : '#087f5b';
  }
  function resetForm(root) {
    const form = root.querySelector('#bsNotifAdminForm');
    if (!form) return;
    form.reset();
    form.querySelector('[name="id"]').value = '';
    form.querySelector('[name="is_active"]').checked = true;
    root.querySelector('#bsNotifFormHeading').textContent = 'Buat notifikasi baru';
    root.__selectedRecipientRoles = [];
    renderRecipientRoleChecks(root, root.__availableRoles || [], []);
    targetFieldsChanged(root);
    updateRecurrenceFields(root);
  }
  async function refreshAdmin(root) {
    const list = root.querySelector('#bsNotifAdminList');
    if (list) list.innerHTML = '<p style="padding:12px">Memuat daftar notifikasi…</p>';
    try {
      const result = await call('admin_list');
      const cls = root.querySelector('[name="class_id"]');
      const profile = root.querySelector('[name="student_profile_id"]');
      renderRecipientRoleChecks(root, result.roles || [], root.__selectedRecipientRoles || []);
      root.__availableRoles = result.roles || [];
      if (cls) cls.innerHTML = '<option value="">Pilih kelas</option>' + (result.classes || []).map(x => `<option value="${esc(x.id)}">${esc(x.name || x.code)}</option>`).join('');
      if (profile) profile.innerHTML = '<option value="">Pilih siswa</option>' + (result.students || []).map(x => `<option value="${esc(x.id)}">${esc(x.nama)}</option>`).join('');
      if (list) {
        if (!result.notifications || !result.notifications.length) list.innerHTML = '<div style="padding:16px;border:1px dashed #b9d8c6;border-radius:14px;color:#668071">Belum ada notifikasi.</div>';
        else list.innerHTML = `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:680px;font-size:12px"><thead><tr><th style="text-align:left;padding:10px">Notifikasi</th><th style="text-align:left;padding:10px">Penerima</th><th style="text-align:left;padding:10px">Jadwal</th><th style="text-align:left;padding:10px">Status</th><th style="text-align:right;padding:10px">Aksi</th></tr></thead><tbody>${result.notifications.map(n => `<tr style="border-top:1px solid #e1eee6"><td style="padding:10px"><strong>${esc(n.title)}</strong><div style="opacity:.7;margin-top:3px">${esc(n.category)} · ${n.delivery_mode === 'floating' ? 'Pengingat mengambang · tanpa unread' : (n.retention_type === 'announcement' ? 'Pengumuman tersimpan' : 'Wajib dibaca')} · ${esc(n.body)}</div></td><td style="padding:10px">${esc(n.recipient_label || n.target_label || n.recipient_scope)}</td><td style="padding:10px">${esc(recurrenceLabel(n))}</td><td style="padding:10px">${esc(n.status)}${n.is_active ? ' · Aktif' : ' · Nonaktif'}</td><td style="padding:10px;text-align:right;white-space:nowrap"><button type="button" data-edit="${esc(n.id)}" style="padding:6px 9px;border-radius:8px;background:#e8f5ec;margin:2px">Edit</button><button type="button" data-toggle="${esc(n.id)}" data-active="${n.is_active ? '1':'0'}" style="padding:6px 9px;border-radius:8px;background:#edf2ef;margin:2px">${n.is_active ? 'Jeda':'Aktifkan'}</button><button type="button" data-delete="${esc(n.id)}" style="padding:6px 9px;border-radius:8px;background:#fff0f1;color:#b4233d;margin:2px">Hapus</button></td></tr>`).join('')}</tbody></table></div>`;
      }
      root.__notifications = result.notifications || [];
      refreshBuiltinRules(root).catch(error => { const box=root.querySelector('#bsNotifBuiltinList'); if(box) box.innerHTML='<p style="padding:12px;color:#be123c">'+esc(error.message||error)+'</p>'; });
    } catch (error) {
      if (list) list.innerHTML = `<p style="padding:12px;color:#be123c">${esc(error.message || error)}</p>`;
      setAdminMessage(root, error.message || String(error), true);
    }
  }
  async function refreshBuiltinRules(root) {
    const host=root.querySelector('#bsNotifBuiltinList');
    if(!host) return;
    host.innerHTML='<p style="padding:12px;opacity:.7">Memuat pengingat bawaan…</p>';
    const result=await call('admin_builtin_list');
    const rules=result.rules||[];
    root.__builtinRules=rules;
    if(!rules.length){host.innerHTML='<p style="padding:12px;opacity:.7">Belum ada pengingat bawaan.</p>';return;}
    host.innerHTML=rules.map(rule=>{
      const scheduleType=String(rule.schedule_type||'');
      const time=String(rule.schedule_time||'').slice(0,5);
      const config=rule.condition_config||{};
      const timing=scheduleType==='prayer_offset'
        ? `<label style="display:grid;gap:4px;font-size:10px;font-weight:800">Menit sebelum waktu shalat<input data-offset type="number" min="1" max="180" value="${Math.abs(Number(rule.offset_minutes||10))}" style="padding:8px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d"></label>`
        : (scheduleType==='daily'||scheduleType==='conditional'
          ? `<label style="display:grid;gap:4px;font-size:10px;font-weight:800">Waktu WIB<input data-time type="time" value="${esc(time)}" style="padding:8px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d"></label>`
          : '<span style="font-size:10px;opacity:.65">Dipicu peristiwa sistem</span>');
      const threshold=['habit_missing_consecutive','validation_pending_consecutive'].includes(rule.condition_key)
        ? `<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:8px"><label style="display:grid;gap:4px;font-size:10px;font-weight:800">Ambang hari<input data-min-days type="number" min="1" max="30" value="${Number(config.min_consecutive_days||3)}" style="padding:8px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d"></label><label style="display:grid;gap:4px;font-size:10px;font-weight:800">Ulangi setiap (hari)<input data-repeat-days type="number" min="1" max="30" value="${Number(config.repeat_every_days||2)}" style="padding:8px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d"></label></div>`
        : (rule.condition_key==='validation_pending_today' ? `<label style="display:grid;gap:4px;font-size:10px;font-weight:800;margin-top:8px">Minimal jeda setelah Habit pertama diisi (jam)<input data-min-age-hours type="number" min="1" max="24" value="${Number(config.min_age_hours||2)}" style="padding:8px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d"></label>` : '');
      const mode=rule.delivery_mode==='floating'?'MENGAMBANG · tanpa unread':'WAJIB DIBACA · inbox + badge';
      const roles=(rule.audience_roles||[]).join(', ');
      return `<article data-builtin-card="${esc(rule.rule_key)}" style="padding:13px;border:1px solid rgba(16,120,78,.16);border-radius:13px;background:rgba(255,255,255,.86);display:grid;gap:9px">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px"><div style="min-width:0"><strong style="font-size:12px">${esc(rule.name)}</strong><div style="font-size:9px;opacity:.68;margin-top:2px">${esc(roles)} · ${mode}</div><p style="font-size:10px;line-height:1.5;opacity:.72;margin-top:4px">${esc(rule.description||'')}</p></div><label style="display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:10px;font-weight:900"><input data-enabled type="checkbox" ${rule.is_enabled?'checked':''}>Aktif</label></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px">${timing}</div>
        <label style="display:grid;gap:4px;font-size:10px;font-weight:800">Judul notifikasi<input data-title maxlength="100" value="${esc(rule.title_template)}" style="padding:9px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d"></label>
        <label style="display:grid;gap:4px;font-size:10px;font-weight:800">Kalimat notifikasi<textarea data-body maxlength="500" rows="2" style="padding:9px;border:1px solid #cde3d5;border-radius:8px;background:#fff;color:#173d2d;resize:vertical">${esc(rule.body_template)}</textarea></label>
        ${threshold}
        <div style="display:flex;justify-content:flex-end"><button type="button" data-builtin-save style="padding:8px 12px;border-radius:9px;background:#087f5b;color:white;font-size:10px;font-weight:900">Simpan pengaturan</button></div>
      </article>`;
    }).join('');
  }
  async function renderAdmin(mount) {
    mount.innerHTML = `
      <div id="bsNotifAdmin" style="display:grid;gap:16px;color:var(--bs-text,#173d2d)">
        <section style="padding:18px;border:1px solid rgba(16,120,78,.16);border-radius:18px;background:rgba(16,130,82,.05)">
          <h2 id="bsNotifFormHeading" style="font-weight:900;font-size:17px;margin-bottom:8px">Buat notifikasi baru</h2>
          <p style="font-size:12px;opacity:.72;line-height:1.6;margin-bottom:14px">Notifikasi hanya dapat dibuat dan dikelola oleh Admin. Pengiriman terjadwal diproses server tanpa harus membiarkan halaman Admin terbuka.</p>
          <form id="bsNotifAdminForm" style="display:grid;gap:11px">
            <input type="hidden" name="id">
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px">
              <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Kategori<select name="category" required style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option>Umum</option><option>Pengingat</option><option>Apresiasi</option><option>Kegiatan</option><option>Penting</option></select></label>
              <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Jenis penyimpanan<select name="retention_type" required style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="temporary">Sementara — hilang setelah dibuka</option><option value="announcement">Pengumuman — tersimpan 2 hari</option></select><small style="font-weight:500;opacity:.7">Pengumuman tetap tersimpan setelah dibaca dan dihapus otomatis setelah 2 hari.</small></label>
              <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Model notifikasi<select name="delivery_mode" required style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="inbox">Wajib dibaca — masuk lonceng dan badge</option><option value="floating">Pengingat mengambang — tidak masuk inbox/unread</option></select><small style="font-weight:500;opacity:.7">Pengingat mengambang hanya muncul sebagai notifikasi perangkat dan tidak menambah tanda unread.</small></label>
              <fieldset style="display:grid;gap:7px;font-size:12px;font-weight:800;grid-column:1/-1"><legend>Peran penerima <small style="font-weight:500;opacity:.7">(pilih satu atau beberapa peran yang tersedia di Supabase)</small></legend><div id="bsNotifRoleChoices" style="display:flex;flex-wrap:wrap;gap:7px">Memuat peran…</div></fieldset>
              <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Jangkauan<select id="bsNotifTargetType" name="target_type" required style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="all">Semua</option><option value="class">Kelas tertentu</option><option value="individual">Satu siswa dan/atau orang tuanya</option></select></label>
            </div>
            <label id="bsNotifClassWrap" style="display:none;gap:5px;font-size:12px;font-weight:800">Pilih kelas<select name="class_id" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="">Memuat…</option></select></label>
            <label id="bsNotifPersonWrap" style="display:none;gap:5px;font-size:12px;font-weight:800">Pilih siswa<select name="student_profile_id" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="">Memuat…</option></select></label>
            <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Judul<input name="title" required maxlength="100" placeholder="Contoh: Pengingat pengisian Habit" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"></label>
            <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Isi pesan<textarea name="body" required maxlength="500" rows="3" placeholder="Tuliskan isi pengumuman…" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d;resize:vertical"></textarea></label>
            <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Tujuan saat notifikasi diklik (alamat internal)<input name="action_url" maxlength="250" value="/" placeholder="/?bs-action=habit" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><small style="font-weight:500;opacity:.7">Contoh: /?bs-action=habit untuk siswa atau /?bs-action=validasi untuk orang tua. Berlaku terutama untuk pengingat mengambang.</small></label>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px"><label style="display:grid;gap:5px;font-size:12px;font-weight:800">Pola pengiriman<select name="recurrence_type" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="once">Satu kali</option><option value="daily">Setiap hari</option><option value="weekly">Hari tertentu setiap minggu</option><option value="monthly">Bulanan</option></select></label><label style="display:grid;gap:5px;font-size:12px;font-weight:800">Mulai pada (WIB)<input name="scheduled_at" type="datetime-local" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><small style="font-weight:500;opacity:.7">Tanggal dan jam pengiriman pertama.</small></label></div>
            <div id="bsNotifIntervalWrap" style="display:none;gap:5px;font-size:12px;font-weight:800"><label>Ulangi setiap <input name="recurrence_interval" type="number" min="1" max="52" value="1" style="width:84px;padding:8px;border:1px solid #cde3d5;border-radius:9px;background:white;color:#173d2d"> <span id="bsNotifIntervalUnit">hari</span></label><small style="font-weight:500;opacity:.7">Contoh: 2 berarti setiap 2 hari/minggu/bulan sesuai pola.</small></div>
            <fieldset id="bsNotifWeeklyDays" style="display:none;gap:7px;font-size:12px;font-weight:800"><legend>Hari pengiriman</legend><div style="display:flex;flex-wrap:wrap;gap:8px">${['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'].map((day,i)=>`<label style="display:flex;align-items:center;gap:5px;padding:7px 9px;border:1px solid #d6e7dd;border-radius:999px;background:white"><input type="checkbox" name="recurrence_day" value="${i+1}">${day}</label>`).join('')}</div></fieldset>
            <div id="bsNotifMonthlyWrap" style="display:none;gap:9px"><label style="display:grid;gap:5px;font-size:12px;font-weight:800">Pola bulanan<select name="recurrence_month_mode" style="padding:10px;border:1px solid #cde3d5;border-radius:9px;background:white;color:#173d2d"><option value="date">Berdasarkan tanggal</option><option value="weekday">Minggu ke- dan hari</option></select></label><div id="bsNotifMonthDateWrap" style="display:grid;gap:5px;font-size:12px;font-weight:800">Tanggal dalam bulan<input name="recurrence_month_day" type="number" min="1" max="31" value="1" style="width:100px;padding:9px;border:1px solid #cde3d5;border-radius:9px;background:white;color:#173d2d"><small style="font-weight:500;opacity:.7">Tanggal 29–31 mengikuti hari terakhir pada bulan yang lebih pendek.</small></div><div id="bsNotifMonthWeekdayWrap" style="display:none;gap:10px"><fieldset style="display:grid;gap:6px;font-size:12px;font-weight:800"><legend>Minggu ke- (boleh beberapa)</legend><div style="display:flex;flex-wrap:wrap;gap:8px">${[[1,'Pertama'],[2,'Kedua'],[3,'Ketiga'],[4,'Keempat'],[-1,'Terakhir']].map(([value,label])=>`<label style="display:flex;align-items:center;gap:5px;padding:7px 9px;border:1px solid #d6e7dd;border-radius:999px;background:white"><input type="checkbox" name="recurrence_week_ordinal" value="${value}">${label}</label>`).join('')}</div></fieldset><fieldset style="display:grid;gap:6px;font-size:12px;font-weight:800"><legend>Hari (boleh beberapa)</legend><div style="display:flex;flex-wrap:wrap;gap:8px">${['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu'].map((day,i)=>`<label style="display:flex;align-items:center;gap:5px;padding:7px 9px;border:1px solid #d6e7dd;border-radius:999px;background:white"><input type="checkbox" name="recurrence_month_weekday" value="${i+1}">${day}</label>`).join('')}</div></fieldset></div></div>
            <label id="bsNotifEndWrap" style="display:none;gap:5px;font-size:12px;font-weight:800">Berakhir pada (WIB) — kosongkan jika terus berjalan<input name="recurrence_end_at" type="datetime-local" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><small style="font-weight:500;opacity:.7">Jadwal otomatis berhenti setelah tanggal dan jam ini.</small></label>
            <label style="display:flex;align-items:center;gap:9px;font-size:12px;font-weight:800"><input type="checkbox" name="is_active" checked style="width:18px;height:18px">Aktifkan notifikasi</label>
            <div style="display:flex;flex-wrap:wrap;gap:8px"><button type="submit" style="background:#087f5b;color:#fff;padding:11px 16px;border-radius:11px;font-weight:900">Simpan notifikasi</button><button type="button" data-reset style="background:#edf2ef;padding:11px 15px;border-radius:11px;font-weight:800">Bersihkan</button><button type="button" data-test style="background:#e9f2ff;color:#245a93;padding:11px 15px;border-radius:11px;font-weight:800">Kirim uji ke perangkat Admin</button><button type="button" data-refresh style="background:#edf2ef;padding:11px 15px;border-radius:11px;font-weight:800">Muat ulang</button></div>
            <p id="bsNotifAdminMessage" aria-live="polite" style="font-size:12px;min-height:18px"></p>
          </form>
        </section>
        <section style="padding:16px;border:1px solid rgba(16,120,78,.16);border-radius:18px;background:rgba(255,255,255,.72)"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px"><h3 style="font-weight:900">Daftar notifikasi khusus Admin</h3><span style="font-size:10px;opacity:.65">Riwayat dan status</span></div><div id="bsNotifAdminList">Memuat…</div></section>
        <section style="padding:16px;border:1px solid rgba(16,120,78,.16);border-radius:18px;background:rgba(16,130,82,.045)">
          <div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:8px"><div><h3 style="font-weight:900">Pengingat bawaan BeeSmart</h3><p style="font-size:11px;opacity:.7;margin-top:3px">Admin dapat mengaktifkan/menonaktifkan, mengubah kalimat, dan mengatur waktu. Tipe mengambang tidak pernah menambah badge unread.</p></div><button type="button" data-builtin-refresh style="padding:8px 11px;border-radius:9px;background:#edf2ef;font-size:11px;font-weight:800">Muat ulang</button></div>
          <div style="padding:10px 12px;border-radius:10px;background:#fff8e8;color:#805a12;font-size:11px;line-height:1.55;margin-bottom:12px"><b>Catatan jadwal shalat:</b> pengiriman menggunakan koordinat GPS perangkat bila tersedia dan diizinkan. Jika izin GPS ditolak, belum diberikan, atau lokasi tidak tersedia, BeeSmart otomatis memakai koordinat sekolah. Izin GPS tidak wajib agar perangkat tetap menerima pengingat.</div>
          <div id="bsNotifBuiltinList" style="display:grid;gap:10px">Memuat pengingat bawaan…</div>
        </section>
      </div>`;
    const root = mount.querySelector('#bsNotifAdmin');
    root.querySelector('#bsNotifTargetType').addEventListener('change', () => targetFieldsChanged(root));
    root.querySelector('[name="delivery_mode"]').addEventListener('change', event => { const label=root.querySelector('[name="action_url"]')?.closest('label'); if(label) label.style.opacity=event.target.value==='floating'?'1':'.78'; });
    root.querySelector('[name="recurrence_type"]').addEventListener('change', () => updateRecurrenceFields(root));
    root.querySelector('[name="recurrence_month_mode"]').addEventListener('change', () => updateRecurrenceFields(root));
    root.querySelector('[data-reset]').addEventListener('click', () => resetForm(root));
    root.querySelector('[data-refresh]').addEventListener('click', () => refreshAdmin(root));
    root.querySelector('[data-builtin-refresh]').addEventListener('click', () => refreshBuiltinRules(root).catch(error => setAdminMessage(root,error.message||String(error),true)));
    root.querySelector('#bsNotifBuiltinList').addEventListener('click', async event => {
      const button=event.target.closest('[data-builtin-save]'); if(!button) return;
      const card=button.closest('[data-builtin-card]'); if(!card) return;
      const rule=(root.__builtinRules||[]).find(x=>x.rule_key===card.dataset.builtinCard); if(!rule) return;
      const payload={rule_key:rule.rule_key,is_enabled:!!card.querySelector('[data-enabled]')?.checked,title:card.querySelector('[data-title]')?.value||'',body:card.querySelector('[data-body]')?.value||'',condition_config:{}};
      if(card.querySelector('[data-time]')) payload.schedule_time=card.querySelector('[data-time]').value;
      if(card.querySelector('[data-offset]')) payload.offset_minutes=-Math.abs(Number(card.querySelector('[data-offset]').value||10));
      if(card.querySelector('[data-min-days]')) payload.condition_config.min_consecutive_days=Number(card.querySelector('[data-min-days]').value||3);
      if(card.querySelector('[data-repeat-days]')) payload.condition_config.repeat_every_days=Number(card.querySelector('[data-repeat-days]').value||2);
      if(card.querySelector('[data-min-age-hours]')) payload.condition_config.min_age_hours=Number(card.querySelector('[data-min-age-hours]').value||2);
      button.disabled=true; button.textContent='Menyimpan…';
      try { const saved=await call('admin_builtin_save',payload); toast(saved.message||'Pengaturan pengingat tersimpan.','success'); await refreshBuiltinRules(root); }
      catch(error){toast(error.message||String(error),'error');button.disabled=false;button.textContent='Simpan pengaturan';}
    });
    root.querySelector('[data-test]').addEventListener('click', async () => {
      setAdminMessage(root, 'Mengirim notifikasi uji…');
      try { const result = await call('admin_test'); setAdminMessage(root, result.message || 'Notifikasi uji berhasil dikirim.'); }
      catch (error) { setAdminMessage(root, error.message || String(error), true); }
    });
    root.querySelector('#bsNotifAdminForm').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const raw = Object.fromEntries(new FormData(form).entries());
      raw.is_active = form.elements.is_active.checked;
      raw.recipient_roles = [...form.querySelectorAll('[name="recipient_role"]:checked')].map(el => el.value);
      raw.recurrence_days = [...form.querySelectorAll('[name="recurrence_day"]:checked')].map(el => Number(el.value));
      raw.recurrence_week_ordinals = [...form.querySelectorAll('[name="recurrence_week_ordinal"]:checked')].map(el => Number(el.value));
      if (raw.recurrence_type === 'monthly' && raw.recurrence_month_mode === 'weekday') {
        raw.recurrence_days = [...form.querySelectorAll('[name="recurrence_month_weekday"]:checked')].map(el => Number(el.value));
        raw.recurrence_week_ordinal = raw.recurrence_week_ordinals[0] || null;
      } else {
        raw.recurrence_week_ordinals = [];
        raw.recurrence_week_ordinal = null;
      }
      raw.scheduled_at = raw.scheduled_at ? new Date(raw.scheduled_at).toISOString() : null;
      raw.recurrence_end_at = raw.recurrence_end_at ? new Date(raw.recurrence_end_at).toISOString() : null;
      raw.recurrence_interval = Number(raw.recurrence_interval || 1);
      raw.recurrence_month_day = raw.recurrence_month_day ? Number(raw.recurrence_month_day) : null;
      raw.recurrence_week_ordinal = raw.recurrence_week_ordinal ? Number(raw.recurrence_week_ordinal) : null;
      setAdminMessage(root, 'Menyimpan…');
      const submit = form.querySelector('[type="submit"]'); if (submit) submit.disabled = true;
      try {
        const result = await call('admin_save', raw);
        setAdminMessage(root, result.message || 'Notifikasi tersimpan.');
        resetForm(root);
        await refreshAdmin(root);
      } catch (error) { setAdminMessage(root, error.message || String(error), true); }
      finally { if (submit) submit.disabled = false; }
    });
    root.querySelector('#bsNotifAdminList').addEventListener('click', async event => {
      const edit = event.target.closest('[data-edit]');
      const toggle = event.target.closest('[data-toggle]');
      const del = event.target.closest('[data-delete]');
      try {
        if (edit) {
          const n = (root.__notifications || []).find(x => x.id === edit.dataset.edit);
          if (!n) return;
          const form = root.querySelector('#bsNotifAdminForm');
          form.elements.id.value = n.id;
          form.elements.category.value = n.category;
          form.elements.retention_type.value = n.retention_type || 'temporary';
          form.elements.delivery_mode.value = n.delivery_mode || 'inbox';
          form.elements.action_url.value = n.action_url || '/';
          root.__selectedRecipientRoles = n.recipient_roles || [];
          renderRecipientRoleChecks(root, root.__availableRoles || [], root.__selectedRecipientRoles);
          form.querySelectorAll('[name="recipient_role"]').forEach(el => { el.checked = root.__selectedRecipientRoles.some(r => String(r).toLowerCase() === el.value.toLowerCase()); });
          form.elements.target_type.value = n.target_type;
          targetFieldsChanged(root);
          form.elements.class_id.value = n.class_id || '';
          form.elements.student_profile_id.value = n.student_profile_id || '';
          form.elements.title.value = n.title;
          form.elements.body.value = n.body;
          form.elements.scheduled_at.value = localDateTimeValue(n.scheduled_at);
          form.elements.recurrence_type.value = n.recurrence_type || 'once';
          form.elements.recurrence_interval.value = n.recurrence_interval || 1;
          form.elements.recurrence_month_mode.value = n.recurrence_month_mode || 'date';
          form.elements.recurrence_month_day.value = n.recurrence_month_day || 1;
          const selectedOrdinals = n.recurrence_week_ordinals && n.recurrence_week_ordinals.length ? n.recurrence_week_ordinals : [n.recurrence_week_ordinal || 1];
          form.querySelectorAll('[name="recurrence_week_ordinal"]').forEach(el => { el.checked = selectedOrdinals.map(Number).includes(Number(el.value)); });
          form.querySelectorAll('[name="recurrence_month_weekday"]').forEach(el => { el.checked = (n.recurrence_days || [1]).map(Number).includes(Number(el.value)); });
          form.elements.recurrence_end_at.value = localDateTimeValue(n.recurrence_end_at);
          form.querySelectorAll('[name="recurrence_day"]').forEach(el => { el.checked = (n.recurrence_type === 'weekly' ? (n.recurrence_days || []) : []).map(Number).includes(Number(el.value)); });
          updateRecurrenceFields(root);
          form.elements.is_active.checked = !!n.is_active;
          root.querySelector('#bsNotifFormHeading').textContent = 'Ubah notifikasi';
          form.scrollIntoView({behavior:'smooth',block:'start'});
        } else if (toggle) {
          await call('admin_toggle', {id:toggle.dataset.toggle, is_active:toggle.dataset.active !== '1'});
          await refreshAdmin(root);
          setAdminMessage(root, 'Status notifikasi diperbarui.');
        } else if (del) {
          if (!w.confirm('Hapus notifikasi ini dari kotak masuk penerima beserta log pengirimannya?')) return;
          await call('admin_delete', {id:del.dataset.delete});
          await refreshAdmin(root);
          setAdminMessage(root, 'Notifikasi dihapus.');
        }
      } catch (error) { setAdminMessage(root, error.message || String(error), true); }
    });
    await refreshAdmin(root);
  }

  let pendingActionHandled = false;
  async function processPendingAction() {
    if(pendingActionHandled) return;
    const url=new URL(w.location.href);
    const action=url.searchParams.get('bs-action');
    if(!action) return;
    const session=await w.BeeSmartDB.getCurrentSession().catch(()=>null);
    if(!session||!session.profile) return;
    const role=String(session.profile.role||'').toLowerCase();
    let opened=false;
    if(action==='habit'&&role.includes('siswa')){
      if(typeof w.s7OpenRoleModule_==='function') opened=!!w.s7OpenRoleModule_('viewSiswa','habit');
      if(!opened&&typeof w.switchSiswaTab==='function'){w.switchSiswaTab('habit');opened=true;}
    }else if(action==='validasi'&&(role.includes('orang')||role.includes('ortu')||role.includes('tua'))){
      if(typeof w.s7OpenRoleModule_==='function') opened=!!w.s7OpenRoleModule_('viewOrangTua','validasi');
      if(!opened&&typeof w.switchOrtuTab==='function'){w.switchOrtuTab('validasi');opened=true;}
    }
    if(opened){
      pendingActionHandled=true;
      url.searchParams.delete('bs-action');
      w.history.replaceState(w.history.state,'',url.pathname+url.search+url.hash);
    }
  }
  let pendingNotificationId = '';
  let pendingNotificationBusy = false;
  let pendingNotificationAttempts = 0;
  async function processPendingNotification() {
    if (!pendingNotificationId || pendingNotificationBusy) return;
    pendingNotificationBusy = true;
    let retryDelay = 0;
    try {
      const session = await w.BeeSmartDB.getCurrentSession().catch(() => null);
      if (!session || !session.profile) {
        pendingNotificationAttempts++;
        retryDelay = pendingNotificationAttempts < 60 ? 500 : 0;
        if (!retryDelay) console.warn('[BeeSmart Notifications] Push menunggu login; ID tetap disimpan di alamat halaman.');
        return;
      }
      const item = await openInboxItem(pendingNotificationId, true);
      if (!item) throw new Error('Detail pesan dari notifikasi belum berhasil dibuka.');
      const url = new URL(w.location.href);
      url.searchParams.delete('bs-notification');
      w.history.replaceState(w.history.state, '', url.pathname + url.search + url.hash);
      pendingNotificationId = '';
      pendingNotificationAttempts = 0;
    } catch (error) {
      pendingNotificationAttempts++;
      console.warn('[BeeSmart Notifications] Pembukaan push belum berhasil:', error);
      if (pendingNotificationAttempts < 6) retryDelay = 1000;
      else toast('Notifikasi belum berhasil dibuka. Pesannya tetap belum dibaca; ketuk notifikasi lagi atau buka dari lonceng.', 'error');
    } finally {
      pendingNotificationBusy = false;
      if (pendingNotificationId && retryDelay) setTimeout(processPendingNotification, retryDelay);
    }
  }

  function init() {
    installAuthLifecycleHooks();
    const bell = d.getElementById('btnNotifications');
    if (bell && !bell.dataset.bsNotifBound) {
      bell.dataset.bsNotifBound = '1';
      bell.addEventListener('click', async event => {
        event.preventDefault();
        try { await openInbox(); }
        catch (error) { toast(error.message || String(error), 'error'); }
      });
    }
    refreshUnreadCount();
    setTimeout(() => processPendingAction().catch(error => console.warn('[BeeSmart Notifications] Tujuan pengingat tidak terbuka:',error)), 1200);
    w.addEventListener('focus', () => processPendingAction().catch(() => {}));
    w.addEventListener('pageshow', () => processPendingAction().catch(() => {}));
    autoSetupDevice();
    if (w.addEventListener) w.addEventListener('appinstalled', () => setTimeout(() => { armPermissionPromptOnNextInteraction(); autoSetupDevice(); }, 500));
    if (w.addEventListener) {
      w.addEventListener('pageshow', () => refreshUnreadCount().catch(() => {}));
      w.addEventListener('focus', () => refreshUnreadCount().catch(() => {}));
      d.addEventListener('visibilitychange', () => { if (!d.hidden) refreshUnreadCount().catch(() => {}); });
      w.addEventListener('storage', event => { if (!event.key || event.key === 'ehs_user_session') refreshUnreadCount().catch(() => {}); });
    }
    if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', event => {
      const data = event.data || {};
      if (data.type === 'BEESMART_NOTIFICATION_OPEN' && data.notificationId) {
        openInboxItem(String(data.notificationId), true).catch(error => toast(error.message || String(error), 'error'));
      } else if (data.type === 'BEESMART_NOTIFICATION_REFRESH') refreshUnreadCount();
    });
    pendingNotificationId = new URLSearchParams(w.location.search).get('bs-notification') || '';
    if (pendingNotificationId) {
      setTimeout(processPendingNotification, 300);
      w.addEventListener('focus', processPendingNotification);
      w.addEventListener('pageshow', processPendingNotification);
    }
  }

  w.BeeSmartNotifications = Object.freeze({
    init, renderAdmin, enable, disable, status,
    openInbox, refreshUnreadCount, detachCurrentDevice, requestDeviceLocation
  });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})(window, document);
