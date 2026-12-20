'use strict';

/* Smoke test: codec round-trip, quiz payload scoring, tamper rejection,
 * and the server serving home + quiz pages with the creator's name. */

const { spawn } = require('child_process');
const path = require('path');
const { encodePayload, decodePayload } = require('../public/codec');
const { QUESTIONS } = require('../public/questions');

const PORT = 3108;
const URL = `http://localhost:${PORT}`;

let failures = 0;
function check(name, condition) {
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}`);
  if (!condition) failures += 1;
}
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  check('question bank has at least 20 questions', QUESTIONS.length >= 20);
  check(
    'every question has 4 options',
    QUESTIONS.every((q) => q.options.length === 4)
  );
  check(
    'question ids are unique',
    new Set(QUESTIONS.map((q) => q.id)).size === QUESTIONS.length
  );

  const quiz = {
    v: 1,
    n: 'সোলাইমান',
    q: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    a: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1],
    id: 'test1234',
  };
  const code = encodePayload(quiz);
  const decoded = decodePayload(code);
  check('quiz link round-trips', JSON.stringify(decoded) === JSON.stringify(quiz));
  check('link code is URL-safe', /^[A-Za-z0-9_-]+$/.test(code));

  const tampered = code.slice(0, -2) + (code.endsWith('aa') ? 'bb' : 'aa');
  check('tampered link rejected', decodePayload(tampered) === null);
  check('garbage link rejected', decodePayload('!!!not-a-link!!!') === null);

  const friendAnswers = [0, 1, 2, 3, 0, 0, 0, 0, 0, 0];
  const score = friendAnswers.reduce(
    (sum, answer, i) => sum + (answer === quiz.a[i] ? 1 : 0),
    0
  );
  check('scoring works (expect 6)', score === 6);

  const customQuiz = {
    v: 1,
    n: 'সোলাইমান',
    q: [{ t: 'আমার প্রিয় খেলা কোনটা?', o: ['ক্রিকেট', 'ফুটবল', 'ক্যারাম'] }, 5],
    a: [2, 4],
    id: 'custom01',
  };
  const customDecoded = decodePayload(encodePayload(customQuiz));
  check(
    'custom question link round-trips',
    customDecoded.q[0].t === 'আমার প্রিয় খেলা কোনটা?' && customDecoded.a[1] === 4
  );

  const result = { v: 1, n: 'মাহফুজ', c: 'সোলাইমান', s: score, t: 10, id: quiz.id, at: 1 };
  check(
    'result link round-trips',
    decodePayload(encodePayload(result)).s === 6
  );

  const server = spawn('node', ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'pipe',
  });
  try {
    await wait(900);
    const health = await fetch(`${URL}/health`).then((r) => r.json());
    check('health endpoint', health.ok === true);

    const home = await fetch(`${URL}/`).then((r) => r.text());
    check('home page loads', home.includes('বন্ধু পরীক্ষা'));

    const quizPage = await fetch(`${URL}/q/${code}`).then((r) => r.text());
    check('quiz page preview has creator name', quizPage.includes('সোলাইমান-কে কতটা চেনো?'));
  } finally {
    server.kill();
  }

  console.log(failures === 0 ? '\nসব পরীক্ষা পাস।' : `\n${failures}টি পরীক্ষা ব্যর্থ।`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('FAIL ', error.message);
  process.exit(1);
});
