const STORAGE_KEY = "munjez_smart_planner_v1";

const SUBJECT_COLORS = [
  "#4f6ef7", // Calm Blue
  "#10b981", // Mint Green
  "#8b5cf6", // Soft Violet
  "#f59e0b", // Warm Amber
  "#ec4899", // Soft Rose
  "#06b6d4", // Cyan
  "#f97316", // Peach Orange
];

const QUOTES = [
  "خطوة صغيرة كل يوم بتصنع فرق كبير.",
  "الاستمرارية أهم من المثالية — كمل ولو بـ 20 دقيقة.",
  "كل محاضرة متراكمة بتخلصها بتفتحلك باب جديد.",
  "ابدأ بـ 5 دقايق بس، والباقي هييجي لوحده.",
  "تنظيم وقتك هو نص المذاكرة.",
  "ما تقارنش نفسك بحد، قارن نفسك بإمبارح."
];

function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function defaultState() {
  const phyId = uid();
  const arbId = uid();
  const engId = uid();
  return {
    theme: "light",
    lowEnergyMode: false,
    geminiApiKey: "",
    streak: { count: 1, lastActiveDate: todayISO(), restUsedThisWeek: false },
    exams: [
      { id: uid(), name: "الامتحانات النهائية", date: todayISO(45) }
    ],
    subjects: [
      {
        id: phyId,
        name: "فيزياء",
        color: "#4f6ef7",
        lockedByBacklog: true,
        syllabus: [
          { id: uid(), title: "المحاضرة 1: التيار الكهربي", status: "done" },
          { id: uid(), title: "المحاضرة 2: قانون أوم", status: "backlog" },
          { id: uid(), title: "المحاضرة 3: التوالي والتوازي", status: "released" },
          { id: uid(), title: "المحاضرة 4: كيرشوف", status: "not_released" },
        ],
        backlogLectures: [
          { id: uid(), title: "محاضرة 2: قانون أوم", totalMins: 180, doneMins: 60 }
        ],
      },
      {
        id: arbId,
        name: "عربي",
        color: "#8b5cf6",
        lockedByBacklog: true,
        syllabus: [
          { id: uid(), title: "النحو: الوحدة الأولى", status: "done" },
          { id: uid(), title: "الأدب: مدرسة الإحياء", status: "backlog" },
        ],
        backlogLectures: [
          { id: uid(), title: "الأدب: مدرسة الإحياء", totalMins: 120, doneMins: 0 }
        ],
      },
      {
        id: engId,
        name: "إنجليزي",
        color: "#10b981",
        lockedByBacklog: false,
        syllabus: [
          { id: uid(), title: "Unit 1: Grammar & Vocab", status: "done" },
          { id: uid(), title: "Unit 2: Reading", status: "released" },
        ],
        backlogLectures: [],
      },
    ],
    todayBlocks: [
      {
        id: uid(),
        title: "مذاكرة Unit 2 + حل تدريبات",
        subjectId: engId,
        period: "morning",
        plannedMins: 60,
        type: "new",
        date: todayISO(),
        done: false,
      },
      {
        id: uid(),
        title: "تلخيص درس النحو الجديد",
        subjectId: arbId,
        period: "afternoon",
        plannedMins: 45,
        type: "new",
        date: todayISO(),
        done: false,
      },
    ],
    lastOpenDate: todayISO(),
    studyTodos: [
      { id: uid(), text: "حل 15 مسألة على قانون أوم", subjectId: phyId, mins: 45, done: false }
    ],
    quickTodos: [
      { id: uid(), text: "تنظيم المكتب وشحن السماعة", done: false }
    ],
    reviews: [
      { id: uid(), title: "مراجعة: الوحدة الأولى نحو", subjectId: arbId, dueDate: todayISO(), done: false }
    ],
    history: [],
  };
}

let state = loadState();
let selectedSubjectColor = SUBJECT_COLORS[0];
let activeSubjectDetailId = null;
let pendingCompletion = null;
let activeTimelineDay = "today";

runDailyRollover();

// Timer runtime (not persisted across reload)
let timer = {
  blockId: null,
  title: "",
  subjectId: null,
  plannedSecs: 0,
  elapsedSecs: 0,
  running: false,
  intervalId: null,
  overtimeBeeped: false,
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function runDailyRollover() {
  const today = todayISO();
  // Ensure all blocks have a date
  state.todayBlocks.forEach((b) => {
    if (!b.date) b.date = today;
  });

  // Remove completed blocks from previous days (already saved in state.history)
  state.todayBlocks = state.todayBlocks.filter((b) => !(b.date < today && b.done));

  // Flexible streak check (1 rest day allowed per week)
  if (state.streak?.lastActiveDate) {
    const diff = Math.floor((new Date(today) - new Date(state.streak.lastActiveDate)) / 86400000);
    if (diff === 2 && !state.streak.restUsedThisWeek) {
      state.streak.restUsedThisWeek = true;
    } else if (diff >= 2) {
      state.streak.count = 0;
      state.streak.restUsedThisWeek = false;
    }
  }

  state.lastOpenDate = today;
  saveState();
}

// Gentle Web Audio chime when planned time ends
function playGentleChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.8);
  } catch {
    // Ignore if audio context blocked
  }
}

function getSubject(id) {
  return state.subjects.find((s) => s.id === id) || { name: "عام", color: "#4f6ef7" };
}

