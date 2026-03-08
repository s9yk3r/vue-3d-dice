<script setup>
import {
  ref,
  onMounted,
  onUnmounted,
  computed,
  useTemplateRef,
  toRefs,
  watch
} from 'vue'
import * as THREE from 'three'
import {
  FACE_LABELED,
  SETTLE_SECS,
  parseColor,
  buildDieMesh,
  settleQuat
} from '@/utils/diceEngine.js'

// --- COMPONENT PROPS ---
const props = defineProps({
  sides: {
    type: Number,
    required: true
  },
  color: {
    type: [Number, String],
    default: 0x3b82f6
  },
  results: {
    type: Array,
    default: () => []
  },
  isRolling: {
    type: Boolean,
    default: false
  },
  animationMode: {
    type: String,
    default: 'full'
  }, // 'full' | 'quick' | 'none'
  rollTrigger: {
    type: Number,
    default: 0
  },
  d6Style: {
    type: String,
    default: 'numbers'
  }, // 'numbers' | 'dots'
  height: {
    type: Number,
    default: null
  },
  className: {
    type: String,
    default: ''
  },
  style: {
    type: Object,
    default: () => ({})
  },
  emptyText: {
    type: String,
    default: 'Press Roll to see 3D dice'
  },
  rollAnimation: {
    type: Boolean,
    default: false
  }
})

const {
  sides,
  color,
  results,
  isRolling,
  animationMode,
  rollTrigger,
  d6Style,
  height,
  className,
  style,
  emptyText,
  rollAnimation
} = toRefs(props)

// --- SCENE SETTINGS ---
// unlike the original React library, we use simple variables because we don't want Vue to watch them
const S = {
  scene: null,
  camera: null,
  renderer: null,
  meshes: [],
  gridPos: [],
  animId: null,
  phase: 'idle',
  settleStart: 0,
  settleData: [],
  frustumHalf: 2.5,
  updateOverlay: () => {
    if (S.gridPos.length === 0) {
      return
    }

    S.camera.updateProjectionMatrix()
    overlayPos.value = S.gridPos.map(gp => {
      const v = new THREE.Vector3(gp.x, gp.y, 0).project(S.camera)
      return {
        left: ((v.x * 0.5 + 0.5) * 100).toFixed(2) + '%',
        top: ((-v.y * 0.5 + 0.5) * 100).toFixed(2) + '%'
      }
    })
  }
}

let ro = null

// --- TEMPLATE REFS ---
const mountTemplateRef = useTemplateRef('mountRef')

// --- REACTIVE OBJECTS ---
const overlayPos = ref([])

// --- COMPUTED PROPERTIES ---
const mode = computed(() => animationMode.value)
const numbered = computed(() => FACE_LABELED.has(sides.value))
const hexColor = computed(() => parseColor(color.value))
const isNumbered = computed(() => FACE_LABELED.has(sides.value))
const rowCount = computed(() => Math.ceil(results.value.length / 5) || 1)
const computedH = computed(() => Math.max(200, rowCount.value * 130 + 50))
const canvasH = computed(() => height.value != null
  ? height.value
  : computedH.value
)
const showOverlay = computed(() => !isNumbered.value && !isRolling.value && results.value.length > 0)
const fs = computed(() => results.value.length > 10
  ? '0.875rem'
  : results.value.length > 5 ? '1.1rem' : '1.5rem'
)
const containerStyle = computed(() => ({
  position: 'relative',
  height: typeof canvasH.value === 'number' ? `${canvasH.value}px` : canvasH.value,
  ...style.value
}))

