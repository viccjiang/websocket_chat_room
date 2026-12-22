<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { initials, avatarColor } from '../utils/avatar'

const props = defineProps<{
  username: string
  connected: boolean
  members: string[]
  channel: string
  open: boolean // 只影響手機寬度，較寬的畫面固定顯示
}>()

const emit = defineEmits<{
  (e: 'leave'): void
  (e: 'close'): void
}>()

const closeRef = ref<HTMLButtonElement | null>(null)
watch(() => props.open, open => open && closeRef.value?.focus(), { flush: 'post' })

// 自己排在最前面，其他人依名稱排序
const others = computed(() => props.members
  .filter(name => name !== props.username)
  .sort((a, b) => a.localeCompare(b, 'zh-Hant')))
</script>

<template>
  <aside id="sidebar" class="sidebar" :class="{ open }" @keydown.esc="emit('close')">
    <div class="workspace">
      <img class="logo" src="/logo.svg" alt="">
      <div class="name">Pulse Chat</div>
      <button ref="closeRef" class="close-btn" @click="emit('close')">關閉</button>
    </div>

    <div class="nav">
      <div class="section">
        <div class="section-title">頻道</div>
        <div class="item active">
          <span class="label"># {{ channel }}</span>
        </div>
      </div>

      <div v-if="members.length" class="section">
        <div id="members-title" class="section-title">在線成員 · {{ members.length }}</div>
        <ul class="members" aria-labelledby="members-title">
          <li class="item">
            <span class="avatar" :style="{ background: avatarColor(username) }" aria-hidden="true">
              {{ initials(username).slice(0, 1) }}
              <span class="presence on"></span>
            </span>
            <span class="label">{{ username }}（你）</span>
          </li>
          <li v-for="name in others" :key="name" class="item">
            <span class="avatar" :style="{ background: avatarColor(name) }" aria-hidden="true">
              {{ initials(name).slice(0, 1) }}
              <span class="presence on"></span>
            </span>
            <span class="label" :title="name">{{ name }}</span>
          </li>
        </ul>
      </div>
    </div>

    <div class="me">
      <div class="avatar" :style="{ background: avatarColor(username) }">
        {{ initials(username) }}
      </div>
      <div class="name">{{ username }}</div>
      <button class="leave-btn" @click="emit('leave')">離開</button>
    </div>
  </aside>
</template>