function formatMMSS(totalSecs) {
  const abs = Math.abs(totalSecs);
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const DAY_NAMES_AR = {
  "6": "السبت",
  "0": "الأحد",
  "1": "الإثنين",
  "2": "الثلاثاء",
  "3": "الأربعاء",
  "4": "الخميس",
  "5": "الجمعة",
};

function daysUntilRelease(releaseDay) {
  if (releaseDay === "" || releaseDay === undefined || releaseDay === null) return null;
  const target = parseInt(releaseDay, 10);
  if (Number.isNaN(target)) return null;
  const todayDay = new Date().getDay();
  return (target - todayDay + 7) % 7;
}

function formatDurationAr(mins) {
  if (mins < 60) return `${mins} د`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} س ${m} د` : `${h} ساعة`;
}

// ---------- RENDERING ----------
function renderAll() {
  document.documentElement.setAttribute("data-theme", state.theme);
  document.getElementById("themeToggleBtn").textContent = state.theme === "dark" ? "☀️" : "🌙";
  document.getElementById("lowEnergyBtn").classList.toggle("active", state.lowEnergyMode);
  document.getElementById("lowEnergyBanner").classList.toggle("hidden", !state.lowEnergyMode);

  renderExamCountdown();
  renderStreak();
  renderSubjectSelects();
  renderTimerUI();
  renderTodayBlocks();
  renderReviews();
  renderTodos();
  renderSubjectsGrid();
  renderInsights();
}

function renderExamCountdown() {
  const el = document.getElementById("examCountdownText");
  if (!state.exams.length) {
    el.textContent = "أضف موعد الامتحان";
    return;
  }
  const sorted = [...state.exams].sort((a, b) => a.date.localeCompare(b.date));
  const next = sorted[0];
  const diffDays = Math.ceil((new Date(next.date) - new Date(todayISO())) / 86400000);
  if (diffDays > 0) {
    el.textContent = `باقي ${diffDays} يوم على ${next.name}`;
  } else if (diffDays === 0) {
    el.textContent = `النهارده: ${next.name} 💪`;
  } else {
    el.textContent = `انتهى: ${next.name}`;
  }

  const list = document.getElementById("examsList");
  list.innerHTML = sorted
    .map((ex) => {
      const d = Math.ceil((new Date(ex.date) - new Date(todayISO())) / 86400000);
      return `<div class="todo-item">
        <span><strong>${ex.name}</strong> — ${ex.date} (${d >= 0 ? `باقي ${d} يوم` : "مضى"})</span>
        <button class="btn btn-ghost btn-sm" onclick="deleteExam('${ex.id}')">حذف</button>
      </div>`;
    })
    .join("");
}

function renderStreak() {
  document.getElementById("streakCount").textContent = state.streak.count;
}

function renderSubjectSelects() {
  const options = state.subjects
    .map((s) => `<option value="${s.id}">${s.name}</option>`)
    .join("");
  document.getElementById("studyTodoSubject").innerHTML = options;
  document.getElementById("blockSubjectSelect").innerHTML = options;
}

function renderTimerUI() {
  const card = document.getElementById("timerCard");
  const badge = document.getElementById("timerSubjectBadge");
  const titleEl = document.getElementById("timerTaskTitle");
  const statusEl = document.getElementById("timerStatusBadge");
  const digitsEl = document.getElementById("timerDigits");
  const subEl = document.getElementById("timerSubText");
  const fillEl = document.getElementById("timerProgressFill");
  const startBtn = document.getElementById("timerStartPauseBtn");
  const completeBtn = document.getElementById("timerCompleteBtn");
  const resetBtn = document.getElementById("timerResetBtn");

  if (!timer.blockId) {
    card.style.borderTopColor = "var(--primary)";
    card.classList.remove("overtime");
    badge.textContent = "اختر مهمة للبدء";
    badge.style.background = "var(--primary-soft)";
    badge.style.color = "var(--primary)";
    titleEl.textContent = "اضغط ▶ على أي بلوك أو مهمة لبدء التركيز";
    statusEl.textContent = "في الانتظار";
    statusEl.classList.remove("overtime");
    digitsEl.textContent = "00:00";
    digitsEl.classList.remove("overtime");
    subEl.textContent = "الوقت المحدد: 0 دقيقة";
    fillEl.style.width = "0%";
    fillEl.classList.remove("overtime");
    startBtn.disabled = true;
    completeBtn.disabled = true;
    resetBtn.disabled = true;
    return;
  }

  const subj = getSubject(timer.subjectId);
  const remaining = timer.plannedSecs - timer.elapsedSecs;
  const isOvertime = remaining < 0;

  card.style.borderTopColor = isOvertime ? "var(--warning)" : subj.color;
  card.classList.toggle("overtime", isOvertime);
  badge.textContent = subj.name;
  badge.style.background = `${subj.color}22`;
  badge.style.color = subj.color;
  titleEl.textContent = timer.title;

  if (isOvertime) {
    statusEl.textContent = "وقت إضافي (Overtime)";
    statusEl.classList.add("overtime");
    digitsEl.textContent = `+${formatMMSS(Math.abs(remaining))}`;
    digitsEl.classList.add("overtime");
    fillEl.style.width = "100%";
    fillEl.classList.add("overtime");
    subEl.textContent = `عديت الوقت المحدد (${Math.round(timer.plannedSecs / 60)} د) — الإجمالي الفعلي: ${Math.floor(timer.elapsedSecs / 60)} د`;
  } else {
    statusEl.textContent = timer.running ? "جاري التركيز..." : "متوقف مؤقتاً";
    statusEl.classList.remove("overtime");
    digitsEl.textContent = formatMMSS(remaining);
    digitsEl.classList.remove("overtime");
    const pct = timer.plannedSecs > 0 ? Math.min(100, (timer.elapsedSecs / timer.plannedSecs) * 100) : 0;
    fillEl.style.width = `${pct}%`;
    fillEl.style.background = subj.color;
    fillEl.classList.remove("overtime");
    subEl.textContent = `الوقت المحدد: ${Math.round(timer.plannedSecs / 60)} دقيقة`;
  }

  startBtn.disabled = false;
  startBtn.textContent = timer.running ? "⏸ إيقاف مؤقت" : "▶ ابدأ";
  completeBtn.disabled = false;
  resetBtn.disabled = false;
}

function renderTodayBlocks() {
  const list = document.getElementById("todayBlocksList");
  const periodLabel = { morning: "🌅 الصبح", afternoon: "☀️ الظهر", evening: "🌙 بالليل" };
  const targetDate = activeTimelineDay === "tomorrow" ? todayISO(1) : todayISO(0);

  // Rollover banner for unfinished blocks from past days
  const pastUnfinished = state.todayBlocks.filter((b) => (b.date || todayISO()) < todayISO() && !b.done);
  const rolloverBanner = document.getElementById("rolloverBanner");
  if (pastUnfinished.length && activeTimelineDay === "today") {
    rolloverBanner.classList.remove("hidden");
    document.getElementById("rolloverText").textContent =
      `📌 عندك ${pastUnfinished.length} مهمة مخلصتش من أيام فاتت — تحب تعمل فيها إيه؟`;
  } else {
    rolloverBanner.classList.add("hidden");
  }

  // Urgency banner for subjects with upcoming new lecture release + backlog
  const urgencyEl = document.getElementById("urgencyBanner");
  const urgentAlerts = state.subjects
    .map((s) => {
      const days = daysUntilRelease(s.releaseDay);
      const remMins = s.backlogLectures.reduce((a, l) => a + Math.max(0, l.totalMins - l.doneMins), 0);
      if (days === null || remMins <= 0 || days > 2) return null;
      const dayName = DAY_NAMES_AR[String(s.releaseDay)];
      if (days === 0) {
        return `🔔 النهارده (${dayName}) ميعاد نزول محاضرة ${s.name} الجديدة! صفّي ${formatDurationAr(remMins)} قديم عشان تفتحلك.`;
      }
      const when = days === 1 ? "بكرة" : `بعد يومين (${dayName})`;
      return `⏳ الحق خلّص ${formatDurationAr(remMins)} متراكم في ${s.name} — المحاضرة الجديدة هتنزل ${when}!`;
    })
    .filter(Boolean);

  if (urgentAlerts.length && activeTimelineDay === "today") {
    urgencyEl.innerHTML = urgentAlerts.map((txt) => `<div>${txt}</div>`).join("");
    urgencyEl.classList.remove("hidden");
  } else {
    urgencyEl.classList.add("hidden");
  }

  let blocks = state.todayBlocks.filter((b) => (b.date || todayISO()) === targetDate);
  if (state.lowEnergyMode && activeTimelineDay === "today") {
    const firstPending = blocks.find((b) => !b.done);
    blocks = firstPending ? [firstPending] : blocks.slice(0, 1);
  }

  if (!blocks.length) {
    list.innerHTML = `<div class="empty-state">${
      activeTimelineDay === "tomorrow"
        ? "لسه مفيش مهام متخططة لبكرة. أضف بلوك واختر (بكرة)!"
        : "مفيش بلوكات لسه النهارده. أضف بلوك أو اسحب مهمة من القائمة الجانبية!"
    }</div>`;
    return;
  }

  list.innerHTML = blocks
    .map((b) => {
      const subj = getSubject(b.subjectId);
      return `<div class="block-item ${b.done ? "done" : ""}" style="border-right-color:${subj.color}">
        <div class="block-info">
          <div class="block-meta">
            <span class="tag-chip" style="background:${subj.color}22;color:${subj.color}">${subj.name}</span>
            <span>${periodLabel[b.period] || ""}</span>
            <span>⏱️ ${formatDurationAr(b.plannedMins)}</span>
            ${b.type === "backlog" ? `<span class="tag-chip tag-backlog">تصفية تراكم</span>` : ""}
          </div>
          <div class="block-title">${b.title}</div>
        </div>
        <div class="block-actions">
          ${
            !b.done
              ? `<button class="btn btn-primary btn-sm" onclick="startBlockInTimer('${b.id}')">▶ ابدأ</button>
                 <button class="btn btn-soft btn-sm" onclick="completeBlockDirectly('${b.id}')">✓</button>`
              : `<span class="tag-chip" style="background:var(--success-soft);color:var(--success)">تم</span>`
          }
          <button class="btn btn-ghost btn-sm" onclick="deleteBlock('${b.id}')">✕</button>
        </div>
      </div>`;
    })
    .join("");
}

function renderReviews() {
  const due = state.reviews.filter((r) => !r.done && r.dueDate <= todayISO());
  document.getElementById("dueReviewsCount").textContent = due.length;
  const el = document.getElementById("dueReviewsList");
  if (!due.length) {
    el.innerHTML = `<div class="empty-state">مفيش مراجعات مستحقة النهارده 🎉</div>`;
    return;
  }
  el.innerHTML = due
    .map((r) => {
      const subj = getSubject(r.subjectId);
      return `<div class="review-item" style="border-right-color:${subj.color}">
        <div>
          <span class="tag-chip" style="background:${subj.color}22;color:${subj.color}">${subj.name}</span>
          <div style="font-weight:700;font-size:0.88rem;margin-top:2px">${r.title}</div>
        </div>
        <button class="btn btn-success btn-sm" onclick="markReviewDone('${r.id}')">✓ راجعتها</button>
      </div>`;
    })
    .join("");
}

function renderTodos() {
  document.getElementById("studyTodoCount").textContent = state.studyTodos.filter((t) => !t.done).length;
  document.getElementById("quickTodoCount").textContent = state.quickTodos.filter((t) => !t.done).length;

  const studyEl = document.getElementById("studyTodoList");
  studyEl.innerHTML = state.studyTodos.length
    ? state.studyTodos
        .map((t) => {
          const subj = getSubject(t.subjectId);
          return `<div class="todo-item ${t.done ? "done" : ""}" style="border-right-color:${subj.color}">
            <div class="todo-left">
              <input type="checkbox" ${t.done ? "checked" : ""} onchange="toggleStudyTodo('${t.id}')" />
              <div>
                <span class="todo-text">${t.text}</span>
                <div style="font-size:0.74rem;color:var(--text-muted)">${subj.name} • ${t.mins} د</div>
              </div>
            </div>
            <div style="display:flex;gap:4px">
              ${!t.done ? `<button class="btn btn-soft btn-sm" title="حولها لبلوك في جدول اليوم" onclick="promoteStudyTodo('${t.id}')">🗓️</button>` : ""}
              <button class="btn btn-ghost btn-sm" onclick="deleteStudyTodo('${t.id}')">✕</button>
            </div>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">أضف مهام المذاكرة السريعة هنا</div>`;

  const quickEl = document.getElementById("quickTodoList");
  quickEl.innerHTML = state.quickTodos.length
    ? state.quickTodos
        .map(
          (t) => `<div class="todo-item ${t.done ? "done" : ""}">
            <div class="todo-left">
              <input type="checkbox" ${t.done ? "checked" : ""} onchange="toggleQuickTodo('${t.id}')" />
              <span class="todo-text">${t.text}</span>
            </div>
            <button class="btn btn-ghost btn-sm" onclick="deleteQuickTodo('${t.id}')">✕</button>
          </div>`
        )
        .join("")
    : `<div class="empty-state">أي فكرة أو مشوار تكتبه وقت المذاكرة هيظهر هنا</div>`;
}

