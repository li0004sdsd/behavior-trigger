<script setup>
import { ref, onMounted } from 'vue'
import api from '../api'

const rules = ref([])
const actions = ref([])
const loading = ref(false)
const showModal = ref(false)
const editTarget = ref(null)
const saving = ref(false)

const EVENT_TYPES = ['page_view', 'product_view', 'add_to_cart', 'purchase', 'search']
const OPERATORS = [
  { value: 'eq', label: '= equals' },
  { value: 'neq', label: '≠ not equals' },
  { value: 'gt', label: '> greater than' },
  { value: 'gte', label: '>= greater or equal' },
  { value: 'lt', label: '< less than' },
  { value: 'lte', label: '<= less or equal' },
  { value: 'contains', label: '~ contains' }
]

const EVENT_TYPE_CHIP = {
  page_view: 'chip-blue',
  product_view: 'chip-purple',
  add_to_cart: 'chip-orange',
  purchase: 'chip-green',
  search: 'chip-red'
}

function emptyForm() {
  return {
    name: '',
    description: '',
    event_type: 'page_view',
    conditions: [],
    action_ids: [],
    priority: 0,
    is_active: true
  }
}

const form = ref(emptyForm())

async function load() {
  loading.value = true
  try {
    const [rRes, aRes] = await Promise.all([api.get('/rules'), api.get('/actions')])
    rules.value = rRes.data.data
    actions.value = aRes.data.data
  } finally {
    loading.value = false
  }
}

onMounted(load)

function openCreate() {
  editTarget.value = null
  form.value = emptyForm()
  showModal.value = true
}

function openEdit(rule) {
  editTarget.value = rule
  form.value = {
    name: rule.name,
    description: rule.description || '',
    event_type: rule.event_type,
    conditions: JSON.parse(JSON.stringify(rule.conditions || [])),
    action_ids: Array.isArray(rule.actions)
      ? rule.actions.map(a => typeof a === 'object' ? a.id : a)
      : JSON.parse(rule.actions || '[]'),
    priority: rule.priority || 0,
    is_active: rule.is_active
  }
  showModal.value = true
}

function addCondition() {
  form.value.conditions.push({ field: '', operator: 'eq', value: '' })
}

function removeCondition(i) {
  form.value.conditions.splice(i, 1)
}

function toggleAction(id) {
  const idx = form.value.action_ids.indexOf(id)
  if (idx === -1) form.value.action_ids.push(id)
  else form.value.action_ids.splice(idx, 1)
}

async function save() {
  saving.value = true
  try {
    const payload = {
      name: form.value.name,
      description: form.value.description,
      event_type: form.value.event_type,
      conditions: form.value.conditions,
      action_ids: form.value.action_ids,
      priority: Number(form.value.priority),
      is_active: form.value.is_active
    }
    if (editTarget.value) {
      await api.put(`/rules/${editTarget.value.id}`, payload)
    } else {
      await api.post('/rules', payload)
    }
    await load()
    showModal.value = false
    window._showToast(editTarget.value ? 'Rule updated' : 'Rule created', 'success')
  } catch (e) {
    window._showToast(e.response?.data?.error || 'Error', 'error')
  } finally {
    saving.value = false
  }
}

async function toggle(rule) {
  try {
    await api.patch(`/rules/${rule.id}/toggle`)
    await load()
  } catch (e) {
    window._showToast('Error', 'error')
  }
}

async function remove(rule) {
  if (!confirm(`Delete "${rule.name}"?`)) return
  try {
    await api.delete(`/rules/${rule.id}`)
    await load()
    window._showToast('Rule deleted', 'success')
  } catch (e) {
    window._showToast('Error', 'error')
  }
}

function getActionName(id) {
  const a = actions.value.find(a => a.id === id)
  return a ? a.name : `#${id}`
}

function getRuleActionNames(rule) {
  const ids = Array.isArray(rule.actions)
    ? rule.actions.map(a => typeof a === 'object' ? a.id : a)
    : []
  return ids.map(id => getActionName(id))
}
</script>

