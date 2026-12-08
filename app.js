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

const SCRATCH_BLOCKS = [
  { type: 'green-flag', category: 'event', label: 'عند النقر على العلم الأخضر' },
  { type: 'space-key', category: 'event', label: 'عند ضغط مفتاح المسافة' },
  { type: 'move', category: 'motion', label: 'تحرك خطوات', fields: { steps: ['10', 'عدد الخطوات'] } },
  { type: 'turn', category: 'motion', label: 'استدر درجات', fields: { degrees: ['15', 'الدرجات'] } },
  { type: 'say', category: 'looks', label: 'قل', fields: { message: ['مرحبا', 'النص'] } },
  { type: 'change-size', category: 'looks', label: 'غيّر الحجم بمقدار', fields: { amount: ['10', 'المقدار'] } },
  { type: 'backdrop', category: 'looks', label: 'غيّر الخلفية إلى', fields: { backdrop: ['الخلفية 2', 'الخلفية'] } },
  { type: 'repeat-start', category: 'control', label: 'كرّر مرات', fields: { count: ['4', 'العدد'] } },
  { type: 'repeat-end', category: 'control', label: 'نهاية التكرار' },
  { type: 'wait', category: 'control', label: 'انتظر ثانية', fields: { seconds: ['1', 'الثواني'] } },
  { type: 'if-edge', category: 'control', label: 'إذا كان يلامس الحافة' },
  { type: 'if-variable', category: 'control', label: 'إذا كانت قيمة المتغير ≥', fields: { name: ['النقاط', 'اسم المتغير'], threshold: ['5', 'القيمة'] } },
  { type: 'if-end', category: 'control', label: 'نهاية الشرط' },
  { type: 'set-variable', category: 'variables', label: 'اجعل المتغير', fields: { name: ['النقاط', 'الاسم'], value: ['0', 'القيمة'] } },
  { type: 'change-variable', category: 'variables', label: 'غيّر المتغير بمقدار', fields: { name: ['النقاط', 'الاسم'], amount: ['1', 'المقدار'] } },
  { type: 'play-sound', category: 'sound', label: 'شغّل صوتاً' },
  { type: 'stop', category: 'control', label: 'أوقف البرنامج' },
];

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
  } else if (question.type === 'practical') {
    renderScratchEditor(area, question);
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

function newScratchBlock(type) {
  const definition = SCRATCH_BLOCKS.find(block => block.type === type);
  const values = {};
  Object.keys(definition.fields || {}).forEach(key => { values[key] = definition.fields[key][0]; });
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, type, values };
}

function getPracticalAnswer(questionId) {
  const answer = state.answers[questionId];
  if (answer && typeof answer === 'object' && Array.isArray(answer.blocks)) return answer;
  return {
    blocks: [],
    run: null,
    previousResponse: answer === undefined || answer === '' ? '' : String(answer),
  };
}

function setPracticalAnswer(questionId, answer) {
  answer.run = null;
  state.answers[questionId] = answer;
  renderQuestionNav();
  el('saveStatus').textContent = 'في انتظار الحفظ...';
  el('saveStatus').className = 'save-status saving';
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(saveAnswers, 700);
}

