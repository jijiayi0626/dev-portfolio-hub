<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import NavBar from './components/NavBar.vue'
import Footer from './components/Footer.vue'
import Toasts from './components/Toasts.vue'

const route = useRoute()
const isAdmin = computed(() => route.matched.some((r) => r.meta.admin))
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <NavBar v-if="!isAdmin" />
    <main class="flex-1">
      <RouterView v-slot="{ Component }">
        <Transition name="fade" mode="out-in">
          <component :is="Component" :key="route.fullPath" />
        </Transition>
      </RouterView>
    </main>
    <Footer v-if="!isAdmin" />
    <Toasts />
  </div>
</template>
