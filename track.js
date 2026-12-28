(() => {
  const $ = s => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem("loma_booking")); } catch (e) {}
  const token = params.get("token") || saved?.token;
  const root = $("#trackContent");
  const cfg = window.LOMA_CONFIG || {};
  let db = null, currentBooking = null, busy = false;
  if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase)
    db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  const esc = v => String(v ?? "—").replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const statusText = s => ({
    waiting:"في الانتظار", pending:"في الانتظار", confirmed:"تم تأكيد الحجز",
    called:"حان دورك", in_service:"جاري تقديم الخدمة", completed:"اكتملت الخدمة",
    cancelled:"تم إلغاء الحجز", skipped:"تم تخطي الدور"
  }[s] || s || "غير معروف");

  function render(b) {
    const status = b.booking_status ?? b.status ?? "unknown";
    const num = b.queue_number ?? b.turn_number ?? "—";
    const waiting = b.people_ahead ?? b.waiting_before ?? b.people_before ?? b.waiting_count ?? "—";
    const date = b.queue_date ?? b.booking_date ?? b.created_at ?? "—";
    root.innerHTML = `
      <div class="track-number">${esc(num)}</div>
      <span class="track-status">${esc(statusText(status))}</span>
      <div class="track-meta">
        <div><span>الخدمة</span><strong>${esc(b.service_name ?? b.service ?? "—")}</strong></div>
        <div><span>الأشخاص قبلك</span><strong>${esc(waiting)}</strong></div>
        <div><span>التاريخ</span><strong>${esc(date)}</strong></div>
      </div>
      ${status === "waiting" ? `<div class="track-cancel-wrap">
        <button class="btn cancel-btn" id="cancelBookingBtn" type="button">إلغاء الحجز</button>
        <p class="track-cancel-note">يمكنك إلغاء الحجز قبل استدعاء دورك.</p>
      </div>` : ""}
      <p class="track-feedback" id="trackFeedback" role="status" aria-live="polite"></p>`;
    const btn = $("#cancelBookingBtn");
    if (btn) btn.addEventListener("click", cancelBooking);
  }

  async function load(silent) {
    if (!token) { root.innerHTML = '<p class="error">رابط المتابعة غير مكتمل. افتح الرابط الذي حصلت عليه بعد الحجز.</p>'; return; }
    if (!db) { root.innerHTML = '<p class="error">إعدادات الاتصال بقاعدة البيانات غير موجودة في config.js.</p>'; return; }
    const refreshBtn = $("#refreshBtn");
    if (refreshBtn) refreshBtn.disabled = true;
    if (silent !== true) root.innerHTML = "<p>جاري تحديث حالة الحجز...</p>";
    const {data,error} = await db.rpc("get_booking_status", {p_tracking_token:token});
    if (refreshBtn) refreshBtn.disabled = false;
    if (error && silent === true) return;
    if (error) { root.innerHTML = `<p class="error">تعذر جلب الحجز: ${esc(error.message)}</p>`; return; }
    const b = Array.isArray(data) ? data[0] : data;
    if (!b) { root.innerHTML = '<p class="error">لم يتم العثور على حجز بهذا الرابط.</p>'; return; }
    currentBooking = b;
    // الحجز المنتهي أو الملغي لا يظهر له زر المتابعة بعد ذلك.
    if (["completed","cancelled","skipped"].includes(b.booking_status) && saved?.token === token) {
      try { localStorage.removeItem("loma_booking"); } catch (e) {}
    }
    render(b);
  }

  async function cancelBooking() {
    if (busy || !currentBooking) return;
    if ((currentBooking.booking_status ?? currentBooking.status) !== "waiting") return;
    if (!window.confirm("هل أنت متأكد أنك تريد إلغاء الحجز؟ لا يمكن التراجع عن هذا الإجراء.")) return;
    busy = true;
    const btn = $("#cancelBookingBtn"), feedback = $("#trackFeedback");
    if (btn) { btn.disabled = true; btn.textContent = "جاري إلغاء الحجز..."; }
    if (feedback) feedback.textContent = "";
    const {data,error} = await db.rpc("cancel_booking", {p_tracking_token:token});
    busy = false;
    if (error) {
      if (feedback) feedback.textContent = `تعذر إلغاء الحجز: ${error.message}`;
      if (btn) { btn.disabled = false; btn.textContent = "إلغاء الحجز"; }
      return;
    }
    await load();
    const msg = $("#trackFeedback");
    if (msg) msg.textContent = data === true ? "تم إلغاء حجزك بنجاح." : "لم يتم الإلغاء؛ ربما تم استدعاء دورك بالفعل.";
  }

  $("#refreshBtn").addEventListener("click", load);
  load();
  setInterval(() => { if (!busy) load(true); }, 30000);
})();