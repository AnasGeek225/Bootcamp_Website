/* ============================================================
   STUDYFLOW — ACADEMIC PLANNER
   app.js — All application logic
   ============================================================ */


/* ============================================================
   SECTION 1: CONFIGURATION
   EDITABLE: Tweak these constants to change app behaviour
   ============================================================ */

/* EDITABLE: Page title map — change display names for nav pages */
const PAGE_TITLES = {
  dashboard: 'Dashboard',
  tasks:     'Tasks',
  subjects:  'Subjects',
  schedule:  'Schedule',
  timer:     'Pomodoro Timer',
  grades:    'Grade Tracker',
  notes:     'Notes',
};

/* EDITABLE: Days shown in the timetable (must be 5 for current grid) */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

/* EDITABLE: Time slots shown as rows in the timetable
   Keep in sync with the <option> elements in index.html #schTime */
const TIMES = [
  '08:00', '09:00', '10:00', '11:00', '12:00',
  '13:00', '14:00', '15:00', '16:00',
];

/* EDITABLE: Number of focus sessions shown before a long break */
const SESSIONS_PER_SET = 4;

/* EDITABLE: localStorage key — change this to reset all stored data */
const STORAGE_KEY = 'studyflow_v1';

/* EDITABLE: Grade scale — score thresholds → letter grades
   Scores are out of 100. Adjust thresholds as needed. */
function scoreToLetter(score) {
  if (score >= 90) return { letter: 'A', color: 'var(--accent3)' };
  if (score >= 80) return { letter: 'B', color: 'var(--accent)' };
  if (score >= 70) return { letter: 'C', color: 'var(--warn)' };
  if (score >= 60) return { letter: 'D', color: '#fb923c' };
  return               { letter: 'F', color: 'var(--danger)' };
}

/* EDITABLE: Color map for subjects
   Keys must match values in the #subjectColor <select> in index.html */
const COLOR_MAP = {
  blue:   { fill: 'var(--accent)',  tagClass: 'tag-blue'   },
  violet: { fill: 'var(--accent2)', tagClass: 'tag-violet' },
  green:  { fill: 'var(--accent3)', tagClass: 'tag-green'  },
  amber:  { fill: 'var(--warn)',    tagClass: 'tag-amber'  },
  red:    { fill: 'var(--danger)',  tagClass: 'tag-red'    },
};


/* ============================================================
   SECTION 2: APPLICATION STATE
   All data lives in this single object and is persisted to
   localStorage on every change.
   ============================================================ */
let state = {
  tasks:      [],   // { id, title, subject, priority, due, notes, done, created }
  subjects:   [],   // { id, name, instructor, color, progress }
  schedule:   [],   // { id, name, day, time, room }
  grades:     [],   // { id, subject, type, score, date }
  notes:      [],   // { id, title, subject, body, updated }
  streak:     0,    // EDITABLE: study streak count (days in a row)
  activeNote: null, // id of currently open note
};


/* ============================================================
   SECTION 3: PERSISTENCE (localStorage)
   ============================================================ */

/** Save entire state to localStorage */
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Load state from localStorage, merging with defaults */
function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    state = { ...state, ...JSON.parse(raw) };
  } catch (e) {
    console.warn('StudyFlow: could not parse saved data.', e);
  }
}


/* ============================================================
   SECTION 4: NAVIGATION
   ============================================================ */
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    const page = item.dataset.page;

    // Switch active nav item
    document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
    item.classList.add('active');

    // Switch active page
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + page).classList.add('active');

    // Update top-bar title
    document.getElementById('topbarTitle').textContent = PAGE_TITLES[page] || page;

    // Close sidebar on mobile
    document.getElementById('sidebar').classList.remove('open');

    // Re-render visible content
    renderAll();
  });
});

/* Mobile hamburger menu */
document.getElementById('hamburger').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

/* Global "+ Add" button in the top-bar — routes to current page's modal */
document.getElementById('addBtn').addEventListener('click', () => {
  const activePage = document.querySelector('.nav-item.active')?.dataset.page;
  const routeMap = {
    tasks:    () => openModal('task'),
    subjects: () => openModal('subject'),
    schedule: () => openModal('schedule'),
    grades:   () => openModal('grade'),
    notes:    () => newNote(),
  };
  (routeMap[activePage] || (() => openModal('task')))();
});


