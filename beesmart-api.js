
/* BeeSmart API layer — tahap RPC habit/streak.
 * Mempertahankan API lama dan mengarahkan RPC ke skema public.
 */
(function (global) {
  "use strict";

  function db() {
    if (!global.BeeSmartDB) {
      throw new Error("Modul koneksi BeeSmart belum dimuat.");
    }
    return global.BeeSmartDB.getClient();
  }

  function isoDate(value) {
    if (!value) {
      return new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Jakarta"
      });
    }

    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return value;
    }

    const d = new Date(value);

    if (Number.isNaN(d.getTime())) {
      throw new Error("Tanggal habit tidak valid.");
    }

    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(d);
  }

  async function saveDailyHabits(payload) {
    if (
      !payload ||
      !payload.habits ||
      typeof payload.habits !== "object"
    ) {
      throw new Error("Data isian habit belum lengkap.");
    }

    // RPC berada di skema public, bukan beesmart.
    const { data, error } = await db()
      .schema("public")
      .rpc("save_daily_habits", {
        p_tanggal: isoDate(payload.tanggal),
        p_habits: payload.habits,
        p_reasons: payload.reasons || {}
      });

    if (error) {
      throw new Error(
        error.message || "Habit gagal disimpan."
      );
    }

    if (!data || data.status !== "success") {
      throw new Error(
        (data && data.message) ||
        "Habit gagal disimpan."
      );
    }

    return data;
  }

  async function getStudentDashboardBase(nisn) {
    const [period, habits] = await Promise.all([
      global.BeeSmartDB.getActivePeriod(),
      global.BeeSmartDB.getHabitConfig()
    ]);

    if (!period) {
      throw new Error("Belum ada periode pemantauan aktif.");
    }

    const entries =
      await global.BeeSmartDB.getStudentEntries(
        nisn,
        period.period_id
      );

    return { period, habits, entries };
  }

  global.BeeSmartAPI = Object.freeze({
    saveDailyHabits,
    getStudentDashboardBase
  });

})(window);
