<script setup lang="ts">
import { initials, avatarColor } from '../utils/avatar'

defineProps<{
  username: string
  connected: boolean
  online: number
  activeChannel: string
}>()

const emit = defineEmits<{ (e: 'leave'): void }>()

const channels = [
  { id: 'general', name: 'general', badge: 0 },
  { id: 'random', name: 'random', badge: 0 },
  { id: 'engineering', name: 'engineering', badge: 3 },
  { id: 'design', name: 'design', badge: 0 }
]

const dms = [
  { id: 'alice', name: 'Alice Chen', online: true },
  { id: 'bob', name: 'Bob Wang', online: false },
  { id: 'carol', name: 'Carol Lin', online: true }
]
</script>

<template>
  <aside class="sidebar">
    <div class="workspace">
      <div class="logo">P</div>
      <div class="info">
        <div class="name">Pulse Workspace</div>
        <div class="plan">Team · Free</div>
      </div>
    </div>

    <nav class="nav">
      <div class="section">
        <div class="section-title">
          <span>頻道</span>
          <button class="add" title="新增頻道">+</button>
        </div>
        <button
          v-for="c in channels"
          :key="c.id"
          class="item"
          :class="{ active: c.id === activeChannel }"
        >
          <span class="hash">#</span>
          <span class="label">{{ c.name }}</span>
          <span v-if="c.badge > 0" class="badge">{{ c.badge }}</span>
        </button>
      </div>

      <div class="section">
        <div class="section-title">
          <span>私訊</span>
          <button class="add" title="新增私訊">+</button>
        </div>
        <button v-for="d in dms" :key="d.id" class="item">
          <span class="presence" :class="{ on: d.online }"></span>
          <span class="label">{{ d.name }}</span>
        </button>
      </div>
    </nav>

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