function renderSubjectsGrid() {
  const grid = document.getElementById("subjectsGrid");
  grid.innerHTML = state.subjects
    .map((s) => {
      const total = s.syllabus.length;
      const done = s.syllabus.filter((l) => l.status === "done").length;
      const released = s.syllabus.filter((l) => l.status !== "not_released").length;
      const behind = Math.max(0, released - done);
      const pct = total ? Math.round((done / total) * 100) : 0;
      const remBacklogMins = s.backlogLectures.reduce((acc, l) => acc + Math.max(0, l.totalMins - l.doneMins), 0);
      const relDays = daysUntilRelease(s.releaseDay);
      let releaseText = "";
      if (relDays !== null) {
        const dName = DAY_NAMES_AR[String(s.releaseDay)];
        releaseText =
          relDays === 0
            ? `🔔 الجديد نزل النهارده (${dName})`
            : `📅 الجديد بينزل ${dName} (باقي ${relDays} يوم)`;
      }

      return `<div class="card subject-card" style="border-top-color:${s.color}" onclick="openSubjectDetail('${s.id}')">
        <div class="subject-card-head">
          <h3 style="color:${s.color}">${s.name}</h3>
          ${s.lockedByBacklog && remBacklogMins > 0 ? `<span class="tag-chip tag-backlog">🔒 الجديد مقفول</span>` : ""}
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%;background:${s.color}"></div>
        </div>
        <div class="subject-card-stats">
          <span>🗺️ المنهج: ${done} من ${total} درس (${pct}%)</span>
          <span>⏳ التراكمات: ${s.backlogLectures.length} محاضرة (${formatDurationAr(remBacklogMins)})</span>
          ${releaseText ? `<span style="color:${relDays <= 2 && remBacklogMins > 0 ? "var(--warning)" : "var(--text-muted)"};font-weight:700">${releaseText}</span>` : ""}
        </div>
        <div class="pace-badge">
          ${behind === 0 ? "✅ مواكب للمدرس 100%" : `📌 متأخر عن المدرس بـ ${behind} درس`}
        </div>
      </div>`;
    })
    .join("");
}