function renderScratchEditor(area, question) {
  const answer = getPracticalAnswer(question.id);
  const editor = document.createElement('div');
  editor.className = 'scratch-editor';
  const hint = document.createElement('p');
  hint.className = 'practical-hint';
  hint.textContent = 'ابنِ برنامجك باختيار اللبنات أو سحبها، ثم اضغط تشغيل لمشاهدة النتيجة على المنصة.';
  area.appendChild(hint);
  if (answer.previousResponse) {
    const previousResponse = document.createElement('p');
    previousResponse.className = 'practical-hint';
    previousResponse.textContent = `إجابتك الكتابية السابقة: ${answer.previousResponse}`;
    area.appendChild(previousResponse);
  }
  editor.innerHTML = `
    <section class="scratch-panel">
      <h3 class="scratch-panel-title">لبنات الأوامر</h3>
      <div class="scratch-palette" aria-label="لبنات البرمجة"></div>
    </section>
    <section class="scratch-panel">
      <h3 class="scratch-panel-title">مساحة البرمجة</h3>
      <div class="scratch-workspace" aria-label="مساحة تركيب البرنامج"></div>
      <div class="scratch-tools">
        <button class="primary-button scratch-run" type="button">▶ تشغيل</button>
        <button class="secondary-button scratch-clear" type="button">مسح البرنامج</button>
      </div>
      <h3 class="scratch-panel-title">منصة العرض</h3>
      <div class="scratch-stage">
        <span class="scratch-variable hidden"></span>
        <span class="scratch-speech hidden"></span>
        <span class="scratch-sprite" aria-label="الكائن">🐱</span>
      </div>
      <p class="scratch-output" aria-live="polite"></p>
    </section>`;
  area.appendChild(editor);

  const palette = editor.querySelector('.scratch-palette');
  const workspace = editor.querySelector('.scratch-workspace');
  const categories = [
    ['event', 'الأحداث'], ['motion', 'الحركة'], ['looks', 'المظاهر'],
    ['control', 'التحكّم'], ['variables', 'المتغيرات'], ['sensing', 'الاستشعار'], ['sound', 'الصوت'],
  ];
  SCRATCH_BLOCKS.forEach(definition => {
    const categoryName = categories.find(item => item[0] === definition.category)?.[1] || '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `scratch-block ${definition.category}`;
    button.textContent = `${categoryName}: ${definition.label}`;
    button.draggable = true;
    button.addEventListener('click', () => addScratchBlock(question.id, definition.type));
    button.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', definition.type));
    palette.appendChild(button);
  });
  workspace.addEventListener('dragover', event => { event.preventDefault(); workspace.classList.add('drag-over'); });
  workspace.addEventListener('dragleave', () => workspace.classList.remove('drag-over'));
  workspace.addEventListener('drop', event => {
    event.preventDefault();
    workspace.classList.remove('drag-over');
    addScratchBlock(question.id, event.dataTransfer.getData('text/plain'));
  });

  function drawWorkspace() {
    workspace.innerHTML = '';
    if (!answer.blocks.length) {
      const empty = document.createElement('p');
      empty.className = 'scratch-workspace-empty';
      empty.textContent = 'اختر لبنة أو اسحبها إلى هنا لبناء برنامجك.';
      workspace.appendChild(empty);
    }
    answer.blocks.forEach((block, index) => {
      const definition = SCRATCH_BLOCKS.find(item => item.type === block.type);
      if (!definition) return;
      const row = document.createElement('div');
      row.className = `workspace-block ${definition.category}`;
      const title = document.createElement('span');
      title.textContent = definition.label;
      row.appendChild(title);
      Object.entries(definition.fields || {}).forEach(([key, field]) => {
        const label = document.createElement('label');
        label.textContent = `${field[1]} `;
        const input = document.createElement('input');
        input.type = 'text';
        input.inputMode = ['steps', 'degrees', 'amount', 'count', 'seconds', 'value', 'threshold'].includes(key) ? 'decimal' : 'text';
        input.setAttribute('aria-label', field[1]);
        input.dataset.field = key;
        input.value = block.values[key] ?? field[0];
        input.addEventListener('input', () => {
          block.values[key] = input.value.slice(0, 50);
          renderStage(editor, emptyScratchRun());
          setPracticalAnswer(question.id, answer);
        });
        label.appendChild(input);
        row.appendChild(label);
      });
      const controls = document.createElement('span');
      controls.className = 'block-controls';
      [['↑', -1, 'تحريك للأعلى'], ['↓', 1, 'تحريك للأسفل'], ['×', 0, 'حذف اللبنة']].forEach(([symbol, offset, description]) => {
        const control = document.createElement('button');
        control.type = 'button';
        control.textContent = symbol;
        control.setAttribute('aria-label', description);
        control.addEventListener('click', () => {
          if (symbol === '×') answer.blocks.splice(index, 1);
          else {
            const newIndex = index + offset;
            if (newIndex < 0 || newIndex >= answer.blocks.length) return;
            [answer.blocks[index], answer.blocks[newIndex]] = [answer.blocks[newIndex], answer.blocks[index]];
          }
          setPracticalAnswer(question.id, answer);
          renderQuestion();
        });
        controls.appendChild(control);
      });
      row.appendChild(controls);
      workspace.appendChild(row);
    });
  }

  function addScratchBlock(questionId, type) {
    if (!SCRATCH_BLOCKS.some(block => block.type === type)) return;
    answer.blocks.push(newScratchBlock(type));
    setPracticalAnswer(questionId, answer);
    renderQuestion();
  }

  editor.querySelector('.scratch-clear').addEventListener('click', () => {
    answer.blocks = [];
    setPracticalAnswer(question.id, answer);
    renderQuestion();
  });
  editor.querySelector('.scratch-run').addEventListener('click', () => {
    answer.run = runScratchProgram(answer.blocks);
    state.answers[question.id] = answer;
    renderStage(editor, answer.run);
    renderQuestionNav();
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveAnswers, 700);
  });
  drawWorkspace();
  if (answer.run) renderStage(editor, answer.run);
}