/* ============================================================
   SECTION 5: DATE & TIME UTILITIES
   ============================================================ */

/** Display today's date in the top-bar */
function setDate() {
  // EDITABLE: Change locale or options to format the date differently
  document.getElementById('todayDate').textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month:   'short',
    day:     'numeric',
    year:    'numeric',
  });
}

/** Format an ISO date string (YYYY-MM-DD) to a readable label */
function formatDate(str) {
  if (!str) return '';
  const d = new Date(str + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** Return a human-readable "time ago" string from an ISO timestamp */
function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1)  return 'just now';
  if (mins < 60) return mins + 'm ago';
  const hrs = Math.floor(mins / 60);
  if (hrs < 24)  return hrs + 'h ago';
  return Math.floor(hrs / 24) + 'd ago';
}


/* ============================================================
   SECTION 6: MODALS
   ============================================================ */

/** Open a modal by type key ('task' | 'subject' | 'schedule' | 'grade') */
function openModal(type) {
  populateSubjectSelects();

  // Default date inputs to today
  const today = new Date().toISOString().split('T')[0];
  const taskDueEl   = document.getElementById('taskDue');
  const gradeDateEl = document.getElementById('gradeDate');
  if (taskDueEl   && !taskDueEl.value)   taskDueEl.value   = today;
  if (gradeDateEl && !gradeDateEl.value) gradeDateEl.value = today;

  document.getElementById('modal-' + type).classList.add('open');
}

/** Close a modal by type key */
function closeModal(type) {
  document.getElementById('modal-' + type).classList.remove('open');
}

// Close any modal when clicking on its dark overlay
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', e => {
    if (e.target === overlay) overlay.classList.remove('open');
  });
});

/**
 * Populate all <select> elements that list subject names.
 * Called whenever subjects change or a modal is opened.
 */
function populateSubjectSelects() {
  const names = state.subjects.map(s => s.name);

  // EDITABLE: Add or remove IDs here if you add new subject selects to index.html
  const selectIds = ['taskSubject', 'timerSubject', 'noteSubject', 'gradeSubject'];

  selectIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const firstOption = el.options[0]; // preserve "— None —" / "— Select —"
    el.innerHTML = '';
    el.appendChild(firstOption);
    names.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      el.appendChild(opt);
    });
  });
}


/* ============================================================
   SECTION 7: TASKS
   ============================================================ */

/** Add a new task from the modal form */
function addTask() {
  const title = document.getElementById('taskTitle').value.trim();
  if (!title) { toast('Please enter a task title.', '⚠️'); return; }

  state.tasks.push({
    id:       Date.now(),
    title,
    subject:  document.getElementById('taskSubject').value,
    priority: document.getElementById('taskPriority').value,
    due:      document.getElementById('taskDue').value,
    notes:    document.getElementById('taskNotes').value.trim(),
    done:     false,
    created:  new Date().toISOString(),
  });

  // Clear form fields
  document.getElementById('taskTitle').value = '';
  document.getElementById('taskNotes').value = '';

  save();
  closeModal('task');
  renderAll();
  toast('Task added!', '✅');
}

/** Toggle done state of a task */
function toggleTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (task) {
    task.done = !task.done;
    save();
    renderAll();
  }
}

/** Delete a task by id */
function deleteTask(id) {
  state.tasks = state.tasks.filter(t => t.id !== id);
  save();
  renderAll();
  toast('Task deleted.', '🗑');
}

/**
 * Build a task DOM element.
 * @param {Object} task
 * @returns {HTMLElement}
 */
function buildTaskEl(task) {
  const today   = new Date().toISOString().split('T')[0];
  const overdue = task.due && task.due < today && !task.done;

  const el = document.createElement('div');
  el.className = 'task-item' + (task.done ? ' done' : '');
  el.innerHTML = `
    <div class="task-check ${task.done ? 'checked' : ''}"
         onclick="toggleTask(${task.id})"></div>

    <div class="task-body">
      <div class="task-title">${task.title}</div>
      <div class="task-meta">
        ${task.subject ? `<span class="tag tag-blue">${task.subject}</span> ` : ''}
        ${task.due
          ? `<span class="${overdue ? 'overdue' : ''}">
               ${overdue ? '⚠ Overdue — ' : ''}Due ${formatDate(task.due)}
             </span>`
          : ''}
      </div>
    </div>

    <div class="priority-dot ${task.priority}"></div>
    <button class="btn btn-ghost btn-sm"
            onclick="deleteTask(${task.id})"
            style="padding:4px 8px;font-size:.75rem;">✕</button>
  `;
  return el;
}

