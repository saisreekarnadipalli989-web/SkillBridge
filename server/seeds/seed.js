/**
 * SkillBridge Demo Seed Script
 *
 * IMPORTANT: All accounts, profiles, skills, availability windows, sessions,
 * wallet ledger entries, and reviews inserted here are DEMO DATA ONLY.
 * Passwords are hashed at runtime with bcryptjs. Re-running this script is safe
 * and idempotent (it checks for existing rows by unique keys).
 */
import bcrypt from 'bcryptjs';
import { env } from '../src/config/env.js';
import { withTransaction, closePool } from '../src/config/db.js';
import { toMySqlUtc, normalizePair } from '../src/utils/time.js';
import { runMigrations } from '../migrations/runMigrations.js';

const DEMO_PASSWORD = 'DemoPassword123!';

const SKILLS_CATALOG = [
  { name: 'Python', category: 'Programming', description: 'Scripting, backend APIs, automation, and data fundamentals.' },
  { name: 'React', category: 'Web Development', description: 'Component architecture, hooks, state management, and routing.' },
  { name: 'SQL & MySQL', category: 'Databases', description: 'Relational modeling, joins, indexing, ACID transactions, and tuning.' },
  { name: 'Node.js', category: 'Backend', description: 'Express APIs, async I/O, middleware, and authentication.' },
  { name: 'Data Structures & Algorithms', category: 'Computer Science', description: 'Problem solving, graph traversal, DP, and complexity analysis.' },
  { name: 'UI/UX Design', category: 'Design', description: 'Wireframing, accessibility, contrast, and responsive layouts.' },
  { name: 'System Design', category: 'Architecture', description: 'Scalable APIs, caching, queues, and concurrency trade-offs.' },
  { name: 'Git & GitHub', category: 'DevOps', description: 'Branching workflows, pull requests, and conflict resolution.' },
  { name: 'Docker', category: 'DevOps', description: 'Containers, Compose stacks, volumes, and local environments.' },
  { name: 'Public Speaking', category: 'Communication', description: 'Structuring technical talks, pacing, and Q&A delivery.' },
  { name: 'Spanish', category: 'Languages', description: 'Conversational practice, pronunciation, and everyday vocabulary.' },
  { name: 'Excel & Analytics', category: 'Data', description: 'Pivot tables, formulas, cleaning data, and reporting.' },
];