// --- METHODS ---
const buildDice = () => {
  if (!S.scene) {
    return
  }

  S.meshes.forEach(m => {
    S.scene.remove(m)
    m.traverse(ch => {
      if (ch.geometry) ch.geometry.dispose()
      if (ch.material) ch.material.dispose()
    })
  })

  S.meshes = []
  S.gridPos = []
  S.settleData = []
  S.phase = 'idle'

  const count = results.value.length
  if (count === 0) {
    overlayPos.value = []
    return
  }

  const cols = Math.min(count, 5)
  const rows = Math.ceil(count / cols)
  const spacing = 2.8

  for (let i = 0; i < count; i++) {
    const mesh = buildDieMesh(sides.value, hexColor.value, d6Style.value)
    const row = Math.floor(i / cols)
    const inRow = i - row * cols
    const rowItems = row === rows - 1 ? count - row * cols : cols
    const x = (-(rowItems - 1) / 2 + inRow) * spacing
    const y = ((rows - 1) / 2 - row) * spacing

    S.gridPos.push({ x, y })

    if (rollAnimation.value) {
      mesh.position.set((Math.random() - 0.5) * 4, -5, 0)

      mesh.userData.velocity = {
        x: (Math.random() * 0.1) + 0.2,
        y: (Math.random() * 0.1) + 0.2,
        z: 0
      }
    } else {
      mesh.position.set(x, y, 0)
      mesh.userData.velocity = { x: 0, y: 0, z: 0 }
    }

    mesh.rotation.set(
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2,
      Math.random() * Math.PI * 2
    )
    S.scene.add(mesh)
    S.meshes.push(mesh)
  }

  const el = mountTemplateRef.value
  const spanX = Math.min(count, 5) * spacing
  const spanY = rows * spacing
  const asp = el ? el.clientWidth / Math.max(el.clientHeight, 1) : 1
  const margin = 1.5
  const needY = spanY / 2 + margin
  const needX = (spanX / 2 + margin) / asp
  const fh = Math.max(needY, needX, 2.5)

  S.frustumHalf = fh
  S.limitY = fh - 0.1
  S.limitX = (fh * asp) - 0.1

  S.camera.left = -fh * asp
  S.camera.right = fh * asp
  S.camera.top = fh
  S.camera.bottom = -fh
  S.camera.updateProjectionMatrix()

  if (S.updateOverlay) {
    S.updateOverlay()
  }

  if (!isRolling.value && isNumbered.value) {
    S.phase = 'settling'
    S.settleStart = performance.now()
    S.settleData = S.meshes.map((m, i) => ({
      from: m.quaternion.clone(),
      to: settleQuat(m, results.value[i], sides.value) || new THREE.Quaternion()
    }))

    if (!rollAnimation.value) {
      S.meshes.forEach((m, i) => {
        if (S.gridPos[i]) m.position.set(S.gridPos[i].x, S.gridPos[i].y, 0)
      })
    }
  }
}
const overlayStyle = (i) => ({
  position: 'absolute',
  left: overlayPos.value[i]?.left,
  top: overlayPos.value[i]?.top,
  transform: 'translate(-50%, -50%)',
  zIndex: 10,
  animation: 'rdice3d-numIn 0.3s ease-out'
})

const loop = (time) => {
  S.animId = requestAnimationFrame(loop)
  const t = time / 1000
  const meshes = S.meshes

  if (S.phase === 'spinning' && mode.value !== 'none') {
    const spd = (mode.value === 'full') ? 10 : 15

    meshes.forEach((m, i) => {
      m.rotation.x += (spd + i * 2) * 0.016
      m.rotation.y += (spd * 0.8 + i) * 0.016
      m.rotation.z += spd * 0.3 * 0.016

      if (rollAnimation.value && m.userData.velocity) {
        m.position.x += m.userData.velocity.x
        m.position.y += m.userData.velocity.y

        if (Math.abs(m.position.x) > (S.limitX || 2.5)) {
          m.userData.velocity.x *= -0.9
          m.position.x = Math.sign(m.position.x) * (S.limitX || 2.5)
        }

        if (Math.abs(m.position.y) > (S.limitY || 1.8)) {
          m.userData.velocity.y *= -0.9
          m.position.y = Math.sign(m.position.y) * (S.limitY || 1.8)
        }

        m.userData.velocity.x *= 0.995
        m.userData.velocity.y *= 0.995
      }
    })
  } else if (S.phase === 'settling') {
    const elapsed = (time - S.settleStart) / 1000
    const p = Math.min(elapsed / SETTLE_SECS, 1)
    const e = 1 - Math.pow(1 - p, 3)

    meshes.forEach((m, i) => {
      const d = S.settleData[i]
      if (d) m.quaternion.slerpQuaternions(d.from, d.to, e)

      /* if (S.gridPos[i]) {
        m.position.lerp(new THREE.Vector3(S.gridPos[i].x, S.gridPos[i].y, 0), e)
      } */
    })

    if (p >= 1) {
      S.phase = 'idle'
      meshes.forEach(m => {
        if (m.userData.velocity) {
          m.userData.velocity.x = 0
          m.userData.velocity.y = 0
        }
      })
    }
  } else if (S.phase === 'idle' && meshes.length > 0) {
    meshes.forEach((m, i) => {
      if (numbered.value && S.settleData[i]) {
        const w = new THREE.Quaternion().setFromEuler(new THREE.Euler(
          Math.sin(t * 0.8 + i) * 0.03,
          Math.sin(t * 0.6 + i * 0.5) * 0.05,
          0
        ))
        m.quaternion.copy(S.settleData[i].to).multiply(w)
      } else {
        m.rotation.x += 0.004
        m.rotation.y += 0.006
      }
      if (S.gridPos[i] && !rollAnimation.value) {
        m.position.y = S.gridPos[i].y + Math.sin(t * 1.2 + i * 0.7) * 0.06
      }
    })
  }

  S.renderer.render(S.scene, S.camera)
}

