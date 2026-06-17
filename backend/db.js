const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const path = require('path');

const db = new Database(path.join(__dirname, 'data.db'));

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    session_id TEXT,
    event_type TEXT NOT NULL CHECK(event_type IN ('page_view','product_view','add_to_cart','purchase','search')),
    properties TEXT NOT NULL DEFAULT '{}',
    timestamp TEXT NOT NULL DEFAULT (datetime('now')),
    ip_address TEXT
  );

  CREATE TABLE IF NOT EXISTS trigger_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    event_type TEXT NOT NULL,
    conditions TEXT NOT NULL DEFAULT '[]',
    actions TEXT NOT NULL DEFAULT '[]',
    is_active INTEGER NOT NULL DEFAULT 1,
    priority INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS marketing_actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('send_email','send_sms','show_popup','add_to_segment')),
    config TEXT NOT NULL DEFAULT '{}',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS trigger_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    user_id INTEGER,
    triggered_at TEXT NOT NULL DEFAULT (datetime('now')),
    actions_executed TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL CHECK(status IN ('success','failed')),
    revenue_attributed REAL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    user_ids TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

function seedData() {
  const userCount = db.prepare('SELECT COUNT(*) as cnt FROM users').get().cnt;
  if (userCount > 0) return;

  const hash = bcrypt.hashSync('admin123', 10);
  db.prepare(`INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)`).run('admin', 'admin@test.com', hash);

  const insertAction = db.prepare(`INSERT INTO marketing_actions (name, type, config, is_active) VALUES (?, ?, ?, 1)`);
  const welcomeEmail = insertAction.run('Welcome Email', 'send_email', JSON.stringify({ subject: 'Welcome!', template: 'welcome' }));
  const cartSms = insertAction.run('Cart SMS', 'send_sms', JSON.stringify({ template: 'cart_reminder', from: '+15550001234' }));
  const popupOffer = insertAction.run('Popup Offer', 'show_popup', JSON.stringify({ discount: '10%', code: 'SAVE10' }));
  const vipSegment = insertAction.run('VIP Segment', 'add_to_segment', JSON.stringify({ segment_name: 'VIP Customers' }));

  const insertRule = db.prepare(`INSERT INTO trigger_rules (name, description, event_type, conditions, actions, is_active, priority) VALUES (?, ?, ?, ?, ?, 1, ?)`);
  insertRule.run(
    'Cart Abandonment',
    'Trigger when high-value items are added to cart',
    'add_to_cart',
    JSON.stringify([{ field: 'cart_value', operator: 'gte', value: '100' }]),
    JSON.stringify([cartSms.lastInsertRowid, popupOffer.lastInsertRowid]),
    1
  );
  insertRule.run(
    'High Value Purchase',
    'Trigger on purchases above threshold',
    'purchase',
    JSON.stringify([{ field: 'amount', operator: 'gte', value: '500' }]),
    JSON.stringify([welcomeEmail.lastInsertRowid, vipSegment.lastInsertRowid]),
    2
  );
  insertRule.run(
    'Product View Retargeting',
    'Retarget users viewing electronics',
    'product_view',
    JSON.stringify([{ field: 'category', operator: 'eq', value: 'electronics' }]),
    JSON.stringify([popupOffer.lastInsertRowid]),
    0
  );

  const eventTypes = ['page_view', 'product_view', 'add_to_cart', 'purchase', 'search'];
  const categories = ['electronics', 'clothing', 'books', 'sports', 'home'];
  const insertEvent = db.prepare(`INSERT INTO events (user_id, session_id, event_type, properties, timestamp, ip_address) VALUES (?, ?, ?, ?, ?, ?)`);
  const insertLog = db.prepare(`INSERT INTO trigger_logs (rule_id, event_id, user_id, triggered_at, actions_executed, status, revenue_attributed) VALUES (?, ?, ?, ?, ?, ?, ?)`);

  const rules = db.prepare('SELECT * FROM trigger_rules').all();
  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;

  for (let i = 0; i < 200; i++) {
    const eventType = eventTypes[Math.floor(Math.random() * eventTypes.length)];
    const userId = Math.floor(Math.random() * 5) + 1;
    const sessionId = 'sess_' + Math.random().toString(36).slice(2, 10);
    const tsOffset = Math.floor(Math.random() * thirtyDays);
    const ts = new Date(now - tsOffset).toISOString().replace('T', ' ').slice(0, 19);
    const ip = `192.168.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`;

    let props = {};
    if (eventType === 'page_view') {
      props = { url: '/page/' + Math.random().toString(36).slice(2, 8), referrer: 'google' };
    } else if (eventType === 'product_view') {
      props = { product_id: 'p' + Math.floor(Math.random() * 1000), category: categories[Math.floor(Math.random() * categories.length)], price: (Math.random() * 500 + 10).toFixed(2) };
    } else if (eventType === 'add_to_cart') {
      props = { product_id: 'p' + Math.floor(Math.random() * 1000), cart_value: (Math.random() * 800 + 20).toFixed(2), quantity: Math.floor(Math.random() * 5) + 1 };
    } else if (eventType === 'purchase') {
      props = { order_id: 'ord' + Math.floor(Math.random() * 10000), amount: (Math.random() * 2000 + 50).toFixed(2), items: Math.floor(Math.random() * 10) + 1 };
    } else if (eventType === 'search') {
      props = { query: 'search term ' + Math.floor(Math.random() * 100), results: Math.floor(Math.random() * 50) };
    }

    const ev = insertEvent.run(userId, sessionId, eventType, JSON.stringify(props), ts, ip);
    const eventId = ev.lastInsertRowid;

    for (const rule of rules) {
      if (rule.event_type !== eventType) continue;
      const conditions = JSON.parse(rule.conditions);
      let matched = conditions.length > 0;
      for (const cond of conditions) {
        const fieldVal = props[cond.field];
        if (fieldVal === undefined) { matched = false; break; }
        const fv = parseFloat(fieldVal);
        const cv = parseFloat(cond.value);
        if (cond.operator === 'eq' && String(fieldVal) !== String(cond.value)) { matched = false; break; }
        if (cond.operator === 'neq' && String(fieldVal) === String(cond.value)) { matched = false; break; }
        if (cond.operator === 'gt' && !(fv > cv)) { matched = false; break; }
        if (cond.operator === 'lt' && !(fv < cv)) { matched = false; break; }
        if (cond.operator === 'gte' && !(fv >= cv)) { matched = false; break; }
        if (cond.operator === 'lte' && !(fv <= cv)) { matched = false; break; }
        if (cond.operator === 'contains' && !String(fieldVal).includes(String(cond.value))) { matched = false; break; }
      }
      if (matched) {
        const actionIds = JSON.parse(rule.actions);
        const revenue = eventType === 'purchase' ? parseFloat(props.amount || 0) : 0;
        insertLog.run(rule.id, eventId, userId, ts, JSON.stringify(actionIds), 'success', revenue);
      }
    }
  }
}

seedData();

module.exports = db;
