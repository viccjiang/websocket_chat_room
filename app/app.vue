<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useChat } from './composables/useChat'
import LoginCard from './components/LoginCard.vue'
import Sidebar from './components/Sidebar.vue'
import ChatRoom from './components/ChatRoom.vue'

const { username, joined, connected, online, members, messages, typing, notice, joinError, join, send, sendTyping, react, retry, leave } = useChat()
const channel = 'general'

// 手機寬度的側邊欄是可開關的面板；寬度要和 _layout.scss 一致
const showMembers = ref(false)
const closeMembers = () => { showMembers.value = false }
watch(joined, closeMembers)

// 轉成橫向等情況變寬時，側邊欄會固定顯示，不再需要面板
let narrow: MediaQueryList | undefined
onMounted(() => {
  narrow = window.matchMedia('(max-width: 560px)')
  narrow.addEventListener('change', closeMembers)
})
onBeforeUnmount(() => narrow?.removeEventListener('change', closeMembers))
</script>

<template>
  <div class="app">
    <LoginCard v-if="!joined" :name="username" :error="joinError" @join="join" />
    <template v-else>
      <Sidebar
        :username="username"
        :connected="connected"
        :online="online"
        :members="members"
        :channel="channel"
        :open="showMembers"
        @leave="leave"
        @close="closeMembers"
      />
      <div v-if="showMembers" class="sidebar-backdrop" @click="closeMembers"></div>
      <ChatRoom
        :username="username"
        :connected="connected"
        :online="online"
        :messages="messages"
        :typing="typing"
        :notice="notice"
        :channel="channel"
        :members-open="showMembers"
        :inert="showMembers"
        @send="send"
        @typing="sendTyping"
        @react="react"
        @retry="retry"
        @open-members="showMembers = true"
        @leave="leave"
      />
    </template>
  </div>
</template>
