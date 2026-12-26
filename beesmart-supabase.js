/* BeeSmart Tahap 25 — Supabase client + pemetaan profil Auth.
 * Browser hanya menggunakan publishable/anon key. Jangan pernah menaruh service_role di sini.
 */
(function (w) {
  'use strict';
  const CONFIG = Object.freeze({
    SUPABASE_URL: 'https://wijuktbztiujpyqqtrqr.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_QeNa8nPpmtpY3SkBFuMqpg_0mla1imo',
    SCHEMA: 'beesmart',
    TIME_ZONE: 'Asia/Jakarta'
  });
  let client = null;
  function getClient() {
    if (client) return client;
    if (!w.supabase || typeof w.supabase.createClient !== 'function') {
      throw new Error('Pustaka Supabase belum dimuat. Periksa koneksi internet dan urutan script.');
    }
    if (!CONFIG.SUPABASE_ANON_KEY || /ISI[_ -]?KUNCI|GANTI[_ -]?DENGAN/i.test(CONFIG.SUPABASE_ANON_KEY)) {
      throw new Error('Kunci publik Supabase belum dikonfigurasi.');
    }
    client = w.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      db: { schema: CONFIG.SCHEMA },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce'
      },
      global: { headers: { 'x-client-info': 'beesmart-web/1.0-stage46-migration' } }
    });
    return client;
  }
  function cleanUsername(value) { return String(value == null ? '' : value).trim().toLowerCase(); }
  function profileSelect() {
    return 'id,auth_user_id,auth_user_id_ortu,username,username_ortu,nama,role,nisn,status_siswa,tanggal_mulai_pantau,gender';
  }
  async function findProfileByColumn(column, userId) {
    const sb = getClient();
    const result = await sb.from('profiles').select(profileSelect()).eq(column, userId).limit(2);
    if (result.error) throw result.error;
    const rows = result.data || [];
    if (rows.length > 1) throw new Error('Satu akun terhubung ke lebih dari satu profil BeeSmart. Hubungi administrator.');
    return rows[0] || null;
  }
  async function resolveProfile(authUser) {
    if (!authUser || !authUser.id) throw new Error('Identitas akun Supabase tidak ditemukan.');
    // Pisahkan lookup siswa/wali kelas dan orang tua agar relasi akun tidak tertukar.
    const ownProfile = await findProfileByColumn('auth_user_id', authUser.id);
    let familyAccount = null, familyChildren = [];
    if (!ownProfile) {
      const sb = getClient();
      const accountResult = await sb.from('parent_accounts').select('id,auth_user_id,username,is_active')
        .eq('auth_user_id', authUser.id).eq('is_active', true).maybeSingle();
      if (accountResult.error) throw accountResult.error;
      familyAccount = accountResult.data || null;
      if (familyAccount) {
        const childrenResult = await sb.schema('public').rpc('parent_get_my_children');
        if (childrenResult.error) throw childrenResult.error;
        familyChildren = Array.isArray(childrenResult.data) ? childrenResult.data : [];
        if (!familyChildren.length) throw new Error('Akun keluarga belum memiliki anak yang terhubung dan aktif. Hubungi administrator.');
      }
    }
    // Pemetaan lama tetap menjadi fallback agar akun orang tua yang belum
    // masuk ke tabel keluarga tetap dapat login.
    const parentProfile = (!ownProfile && !familyAccount) ? await findProfileByColumn('auth_user_id_ortu', authUser.id) : null;
    const row = ownProfile || parentProfile;
    if (!row && !familyAccount) throw new Error('Akun berhasil diautentikasi, tetapi belum terhubung ke profil BeeSmart. Periksa pemetaan akun pada tabel profiles atau parent_accounts.');
    const isFamilyParent = !!familyAccount;
    const isParent = !ownProfile && (!!parentProfile || isFamilyParent);
    const role = isParent ? 'Orang Tua' : String(row.role || '').trim();
    const roleKey = role.toLowerCase();
    if (!roleKey) throw new Error('Role profil belum diisi. Hubungi administrator.');
    if (roleKey.includes('siswa') && row.status_siswa && String(row.status_siswa).toLowerCase() !== 'aktif') {
      throw new Error('Akun siswa tidak aktif. Silakan hubungi wali kelas.');
    }
    const firstChild = familyChildren[0] || null;
    return {
      id: isFamilyParent ? familyAccount.id : row.id,
      authUserId: authUser.id,
      username: isFamilyParent ? (familyAccount.username || '') : (isParent ? (row.username_ortu || '') : (row.username || '')),
      nama: isFamilyParent ? ('Keluarga ' + (familyAccount.username || '')) : String(row.nama || '').trim(),
      namaSiswa: isFamilyParent ? String(firstChild && firstChild.nama || 'Pilih anak') : String(row.nama || '').trim(),
      role: role,
      nisn: isFamilyParent ? String(firstChild && firstChild.nisn || '') : (row.nisn || ''),
      children: isFamilyParent ? familyChildren.map(x => ({profileId:x.student_profile_id,nisn:x.nisn,nama:x.nama,kelas:x.kelas||''})) : (isParent ? [{nisn:row.nisn||'',nama:row.nama||'',kelas:''}] : []),
      activeChildNisn: isFamilyParent ? String(firstChild && firstChild.nisn || '') : (isParent ? (row.nisn || '') : ''),
      parentAccountId: isFamilyParent ? familyAccount.id : null,
      statusSiswa: isFamilyParent ? 'Aktif' : (row.status_siswa || 'Aktif'),
      gender: isFamilyParent ? '' : String(row.gender || '').toUpperCase(),
      tanggalMulaiPantau: isFamilyParent ? null : (row.tanggal_mulai_pantau || null),
      isParent: !!isParent
    };
  }
  function candidateEmails(username) {
    const raw = String(username == null ? '' : username).trim();
    const u = cleanUsername(raw);
    if (!u) return [];
    // Form menerima username/NISN dan juga email Auth bila admin menggunakannya.
    if (u.includes('@')) return [u];
    return Array.from(new Set([
      'siswa.' + u + '@login.beesmart.app',
      'ortu.' + u + '@login.beesmart.app',
      'wali.' + u + '@login.beesmart.app',
      'admin.' + u + '@login.beesmart.app'
    ]));
  }
  async function signIn(username, password) {
    const sb = getClient();
    const u = cleanUsername(username);
    if (!u || password == null || String(password) === '') throw new Error('Username dan kata sandi wajib diisi.');
    let lastError = null;
    const candidates = candidateEmails(u);
    if (!candidates.length) throw new Error('Masukkan username, NISN, atau email akun.');
    for (const email of candidates) {
      const result = await sb.auth.signInWithPassword({ email: email, password: String(password) });
      if (result.error || !result.data || !result.data.user) { lastError = result.error; continue; }
      try {
        const profile = await resolveProfile(result.data.user);
        return { user: result.data.user, session: result.data.session, profile: profile };
      } catch (err) {
        await sb.auth.signOut();
        throw err;
      }
    }
    // Pesan tidak membocorkan apakah akun terdaftar, tetapi memberi petunjuk aman.
    if (lastError && /fetch|network|timeout|load failed/i.test(String(lastError.message || lastError))) {
      // Diagnostik aman: jangan pernah mencatat username, password, access token, atau key.
      try { console.error('[BeeSmart Auth] Koneksi Supabase gagal', { name: lastError.name || 'Error', message: String(lastError.message || lastError), status: lastError.status || null, code: lastError.code || null, project: CONFIG.SUPABASE_URL }); } catch (_) {}
      throw new Error('Tidak dapat menghubungi layanan login Supabase. Periksa koneksi internet, pemuatan script, dan konfigurasi jaringan.');
    }
    throw new Error('Login gagal. Pastikan username/NISN sesuai dengan akun yang dipindahkan ke Supabase dan kata sandi benar. Jika tetap gagal, periksa pemetaan Auth pada TAHAP37_DIAGNOSTIK_AKUN_AUTH.sql.');
  }
  async function getCurrentSession() {
    const sb = getClient();
    const result = await sb.auth.getSession();
    if (result.error) throw result.error;
    if (!result.data || !result.data.session) return null;
    const profile = await resolveProfile(result.data.session.user);
    return { session: result.data.session, profile: profile };
  }
  async function signOut() {
    const result = await getClient().auth.signOut();
    if (result.error) throw result.error;
    return true;
  }
  w.BeeSmartDB = Object.freeze({ config: CONFIG, getClient: getClient, signIn: signIn, signOut: signOut, getCurrentSession: getCurrentSession, resolveProfile: resolveProfile });
})(window);