watch([results, sides, hexColor, rollTrigger, d6Style], () => {
  buildDice()
}, { deep: true })

// --- handle rolling state transitions
watch(isRolling, (newValue) => {
  if (newValue) {
    S.phase = 'spinning'
    S.settleData = []
  } else if (S.phase === 'spinning' && results.value.length > 0) {
    S.phase = 'settling'
    S.settleStart = performance.now()
    S.settleData = S.meshes.map((m, i) => {
      const from = m.quaternion.clone()
      let to = null

      if (isNumbered.value && m.userData.faces) {
        to = settleQuat(m, results.value[i], sides.value)
      }
      if (!to) {
        to = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(Math.random() * 0.3, Math.random() * 0.3, 0)
        )
      }

      return { from, to }
    })
  }
})

onMounted(() => {
  const el = mountTemplateRef.value

  if (!el) {
    console.error('Dice3D: mountRef is not available')
    return
  }

  // init the scene
  const scene = new THREE.Scene()

  // setup of the scene and camera
  const w0 = el.clientWidth
  const h0 = Math.max(el.clientHeight, 1)
  const aspect = w0 / h0
  const fh = 2.5
  const camera = new THREE.OrthographicCamera(
    -fh * aspect, fh * aspect, fh, -fh, 0.1, 100
  )
  camera.position.set(0, 0, 10)

  const renderer = new THREE.WebGLRenderer(
    {
      antialias: true,
      alpha: true
    }
  )
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(el.clientWidth, el.clientHeight)
  renderer.setClearColor(0x000000, 0)
  el.appendChild(renderer.domElement)
  scene.add(new THREE.AmbientLight(0xffffff, 0.5))

  const kl = new THREE.DirectionalLight(0xffffff, 1.0)
  kl.position.set(5, 8, 5)
  scene.add(kl)
  const fl = new THREE.DirectionalLight(0xffffff, 0.3)
  fl.position.set(-3, -2, 4)
  scene.add(fl)

  S.scene = scene
  S.camera = camera
  S.renderer = renderer

  buildDice()

  ro = new ResizeObserver(() => {
    const w = el.clientWidth
    const h = el.clientHeight

    if (w === 0 || h === 0) {
      return
    }

    const a = (w / h)
    const fh2 = S.frustumHalf

    camera.left = -fh2 * a
    camera.right = fh2 * a
    camera.top = fh2
    camera.bottom = -fh2
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)

    S.updateOverlay()
  })

  ro.observe(el)

  S.animId = requestAnimationFrame(loop)
})

onUnmounted(() => {
  ro.disconnect()

  if (S.animId) {
    cancelAnimationFrame(S.animId)
  }

  S.meshes.forEach(m => {
    S.scene.remove(m)

    m.traverse(ch => {
      if (ch.geometry) ch.geometry.dispose()
      if (ch.material) ch.material.dispose()
    })
  })
  S.renderer.dispose()

  if (S.renderer.domElement.parentNode === mountTemplateRef.value) {
    mountTemplateRef.value.removeChild(S.renderer.domElement)
  }
  S.scene = null
  S.camera = null
  S.renderer = null
  S.meshes = []
  S.gridPos = []
  S.animId = null
})
</script>

<template>
  <div :class="className"
       :style="containerStyle">
    <div ref="mountRef"
         class="mount">
      <template v-if="showOverlay && overlayPos.length === results.length">
        <div v-for="(val, i) in results"
             :key="i"
             :style="overlayStyle(i)">
         <span :style="{ fontSize: fs }"
               class="dice-label">
           {{ val }}
         </span>
        </div>
      </template>
      <template v-else-if="results.length < 1 && !isRolling && emptyText">
        <div class="empty-text">
          <p>
            {{ emptyText }}
          </p>
        </div>
      </template>
    </div>

  </div>
</template>

<style scoped>
@keyframes rdice3d-numIn {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.5);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
}
.mount {
  width: 100%;
  height: 100%;
  position: relative;

  .dice-label {
    font-weight: bold;
    color: white;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 2px 8px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.6);
  }
  .empty-text {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;

    p {
      font-size: 1.125rem;
      font-weight: 600;
      color: inherit;
      margin: 0;
    }
  }
}
</style>
