<template>
  <div class="tab-wrapper">
    <div v-if="isLoading" class="tab-status" role="status">正在加载曲谱...</div>
    <div v-else-if="errorMessage" class="tab-status is-error" role="alert">{{ errorMessage }}</div>
    <div ref="rendererRef" />
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { initAlphaTab } from '@/utils/alphatab.js';

const props = defineProps({
  alphaTex: {
    type: String,
    required: true
  }
});

const rendererRef = ref(null);
const isLoading = ref(true);
const errorMessage = ref('');
let api = null;

onMounted(async () => {
  try {
    api = await initAlphaTab(rendererRef.value);
    api.error?.on?.(error => {
      errorMessage.value = error?.message || '曲谱解析失败';
    });
    api.tex(props.alphaTex);
  } catch (error) {
    errorMessage.value = error?.message || '曲谱加载失败';
  } finally {
    isLoading.value = false;
  }
});

watch(() => props.alphaTex, newTex => api?.tex(newTex));
onBeforeUnmount(() => api?.destroy());
</script>

<style scoped>
.tab-wrapper {
  width: 100%;
  min-height: 120px;
  padding: 12px;
  overflow-x: auto;
  border: 1px solid var(--app-border);
  border-radius: 6px;
  background: #ffffff;
}

.tab-status {
  padding: 24px;
  color: #5f6368;
  text-align: center;
}

.tab-status.is-error {
  color: #b42318;
}
</style>
