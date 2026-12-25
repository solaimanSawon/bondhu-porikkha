'use strict';

/* বন্ধু পরীক্ষা — ব্রাউজারের দিক।
 * পর্দা: হোম -> প্রশ্ন বাছাই -> নিজের উত্তর -> লিংক শেয়ার
 *        লিংক খুললে: বন্ধুর নাম -> উত্তর -> ফলাফল -> নিজের পরীক্ষা বানাও
 *        ফলাফলের লিংক খুললে: স্কোর + নিজের ব্রাউজারে জমা তালিকা
 * কুইজের তথ্য লিংকের ভেতরে (codec.js), সার্ভারে কিছু জমা থাকে না। */

const app = document.getElementById('app');
const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const QUIZ_SIZE = 10;

const bn = (value) => String(value).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)]);

// Umami ট্র্যাকিং: শুধু ঘটনার নাম যায়, নাম/উত্তর/স্কোর কখনো নয়।
// লাইভ ডোমেইন ছাড়া (লোকাল/আয়না সাইটে) কিছুই পাঠানো হয় না।
function trackEvent(name) {
  try {
    if (
      location.hostname === 'bondhu-porikkha.vercel.app' &&
      window.umami &&
      typeof window.umami.track === 'function'
    ) {
      window.umami.track(name);
    }
  } catch {
    /* ট্র্যাকিং ব্যর্থ হলেও সাইট চলবে */
  }
}
// প্রশ্নের রেফারেন্স দুই রকম: ভান্ডারের প্রশ্ন হলে সংখ্যা (id),
// নিজের বানানো প্রশ্ন বা নিজের যোগ করা বিকল্প থাকলে { t: প্রশ্ন, o: [বিকল্প...] }
const resolveQuestion = (ref) => {
  if (typeof ref === 'number') return QUESTIONS.find((q) => q.id === ref) || null;
  if (ref && typeof ref.t === 'string' && Array.isArray(ref.o)) {
    return { text: ref.t, options: ref.o };
  }
  return null;
};

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

let toastTimer = null;
function toast(message) {
  let node = document.querySelector('.toast');
  if (!node) {
    node = el('div', 'toast');
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove('show'), 2200);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    trackEvent('link_copied');
    toast('লিংক কপি হয়েছে!');
  } catch {
    toast('কপি হয়নি, লিংকটা ধরে কপি করুন');
  }
}

function shareLinks(url, text) {
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text + '\n' + url)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
  };
}

function shareRow(url, text) {
  const links = shareLinks(url, text);
  const row = el('div', 'share-row');
  const wa = el('a', 'share-btn whatsapp', 'হোয়াটসঅ্যাপে পাঠান');
  wa.href = links.whatsapp;
  wa.target = '_blank';
  wa.rel = 'noopener';
  wa.addEventListener('click', () => trackEvent('share_whatsapp'));
  const fb = el('a', 'share-btn facebook', 'ফেসবুকে শেয়ার');
  fb.href = links.facebook;
  fb.target = '_blank';
  fb.rel = 'noopener';
  fb.addEventListener('click', () => trackEvent('share_facebook'));
  row.append(wa, fb);
  return row;
}

function linkBox(url) {
  const box = el('div', 'link-box');
  const input = document.createElement('input');
  input.type = 'text';
  input.readOnly = true;
  input.value = url;
  input.addEventListener('click', () => input.select());
  const button = el('button', 'copy-btn', 'কপি');
  button.type = 'button';
  button.addEventListener('click', () => copyText(url));
  box.append(input, button);
  return box;
}

