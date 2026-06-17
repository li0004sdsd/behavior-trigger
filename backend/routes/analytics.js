const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

router.get('/overview', (req, res) => {
  const total_events = db.prepare('SELECT COUNT(*) as cnt FROM events').get().cnt;
  const total_triggers = db.prepare('SELECT COUNT(*) as cnt FROM trigger_logs').get().cnt;
  const total_rules_active = db.prepare('SELECT COUNT(*) as cnt FROM trigger_rules WHERE is_active = 1').get().cnt;
  const revenue_attributed = db.prepare('SELECT COALESCE(SUM(revenue_attributed), 0) as total FROM trigger_logs WHERE status = ?').get('success').total;

  const purchases = db.prepare(`SELECT COUNT(*) as cnt FROM events WHERE event_type = 'purchase'`).get().cnt;
  const page_views = db.prepare(`SELECT COUNT(*) as cnt FROM events WHERE event_type = 'page_view'`).get().cnt;
  const conversion_rate = page_views > 0 ? ((purchases / page_views) * 100).toFixed(2) : '0.00';

  res.json({ total_events, total_triggers, total_rules_active, conversion_rate: parseFloat(conversion_rate), revenue_attributed });
});

router.get('/rule-performance', (req, res) => {
  const rules = db.prepare('SELECT * FROM trigger_rules').all();
  const data = rules.map(rule => {
    const fire_count = db.prepare('SELECT COUNT(*) as cnt FROM trigger_logs WHERE rule_id = ?').get(rule.id).cnt;
    const success_count = db.prepare('SELECT COUNT(*) as cnt FROM trigger_logs WHERE rule_id = ? AND status = ?').get(rule.id, 'success').cnt;
    const fail_count = db.prepare('SELECT COUNT(*) as cnt FROM trigger_logs WHERE rule_id = ? AND status = ?').get(rule.id, 'failed').cnt;
    const revenue_attributed = db.prepare('SELECT COALESCE(SUM(revenue_attributed), 0) as total FROM trigger_logs WHERE rule_id = ? AND status = ?').get(rule.id, 'success').total;
    const total_events = db.prepare('SELECT COUNT(*) as cnt FROM events WHERE event_type = ?').get(rule.event_type).cnt;
    const fire_rate = total_events > 0 ? ((fire_count / total_events) * 100).toFixed(2) : '0.00';
    return {
      rule_id: rule.id,
      rule_name: rule.name,
      event_type: rule.event_type,
      is_active: rule.is_active === 1,
      fire_count,
      success_count,
      fail_count,
      fire_rate: parseFloat(fire_rate),
      revenue_attributed
    };
  });
  res.json({ data });
});

router.get('/action-performance', (req, res) => {
  const actionTypes = ['send_email', 'send_sms', 'show_popup', 'add_to_segment'];
  const data = actionTypes.map(type => {
    const actions = db.prepare('SELECT id FROM marketing_actions WHERE type = ?').all(type);
    let execution_count = 0;
    for (const action of actions) {
      const logs = db.prepare('SELECT actions_executed FROM trigger_logs WHERE status = ?').all('success');
      for (const log of logs) {
        const acts = JSON.parse(log.actions_executed);
        execution_count += acts.filter(a => (typeof a === 'object' ? a.id : a) === action.id).length;
      }
    }
    const allLogs = db.prepare('SELECT actions_executed, status FROM trigger_logs').all();
    let total = 0, success = 0;
    for (const log of allLogs) {
      const acts = JSON.parse(log.actions_executed);
      for (const act of acts) {
        const actId = typeof act === 'object' ? act.id : act;
        const matchingAction = actions.find(a => a.id === actId);
        if (matchingAction) {
          total++;
          if (log.status === 'success') success++;
        }
      }
    }
    const success_rate = total > 0 ? ((success / total) * 100).toFixed(2) : '0.00';
    return { action_type: type, execution_count: success, total_executions: total, success_rate: parseFloat(success_rate) };
  });
  res.json({ data });
});

router.get('/timeline', (req, res) => {
  const data = db.prepare(`
    SELECT date(triggered_at) as day, COUNT(*) as count
    FROM trigger_logs
    WHERE triggered_at >= date('now', '-30 days')
    GROUP BY date(triggered_at)
    ORDER BY day ASC
  `).all();
  res.json({ data });
});

router.get('/funnel', (req, res) => {
  const page_view = db.prepare(`SELECT COUNT(*) as cnt FROM events WHERE event_type = 'page_view'`).get().cnt;
  const product_view = db.prepare(`SELECT COUNT(*) as cnt FROM events WHERE event_type = 'product_view'`).get().cnt;
  const add_to_cart = db.prepare(`SELECT COUNT(*) as cnt FROM events WHERE event_type = 'add_to_cart'`).get().cnt;
  const purchase = db.prepare(`SELECT COUNT(*) as cnt FROM events WHERE event_type = 'purchase'`).get().cnt;

  const funnel = [
    { stage: 'page_view', count: page_view, conversion_from_prev: null },
    { stage: 'product_view', count: product_view, conversion_from_prev: page_view > 0 ? parseFloat(((product_view / page_view) * 100).toFixed(2)) : 0 },
    { stage: 'add_to_cart', count: add_to_cart, conversion_from_prev: product_view > 0 ? parseFloat(((add_to_cart / product_view) * 100).toFixed(2)) : 0 },
    { stage: 'purchase', count: purchase, conversion_from_prev: add_to_cart > 0 ? parseFloat(((purchase / add_to_cart) * 100).toFixed(2)) : 0 }
  ];

  res.json({ funnel });
});

module.exports = router;