function renderInsights() {
  const actualMins = state.history.reduce((a, h) => a + h.actualMins, 0);
  const plannedMins = state.history.reduce((a, h) => a + h.plannedMins, 0);
  const remBacklogMins = state.subjects.reduce(
    (a, s) => a + s.backlogLectures.reduce((b, l) => b + Math.max(0, l.totalMins - l.doneMins), 0),
    0
  );

  document.getElementById("statActualHours").textContent = formatDurationAr(actualMins);
  document.getElementById("statPlannedHours").textContent = formatDurationAr(plannedMins);
  document.getElementById("statCompletedCount").textContent = state.history.length;
  document.getElementById("statBacklogRemaining").textContent = formatDurationAr(remBacklogMins);

  const histEl = document.getElementById("sessionHistoryList");
  if (state.history.length) {
    const grouped = {};
    state.history.slice(-25).reverse().forEach((h) => {
      const d = h.date || todayISO();
      if (!grouped[d]) grouped[d] = [];
      grouped[d].push(h);
    });
    histEl.innerHTML = Object.entries(grouped)
      .map(([date, items]) => {
        const label = date === todayISO() ? `النهارده (${date})` : date === todayISO(-1) ? `أمس (${date})` : date;
        const rows = items
          .map((h) => {
            const subj = getSubject(h.subjectId);
            const diff = h.actualMins - h.plannedMins;
            const diffText = diff > 0 ? `+${diff} د زيادة` : diff < 0 ? `وفرت ${Math.abs(diff)} د` : "في الميعاد بالظبط";
            return `<div class="history-item">
              <div>
                <span class="tag-chip" style="background:${subj.color}22;color:${subj.color}">${subj.name}</span>
                <strong style="margin-right:6px">${h.title}</strong>
              </div>
              <span>مخطط: ${h.plannedMins} د | فعلي: <strong>${h.actualMins} د</strong> (${diffText})</span>
            </div>`;
          })
          .join("");
        return `<div class="history-day-label">📅 ${label}</div>${rows}`;
      })
      .join("");
  } else {
    histEl.innerHTML = `<div class="empty-state">لسه مفيش جلسات مكتملة.</div>`;
  }

  const subjStatsEl = document.getElementById("subjectStatsList");
  subjStatsEl.innerHTML = state.subjects
    .map((s) => {
      const mins = state.history.filter((h) => h.subjectId === s.id).reduce((a, h) => a + h.actualMins, 0);
      return `<div class="history-item">
        <span style="color:${s.color};font-weight:700">${s.name}</span>
        <strong>${formatDurationAr(mins)}</strong>
      </div>`;
    })
    .join("");
}

// ---------- ACTIONS ----------
window.startBlockInTimer = function (blockId) {
  const b = state.todayBlocks.find((x) => x.id === blockId);
  if (!b) return;
  if (timer.intervalId) clearInterval(timer.intervalId);
  timer = {
    blockId: b.id,
    title: b.title,
    subjectId: b.subjectId,
    plannedSecs: b.plannedMins * 60,
    elapsedSecs: 0,
    running: true,
    intervalId: null,
    overtimeBeeped: false,
  };
  startTimerInterval();
  renderTimerUI();
};

function startTimerInterval() {
  if (timer.intervalId) clearInterval(timer.intervalId);
  timer.intervalId = setInterval(() => {
    if (!timer.running) return;
    timer.elapsedSecs += 1;
    if (timer.elapsedSecs >= timer.plannedSecs && !timer.overtimeBeeped) {
      timer.overtimeBeeped = true;
      playGentleChime();
    }
    renderTimerUI();
  }, 1000);
}

window.completeBlockDirectly = function (blockId) {
  const b = state.todayBlocks.find((x) => x.id === blockId);
  if (!b) return;
  finishTaskFlow(b.id, b.plannedMins);
};