// ---------------------------------------------------------------------------
// হোম: নিজের পরীক্ষা বানানো শুরু
// ---------------------------------------------------------------------------
function showHome() {
  app.innerHTML = '';
  const h1 = el('h1');
  h1.append('বন্ধুরা তোমাকে ', el('span', 'highlight', 'কতটা চেনে?'));
  const sub = el(
    'p',
    'subtitle',
    'নিজের সম্পর্কে ১০টা প্রশ্নের উত্তর দাও, লিংকটা বন্ধুদের পাঠাও। দেখো কে তোমাকে সবচেয়ে ভালো চেনে!'
  );

  const label = el('label', 'field-label', 'তোমার নাম');
  label.htmlFor = 'creator-name';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'creator-name';
  input.maxLength = 40;
  input.placeholder = 'আপনার নাম লিখুন';
  input.value = localStorage.getItem('bondhu-name') || '';

  const start = el('button', 'primary-btn', 'পরীক্ষা বানানো শুরু করি →');
  start.type = 'button';
  const syncStart = () => {
    start.disabled = !input.value.trim();
  };
  input.addEventListener('input', syncStart);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && input.value.trim()) start.click();
  });
  syncStart();
  start.addEventListener('click', () => {
    const name = input.value.trim().slice(0, 40);
    localStorage.setItem('bondhu-name', name);
    trackEvent('create_started');
    showPickQuestions(name);
  });

  const steps = el('div', 'steps');
  for (const [icon, text] of [
    ['✍️', '১০ প্রশ্নের উত্তর দাও'],
    ['🔗', 'লিংক বন্ধুদের পাঠাও'],
    ['🏆', 'কে কত পেল দেখো'],
  ]) {
    const step = el('div', 'step');
    step.append(el('b', '', icon), document.createTextNode(text));
    steps.appendChild(step);
  }

  app.append(h1, sub, label, input, start, steps);

  const board = loadBoard();
  if (board.length) {
    const boardBtn = el('button', 'ghost-btn', 'আমার বন্ধুদের ফলাফলের তালিকা দেখি');
    boardBtn.type = 'button';
    boardBtn.addEventListener('click', () => showBoard());
    app.appendChild(boardBtn);
  }
}

// ---------------------------------------------------------------------------
// প্রশ্ন বাছাই
// ---------------------------------------------------------------------------
function showPickQuestions(name) {
  app.innerHTML = '';
  const selected = new Set(
    [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, QUIZ_SIZE).map((q) => q.id)
  );
  const customQuestions = []; // { key, t, o }
  let customSeq = 0;

  app.append(
    el('h2', '', 'কোন ১০টা প্রশ্ন থাকবে?'),
    el('p', 'subtitle', 'আমরা ১০টা বেছে দিয়েছি। চাইলে বদলে নাও, নিজের প্রশ্নও যোগ করতে পারো — মোট ঠিক ১০টাই রাখতে হবে।')
  );
  const count = el('p', 'pick-count');
  const list = el('div', 'pick-list');
  const next = el('button', 'primary-btn', 'এবার আমার উত্তর দিই →');
  next.type = 'button';

  const sync = () => {
    count.innerHTML = '';
    count.append('বাছাই হয়েছে ', el('b', '', bn(selected.size)), ' / ' + bn(QUIZ_SIZE) + 'টা');
    next.disabled = selected.size !== QUIZ_SIZE;
  };

  const renderList = () => {
    list.innerHTML = '';
    const entries = [
      ...customQuestions.map((q) => ({ key: q.key, text: q.t, custom: true })),
      ...QUESTIONS.map((q) => ({ key: q.id, text: q.text, custom: false })),
    ];
    for (const entry of entries) {
      const item = el('button', 'pick-item' + (selected.has(entry.key) ? ' selected' : ''));
      item.type = 'button';
      const tick = el('span', 'tick', selected.has(entry.key) ? '✓' : '');
      const label = el('span', '', entry.text);
      if (entry.custom) label.append(' ', el('span', 'custom-tag', '(নিজের প্রশ্ন)'));
      item.append(tick, label);
      item.addEventListener('click', () => {
        if (selected.has(entry.key)) selected.delete(entry.key);
        else if (selected.size < QUIZ_SIZE) selected.add(entry.key);
        else toast('আগে একটা বাদ দাও, মোট ১০টাই রাখা যাবে');
        renderList();
        sync();
      });
      list.appendChild(item);
    }
  };

  // নিজের প্রশ্ন যোগ করার ঘর
  const customBox = el('div', 'custom-box');
  customBox.appendChild(el('h3', '', '✍️ নিজের প্রশ্ন যোগ করো'));
  const qInput = document.createElement('input');
  qInput.type = 'text';
  qInput.maxLength = 120;
  qInput.placeholder = 'তোমার প্রশ্ন লেখো, যেমন: আমার প্রিয় খেলা কোনটা?';
  customBox.appendChild(qInput);
  const optionInputs = [];
  for (let i = 0; i < 4; i += 1) {
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 60;
    input.placeholder = `বিকল্প ${bn(i + 1)}${i < 2 ? ' (অবশ্যই)' : ' (ইচ্ছে হলে)'}`;
    optionInputs.push(input);
    customBox.appendChild(input);
  }
  const addCustom = el('button', 'ghost-btn', 'প্রশ্নটা যোগ করি');
  addCustom.type = 'button';
  addCustom.addEventListener('click', () => {
    const text = qInput.value.trim();
    const options = optionInputs.map((input) => input.value.trim()).filter(Boolean);
    if (!text) return toast('আগে প্রশ্নটা লেখো');
    if (options.length < 2) return toast('কমপক্ষে ২টা বিকল্প দাও');
    if (new Set(options).size !== options.length) return toast('বিকল্পগুলো আলাদা আলাদা দাও');
    customSeq += 1;
    const key = `custom-${customSeq}`;
    customQuestions.unshift({ key, t: text, o: options });
    if (selected.size >= QUIZ_SIZE) {
      // জায়গা করতে শেষের একটা ভান্ডারের প্রশ্ন বাদ দাও
      const removable = [...selected].reverse().find((k) => typeof k === 'number');
      if (removable !== undefined) selected.delete(removable);
    }
    selected.add(key);
    qInput.value = '';
    optionInputs.forEach((input) => { input.value = ''; });
    renderList();
    sync();
    toast('নিজের প্রশ্ন যোগ হয়েছে!');
    list.scrollTop = 0;
  });
  customBox.appendChild(addCustom);

  next.addEventListener('click', () => {
    const refs = [
      ...customQuestions.filter((q) => selected.has(q.key)).map((q) => ({ t: q.t, o: [...q.o] })),
      ...QUESTIONS.filter((q) => selected.has(q.id)).map((q) => q.id),
    ];
    showAnswerQuestions({
      title: (index) => `প্রশ্ন ${bn(index + 1)} / ${bn(QUIZ_SIZE)} — তোমার নিজের উত্তর`,
      refs,
      allowAddOption: true,
      onDone: (answers) => showShareLink(name, refs, answers),
    });
  });

  const back = el('button', 'ghost-btn', '← পেছনে যাই');
  back.type = 'button';
  back.addEventListener('click', showHome);

  app.append(count, list, customBox, next, back);
  renderList();
  sync();
}

