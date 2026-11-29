<script setup lang="ts">
import { message, Modal } from 'ant-design-vue';
import { computed, onMounted, reactive, ref } from 'vue';

type OwnRow = { id: number; name: string; area: string; capacity: number; setupTime: number; loadLimit: number; note: string };
type ContractorRow = { id: number; name: string; capacity: number; note: string };

const { hasRole } = useAuth();
const isAdmin = computed(() => hasRole('admin'));

const own = ref<OwnRow[]>([]);
const contractors = ref<ContractorRow[]>([]);
const areas = ref<string[]>([]);
const loading = ref(true);

const open = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);
const kind = ref<'own' | 'contractor'>('own');
const form = reactive({ name: '', area: '', capacity: 0, setupTime: 0, loadLimit: 100, note: '' });

const formatNumber = (value: number) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(value);
const areaOptions = computed(() => areas.value.map((area) => ({ value: area })));

const ownColumns = [
  { title: 'Ресурс', key: 'name', dataIndex: 'name' },
  { title: 'Участок (операция)', key: 'area', dataIndex: 'area', width: 220 },
  { title: 'Доступно, мин/мес', key: 'capacity', align: 'right' as const, width: 170 },
  { title: 'Переналадка, мин', key: 'setupTime', align: 'right' as const, width: 160 },
  { title: 'Лимит загрузки', key: 'loadLimit', align: 'right' as const, width: 150 },
  { title: 'Примечание', key: 'note', dataIndex: 'note' },
  { title: '', key: 'actions', width: 170 },
];

const contractorColumns = [
  { title: 'Компания', key: 'name', dataIndex: 'name', width: 220 },
  { title: 'Мощность, шт/мес', key: 'capacity', align: 'right' as const, width: 180 },
  { title: 'Продукция', key: 'note', dataIndex: 'note' },
  { title: '', key: 'actions', width: 170 },
];

const errorText = (error: unknown) => {
  const data = (error as { data?: { statusMessage?: string } })?.data;
  return data?.statusMessage || 'Не удалось сохранить изменения';
};

const load = async () => {
  try {
    const data = await $fetch<{ own: OwnRow[]; contractors: ContractorRow[]; areas: string[] }>('/api/refs/resources');
    own.value = data.own;
    contractors.value = data.contractors;
    areas.value = data.areas;
  } catch {
    message.error('Не удалось загрузить справочник ресурсов');
  } finally {
    loading.value = false;
  }
};

const openCreate = (type: 'own' | 'contractor') => {
  kind.value = type;
  editingId.value = null;
  Object.assign(form, {
    name: '',
    area: type === 'contractor' ? 'Подрядчики' : areas.value[0] ?? '',
    capacity: 0,
    setupTime: 0,
    loadLimit: 100,
    note: '',
  });
  open.value = true;
};

const openEdit = (type: 'own' | 'contractor', row: OwnRow | ContractorRow) => {
  kind.value = type;
  editingId.value = row.id;
  Object.assign(form, {
    name: row.name,
    area: type === 'own' ? (row as OwnRow).area : 'Подрядчики',
    capacity: row.capacity,
    setupTime: type === 'own' ? (row as OwnRow).setupTime : 0,
    loadLimit: type === 'own' ? (row as OwnRow).loadLimit : 100,
    note: row.note,
  });
  open.value = true;
};