function finishTaskFlow(blockId, actualMins) {
  const b = state.todayBlocks.find((x) => x.id === blockId);
  if (!b) return;

  b.done = true;
  if (timer.blockId === blockId) {
    clearInterval(timer.intervalId);
    timer.blockId = null;
    timer.running = false;
  }

  // Update backlog lecture progress if linked
  if (b.backlogLectureId) {
    const subj = state.subjects.find((s) => s.id === b.subjectId);
    const lec = subj?.backlogLectures.find((l) => l.id === b.backlogLectureId);
    if (lec) {
      lec.doneMins = Math.min(lec.totalMins, lec.doneMins + b.plannedMins);
      if (lec.doneMins >= lec.totalMins) {
        subj.backlogLectures = subj.backlogLectures.filter((l) => l.id !== lec.id);
      }
    }
  }

  state.history.push({
    id: uid(),
    title: b.title,
    subjectId: b.subjectId,
    plannedMins: b.plannedMins,
    actualMins: Math.max(1, actualMins),
    date: todayISO(),
  });

  // Update streak
  if (state.streak.lastActiveDate !== todayISO()) {
    state.streak.count += 1;
    state.streak.lastActiveDate = todayISO();
  }

  saveState();
  renderAll();

  // Open rating modal for Spaced Repetition
  pendingCompletion = { title: b.title, subjectId: b.subjectId };
  document.getElementById("ratingSummaryText").textContent =
    `حددت ${b.plannedMins} دقيقة — أخدت فعلياً ${Math.max(1, actualMins)} دقيقة`;
  document.getElementById("ratingModal").classList.remove("hidden");
}

window.deleteBlock = function (blockId) {
  state.todayBlocks = state.todayBlocks.filter((b) => b.id !== blockId);
  saveState();
  renderTodayBlocks();
};

window.markReviewDone = function (id) {
  const r = state.reviews.find((x) => x.id === id);
  if (r) r.done = true;
  saveState();
  renderReviews();
};

window.toggleStudyTodo = function (id) {
  const t = state.studyTodos.find((x) => x.id === id);
  if (t) t.done = !t.done;
  saveState();
  renderTodos();
};

window.promoteStudyTodo = function (id) {
  const t = state.studyTodos.find((x) => x.id === id);
  if (!t) return;
  const targetDate = activeTimelineDay === "tomorrow" ? todayISO(1) : todayISO(0);
  state.todayBlocks.push({
    id: uid(),
    title: t.text,
    subjectId: t.subjectId,
    period: "afternoon",
    plannedMins: t.mins || 45,
    type: "new",
    date: targetDate,
    done: false,
  });
  state.studyTodos = state.studyTodos.filter((x) => x.id !== id);
  saveState();
  renderAll();
};

window.deleteStudyTodo = function (id) {
  state.studyTodos = state.studyTodos.filter((x) => x.id !== id);
  saveState();
  renderTodos();
};

window.toggleQuickTodo = function (id) {
  const t = state.quickTodos.find((x) => x.id === id);
  if (t) t.done = !t.done;
  saveState();
  renderTodos();
};

window.deleteQuickTodo = function (id) {
  state.quickTodos = state.quickTodos.filter((x) => x.id !== id);
  saveState();
  renderTodos();
};

window.deleteExam = function (id) {
  state.exams = state.exams.filter((e) => e.id !== id);
  saveState();
  renderExamCountdown();
};

// Smart Context-Aware Backlog Injection
function autoInjectBacklog() {
  const targetDate = activeTimelineDay === "tomorrow" ? todayISO(1) : todayISO(0);
  const subjectsWithNewToday = new Set(
    state.todayBlocks
      .filter((b) => (b.date || todayISO()) === targetDate && b.type === "new" && !b.done)
      .map((b) => b.subjectId)
  );
  let addedCount = 0;

  state.subjects.forEach((subj) => {
    if (!subj.backlogLectures.length) return;
    const alreadyInjected = state.todayBlocks.some(
      (b) => (b.date || todayISO()) === targetDate && b.type === "backlog" && b.subjectId === subj.id && !b.done
    );
    if (alreadyInjected) return;

    const lec = subj.backlogLectures[0];
    const remMins = Math.max(15, lec.totalMins - lec.doneMins);
    const hasNewToday = subjectsWithNewToday.has(subj.id);

    // If subject has new tasks today -> pull only 1 chunk (60 mins max).
    // If subject has NO new tasks today -> pull full remaining lecture (or up to 180 mins).
    const chunkMins = hasNewToday ? Math.min(60, remMins) : Math.min(180, remMins);

    state.todayBlocks.push({
      id: uid(),
      title: `${lec.title} (${hasNewToday ? "جزء من التراكم" : "تصفية محاضرة كاملة"})`,
      subjectId: subj.id,
      period: "evening",
      plannedMins: chunkMins,
      type: "backlog",
      backlogLectureId: lec.id,
      date: targetDate,
      done: false,
    });
    addedCount++;
  });

  saveState();
  renderAll();
  const hint = document.getElementById("backlogSuggestionHint");
  hint.textContent = addedCount
    ? `⚡ تم توزيع ${addedCount} جزء/محاضرة من التراكمات حسب مواد النهارده!`
    : "كل التراكمات المتاحة متوزعة بالفعل أو مفيش تراكمات.";
}

// ---------- SUBJECT DETAIL MODAL ----------
window.openSubjectDetail = function (subjectId) {
  activeSubjectDetailId = subjectId;
  renderSubjectDetail();
  document.getElementById("subjectDetailModal").classList.remove("hidden");
};

