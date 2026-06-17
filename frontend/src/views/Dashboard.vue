<script setup>
import { ref, onMounted } from 'vue'
import api from '../api'

const overview = ref(null)
const recentEvents = ref([])
const topRules = ref([])
const loading = ref(true)

const EVENT_TYPE_CHIP = {
  page_view: 'chip-blue',
  product_view: 'chip-purple',
  add_to_cart: 'chip-orange',
  purchase: 'chip-green',
  search: 'chip-red'
}

onMounted(async () => {
  try {
    const [ovRes, evRes, ruleRes] = await Promise.all([
      api.get('/analytics/overview'),
      api.get('/events?limit=8'),
      api.get('/analytics/rule-performance')
    ])
    overview.value = ovRes.data
    recentEvents.value = evRes.data.data
    topRules.value = ruleRes.data.data.sort((a, b) => b.fire_count - a.fire_count).slice(0, 5)
  } finally {
    loading.value = false
  }
})

function fmtMoney(v) {
  return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function fmtTs(ts) {
  if (!ts) return ''
  return new Date(ts.replace(' ', 'T')).toLocaleString()
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1>Dashboard</h1>
      <p>Overview of your behavior-triggered marketing system</p>
    </div>

    <div v-if="loading" style="text-align:center;padding:60px">
      <span class="spinner spinner-dark"></span>
    </div>

    <template v-else>
      <div class="grid-4 mb-6">
        <div class="stat-card">
          <div class="stat-label">Total Events</div>
          <div class="stat-value">{{ overview?.total_events?.toLocaleString() }}</div>
          <div class="stat-sub">All ingested events</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Triggers Fired</div>
          <div class="stat-value">{{ overview?.total_triggers?.toLocaleString() }}</div>
          <div class="stat-sub">Rule activations</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Active Rules</div>
          <div class="stat-value">{{ overview?.total_rules_active }}</div>
          <div class="stat-sub">Currently running</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Revenue Attributed</div>
          <div class="stat-value" style="font-size:22px">{{ fmtMoney(overview?.revenue_attributed || 0) }}</div>
          <div class="stat-sub">From triggered purchases</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Recent Events</span>
            <RouterLink to="/events" class="btn btn-ghost btn-sm">View all</RouterLink>
          </div>
          <div style="overflow-x:auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>User</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ev in recentEvents" :key="ev.id">
                  <td>
                    <span :class="['chip', EVENT_TYPE_CHIP[ev.event_type] || 'chip-blue']">
                      {{ ev.event_type }}
                    </span>
                  </td>
                  <td>{{ ev.user_id || '—' }}</td>
                  <td class="text-muted text-sm">{{ fmtTs(ev.timestamp) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Top Trigger Rules</span>
            <RouterLink to="/rules" class="btn btn-ghost btn-sm">Manage</RouterLink>
          </div>
          <div style="overflow-x:auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Fires</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="rule in topRules" :key="rule.rule_id">
                  <td>
                    <div class="font-semibold">{{ rule.rule_name }}</div>
                    <div class="text-muted text-sm">{{ rule.event_type }}</div>
                  </td>
                  <td>
                    <span class="badge badge-info">{{ rule.fire_count }}</span>
                  </td>
                  <td class="text-sm">{{ fmtMoney(rule.revenue_attributed) }}</td>
                </tr>
                <tr v-if="!topRules.length">
                  <td colspan="3" class="text-muted text-sm" style="text-align:center;padding:24px">No data yet</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
