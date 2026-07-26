<template>
  <div ref="paperRef" class="all-notes-paper">
    <section v-for="(note, index) in notes" :key="note.id" class="export-note">
      <h1 class="export-note-title">{{ note.title || '无标题笔记' }}</h1>
      <div class="export-note-meta">
        分类：{{ note.category === 'practice' ? '练习' : '乐理' }} ·
        时间：{{ new Date(note.updatedAt).toLocaleString() }}
      </div>
      <MdPreview :model-value="note.content" theme="light" />
      <div v-if="index < notes.length - 1" class="page-break" />
    </section>
  </div>
</template>

<script setup>
import { nextTick, onMounted, ref } from 'vue';
import { MdPreview } from 'md-editor-v3';
import 'md-editor-v3/lib/preview.css';

defineProps({
  notes: {
    type: Array,
    default: () => []
  }
});

const emit = defineEmits(['ready']);
const paperRef = ref(null);

const waitForImages = async () => {
  const images = [...(paperRef.value?.querySelectorAll('img') || [])];
  await Promise.all(images.map(image => image.complete
    ? Promise.resolve()
    : new Promise(resolve => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    })));
};

onMounted(async () => {
  await nextTick();
  const scores = [...(paperRef.value?.querySelectorAll('alpha-tab-score') || [])];
  await Promise.all(scores.map(score => score.load?.()));
  await waitForImages();
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  emit('ready');
});
</script>

<style scoped>
.all-notes-paper {
  width: 800px;
  padding: 40px;
  background: #ffffff;
  color: #242424;
}

.export-note-title {
  margin: 0 0 10px;
  color: #111111;
  font-size: 28px;
  text-align: center;
}

.export-note-meta {
  margin-bottom: 30px;
  padding-bottom: 20px;
  border-bottom: 1px solid #dddddd;
  color: #5f6368;
  font-size: 14px;
  text-align: center;
}

.page-break {
  height: 60px;
  page-break-after: always;
}
</style>