const DEMO_USERS = [
  {
    name: 'Aarav Patel',
    email: 'aarav@demo.skillbridge.local',
    headline: 'Backend Developer & Python Mentor',
    bio: 'I build APIs in Python and MySQL and love helping learners write clean SQL queries. Looking to sharpen React UI skills.',
    timezone: 'Asia/Kolkata',
    teach: [
      { skill: 'Python', level: 'EXPERT', notes: 'APIs, testing, and automation.' },
      { skill: 'SQL & MySQL', level: 'ADVANCED', notes: 'Schema design and transactions.' },
      { skill: 'Docker', level: 'INTERMEDIATE', notes: 'Compose setups for web apps.' },
    ],
    learn: [
      { skill: 'React', target: 'INTERMEDIATE', notes: 'Hooks, routing, and forms.' },
      { skill: 'UI/UX Design', target: 'BEGINNER', notes: 'Accessible layout basics.' },
    ],
  },
  {
    name: 'Maya Chen',
    email: 'maya@demo.skillbridge.local',
    headline: 'Frontend Engineer & Design Systems Enthusiast',
    bio: 'Focused on React interfaces, responsive CSS, and accessibility. Excited to deepen backend Python and database skills.',
    timezone: 'America/Los_Angeles',
    teach: [
      { skill: 'React', level: 'EXPERT', notes: 'State patterns and responsive layouts.' },
      { skill: 'UI/UX Design', level: 'ADVANCED', notes: 'Design tokens and WCAG contrast.' },
      { skill: 'Git & GitHub', level: 'ADVANCED', notes: 'Clean PR reviews and rebasing.' },
    ],
    learn: [
      { skill: 'Python', target: 'INTERMEDIATE', notes: 'Scripting and Flask/FastAPI basics.' },
      { skill: 'SQL & MySQL', target: 'INTERMEDIATE', notes: 'Joins and indexing.' },
    ],
  },
  {
    name: 'Rohan Nair',
    email: 'rohan@demo.skillbridge.local',
    headline: 'CS Senior & Algorithms Tutor',
    bio: 'Interview prep mentor covering DSA and system design. Wanting to practice Node.js API design and conversational Spanish.',
    timezone: 'Asia/Kolkata',
    teach: [
      { skill: 'Data Structures & Algorithms', level: 'EXPERT', notes: 'Trees, graphs, and DP.' },
      { skill: 'System Design', level: 'ADVANCED', notes: 'Scaling trade-offs and API design.' },
    ],
    learn: [
      { skill: 'Node.js', target: 'INTERMEDIATE', notes: 'Express middleware and JWT auth.' },
      { skill: 'Spanish', target: 'BEGINNER', notes: 'Travel conversation basics.' },
    ],
  },
  {
    name: 'Sofia Alvarez',
    email: 'sofia@demo.skillbridge.local',
    headline: 'Full-Stack Builder & Native Spanish Speaker',
    bio: 'I enjoy teaching Node.js backends and conversational Spanish. Currently preparing for backend architecture interviews.',
    timezone: 'Europe/Madrid',
    teach: [
      { skill: 'Node.js', level: 'EXPERT', notes: 'REST APIs, security, and testing.' },
      { skill: 'Spanish', level: 'EXPERT', notes: 'Conversational fluency practice.' },
    ],
    learn: [
      { skill: 'System Design', target: 'ADVANCED', notes: 'Queues, caching, and consistency.' },
      { skill: 'Data Structures & Algorithms', target: 'INTERMEDIATE', notes: 'Graph and interval problems.' },
    ],
  },
  {
    name: 'Daniel Brooks',
    email: 'daniel@demo.skillbridge.local',
    headline: 'Analytics Specialist & Technical Speaker',
    bio: 'Helping engineers present clearly and analyze spreadsheets fast. Looking to learn Python basics and Git workflows.',
    timezone: 'America/New_York',
    teach: [
      { skill: 'Excel & Analytics', level: 'EXPERT', notes: 'Dashboards and modeling.' },
      { skill: 'Public Speaking', level: 'ADVANCED', notes: 'Conference and demo coaching.' },
    ],
    learn: [
      { skill: 'Python', target: 'BEGINNER', notes: 'Automating CSV reports.' },
      { skill: 'Git & GitHub', target: 'BEGINNER', notes: 'Daily version control habits.' },
    ],
  },
];

function hoursFromNow(h) {
  const base = new Date();
  base.setUTCMinutes(0, 0, 0);
  return new Date(base.getTime() + h * 3600 * 1000);
}

