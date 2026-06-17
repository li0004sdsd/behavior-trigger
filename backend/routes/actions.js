const express = require('express');
const db = require('../db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

router.use(authMiddleware);

router.get('/', (req, res) => {
  const actions = db.prepare('SELECT * FROM marketing_actions ORDER BY id ASC').all();
  res.json({ data: actions.map(a => ({ ...a, config: JSON.parse(a.config), is_active: a.is_active === 1 })) });
});

router.post('/', (req, res) => {
  const { name, type, config } = req.body;
  const validTypes = ['send_email', 'send_sms', 'show_popup', 'add_to_segment'];
  if (!name || !type) return res.status(400).json({ error: 'name and type are required' });
  if (!validTypes.includes(type)) return res.status(400).json({ error: 'type must be one of: ' + validTypes.join(', ') });

  const result = db.prepare('INSERT INTO marketing_actions (name, type, config, is_active) VALUES (?, ?, ?, 1)')
    .run(name, type, JSON.stringify(config || {}));
  const action = db.prepare('SELECT * FROM marketing_actions WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ ...action, config: JSON.parse(action.config), is_active: action.is_active === 1 });
});

router.put('/:id', (req, res) => {
  const action = db.prepare('SELECT * FROM marketing_actions WHERE id = ?').get(req.params.id);
  if (!action) return res.status(404).json({ error: 'Action not found' });

  const { name, type, config, is_active } = req.body;
  const validTypes = ['send_email', 'send_sms', 'show_popup', 'add_to_segment'];
  if (type && !validTypes.includes(type)) return res.status(400).json({ error: 'Invalid type' });

  db.prepare('UPDATE marketing_actions SET name = ?, type = ?, config = ?, is_active = ? WHERE id = ?').run(
    name ?? action.name,
    type ?? action.type,
    JSON.stringify(config ?? JSON.parse(action.config)),
    is_active !== undefined ? (is_active ? 1 : 0) : action.is_active,
    action.id
  );
  const updated = db.prepare('SELECT * FROM marketing_actions WHERE id = ?').get(action.id);
  res.json({ ...updated, config: JSON.parse(updated.config), is_active: updated.is_active === 1 });
});

router.delete('/:id', (req, res) => {
  const action = db.prepare('SELECT id FROM marketing_actions WHERE id = ?').get(req.params.id);
  if (!action) return res.status(404).json({ error: 'Action not found' });
  db.prepare('DELETE FROM marketing_actions WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
