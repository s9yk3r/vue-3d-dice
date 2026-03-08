<script setup>
import { ref } from 'vue'
import Dice3D from './components/Dice3D.vue'

const results = ref([])
const isRolling = ref(false)
const trigger = ref(0)

const roll = () => {
  isRolling.value = true

  results.value = Array.from({ length: 1 }, () =>
    Math.floor(Math.random() * 6) + 1
  )
  trigger.value++

  setTimeout(() => {
    isRolling.value = false
  }, 1500)
}
</script>

<template>
  <main class="h-100 w-100">
    <div class="dice-container">
      <Dice3D :sides="20"
              :height="'100%'"
              className="dice3d"
              :color="0x42d392"
              :results="results"
              :rollAnimation="true"
              :isRolling="isRolling"
              :rollTrigger="trigger" />
    </div>

    <div class="d-flex flex-row justify-content-center">
      <button class="btn btn-primary"
              @click.prevent.stop="roll"
              :disabled="isRolling">
        🎲 {{ isRolling ? 'Rolling...' : 'Roll 1D20' }}
      </button>
    </div>
  </main>
</template>
<style lang="scss">
  @use "./assets/scss/styles";
  @use "./assets/scss/App";
</style>
