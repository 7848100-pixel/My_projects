<script setup lang="ts">
import { message, Modal } from 'ant-design-vue';
import { computed, onMounted, reactive, ref } from 'vue';

type ComponentRow = {
  id: number;
  designation: string;
  name: string;
  minBatch: number;
  minBatchApplies: boolean;
  times: Record<string, number>;
};

const components = ref<ComponentRow[]>([]);
const { hasRole } = useAuth();
const isAdmin = computed(() => hasRole('admin'));
const areas = ref<string[]>([]);
const loading = ref(true);
const search = ref('');

const open = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);
const form = reactive<{
  designation: string;
  name: string;
  minBatch: number;
  minBatchApplies: boolean;
  times: Record<string, number>;
}>({ designation: '', name: '', minBatch: 1, minBatchApplies: false, times: {} });

const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);

const filtered = computed(() => {
  const needle = search.value.trim().toLowerCase();
  if (!needle) return components.value;
  return components.value.filter(
    (c) => c.name.toLowerCase().includes(needle) || (c.designation ?? '').toLowerCase().includes(needle),
  );
});

const areaList = (row: ComponentRow) => Object.keys(row.times).join(', ');

const columns = [
  { title: 'Обозначение', key: 'designation', dataIndex: 'designation', width: 150 },
  { title: 'Наименование', key: 'name', dataIndex: 'name' },
  { title: 'Мин. партия, шт', key: 'minBatch', align: 'right' as const, width: 150 },
  { title: 'Партия в загрузке', key: 'applies', width: 170 },
  { title: 'Операции', key: 'times', width: 190 },
  { title: '', key: 'actions', width: 170 },
];

const errorText = (error: unknown) => {
  const data = (error as { data?: { statusMessage?: string } })?.data;
  return data?.statusMessage || 'Не удалось сохранить изменения';
};

const load = async () => {
  try {
    const data = await $fetch<{ components: ComponentRow[]; areas: string[] }>('/api/refs/components');
    components.value = data.components;
    areas.value = data.areas;
  } catch {
    message.error('Не удалось загрузить номенклатуру производства');
  } finally {
    loading.value = false;
  }
};

const openCreate = () => {
  editingId.value = null;
  const times: Record<string, number> = {};
  for (const area of areas.value) times[area] = 0;
  Object.assign(form, { designation: '', name: '', minBatch: 1, minBatchApplies: false, times });
  open.value = true;
};

const openEdit = (row: ComponentRow) => {
  editingId.value = row.id;
  const times: Record<string, number> = {};
  for (const area of areas.value) times[area] = row.times[area] ?? 0;
  Object.assign(form, {
    designation: row.designation ?? '',
    name: row.name,
    minBatch: row.minBatch,
    minBatchApplies: row.minBatchApplies,
    times,
  });
  open.value = true;
};

const save = async () => {
  if (!form.name.trim()) {
    message.warning('Укажите наименование');
    return;
  }
  saving.value = true;
  try {
    const body = {
      designation: form.designation.trim(),
      name: form.name.trim(),
      minBatch: form.minBatch,
      minBatchApplies: form.minBatchApplies,
      times: form.times,
    };
    if (editingId.value) {
      await $fetch(`/api/refs/components/${editingId.value}`, { method: 'PUT', body });
    } else {
      await $fetch('/api/refs/components', { method: 'POST', body });
    }
    message.success('Сохранено');
    open.value = false;
    await load();
  } catch (error) {
    message.error(errorText(error));
  } finally {
    saving.value = false;
  }
};

const remove = (row: ComponentRow) => {
  Modal.confirm({
    title: 'Удалить комплектующее?',
    content: `«${row.name}» будет удалено из номенклатуры производства и из входимости всех изделий.`,
    okText: 'Удалить',
    okType: 'danger',
    cancelText: 'Отмена',
    async onOk() {
      try {
        await $fetch(`/api/refs/components/${row.id}`, { method: 'DELETE' });
        message.success('Удалено');
        await load();
      } catch {
        message.error('Не удалось удалить комплектующее');
      }
    },
  });
};

onMounted(load);
</script>

