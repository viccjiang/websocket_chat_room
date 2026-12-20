<script setup lang="ts">
import { useChat } from './composables/useChat'
import LoginCard from './components/LoginCard.vue'
import Sidebar from './components/Sidebar.vue'
import ChatRoom from './components/ChatRoom.vue'

const { username, joined, connected, online, members, messages, notice, joinError, join, send, retry, leave } = useChat()
const channel = 'general'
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
        @leave="leave"
      />
      <ChatRoom
        :username="username"
        :connected="connected"
        :online="online"
        :messages="messages"
        :notice="notice"
        :channel="channel"
        @send="send"
        @retry="retry"
      />
    </template>
  </div>
</template>