const save = async () => {
  if (!form.name.trim()) {
    message.warning('Укажите название');
    return;
  }
  if (kind.value === 'own' && !form.area.trim()) {
    message.warning('Укажите участок (операцию)');
    return;
  }
  saving.value = true;
  try {
    const body = {
      kind: kind.value,
      name: form.name.trim(),
      area: form.area.trim(),
      capacity: form.capacity,
      setupTime: form.setupTime,
      loadLimit: form.loadLimit,
      note: form.note.trim(),
    };
    if (editingId.value) {
      await $fetch(`/api/refs/resources/${editingId.value}`, { method: 'PUT', body });
    } else {
      await $fetch('/api/refs/resources', { method: 'POST', body });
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

const remove = (type: 'own' | 'contractor', row: OwnRow | ContractorRow) => {
  Modal.confirm({
    title: 'Удалить ресурс?',
    content:
      type === 'contractor'
        ? `«${row.name}» будет удалён вместе с его заказами в номенклатуре продаж.`
        : `«${row.name}» будет удалён из справочника ресурсов.`,
    okText: 'Удалить',
    okType: 'danger',
    cancelText: 'Отмена',
    async onOk() {
      try {
        await $fetch(`/api/refs/resources/${row.id}`, { method: 'DELETE' });
        message.success('Удалено');
        await load();
      } catch {
        message.error('Не удалось удалить ресурс');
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
        <h1>Ресурсы</h1>
        <p>
          Собственные участки сравниваются со своей мощностью в минутах, подрядчики — в штуках. Участок (операция)
          связывает ресурс с временем операции в номенклатуре производства: ресурсы с одинаковым участком считают
          одну и ту же операцию.
        </p>
      </div>
    </header>

    <a-spin :spinning="loading">
      <section>
        <div class="section-head">
          <h2>Собственные ресурсы <span class="count">{{ own.length }}</span></h2>
          <a-button v-if="isAdmin" type="primary" @click="openCreate('own')">Добавить ресурс</a-button>
        </div>
        <a-table
          :columns="ownColumns"
          :data-source="own"
          :pagination="false"
          row-key="id"
          size="middle"
          :scroll="{ x: 900 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <span class="name">{{ record.name }}</span>
            </template>
            <template v-else-if="column.key === 'capacity'">
              {{ formatNumber(record.capacity) }} мин/мес
            </template>
            <template v-else-if="column.key === 'setupTime'">
              <span :class="{ muted: !record.setupTime }">{{ record.setupTime ? `${formatNumber(record.setupTime)} мин` : '—' }}</span>
            </template>
            <template v-else-if="column.key === 'loadLimit'">
              <span :class="{ muted: record.loadLimit >= 100 }">{{ formatNumber(record.loadLimit, 1) }} %</span>
            </template>
            <template v-else-if="column.key === 'note'">
              <span class="note" :title="record.note">{{ record.note }}</span>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space v-if="isAdmin">
                <a-button type="link" size="small" @click="openEdit('own', record)">Изменить</a-button>
                <a-button type="link" size="small" danger @click="remove('own', record)">Удалить</a-button>
              </a-space>
            </template>
          </template>
        </a-table>
      </section>

      <section>
        <div class="section-head">
          <h2>Подрядчики <span class="count">{{ contractors.length }}</span></h2>
          <a-button v-if="isAdmin" type="primary" @click="openCreate('contractor')">Добавить подрядчика</a-button>
        </div>
        <a-table
          :columns="contractorColumns"
          :data-source="contractors"
          :pagination="false"
          row-key="id"
          size="middle"
          :scroll="{ x: 900 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <span class="name">{{ record.name }}</span>
            </template>
            <template v-else-if="column.key === 'capacity'">
              {{ formatNumber(record.capacity) }} шт/мес
            </template>
            <template v-else-if="column.key === 'note'">
              <span class="note" :title="record.note">{{ record.note }}</span>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space v-if="isAdmin">
                <a-button type="link" size="small" @click="openEdit('contractor', record)">Изменить</a-button>
                <a-button type="link" size="small" danger @click="remove('contractor', record)">Удалить</a-button>
              </a-space>
            </template>
          </template>
        </a-table>
      </section>
    </a-spin>

    <a-modal
      v-model:open="open"
      :title="editingId ? 'Изменить ресурс' : kind === 'own' ? 'Новый ресурс' : 'Новый подрядчик'"
      :confirm-loading="saving"
      ok-text="Сохранить"
      cancel-text="Отмена"
      @ok="save"
    >
      <a-form layout="vertical" class="form">
        <a-form-item :label="kind === 'own' ? 'Название ресурса' : 'Компания'">
          <a-input v-model:value="form.name" :placeholder="kind === 'own' ? 'Например: Фрезерный ЧПУ 3' : 'Например: ИП Иванов'" />
        </a-form-item>

        <a-form-item v-if="kind === 'own'" label="Участок (операция)">
          <a-auto-complete
            v-model:value="form.area"
            :options="areaOptions"
            placeholder="Выберите участок или введите новый"
          />
          <div class="field-hint">
            Время операции задаётся в номенклатуре производства для каждого участка. Если участок новый, его время
            нужно заполнить у комплектующих.
          </div>
        </a-form-item>

        <a-form-item :label="kind === 'own' ? 'Доступное время, мин/мес' : 'Мощность, шт/мес'">
          <a-input-number v-model:value="form.capacity" :min="0" :step="100" style="width: 100%" />
        </a-form-item>

        <a-form-item v-if="kind === 'own'" label="Время переналадки, мин на партию">
          <a-input-number v-model:value="form.setupTime" :min="0" :step="10" style="width: 100%" />
          <div class="field-hint">
            Добавляется к загрузке участка за каждую партию комплектующего, у которого включена применимость
            минимальной партии. 0 — переналадка не учитывается.
          </div>
        </a-form-item>

        <a-form-item v-if="kind === 'own'" label="Лимит годовой загрузки, %">
          <a-input-number v-model:value="form.loadLimit" :min="0" :max="100" :step="5" style="width: 100%" />
          <div class="field-hint">
            Максимальная доля годовой мощности, которую может занять оптимальный сценарий. 100 % — использовать всё
            доступное время.
          </div>
        </a-form-item>

        <a-form-item :label="kind === 'own' ? 'Примечание' : 'Продукция'">
          <a-textarea v-model:value="form.note" :rows="2" />
        </a-form-item>
      </a-form>
    </a-modal>
  </div>
</template>

<style scoped>
.page-head {
  margin-bottom: 20px;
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
section + section {
  margin-top: 32px;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}
.section-head h2 {
  font-size: 16px;
  font-weight: 600;
  margin: 0;
  color: var(--nocco-text, #171717);
}
.count {
  display: inline-block;
  margin-left: 6px;
  padding: 0 8px;
  border-radius: 10px;
  background: var(--nocco-surface, #f7f7f7);
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 12px;
  font-weight: 500;
}
.name {
  font-weight: 500;
}
.muted {
  color: var(--nocco-text-secondary, #4b5563);
  opacity: 0.6;
}
.note {
  display: inline-block;
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 12px;
  vertical-align: bottom;
}
.form {
  margin-top: 8px;
}
.field-hint {
  margin-top: 4px;
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
</style>
