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
  event.preventDefault();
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
      <td>${attempt?.finalScore ?? '-'}${attempt?.published ? ' (معتمدة)' : ''}</td>
      <td><button class="secondary-button" type="button">${attempt?.status === 'submitted' ? 'عرض وتقييم' : 'عرض'}</button></td>`;
    tr.querySelector('button').addEventListener('click', () => viewAttempt(attempt));
    table.appendChild(tr);
  });
}

function updateDashboard(result) {
  students = result.students;
  const started = students.filter(s => s.attempt).length;
  const active = students.filter(s => s.attempt?.status === 'active').length;
  const submitted = students.filter(s => s.attempt?.status === 'submitted').length;
  el('statAll').textContent = students.length;
  el('statStarted').textContent = started;
  el('statActive').textContent = active;
  el('statSubmitted').textContent = submitted;
  renderTable();
}

async function loadDashboard() {
  try {
    const result = await api('teacherDashboard');
    if (!result.ok) throw new Error(result.error);
    updateDashboard(result);
    return true;
  } catch (error) {
    el('serverState').textContent = error.message;
    return false;
  }
}

async function viewAttempt(attempt) {
  if (!attempt) { alert('لم يبدأ هذا الطالب الامتحان بعد.'); return; }
  try {
    const result = await api('getStudentAttempt', { attemptId: attempt.attemptId });
    if (!result.ok) throw new Error(result.error);
    if (result.attempt.status === 'submitted') await loadDashboard();
    const section = el('attemptDetail');
    section.classList.remove('hidden');
    section.replaceChildren();

    const heading = document.createElement('h2');
    heading.textContent = 'تفاصيل المحاولة وتقييم الإجابات';
    const summary = document.createElement('p');
    summary.textContent = `الحالة: ${statusText(result.attempt)} | البدء: ${formatDate(result.attempt.startedAt)} | التسليم: ${formatDate(result.attempt.submittedAt)}`;
    const scoreSummary = document.createElement('p');
    scoreSummary.textContent = `التصحيح الآلي: ${result.attempt.rawScore ?? 0} من 40 | العلامة الحالية: ${result.attempt.finalScore ?? 0} من 40 | إجابات بانتظار التقييم: ${result.attempt.pendingReviews ?? 0}`;
    section.append(heading, summary, scoreSummary);

    result.answers.forEach(answer => {
      const div = document.createElement('div');
      div.className = 'review-row';
      div.style.gridTemplateColumns = '1fr';
      const question = document.createElement('strong');
      question.textContent = `${answer.questionId} — ${answer.maxMarks} علامات`;
      const prompt = document.createElement('p');
      prompt.textContent = answer.questionText;
      const responseLabel = document.createElement('strong');
      responseLabel.textContent = 'إجابة الطالب';
      const response = document.createElement('pre');
      response.textContent = answer.answer === null || answer.answer === '' ? 'لم يجب عن السؤال' : typeof answer.answer === 'string' ? answer.answer : JSON.stringify(answer.answer, null, 2);
      const expectedLabel = document.createElement('strong');
      expectedLabel.textContent = 'الإجابة النموذجية';
      const expected = document.createElement('pre');
      expected.textContent = typeof answer.expectedAnswer === 'string' ? answer.expectedAnswer : JSON.stringify(answer.expectedAnswer, null, 2);
      const autoResult = document.createElement('p');
      autoResult.textContent = (answer.type === 'mc' || answer.type === 'tf')
        ? `التصحيح الآلي: ${answer.autoScore} من ${answer.maxMarks}`
        : answer.reviewStatus === 'reviewed' ? 'تم تقييمه يدوياً' : 'يتطلب تقييماً يدوياً';
      div.append(question, prompt, responseLabel, response, expectedLabel, expected, autoResult);

      const score = document.createElement('input');
      score.type = 'number';
      score.min = '0';
      score.max = String(answer.maxMarks);
      score.step = '0.25';
      score.value = answer.manualScore !== '' && answer.manualScore !== null ? answer.manualScore : answer.autoScore;
      score.setAttribute('aria-label', `علامة السؤال ${answer.questionId}`);
      const scoreLabel = document.createElement('label');
      scoreLabel.textContent = `العلامة النهائية لهذا السؤال (من 0 إلى ${answer.maxMarks})`;
      scoreLabel.appendChild(score);
      const reason = document.createElement('input');
      reason.placeholder = 'سبب التقييم أو تعديل العلامة';
      reason.setAttribute('aria-label', `سبب تقييم السؤال ${answer.questionId}`);
      const save = document.createElement('button');
      save.className = 'secondary-button';
      save.type = 'button';
      save.textContent = 'حفظ تقييم السؤال';
      const feedback = document.createElement('span');
      feedback.setAttribute('role', 'status');
      const canReview = result.attempt.status === 'submitted' && !result.attempt.published;
      score.disabled = !canReview;
      reason.disabled = !canReview;
      save.disabled = !canReview;
      save.addEventListener('click', async () => {
        feedback.textContent = '';
        if (!reason.value.trim()) { feedback.textContent = 'اكتب سبب التقييم.'; return; }
        if (!Number.isFinite(Number(score.value)) || Number(score.value) < 0 || Number(score.value) > answer.maxMarks) {
          feedback.textContent = `أدخل علامة بين 0 و${answer.maxMarks}.`;
          return;
        }
        try {
          const corrected = await api('overrideScore', { answerId: answer.answerId, manualScore: Number(score.value), reason: reason.value });
          if (!corrected.ok) throw new Error(corrected.error);
          await loadDashboard();
          await viewAttempt(attempt);
        } catch (error) {
          feedback.textContent = error.message;
        }
      });
      div.append(scoreLabel, reason, save, feedback);
      section.appendChild(div);
    });

    const publishStatus = document.createElement('p');
    publishStatus.setAttribute('role', 'status');
    if (result.attempt.published) {
      publishStatus.textContent = 'تم اعتماد ونشر العلامة.';
      section.appendChild(publishStatus);
    } else if (result.attempt.status === 'submitted') {
      const publish = document.createElement('button');
      publish.className = 'primary-button';
      publish.type = 'button';
      publish.textContent = 'اعتماد العلامة ونشرها';
      publish.disabled = result.attempt.pendingReviews > 0;
      publish.addEventListener('click', async () => {
        publishStatus.textContent = '';
        try {
          const published = await api('publishResults', { attemptId: result.attempt.attemptId });
          if (!published.ok) throw new Error(published.error);
          await loadDashboard();
          await viewAttempt(attempt);
        } catch (error) {
          publishStatus.textContent = error.message;
        }
      });
      section.append(publish, publishStatus);
      if (result.attempt.pendingReviews > 0) publishStatus.textContent = 'قيّم جميع الإجابات العملية أولاً ليتاح اعتماد العلامة.';
    } else {
      publishStatus.textContent = 'ستظهر الدرجات بعد أن يسلّم الطالب الامتحان.';
      section.appendChild(publishStatus);
    }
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
  loadDashboard().then(loaded => {
    if (loaded) {
      el('teacherLogin').classList.add('hidden');
      el('dashboard').classList.remove('hidden');
    } else {
      token = '';
      sessionStorage.removeItem('teacherSessionToken');
      el('teacherLoginError').textContent = 'انتهت صلاحية الجلسة؛ سجّل الدخول من جديد.';
      el('teacherLogin').classList.remove('hidden');
      el('dashboard').classList.add('hidden');
    }
  });
}
