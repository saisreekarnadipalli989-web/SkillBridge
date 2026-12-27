import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';

process.env.NODE_ENV = 'test';

const { env } = await import('../src/config/env.js');
const { getPool, closePool } = await import('../src/config/db.js');
const { createApp } = await import('../src/app.js');
const { attachSocketServer } = await import('../src/socket.js');
const { runMigrations } = await import('../migrations/runMigrations.js');
const { completeAndSettleSession } = await import('../src/services/sessionService.js');

const app = createApp();
let httpServer;
let socketServer;
let baseUrl;

const futureIso = (hoursAhead) => {
  const d = new Date();
  d.setUTCMinutes(0, 0, 0);
  return new Date(d.getTime() + hoursAhead * 3600 * 1000).toISOString();
};

async function resetTestDb() {
  const pool = getPool();
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  const tables = [
    'messages',
    'conversation_members',
    'conversations',
    'reviews',
    'wallet_transactions',
    'wallets',
    'sessions',
    'matches',
    'availability',
    'user_learning_skills',
    'user_teaching_skills',
    'skills',
    'users',
  ];
  for (const t of tables) {
    await pool.query(`TRUNCATE TABLE ${t}`);
  }
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  await pool.query(
    `INSERT INTO skills (name, category, description) VALUES
       ('Python', 'Programming', 'Python programming'),
       ('React', 'Web', 'React UI development'),
       ('SQL', 'Databases', 'Relational SQL'),
       ('Docker', 'DevOps', 'Containers')`
  );
}

async function getSkillMap() {
  const [rows] = await getPool().query('SELECT id, name FROM skills');
  return Object.fromEntries(rows.map((r) => [r.name, r.id]));
}

async function registerHelper(name, email, password = 'StrongPassword123!') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email, password, timezone: 'UTC' });
  assert.equal(res.status, 201, `Register failed for ${email}: ${JSON.stringify(res.body)}`);
  return {
    token: res.body.data.token,
    user: res.body.data.user,
  };
}