/** Render the full tasks list page (respects filter dropdown) */
function renderTasks() {
  const filter = document.getElementById('taskFilter')?.value || 'all';

  // Priority sort order
  const priority = { high: 0, medium: 1, low: 2 };
  let tasks = [...state.tasks].sort((a, b) =>
    (priority[a.priority] ?? 1) - (priority[b.priority] ?? 1)
  );

  // Apply filter
  if (filter === 'pending') tasks = tasks.filter(t => !t.done);
  if (filter === 'done')    tasks = tasks.filter(t =>  t.done);
  if (filter === 'high')    tasks = tasks.filter(t => t.priority === 'high');

  const el = document.getElementById('taskListFull');
  el.innerHTML = '';

  if (!tasks.length) {
    el.innerHTML = '<div class="text-muted center-text pad-20">No tasks here yet.</div>';
    return;
  }

  tasks.forEach(t => el.appendChild(buildTaskEl(t)));
}

// Re-render task list when the filter changes
document.getElementById('taskFilter')?.addEventListener('change', renderTasks);


/* ============================================================
   SECTION 8: SUBJECTS
   ============================================================ */

/** Add a new subject from the modal form */
function addSubject() {
  const name = document.getElementById('subjectName').value.trim();
  if (!name) { toast('Please enter a subject name.', '⚠️'); return; }

  state.subjects.push({
    id:         Date.now(),
    name,
    instructor: document.getElementById('subjectInstructor').value.trim(),
    color:      document.getElementById('subjectColor').value,
    progress:   parseInt(document.getElementById('subjectProgress').value) || 0,
  });

  document.getElementById('subjectName').value       = '';
  document.getElementById('subjectInstructor').value = '';
  document.getElementById('subjectProgress').value   = 0;

  save();
  closeModal('subject');
  renderAll();
  toast('Subject added!', '📚');
}

/** Delete a subject by id */
function deleteSubject(id) {
  state.subjects = state.subjects.filter(s => s.id !== id);
  save();
  renderAll();
  toast('Subject removed.', '🗑');
}

/** Render the subjects grid page */
function renderSubjects() {
  const grid = document.getElementById('subjectsGrid');
  grid.innerHTML = '';

  if (!state.subjects.length) {
    grid.innerHTML = '<div class="text-muted pad-20">No subjects yet. Add your first one!</div>';
    return;
  }

  state.subjects.forEach(subject => {
    const colorDef  = COLOR_MAP[subject.color] || COLOR_MAP.blue;
    const taskCount = state.tasks.filter(t => t.subject === subject.name).length;
    const doneCount = state.tasks.filter(t => t.subject === subject.name && t.done).length;

    const card = document.createElement('div');
    card.className = 'subject-card';
    card.style.borderTop = `3px solid ${colorDef.fill}`;
    card.innerHTML = `
      <div class="subject-name">${subject.name}</div>
      <div class="subject-instructor">${subject.instructor || 'No instructor listed'}</div>

      <div class="progress-bar">
        <div class="progress-fill" style="background:${colorDef.fill}; width:${subject.progress}%"></div>
      </div>

      <div class="subject-stats">
        <span>${subject.progress}% complete</span>
        <span>${doneCount}/${taskCount} tasks done</span>
      </div>

      <div style="margin-top:14px; display:flex; justify-content:flex-end;">
        <button class="btn btn-danger btn-sm" onclick="deleteSubject(${subject.id})">Remove</button>
      </div>
    `;
    grid.appendChild(card);
  });
}


/* ============================================================
   SECTION 9: SCHEDULE (TIMETABLE)
   ============================================================ */

/** Add a class slot from the modal form */
function addSchedule() {
  const name = document.getElementById('schName').value.trim();
  if (!name) { toast('Enter a class name.', '⚠️'); return; }

  state.schedule.push({
    id:   Date.now(),
    name,
    day:  parseInt(document.getElementById('schDay').value),
    time: parseInt(document.getElementById('schTime').value),
    room: document.getElementById('schRoom').value.trim(),
  });

  document.getElementById('schName').value = '';
  document.getElementById('schRoom').value = '';

  save();
  closeModal('schedule');
  renderAll();
  toast('Class added!', '📅');
}