function renderSubjectDetail() {
  const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
  if (!subj) return;

  document.getElementById("detailSubjectTitle").textContent = `📚 ${subj.name}`;
  const lockBtn = document.getElementById("toggleSubjectLockBtn");
  lockBtn.textContent = subj.lockedByBacklog ? "🔒 مقفول بالقديم (مفعّل)" : "🔓 غير مقفول";
  lockBtn.classList.toggle("active", !!subj.lockedByBacklog);
  const done = subj.syllabus.filter((l) => l.status === "done").length;
  const released = subj.syllabus.filter((l) => l.status !== "not_released").length;
  const remBacklogMins = subj.backlogLectures.reduce((a, l) => a + Math.max(0, l.totalMins - l.doneMins), 0);

  document.getElementById("detailStatsBar").innerHTML = `
    <span class="tag-chip" style="background:${subj.color}22;color:${subj.color}">المنهج: ${done}/${subj.syllabus.length}</span>
    <span class="tag-chip" style="background:var(--surface-soft)">نزل عند المدرس: ${released}</span>
    <span class="tag-chip tag-backlog">تراكم متبقي: ${formatDurationAr(remBacklogMins)}</span>
  `;

  const sylEl = document.getElementById("syllabusList");
  sylEl.innerHTML = subj.syllabus.length
    ? subj.syllabus
        .map(
          (l) => `<div class="syllabus-item">
            <span>${l.title}</span>
            <div style="display:flex;gap:6px;align-items:center">
              <select onchange="updateLessonStatus('${subj.id}','${l.id}',this.value)">
                <option value="not_released" ${l.status === "not_released" ? "selected" : ""}>⬜ لسه مانزلش</option>
                <option value="released" ${l.status === "released" ? "selected" : ""}>🔓 نزل وجاهز</option>
                <option value="backlog" ${l.status === "backlog" ? "selected" : ""}>⏳ متراكم</option>
                <option value="done" ${l.status === "done" ? "selected" : ""}>✅ خلصت</option>
              </select>
              <button class="btn btn-ghost btn-sm" onclick="deleteLesson('${subj.id}','${l.id}')">✕</button>
            </div>
          </div>`
        )
        .join("")
    : `<div class="empty-state">أضف دروس الفهرس أو استوردها من تبويب الاستيراد.</div>`;

  const lecEl = document.getElementById("backlogLecturesList");
  lecEl.innerHTML = subj.backlogLectures.length
    ? subj.backlogLectures
        .map((l) => {
          const pct = Math.round((l.doneMins / l.totalMins) * 100);
          return `<div class="lecture-item">
            <div style="flex:1">
              <strong>${l.title}</strong>
              <div style="font-size:0.78rem;color:var(--text-muted)">
                خلصت ${formatDurationAr(l.doneMins)} من ${formatDurationAr(l.totalMins)} (${pct}%)
              </div>
            </div>
            <button class="btn btn-soft btn-sm" onclick="scheduleLectureChunk('${subj.id}','${l.id}')">+ ضيف جزء لليوم</button>
            <button class="btn btn-ghost btn-sm" onclick="deleteBacklogLecture('${subj.id}','${l.id}')">✕</button>
          </div>`;
        })
        .join("")
    : `<div class="empty-state">مفيش محاضرات متراكمة في المادة دي 🎉</div>`;
}

window.updateLessonStatus = function (subjId, lessonId, status) {
  const s = state.subjects.find((x) => x.id === subjId);
  const l = s?.syllabus.find((x) => x.id === lessonId);
  if (l) l.status = status;
  saveState();
  renderSubjectsGrid();
  renderSubjectDetail();
};

window.deleteLesson = function (subjId, lessonId) {
  const s = state.subjects.find((x) => x.id === subjId);
  if (s) s.syllabus = s.syllabus.filter((x) => x.id !== lessonId);
  saveState();
  renderSubjectsGrid();
  renderSubjectDetail();
};

window.scheduleLectureChunk = function (subjId, lecId) {
  const s = state.subjects.find((x) => x.id === subjId);
  const l = s?.backlogLectures.find((x) => x.id === lecId);
  if (!l) return;
  const rem = Math.max(15, l.totalMins - l.doneMins);
  state.todayBlocks.push({
    id: uid(),
    title: `${l.title} (جزء من التراكم)`,
    subjectId: subjId,
    period: "evening",
    plannedMins: Math.min(60, rem),
    type: "backlog",
    backlogLectureId: l.id,
    date: todayISO(),
    done: false,
  });
  saveState();
  renderAll();
  document.getElementById("subjectDetailModal").classList.add("hidden");
  switchView("today");
};

window.deleteBacklogLecture = function (subjId, lecId) {
  const s = state.subjects.find((x) => x.id === subjId);
  if (s) s.backlogLectures = s.backlogLectures.filter((x) => x.id !== lecId);
  saveState();
  renderSubjectsGrid();
  renderSubjectDetail();
};

