<script setup lang="ts">
import { message } from 'ant-design-vue';
import { computed, onMounted, ref } from 'vue';

type SectionLoad = {
  area: string;
  resources: string[];
  setup: number;
  available: number;
  loaded: number;
  balance: number;
  utilization: number | null;
};

type ContractorLoad = {
  id: number;
  name: string;
  note: string;
  available: number;
  loaded: number;
  balance: number;
  utilization: number | null;
};

type Report = {
  hasScenario: boolean;
  calculatedAt: string | null;
  quantities?: Record<string, number>;
  totalUnits?: number;
  totalMargin?: number;
  overloaded?: number;
  tight?: number;
  own: SectionLoad[];
  contractors: ContractorLoad[];
};

const report = ref<Report | null>(null);
const loading = ref(true);

const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
const money = (value: number) => `${formatNumber(Math.round(value))} ₽`;
const units = (value: number, unit: string) =>
  `${formatNumber(value, unit === 'pcs' ? 1 : 0)} ${unit === 'pcs' ? 'шт' : 'мин'}`;

const utilColor = (util: number | null) => {
  if (util === null) return 'var(--nocco-text-secondary, #4b5563)';
  if (util > 100) return 'var(--nocco-error, #ef4444)';
  if (util > 85) return 'var(--nocco-warning, #f59e0b)';
  return 'var(--nocco-success, #10b981)';
};

const utilClass = (util: number | null) => {
  if (util === null) return '';
  if (util > 100) return 'util-over';
  if (util > 85) return 'util-tight';
  return 'util-ok';
};

const rowClass = (record: { utilization: number | null }) => {
  if (record.utilization === null) return '';
  if (record.utilization > 100) return 'row-over';
  if (record.utilization > 85) return 'row-tight';
  return '';
};

const ownColumns = [
  { title: 'Участок', key: 'area', dataIndex: 'area' },
  { title: 'Доступно, мин/мес', key: 'available', align: 'right' as const, width: 180 },
  { title: 'Загружено, мин', key: 'loaded', align: 'right' as const, width: 170 },
  { title: 'Остаток, мин', key: 'balance', align: 'right' as const, width: 170 },
  { title: 'Загрузка', key: 'utilization', width: 230 },
];

const contractorColumns = [
  { title: 'Подрядчик', key: 'name', dataIndex: 'name', width: 190 },
  { title: 'Продукция', key: 'note', dataIndex: 'note' },
  { title: 'Мощность, шт/мес', key: 'available', align: 'right' as const, width: 160 },
  { title: 'Загружено, шт', key: 'loaded', align: 'right' as const, width: 150 },
  { title: 'Остаток, шт', key: 'balance', align: 'right' as const, width: 150 },
  { title: 'Загрузка', key: 'utilization', width: 210 },
];

