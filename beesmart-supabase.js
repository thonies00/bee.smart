/*
 * BeeSmart — Supabase client bootstrap (frontend only)
 * IMPORTANT:
 * - Replace SUPABASE_URL and SUPABASE_ANON_KEY with the project's public values.
 * - NEVER put service_role/secret keys in this file.
 * - This file is a foundation module; legacy page calls are migrated in subsequent modules.
 */
(function (global) {
  "use strict";

  const CONFIG = Object.freeze({
    SUPABASE_URL: "https://wijuktbztiujpyqqtrqr.supabase.co",
    SUPABASE_ANON_KEY: "sb_publishable_QeNa8nPpmtpY3SkBFuMqpg_0mla1imo",
    SCHEMA: "beesmart",
    TIME_ZONE: "Asia/Jakarta"
  });

  let client = null;

  function getClient() {
    if (client) return client;
    if (!global.supabase || typeof global.supabase.createClient !== "function") {
      throw new Error("Pustaka Supabase belum dimuat. Periksa koneksi internet dan urutan script.");
    }
    if (!CONFIG.SUPABASE_ANON_KEY || CONFIG.SUPABASE_ANON_KEY === "ISI_PUBLISHABLE_KEY_ANDA") {
      throw new Error("Kunci publik Supabase belum dipasang pada file konfigurasi BeeSmart.");
    }
    client = global.supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      db: { schema: CONFIG.SCHEMA },
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      },
      global: { headers: { "x-client-info": "beesmart-web/1.0" } }
    });
    return client;
  }

  function cleanUsername(value) {
    return String(value || "").trim().toLowerCase();
  }

  /*
   * Account provisioning convention from the BeeSmart migration plan:
   * siswa.<username>@login.beesmart.app
   * ortu.<username>@login.beesmart.app
   * wali.<username>@login.beesmart.app
   *
   * Login tries each role-specific alias because the legacy login form has
   * only username/password and no role selector. A valid account must already
   * have been provisioned in Supabase Auth.
   */
  function candidateEmails(username) {
    const u = cleanUsername(username);
    if (!u) return [];
    return [
      "siswa." + u + "@login.beesmart.app",
      "ortu." + u + "@login.beesmart.app",
      "wali." + u + "@login.beesmart.app"
    ];
  }

  async function resolveProfile(authUser) {
    const sb = getClient();
    const { data, error } = await sb
      .from("profiles")
      .select("id,auth_user_id,auth_user_id_ortu,username,nama,role,nisn,username_ortu,status_siswa,tanggal_mulai_pantau")
      .or("auth_user_id.eq." + authUser.id + ",auth_user_id_ortu.eq." + authUser.id)
      .limit(2);

    if (error) throw error;
    const rows = data || [];
    if (!rows.length) {
      throw new Error("Akun berhasil masuk, tetapi profil BeeSmart belum terhubung. Hubungi wali kelas/admin.");
    }
    if (rows.length > 1) {
      throw new Error("Akun terhubung ke lebih dari satu profil. Hubungi administrator untuk pemeriksaan.");
    }

    const row = rows[0];
    const role = row.auth_user_id_ortu === authUser.id ? "OrangTua" : row.role;
    if (role === "Siswa" && row.status_siswa && row.status_siswa !== "Aktif") {
      throw new Error("Akun siswa tidak aktif. Silakan hubungi wali kelas.");
    }
    return {
      id: row.id,
      authUserId: authUser.id,
      username: role === "OrangTua" ? row.username_ortu : row.username,
      nama: row.nama,
      role: role,
      nisn: row.nisn,
      statusSiswa: row.status_siswa || "Aktif",
      tanggalMulaiPantau: row.tanggal_mulai_pantau
    };
  }

  async function signIn(username, password) {
    const sb = getClient();
    const u = cleanUsername(username);
    if (!u || !String(password || "")) {
      throw new Error("Username dan kata sandi wajib diisi.");
    }

    let lastError = null;
    for (const email of candidateEmails(u)) {
      const result = await sb.auth.signInWithPassword({ email, password: String(password) });
      if (!result.error && result.data && result.data.user) {
        try {
          const profile = await resolveProfile(result.data.user);
          return { user: result.data.user, profile };
        } catch (err) {
          await sb.auth.signOut();
          throw err;
        }
      }
      lastError = result.error;
    }
    throw new Error("Username atau kata sandi tidak sesuai, atau akun belum dipindahkan ke BeeSmart baru.");
  }

  async function signOut() {
    const { error } = await getClient().auth.signOut();
    if (error) throw error;
  }

  async function getCurrentSession() {
    const sb = getClient();
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    if (!data.session) return null;
    const profile = await resolveProfile(data.session.user);
    return { session: data.session, profile };
  }

  async function getActivePeriod() {
    const { data, error } = await getClient()
      .from("monitoring_periods")
      .select("*")
      .ilike("status", "AKTIF")
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async function getHabitConfig() {
    const { data, error } = await getClient()
      .from("habit_config")
      .select("*")
      .eq("is_active", true)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function getStreakStatus(nisn, periodId) {
    const { data, error } = await getClient().from("streak_status")
      .select("streak_count,level,notif,last_update")
      .eq("nisn", nisn).eq("period_id", periodId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function getStudentEntries(nisn, periodId, fromDate, toDate) {
    if (!nisn || !periodId) throw new Error("Identitas siswa/periode tidak lengkap.");
    let query = getClient().from("habit_entries")
      .select("id,nisn,tanggal,habit_id,jawaban,skor,alasan,timestamp,period_id")
      .eq("nisn", nisn).eq("period_id", periodId)
      .order("tanggal", { ascending: true });
    if (fromDate) query = query.gte("tanggal", fromDate);
    if (toDate) query = query.lte("tanggal", toDate);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  global.BeeSmartDB = Object.freeze({
    config: CONFIG,
    getClient,
    signIn,
    signOut,
    getCurrentSession,
    getActivePeriod,
    getHabitConfig,
    getStreakStatus,
    getStudentEntries
  });
})(window);
