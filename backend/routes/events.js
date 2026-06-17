const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

function evaluateCondition(cond, props) {
  const fieldVal = props[cond.field];
  if (fieldVal === undefined || fieldVal === null) return false;
  const fv = parseFloat(fieldVal);
  const cv = parseFloat(cond.value);
  switch (cond.operator) {
    case 'eq': return String(fieldVal) === String(cond.value);
    case 'neq': return String(fieldVal) !== String(cond.value);
    case 'gt': return !isNaN(fv) && !isNaN(cv) && fv > cv;
    case 'lt': return !isNaN(fv) && !isNaN(cv) && fv < cv;
    case 'gte': return !isNaN(fv) && !isNaN(cv) && fv >= cv;
    case 'lte': return !isNaN(fv) && !isNaN(cv) && fv <= cv;
    case 'contains': return String(fieldVal).includes(String(cond.value));
    default: return false;
  }
}

function evaluateRules(event) {
  const rules = db.prepare('SELECT * FROM trigger_rules WHERE is_active = 1 AND event_type = ? ORDER BY priority DESC').all(event.event_type);
  const triggered = [];
  const props = typeof event.properties === 'string' ? JSON.parse(event.properties) : event.properties;

  for (const rule of rules) {
    const conditions = JSON.parse(rule.conditions);
    let matched = true;
    for (const cond of conditions) {
      if (!evaluateCondition(cond, props)) { matched = false; break; }
    }
    if (!matched) continue;

    const actionIds = JSON.parse(rule.actions);
    const actions = actionIds.map(id => db.prepare('SELECT * FROM marketing_actions WHERE id = ? AND is_active = 1').get(id)).filter(Boolean);
    const actionsExecuted = actions.map(a => ({ id: a.id, name: a.name, type: a.type }));

    let revenue = 0;
    if (event.event_type === 'purchase') {
      revenue = parseFloat(props.amount || 0);
    }

    let status = 'success';
    try {
      db.prepare(`INSERT INTO trigger_logs (rule_id, event_id, user_id, triggered_at, actions_executed, status, revenue_attributed) VALUES (?, ?, ?, datetime('now'), ?, ?, ?)`)
        .run(rule.id, event.id, event.user_id || null, JSON.stringify(actionsExecuted), status, revenue);
    } catch (e) {
      status = 'failed';
    }

    triggered.push({ rule_id: rule.id, rule_name: rule.name, actions_executed: actionsExecuted });
  }
  return triggered;
}

router.post('/ingest', (req, res) => {
  const { user_id, session_id, event_type, properties, timestamp } = req.body;
  const validTypes = ['page_view', 'product_view', 'add_to_cart', 'purchase', 'search'];
  if (!event_type || !validTypes.includes(event_type)) {
    return res.status(400).json({ error: 'event_type must be one of: ' + validTypes.join(', ') });
  }
  const propsStr = JSON.stringify(properties || {});
  const ts = timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19);
  const ip = req.ip || req.connection.remoteAddress || null;

  const result = db.prepare(`INSERT INTO events (user_id, session_id, event_type, properties, timestamp, ip_address) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(user_id || null, session_id || null, event_type, propsStr, ts, ip);

  const event = { id: result.lastInsertRowid, user_id, session_id, event_type, properties: propsStr };
  const triggered_rules = evaluateRules(event);

  res.status(201).json({ event_id: result.lastInsertRowid, triggered_rules });
});

router.get('/', authMiddleware, (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
  const offset = (page - 1) * limit;
  const { event_type, user_id } = req.query;

  let where = 'WHERE 1=1';
  const params = [];
  if (event_type) { where += ' AND event_type = ?'; params.push(event_type); }
  if (user_id) { where += ' AND user_id = ?'; params.push(parseInt(user_id)); }

  const total = db.prepare(`SELECT COUNT(*) as cnt FROM events ${where}`).get(...params).cnt;
  const events = db.prepare(`SELECT * FROM events ${where} ORDER BY timestamp DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);

  res.json({ data: events, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
});

router.get('/stats', authMiddleware, (req, res) => {
  const byType = db.prepare(`SELECT event_type, COUNT(*) as count FROM events GROUP BY event_type`).all();

  const perDay = db.prepare(`
    SELECT date(timestamp) as day, COUNT(*) as count
    FROM events
    WHERE timestamp >= date('now', '-30 days')
    GROUP BY date(timestamp)
    ORDER BY day ASC
  `).all();

  res.json({ by_type: byType, per_day_last_30: perDay });
});

module.exports = router;
