const API_URL = window.EXAM_API_URL || '';

const state = {
  publicData: null,
  student: null,
  attempt: null,
  model: null,
  questions: [],
  answers: {},
  currentIndex: 0,
  timerId: null,
  saveTimer: null,
  lastSaved: null,
};

function el(id) { return document.getElementById(id); }
function show(id) { el(id).classList.remove('hidden'); }
function hide(id) { el(id).classList.add('hidden'); }

async function api(action, payload = {}) {
  if (!API_URL) throw new Error('لم يتم ضبط عنوان Google Apps Script بعد.');
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload }),
  });
  if (!response.ok) throw new Error('تعذر الاتصال بالخادم.');
  return response.json();
}

async function loadPublicData() {
  const response = await fetch('questions-public.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('تعذر تحميل أسئلة الامتحان.');
  state.publicData = await response.json();
}

function optionButtons(question) {
  const options = [...question.options];
  const model = state.model && state.model.id;
  const modelOrder = { A: 0, B: 1, C: 2, D: 3, E: 4 };
  const offset = modelOrder[model] || 0;
  if (offset) {
    const rotation = offset % options.length;
    for (let i = 0; i < rotation; i++) options.push(options.shift());
  }
  return options;
}

function escapeHtml(value) {
  const node = document.createElement('span');
  node.textContent = String(value ?? '');
  return node.innerHTML;
}

function renderQuestionNav() {
  const nav = el('questionNav');
  nav.innerHTML = '';
  state.questions.forEach((question, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = index + 1;
    button.className = state.answers[question.id] !== undefined ? 'answered' : '';
    if (index === state.currentIndex) button.classList.add('active');
    button.addEventListener('click', () => { state.currentIndex = index; renderQuestion(); });
    nav.appendChild(button);
  });
}

function renderQuestion() {
  const question = state.questions[state.currentIndex];
  if (!question) return;
  el('questionNumber').textContent = `السؤال ${state.currentIndex + 1} من ${state.questions.length}`;
  el('questionMarks').textContent = question.mark === 1 ? 'علامة واحدة' : `${question.mark} علامات`;
  el('questionStem').textContent = question.stem;

  const area = el('answerArea');
  area.innerHTML = '';

  if (question.type === 'mc') {
    const wrap = document.createElement('div');
    wrap.className = 'answer-options';
    optionButtons(question).forEach((option, index) => {
      const label = document.createElement('label');
      label.className = 'answer-option' + (state.answers[question.id] === option ? ' selected' : '');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = question.id;
      input.checked = state.answers[question.id] === option;
      input.addEventListener('change', () => setAnswer(question.id, option));
      label.append(input, document.createTextNode(option));
      wrap.appendChild(label);
    });
    area.appendChild(wrap);
  } else if (question.type === 'tf') {
    const wrap = document.createElement('div');
    wrap.className = 'answer-options';
    [['صح', true], ['خطأ', false]].forEach(([labelText, value]) => {
      const label = document.createElement('label');
      label.className = 'answer-option' + (state.answers[question.id] === value ? ' selected' : '');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = question.id;
      input.checked = state.answers[question.id] === value;
      input.addEventListener('change', () => setAnswer(question.id, value));
      label.append(input, document.createTextNode(labelText));
      wrap.appendChild(label);
    });
    area.appendChild(wrap);
  } else {
    const field = document.createElement('textarea');
    field.className = question.mark >= 4 ? 'analysis-answer' : 'text-answer';
    field.placeholder = 'اكتب إجابتك هنا';
    field.value = state.answers[question.id] || '';
    field.addEventListener('input', () => setAnswer(question.id, field.value));
    area.appendChild(field);
  }

  el('prevQuestion').disabled = state.currentIndex === 0;
  el('nextQuestion').textContent = state.currentIndex === state.questions.length - 1 ? 'المراجعة' : 'التالي';
  renderQuestionNav();
}

function setAnswer(questionId, value) {
  state.answers[questionId] = value;
  renderQuestionNav();
  el('saveStatus').textContent = 'في انتظار الحفظ...';
  el('saveStatus').className = 'save-status saving';
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveAnswers, 700);
}

async function saveAnswers() {
  if (!state.attempt) return;
  el('saveStatus').textContent = 'جارٍ تأكيد الحفظ من الخادم...';
  el('saveStatus').className = 'save-status saving';
  try {
    const result = await api('saveAnswers', { attemptId: state.attempt.attemptId, answers: state.answers });
    if (!result.ok) throw new Error(result.error);
    state.lastSaved = result.savedAt;
    el('saveStatus').textContent = `تم التأكيد من الخادم • ${new Date(state.lastSaved).toLocaleTimeString('ar-JO')}`;
    el('saveStatus').className = 'save-status saved';
  } catch (error) {
    el('saveStatus').textContent = 'فشل الحفظ على الخادم';
    el('saveStatus').className = 'save-status';
  }
}

