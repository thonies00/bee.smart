/* BeeSmart v56 — Web Push/PWA notification client.
 * This module is intentionally isolated from the v54 reader and v55 Realtime layer.
 */
(function (w, d) {
  'use strict';

  const CONFIG = Object.freeze({
    FUNCTION_URL: 'https://wijuktbztiujpyqqtrqr.supabase.co/functions/v1/beesmart-notifications',
    VAPID_PUBLIC_KEY: 'BNKkaHejRgAk6vNdAG13OzrLERq_2qKjbW1Ymx12ntHu9sMj7Egd5ZEM2SLm4vBCodW4Z7VUlgoeAdDP0L2Zrh0',
    APP_URL: './'
  });

  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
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
    const server = await call('subscription_status');
    const sub = pushSupported() ? await getSubscription().catch(() => null) : null;
    return {supported:pushSupported(), permission:('Notification' in w ? Notification.permission : 'unsupported'), subscribed:!!sub && !!server.active, devices:server.devices || 0};
  }
  async function enable() {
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
    await call('subscribe', {subscription:sub.toJSON(), userAgent:navigator.userAgent.slice(0,500)});
    return true;
  }
  async function disable() {
    if (!pushSupported()) return true;
    const sub = await getSubscription().catch(() => null);
    if (sub) {
      await call('unsubscribe', {endpoint:sub.endpoint});
      await sub.unsubscribe();
    } else {
      await call('unsubscribe_all');
    }
    return true;
  }

  function closePreferences() { d.getElementById('bsNotificationPreferenceOverlay')?.remove(); }
  async function openPreferences() {
    const session = await w.BeeSmartDB.getCurrentSession();
    if (!session || !session.profile) { toast('Silakan login terlebih dahulu.', 'error'); return; }
    const role = String(session.profile.role || '').toLowerCase();
    if (role.includes('wali') || role.includes('guru')) {
      toast('Pengaturan notifikasi untuk akun Wali Kelas belum diaktifkan.', 'info');
      return;
    }
    closePreferences();
    const overlay = d.createElement('div');
    overlay.id = 'bsNotificationPreferenceOverlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10080;background:rgba(4,20,14,.62);display:grid;place-items:center;padding:18px;';
    overlay.innerHTML = `
      <section role="dialog" aria-modal="true" aria-labelledby="bsNotifPrefTitle" style="width:min(440px,100%);background:var(--bs-panel,#fff);color:var(--bs-text,#173d2d);border:1px solid rgba(16,120,78,.18);border-radius:22px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,.25)">
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><h2 id="bsNotifPrefTitle" style="font-weight:900;font-size:18px">Notifikasi BeeSmart</h2><button type="button" data-close style="font-size:22px;line-height:1;padding:4px 8px">×</button></div>
        <p style="font-size:13px;line-height:1.65;margin:10px 0 14px;opacity:.78">Izinkan BeeSmart mengirim pengumuman dan pengingat meskipun aplikasi sedang tidak dibuka. Izin dapat dicabut kapan saja melalui perangkat.</p>
        <div id="bsNotifPrefState" aria-live="polite" style="padding:12px;border-radius:13px;background:rgba(16,130,82,.08);font-size:12px;margin-bottom:14px">Memeriksa status perangkat…</div>
        <div style="display:flex;flex-wrap:wrap;gap:9px"><button type="button" data-enable style="flex:1;background:#087f5b;color:#fff;padding:12px 14px;border-radius:12px;font-weight:800">Izinkan Notifikasi</button><button type="button" data-disable style="padding:12px 14px;border-radius:12px;background:#eef3f0;font-weight:800">Matikan</button></div>
      </section>`;
    overlay.addEventListener('click', async event => {
      if (event.target === overlay || event.target.closest('[data-close]')) { closePreferences(); return; }
      const state = overlay.querySelector('#bsNotifPrefState');
      const enableBtn = event.target.closest('[data-enable]');
      const disableBtn = event.target.closest('[data-disable]');
      if (!enableBtn && !disableBtn) return;
      const buttons = overlay.querySelectorAll('button'); buttons.forEach(button => button.disabled = true);
      try {
        if (enableBtn) { await enable(); state.textContent = 'Notifikasi telah diizinkan pada perangkat ini.'; }
        else { await disable(); state.textContent = 'Notifikasi BeeSmart telah dimatikan pada perangkat ini.'; }
      } catch (error) { state.textContent = error.message || String(error); }
      finally { buttons.forEach(button => button.disabled = false); }
    });
    d.body.appendChild(overlay);
    try {
      const s = await status();
      const state = overlay.querySelector('#bsNotifPrefState');
      if (!s.supported) state.textContent = 'Perangkat/browser ini belum mendukung Web Push atau halaman tidak dibuka melalui HTTPS.';
      else if (s.permission === 'denied') state.textContent = 'Izin browser saat ini diblokir. Aktifkan dari pengaturan situs/perangkat terlebih dahulu.';
      else if (s.subscribed) state.textContent = 'Notifikasi aktif pada perangkat ini. Jumlah perangkat terdaftar: ' + s.devices + '.';
      else state.textContent = 'Notifikasi belum aktif pada perangkat ini. Pilih “Izinkan Notifikasi” untuk mendaftar.';
    } catch (error) { overlay.querySelector('#bsNotifPrefState').textContent = error.message || String(error); }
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
    targetFieldsChanged(root);
  }
  async function refreshAdmin(root) {
    const list = root.querySelector('#bsNotifAdminList');
    if (list) list.innerHTML = '<p style="padding:12px">Memuat daftar notifikasi…</p>';
    try {
      const result = await call('admin_list');
      const cls = root.querySelector('[name="class_id"]');
      const profile = root.querySelector('[name="student_profile_id"]');
      if (cls) cls.innerHTML = '<option value="">Pilih kelas</option>' + (result.classes || []).map(x => `<option value="${esc(x.id)}">${esc(x.name || x.code)}</option>`).join('');
      if (profile) profile.innerHTML = '<option value="">Pilih siswa</option>' + (result.students || []).map(x => `<option value="${esc(x.id)}">${esc(x.nama)}</option>`).join('');
      if (list) {
        if (!result.notifications || !result.notifications.length) list.innerHTML = '<div style="padding:16px;border:1px dashed #b9d8c6;border-radius:14px;color:#668071">Belum ada notifikasi.</div>';
        else list.innerHTML = `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:680px;font-size:12px"><thead><tr><th style="text-align:left;padding:10px">Notifikasi</th><th style="text-align:left;padding:10px">Penerima</th><th style="text-align:left;padding:10px">Jadwal</th><th style="text-align:left;padding:10px">Status</th><th style="text-align:right;padding:10px">Aksi</th></tr></thead><tbody>${result.notifications.map(n => `<tr style="border-top:1px solid #e1eee6"><td style="padding:10px"><strong>${esc(n.title)}</strong><div style="opacity:.7;margin-top:3px">${esc(n.category)} · ${esc(n.body)}</div></td><td style="padding:10px">${esc(n.target_label || n.recipient_scope)}</td><td style="padding:10px">${esc(fmtDate(n.scheduled_at))}</td><td style="padding:10px">${esc(n.status)}${n.is_active ? ' · Aktif' : ' · Nonaktif'}</td><td style="padding:10px;text-align:right;white-space:nowrap"><button type="button" data-edit="${esc(n.id)}" style="padding:6px 9px;border-radius:8px;background:#e8f5ec;margin:2px">Edit</button><button type="button" data-toggle="${esc(n.id)}" data-active="${n.is_active ? '1':'0'}" style="padding:6px 9px;border-radius:8px;background:#edf2ef;margin:2px">${n.is_active ? 'Jeda':'Aktifkan'}</button><button type="button" data-delete="${esc(n.id)}" style="padding:6px 9px;border-radius:8px;background:#fff0f1;color:#b4233d;margin:2px">Hapus</button></td></tr>`).join('')}</tbody></table></div>`;
      }
      root.__notifications = result.notifications || [];
    } catch (error) {
      if (list) list.innerHTML = `<p style="padding:12px;color:#be123c">${esc(error.message || error)}</p>`;
      setAdminMessage(root, error.message || String(error), true);
    }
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
              <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Penerima<select name="recipient_scope" required style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="both">Siswa dan Orang Tua</option><option value="students">Siswa</option><option value="parents">Orang Tua</option></select></label>
              <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Jangkauan<select id="bsNotifTargetType" name="target_type" required style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="all">Semua</option><option value="class">Kelas tertentu</option><option value="individual">Satu siswa dan/atau orang tuanya</option></select></label>
            </div>
            <label id="bsNotifClassWrap" style="display:none;gap:5px;font-size:12px;font-weight:800">Pilih kelas<select name="class_id" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="">Memuat…</option></select></label>
            <label id="bsNotifPersonWrap" style="display:none;gap:5px;font-size:12px;font-weight:800">Pilih siswa<select name="student_profile_id" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><option value="">Memuat…</option></select></label>
            <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Judul<input name="title" required maxlength="100" placeholder="Contoh: Pengingat pengisian Habit" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"></label>
            <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Isi pesan<textarea name="body" required maxlength="500" rows="3" placeholder="Tuliskan isi pengumuman…" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d;resize:vertical"></textarea></label>
            <label style="display:grid;gap:5px;font-size:12px;font-weight:800">Jadwal pengiriman (WIB)<input name="scheduled_at" type="datetime-local" style="padding:11px;border:1px solid #cde3d5;border-radius:10px;background:white;color:#173d2d"><small style="font-weight:500;opacity:.7">Kosongkan untuk diproses segera setelah notifikasi diaktifkan.</small></label>
            <label style="display:flex;align-items:center;gap:9px;font-size:12px;font-weight:800"><input type="checkbox" name="is_active" checked style="width:18px;height:18px">Aktifkan notifikasi</label>
            <div style="display:flex;flex-wrap:wrap;gap:8px"><button type="submit" style="background:#087f5b;color:#fff;padding:11px 16px;border-radius:11px;font-weight:900">Simpan notifikasi</button><button type="button" data-reset style="background:#edf2ef;padding:11px 15px;border-radius:11px;font-weight:800">Bersihkan</button><button type="button" data-admin-enable style="background:#e9f2ff;color:#245a93;padding:11px 15px;border-radius:11px;font-weight:800">Aktifkan perangkat Admin</button><button type="button" data-admin-disable style="background:#edf2ef;padding:11px 15px;border-radius:11px;font-weight:800">Matikan perangkat Admin</button><button type="button" data-test style="background:#e9f2ff;color:#245a93;padding:11px 15px;border-radius:11px;font-weight:800">Kirim uji ke perangkat Admin</button><button type="button" data-refresh style="background:#edf2ef;padding:11px 15px;border-radius:11px;font-weight:800">Muat ulang</button></div>
            <p id="bsNotifAdminMessage" aria-live="polite" style="font-size:12px;min-height:18px"></p>
          </form>
        </section>
        <section style="padding:16px;border:1px solid rgba(16,120,78,.16);border-radius:18px;background:rgba(255,255,255,.72)"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:10px"><h3 style="font-weight:900">Daftar notifikasi</h3><span style="font-size:10px;opacity:.65">Riwayat dan status</span></div><div id="bsNotifAdminList">Memuat…</div></section>
      </div>`;
    const root = mount.querySelector('#bsNotifAdmin');
    root.querySelector('#bsNotifTargetType').addEventListener('change', () => targetFieldsChanged(root));
    root.querySelector('[data-reset]').addEventListener('click', () => resetForm(root));
    root.querySelector('[data-refresh]').addEventListener('click', () => refreshAdmin(root));
    root.querySelector('[data-admin-enable]').addEventListener('click', async () => {
      setAdminMessage(root, 'Meminta izin notifikasi perangkat Admin…');
      try { await enable(); setAdminMessage(root, 'Perangkat Admin berhasil didaftarkan untuk menerima notifikasi uji.'); }
      catch (error) { setAdminMessage(root, error.message || String(error), true); }
    });
    root.querySelector('[data-admin-disable]').addEventListener('click', async () => {
      setAdminMessage(root, 'Mematikan notifikasi perangkat Admin…');
      try { await disable(); setAdminMessage(root, 'Notifikasi perangkat Admin dimatikan.'); }
      catch (error) { setAdminMessage(root, error.message || String(error), true); }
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
      raw.scheduled_at = raw.scheduled_at ? new Date(raw.scheduled_at).toISOString() : null;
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
          form.elements.recipient_scope.value = n.recipient_scope;
          form.elements.target_type.value = n.target_type;
          targetFieldsChanged(root);
          form.elements.class_id.value = n.class_id || '';
          form.elements.student_profile_id.value = n.student_profile_id || '';
          form.elements.title.value = n.title;
          form.elements.body.value = n.body;
          form.elements.scheduled_at.value = localDateTimeValue(n.scheduled_at);
          form.elements.is_active.checked = !!n.is_active;
          root.querySelector('#bsNotifFormHeading').textContent = 'Ubah notifikasi';
          form.scrollIntoView({behavior:'smooth',block:'start'});
        } else if (toggle) {
          await call('admin_toggle', {id:toggle.dataset.toggle, is_active:toggle.dataset.active !== '1'});
          await refreshAdmin(root);
          setAdminMessage(root, 'Status notifikasi diperbarui.');
        } else if (del) {
          if (!w.confirm('Hapus notifikasi ini beserta log pengirimannya?')) return;
          await call('admin_delete', {id:del.dataset.delete});
          await refreshAdmin(root);
          setAdminMessage(root, 'Notifikasi dihapus.');
        }
      } catch (error) { setAdminMessage(root, error.message || String(error), true); }
    });
    await refreshAdmin(root);
  }

  function init() {
    const bell = d.getElementById('btnNotifications');
    if (bell && !bell.dataset.bsNotifBound) {
      bell.dataset.bsNotifBound = '1';
      bell.addEventListener('click', async event => {
        event.preventDefault();
        try {
          const session = await w.BeeSmartDB.getCurrentSession();
          if (session && String(session.profile.role || '').toLowerCase().includes('admin')) {
            if (typeof w.openAdminModule === 'function') w.openAdminModule('notifications');
          } else await openPreferences();
        } catch (error) { toast(error.message || String(error), 'error'); }
      });
    }
  }

  w.BeeSmartNotifications = Object.freeze({
    init, renderAdmin, enable, disable, status,
    openPreferences
  });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', init, {once:true});
  else init();
})(window, document);
