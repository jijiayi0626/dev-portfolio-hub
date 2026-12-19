import { ref } from 'vue'

/** 命令面板的全局开关，供后台顶栏、概览页与快捷键共用 */
export const paletteOpen = ref(false)

export function openPalette() {
  paletteOpen.value = true
}