function updateTimer() {
  if (!state.attempt) return;
  const expires = new Date(state.attempt.expiresAt).getTime();
  const remaining = Math.max(0, Math.floor((expires - Date.now()) / 1000));
  el('timer').textContent = `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
  if (remaining <= 0) {
    clearInterval(state.timerId);
    submitExam(true);
  }
}

function prepareQuestions(modelId) {
  const model = state.publicData.models.find(m => `MODEL-${m.id.charCodeAt(0) - 64}` === modelId);
  if (!model) {
    state.model = { id: 'A', name: 'النموذج أ' };
  } else {
    state.model = model;
  }
  const byId = new Map(state.publicData.questions.map(q => [q.id, q]));
  const practical = new Map(state.publicData.practicalTasks.map(p => [p.id, p]));
  state.questions = [];
  const order = state.model.questionOrder || state.publicData.models[0].questionOrder;
  order.forEach(id => {
    if (byId.has(id)) state.questions.push(byId.get(id));
    if (practical.has(id)) {
      state.questions.push({ id, type: 'practical', mark: 4, stem: practical.get(id).task });
    }
  });
}

async function loginStudent(event) {
  event.preventDefault();
  el('loginError').textContent = '';
  const payload = {
    studentNumber: el('studentNumber').value.trim(),
    fullName: el('fullName').value.trim(),
    pin: el('pin').value,
  };
  if (!/^\d{7,8}$/.test(payload.studentNumber)) {
    el('loginError').textContent = 'رقم الطالب يجب أن يتكون من 7 أو 8 خانات.';
    return;
  }
  try {
    const result = await api('studentLogin', payload);
    if (!result.ok) throw new Error(result.error);
    state.student = result.student;
    el('instructionsName').textContent = `مرحباً ${state.student.full_name}`;
    el('studentSection').textContent = state.student.section || '-';
    hide('loginView'); show('instructionsView');
  } catch (error) {
    el('loginError').textContent = error.message;
  }
}

async function startExam() {
  el('startError').textContent = '';
  try {
    let result = await api('startAttempt', { studentId: state.student.student_id, examId: 'EXAM-2026-DIGITAL' });
    if (!result.ok && result.status === 'active' && result.attemptId) {
      const restored = await api('getAttempt', { attemptId: result.attemptId });
      if (!restored.ok) throw new Error(restored.error);
      result = {
        attemptId: restored.attemptId,
        modelId: restored.modelId,
        modelName: restored.modelId,
        startedAt: restored.startedAt,
        expiresAt: restored.expiresAt,
        remainingSeconds: Math.max(0, Math.floor((new Date(restored.expiresAt).getTime() - Date.now()) / 1000)),
        restoredAnswers: restored.answers,
      };
    } else if (!result.ok) {
      throw new Error(result.error);
    }

    state.attempt = result;
    if (result.restoredAnswers) state.answers = result.restoredAnswers;
    prepareQuestions(result.modelId);
    hide('instructionsView'); show('examView');
    state.currentIndex = 0;
    renderQuestion();
    state.timerId = setInterval(updateTimer, 1000);
  } catch (error) {
    el('startError').textContent = error.message;
  }
}

function renderReview() {
  hide('examView'); show('reviewView');
  const summary = el('reviewSummary');
  summary.innerHTML = '';
  state.questions.forEach((question, index) => {
    const value = state.answers[question.id];
    const row = document.createElement('div');
    row.className = 'review-row';
    row.innerHTML = `<strong>السؤال ${index + 1}</strong><span>${value === undefined || value === '' ? 'غير مجاب' : escapeHtml(typeof value === 'boolean' ? (value ? 'صح' : 'خطأ') : value)}</span>`;
    summary.appendChild(row);
  });
}

async function submitExam(expired = false) {
  if (!state.attempt) return;
  if (!expired && !confirm('هل تريد تسليم الامتحان نهائياً؟ لا يمكن التراجع بعد التأكيد.')) return;
  el('submitError').textContent = '';
  try {
    await saveAnswers();
    const result = await api('submitAttempt', { attemptId: state.attempt.attemptId });
    if (!result.ok) throw new Error(result.error);
    clearInterval(state.timerId);
    hide('examView'); hide('reviewView'); show('successView');
    el('submittedTime').textContent = `وقت التسليم: ${new Date(result.submittedAt).toLocaleString('ar-JO')}`;
  } catch (error) {
    el('submitError').textContent = error.message;
  }
}

el('loginForm').addEventListener('submit', loginStudent);
el('startExamButton').addEventListener('click', startExam);
el('prevQuestion').addEventListener('click', () => { if (state.currentIndex > 0) { state.currentIndex--; renderQuestion(); } });
el('nextQuestion').addEventListener('click', () => { if (state.currentIndex < state.questions.length - 1) { state.currentIndex++; renderQuestion(); } else renderReview(); });
el('reviewButton').addEventListener('click', async () => { await saveAnswers(); renderReview(); });
el('backToExam').addEventListener('click', () => { hide('reviewView'); show('examView'); });
el('submitExam').addEventListener('click', () => submitExam(false));

window.addEventListener('beforeunload', event => {
  if (state.attempt && !el('successView').classList.contains('hidden')) return;
  if (state.attempt) { saveAnswers(); }
});

loadPublicData().catch(error => { el('loginError').textContent = error.message; });
