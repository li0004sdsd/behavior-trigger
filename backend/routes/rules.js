const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

router.get('/', (req, res) => {
  const rules = db.prepare('SELECT * FROM trigger_rules ORDER BY priority DESC, id ASC').all();
  res.json({ data: rules.map(r => ({
    ...r,
    conditions: JSON.parse(r.conditions),
    actions: JSON.parse(r.actions),
    is_active: r.is_active === 1
  })) });
});

router.post('/', (req, res) => {
  const { name, description, event_type, conditions, action_ids, priority, is_active } = req.body;
  if (!name || !event_type) {
    return res.status(400).json({ error: 'name and event_type are required' });
  }
  const result = db.prepare(`
    INSERT INTO trigger_rules (name, description, event_type, conditions, actions, is_active, priority)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    description || '',
    event_type,
    JSON.stringify(conditions || []),
    JSON.stringify(action_ids || []),
    is_active !== false ? 1 : 0,
    priority || 0
  );
  const rule = db.prepare('SELECT * FROM trigger_rules WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ ...rule, conditions: JSON.parse(rule.conditions), actions: JSON.parse(rule.actions), is_active: rule.is_active === 1 });
});

router.put('/:id', (req, res) => {
  const rule = db.prepare('SELECT * FROM trigger_rules WHERE id = ?').get(req.params.id);
  if (!rule) return res.status(404).json({ error: 'Rule not found' });

  const { name, description, event_type, conditions, action_ids, priority, is_active } = req.body;
  db.prepare(`
    UPDATE trigger_rules SET
      name = ?, description = ?, event_type = ?, conditions = ?, actions = ?,
      is_active = ?, priority = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    name ?? rule.name,
    description ?? rule.description,
    event_type ?? rule.event_type,
    JSON.stringify(conditions ?? JSON.parse(rule.conditions)),
    JSON.stringify(action_ids ?? JSON.parse(rule.actions)),
    is_active !== undefined ? (is_active ? 1 : 0) : rule.is_active,
    priority ?? rule.priority,
    rule.id
  );
  const updated = db.prepare('SELECT * FROM trigger_rules WHERE id = ?').get(rule.id);
  res.json({ ...updated, conditions: JSON.parse(updated.conditions), actions: JSON.parse(updated.actions), is_active: updated.is_active === 1 });
});

router.delete('/:id', (req, res) => {
  const rule = db.prepare('SELECT id FROM trigger_rules WHERE id = ?').get(req.params.id);
  if (!rule) return res.status(404).json({ error: 'Rule not found' });
  db.prepare('DELETE FROM trigger_rules WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

router.patch('/:id/toggle', (req, res) => {
  const rule = db.prepare('SELECT * FROM trigger_rules WHERE id = ?').get(req.params.id);
  if (!rule) return res.status(404).json({ error: 'Rule not found' });
  const newActive = rule.is_active === 1 ? 0 : 1;
  db.prepare(`UPDATE trigger_rules SET is_active = ?, updated_at = datetime('now') WHERE id = ?`).run(newActive, rule.id);
  const updated = db.prepare('SELECT * FROM trigger_rules WHERE id = ?').get(rule.id);
  res.json({ ...updated, conditions: JSON.parse(updated.conditions), actions: JSON.parse(updated.actions), is_active: updated.is_active === 1 });
});

module.exports = router;