// ---------------------------------------------------------------------------
// একটা একটা করে প্রশ্নের উত্তর (বানানো ব্যক্তি ও বন্ধু দুজনের জন্যই)
// ---------------------------------------------------------------------------
function showAnswerQuestions({ title, refs, onDone, revealAnswers, allowAddOption }) {
  const answers = [];
  let index = 0;

  const render = () => {
    app.innerHTML = '';
    const question = resolveQuestion(refs[index]);

    const progressWrap = el('div', 'progress-wrap');
    progressWrap.appendChild(el('p', 'progress-text', title(index)));
    const bar = el('div', 'progress-bar');
    const fill = el('div', 'progress-fill');
    fill.style.width = `${(index / refs.length) * 100}%`;
    bar.appendChild(fill);
    progressWrap.appendChild(bar);

    app.append(progressWrap, el('h2', '', question.text));

    const options = el('div', 'options');
    question.options.forEach((option, optionIndex) => {
      const button = el('button', 'option-btn', option);
      button.type = 'button';
      button.addEventListener('click', () => {
        answers[index] = optionIndex;
        if (revealAnswers) {
          const correct = revealAnswers[index] === optionIndex;
          button.classList.add(correct ? 'correct' : 'wrong');
          if (!correct) {
            options.children[revealAnswers[index]].classList.add('correct');
          }
          [...options.children].forEach((child) => {
            child.disabled = true;
          });
          setTimeout(advance, 900);
        } else {
          advance();
        }
      });
      options.appendChild(button);
    });
    app.appendChild(options);

    if (allowAddOption) {
      const row = el('div', 'add-option-row');
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 60;
      input.placeholder = 'আমার উত্তর এগুলোর মধ্যে নেই, নিজে লিখি...';
      const add = el('button', 'copy-btn', 'যোগ করে উত্তর দিই');
      add.type = 'button';
      add.addEventListener('click', () => {
        const value = input.value.trim();
        if (!value) return toast('আগে তোমার উত্তরটা লেখো');
        if (question.options.includes(value)) return toast('এই বিকল্পটা আগেই আছে, ওটাই বেছে নাও');
        // নিজের বিকল্পসহ প্রশ্নটা লিংকের ভেতরে যাবে
        refs[index] = { t: question.text, o: [...question.options, value] };
        answers[index] = question.options.length;
        advance();
      });
      row.append(input, add);
      app.appendChild(row);
    }
  };

  const advance = () => {
    index += 1;
    if (index < refs.length) render();
    else onDone(answers);
  };

  render();
}

