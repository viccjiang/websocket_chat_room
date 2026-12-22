<script setup lang="ts">
import { ref, nextTick, watch, computed } from 'vue'
import type { ChatMessage, ChatNotice } from '../types/chat'
import { formatDay, formatTime, isSameDay } from '../utils/formatTime'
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
// 正在選表情的訊息，以及是用什麼方式打開的
const picker = ref<{ id: string; by: 'mouse' | 'touch' | 'key' } | null>(null)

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

const isPicking = (msg: ChatMessage) => !!msg.id && picker.value?.id === msg.id

// 用同一種方式再按一次才關閉；滑鼠停在訊息上時改用觸控或鍵盤，選單要保持打開
function togglePicker(msg: ChatMessage, by: 'touch' | 'key') {
  const isOpen = isPicking(msg) && picker.value?.by === by
  picker.value = isOpen || !msg.id ? null : { id: msg.id, by }
}

// 滑鼠：移到訊息上就打開，移開就關閉
function onHover(e: PointerEvent, msg: ChatMessage, entered: boolean) {
  if (e.pointerType !== 'mouse') return
  if (entered && msg.id) picker.value = { id: msg.id, by: 'mouse' }
  else if (picker.value?.by === 'mouse') picker.value = null
}

// 觸控：點一下訊息打開或關閉，點其他地方關閉
function onTap(e: PointerEvent, msg?: ChatMessage) {
  if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return
  if (!msg) {
    picker.value = null
    return
  }
  togglePicker(msg, 'touch')
  // 訊息在畫面最上方時，捲動一點讓選單完整出現
  nextTick(() => listRef.value?.querySelector('.reaction-picker')?.scrollIntoView({ block: 'nearest' }))
}

function pick(msg: ChatMessage, emoji: Reaction, e: Event) {
  toggleReaction(msg, emoji)
  if (picker.value?.by !== 'mouse') closePicker(e)
}

// 選單關閉後按鈕會消失，把焦點還給開啟選單的按鈕，鍵盤操作才不會中斷
function closePicker(e: Event) {
  const trigger = (e.currentTarget as HTMLElement).closest('.message')?.querySelector<HTMLElement>('.react-btn')
  const byKey = picker.value?.by === 'key'
  picker.value = null
  if (byKey) trigger?.focus()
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
  kind: 'chat' | 'system' | 'day'
  msg: ChatMessage
  grouped: boolean
  isMine: boolean
}

const rendered = computed<RenderItem[]>(() => {
  const out: RenderItem[] = []
  let prev: ChatMessage | null = null
  let day = 0
  for (const m of props.messages) {
    if (!isSameDay(day, m.time)) {
      out.push({ kind: 'day', msg: m, grouped: false, isMine: false })
      day = m.time
      prev = null
    }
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
watch(() => props.messages.map(m => m.reactions), stayAtBottom)
watch(() => props.membersOpen, open => !open && membersRef.value?.focus(), { flush: 'post' })
</script>

<template>
  <section class="chat">
    <header class="chat-header">
      <div class="channel">
        <h1 class="name"># {{ channel }}</h1>
        <span class="topic">公開聊天室，不保存聊天紀錄</span>
      </div>
      <div class="header-actions">
        <span class="status">
          <span class="dot" :class="{ on: connected }"></span>
          {{ connected ? '已連線' : '未連線' }}
        </span>
        <span class="online">成員 {{ online }}</span>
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

    <main ref="listRef" class="message-list" @pointerup="onTap($event)">
      <div v-if="messages.length === 0" class="empty">
        <div class="icon">💬</div>
        <div class="title">#{{ channel }} 還沒有訊息</div>
        <div class="desc">成為第一個打招呼的人吧。</div>
      </div>

      <template v-else>
        <template v-for="(item, i) in rendered" :key="i">
          <div v-if="item.kind === 'day'" class="day-separator">{{ formatDay(item.msg.time) }}</div>
          <div v-else-if="item.kind === 'system'" class="system-msg">
            {{ item.msg.text }}<time>{{ formatTime(item.msg.time) }}</time>
          </div>
          <div
            v-else
            class="message"
            :class="{ grouped: item.grouped, active: isPicking(item.msg) }"
            @pointerenter="onHover($event, item.msg, true)"
            @pointerleave="onHover($event, item.msg, false)"
            @pointerup.stop="onTap($event, item.msg)"
          >
            <time v-if="item.grouped">{{ formatTime(item.msg.time) }}</time>
            <div v-else class="avatar" :style="{ background: avatarColor(item.msg.user || '') }" aria-hidden="true">
              {{ initials(item.msg.user || '?') }}
            </div>
            <div class="body">
              <div v-if="!item.grouped" class="meta">
                <span class="name">{{ item.msg.user }}{{ item.isMine ? '（你）' : '' }}</span>
                <time>{{ formatTime(item.msg.time) }}</time>
              </div>
              <div class="text">{{ item.msg.text }}</div>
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
            <div class="message-actions" @keydown.esc="closePicker">
              <button
                class="react-btn"
                aria-label="加上表情回應"
                :aria-expanded="isPicking(item.msg)"
                :disabled="!connected"
                @click="togglePicker(item.msg, 'key')"
              >
                ☺
              </button>
              <div v-if="isPicking(item.msg)" class="reaction-picker" role="group" aria-label="選擇表情">
                <button
                  v-for="emoji in REACTIONS"
                  :key="emoji"
                  :aria-pressed="hasReacted(item.msg, emoji)"
                  :disabled="!connected"
                  @click="pick(item.msg, emoji, $event)"
                >
                  {{ emoji }}
                </button>
              </div>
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
          @focus="picker = null"
          @input="onInput"
          @keydown="onKeydown"
        />
        <button
          class="send"
          aria-label="送出"
          :disabled="!connected || !input.trim() || hasBlockedWords"
          @click="handleSend"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3 20.500 21.500 12 3 3.500v6.600L15 12 3 13.900z" />
          </svg>
        </button>
      </div>
      <div id="chat-language-notice" class="language-notice" aria-live="polite">{{ hasBlockedWords ? CHAT_LANGUAGE_NOTICE : '' }}</div>
      <div class="footer">
        <span class="typing">{{ typingText }}</span>
        <span class="hint">Enter 送出，Shift + Enter 換行</span>
      </div>
    </div>
  </section>
</template>
