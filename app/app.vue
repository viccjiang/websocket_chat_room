<script setup lang="ts">
import { ref } from 'vue'
import { useChat } from './composables/useChat'
import LoginCard from './components/LoginCard.vue'
import Sidebar from './components/Sidebar.vue'
import ChatRoom from './components/ChatRoom.vue'

const { username, joined, connected, online, messages, join, send, leave } = useChat()
const activeChannel = ref('general')
</script>

<template>
  <div class="app">
    <LoginCard v-if="!joined" @join="join" />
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
        :channel="activeChannel"
        @send="send"
      />
    </template>
  </div>
</template>