describe('SkillBridge Full-Stack API, Concurrency & Security Suite', () => {
  let skills;
  let alice; // teaches Python, learns React
  let bob; // teaches React, learns Python (RECIPROCAL with Alice)
  let carol; // teaches SQL, learns Python (ONE-WAY with Alice — NOT reciprocal!)
  let dave; // outsider for IDOR tests, also teaches Docker, learns React

  before(async () => {
    await runMigrations({ database: env.db.database, verbose: false });
    await resetTestDb();
    skills = await getSkillMap();

    httpServer = http.createServer(app);
    socketServer = attachSocketServer(httpServer);
    app.locals.io = socketServer;
    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const addr = httpServer.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (socketServer) socketServer.close();
    if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
    await closePool();
  });

  it('health endpoint confirms live MySQL connection', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.database, 'connected');
  });

  it('handles registration, duplicate email, login, invalid password, expired & invalid JWT', async () => {
    alice = await registerHelper('Alice Mentor', 'alice@test.local');
    bob = await registerHelper('Bob Builder', 'bob@test.local');
    carol = await registerHelper('Carol OneWay', 'carol@test.local');
    dave = await registerHelper('Dave Outsider', 'dave@test.local');

    // Duplicate email rejected
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice Clone', email: 'alice@test.local', password: 'Password123!' });
    assert.equal(dup.status, 409);

    // Valid login
    const okLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@test.local', password: 'StrongPassword123!' });
    assert.equal(okLogin.status, 200);
    assert.ok(okLogin.body.data.token);

    // Invalid password
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@test.local', password: 'WrongPassword!' });
    assert.equal(badLogin.status, 401);

    // Missing token
    const missing = await request(app).get('/api/users/me');
    assert.equal(missing.status, 401);

    // Tampered token
    const invalid = await request(app)
      .get('/api/users/me')
      .set('Authorization', 'Bearer not.a.real.jwt');
    assert.equal(invalid.status, 401);

    // Expired token
    const expiredToken = jwt.sign({ email: alice.user.email }, env.jwt.secret, {
      algorithm: 'HS256',
      subject: String(alice.user.id),
      expiresIn: -10,
    });
    const expired = await request(app)
      .get('/api/users/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expired.status, 401);
    assert.equal(expired.body.error.code, 'AUTH_EXPIRED');

    // Spoofing user_id in profile PATCH body cannot modify another user
    const spoof = await request(app)
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ user_id: bob.user.id, headline: 'Alice Backend Engineer', bio: 'Building APIs and teaching Python cleanly.' });
    assert.equal(spoof.status, 200);
    assert.equal(spoof.body.data.id, alice.user.id);

    const bobMe = await request(app).get('/api/users/me').set('Authorization', `Bearer ${bob.token}`);
    assert.equal(bobMe.body.data.headline, null);
  });

  it('manages skills via junction tables and rejects duplicate user-skill entries', async () => {
    // Reject duplicate skill in teaching list
    const dupTeach = await request(app)
      .put('/api/users/me/teaching-skills')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        skills: [
          { skillId: skills.Python, proficiencyLevel: 'EXPERT' },
          { skillId: skills.Python, proficiencyLevel: 'ADVANCED' },
        ],
      });
    assert.equal(dupTeach.status, 400);
    assert.equal(dupTeach.body.error.code, 'DUPLICATE_SKILL');

    // Valid skills setup
    await request(app)
      .put('/api/users/me/teaching-skills')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ skills: [{ skillId: skills.Python, proficiencyLevel: 'EXPERT' }] })
      .expect(200);
    await request(app)
      .put('/api/users/me/learning-skills')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ skills: [{ skillId: skills.React, targetLevel: 'INTERMEDIATE' }] })
      .expect(200);

    await request(app)
      .put('/api/users/me/teaching-skills')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ skills: [{ skillId: skills.React, proficiencyLevel: 'ADVANCED' }] })
      .expect(200);
    await request(app)
      .put('/api/users/me/learning-skills')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ skills: [{ skillId: skills.Python, targetLevel: 'INTERMEDIATE' }] })
      .expect(200);

    // Carol is ONE-WAY only (teaches SQL, wants Python; Alice doesn't want SQL!)
    await request(app)
      .put('/api/users/me/teaching-skills')
      .set('Authorization', `Bearer ${carol.token}`)
      .send({ skills: [{ skillId: skills.SQL, proficiencyLevel: 'EXPERT' }] })
      .expect(200);
    await request(app)
      .put('/api/users/me/learning-skills')
      .set('Authorization', `Bearer ${carol.token}`)
      .send({ skills: [{ skillId: skills.Python, targetLevel: 'BEGINNER' }] })
      .expect(200);
  });

  it('validates availability windows, overlaps, and back-to-back slots', async () => {
    const start1 = futureIso(24);
    const end1 = futureIso(26);

    // Invalid range (end <= start)
    const badRange = await request(app)
      .post('/api/availability')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ startTime: end1, endTime: start1 });
    assert.equal(badRange.status, 400);

    const w1 = await request(app)
      .post('/api/availability')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ startTime: start1, endTime: end1, label: 'Window 1' });
    assert.equal(w1.status, 201);

    // Overlapping rejected
    const overlap = await request(app)
      .post('/api/availability')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ startTime: futureIso(25), endTime: futureIso(27) });
    assert.equal(overlap.status, 409);

    // Back-to-back allowed! [26, 28) does not overlap [24, 26)
    const adjacent = await request(app)
      .post('/api/availability')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ startTime: futureIso(26), endTime: futureIso(28), label: 'Adjacent' });
    assert.equal(adjacent.status, 201);

    // IDOR: Bob cannot edit or delete Alice's availability
    const idorPatch = await request(app)
      .patch(`/api/availability/${w1.body.data.id}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ label: 'Hacked' });
    assert.equal(idorPatch.status, 403);

    const idorDel = await request(app)
      .delete(`/api/availability/${w1.body.data.id}`)
      .set('Authorization', `Bearer ${bob.token}`);
    assert.equal(idorDel.status, 403);

    // Give Bob overlapping availability too
    await request(app)
      .post('/api/availability')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ startTime: futureIso(24), endTime: futureIso(27), label: 'Bob overlap' })
      .expect(201);
  });

  it('finds reciprocal matches only, deduplicates pairs, and blocks match IDOR', async () => {
    const aliceMatches = await request(app)
      .get('/api/matches')
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(aliceMatches.status, 200);
    assert.equal(aliceMatches.body.data.length, 1);
    assert.equal(aliceMatches.body.data[0].partner.id, bob.user.id);
    assert.ok(aliceMatches.body.data[0].score > 80);
    assert.equal(aliceMatches.body.data[0].breakdown.skillScore, 50);
    assert.equal(aliceMatches.body.data[0].breakdown.availabilityScore, 25);

    const matchIdFromAlice = aliceMatches.body.data[0].id;

    // Fetch from Bob's side — MUST reuse the exact same normalized match row ID!
    const bobMatches = await request(app)
      .get('/api/matches')
      .set('Authorization', `Bearer ${bob.token}`);
    assert.equal(bobMatches.status, 200);
    assert.equal(bobMatches.body.data.length, 1);
    assert.equal(bobMatches.body.data[0].id, matchIdFromAlice);

    // Confirm single row in MySQL matches table with user_a_id < user_b_id
    const [rows] = await getPool().query('SELECT user_a_id, user_b_id FROM matches');
    assert.equal(rows.length, 1);
    assert.ok(rows[0].user_a_id < rows[0].user_b_id);

    // Carol (one-way) must have 0 matches
    const carolMatches = await request(app)
      .get('/api/matches')
      .set('Authorization', `Bearer ${carol.token}`);
    assert.equal(carolMatches.body.data.length, 0);

    // IDOR: Dave cannot inspect Alice & Bob's match
    const idorMatch = await request(app)
      .get(`/api/matches/${matchIdFromAlice}`)
      .set('Authorization', `Bearer ${dave.token}`);
    assert.equal(idorMatch.status, 403);
  });

  it('enforces session lifecycle, authorization, and overlap conflicts', async () => {
    // Reject if teacher doesn't teach requested skill
    const badSkill = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: bob.user.id,
        skillId: skills.React,
        startTime: futureIso(30),
        endTime: futureIso(31),
        credits: 60,
      });
    assert.equal(badSkill.status, 400);

    // Bob requests Python lesson from Alice
    const s1 = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: bob.user.id,
        skillId: skills.Python,
        startTime: futureIso(30),
        endTime: futureIso(31),
        credits: 60,
        notes: 'Async generators',
      });
    assert.equal(s1.status, 201);
    const s1Id = s1.body.data.id;

    // Requester (Bob) cannot self-accept
    const selfAccept = await request(app)
      .patch(`/api/sessions/${s1Id}/accept`)
      .set('Authorization', `Bearer ${bob.token}`);
    assert.equal(selfAccept.status, 403);

    // Dave (outsider) IDOR blocked on view & accept
    const daveView = await request(app)
      .get(`/api/sessions/${s1Id}`)
      .set('Authorization', `Bearer ${dave.token}`);
    assert.equal(daveView.status, 403);

    // Teacher overlap rejected (30:30–31:30 overlaps 30:00–31:00)
    const overlapTeacher = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${carol.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: carol.user.id,
        skillId: skills.Python,
        startTime: new Date(new Date(futureIso(30)).getTime() + 30 * 60000).toISOString(),
        endTime: new Date(new Date(futureIso(31)).getTime() + 30 * 60000).toISOString(),
        credits: 60,
      });
    assert.equal(overlapTeacher.status, 409);
    assert.equal(overlapTeacher.body.error.code, 'SLOT_CONFLICT');

    // Back-to-back session (31:00–32:00) allowed!
    const adjacent = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: bob.user.id,
        skillId: skills.Python,
        startTime: futureIso(31),
        endTime: futureIso(32),
        credits: 60,
      });
    assert.equal(adjacent.status, 201);
    const adjId = adjacent.body.data.id;

    // Alice rejects the adjacent session, then cannot accept it again
    await request(app)
      .patch(`/api/sessions/${adjId}/reject`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);
    const acceptAfterReject = await request(app)
      .patch(`/api/sessions/${adjId}/accept`)
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(acceptAfterReject.status, 409);

    // Alice accepts s1
    await request(app)
      .patch(`/api/sessions/${s1Id}/accept`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);

    // Cancellation cutoff enforcement: create an ACCEPTED session < 2 hours from now
    const nearFuture = new Date(Date.now() + 30 * 60000).toISOString();
    const nearEnd = new Date(Date.now() + 90 * 60000).toISOString();
    const nearSession = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${carol.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: carol.user.id,
        skillId: skills.Python,
        startTime: nearFuture,
        endTime: nearEnd,
        credits: 60,
      });
    assert.equal(nearSession.status, 201);
    await request(app)
      .patch(`/api/sessions/${nearSession.body.data.id}/accept`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);
    const lateCancel = await request(app)
      .patch(`/api/sessions/${nearSession.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${carol.token}`)
      .send({ reason: 'Running late' });
    assert.equal(lateCancel.status, 409);
    assert.equal(lateCancel.body.error.code, 'CANCEL_CUTOFF_PASSED');
  });

  it('prevents double-booking under true concurrent requests for the same teacher', async () => {
    const start = futureIso(72);
    const end = futureIso(73);

    // Two DIFFERENT learners race to book Alice for the exact same time slot simultaneously
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${bob.token}`)
        .send({
          teacherId: alice.user.id,
          learnerId: bob.user.id,
          skillId: skills.Python,
          startTime: start,
          endTime: end,
          credits: 60,
        }),
      request(app)
        .post('/api/sessions')
        .set('Authorization', `Bearer ${carol.token}`)
        .send({
          teacherId: alice.user.id,
          learnerId: carol.user.id,
          skillId: skills.Python,
          startTime: start,
          endTime: end,
          credits: 60,
        }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${JSON.stringify(statuses)}`);
  });

  it('handles atomic wallet settlement, idempotent retries, insufficient balance, and full rollback', async () => {
    // Give Alice and Bob a clean accepted session worth 60 credits
    const start = futureIso(96);
    const end = futureIso(97);
    const reqRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: bob.user.id,
        skillId: skills.Python,
        startTime: start,
        endTime: end,
        credits: 60,
      });
    assert.equal(reqRes.status, 201);
    const sessionId = reqRes.body.data.id;

    await request(app)
      .patch(`/api/sessions/${sessionId}/accept`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);

    // 1. Mid-transaction rollback verification (throws after debit, BEFORE credit/ledger)
    await assert.rejects(
      () =>
        completeAndSettleSession(alice.user.id, sessionId, {
          afterDebitHook: async () => {
            throw new Error('SIMULATED_CRASH_AFTER_DEBIT');
          },
        }),
      /SIMULATED_CRASH_AFTER_DEBIT/
    );

    // Verify NOTHING changed in DB after rollback!
    const bobAfterRollback = await request(app).get('/api/wallet').set('Authorization', `Bearer ${bob.token}`);
    const aliceAfterRollback = await request(app).get('/api/wallet').set('Authorization', `Bearer ${alice.token}`);
    assert.equal(bobAfterRollback.body.data.balance, 120);
    assert.equal(aliceAfterRollback.body.data.balance, 120);
    const sessionAfterRollback = await request(app)
      .get(`/api/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(sessionAfterRollback.body.data.status, 'ACCEPTED');

    // 2. Concurrent completion calls MUST settle EXACTLY ONCE (no double credit!)
    const [c1, c2] = await Promise.all([
      request(app).post(`/api/sessions/${sessionId}/complete`).set('Authorization', `Bearer ${alice.token}`),
      request(app).post(`/api/sessions/${sessionId}/complete`).set('Authorization', `Bearer ${bob.token}`),
    ]);
    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);
    assert.equal([c1.body.data.alreadyCompleted, c2.body.data.alreadyCompleted].filter(Boolean).length, 1);

    // Sequential retry also idempotent
    const retry = await request(app)
      .post(`/api/sessions/${sessionId}/complete`)
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data.alreadyCompleted, true);

    const bobWallet = await request(app).get('/api/wallet').set('Authorization', `Bearer ${bob.token}`);
    const aliceWallet = await request(app).get('/api/wallet').set('Authorization', `Bearer ${alice.token}`);
    assert.equal(bobWallet.body.data.balance, 60);
    assert.equal(bobWallet.body.data.isReconciled, true);
    assert.equal(aliceWallet.body.data.balance, 180);
    assert.equal(aliceWallet.body.data.isReconciled, true);

    // 3. Cannot cancel after COMPLETED
    const cancelDone = await request(app)
      .patch(`/api/sessions/${sessionId}/cancel`)
      .set('Authorization', `Bearer ${bob.token}`);
    assert.equal(cancelDone.status, 409);

    // 4. Insufficient balance test (Bob has 60 left, tries to settle a 90-credit session)
    const expSession = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${bob.token}`)
      .send({
        teacherId: alice.user.id,
        learnerId: bob.user.id,
        skillId: skills.Python,
        startTime: futureIso(120),
        endTime: futureIso(122),
        credits: 90,
      });
    assert.equal(expSession.status, 201);
    await request(app)
      .patch(`/api/sessions/${expSession.body.data.id}/accept`)
      .set('Authorization', `Bearer ${alice.token}`)
      .expect(200);

    const failSettle = await request(app)
      .post(`/api/sessions/${expSession.body.data.id}/complete`)
      .set('Authorization', `Bearer ${alice.token}`);
    assert.equal(failSettle.status, 409);
    assert.equal(failSettle.body.error.code, 'INSUFFICIENT_CREDITS');

    const bobStill = await request(app).get('/api/wallet').set('Authorization', `Bearer ${bob.token}`);
    assert.equal(bobStill.body.data.balance, 60);
    assert.equal(bobStill.body.data.isReconciled, true);

    // 5. Reviews: eligibility, duplicate prevention, rating range, and summary
    const badReview = await request(app)
      .post(`/api/sessions/${expSession.body.data.id}/reviews`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ rating: 5, comment: 'Not completed yet' });
    assert.equal(badReview.status, 409);

    const outOfRange = await request(app)
      .post(`/api/sessions/${sessionId}/reviews`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ rating: 6, comment: 'Too high' });
    assert.equal(outOfRange.status, 400);

    const outsiderRev = await request(app)
      .post(`/api/sessions/${sessionId}/reviews`)
      .set('Authorization', `Bearer ${dave.token}`)
      .send({ rating: 1, comment: 'Not a participant' });
    assert.equal(outsiderRev.status, 403);

    await request(app)
      .post(`/api/sessions/${sessionId}/reviews`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ rating: 5, comment: 'Clear and patient explanation!' })
      .expect(201);

    const dupRev = await request(app)
      .post(`/api/sessions/${sessionId}/reviews`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ rating: 4, comment: 'Duplicate review attempt' });
    assert.equal(dupRev.status, 409);

    const aliceRevs = await request(app)
      .get(`/api/users/${alice.user.id}/reviews`)
      .set('Authorization', `Bearer ${dave.token}`);
    assert.equal(aliceRevs.status, 200);
    assert.equal(aliceRevs.body.data.summary.reviewCount, 1);
    assert.equal(aliceRevs.body.data.summary.averageRating, 5);
  });

  it('resists SQL injection strings safely and blocks chat IDOR + unauth Socket.IO', async () => {
    const sqliEmail = `' OR 1=1 -- @test.local`;
    const sqliLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: sqliEmail, password: 'x' });
    assert.equal(sqliLogin.status, 400);

    const sqliCat = await request(app).get(`/api/skills?category=' OR '1'='1`);
    assert.equal(sqliCat.status, 200);
    assert.equal(sqliCat.body.data.length, 0);

    // Malformed JSON handled cleanly
    const badJson = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{bad json');
    assert.equal(badJson.status, 400);

    // Create conversation between Alice & Bob
    const convRes = await request(app)
      .post('/api/conversations')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ otherUserId: bob.user.id });
    assert.equal(convRes.status, 201);
    const convId = convRes.body.data.id;

    // IDOR: Dave cannot read or post to Alice & Bob's conversation
    await request(app)
      .get(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${dave.token}`)
      .expect(403);
    await request(app)
      .post(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${dave.token}`)
      .send({ body: 'Let me in!' })
      .expect(403);

    // Unauthenticated Socket.IO connection rejected
    await new Promise((resolve, reject) => {
      const sock = ioClient(baseUrl, { autoConnect: true, reconnection: false });
      sock.on('connect', () => {
        sock.disconnect();
        reject(new Error('Unauthenticated socket should not connect!'));
      });
      sock.on('connect_error', () => {
        sock.disconnect();
        resolve();
      });
    });

    // Authorized Socket.IO exchange persists to MySQL & delivers in real time
    const aliceSock = ioClient(baseUrl, { auth: { token: alice.token }, reconnection: false });
    const bobSock = ioClient(baseUrl, { auth: { token: bob.token }, reconnection: false });
    const daveSock = ioClient(baseUrl, { auth: { token: dave.token }, reconnection: false });

    await Promise.all([
      new Promise((res) => aliceSock.on('connect', res)),
      new Promise((res) => bobSock.on('connect', res)),
      new Promise((res) => daveSock.on('connect', res)),
    ]);

    const daveJoin = await new Promise((res) => daveSock.emit('conversation:join', convId, res));
    assert.equal(daveJoin.ok, false);

    const aliceJoin = await new Promise((res) => aliceSock.emit('conversation:join', convId, res));
    const bobJoin = await new Promise((res) => bobSock.emit('conversation:join', convId, res));
    assert.equal(aliceJoin.ok, true);
    assert.equal(bobJoin.ok, true);

    const receivedPromise = new Promise((res) => bobSock.once('message:new', res));
    const sendAck = await new Promise((res) =>
      aliceSock.emit('message:send', { conversationId: convId, body: 'Hello from Socket.IO!' }, res)
    );
    assert.equal(sendAck.ok, true);

    const received = await receivedPromise;
    assert.equal(received.body, 'Hello from Socket.IO!');
    assert.equal(received.senderId, alice.user.id);

    // Confirm persisted in MySQL
    const msgs = await request(app)
      .get(`/api/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${bob.token}`);
    assert.equal(msgs.status, 200);
    assert.equal(msgs.body.data.length, 1);
    assert.equal(msgs.body.data[0].body, 'Hello from Socket.IO!');

    aliceSock.disconnect();
    bobSock.disconnect();
    daveSock.disconnect();
  });
});