<template>
  <div>
    <header class="page-head">
      <div>
        <h1>Номенклатура производства</h1>
        <p>
          Комплектующие и время операций по участкам. Входимость задаётся в карточке изделия на странице
          «Номенклатура продаж». Если включена применимость минимальной партии, время операции делится на партию, а
          при заданном времени переналадки участка на каждую партию добавляется переналадка.
        </p>
      </div>
      <a-button v-if="isAdmin" type="primary" @click="openCreate">Добавить комплектующее</a-button>
    </header>

    <div class="toolbar">
      <a-input
        v-model:value="search"
        allow-clear
        placeholder="Поиск по наименованию или обозначению"
        style="max-width: 340px"
      />
      <span class="count">Всего: {{ filtered.length }}</span>
    </div>

    <a-spin :spinning="loading">
      <a-table
        :columns="columns"
        :data-source="filtered"
        :pagination="{ pageSize: 20, showSizeChanger: false }"
        row-key="id"
        size="middle"
        :scroll="{ x: 1000 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="name">{{ record.name }}</span>
          </template>
          <template v-else-if="column.key === 'minBatch'">{{ formatNumber(record.minBatch, 2) }}</template>
          <template v-else-if="column.key === 'applies'">
            <a-tag v-if="record.minBatchApplies" class="tag-on">применяется</a-tag>
            <span v-else class="muted">нет</span>
          </template>
          <template v-else-if="column.key === 'times'">
            <a-tooltip v-if="Object.keys(record.times).length" :title="areaList(record)">
              <span class="badge">{{ Object.keys(record.times).length }} опер.</span>
            </a-tooltip>
            <span v-else class="muted">без операций</span>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-space v-if="isAdmin">
              <a-button type="link" size="small" @click="openEdit(record)">Изменить</a-button>
              <a-button type="link" size="small" danger @click="remove(record)">Удалить</a-button>
            </a-space>
          </template>
        </template>
      </a-table>
    </a-spin>

    <a-modal
      v-model:open="open"
      :title="editingId ? 'Изменить комплектующее' : 'Новое комплектующее'"
      :width="760"
      :confirm-loading="saving"
      ok-text="Сохранить"
      cancel-text="Отмена"
      :body-style="{ maxHeight: '66vh', overflowY: 'auto' }"
      @ok="save"
    >
      <a-form layout="vertical" class="form">
        <div class="three-col">
          <a-form-item label="Обозначение">
            <a-input v-model:value="form.designation" placeholder="B.001" />
          </a-form-item>
          <a-form-item label="Наименование">
            <a-input v-model:value="form.name" placeholder="Например: Втулка" />
          </a-form-item>
          <a-form-item label="Мин. партия, шт">
            <a-input-number v-model:value="form.minBatch" :min="0" :step="1" style="width: 100%" />
          </a-form-item>
        </div>

        <a-form-item label="Применять минимальную партию">
          <div class="switch-row">
            <a-switch v-model:checked="form.minBatchApplies" />
            <span class="switch-text">
              {{ form.minBatchApplies ? 'Время операции делится на партию' : 'Время считается на штуку' }}
            </span>
          </div>
          <div class="field-hint">
            Для партийных операций (печь, ванна, термохим, анодирование): время из таблицы ниже относится к одной
            загрузке и распределяется на минимальную партию.
          </div>
        </a-form-item>

        <div class="matrix-title">Время операций, мин на единицу</div>
        <div v-if="areas.length" class="matrix">
          <div v-for="area in areas" :key="area" class="matrix-row">
            <span class="matrix-label" :title="area">{{ area }}</span>
            <a-input-number v-model:value="form.times[area]" :min="0" :step="1" size="small" style="width: 100px" />
          </div>
        </div>
        <div v-else class="field-hint">Участков пока нет — добавьте ресурсы в справочнике ресурсов.</div>
      </a-form>
    </a-modal>
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.page-head h1 {
  font-size: 26px;
  font-weight: 600;
  margin: 0 0 8px;
  color: var(--nocco-text, #171717);
}
.page-head p {
  margin: 0;
  max-width: 920px;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 13px;
  line-height: 1.6;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 14px;
}
.count {
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.name {
  font-weight: 500;
}
.muted {
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 12px;
}
.tag-on {
  font-size: 11px;
  color: var(--nocco-text, #171717);
  background: var(--nocco-surface, #f7f7f7);
  border-color: var(--nocco-border, #e5e7eb);
}
.badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 10px;
  background: var(--nocco-surface, #f7f7f7);
  border: 1px solid var(--nocco-border, #e5e7eb);
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.form {
  margin-top: 8px;
}
.three-col {
  display: grid;
  grid-template-columns: 160px 1fr 140px;
  gap: 16px;
}
.switch-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.switch-text {
  font-size: 13px;
  color: var(--nocco-text-secondary, #4b5563);
}
.matrix-title {
  margin: 8px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--nocco-text, #171717);
}
.matrix {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 6px 20px;
  margin-bottom: 12px;
}
.matrix-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.matrix-label {
  font-size: 13px;
  color: var(--nocco-text-secondary, #4b5563);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.field-hint {
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
  margin-bottom: 12px;
}
</style>