/** Delete a schedule slot by id */
function deleteScheduleItem(id) {
  state.schedule = state.schedule.filter(s => s.id !== id);
  save();
  renderAll();
}

/** Render the weekly timetable grid */
function renderSchedule() {
  const grid = document.getElementById('scheduleGrid');
  grid.innerHTML = '';

  // ── Header row: empty corner + day names ──────────────
  grid.appendChild(document.createElement('div')); // empty top-left corner

  DAYS.forEach(day => {
    const header = document.createElement('div');
    header.className  = 'sch-header';
    header.textContent = day;
    grid.appendChild(header);
  });

  // ── Time rows ──────────────────────────────────────────
  TIMES.forEach((timeLabel, timeIndex) => {
    // Time label cell
    const timeEl = document.createElement('div');
    timeEl.className   = 'sch-time';
    timeEl.textContent = timeLabel;
    grid.appendChild(timeEl);

    // Day cells for this row
    DAYS.forEach((_, dayIndex) => {
      const cell  = document.createElement('div');
      cell.className = 'sch-cell';

      const event = state.schedule.find(s => s.day === dayIndex && s.time === timeIndex);
      if (event) {
        cell.innerHTML = `
          <div class="sch-event">
            ${event.name}
            ${event.room ? `<br><span style="opacity:.7">${event.room}</span>` : ''}
            <br>
            <span style="cursor:pointer;opacity:.6" onclick="deleteScheduleItem(${event.id})">✕</span>
          </div>
        `;
      }

      grid.appendChild(cell);
    });
  });
}


/* ============================================================
   SECTION 10: GRADES
   ============================================================ */

/** Add a grade entry from the modal form */
function addGrade() {
  const subject = document.getElementById('gradeSubject').value;
  const score   = parseFloat(document.getElementById('gradeScore').value);

  if (!subject || isNaN(score)) { toast('Fill in all fields.', '⚠️'); return; }

  state.grades.push({
    id:      Date.now(),
    subject,
    type:    document.getElementById('gradeType').value,
    score,
    date:    document.getElementById('gradeDate').value,
  });

  document.getElementById('gradeScore').value = '';

  save();
  closeModal('grade');
  renderAll();
  toast('Grade saved!', '📊');
}

/** Delete a grade entry by id */
function deleteGrade(id) {
  state.grades = state.grades.filter(g => g.id !== id);
  save();
  renderAll();
}