function emptyScratchRun() {
  return { x: 50, y: 58, direction: 90, size: 100, backdrop: 1, variables: {}, message: '', logs: [], stopped: false, hitEdge: false, ran: false };
}

function runScratchProgram(blocks) {
  const result = { ...emptyScratchRun(), ran: true };
  let operations = 0;
  function log(message) {
    if (result.logs.length < 24) result.logs.push(message);
    else if (result.logs.length === 24) result.logs.push('... تم اختصار سجل التشغيل.');
  }
  function controlEnd(start, endType) {
    let depth = 0;
    const startTypes = blocks[start].type === 'repeat-start'
      ? ['repeat-start']
      : ['if-edge', 'if-variable'];
    for (let i = start + 1; i < blocks.length; i++) {
      if (startTypes.includes(blocks[i].type)) depth++;
      if (blocks[i].type === endType) {
        if (depth === 0) return i;
        depth--;
      }
    }
    return blocks.length;
  }
  function runRange(start, end) {
    for (let i = start; i < end && !result.stopped && operations < 1000; i++) {
      const block = blocks[i];
      const values = block.values || {};
      const number = (key, fallback) => {
        const parsed = Number(values[key]);
        return Number.isFinite(parsed) ? parsed : fallback;
      };
      operations++;
      if (block.type === 'repeat-start') {
        const close = controlEnd(i, 'repeat-end');
        const count = Math.max(0, Math.min(20, Math.floor(number('count', 1))));
        for (let repeat = 0; repeat < count && !result.stopped; repeat++) runRange(i + 1, close);
        i = close;
      } else if (block.type === 'if-edge' || block.type === 'if-variable') {
        const close = controlEnd(i, 'if-end');
        const variable = values.name || Object.keys(result.variables)[0];
        const condition = block.type === 'if-edge'
          ? result.hitEdge
          : Number(result.variables[variable] || 0) >= number('threshold', 0);
        if (condition) runRange(i + 1, close);
        i = close;
      } else if (block.type === 'move') {
        const distance = number('steps', 0) * 0.65;
        const radians = result.direction * Math.PI / 180;
        const rawX = result.x + Math.sin(radians) * distance;
        const rawY = result.y - Math.cos(radians) * distance;
        result.x = Math.max(5, Math.min(95, rawX));
        result.y = Math.max(12, Math.min(82, rawY));
        if (result.x !== rawX || result.y !== rawY) result.hitEdge = true;
        log(`تحرك الكائن ${values.steps || 0} خطوة.`);
      } else if (block.type === 'turn') {
        result.direction = (result.direction + number('degrees', 0)) % 360;
        log(`استدار الكائن ${values.degrees || 0} درجة.`);
      } else if (block.type === 'say') {
        result.message = String(values.message || '');
        log(`قال الكائن: ${result.message}`);
      } else if (block.type === 'change-size') {
        result.size = Math.max(25, Math.min(200, result.size + number('amount', 0)));
        log('تغير حجم الكائن.');
      } else if (block.type === 'backdrop') {
        result.backdrop = 2;
        log(`تغيرت الخلفية إلى ${values.backdrop || 'خلفية أخرى'}.`);
      } else if (block.type === 'set-variable') {
        result.variables[values.name || 'المتغير'] = number('value', 0);
        log(`تم ضبط ${values.name || 'المتغير'} إلى ${result.variables[values.name || 'المتغير']}.`);
      } else if (block.type === 'change-variable') {
        const name = values.name || 'المتغير';
        result.variables[name] = Number(result.variables[name] || 0) + number('amount', 0);
        log(`تغير ${name} إلى ${result.variables[name]}.`);
      } else if (block.type === 'wait') {
        log(`انتظر ${values.seconds || 1} ثانية.`);
      } else if (block.type === 'play-sound') {
        log('تم تشغيل صوت تجريبي.');
      } else if (block.type === 'stop') {
        result.stopped = true;
        log('توقف البرنامج.');
      }
    }
  }
  runRange(0, blocks.length);
  if (operations >= 1000) log('توقف العرض لحماية المتصفح من التكرار غير المحدود.');
  return result;
}