function switchView(viewName) {
  document.querySelectorAll(".nav-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === viewName));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${viewName}`));
}

// ---------- EVENT LISTENERS ----------
function initEvents() {
  // Navigation
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchView(tab.dataset.view));
  });

  // Day switcher (Today / Tomorrow)
  document.querySelectorAll(".day-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".day-tab").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      activeTimelineDay = tab.dataset.day;
      renderTodayBlocks();
    });
  });

  // Rollover past unfinished blocks
  document.getElementById("movePastToTodayBtn").addEventListener("click", () => {
    const today = todayISO();
    state.todayBlocks.forEach((b) => {
      if ((b.date || today) < today && !b.done) b.date = today;
    });
    saveState();
    renderAll();
  });

  document.getElementById("movePastToBacklogBtn").addEventListener("click", () => {
    const today = todayISO();
    const past = state.todayBlocks.filter((b) => (b.date || today) < today && !b.done);
    past.forEach((b) => {
      const subj = state.subjects.find((s) => s.id === b.subjectId);
      if (subj && !b.backlogLectureId) {
        subj.backlogLectures.push({
          id: uid(),
          title: b.title,
          totalMins: b.plannedMins || 60,
          doneMins: 0,
        });
      }
    });
    state.todayBlocks = state.todayBlocks.filter((b) => !((b.date || today) < today && !b.done));
    saveState();
    renderAll();
  });

  // Todo tabs
  document.querySelectorAll(".todo-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".todo-tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".todo-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`panel-${tab.dataset.todo}`).classList.add("active");
    });
  });

  // Detail tabs
  document.querySelectorAll(".detail-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".detail-tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".detail-panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`dpanel-${tab.dataset.dtab}`).classList.add("active");
    });
  });

  // Theme & Low Energy & Quotes
  document.getElementById("themeToggleBtn").addEventListener("click", () => {
    state.theme = state.theme === "light" ? "dark" : "light";
    saveState();
    renderAll();
  });

  document.getElementById("lowEnergyBtn").addEventListener("click", () => {
    state.lowEnergyMode = !state.lowEnergyMode;
    saveState();
    renderAll();
  });

  document.getElementById("quoteBox").addEventListener("click", () => {
    const next = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    document.getElementById("quoteText").textContent = next;
  });

  // Timer controls
  document.getElementById("timerStartPauseBtn").addEventListener("click", () => {
    if (!timer.blockId) return;
    timer.running = !timer.running;
    if (timer.running && !timer.intervalId) startTimerInterval();
    renderTimerUI();
  });

  document.getElementById("timerResetBtn").addEventListener("click", () => {
    if (!timer.blockId) return;
    timer.elapsedSecs = 0;
    timer.running = false;
    timer.overtimeBeeped = false;
    renderTimerUI();
  });

  document.getElementById("timerCompleteBtn").addEventListener("click", () => {
    if (!timer.blockId) return;
    const actualMins = Math.max(1, Math.round(timer.elapsedSecs / 60));
    finishTaskFlow(timer.blockId, actualMins);
  });

  // Brain Dump inside timer
  document.getElementById("brainDumpForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("brainDumpInput");
    const text = input.value.trim();
    if (!text) return;
    state.quickTodos.unshift({ id: uid(), text, done: false });
    input.value = "";
    saveState();
    renderTodos();
  });

  // Study & Quick Todos
  document.getElementById("studyTodoForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = document.getElementById("studyTodoInput").value.trim();
    const subjectId = document.getElementById("studyTodoSubject").value;
    const mins = parseInt(document.getElementById("studyTodoMins").value, 10) || 45;
    if (!text) return;
    state.studyTodos.unshift({ id: uid(), text, subjectId, mins, done: false });
    document.getElementById("studyTodoInput").value = "";
    saveState();
    renderTodos();
  });

  document.getElementById("quickTodoForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = document.getElementById("quickTodoInput").value.trim();
    if (!text) return;
    state.quickTodos.unshift({ id: uid(), text, done: false });
    document.getElementById("quickTodoInput").value = "";
    saveState();
    renderTodos();
  });

  // Auto Inject Backlog
  document.getElementById("autoInjectBacklogBtn").addEventListener("click", autoInjectBacklog);

  // Modals open/close
  document.querySelectorAll(".close-modal").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.close).classList.add("hidden");
    });
  });

  document.getElementById("openAddBlockBtn").addEventListener("click", () => {
    document.getElementById("blockDaySelect").value = activeTimelineDay;
    document.getElementById("addBlockModal").classList.remove("hidden");
  });

  document.getElementById("blockTypeSelect").addEventListener("change", (e) => {
    document.getElementById("splitLectureRow").classList.toggle("hidden", e.target.value !== "backlog");
  });

  document.getElementById("addBlockForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("blockTitleInput").value.trim();
    const subjectId = document.getElementById("blockSubjectSelect").value;
    const dayChoice = document.getElementById("blockDaySelect").value;
    const blockDate = dayChoice === "tomorrow" ? todayISO(1) : todayISO(0);
    const period = document.getElementById("blockPeriodSelect").value;
    const mins = parseInt(document.getElementById("blockDurationInput").value, 10) || 60;
    const type = document.getElementById("blockTypeSelect").value;
    const shouldSplit = type === "backlog" && document.getElementById("splitLectureCheck").checked && mins > 60;

    if (shouldSplit) {
      const chunks = Math.ceil(mins / 60);
      for (let i = 1; i <= chunks; i++) {
        const chunkMins = i === chunks ? mins - 60 * (chunks - 1) : 60;
        state.todayBlocks.push({
          id: uid(),
          title: `${title} (الجزء ${i}/${chunks})`,
          subjectId,
          period,
          plannedMins: chunkMins,
          type: "backlog",
          date: blockDate,
          done: false,
        });
      }
    } else {
      state.todayBlocks.push({ id: uid(), title, subjectId, period, plannedMins: mins, type, date: blockDate, done: false });
    }

    e.target.reset();
    document.getElementById("addBlockModal").classList.add("hidden");
    saveState();
    renderAll();
  });

  // Add Subject Modal + Color Picker
  const picker = document.getElementById("subjectColorPicker");
  picker.innerHTML = SUBJECT_COLORS.map(
    (c, idx) => `<div class="color-swatch ${idx === 0 ? "selected" : ""}" style="background:${c}" data-color="${c}"></div>`
  ).join("");
  picker.querySelectorAll(".color-swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      picker.querySelectorAll(".color-swatch").forEach((x) => x.classList.remove("selected"));
      sw.classList.add("selected");
      selectedSubjectColor = sw.dataset.color;
    });
  });

  document.getElementById("openAddSubjectBtn").addEventListener("click", () => {
    document.getElementById("addSubjectModal").classList.remove("hidden");
  });

  document.getElementById("addSubjectForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("subjectNameInput").value.trim();
    const lockedByBacklog = document.getElementById("subjectLockedCheck").checked;
    if (!name) return;
    state.subjects.push({
      id: uid(),
      name,
      color: selectedSubjectColor,
      lockedByBacklog,
      syllabus: [],
      backlogLectures: [],
    });
    e.target.reset();
    document.getElementById("addSubjectModal").classList.add("hidden");
    saveState();
    renderAll();
  });

  // Subject Detail forms & actions
  document.getElementById("toggleSubjectLockBtn").addEventListener("click", () => {
    const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
    if (!subj) return;
    subj.lockedByBacklog = !subj.lockedByBacklog;
    saveState();
    renderSubjectsGrid();
    renderSubjectDetail();
  });

  document.getElementById("deleteSubjectBtn").addEventListener("click", () => {
    const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
    if (!subj) return;
    if (!confirm(`متأكد إنك عايز تحذف مادة "${subj.name}" بكل دروسها وتراكماتها؟`)) return;
    state.subjects = state.subjects.filter((s) => s.id !== activeSubjectDetailId);
    state.todayBlocks = state.todayBlocks.filter((b) => b.subjectId !== activeSubjectDetailId);
    state.studyTodos = state.studyTodos.filter((t) => t.subjectId !== activeSubjectDetailId);
    state.reviews = state.reviews.filter((r) => r.subjectId !== activeSubjectDetailId);
    activeSubjectDetailId = null;
    document.getElementById("subjectDetailModal").classList.add("hidden");
    saveState();
    renderAll();
  });

  document.getElementById("addSyllabusLessonForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
    const title = document.getElementById("newLessonTitleInput").value.trim();
    const status = document.getElementById("newLessonStatusSelect").value;
    if (!subj || !title) return;
    subj.syllabus.push({ id: uid(), title, status });
    document.getElementById("newLessonTitleInput").value = "";
    saveState();
    renderSubjectsGrid();
    renderSubjectDetail();
  });

  document.getElementById("addBacklogLectureForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
    const title = document.getElementById("backlogLectureTitle").value.trim();
    const hours = parseFloat(document.getElementById("backlogLectureHours").value) || 3;
    if (!subj || !title) return;
    subj.backlogLectures.push({ id: uid(), title, totalMins: Math.round(hours * 60), doneMins: 0 });
    document.getElementById("backlogLectureTitle").value = "";
    saveState();
    renderAll();
    renderSubjectDetail();
  });

  document.getElementById("importBulkTextBtn").addEventListener("click", () => {
    const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
    const lines = document
      .getElementById("bulkSyllabusText")
      .value.split("\n")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!subj || !lines.length) return;
    lines.forEach((title) => subj.syllabus.push({ id: uid(), title, status: "not_released" }));
    document.getElementById("bulkSyllabusText").value = "";
    saveState();
    renderSubjectsGrid();
    renderSubjectDetail();
  });

  // Optional Gemini Vision Syllabus Image Extraction
  document.getElementById("extractImageBtn").addEventListener("click", async () => {
    const file = document.getElementById("syllabusImageInput").files[0];
    const statusEl = document.getElementById("imageExtractStatus");
    if (!file) {
      statusEl.textContent = "اختر صورة الفهرس أولاً.";
      return;
    }
    if (!state.geminiApiKey) {
      statusEl.textContent = "أضف Gemini API Key من الإعدادات ⚙️ لقراءة الصور، أو استخدم النسخ واللصق فوق.";
      return;
    }
    statusEl.textContent = "جاري قراءة الفهرس...";
    try {
      const base64 = await new Promise((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result.split(",")[1]);
        reader.onerror = rej;
        reader.readAsDataURL(file);
      });

      const mimeType = file.type || "image/jpeg";
      const payload = {
        contents: [
          {
            parts: [
              {
                text: "Extract every lesson, chapter, or lecture title from this table of contents image (Arabic or English). Output ONLY one title per line, with no intro, no markdown, and no extra commentary.",
              },
              { inline_data: { mime_type: mimeType, data: base64 } },
            ],
          },
        ],
      };

      const callModel = async (model) => {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(state.geminiApiKey.trim())}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }
        );
        return { ok: r.ok, status: r.status, data: await r.json() };
      };

      let res = await callModel("gemini-2.5-flash");
      if (!res.ok && res.status === 404) {
        res = await callModel("gemini-2.0-flash");
      }

      if (!res.ok) {
        const errMsg = res.data?.error?.message || `خطأ رقم ${res.status}`;
        statusEl.textContent = `مشكلة في الـ API Key أو الطلب: ${errMsg}`;
        return;
      }

      const text = res.data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      const subj = state.subjects.find((s) => s.id === activeSubjectDetailId);
      const lines = text
        .split("\n")
        .map((x) => x.replace(/^[-*•]\s*/, "").trim())
        .filter(Boolean);

      if (subj && lines.length) {
        lines.forEach((title) => subj.syllabus.push({ id: uid(), title, status: "not_released" }));
        saveState();
        renderSubjectsGrid();
        renderSubjectDetail();
        statusEl.textContent = `✅ تم استخراج ${lines.length} درس بنجاح!`;
      } else {
        statusEl.textContent = "الصورة مش واضحة كفاية، جرب صورة أوضح أو استخدم النسخ واللصق فوق.";
      }
    } catch (err) {
      statusEl.textContent = `حصل خطأ في الاتصال: ${err?.message || "تأكد من الإنترنت والمفتاح"}`;
    }
  });

  // Rating Modal (Spaced Repetition)
  document.querySelectorAll(".rate-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (pendingCompletion) {
        const daysMap = { easy: 5, medium: 2, hard: 1 };
        const days = daysMap[btn.dataset.rate] || 2;
        state.reviews.push({
          id: uid(),
          title: `مراجعة: ${pendingCompletion.title}`,
          subjectId: pendingCompletion.subjectId,
          dueDate: todayISO(days),
          done: false,
        });
        pendingCompletion = null;
        saveState();
        renderReviews();
      }
      document.getElementById("ratingModal").classList.add("hidden");
    });
  });

  document.getElementById("skipRatingBtn").addEventListener("click", () => {
    pendingCompletion = null;
    document.getElementById("ratingModal").classList.add("hidden");
  });

  // Exams Modal
  document.getElementById("openExamModalBtn").addEventListener("click", () => {
    document.getElementById("examModal").classList.remove("hidden");
  });
  document.getElementById("examForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("examNameInput").value.trim();
    const date = document.getElementById("examDateInput").value;
    if (!name || !date) return;
    state.exams.push({ id: uid(), name, date });
    e.target.reset();
    saveState();
    renderExamCountdown();
  });

  // Settings & Backup
  document.getElementById("settingsBtn").addEventListener("click", () => {
    document.getElementById("geminiKeyInput").value = state.geminiApiKey || "";
    document.getElementById("settingsModal").classList.remove("hidden");
  });

  document.getElementById("saveApiKeyBtn").addEventListener("click", () => {
    state.geminiApiKey = document.getElementById("geminiKeyInput").value.trim();
    saveState();
    document.getElementById("settingsModal").classList.add("hidden");
  });

  document.getElementById("exportDataBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `munjez-backup-${todayISO()}.json`;
    a.click();
  });

  document.getElementById("importDataInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        state = { ...defaultState(), ...JSON.parse(reader.result) };
        saveState();
        renderAll();
        document.getElementById("settingsModal").classList.add("hidden");
      } catch {
        alert("ملف النسخة الاحتياطية غير صالح.");
      }
    };
    reader.readAsText(file);
  });

  document.getElementById("clearHistoryBtn").addEventListener("click", () => {
    if (!confirm("متأكد إنك عايز تمسح سجل الجلسات بالكامل؟")) return;
    state.history = [];
    saveState();
    renderInsights();
  });
}

initEvents();
renderAll();
