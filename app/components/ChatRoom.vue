<script setup lang="ts">
import { ref, nextTick, watch, computed } from 'vue'
import type { ChatMessage, ChatNotice } from '../types/chat'
import { formatTime } from '../utils/formatTime'
import { initials, avatarColor } from '../utils/avatar'
import { CHAT_LANGUAGE_NOTICE, hasProfanity } from '#shared/utils/chat-language'

const props = defineProps<{
  username: string
  connected: boolean
  online: number
  messages: ChatMessage[]
  notice: ChatNotice | null
  channel: string
}>()

const emit = defineEmits<{
  (e: 'send', text: string): void
  (e: 'retry'): void
}>()

const input = ref('')
const hasBlockedWords = computed(() => hasProfanity(input.value))
const listRef = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)

function scrollToBottom() {
  nextTick(() => {
    if (listRef.value) listRef.value.scrollTop = listRef.value.scrollHeight
  })
}

function handleSend() {
  if (!props.connected || !input.value.trim() || hasBlockedWords.value) return
  emit('send', input.value)
  input.value = ''
  autoResize()
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    handleSend()
  }
}

function autoResize() {
  const el = textareaRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 160) + 'px'
}

// 把訊息分組：同一使用者連續發言合併顯示
interface RenderItem {
  kind: 'chat' | 'system'
  msg: ChatMessage
  grouped: boolean
  isMine: boolean
}

const rendered = computed<RenderItem[]>(() => {
  const out: RenderItem[] = []
  let prev: ChatMessage | null = null
  for (const m of props.messages) {
    if (m.type === 'system') {
      out.push({ kind: 'system', msg: m, grouped: false, isMine: false })
      prev = null
      continue
    }
    const grouped = !!prev
      && prev.type === 'chat'
      && prev.user === m.user
      && m.time - prev.time < 5 * 60 * 1000
    out.push({
      kind: 'chat',
      msg: m,
      grouped,
      isMine: m.user === props.username
    })
    prev = m
  }
  return out
})

// 提示列出現或消失會改變訊息區高度，也要重新捲到底
watch([() => props.messages.length, () => props.notice], scrollToBottom)
</script>

<template>
  <section class="chat">
    <header class="chat-header">
      <div class="channel">
        <span class="hash">#</span>
        <span class="name">{{ channel }}</span>
        <span class="topic">即時廣播頻道 · 任何人都能看見訊息</span>
      </div>
      <div class="header-actions">
        <span class="pill">
          <span class="dot" :class="{ on: connected }"></span>
          {{ connected ? 'Connected' : 'Disconnected' }}
        </span>
        <span class="pill">{{ online }} online</span>
      </div>
    </header>

    <div v-if="notice" class="notice" :class="notice.level" role="alert">
      <span>{{ notice.text }}</span>
      <button v-if="notice.canRetry" @click="emit('retry')">重新連線</button>
    </div>

    <main ref="listRef" class="message-list">
      <div v-if="messages.length === 0" class="empty">
        <div class="icon">💬</div>
        <div class="title">#{{ channel }} 還沒有訊息</div>
        <div class="desc">成為第一個打招呼的人吧。</div>
      </div>

      <template v-else>
        <div class="day-divider">
          <div class="line"></div>
          <div class="label">今天</div>
          <div class="line"></div>
        </div>

        <template v-for="(item, i) in rendered" :key="i">
          <div v-if="item.kind === 'system'" class="system-msg">
            {{ item.msg.text }}
          </div>
          <div
            v-else
            class="message"
            :class="{ grouped: item.grouped, mine: item.isMine }"
          >
            <div
              class="avatar"
              :style="{ background: avatarColor(item.msg.user || '') }"
            >
              {{ initials(item.msg.user || '?') }}
            </div>
            <div class="body">
              <div class="meta">
                <span class="name">{{ item.isMine ? '你' : item.msg.user }}</span>
                <span class="time">{{ formatTime(item.msg.time) }}</span>
              </div>
              <div class="bubble">{{ item.msg.text }}</div>
            </div>
          </div>
        </template>
      </template>
    </main>

    <div class="composer">
      <div class="composer-inner">
        <textarea
          ref="textareaRef"
          v-model="input"
          :disabled="!connected"
          :aria-invalid="hasBlockedWords"
          :aria-describedby="hasBlockedWords ? 'chat-language-notice' : undefined"
          :placeholder="`傳訊息到 #${channel}`"
          rows="1"
          maxlength="500"
          @input="autoResize"
          @keydown="onKeydown"
        />
        <div class="toolbar">
          <div class="tools">
            <button class="tool" title="附件">+</button>
            <button class="tool" title="表情">☺</button>
            <button class="tool" title="提及">@</button>
          </div>
          <button
            class="send"
            :disabled="!connected || !input.trim() || hasBlockedWords"
            @click="handleSend"
          >
            送出
          </button>
        </div>
      </div>
      <div id="chat-language-notice" class="language-notice" aria-live="polite">{{ hasBlockedWords ? CHAT_LANGUAGE_NOTICE : '' }}</div>
      <div class="hint">
        <kbd>Enter</kbd> 送出 · <kbd>Shift</kbd> + <kbd>Enter</kbd> 換行
      </div>
    </div>
  </section>
</template>
