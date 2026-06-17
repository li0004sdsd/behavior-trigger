<script setup>
import { ref } from 'vue'
import { RouterView } from 'vue-router'

const toast = ref(null)
const toastType = ref('info')

window._showToast = (msg, type = 'info') => {
  toast.value = msg
  toastType.value = type
  setTimeout(() => { toast.value = null }, 3000)
}
</script>

<template>
  <RouterView />
  <div v-if="toast" :class="['toast', `toast-${toastType}`]">{{ toast }}</div>
</template>