const calculatedAt = computed(() => {
  if (!report.value?.calculatedAt) return '';
  const date = new Date(report.value.calculatedAt);
  return `${date.toLocaleDateString('ru-RU')} в ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
});

const editScenario = () => navigateTo('/scenario');

onMounted(async () => {
  try {
    report.value = (await $fetch('/api/report')) as Report;
  } catch {
    message.error('Не удалось загрузить отчёт');
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <a-spin :spinning="loading">
    <div>
      <header class="page-head">
        <div>
          <h1>Отчёт</h1>
          <p v-if="report?.hasScenario">
            Расчёт от {{ calculatedAt }}. Ресурсы, загруженные выше 100 % месячной мощности, выделены красным, выше
            85 % — жёлтым.
          </p>
          <p v-else>Загрузка участков и подрядчиков по текущему производственному сценарию.</p>
        </div>
        <a-button @click="editScenario">Изменить сценарий</a-button>
      </header>

      <a-empty v-if="!loading && !report?.hasScenario" description="Сценарий ещё не рассчитан">
        <a-button type="primary" @click="editScenario">Перейти к сценарию</a-button>
      </a-empty>

      <template v-else-if="report?.hasScenario">
        <div class="kpis">
          <div class="kpi">
            <span class="kpi-label">Маржа сценария</span>
            <span class="kpi-value accent">{{ money(report.totalMargin ?? 0) }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Изделий всего</span>
            <span class="kpi-value">{{ formatNumber(report.totalUnits ?? 0, 1) }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Загрузка выше 100 %</span>
            <span class="kpi-value" :class="{ danger: (report.overloaded ?? 0) > 0 }">{{ report.overloaded ?? 0 }}</span>
          </div>
          <div class="kpi">
            <span class="kpi-label">Загрузка 85–100 %</span>
            <span class="kpi-value" :class="{ warn: (report.tight ?? 0) > 0 }">{{ report.tight ?? 0 }}</span>
          </div>
        </div>

        <h2 class="section-title">Собственные участки</h2>
        <p class="hint">
          Загрузка считается по участку целиком: у всех станков участка одно и то же время операции. Для
          комплектующих с применимостью минимальной партии время операции делится на партию, а если у участка задано
          время переналадки — на каждую партию добавляется переналадка.
        </p>
        <a-table
          :columns="ownColumns"
          :data-source="report.own"
          :pagination="false"
          row-key="area"
          size="middle"
          :row-class-name="rowClass"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'area'">
              <a-tooltip v-if="record.resources.length > 1" :title="record.resources.join(', ')">
                <span class="name">{{ record.area }}</span>
              </a-tooltip>
              <span v-else class="name">{{ record.area }}</span>
              <div class="area-note">{{ record.resources.join(', ') }}</div>
            </template>
            <template v-else-if="column.key === 'available'">{{ units(record.available, 'min') }}</template>
            <template v-else-if="column.key === 'loaded'">
              {{ units(record.loaded, 'min') }}
              <div v-if="record.setup > 0" class="area-note">в т.ч. переналадка {{ units(record.setup, 'min') }}</div>
            </template>
            <template v-else-if="column.key === 'balance'">
              <span :class="{ negative: record.balance < 0 }">{{ units(record.balance, 'min') }}</span>
            </template>
            <template v-else-if="column.key === 'utilization'">
              <div v-if="record.utilization !== null" class="util">
                <a-progress
                  :percent="Math.min(100, record.utilization)"
                  :show-info="false"
                  :stroke-color="utilColor(record.utilization)"
                  size="small"
                />
                <span class="util-value" :class="utilClass(record.utilization)">
                  {{ formatNumber(record.utilization, 1) }} %
                </span>
              </div>
              <span v-else class="muted">нет мощности</span>
            </template>
          </template>
        </a-table>

        <h2 class="section-title">Подрядчики</h2>
        <p class="hint">
          Загрузка — количество изделий, заказанных у подрядчика; мощность — значение из листа «Ресурсы_подрядчики».
        </p>
        <a-table
          :columns="contractorColumns"
          :data-source="report.contractors"
          :pagination="false"
          row-key="id"
          size="middle"
          :row-class-name="rowClass"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <span class="name">{{ record.name }}</span>
            </template>
            <template v-else-if="column.key === 'note'">
              <span class="products" :title="record.note">{{ record.note }}</span>
            </template>
            <template v-else-if="column.key === 'available'">{{ units(record.available, 'pcs') }}</template>
            <template v-else-if="column.key === 'loaded'">{{ units(record.loaded, 'pcs') }}</template>
            <template v-else-if="column.key === 'balance'">
              <span :class="{ negative: record.balance < 0 }">{{ units(record.balance, 'pcs') }}</span>
            </template>
            <template v-else-if="column.key === 'utilization'">
              <div v-if="record.utilization !== null" class="util">
                <a-progress
                  :percent="Math.min(100, record.utilization)"
                  :show-info="false"
                  :stroke-color="utilColor(record.utilization)"
                  size="small"
                />
                <span class="util-value" :class="utilClass(record.utilization)">
                  {{ formatNumber(record.utilization, 1) }} %
                </span>
              </div>
              <span v-else class="muted">нет мощности</span>
            </template>
          </template>
        </a-table>
      </template>
    </div>
  </a-spin>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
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
  max-width: 760px;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 13px;
  line-height: 1.6;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 28px;
}
.kpi {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border: 1px solid var(--nocco-border, #e5e7eb);
  border-radius: 10px;
  background: var(--nocco-surface, #f7f7f7);
}
.kpi-label {
  font-size: 11px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--nocco-text-secondary, #4b5563);
}
.kpi-value {
  font-size: 22px;
  font-weight: 600;
  color: var(--nocco-text, #171717);
}
.kpi-value.accent {
  color: var(--nocco-primary, #9e7fff);
}
.kpi-value.danger {
  color: var(--nocco-error, #ef4444);
}
.kpi-value.warn {
  color: var(--nocco-warning, #f59e0b);
}
.section-title {
  font-size: 15px;
  font-weight: 600;
  margin: 24px 0 10px;
  color: var(--nocco-text, #171717);
}
.hint {
  margin: -4px 0 12px;
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.name {
  font-weight: 500;
}
.area-note {
  margin-top: 2px;
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
  white-space: normal;
}
.products {
  display: inline-block;
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 12px;
  vertical-align: bottom;
}
.util {
  display: flex;
  align-items: center;
  gap: 10px;
}
.util :deep(.ant-progress) {
  flex: 1;
  margin: 0;
}
.util-value {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  min-width: 64px;
  text-align: right;
}
.util-over {
  color: var(--nocco-error, #ef4444);
}
.util-tight {
  color: var(--nocco-warning, #f59e0b);
}
.util-ok {
  color: var(--nocco-success, #10b981);
}
.negative {
  color: var(--nocco-error, #ef4444);
  font-weight: 600;
}
.muted {
  color: var(--nocco-text-secondary, #4b5563);
}
:deep(.row-over > td) {
  background: rgba(239, 68, 68, 0.07) !important;
}
:deep(.row-tight > td) {
  background: rgba(245, 158, 11, 0.09) !important;
}
</style>
