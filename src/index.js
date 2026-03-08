// Default export: Vue component
export { default as Dice3D } from './components/Dice3D.vue'
export { default } from './components/Dice3D.vue'

// Engine utilities for advanced usage (custom Three.js scenes, etc.)
export {
  parseColor,
  clearTextureCache,
  getNumTexture,
  getDotTexture,
  createD10Geometry,
  createGeometry,
  geomFaceCount,
  computeFaces,
  computeFaceNumbers,
  faceSettleQuat,
  buildDieMesh,
  settleQuat,
  FACE_LABELED,
  LABEL_SIZE,
  SETTLE_SECS,
  D6_NUMBERS
} from './utils/diceEngine.js'
