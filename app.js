(() => {
  const $ = (s) => document.querySelector(s);
  const nav = $("#nav"), burger = $("#burger"), menu = $("#menu");
  const walk = $("#walkVideo"), idle = $("#idleVideo"), stage = document.querySelector(".hero-stage");
  const cue = $("#scrollCue"), payoff = $("#payoff"), track = $("#heroTrack");
  let raf = 0, menuOpen = false, lastProgress = -1;

  burger.addEventListener("click", () => {
    menuOpen = !menuOpen;
    burger.classList.toggle("active", menuOpen);
    menu.classList.toggle("open", menuOpen);
    menu.setAttribute("aria-hidden", String(!menuOpen));
    document.body.style.overflow = menuOpen ? "hidden" : "";
  });
  menu.querySelectorAll("a").forEach(a => a.addEventListener("click", () => {
    menuOpen = false; burger.classList.remove("active"); menu.classList.remove("open");
    menu.setAttribute("aria-hidden","true"); document.body.style.overflow = "";
  }));

  // Scroll keeps the supplied walk-in clip and its original scene intact.
  function updateScene() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const rect = track.getBoundingClientRect();
      const totalWalk = window.innerHeight * 1.2;
      const passed = Math.max(0, Math.min(totalWalk, -rect.top));
      const p = passed / totalWalk;
      if (walk.readyState >= 2 && Math.abs(p-lastProgress) > .001) {
        const duration = Number.isFinite(walk.duration) ? walk.duration : 4.24;
        try { walk.currentTime = Math.min(duration - .03, p * duration); } catch(e) {}
        walk.style.opacity = p > 0.001 ? "1" : "0";
        lastProgress = p;
      }
      const atChair = p >= .995 && rect.bottom > window.innerHeight;
      stage.classList.toggle("at-chair", atChair);
      if (atChair) { idle.play().catch(()=>{}); }
      else { idle.pause(); if (p < .98) { try { idle.currentTime = 0; } catch(e){} } }
      cue.style.opacity = p < .06 ? String(1-p/.06) : "0";
      nav.classList.toggle("light", document.querySelector(".paper-sheet").getBoundingClientRect().top < 40);
      const mobile = matchMedia("(max-width:767px)").matches;
      if (mobile) {
        const anchor = 50 - 12*p;
        walk.style.objectPosition = `${anchor}% center`;
        idle.style.objectPosition = `${anchor}% center`;
      }
    });
  }
  walk.addEventListener("loadedmetadata", updateScene);
  window.addEventListener("scroll", updateScene, {passive:true});
  window.addEventListener("resize", updateScene);
  updateScene();

  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add("visible"); observer.unobserve(entry.target); }
  }), {threshold:.18});
  document.querySelectorAll(".reveal").forEach(el => observer.observe(el));

  // يتذكر حجز العميل على نفس الجهاز لمدة 24 ساعة.
  function showMyBooking() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem("loma_booking")); } catch (e) {}
    if (!saved?.token || Date.now() - saved.at > 86400000 || $("#myBooking")) $("#myBooking")?.remove();
    if (!saved?.token || Date.now() - saved.at > 86400000) return;
    const link = document.createElement("a");
    link.id = "myBooking"; link.className = "btn brass-btn"; link.textContent = "تابع دورك";
    link.href = "track.html?token=" + encodeURIComponent(saved.token);
    link.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:20;box-shadow:0 8px 24px #0006";
    document.body.append(link);
  }
  showMyBooking();
  window.addEventListener("pageshow", showMyBooking);

  // Optional Supabase booking integration. No booking is claimed successful without a configured backend.
  const form = $("#bookingForm"), msg = $("#formMessage");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const cfg = window.LOMA_CONFIG || {};
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !window.supabase) {
      msg.textContent = "الحجز الإلكتروني غير متاح حاليًا. اتصل بالصالون: 01043054566";
      return;
    }
    const client = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    const data = new FormData(form);
    const serviceMap = window.LOMA_SERVICE_IDS || {};
    const serviceId = serviceMap[data.get("service")];
    if (!serviceId) { msg.textContent = "الحجز لهذه الخدمة غير متاح حاليًا. اتصل بالصالون: 01043054566"; return; }
    const phone = String(data.get("phone")).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[\s-]/g, "");
    if (!/^01[0125]\d{8}$/.test(phone)) { msg.textContent = "اكتب رقم موبايل مصري صحيح من 11 رقم."; return; }
    const button = form.querySelector("button[type=submit]");
    if (button.disabled) return;
    button.disabled = true; msg.textContent = "جاري تسجيل الحجز...";
    const {data:result,error} = await client.rpc("create_booking", {
      p_customer_name: String(data.get("name")).trim(),
      p_customer_phone: phone,
      p_service_id: serviceId
    });
    button.disabled = false;
    if (error) { msg.textContent = "تعذر تسجيل الحجز: " + error.message; return; }
    const booking = Array.isArray(result) ? result[0] : result;
    const token = booking?.tracking_token || booking?.p_tracking_token || booking?.token;
    const number = booking?.queue_number ?? booking?.turn_number ?? "تم إنشاؤه";
    if (token) {
      try { localStorage.setItem("loma_booking", JSON.stringify({ token, at: Date.now() })); } catch (e) {}
      showMyBooking();
      msg.innerHTML = `تم تسجيل الحجز بنجاح. رقم دورك: <strong>${String(number)}</strong><br><a class="track-link" href="track.html?token=${encodeURIComponent(token)}">افتح صفحة متابعة حجزك</a>`;
    } else {
      msg.textContent = "تم إرسال طلب الحجز، لكن قاعدة البيانات لم تُرجع رمز متابعة. راجع نتيجة دالة create_booking قبل إتاحة الحجز للجمهور.";
    }
    form.reset();
  });
})();
