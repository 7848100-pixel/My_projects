<script setup lang="ts">
import { message } from 'ant-design-vue';
import { ref } from 'vue';

type PlanRow = { key: string; name: string; quantity: number; marginPerUnit: number; margin: number };
type LoadRow = { name: string; load: number; capacity: number; limit: number; utilization: number | null };
type Plan = {
  feasible: boolean;
  message?: string;
  plan: PlanRow[];
  totalUnits: number;
  totalMargin: number;
  own: LoadRow[];
  contractors: LoadRow[];
  calculatedAt: string;
};

const loading = ref(false);
const result = ref<Plan | null>(null);

const columns = [
  { title: 'Изделие', key: 'name', dataIndex: 'name' },
  { title: 'Годовое количество, шт.', key: 'quantity', align: 'right' as const, width: 210 },
  { title: 'Маржа за шт.', key: 'marginPerUnit', align: 'right' as const, width: 170 },
  { title: 'Итоговая маржа', key: 'margin', align: 'right' as const, width: 190 },
];

const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
const money = (value: number) => `${formatNumber(Math.round(value))} ₽`;

const percent = (value: number | null) => (value === null ? '—' : `${formatNumber(value, 1)} %`);
const barWidth = (value: number | null) => `${value === null ? 0 : Math.max(0, Math.min(100, value))}%`;
const barColor = (value: number | null) => {
  if (value === null) return '#9ca3af';
  if (value < 50) return '#10b981';
  if (value <= 75) return '#f59e0b';
  return '#ef4444';
};

const calculatedAt = () => {
  if (!result.value) return '';
  const date = new Date(result.value.calculatedAt);
  return `${date.toLocaleDateString('ru-RU')} ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;
};

const calculate = async () => {
  loading.value = true;
  try {
    const plan = await $fetch<Plan>('/api/scenario/optimize', { method: 'POST' });
    result.value = plan;
    if (!plan.feasible) message.warning(plan.message ?? 'Решение не найдено');
    else message.success('Оптимальный план рассчитан');
  } catch {
    message.error('Не удалось рассчитать оптимальный план');
  } finally {
    loading.value = false;
  }
};
</script>

<template>
  <div>
    <header class="page-head">
      <div>
        <h1>Оптимальный сценарий</h1>
        <p>
          Годовой план выпуска, который даёт максимальную суммарную маржу при ограничениях на годовой спрос,
          собственные мощности (с учётом лимита загрузки) и мощности подрядчиков. Расчёт идёт отдельно от месячной
          логики страниц «Сценарий» и «Отчёт».
        </p>
      </div>
      <a-button type="primary" size="large" :loading="loading" @click="calculate">
        Рассчитать оптимум на год
      </a-button>
    </header>

    <a-empty v-if="!result && !loading" description="План ещё не рассчитан" />

    <template v-else-if="result">
      <div class="kpis">
        <div class="kpi">
          <span class="kpi-label">Маржа за год</span>
          <span class="kpi-value accent">{{ money(result.totalMargin) }}</span>
        </div>
        <div class="kpi">
          <span class="kpi-label">Изделий за год</span>
          <span class="kpi-value">{{ formatNumber(result.totalUnits) }} шт.</span>
        </div>
        <div class="kpi">
          <span class="kpi-label">Расчёт</span>
          <span class="kpi-value small">{{ calculatedAt() }}</span>
        </div>
      </div>

      <h2 class="section-title">План выпуска</h2>
      <a-table
        :columns="columns"
        :data-source="result.plan"
        :pagination="false"
        row-key="key"
        size="middle"
        :row-class-name="(row: PlanRow) => (row.quantity > 0 ? '' : 'row-zero')"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="name">{{ record.name }}</span>
          </template>
          <template v-else-if="column.key === 'quantity'">{{ formatNumber(record.quantity) }}</template>
          <template v-else-if="column.key === 'marginPerUnit'">{{ money(record.marginPerUnit) }}</template>
          <template v-else-if="column.key === 'margin'">{{ money(record.margin) }}</template>
        </template>
      </a-table>

      <div class="blocks">
        <section class="block">
          <h2 class="section-title">Собственные ресурсы</h2>
          <p class="hint">Загрузка в % от годовой мощности с учётом заданного лимита.</p>
          <div class="barlist">
            <div v-for="row in result.own" :key="row.name" class="bar-row">
              <div class="bar-head">
                <span class="bar-name" :title="row.name">{{ row.name }}</span>
                <span class="bar-value" :style="{ color: barColor(row.utilization) }">{{ percent(row.utilization) }}</span>
              </div>
              <div class="track">
                <div class="fill" :style="{ width: barWidth(row.utilization), background: barColor(row.utilization) }" />
              </div>
              <div class="bar-sub">
                Лимит {{ formatNumber(row.limit, 1) }} % · {{ formatNumber(row.load) }} из
                {{ formatNumber(row.capacity) }} мин/год
              </div>
            </div>
          </div>
        </section>

        <section class="block">
          <h2 class="section-title">Подрядчики</h2>
          <p class="hint">Загрузка в % от годовой мощности (мощность × 12).</p>
          <div class="barlist">
            <div v-for="row in result.contractors" :key="row.name" class="bar-row">
              <div class="bar-head">
                <span class="bar-name" :title="row.name">{{ row.name }}</span>
                <span class="bar-value" :style="{ color: barColor(row.utilization) }">{{ percent(row.utilization) }}</span>
              </div>
              <div class="track">
                <div class="fill" :style="{ width: barWidth(row.utilization), background: barColor(row.utilization) }" />
              </div>
              <div class="bar-sub">
                {{ formatNumber(row.load) }} из {{ formatNumber(row.capacity) }} шт/год
              </div>
            </div>
          </div>
        </section>
      </div>

      <div class="legend">
        <span><i class="dot" style="background: #10b981" /> до 50 %</span>
        <span><i class="dot" style="background: #f59e0b" /> 50–75 %</span>
        <span><i class="dot" style="background: #ef4444" /> свыше 75 %</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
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
  max-width: 900px;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 13px;
  line-height: 1.6;
}
.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
  margin-bottom: 24px;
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
.kpi-value.small {
  font-size: 15px;
  font-weight: 500;
}
.kpi-value.accent {
  color: var(--nocco-primary, #9e7fff);
}
.section-title {
  font-size: 15px;
  font-weight: 600;
  margin: 22px 0 8px;
  color: var(--nocco-text, #171717);
}
.hint {
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.blocks {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(420px, 1fr));
  gap: 24px;
}
.block {
  border: 1px solid var(--nocco-border, #e5e7eb);
  border-radius: 10px;
  padding: 4px 18px 18px;
  background: #fff;
}
.block .section-title {
  margin-top: 16px;
}
.barlist {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.bar-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.bar-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.bar-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--nocco-text, #171717);
}
.bar-value {
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.track {
  height: 10px;
  border-radius: 6px;
  background: var(--nocco-surface, #f7f7f7);
  overflow: hidden;
}
.fill {
  height: 100%;
  border-radius: 6px;
  transition: width 240ms ease-out;
}
.bar-sub {
  font-size: 11px;
  color: var(--nocco-text-secondary, #4b5563);
}
.legend {
  display: flex;
  gap: 20px;
  margin-top: 18px;
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  margin-right: 6px;
}
:deep(.row-zero) {
  color: #9ca3af;
}
</style>
