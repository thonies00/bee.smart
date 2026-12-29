/* BeeSmart Tahap 25 — jembatan autentikasi untuk UI Apps Script asli.
 * Sesi otoritatif disimpan oleh Supabase Auth. Cache legacy hanya menyimpan profil UI,
 * tidak menyimpan access token/password dan tidak boleh dipakai sebagai otorisasi server.
 */
(function (w) {
  'use strict';
  const LEGACY_KEY = 'ehs_user_session';
  function legacyUser(profile) {
    const parent = !!profile.isParent || /orang|ortu|tua/i.test(String(profile.role || ''));
    return {
      username: profile.username || '',
      nama: parent ? ('Bpk/Ibu ' + (profile.namaSiswa || profile.nama || '')) : (profile.nama || ''),
      role: parent ? 'Orang Tua' : String(profile.role || ''),
      nisn: profile.nisn || '',
      namaSiswa: profile.namaSiswa || profile.nama || '',
      children: Array.isArray(profile.children) ? profile.children : [],
      activeChildNisn: profile.activeChildNisn || profile.nisn || '',
      parentAccountId: profile.parentAccountId || null,
      authUserId: profile.authUserId || '',
      authProvider: 'supabase'
    };
  }
  function saveLegacyProfile(profile) {
    const user = legacyUser(profile);
    try { w.localStorage.setItem(LEGACY_KEY, JSON.stringify(user)); }
    catch (e) { throw new Error('Browser tidak dapat menyimpan status sesi. Izinkan penyimpanan situs lalu coba lagi.'); }
    return user;
  }
  async function login(username, password) {
    if (!w.BeeSmartDB) throw new Error('Modul Supabase belum siap. Muat beesmart-supabase.js terlebih dahulu.');
    const result = await w.BeeSmartDB.signIn(username, password);
    return { status: 'success', user: saveLegacyProfile(result.profile), profile: result.profile };
  }
  async function restore() {
    if (!w.BeeSmartDB) throw new Error('Modul Supabase belum siap.');
    const current = await w.BeeSmartDB.getCurrentSession();
    if (!current) { return null; } // Koordinator boot yang memutuskan kapan profil tampilan dibersihkan.
    return saveLegacyProfile(current.profile);
  }
  async function logout() {
    try { if (w.BeeSmartDB) await w.BeeSmartDB.signOut(); }
    finally { w.localStorage.removeItem(LEGACY_KEY); }
  }
  w.BeeSmartAuth = Object.freeze({ login: login, restore: restore, logout: logout });

  // Shim ini hanya memberi error eksplisit pada endpoint lama yang belum dimigrasikan.
  // Ia tidak berpura-pura menjalankan fungsi Apps Script.
  if (!w.google) w.google = {};
  if (!w.google.script) w.google.script = {};
  if (!w.google.script.run) {
    const makeProxy = function (handlers) {
      return new Proxy({}, {
        get: function (_target, prop) {
          if (prop === 'withSuccessHandler') return function (fn) { return makeProxy({ success: fn, failure: handlers.failure }); };
          if (prop === 'withFailureHandler') return function (fn) { return makeProxy({ success: handlers.success, failure: fn }); };
          if (prop === 'then') return undefined;
          return function () {
            const err = new Error('Fitur "' + String(prop) + '" belum dimigrasikan ke Supabase.');
            if (typeof handlers.failure === 'function') handlers.failure(err);
            else console.warn(err.message);
          };
        }
      });
    };
    w.google.script.run = makeProxy({ success: null, failure: null });
  }
})(window);
