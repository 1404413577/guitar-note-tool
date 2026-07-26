<!-- src/components/preview/tablature-renderer.vue -->
<template>
  <div class="tab-wrapper" ref="wrapperRef"></div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue';
import { initAlphaTab } from '@/utils/alphatab.js';

const props = defineProps({
  alphaTex: {
    type: String,
    required: true
  }
});

const wrapperRef = ref(null);
let api = null;

onMounted(() => {
  if (wrapperRef.value) {
    api = initAlphaTab(wrapperRef.value);
    // 渲染传入的 alphaTex
    api.tex(props.alphaTex);
  }
});

// 当源码在编辑器中修改时，实时触发重新渲染
watch(() => props.alphaTex, (newTex) => {
  if (api) {
    api.tex(newTex);
  }
});

onBeforeUnmount(() => {
  if (api) {
    api.destroy();
  }
});
</script>

<style scoped>
.tab-wrapper {
  width: 100%;
  background: #fff; /* 乐谱背景强制白色，避免深色模式看不清黑色的音符 */
  border-radius: 4px;
  overflow-x: auto;
  overflow-y: hidden;
  padding: 10px;
}
/* 隐藏 alphaTab 默认注入的杂项容器以保持 UI 干净 */
.tab-wrapper :deep(.at-cursor-bar),
.tab-wrapper :deep(.at-cursor-beat) {
  display: none !important;
}
</style>