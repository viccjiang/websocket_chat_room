<script setup lang="ts">
import { computed } from 'vue'
import { initials, avatarColor } from '../utils/avatar'

const props = defineProps<{
  username: string
  connected: boolean
  online: number
  members: string[]
  channel: string
}>()

const emit = defineEmits<{ (e: 'leave'): void }>()

// 自己排在最前面，其他人依名稱排序
const others = computed(() => props.members
  .filter(name => name !== props.username)
  .sort((a, b) => a.localeCompare(b, 'zh-Hant')))
</script>

<template>
  <aside class="sidebar">
    <div class="workspace">
      <div class="logo">P</div>
      <div class="info">
        <div class="name">Pulse Workspace</div>
        <div class="plan">即時聊天室</div>
      </div>
    </div>

    <div class="nav">
      <div class="section">
        <div class="section-title">頻道</div>
        <div class="item active">
          <span class="hash">#</span>
          <span class="label">{{ channel }}</span>
        </div>
      </div>

      <div v-if="members.length" class="section">
        <div id="members-title" class="section-title">在線成員 · {{ members.length }}</div>
        <ul class="members" aria-labelledby="members-title">
          <li class="item">
            <span class="presence"></span>
            <span class="label">{{ username }}（你）</span>
          </li>
          <li v-for="name in others" :key="name" class="item">
            <span class="presence"></span>
            <span class="label" :title="name">{{ name }}</span>
          </li>
        </ul>
      </div>
    </div>

    <div class="me">
      <div class="avatar" :style="{ background: avatarColor(username) }">
        {{ initials(username) }}
      </div>
      <div class="info">
        <div class="name">{{ username }}</div>
        <div class="status">
          <span class="dot" :class="{ on: connected }"></span>
          {{ connected ? '在線' : '離線' }} · {{ online }} 人
        </div>
      </div>
      <button class="leave-btn" title="離開" @click="emit('leave')">⎋</button>
    </div>
  </aside>
</template>