/** Render the grades table and update stat cards */
function renderGrades() {
  const tbody = document.getElementById('gradesBody');
  tbody.innerHTML = '';

  if (!state.grades.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-muted center-text" style="padding:30px;">No grades yet.</td></tr>';
    updateGradeStats([]);
    return;
  }

  state.grades.forEach(grade => {
    const { letter, color } = scoreToLetter(grade.score);
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${grade.subject}</td>
      <td>${grade.type}</td>
      <td>${grade.score}%</td>
      <td>
        <span class="grade-badge"
              style="background:${color}22; color:${color}">
          ${letter}
        </span>
      </td>
      <td>${formatDate(grade.date)}</td>
      <td>
        <button class="btn btn-danger btn-sm"
                onclick="deleteGrade(${grade.id})">✕</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  updateGradeStats(state.grades);
}

/** Update the GPA, best grade, and average score stat cards */
function updateGradeStats(grades) {
  const noData = '—';

  if (!grades.length) {
    document.getElementById('gpaDisplay').textContent = noData;
    document.getElementById('bestGrade').textContent  = noData;
    document.getElementById('avgGrade').textContent   = noData;
    return;
  }

  const scores = grades.map(g => g.score);
  const avg    = scores.reduce((a, b) => a + b, 0) / scores.length;
  const best   = Math.max(...scores);

  // EDITABLE: GPA scale — A=4, B=3, C=2, D=1, F=0
  const gpaPoints = scores.map(s => s >= 90 ? 4 : s >= 80 ? 3 : s >= 70 ? 2 : s >= 60 ? 1 : 0);
  const gpa       = (gpaPoints.reduce((a, b) => a + b, 0) / gpaPoints.length).toFixed(2);

  document.getElementById('gpaDisplay').textContent = gpa;
  document.getElementById('bestGrade').textContent  = best + '%';
  document.getElementById('avgGrade').textContent   = avg.toFixed(1) + '%';
}


/* ============================================================
   SECTION 11: NOTES
   ============================================================ */

/** Create a new blank note and open it in the editor */
function newNote() {
  const note = {
    id:      Date.now(),
    title:   'Untitled Note',
    subject: '',
    body:    '',
    updated: new Date().toISOString(),
  };
  state.notes.unshift(note);
  state.activeNote = note.id;
  save();
  renderNotes();
  openNoteEditor(note.id);
}

/** Open a note in the editor by id */
function openNoteEditor(id) {
  const note = state.notes.find(n => n.id === id);
  if (!note) return;

  state.activeNote = id;

  document.getElementById('noteEditor').style.display    = 'flex';
  document.getElementById('noteEmptyState').style.display = 'none';
  document.getElementById('noteTitle').value   = note.title;
  document.getElementById('noteBody').value    = note.body;
  document.getElementById('noteSubject').value = note.subject || '';

  // Highlight active note in list
  document.querySelectorAll('.note-item').forEach(el => {
    el.classList.toggle('active', parseInt(el.dataset.id) === id);
  });
}

/** Save the currently open note */
function saveNote() {
  const note = state.notes.find(n => n.id === state.activeNote);
  if (!note) return;

  note.title   = document.getElementById('noteTitle').value.trim() || 'Untitled';
  note.body    = document.getElementById('noteBody').value;
  note.subject = document.getElementById('noteSubject').value;
  note.updated = new Date().toISOString();

  save();
  renderNotes();
  toast('Note saved!', '📝');
}

/** Delete the currently open note */
function deleteNote() {
  state.notes = state.notes.filter(n => n.id !== state.activeNote);
  state.activeNote = null;

  document.getElementById('noteEditor').style.display    = 'none';
  document.getElementById('noteEmptyState').style.display = 'flex';

  save();
  renderNotes();
  toast('Note deleted.', '🗑');
}

/** Render the notes sidebar list */
function renderNotes() {
  const list = document.getElementById('notesList');
  list.innerHTML = '';
  populateSubjectSelects();

  if (!state.notes.length) {
    list.innerHTML = '<div class="text-muted" style="font-size:.82rem;padding:10px;">No notes yet.</div>';
    return;
  }

  state.notes.forEach(note => {
    const el = document.createElement('div');
    el.className  = 'note-item' + (note.id === state.activeNote ? ' active' : '');
    el.dataset.id = note.id;
    el.innerHTML  = `
      <div class="note-item-title">${note.title}</div>
      <div class="note-item-date">
        ${note.subject ? note.subject + ' · ' : ''}${timeAgo(note.updated)}
      </div>
    `;
    el.addEventListener('click', () => openNoteEditor(note.id));
    list.appendChild(el);
  });
}


/* ============================================================
   SECTION 12: POMODORO TIMER
   ============================================================ */

// Timer state
let timerInterval = null;
let timerSeconds  = 25 * 60; // initial: 25 minutes
let timerTotal    = 25 * 60;
let timerRunning  = false;
let sessions      = 0;       // completed sessions in current set

// SVG ring constants — circumference of circle with r=96
const CIRCUM = 603; // ≈ 2 × π × 96

const arcEl = document.getElementById('timerArc');

/** Update the timer display text and ring arc */
function updateTimerDisplay() {
  const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
  const s = String(timerSeconds % 60).padStart(2, '0');
  document.getElementById('timerDisplay').textContent = `${m}:${s}`;

  const progress = timerSeconds / timerTotal;
  arcEl.style.strokeDashoffset = CIRCUM * (1 - progress);
}

/** Render session dots below the timer */
function buildSessionDots() {
  const wrap = document.getElementById('sessionDots');
  wrap.innerHTML = '';
  for (let i = 0; i < SESSIONS_PER_SET; i++) {
    const dot = document.createElement('div');
    dot.className = 'session-dot' + (i < sessions ? ' done' : '');
    wrap.appendChild(dot);
  }
}

// Start / Pause button
document.getElementById('timerStart').addEventListener('click', () => {
  if (timerRunning) {
    // Pause
    clearInterval(timerInterval);
    timerRunning = false;
    document.getElementById('timerStart').textContent = '▶ Start';
  } else {
    // Start
    timerRunning = true;
    document.getElementById('timerStart').textContent = '⏸ Pause';
    timerInterval = setInterval(() => {
      if (timerSeconds > 0) {
        timerSeconds--;
        updateTimerDisplay();
      } else {
        // Session complete
        clearInterval(timerInterval);
        timerRunning = false;
        document.getElementById('timerStart').textContent = '▶ Start';
        sessions = (sessions + 1) % SESSIONS_PER_SET;
        buildSessionDots();
        toast('Timer complete! Take a break 🎉', '⏱️');
      }
    }, 1000);
  }
});

// Reset button
document.getElementById('timerReset').addEventListener('click', () => {
  clearInterval(timerInterval);
  timerRunning  = false;
  timerSeconds  = timerTotal;
  document.getElementById('timerStart').textContent = '▶ Start';
  updateTimerDisplay();
});

// Mode buttons (Focus / Short Break / Long Break)
document.querySelectorAll('.timer-mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    clearInterval(timerInterval);
    timerRunning = false;

    // EDITABLE: Arc stroke colors per mode (matched by data-minutes attribute)
    const arcColors = {
      '25': 'var(--accent)',   // Focus — blue
      '5':  'var(--warn)',     // Short break — amber
      '15': 'var(--accent3)', // Long break — green
    };

    timerTotal   = parseInt(btn.dataset.minutes) * 60;
    timerSeconds = timerTotal;

    document.getElementById('timerMode').textContent       = btn.dataset.label;
    document.getElementById('timerStart').textContent      = '▶ Start';
    arcEl.style.stroke = arcColors[btn.dataset.minutes] || 'var(--accent)';

    document.querySelectorAll('.timer-mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    updateTimerDisplay();
  });
});