async function seed() {
  await runMigrations({ database: env.db.database, verbose: true });

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, env.bcryptSaltRounds);

  await withTransaction(async (conn) => {
    // 1. Seed skills catalog
    const skillIds = new Map();
    for (const s of SKILLS_CATALOG) {
      await conn.execute(
        `INSERT INTO skills (name, category, description)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE category = VALUES(category), description = VALUES(description)`,
        [s.name, s.category, s.description]
      );
      const [rows] = await conn.execute('SELECT id FROM skills WHERE name = ?', [s.name]);
      skillIds.set(s.name, rows[0].id);
    }

    // 2. Seed demo users + wallets + opening grants
    const userIds = new Map();
    for (const u of DEMO_USERS) {
      const [existing] = await conn.execute('SELECT id FROM users WHERE email = ?', [u.email]);
      let userId;
      if (existing.length > 0) {
        userId = existing[0].id;
      } else {
        const [ins] = await conn.execute(
          `INSERT INTO users (name, email, password_hash, headline, bio, timezone)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [u.name, u.email, passwordHash, u.headline, u.bio, u.timezone]
        );
        userId = ins.insertId;

        const [wIns] = await conn.execute(
          'INSERT INTO wallets (user_id, balance) VALUES (?, ?)',
          [userId, env.initialCredits]
        );
        await conn.execute(
          `INSERT INTO wallet_transactions
             (wallet_id, session_id, tx_type, amount, balance_after, idempotency_key, description)
           VALUES (?, NULL, 'OPENING_GRANT', ?, ?, ?, ?)`,
          [
            wIns.insertId,
            env.initialCredits,
            env.initialCredits,
            `user:${userId}:opening-grant`,
            'Demo starter credit grant',
          ]
        );
      }
      userIds.set(u.email, userId);

      // 3. Teaching & learning skills
      for (const t of u.teach) {
        await conn.execute(
          `INSERT INTO user_teaching_skills (user_id, skill_id, proficiency_level, notes)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE proficiency_level = VALUES(proficiency_level), notes = VALUES(notes)`,
          [userId, skillIds.get(t.skill), t.level, t.notes]
        );
      }
      for (const l of u.learn) {
        await conn.execute(
          `INSERT INTO user_learning_skills (user_id, skill_id, target_level, notes)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE target_level = VALUES(target_level), notes = VALUES(notes)`,
          [userId, skillIds.get(l.skill), l.target, l.notes]
        );
      }

      // 4. Availability windows (overlapping across pairs so match scoring shines!)
      const [availCount] = await conn.execute(
        'SELECT COUNT(*) AS cnt FROM availability WHERE user_id = ?',
        [userId]
      );
      if (availCount[0].cnt === 0) {
        const windows = [
          { start: hoursFromNow(24), end: hoursFromNow(28), label: 'Tomorrow UTC morning/afternoon block' },
          { start: hoursFromNow(48), end: hoursFromNow(52), label: 'Day-after UTC open window' },
          { start: hoursFromNow(72), end: hoursFromNow(76), label: 'Flexible weekend practice slot' },
        ];
        for (const w of windows) {
          await conn.execute(
            `INSERT INTO availability (user_id, start_time, end_time, label)
             VALUES (?, ?, ?, ?)`,
            [userId, toMySqlUtc(w.start), toMySqlUtc(w.end), w.label]
          );
        }
      }
    }

    // 5. Seed one completed demo session + settlement + mutual review between Aarav & Maya
    const aaravId = userIds.get('aarav@demo.skillbridge.local');
    const mayaId = userIds.get('maya@demo.skillbridge.local');
    const rohanId = userIds.get('rohan@demo.skillbridge.local');
    const sofiaId = userIds.get('sofia@demo.skillbridge.local');
    const pythonId = skillIds.get('Python');
    const reactId = skillIds.get('React');
    const nodeId = skillIds.get('Node.js');

    const [existingSessions] = await conn.execute('SELECT COUNT(*) AS cnt FROM sessions');
    if (existingSessions[0].cnt === 0) {
      // Completed session: Aarav taught Python to Maya (-60 Maya, +60 Aarav)
      const [s1] = await conn.execute(
        `INSERT INTO sessions
           (teacher_id, learner_id, skill_id, requested_by_id, start_time, end_time, credits, status, notes, accepted_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, 60, 'COMPLETED', ?, ?, ?)`,
        [
          aaravId,
          mayaId,
          pythonId,
          mayaId,
          toMySqlUtc(hoursFromNow(-48)),
          toMySqlUtc(hoursFromNow(-47)),
          'Demo completed session: Python decorators & pytest basics.',
          toMySqlUtc(hoursFromNow(-60)),
          toMySqlUtc(hoursFromNow(-46)),
        ]
      );
      const completedSessionId = s1.insertId;

      // Settle wallets in ascending user_id order
      const [firstId, secondId] = normalizePair(aaravId, mayaId);
      const [wallets] = await conn.execute(
        'SELECT id, user_id, balance FROM wallets WHERE user_id IN (?, ?) ORDER BY user_id ASC FOR UPDATE',
        [firstId, secondId]
      );
      const aaravWallet = wallets.find((w) => w.user_id === aaravId);
      const mayaWallet = wallets.find((w) => w.user_id === mayaId);

      const newMayaBalance = mayaWallet.balance - 60;
      const newAaravBalance = aaravWallet.balance + 60;

      await conn.execute('UPDATE wallets SET balance = ? WHERE id = ?', [newMayaBalance, mayaWallet.id]);
      await conn.execute('UPDATE wallets SET balance = ? WHERE id = ?', [newAaravBalance, aaravWallet.id]);

      await conn.execute(
        `INSERT INTO wallet_transactions
           (wallet_id, session_id, tx_type, amount, balance_after, idempotency_key, description)
         VALUES (?, ?, 'SESSION_DEBIT', -60, ?, ?, ?)`,
        [
          mayaWallet.id,
          completedSessionId,
          newMayaBalance,
          `session:${completedSessionId}:debit`,
          'Demo session debit: Learned Python with Aarav Patel',
        ]
      );
      await conn.execute(
        `INSERT INTO wallet_transactions
           (wallet_id, session_id, tx_type, amount, balance_after, idempotency_key, description)
         VALUES (?, ?, 'SESSION_CREDIT', 60, ?, ?, ?)`,
        [
          aaravWallet.id,
          completedSessionId,
          newAaravBalance,
          `session:${completedSessionId}:credit`,
          'Demo session credit: Taught Python to Maya Chen',
        ]
      );

      // Mutual demo reviews
      await conn.execute(
        `INSERT INTO reviews (session_id, reviewer_id, reviewee_id, rating, comment)
         VALUES (?, ?, ?, 5, ?), (?, ?, ?, 5, ?)`,
        [
          completedSessionId,
          mayaId,
          aaravId,
          'Super clear walkthrough of Python decorators and virtual environments.',
          completedSessionId,
          aaravId,
          mayaId,
          'Great questions and came prepared with real frontend examples to translate.',
        ]
      );

      // Upcoming accepted session: Maya teaches React to Aarav
      await conn.execute(
        `INSERT INTO sessions
           (teacher_id, learner_id, skill_id, requested_by_id, start_time, end_time, credits, status, notes, accepted_at)
         VALUES (?, ?, ?, ?, ?, ?, 60, 'ACCEPTED', ?, ?)`,
        [
          mayaId,
          aaravId,
          reactId,
          aaravId,
          toMySqlUtc(hoursFromNow(25)),
          toMySqlUtc(hoursFromNow(26)),
          'Demo upcoming session: React Router v7 and custom hooks.',
          toMySqlUtc(hoursFromNow(-2)),
        ]
      );

      // Pending requested session: Sofia teaches Node.js to Rohan
      await conn.execute(
        `INSERT INTO sessions
           (teacher_id, learner_id, skill_id, requested_by_id, start_time, end_time, credits, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, 60, 'REQUESTED', ?)`,
        [
          sofiaId,
          rohanId,
          nodeId,
          rohanId,
          toMySqlUtc(hoursFromNow(49)),
          toMySqlUtc(hoursFromNow(50)),
          'Demo pending request: Express middleware & JWT auth flow.',
        ]
      );
    }

    // 6. Seed one demo conversation between Aarav & Maya
    const [pairA, pairB] = normalizePair(aaravId, mayaId);
    const [existingConv] = await conn.execute(
      'SELECT id FROM conversations WHERE user_a_id = ? AND user_b_id = ?',
      [pairA, pairB]
    );
    if (existingConv.length === 0) {
      const [cIns] = await conn.execute(
        'INSERT INTO conversations (user_a_id, user_b_id) VALUES (?, ?)',
        [pairA, pairB]
      );
      await conn.execute(
        'INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)',
        [cIns.insertId, pairA, cIns.insertId, pairB]
      );
      await conn.execute(
        `INSERT INTO messages (conversation_id, sender_id, body)
         VALUES (?, ?, ?), (?, ?, ?)`,
        [
          cIns.insertId,
          aaravId,
          'Hey Maya! Thanks for the Python session — excited to learn React Router hooks tomorrow.',
          cIns.insertId,
          mayaId,
          'Looking forward to it! Bring the component you want to refactor and we will walk through it live.',
        ]
      );
    }
  });

  console.log('[seed] Demo data ready.');
  console.log('[seed] Demo accounts (DEMO ONLY — do not use in production):');
  for (const u of DEMO_USERS) {
    console.log(`  - ${u.email} / ${DEMO_PASSWORD}`);
  }
  await closePool();
}

seed().catch(async (err) => {
  console.error('[seed] Failed:', err);
  await closePool();
  process.exit(1);
});
