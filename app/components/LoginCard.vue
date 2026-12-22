<script setup lang="ts">
import { computed, ref } from 'vue'
import { NAME_LANGUAGE_NOTICE, hasProfanity } from '#shared/utils/chat-language'
import { cleanName } from '#shared/utils/name'

const props = defineProps<{ name: string; error: string }>()
const emit = defineEmits<{ (e: 'join', name: string): void }>()
const draftName = ref(props.name)
const hasBlockedWords = computed(() => hasProfanity(cleanName(draftName.value)))
const message = computed(() => hasBlockedWords.value ? NAME_LANGUAGE_NOTICE : props.error)

function submit() {
  if (!draftName.value.trim() || hasBlockedWords.value) return
  emit('join', draftName.value)
}
</script>

<template>
  <div class="onboarding">
    <div class="onboarding-card">
      <div class="brand">
        <img class="logo" src="/logo.svg" alt="">
        <div class="name">Pulse Chat</div>
      </div>

      <h1>歡迎回來</h1>
      <p class="sub">輸入你的顯示名稱即可加入聊天。</p>

      <label for="name">顯示名稱</label>
      <input
        id="name"
        v-model="draftName"
        placeholder="例如：Vic Chiang"
        maxlength="20"
        autofocus
        :aria-invalid="hasBlockedWords"
        :aria-describedby="message ? 'name-error' : undefined"
        @keyup.enter="submit"
      />
      <p v-if="message" id="name-error" class="form-error" role="alert">{{ message }}</p>

      <button class="primary" :disabled="!draftName.trim() || hasBlockedWords" @click="submit">
        進入聊天室
      </button>

      <div class="foot">由 Nuxt 4 · Vue 3 · WebSocket 驅動</div>
    </div>
  </div>
</template>