// ---------------------------------------------------------------------------
// লিংক তৈরি ও শেয়ার
// ---------------------------------------------------------------------------
function showShareLink(name, refs, answers) {
  const payload = {
    v: 1,
    n: name,
    q: refs,
    a: answers,
    id: Math.random().toString(36).slice(2, 10),
  };
  const url = `${location.origin}/q/${encodePayload(payload)}`;
  localStorage.setItem('bondhu-my-quiz', url);
  trackEvent('quiz_created');

  app.innerHTML = '';
  app.append(
    el('h2', 'center', 'তোমার পরীক্ষা তৈরি! 🎉'),
    el(
      'p',
      'subtitle center',
      'এই লিংকটা বন্ধুদের পাঠাও। তারা উত্তর দিয়ে ফলাফলের লিংক তোমাকে ফেরত পাঠাবে, সেটা খুললেই তালিকায় জমা হবে।'
    ),
    linkBox(url),
    shareRow(url, `${name}-কে কতটা চেনো? ১০ প্রশ্নের বন্ধু পরীক্ষা দাও, দেখো কত পাও!`)
  );

  const preview = el('button', 'ghost-btn', 'বন্ধুর চোখে দেখি');
  preview.type = 'button';
  preview.addEventListener('click', () => {
    location.href = url;
  });
  const boardBtn = el('button', 'ghost-btn', 'ফলাফলের তালিকা');
  boardBtn.type = 'button';
  boardBtn.addEventListener('click', () => showBoard());
  app.append(preview, boardBtn);
}

// ---------------------------------------------------------------------------
// বন্ধু লিংক খুললে
// ---------------------------------------------------------------------------
function showFriendStart(payload) {
  app.innerHTML = '';
  const creator = payload.n;
  const h1 = el('h1');
  h1.append(el('span', 'highlight', creator), '-কে কতটা চেনো?');
  const sub = el(
    'p',
    'subtitle',
    `${creator}-এর বানানো ১০টা প্রশ্ন। ঠিক উত্তর দিলে পয়েন্ট, শেষে দেখবে তুমি কতটা ভালো বন্ধু!`
  );
  const label = el('label', 'field-label', 'তোমার নাম');
  label.htmlFor = 'friend-name';
  const input = document.createElement('input');
  input.type = 'text';
  input.id = 'friend-name';
  input.maxLength = 40;
  input.placeholder = 'তোমার নাম লেখো';
  input.value = localStorage.getItem('bondhu-name') || '';

  const start = el('button', 'primary-btn', 'পরীক্ষা শুরু করি →');
  start.type = 'button';
  const syncStart = () => {
    start.disabled = !input.value.trim();
  };
  input.addEventListener('input', syncStart);
  syncStart();
  start.addEventListener('click', () => {
    const friendName = input.value.trim().slice(0, 40);
    localStorage.setItem('bondhu-name', friendName);
    trackEvent('quiz_started');
    showAnswerQuestions({
      title: (index) => `প্রশ্ন ${bn(index + 1)} / ${bn(payload.q.length)}`,
      refs: payload.q,
      revealAnswers: payload.a,
      onDone: (answers) => showResult(payload, friendName, answers),
    });
  });

  const own = el('button', 'ghost-btn', 'আমার নিজের পরীক্ষা বানাই');
  own.type = 'button';
  own.addEventListener('click', () => {
    history.pushState(null, '', '/');
    showHome();
  });

  app.append(h1, sub, label, input, start, own);
}

function verdictFor(score, total) {
  const ratio = score / total;
  if (ratio === 1) return 'অবিশ্বাস্য! তুমি ওকে নিজের চেয়েও ভালো চেনো! 🏆';
  if (ratio >= 0.8) return 'দারুণ! তুমি সত্যিকারের কাছের বন্ধু! 🎉';
  if (ratio >= 0.6) return 'ভালোই চেনো, আরেকটু আড্ডা দিলেই পাকা বন্ধু! 😊';
  if (ratio >= 0.4) return 'মোটামুটি চেনো, আরও সময় কাটাও একসঙ্গে! 🙂';
  return 'এ তো প্রায় অচেনা! আড্ডা বাড়াও, তারপর আবার পরীক্ষা দাও! 😅';
}

