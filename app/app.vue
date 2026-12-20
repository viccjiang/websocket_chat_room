<script setup lang="ts">
import { ref } from 'vue'
import { useChat } from './composables/useChat'
import LoginCard from './components/LoginCard.vue'
import Sidebar from './components/Sidebar.vue'
import ChatRoom from './components/ChatRoom.vue'

const { username, joined, connected, online, messages, notice, joinError, join, send, retry, leave } = useChat()
const activeChannel = ref('general')
</script>

<template>
  <div class="app">
    <LoginCard v-if="!joined" :name="username" :error="joinError" @join="join" />
    <template v-else>
      <Sidebar
        :username="username"
        :connected="connected"
        :online="online"
        :active-channel="activeChannel"
        @leave="leave"
      />
      <ChatRoom
        :username="username"
        :connected="connected"
        :online="online"
        :messages="messages"
        :notice="notice"
        :channel="activeChannel"
        @send="send"
        @retry="retry"
      />
    </template>
  </div>
</template>