function renderStage(editor, result) {
  const stage = editor.querySelector('.scratch-stage');
  const sprite = stage.querySelector('.scratch-sprite');
  const speech = stage.querySelector('.scratch-speech');
  const variable = stage.querySelector('.scratch-variable');
  const output = editor.querySelector('.scratch-output');
  stage.classList.toggle('backdrop-two', result.backdrop === 2);
  sprite.style.left = `${result.x}%`;
  sprite.style.top = `${result.y}%`;
  sprite.style.fontSize = `${Math.max(20, 36 * result.size / 100)}px`;
  sprite.style.transform = `translate(-50%, -50%) rotate(${result.direction}deg)`;
  speech.textContent = result.message;
  speech.classList.toggle('hidden', !result.message);
  const variableName = Object.keys(result.variables)[0];
  variable.textContent = variableName ? `${variableName}: ${result.variables[variableName]}` : '';
  variable.classList.toggle('hidden', !variableName);
  output.textContent = result.logs.length ? result.logs.join(' ') : result.ran ? 'تم تشغيل البرنامج.' : 'أضف لبنات ثم شغّل البرنامج.';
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
  if (!state.attempt) return false;
  el('saveStatus').textContent = 'جارٍ تأكيد الحفظ من الخادم...';
  el('saveStatus').className = 'save-status saving';
  try {
    const result = await api('saveAnswers', { attemptId: state.attempt.attemptId, answers: state.answers });
    if (!result.ok) throw new Error(result.error);
    state.lastSaved = result.savedAt;
    el('saveStatus').textContent = `تم التأكيد من الخادم • ${new Date(state.lastSaved).toLocaleTimeString('ar-JO')}`;
    el('saveStatus').className = 'save-status saved';
    return true;
  } catch (error) {
    el('saveStatus').textContent = 'فشل الحفظ على الخادم';
    el('saveStatus').className = 'save-status';
    return false;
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
      state.questions.push({ id, type: 'practical', mark: practical.get(id).marks || 4, stem: practical.get(id).task });
    }
  });
}

async function loginStudent(event) {
  event.preventDefault();
  el('loginError').textContent = '';
  const payload = {
    studentNumber: el('studentNumber').value.trim(),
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
    let response = value;
    if (value && typeof value === 'object' && Array.isArray(value.blocks)) {
      response = value.blocks.map(block => {
        const definition = SCRATCH_BLOCKS.find(item => item.type === block.type);
        const fields = Object.values(block.values || {}).filter(item => item !== '');
        return `${definition ? definition.label : block.type}${fields.length ? ` (${fields.join('، ')})` : ''}`;
      }).join(' ← ') || value.previousResponse || 'لم تُضف لبنات';
      if (value.run?.ran) response += ' — تم تشغيل البرنامج';
    } else if (typeof value === 'boolean') {
      response = value ? 'صح' : 'خطأ';
    }
    const row = document.createElement('div');
    row.className = 'review-row';
    row.innerHTML = `<strong>السؤال ${index + 1}</strong><span>${value === undefined || value === '' ? 'غير مجاب' : escapeHtml(response)}</span>`;
    summary.appendChild(row);
  });
}

async function submitExam(expired = false) {
  if (!state.attempt) return;
  if (!expired && !confirm('هل تريد تسليم الامتحان نهائياً؟ لا يمكن التراجع بعد التأكيد.')) return;
  el('submitError').textContent = '';
  try {
    if (!await saveAnswers()) throw new Error('تعذر حفظ الإجابات الأخيرة؛ تحقق من الاتصال ثم أعد المحاولة.');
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
