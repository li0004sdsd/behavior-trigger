<script setup>
import { ref, onMounted, watch } from 'vue'
import api from '../api'

const events = ref([])
const pagination = ref({ page: 1, limit: 20, total: 0, pages: 1 })
const loading = ref(false)
const filterType = ref('')
const filterUser = ref('')

const EVENT_TYPES = ['', 'page_view', 'product_view', 'add_to_cart', 'purchase', 'search']
const EVENT_TYPE_CHIP = {
  page_view: 'chip-blue',
  product_view: 'chip-purple',
  add_to_cart: 'chip-orange',
  purchase: 'chip-green',
  search: 'chip-red'
}

async function load(page = 1) {
  loading.value = true
  try {
    const params = { page, limit: 20 }
    if (filterType.value) params.event_type = filterType.value
    if (filterUser.value) params.user_id = filterUser.value
    const res = await api.get('/events', { params })
    events.value = res.data.data
    pagination.value = res.data.pagination
  } finally {
    loading.value = false
  }
}

watch([filterType, filterUser], () => load(1))
onMounted(() => load())

function fmtTs(ts) {
  if (!ts) return ''
  return new Date(ts.replace(' ', 'T')).toLocaleString()
}

function fmtProps(propsStr) {
  try {
    const p = typeof propsStr === 'string' ? JSON.parse(propsStr) : propsStr
    return Object.entries(p).map(([k, v]) => `${k}: ${v}`).join(', ')
  } catch { return propsStr }
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1>Behavior Events</h1>
      <p>All ingested user events across all sessions</p>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="flex items-center gap-3">
          <select v-model="filterType" class="form-control form-select" style="width:180px">
            <option value="">All Types</option>
            <option v-for="t in EVENT_TYPES.slice(1)" :key="t" :value="t">{{ t }}</option>
          </select>
          <input v-model="filterUser" class="form-control" style="width:160px" placeholder="Filter by User ID" />
        </div>
        <span class="text-muted text-sm">{{ pagination.total.toLocaleString() }} total</span>
      </div>

      <div v-if="loading" style="text-align:center;padding:40px">
        <span class="spinner spinner-dark"></span>
      </div>

      <div v-else style="overflow-x:auto">
        <table class="table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Type</th>
              <th>User</th>
              <th>Session</th>
              <th>Properties</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="ev in events" :key="ev.id">
              <td class="text-muted text-sm">#{{ ev.id }}</td>
              <td>
                <span :class="['chip', EVENT_TYPE_CHIP[ev.event_type] || 'chip-blue']">
                  {{ ev.event_type }}
                </span>
              </td>
              <td>{{ ev.user_id || '—' }}</td>
              <td class="text-sm text-muted">{{ ev.session_id || '—' }}</td>
              <td class="text-sm" style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">
                {{ fmtProps(ev.properties) }}
              </td>
              <td class="text-muted text-sm">{{ fmtTs(ev.timestamp) }}</td>
            </tr>
            <tr v-if="!events.length">
              <td colspan="6">
                <div class="empty-state">
                  <div class="icon">⚡</div>
                  <h3>No events found</h3>
                  <p>Ingest some events to see them here</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="pagination.pages > 1" class="pagination">
        <button class="btn btn-secondary btn-sm" :disabled="pagination.page === 1" @click="load(pagination.page - 1)">
          Previous
        </button>
        <span class="text-muted text-sm">Page {{ pagination.page }} of {{ pagination.pages }}</span>
        <button class="btn btn-secondary btn-sm" :disabled="pagination.page === pagination.pages" @click="load(pagination.page + 1)">
          Next
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding: 16px;
  border-top: 1px solid var(--border);
}
</style>
