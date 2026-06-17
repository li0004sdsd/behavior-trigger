<script setup>
import { ref, onMounted, computed } from 'vue'
import api from '../api'

const actions = ref([])
const loading = ref(false)
const showModal = ref(false)
const editTarget = ref(null)
const saving = ref(false)

const ACTION_TYPES = ['send_email', 'send_sms', 'show_popup', 'add_to_segment']
const TYPE_META = {
  send_email: { label: 'Send Email', color: 'chip-blue', icon: '✉' },
  send_sms: { label: 'Send SMS', color: 'chip-green', icon: '💬' },
  show_popup: { label: 'Show Popup', color: 'chip-purple', icon: '🪟' },
  add_to_segment: { label: 'Add to Segment', color: 'chip-orange', icon: '🏷' }
}

const form = ref({ name: '', type: 'send_email', config: '{}', is_active: true })

async function load() {
  loading.value = true
  try {
    const res = await api.get('/actions')
    actions.value = res.data.data
  } finally {
    loading.value = false
  }
}

onMounted(load)

function openCreate() {
  editTarget.value = null
  form.value = { name: '', type: 'send_email', config: '{}', is_active: true }
  showModal.value = true
}

function openEdit(action) {
  editTarget.value = action
  form.value = {
    name: action.name,
    type: action.type,
    config: JSON.stringify(action.config, null, 2),
    is_active: action.is_active
  }
  showModal.value = true
}

function configPlaceholder(type) {
  const ex = {
    send_email: '{"subject":"Welcome!","template":"welcome"}',
    send_sms: '{"template":"cart_reminder","from":"+15550001234"}',
    show_popup: '{"discount":"10%","code":"SAVE10"}',
    add_to_segment: '{"segment_name":"VIP Customers"}'
  }
  return ex[type] || '{}'
}

async function save() {
  saving.value = true
  try {
    let config
    try { config = JSON.parse(form.value.config) } catch { config = {} }
    const payload = { name: form.value.name, type: form.value.type, config, is_active: form.value.is_active }
    if (editTarget.value) {
      await api.put(`/actions/${editTarget.value.id}`, payload)
    } else {
      await api.post('/actions', payload)
    }
    await load()
    showModal.value = false
    window._showToast(editTarget.value ? 'Action updated' : 'Action created', 'success')
  } catch (e) {
    window._showToast(e.response?.data?.error || 'Error', 'error')
  } finally {
    saving.value = false
  }
}

async function remove(action) {
  if (!confirm(`Delete "${action.name}"?`)) return
  try {
    await api.delete(`/actions/${action.id}`)
    await load()
    window._showToast('Action deleted', 'success')
  } catch (e) {
    window._showToast('Error deleting action', 'error')
  }
}

const byType = computed(() => {
  const map = {}
  for (const t of ACTION_TYPES) {
    map[t] = actions.value.filter(a => a.type === t)
  }
  return map
})
</script>

<template>
  <div>
    <div class="page-header flex justify-between items-center" style="display:flex">
      <div>
        <h1>Marketing Actions</h1>
        <p>Define actions to execute when trigger rules fire</p>
      </div>
      <button class="btn btn-primary" @click="openCreate">+ New Action</button>
    </div>

    <div v-if="loading" style="text-align:center;padding:60px">
      <span class="spinner spinner-dark"></span>
    </div>

    <div v-else class="grid-2">
      <div v-for="t in ACTION_TYPES" :key="t" class="card">
        <div class="card-header">
          <div class="flex items-center gap-2">
            <span style="font-size:18px">{{ TYPE_META[t].icon }}</span>
            <span class="font-semibold">{{ TYPE_META[t].label }}</span>
          </div>
          <span class="badge badge-gray">{{ byType[t]?.length || 0 }}</span>
        </div>
        <div>
          <div v-if="!byType[t]?.length" class="empty-state" style="padding:24px">
            <p class="text-muted text-sm">No actions of this type</p>
          </div>
          <div v-for="action in byType[t]" :key="action.id" class="action-row">
            <div class="flex items-center gap-2 flex-1" style="min-width:0">
              <div :class="['dot', action.is_active ? 'dot-green' : 'dot-gray']"></div>
              <div style="min-width:0">
                <div class="font-semibold truncate">{{ action.name }}</div>
                <div class="text-muted text-sm">
                  {{ Object.entries(action.config).map(([k,v]) => `${k}: ${v}`).join(', ') || 'No config' }}
                </div>
              </div>
            </div>
            <div class="flex gap-2">
              <button class="btn btn-secondary btn-sm" @click="openEdit(action)">Edit</button>
              <button class="btn btn-danger btn-sm" @click="remove(action)">Del</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <Teleport to="body">
      <div v-if="showModal" class="modal-overlay" @click.self="showModal = false">
        <div class="modal">
          <div class="modal-header">
            <h3>{{ editTarget ? 'Edit Action' : 'New Marketing Action' }}</h3>
            <button class="btn btn-ghost btn-sm" @click="showModal = false">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label class="form-label">Name</label>
              <input v-model="form.name" class="form-control" placeholder="Welcome Email" required />
            </div>
            <div class="form-group">
              <label class="form-label">Type</label>
              <select v-model="form.type" class="form-control form-select">
                <option v-for="t in ACTION_TYPES" :key="t" :value="t">{{ TYPE_META[t].label }}</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Config (JSON)</label>
              <textarea v-model="form.config" class="form-control" :placeholder="configPlaceholder(form.type)" rows="4" style="font-family:monospace;font-size:13px"></textarea>
            </div>
            <div class="form-group" style="display:flex;align-items:center;gap:10px">
              <label class="toggle">
                <input type="checkbox" v-model="form.is_active" />
                <span class="toggle-slider"></span>
              </label>
              <span>Active</span>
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
.action-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}
.action-row:last-child { border-bottom: none; }
.dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.dot-green { background: var(--success); }
.dot-gray { background: #cbd5e1; }
</style>
