<script setup>
import { ref, onMounted } from 'vue'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { BarChart, LineChart, PieChart, FunnelChart } from 'echarts/charts'
import {
  GridComponent, TooltipComponent, LegendComponent,
  TitleComponent, DataZoomComponent
} from 'echarts/components'
import VChart from 'vue-echarts'
import api from '../api'

use([CanvasRenderer, BarChart, LineChart, PieChart, FunnelChart,
  GridComponent, TooltipComponent, LegendComponent, TitleComponent, DataZoomComponent])

const overview = ref(null)
const rulePerf = ref([])
const actionPerf = ref([])
const timeline = ref([])
const funnel = ref([])
const loading = ref(true)

onMounted(async () => {
  try {
    const [ovRes, rpRes, apRes, tlRes, fnRes] = await Promise.all([
      api.get('/analytics/overview'),
      api.get('/analytics/rule-performance'),
      api.get('/analytics/action-performance'),
      api.get('/analytics/timeline'),
      api.get('/analytics/funnel')
    ])
    overview.value = ovRes.data
    rulePerf.value = rpRes.data.data
    actionPerf.value = apRes.data.data
    timeline.value = tlRes.data.data
    funnel.value = fnRes.data.funnel
  } finally {
    loading.value = false
  }
})

function fmtMoney(v) {
  return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
}

function timelineOption() {
  const days = timeline.value.map(d => d.day)
  const counts = timeline.value.map(d => d.count)
  return {
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
    grid: { left: 40, right: 20, top: 20, bottom: 40 },
    xAxis: { type: 'category', data: days, axisLabel: { fontSize: 11, rotate: 30 } },
    yAxis: { type: 'value', minInterval: 1 },
    series: [{
      type: 'line',
      data: counts,
      smooth: true,
      areaStyle: { color: 'rgba(79,70,229,0.12)' },
      lineStyle: { color: '#4f46e5', width: 2 },
      itemStyle: { color: '#4f46e5' },
      symbol: 'circle',
      symbolSize: 4
    }]
  }
}

function rulePerfOption() {
  const names = rulePerf.value.map(r => r.rule_name)
  const fires = rulePerf.value.map(r => r.fire_count)
  const rates = rulePerf.value.map(r => r.fire_rate)
  return {
    tooltip: { trigger: 'axis' },
    legend: { bottom: 0, data: ['Fire Count', 'Fire Rate %'] },
    grid: { left: 40, right: 50, top: 20, bottom: 60 },
    xAxis: { type: 'category', data: names, axisLabel: { fontSize: 11, rotate: 20 } },
    yAxis: [
      { type: 'value', name: 'Fires', minInterval: 1 },
      { type: 'value', name: 'Rate %', max: 100, axisLabel: { formatter: '{value}%' } }
    ],
    series: [
      { name: 'Fire Count', type: 'bar', data: fires, itemStyle: { color: '#4f46e5' } },
      { name: 'Fire Rate %', type: 'line', yAxisIndex: 1, data: rates, smooth: true, itemStyle: { color: '#22c55e' } }
    ]
  }
}

function actionPerfOption() {
  const data = actionPerf.value.map(a => ({ name: a.action_type, value: a.execution_count }))
  return {
    tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
    legend: { orient: 'vertical', left: 10, top: 'center' },
    series: [{
      type: 'pie',
      radius: ['40%', '70%'],
      center: ['60%', '50%'],
      data,
      label: { formatter: '{b}\n{c}' },
      emphasis: { itemStyle: { shadowBlur: 10, shadowOffsetX: 0, shadowColor: 'rgba(0,0,0,0.2)' } }
    }]
  }
}

function funnelOption() {
  const data = funnel.value.map(f => ({ name: f.stage, value: f.count }))
  return {
    tooltip: { trigger: 'item' },
    legend: { bottom: 0 },
    series: [{
      type: 'funnel',
      left: '10%',
      width: '80%',
      top: 20,
      bottom: 50,
      data,
      label: { position: 'inside', formatter: '{b}: {c}' },
      labelLine: { show: false }
    }]
  }
}
</script>

<template>
  <div>
    <div class="page-header">
      <h1>Analytics</h1>
      <p>Rule performance, action success rates, and revenue attribution</p>
    </div>

    <div v-if="loading" style="text-align:center;padding:60px">
      <span class="spinner spinner-dark"></span>
    </div>

    <template v-else>
      <div class="grid-4 mb-6">
        <div class="stat-card">
          <div class="stat-label">Total Events</div>
          <div class="stat-value">{{ overview?.total_events?.toLocaleString() }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Triggers Fired</div>
          <div class="stat-value">{{ overview?.total_triggers?.toLocaleString() }}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Conversion Rate</div>
          <div class="stat-value">{{ overview?.conversion_rate }}%</div>
          <div class="stat-sub">Page view → Purchase</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Revenue Attributed</div>
          <div class="stat-value" style="font-size:22px">{{ fmtMoney(overview?.revenue_attributed || 0) }}</div>
        </div>
      </div>

      <div class="card mb-6">
        <div class="card-header">
          <span class="font-semibold">Trigger Fires — Last 30 Days</span>
        </div>
        <div class="card-body" style="padding-bottom:8px">
          <VChart :option="timelineOption()" style="height:220px" autoresize />
        </div>
      </div>

      <div class="grid-2 mb-6">
        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Rule Performance</span>
          </div>
          <div class="card-body" style="padding-bottom:8px">
            <VChart :option="rulePerfOption()" style="height:260px" autoresize />
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Action Execution by Type</span>
          </div>
          <div class="card-body" style="padding-bottom:8px">
            <VChart :option="actionPerfOption()" style="height:260px" autoresize />
          </div>
        </div>
      </div>

      <div class="grid-2 mb-6">
        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Conversion Funnel</span>
          </div>
          <div class="card-body" style="padding-bottom:8px">
            <VChart :option="funnelOption()" style="height:260px" autoresize />
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <span class="font-semibold">Rule Details</span>
          </div>
          <div style="overflow-x:auto">
            <table class="table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Fires</th>
                  <th>Rate</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="rule in rulePerf" :key="rule.rule_id">
                  <td>
                    <div class="font-semibold">{{ rule.rule_name }}</div>
                    <div class="text-muted text-sm">{{ rule.event_type }}</div>
                  </td>
                  <td><span class="badge badge-info">{{ rule.fire_count }}</span></td>
                  <td class="text-sm">{{ rule.fire_rate }}%</td>
                  <td class="text-sm">{{ fmtMoney(rule.revenue_attributed) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <span class="font-semibold">Action Performance</span>
        </div>
        <div style="overflow-x:auto">
          <table class="table">
            <thead>
              <tr>
                <th>Action Type</th>
                <th>Executions</th>
                <th>Success Rate</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="a in actionPerf" :key="a.action_type">
                <td>
                  <span class="chip chip-blue">{{ a.action_type }}</span>
                </td>
                <td>{{ a.execution_count }}</td>
                <td>
                  <div class="flex items-center gap-2">
                    <div class="rate-bar">
                      <div class="rate-fill" :style="{width: a.success_rate + '%'}"></div>
                    </div>
                    <span class="text-sm">{{ a.success_rate }}%</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.rate-bar {
  width: 100px;
  height: 8px;
  background: var(--bg);
  border-radius: 4px;
  overflow: hidden;
  border: 1px solid var(--border);
}
.rate-fill {
  height: 100%;
  background: var(--primary);
  border-radius: 4px;
  transition: width 0.5s;
}
</style>