function showResult(payload, friendName, answers) {
  trackEvent('quiz_completed');
  const score = answers.reduce(
    (sum, answer, i) => sum + (answer === payload.a[i] ? 1 : 0),
    0
  );
  const total = payload.q.length;
  const resultPayload = {
    v: 1,
    n: friendName,
    c: payload.n,
    s: score,
    t: total,
    id: payload.id,
    at: Date.now(),
  };
  const resultUrl = `${location.origin}/r/${encodePayload(resultPayload)}`;

  app.innerHTML = '';
  const circle = el('div', 'score-circle');
  circle.style.setProperty('--pct', String(Math.round((score / total) * 100)));
  const inner = el('div', 'score-inner');
  inner.append(
    el('span', 'score-num', bn(score)),
    el('span', 'score-of', `${bn(total)}-এর মধ্যে`)
  );
  circle.appendChild(inner);

  app.append(
    el('h2', 'center', `${friendName}, তোমার ফলাফল`),
    circle,
    el('p', 'verdict', verdictFor(score, total)),
    el(
      'p',
      'subtitle center',
      `ফলাফলের লিংকটা ${payload.n}-কে পাঠিয়ে দাও, ওর তালিকায় তোমার নাম উঠবে।`
    ),
    linkBox(resultUrl),
    shareRow(
      resultUrl,
      `${payload.n}, তোমার বন্ধু পরীক্ষায় আমি ${bn(score)}/${bn(total)} পেয়েছি!`
    )
  );

  const cardBtn = el('button', 'ghost-btn', 'স্কোরের ছবি ডাউনলোড করি');
  cardBtn.type = 'button';
  cardBtn.addEventListener('click', () => downloadScoreCard(payload.n, friendName, score, total));
  app.appendChild(cardBtn);

  const own = el('button', 'primary-btn teal', 'এবার আমার পরীক্ষা বানাই →');
  own.type = 'button';
  own.addEventListener('click', () => {
    history.pushState(null, '', '/');
    showHome();
  });
  app.appendChild(own);

  const review = el('div', 'review');
  review.appendChild(el('h2', '', 'কোনটা ঠিক, কোনটা ভুল'));
  payload.q.forEach((questionId, i) => {
    const question = resolveQuestion(questionId);
    const correct = answers[i] === payload.a[i];
    const item = el('div', 'review-item');
    item.appendChild(el('div', 'q', `${bn(i + 1)}. ${question.text}`));
    const line = el('div');
    if (correct) {
      line.append(el('span', 'ok', `✓ ${question.options[answers[i]]}`));
    } else {
      line.append(
        el('span', 'bad', `✗ তুমি: ${question.options[answers[i]]}`),
        document.createTextNode('  ·  '),
        el('span', 'ok', `ঠিক: ${question.options[payload.a[i]]}`)
      );
    }
    item.appendChild(line);
    review.appendChild(item);
  });
  app.appendChild(review);
}

