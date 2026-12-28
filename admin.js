(() => {
 const $=s=>document.querySelector(s), cfg=window.LOMA_CONFIG||{};
 let db=null;
 if(cfg.SUPABASE_URL&&cfg.SUPABASE_ANON_KEY&&window.supabase) db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
 const msg=t=>$("#adminMsg").textContent=t;
 async function refresh(){
  const {data,error}=await db.rpc("admin_get_queue");
  if(error){msg(error.message);return}
  $("#queue").innerHTML="";
  (data||[]).forEach(b=>{const el=document.createElement("div");el.className="queue-item";el.textContent=`دور ${b.queue_number} · ${b.customer_name} · ${b.service_name} · ${({waiting:"في الانتظار",called:"تم استدعاؤه",in_service:"قيد الخدمة"})[b.booking_status]||b.booking_status}`;$("#queue").append(el)});
 }
 let timer=null;
 // لا تظهر اللوحة إلا لو قاعدة البيانات قبلت الحساب كمدير.
 async function enter(){
  const {error}=await db.rpc("admin_get_queue");
  if(error){await db.auth.signOut();$("#loginMsg").textContent="تعذر دخول لوحة الإدارة: "+error.message;return}
  $("#loginCard").hidden=true;$("#dashboard").hidden=false;await refresh();
  clearInterval(timer);timer=setInterval(refresh,30000);
 }
 $("#loginForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!db){$("#loginMsg").textContent="أضف إعدادات Supabase في config.js أولًا.";return}
  const f=new FormData(e.target),{error}=await db.auth.signInWithPassword({email:f.get("email"),password:f.get("password")});
  $("#loginMsg").textContent=error?error.message:"";
  if(!error) await enter();
 });
 if(db) db.auth.getSession().then(({data})=>{if(data.session) enter()});
 $("#callNext").onclick=async()=>{const {error}=await db.rpc("admin_call_next");msg(error?error.message:"تم تنفيذ الاستدعاء.");await refresh()};
 $("#start").onclick=async()=>{const {data,error}=await db.rpc("admin_start_current");msg(error?error.message:(data?"بدأت الخدمة.":"لا يوجد عميل مستدعى، أو هناك خدمة جارية."));await refresh()};
 $("#finish").onclick=async()=>{const {error}=await db.rpc("admin_finish_current");msg(error?error.message:"تم إنهاء الخدمة.");await refresh()};
 const setOpen=async open=>{const {error}=await db.rpc("admin_set_salon_open",{p_is_open:open});msg(error?error.message:(open?"تم فتح الحجوزات":"تم غلق الحجوزات"))};
 $("#openSalon").onclick=()=>setOpen(true);
 $("#closeSalon").onclick=()=>setOpen(false);
 $("#logout").onclick=async()=>{await db.auth.signOut();location.reload()};
})();