/* ============================================================
   SECTION 13: DASHBOARD
   ============================================================ */

/** Render the dashboard — stat cards, upcoming tasks, today's classes */
function renderDashboard() {
  const total   = state.tasks.length;
  const done    = state.tasks.filter(t =>  t.done).length;
  const pending = state.tasks.filter(t => !t.done).length;

  document.getElementById('statTotal').textContent    = total;
  document.getElementById('statDone').textContent     = done;
  document.getElementById('statSubjects').textContent = state.subjects.length;
  document.getElementById('statStreak').textContent   = state.streak || 0;
  document.getElementById('pendingCount').textContent = pending;

  // ── Upcoming tasks (up to 5, sorted by due date) ──────
  const dashList = document.getElementById('dashTaskList');
  dashList.innerHTML = '';

  const upcoming = state.tasks
    .filter(t => !t.done)
    .sort((a, b) => ((a.due || '9999') > (b.due || '9999') ? 1 : -1))
    .slice(0, 5); // EDITABLE: change 5 to show more/fewer tasks

  if (!upcoming.length) {
    dashList.innerHTML = '<div class="text-muted center-text pad-20">All caught up! 🎉</div>';
  } else {
    upcoming.forEach(t => dashList.appendChild(buildTaskEl(t)));
  }

  // ── Today's schedule ───────────────────────────────────
  // getDay(): 0=Sun, 1=Mon … 6=Sat → convert to Mon=0 index
  const todayIdx = (new Date().getDay() + 6) % 7;
  const dashSch  = document.getElementById('dashSchedule');
  const todaysClasses = state.schedule
    .filter(s => s.day === todayIdx)
    .sort((a, b) => a.time - b.time);

  if (!todaysClasses.length) {
    dashSch.innerHTML = '<div class="text-muted center-text pad-20">No classes today. 🎈</div>';
  } else {
    dashSch.innerHTML = todaysClasses.map(s => `
      <div class="task-item" style="margin-bottom:8px;">
        <span style="font-size:1.2rem;">🕐</span>
        <div class="task-body">
          <div class="task-title">${s.name}</div>
          <div class="task-meta">${TIMES[s.time]}${s.room ? ' · ' + s.room : ''}</div>
        </div>
      </div>
    `).join('');
  }
}


/* ============================================================
   SECTION 14: RENDER ALL
   ============================================================ */

/** Re-render every page. Called after any data change. */
function renderAll() {
  renderDashboard();
  renderTasks();
  renderSubjects();
  renderSchedule();
  renderGrades();
  renderNotes();
  populateSubjectSelects();
}


/* ============================================================
   SECTION 15: TOAST NOTIFICATIONS
   ============================================================ */