// স্কোরের ছবি (ফেসবুকে শেয়ারের জন্য)
function downloadScoreCard(creator, friendName, score, total) {
  trackEvent('score_card_downloaded');
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fff7ed';
  ctx.fillRect(0, 0, 1080, 1080);
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(540, 430, 230, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(540, 430, 185, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#2b1a12';
  ctx.font = '700 150px "Hind Siliguri", sans-serif';
  ctx.fillText(`${bn(score)}/${bn(total)}`, 540, 490);
  ctx.font = '600 54px "Hind Siliguri", sans-serif';
  ctx.fillText(`${friendName} পেয়েছে`, 540, 170);
  ctx.font = '500 48px "Hind Siliguri", sans-serif';
  ctx.fillStyle = '#8a6f5f';
  ctx.fillText(`${creator}-এর বন্ধু পরীক্ষায়`, 540, 245);
  ctx.font = '700 58px "Hind Siliguri", sans-serif';
  ctx.fillStyle = '#f43f5e';
  ctx.fillText('বন্ধু পরীক্ষা', 540, 800);
  ctx.font = '500 40px "Hind Siliguri", sans-serif';
  ctx.fillStyle = '#8a6f5f';
  ctx.fillText(location.host, 540, 875);

  const link = document.createElement('a');
  link.download = 'bondhu-porikkha-score.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  toast('ছবি ডাউনলোড হচ্ছে!');
}

// ---------------------------------------------------------------------------
// ফলাফলের লিংক ও তালিকা (বানানো ব্যক্তির ব্রাউজারে জমা থাকে)
// ---------------------------------------------------------------------------
function loadBoard() {
  try {
    return JSON.parse(localStorage.getItem('bondhu-board') || '[]');
  } catch {
    return [];
  }
}

function saveToBoard(result) {
  const board = loadBoard();
  const key = `${result.id}|${result.n}|${result.at}`;
  if (!board.some((entry) => entry.key === key)) {
    board.push({ key, name: result.n, score: result.s, total: result.t, at: result.at });
    localStorage.setItem('bondhu-board', JSON.stringify(board));
  }
}

function boardList() {
  const board = loadBoard().sort((a, b) => b.score - a.score || a.at - b.at);
  if (!board.length) {
    return el(
      'p',
      'empty-note',
      'এখনো কারো ফলাফল আসেনি। বন্ধুরা ফলাফলের লিংক পাঠালে সেটা খুললেই এখানে নাম উঠবে।'
    );
  }
  const medals = ['🥇', '🥈', '🥉'];
  const list = el('div', 'board');
  board.forEach((entry, i) => {
    const row = el('div', 'board-row');
    row.append(
      el('span', 'board-rank', medals[i] || bn(i + 1)),
      el('span', 'board-name', entry.name),
      el('span', 'board-score', `${bn(entry.score)}/${bn(entry.total)}`)
    );
    list.appendChild(row);
  });
  return list;
}

function showBoard() {
  app.innerHTML = '';
  app.append(
    el('h2', '', 'কে আমাকে সবচেয়ে ভালো চেনে? 🏆'),
    el('p', 'subtitle', 'এই তালিকা তোমার এই ব্রাউজারেই জমা থাকে।')
  );
  app.appendChild(boardList());

  const myQuiz = localStorage.getItem('bondhu-my-quiz');
  if (myQuiz) {
    app.appendChild(el('p', 'subtitle', 'আরও বন্ধুকে পাঠাতে তোমার লিংক:'));
    app.appendChild(linkBox(myQuiz));
  }
  const home = el('button', 'ghost-btn', 'হোমে ফিরি');
  home.type = 'button';
  home.addEventListener('click', () => {
    history.pushState(null, '', '/');
    showHome();
  });
  app.appendChild(home);
}

function showResultView(result) {
  saveToBoard(result);
  app.innerHTML = '';
  app.append(
    el('h2', 'center', `${result.n} পেয়েছে ${bn(result.s)}/${bn(result.t)}`),
    el('p', 'verdict', verdictFor(result.s, result.t)),
    el('p', 'subtitle center', 'তালিকায় জমা হয়ে গেছে। এখন পর্যন্ত সেরা বন্ধুরা:')
  );
  app.appendChild(boardList());

  const own = el('button', 'primary-btn teal', 'আমার পরীক্ষা বানাই / শেয়ার করি');
  own.type = 'button';
  own.addEventListener('click', () => {
    history.pushState(null, '', '/');
    showHome();
  });
  app.appendChild(own);
}

function showBroken() {
  app.innerHTML = '';
  app.append(
    el('h2', 'center', 'লিংকটা ঠিকমতো আসেনি 😕'),
    el('p', 'subtitle center', 'লিংকটা পুরোটা কপি হয়েছে কি না দেখো, অথবা নিজের পরীক্ষা বানিয়ে ফেলো!')
  );
  const own = el('button', 'primary-btn', 'নিজের পরীক্ষা বানাই →');
  own.type = 'button';
  own.addEventListener('click', () => {
    history.pushState(null, '', '/');
    showHome();
  });
  app.appendChild(own);
}

// ---------------------------------------------------------------------------
// কোন পর্দা দেখাবে তা ঠিক করা
// ---------------------------------------------------------------------------
function route() {
  const quizMatch = location.pathname.match(/^\/q\/(.+)$/);
  const resultMatch = location.pathname.match(/^\/r\/(.+)$/);

  if (quizMatch) {
    const payload = decodePayload(quizMatch[1]);
    const valid =
      payload &&
      typeof payload.n === 'string' &&
      Array.isArray(payload.q) &&
      Array.isArray(payload.a) &&
      payload.q.length === payload.a.length &&
      payload.q.every((ref, i) => {
        const q = resolveQuestion(ref);
        return q && q.options.length >= 2 && payload.a[i] >= 0 && payload.a[i] < q.options.length;
      });
    if (valid) showFriendStart(payload);
    else showBroken();
    return;
  }
  if (resultMatch) {
    const result = decodePayload(resultMatch[1]);
    if (result && typeof result.n === 'string' && typeof result.s === 'number') {
      showResultView(result);
    } else {
      showBroken();
    }
    return;
  }
  showHome();
}

route();
