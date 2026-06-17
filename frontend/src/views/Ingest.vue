<script setup>
import { ref } from 'vue'
import api from '../api'

const EVENT_TYPES = ['page_view', 'product_view', 'add_to_cart', 'purchase', 'search']

const PRESETS = {
  page_view: { url: '/products/123', referrer: 'google' },
  product_view: { product_id: 'p42', category: 'electronics', price: '299.99' },
  add_to_cart: { product_id: 'p42', cart_value: '450.00', quantity: 2 },
  purchase: { order_id: 'ord9001', amount: '750.00', items: 3 },
  search: { query: 'wireless headphones', results: 24 }
}

const form = ref({
  event_type: 'product_view',
  user_id: '1',
  session_id: 'sess_' + Math.random().toString(36).slice(2, 10),
  properties: JSON.stringify(PRESETS['product_view'], null, 2)
})

function onTypeChange() {
  form.value.properties = JSON.stringify(PRESETS[form.value.event_type] || {}, null, 2)
}

const loading = ref(false)
const result = ref(null)
const error = ref('')

const history = ref([])

async function submit() {
  error.value = ''
  result.value = null
  loading.value = true
  try {
    let props
    try { props = JSON.parse(form.value.properties) } catch { props = {} }
    const payload = {
      event_type: form.value.event_type,
      user_id: form.value.user_id ? parseInt(form.value.user_id) : undefined,
      session_id: form.value.session_id || undefined,
      properties: props
    }
    const res = await api.post('/events/ingest', payload)
    result.value = res.data
    history.value.unshift({ ...payload, event_id: res.data.event_id, triggered: res.data.triggered_rules?.length || 0, ts: new Date().toLocaleTimeString() })
    if (history.value.length > 10) history.value.pop()
    window._showToast(`Event ingested — ${res.data.triggered_rules?.length || 0} rule(s) fired`, 'success')
    form.value.session_id = 'sess_' + Math.random().toString(36).slice(2, 10)
  } catch (e) {
    error.value = e.response?.data?.error || 'Error ingesting event'
    window._showToast(error.value, 'error')
  } finally {
    loading.value = false
  }
}

function bulkLoad() {
  const eventTypes = ['page_view', 'product_view', 'add_to_cart', 'purchase', 'search']
  let count = 0
  const promises = []
  for (let i = 0; i < 10; i++) {
    const t = eventTypes[Math.floor(Math.random() * eventTypes.length)]
    const props = JSON.parse(JSON.stringify(PRESETS[t]))
    if (t === 'add_to_cart') props.cart_value = (Math.random() * 800 + 50).toFixed(2)
    if (t === 'purchase') props.amount = (Math.random() * 2000 + 100).toFixed(2)
    if (t === 'product_view') props.category = ['electronics','clothing','books'][Math.floor(Math.random()*3)]
    promises.push(api.post('/events/ingest', {
      event_type: t,
      user_id: Math.floor(Math.random() * 5) + 1,
      session_id: 'bulk_' + Math.random().toString(36).slice(2, 8),
      properties: props
    }))
  }
  Promise.allSettled(promises).then(results => {
    const ok = results.filter(r => r.status === 'fulfilled').length
    window._showToast(`Bulk: ${ok}/10 events ingested`, 'success')
  })
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1>Ingest Events</h1>
      <p>Manually send behavior events to test trigger rules</p>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <span class="font-semibold">Send Event</span>
          <button class="btn btn-secondary btn-sm" @click="bulkLoad">Bulk Send 10 Events</button>
        </div>
        <div class="card-body">
          <div class="form-group">
            <label class="form-label">Event Type</label>
            <select v-model="form.event_type" class="form-control form-select" @change="onTypeChange">
              <option v-for="t in EVENT_TYPES" :key="t" :value="t">{{ t }}</option>
            </select>
          </div>
          <div class="grid-2">
            <div class="form-group">
              <label class="form-label">User ID (optional)</label>
              <input v-model="form.user_id" type="number" class="form-control" placeholder="1" />
            </div>
            <div class="form-group">
              <label class="form-label">Session ID</label>
              <input v-model="form.session_id" class="form-control" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Properties (JSON)</label>
            <textarea v-model="form.properties" class="form-control" rows="6" style="font-family:monospace;font-size:13px"></textarea>
          </div>

          <div v-if="error" style="background:#fee2e2;color:#b91c1c;padding:10px 14px;border-radius:6px;font-size:13px;margin-bottom:16px">
            {{ error }}
          </div>

          <button class="btn btn-primary" style="width:100%;justify-content:center" @click="submit" :disabled="loading">
            <span v-if="loading" class="spinner"></span>
            Send Event
          </button>
        </div>
      </div>

      <div>
        <div class="card mb-4" v-if="result">
          <div class="card-header">
            <span class="font-semibold">Result</span>
            <span class="badge badge-success">Event #{{ result.event_id }}</span>
          </div>
          <div class="card-body">
            <div v-if="!result.triggered_rules?.length" class="text-muted text-sm">
              No rules matched this event
            </div>
            <div v-else>
              <div class="text-sm font-semibold mb-4">{{ result.triggered_rules.length }} rule(s) fired:</div>
              <div v-for="tr in result.triggered_rules" :key="tr.rule_id" class="trigger-result">
                <div class="font-semibold">{{ tr.rule_name }}</div>
                <div class="text-muted text-sm">
                  Actions: {{ tr.actions_executed.map(a => a.name || a.type).join(', ') || 'none' }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Recent Sends</span>
          </div>
          <div v-if="!history.length" class="empty-state" style="padding:24px">
            <p class="text-muted text-sm">No events sent yet</p>
          </div>
          <div v-for="h in history" :key="h.event_id + h.ts" class="history-row">
            <div>
              <span :class="['chip', 'chip-blue']">{{ h.event_type }}</span>
            </div>
            <div class="text-muted text-sm">User {{ h.user_id || '?' }}</div>
            <div>
              <span :class="['badge', h.triggered > 0 ? 'badge-success' : 'badge-gray']">
                {{ h.triggered }} fired
              </span>
            </div>
            <div class="text-muted text-sm">{{ h.ts }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.trigger-result {
  padding: 10px 12px;
  background: var(--bg);
  border-radius: 6px;
  border: 1px solid var(--border);
  margin-bottom: 8px;
}
.history-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}
.history-row:last-child { border-bottom: none; }
</style>