<template>
  <div>
    <div class="page-header" style="display:flex;justify-content:space-between;align-items:flex-start">
      <div>
        <h1>Trigger Rules</h1>
        <p>Define conditions and actions to execute when events fire</p>
      </div>
      <button class="btn btn-primary" @click="openCreate">+ New Rule</button>
    </div>

    <div v-if="loading" style="text-align:center;padding:60px">
      <span class="spinner spinner-dark"></span>
    </div>

    <div v-else class="card">
      <div style="overflow-x:auto">
        <table class="table">
          <thead>
            <tr>
              <th>Status</th>
              <th>Name</th>
              <th>Event Type</th>
              <th>Conditions</th>
              <th>Actions</th>
              <th>Priority</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="rule in rules" :key="rule.id">
              <td>
                <label class="toggle">
                  <input type="checkbox" :checked="rule.is_active" @change="toggle(rule)" />
                  <span class="toggle-slider"></span>
                </label>
              </td>
              <td>
                <div class="font-semibold">{{ rule.name }}</div>
                <div class="text-muted text-sm">{{ rule.description }}</div>
              </td>
              <td>
                <span :class="['chip', EVENT_TYPE_CHIP[rule.event_type] || 'chip-blue']">
                  {{ rule.event_type }}
                </span>
              </td>
              <td>
                <div class="text-sm">
                  <span v-if="!rule.conditions?.length" class="text-muted">Always</span>
                  <div v-for="(c, i) in rule.conditions" :key="i" class="cond-pill">
                    {{ c.field }} {{ c.operator }} {{ c.value }}
                  </div>
                </div>
              </td>
              <td>
                <div class="flex" style="flex-wrap:wrap;gap:4px">
                  <span v-for="name in getRuleActionNames(rule)" :key="name" class="badge badge-purple">
                    {{ name }}
                  </span>
                  <span v-if="!getRuleActionNames(rule).length" class="text-muted text-sm">None</span>
                </div>
              </td>
              <td>
                <span class="badge badge-gray">{{ rule.priority }}</span>
              </td>
              <td>
                <div class="flex gap-2">
                  <button class="btn btn-secondary btn-sm" @click="openEdit(rule)">Edit</button>
                  <button class="btn btn-danger btn-sm" @click="remove(rule)">Del</button>
                </div>
              </td>
            </tr>
            <tr v-if="!rules.length">
              <td colspan="7">
                <div class="empty-state">
                  <div class="icon">⚙</div>
                  <h3>No rules yet</h3>
                  <p>Create your first trigger rule</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
        <div class="modal" style="max-width:680px">
          <div class="modal-header">
            <h3>{{ editTarget ? 'Edit Rule' : 'New Trigger Rule' }}</h3>
            <button class="btn btn-ghost btn-sm" @click="showModal = false">✕</button>
          </div>
          <div class="modal-body">
            <div class="grid-2" style="margin-bottom:16px">
              <div class="form-group" style="margin-bottom:0">
                <label class="form-label">Rule Name</label>
                <input v-model="form.name" class="form-control" placeholder="Cart Abandonment" required />
              </div>
              <div class="form-group" style="margin-bottom:0">
                <label class="form-label">Event Type</label>
                <select v-model="form.event_type" class="form-control form-select">
                  <option v-for="t in EVENT_TYPES" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Description</label>
              <input v-model="form.description" class="form-control" placeholder="Optional description" />
            </div>
            <div class="form-group">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                <label class="form-label" style="margin:0">Conditions</label>
                <button class="btn btn-secondary btn-sm" @click="addCondition">+ Add Condition</button>
              </div>
              <div v-if="!form.conditions.length" class="text-muted text-sm" style="padding:12px;background:var(--bg);border-radius:6px;text-align:center">
                No conditions — rule fires on every matching event
              </div>
              <div v-for="(cond, i) in form.conditions" :key="i" class="cond-row">
                <input v-model="cond.field" class="form-control" placeholder="field (e.g. cart_value)" style="flex:2" />
                <select v-model="cond.operator" class="form-control form-select" style="flex:2">
                  <option v-for="op in OPERATORS" :key="op.value" :value="op.value">{{ op.label }}</option>
                </select>
                <input v-model="cond.value" class="form-control" placeholder="value" style="flex:1" />
                <button class="btn btn-ghost btn-sm" @click="removeCondition(i)" style="color:var(--danger)">✕</button>
              </div>
            </div>

            <div class="form-group">
              <label class="form-label">Linked Actions</label>
              <div class="action-picker">
                <label v-for="action in actions" :key="action.id" class="action-check">
                  <input type="checkbox" :checked="form.action_ids.includes(action.id)" @change="toggleAction(action.id)" />
                  <span>{{ action.name }}</span>
                  <span class="badge badge-gray" style="margin-left:auto">{{ action.type }}</span>
                </label>
              </div>
            </div>

            <div class="grid-2">
              <div class="form-group">
                <label class="form-label">Priority (higher = first)</label>
                <input v-model="form.priority" type="number" class="form-control" min="0" />
              </div>
              <div class="form-group" style="display:flex;align-items:center;gap:10px;padding-top:22px">
                <label class="toggle">
                  <input type="checkbox" v-model="form.is_active" />
                  <span class="toggle-slider"></span>
                </label>
                <span>Active</span>
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" @click="showModal = false">Cancel</button>
            <button class="btn btn-primary" @click="save" :disabled="saving">
              <span v-if="saving" class="spinner"></span>
              {{ editTarget ? 'Update' : 'Create' }}
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.cond-pill {
  display: inline-block;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 1px 6px;
  font-size: 11px;
  font-family: monospace;
  margin: 2px 2px 0 0;
}
.cond-row {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 8px;
}
.action-picker {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
  max-height: 200px;
  overflow-y: auto;
}
.action-check {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  transition: background 0.1s;
}
.action-check:last-child { border-bottom: none; }
.action-check:hover { background: var(--bg); }
.action-check input { accent-color: var(--primary); }
</style>
