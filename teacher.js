const API_URL = window.EXAM_API_URL || '';
let token = sessionStorage.getItem('teacherSessionToken') || '';
let students = [];

function el(id) { return document.getElementById(id); }

async function api(action, payload = {}) {
  if (!API_URL) throw new Error('لم يتم ضبط عنوان Google Apps Script بعد.');
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, ...payload }),
  });
  if (!response.ok) throw new Error('تعذر الاتصال بالخادم.');
  return response.json();
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('ar-JO');
}

async function login(event) {
  event.preventEvent?.();
  event.preventDefault?.();
  el('teacherLoginError').textContent = '';
  try {
    const result = await api('teacherLogin', { password: el('teacherPassword').value });
    if (!result.ok) throw new Error(result.error);
    token = result.token;
    sessionStorage.setItem('teacherSessionToken', token);
    el('teacherLogin').classList.add('hidden');
    el('dashboard').classList.remove('hidden');
    await loadDashboard();
  } catch (error) {
    el('teacherLoginError').textContent = error.message;
  }
}

function statusText(attempt) {
  if (!attempt) return 'لم يبدأ';
  if (attempt.status === 'submitted') return 'سلّم الامتحان';
  if (attempt.status === 'active') return 'داخل الامتحان';
  return attempt.status;
}

function renderTable() {
  const query = el('searchStudent').value.trim();
  const filtered = students.filter(student => !query || student.fullName.includes(query) || String(student.studentNumber).includes(query));
  const table = el('studentTable');
  table.innerHTML = '';
  filtered.forEach(student => {
    const attempt = student.attempt;
    const tr = document.createElement('tr');
    tr.className = 'student-row';
    tr.innerHTML = `
      <td>${student.fullName}</td>
      <td>${student.studentNumber}</td>
      <td>${student.section || '-'}</td>
      <td class="${attempt?.status === 'submitted' ? 'status-submitted' : attempt?.status === 'active' ? 'status-active' : ''}">${statusText(attempt)}</td>
      <td>${formatDate(attempt?.startedAt)}</td>
      <td>${formatDate(attempt?.lastSaveAt)}</td>
      <td>${formatDate(attempt?.submittedAt)}</td>
      <td>${attempt?.finalScore ?? '-'}</td>
      <td><button class="secondary-button" type="button">عرض</button></td>`;
    tr.querySelector('button').addEventListener('click', () => viewAttempt(attempt));
    table.appendChild(tr);
  });
}

async function loadDashboard() {
  try {
    const result = await api('teacherDashboard');
    if (!result.ok) throw new Error(result.error);
    students = result.students;
    const started = students.filter(s => s.attempt).length;
    const active = students.filter(s => s.attempt?.status === 'active').length;
    const submitted = students.filter(s => s.attempt?.status === 'submitted').length;
    el('statAll').textContent = students.length;
    el('statStarted').textContent = started;
    el('statActive').textContent = active;
    el('statSubmitted').textContent = submitted;
    renderTable();
  } catch (error) {
    el('serverState').textContent = error.message;
  }
}

async function viewAttempt(attempt) {
  if (!attempt) { alert('لم يبدأ هذا الطالب الامتحان بعد.'); return; }
  try {
    const result = await api('getStudentAttempt', { attemptId: attempt.attemptId });
    if (!result.ok) throw new Error(result.error);
    const section = el('attemptDetail');
    section.classList.remove('hidden');
    section.innerHTML = `<h2>تفاصيل المحاولة</h2><p>الحالة: ${statusText(result.attempt)} | البدء: ${formatDate(result.attempt.startedAt)} | آخر حفظ: ${formatDate(result.attempt.lastSaveAt)} | التسليم: ${formatDate(result.attempt.submittedAt)}</p>`;
    result.answers.forEach(answer => {
      let value = answer.answer;
      try { value = JSON.parse(value); } catch (_) {}
      const div = document.createElement('div');
      div.className = 'review-row';
      div.innerHTML = `<strong>${answer.questionId}</strong><span>${typeof value === 'string' ? value : JSON.stringify(value)}</span>`;
      const score = document.createElement('input');
      score.type = 'number';
      score.step = '0.25';
      score.value = answer.manualScore || answer.autoScore || 0;
      const reason = document.createElement('input');
      reason.placeholder = 'سبب تعديل العلامة';
      const save = document.createElement('button');
      save.className = 'secondary-button';
      save.textContent = 'اعتماد التعديل';
      save.addEventListener('click', async () => {
        if (!reason.value.trim()) { alert('أدخل سبب التعديل.'); return; }
        const corrected = await api('overrideScore', { answerId: answer.answerId, manualScore: Number(score.value), reason: reason.value });
        alert(corrected.ok ? 'تم تسجيل التعديل.' : corrected.error);
      });
      div.append(score, reason, save);
      section.appendChild(div);
    });
  } catch (error) {
    alert(error.message);
  }
}

function exportCsv() {
  const headers = ['الاسم','رقم الطالب','الشعبة','الحالة','وقت البدء','آخر حفظ','وقت التسليم','العلامة'];
  const rows = students.map(student => [student.fullName,student.studentNumber,student.section,statusText(student.attempt),formatDate(student.attempt?.startedAt),formatDate(student.attempt?.lastSaveAt),formatDate(student.attempt?.submittedAt),student.attempt?.finalScore ?? '']);
  const csv = '\ufeff' + [headers, ...rows].map(row => row.map(value => `"${String(value ?? '').replaceAll('"','""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'نتائج-المهارات-الرقمية.csv';
  link.click();
  URL.revokeObjectURL(url);
}

el('teacherLoginForm').addEventListener('submit', login);
el('searchStudent').addEventListener('input', renderTable);
el('exportCsv').addEventListener('click', exportCsv);

if (token) {
  el('teacherLogin').classList.add('hidden');
  el('dashboard').classList.remove('hidden');
  loadDashboard();
}
