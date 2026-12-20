<script setup lang="ts">
import { ref } from 'vue'

const props = defineProps<{ name: string; error: string }>()
const emit = defineEmits<{ (e: 'join', name: string): void }>()
const draftName = ref(props.name)

function submit() {
  if (!draftName.value.trim()) return
  emit('join', draftName.value)
}
</script>

<template>
  <div class="onboarding">
    <div class="onboarding-card">
      <div class="brand">
        <div class="logo">P</div>
        <div class="name">Pulse Chat</div>
      </div>

      <h1>歡迎回來</h1>
      <p class="sub">輸入你的顯示名稱即可加入即時團隊對話。</p>

      <label for="name">顯示名稱</label>
      <input
        id="name"
        v-model="draftName"
        placeholder="例如：Vic Chiang"
        maxlength="20"
        autofocus
        @keyup.enter="submit"
      />
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>

      <button class="primary" :disabled="!draftName.trim()" @click="submit">
        進入工作區
      </button>

      <div class="foot">由 Nuxt 4 · Vue 3 · WebSocket 驅動</div>
    </div>
  </div>
</template>