/**
 * Show a brief notification toast.
 * @param {string} message - Text to display
 * @param {string} icon    - Emoji icon (default ℹ️)
 * @param {number} duration - Auto-dismiss delay in ms (default 3000)
 */
function toast(message, icon = 'ℹ️', duration = 3000) {
  const wrap = document.getElementById('toastWrap');
  const el   = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${icon}</span><span>${message}</span>`;
  wrap.appendChild(el);

  setTimeout(() => {
    el.style.transition = 'opacity 0.4s';
    el.style.opacity    = '0';
    setTimeout(() => el.remove(), 400);
  }, duration);
}


/* ============================================================
   SECTION 16: SEED / DEMO DATA
   EDITABLE: Modify or remove this function to change the
   default data shown on first visit.
   ============================================================ */

/** Populate state with demo data on the very first visit */
function seedData() {
  if (state.subjects.length || state.tasks.length) return; // already has data

  // EDITABLE: Default subjects
  state.subjects = [
    { id: 1, name: 'Mathematics',  instructor: 'Prof. Johnson',   color: 'blue',   progress: 65 },
    { id: 2, name: 'Physics',      instructor: 'Dr. Al-Rashid',   color: 'violet', progress: 42 },
    { id: 3, name: 'Literature',   instructor: 'Prof. Williams',  color: 'amber',  progress: 78 },
    { id: 4, name: 'Computer Sci', instructor: 'Dr. Chen',        color: 'green',  progress: 55 },
  ];

  // Helper: date string offset by n days from today
  const today   = new Date();
  const addDays = n => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return d.toISOString().split('T')[0];
  };

  // EDITABLE: Default tasks
  state.tasks = [
    { id: 101, title: 'Complete Linear Algebra problem set', subject: 'Mathematics',  priority: 'high',   due: addDays(1),   notes: 'Chapters 4–6', done: false, created: today.toISOString() },
    { id: 102, title: 'Read Hamlet Act III',                 subject: 'Literature',   priority: 'medium', due: addDays(2),   notes: '',             done: false, created: today.toISOString() },
    { id: 103, title: 'Lab report – Wave Interference',      subject: 'Physics',      priority: 'high',   due: addDays(0),   notes: 'Include graphs',done: false,created: today.toISOString() },
    { id: 104, title: 'Debug binary search tree code',       subject: 'Computer Sci', priority: 'medium', due: addDays(3),   notes: '',             done: true,  created: today.toISOString() },
    { id: 105, title: 'Study for midterm',                   subject: 'Mathematics',  priority: 'high',   due: addDays(5),   notes: 'All chapters', done: false, created: today.toISOString() },
  ];

  // EDITABLE: Default timetable entries { day: 0=Mon…4=Fri, time: index into TIMES[] }
  state.schedule = [
    { id: 201, name: 'Mathematics',  day: 0, time: 0, room: 'Hall A – 101' },
    { id: 202, name: 'Physics',      day: 0, time: 2, room: 'Lab B – 204'  },
    { id: 203, name: 'Literature',   day: 1, time: 1, room: 'Hall C – 305' },
    { id: 204, name: 'Computer Sci', day: 2, time: 3, room: 'Tech Lab – 102'},
    { id: 205, name: 'Mathematics',  day: 2, time: 0, room: 'Hall A – 101' },
    { id: 206, name: 'Physics',      day: 3, time: 4, room: 'Lab B – 204'  },
    { id: 207, name: 'Literature',   day: 4, time: 2, room: 'Hall C – 305' },
  ];

  // EDITABLE: Default grade entries
  state.grades = [
    { id: 301, subject: 'Mathematics', type: 'Quiz',       score: 88, date: addDays(-10) },
    { id: 302, subject: 'Physics',     type: 'Midterm',    score: 75, date: addDays(-7)  },
    { id: 303, subject: 'Literature',  type: 'Assignment', score: 92, date: addDays(-5)  },
  ];

  // EDITABLE: Starting streak count
  state.streak = 7;

  save();
}


/* ============================================================
   SECTION 17: INITIALISATION — runs on page load
   ============================================================ */
(function init() {
  load();           // Restore persisted data from localStorage
  seedData();       // Seed demo data if this is a fresh install
  setDate();        // Show today's date in the top-bar
  updateTimerDisplay(); // Render initial timer face
  buildSessionDots();   // Render session progress dots
  renderAll();      // Render all pages
})();