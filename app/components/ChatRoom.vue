<script setup lang="ts">
import { ref, nextTick, watch, computed } from 'vue'
import type { ChatMessage, ChatNotice } from '../types/chat'
import { formatTime } from '../utils/formatTime'
import { initials, avatarColor } from '../utils/avatar'
import { CHAT_LANGUAGE_NOTICE, hasProfanity } from '#shared/utils/chat-language'
import { REACTIONS, type Reaction } from '#shared/utils/reactions'

const props = defineProps<{
  username: string
  connected: boolean
  online: number
  messages: ChatMessage[]
  typing: string[]
  notice: ChatNotice | null
  channel: string
  membersOpen: boolean
}>()

const emit = defineEmits<{
  (e: 'send', text: string): void
  (e: 'typing'): void
  (e: 'react', id: string, emoji: Reaction, on: boolean): void
  (e: 'openMembers'): void
  (e: 'leave'): void
  (e: 'retry'): void
}>()

const input = ref('')
const hasBlockedWords = computed(() => hasProfanity(input.value))
const listRef = ref<HTMLElement | null>(null)
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const membersRef = ref<HTMLButtonElement | null>(null)
const pickerFor = ref<string | null>(null) // 正在選表情的訊息編號

const typingText = computed(() => {
  if (props.typing.length > 2) return '好幾個人正在輸入…'
  return props.typing.length ? `${props.typing.join('、')} 正在輸入…` : ''
})

function scrollToBottom() {
  nextTick(() => {
    if (listRef.value) listRef.value.scrollTop = listRef.value.scrollHeight
  })
}

// 內容高度改變時，只有原本就在底部才捲動，不打斷正在看舊訊息的人
function stayAtBottom() {
  const el = listRef.value
  if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 40) scrollToBottom()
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

function onInput() {
  autoResize()
  if (textareaRef.value?.value.trim()) emit('typing')
}

function togglePicker(msg: ChatMessage) {
  pickerFor.value = pickerFor.value === msg.id ? null : msg.id ?? null
}

// 選單關閉後按鈕會消失，把焦點還給開啟選單的按鈕，鍵盤操作才不會中斷
function closePicker(e: Event) {
  const trigger = (e.currentTarget as HTMLElement).closest('.message')?.querySelector<HTMLElement>('.react-btn')
  pickerFor.value = null
  trigger?.focus()
}

const usersOf = (msg: ChatMessage, emoji: Reaction) => msg.reactions?.[emoji] ?? []
const hasReacted = (msg: ChatMessage, emoji: Reaction) => usersOf(msg, emoji).includes(props.username)

function toggleReaction(msg: ChatMessage, emoji: Reaction) {
  if (msg.id) emit('react', msg.id, emoji, !hasReacted(msg, emoji))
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
watch([() => props.messages.map(m => m.reactions), pickerFor], stayAtBottom)
watch(() => props.membersOpen, open => !open && membersRef.value?.focus(), { flush: 'post' })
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
        <span class="pill online">{{ online }} online</span>
        <button
          ref="membersRef"
          class="members-btn"
          aria-controls="sidebar"
          :aria-expanded="membersOpen"
          @click="emit('openMembers')"
        >
          成員 {{ online }}
        </button>
        <button class="leave-btn" @click="emit('leave')">離開</button>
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
              <div class="bubble-row">
                <div class="bubble">{{ item.msg.text }}</div>
                <button
                  class="react-btn"
                  aria-label="加上表情回應"
                  :aria-expanded="pickerFor === item.msg.id"
                  :disabled="!connected"
                  @click="togglePicker(item.msg)"
                >
                  ☺
                </button>
              </div>
              <div
                v-if="pickerFor === item.msg.id"
                class="reaction-picker"
                role="group"
                aria-label="選擇表情"
                @keydown.esc="closePicker"
              >
                <button
                  v-for="emoji in REACTIONS"
                  :key="emoji"
                  :aria-pressed="hasReacted(item.msg, emoji)"
                  :disabled="!connected"
                  @click="toggleReaction(item.msg, emoji); closePicker($event)"
                >
                  {{ emoji }}
                </button>
              </div>
              <div v-if="item.msg.reactions" class="reactions">
                <template v-for="emoji in REACTIONS" :key="emoji">
                  <button
                    v-if="usersOf(item.msg, emoji).length"
                    class="reaction"
                    :aria-pressed="hasReacted(item.msg, emoji)"
                    :aria-label="`${emoji} ${usersOf(item.msg, emoji).join('、')}`"
                    :title="usersOf(item.msg, emoji).join('、')"
                    :disabled="!connected"
                    @click="toggleReaction(item.msg, emoji)"
                  >
                    {{ emoji }} {{ usersOf(item.msg, emoji).length }}
                  </button>
                </template>
              </div>
            </div>
          </div>
        </template>
      </template>
    </main>

    <div class="composer">
      <div class="typing">{{ typingText }}</div>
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
          @input="onInput"
          @keydown="onKeydown"
        />
        <div class="toolbar">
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
