<script setup lang="ts">
import { message } from 'ant-design-vue';
import { computed, onMounted, reactive, ref } from 'vue';

type Product = { key: string; name: string; margin: number; maxDemand: number };

const products = ref<Product[]>([]);
const quantities = reactive<Record<string, number>>({});
const loading = ref(true);
const calculating = ref(false);

const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
const money = (value: number) => `${formatNumber(Math.round(value))} ₽`;

const columns = [
  { title: 'Изделие', dataIndex: 'name', key: 'name' },
  { title: 'Макс. спрос, шт/мес', dataIndex: 'maxDemand', key: 'maxDemand', align: 'right' as const, width: 170 },
  { title: 'Маржа за шт.', dataIndex: 'margin', key: 'margin', align: 'right' as const, width: 160 },
  { title: 'Количество, шт/мес', key: 'quantity', align: 'center' as const, width: 200 },
  { title: 'Маржа по строке', key: 'line', align: 'right' as const, width: 170 },
];

const totalUnits = computed(() =>
  products.value.reduce((sum, product) => sum + (Number(quantities[product.key]) || 0), 0),
);
const totalMargin = computed(() =>
  products.value.reduce((sum, product) => sum + (Number(quantities[product.key]) || 0) * product.margin, 0),
);

const step = (product: Product) => (Number.isInteger(product.maxDemand) ? 1 : 0.5);

/** Zeroes the whole form without touching the saved scenario. */
const clearForm = () => {
  for (const product of products.value) quantities[product.key] = 0;
  message.info('Форма очищена');
};

const calculate = async () => {
  calculating.value = true;
  try {
    const payload: Record<string, number> = {};
    for (const product of products.value) payload[product.key] = Number(quantities[product.key]) || 0;
    await $fetch('/api/scenario/calculate', { method: 'POST', body: { quantities: payload } });
    message.success('Сценарий рассчитан');
    await navigateTo('/report');
  } catch {
    message.error('Не удалось рассчитать сценарий');
  } finally {
    calculating.value = false;
  }
};

onMounted(async () => {
  try {
    const data = await $fetch('/api/scenario');
    products.value = data.products;
    for (const product of data.products) {
      quantities[product.key] = Number(data.quantities?.[product.key] ?? 0);
    }
  } catch {
    message.error('Не удалось загрузить список изделий');
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div>
    <header class="page-head">
      <h1>Сценарий</h1>
      <p>
        Каждое изделие можно выпускать в пределах максимального спроса. Задайте количество на месяц и нажмите
        <b>«Рассчитать»</b>: модель развернёт состав изделий из листа «Ном_производства» в минуты работы участков и
        в штуки заказов у подрядчиков.
      </p>
    </header>

    <a-card :bordered="false" class="panel">
      <a-table
        :columns="columns"
        :data-source="products"
        :loading="loading"
        :pagination="false"
        row-key="key"
        size="middle"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="product-name">{{ record.name }}</span>
          </template>
          <template v-else-if="column.key === 'maxDemand'">
            {{ formatNumber(record.maxDemand, 1) }}
          </template>
          <template v-else-if="column.key === 'margin'">
            {{ money(record.margin) }}
          </template>
          <template v-else-if="column.key === 'quantity'">
            <a-input-number
              v-model:value="quantities[record.key]"
              :min="0"
              :max="record.maxDemand"
              :step="step(record)"
              :precision="Number.isInteger(record.maxDemand) ? 0 : 1"
              style="width: 120px"
            />
          </template>
          <template v-else-if="column.key === 'line'">
            {{ money((Number(quantities[record.key]) || 0) * record.margin) }}
          </template>
        </template>
      </a-table>
    </a-card>

    <div class="summary">
      <div class="summary-item">
        <span class="summary-label">Изделий всего</span>
        <span class="summary-value">{{ formatNumber(totalUnits, 1) }}</span>
      </div>
      <div class="summary-item">
        <span class="summary-label">Маржа сценария</span>
        <span class="summary-value strong">{{ money(totalMargin) }}</span>
      </div>
      <div class="summary-actions">
        <a-button size="large" @click="clearForm">Очистить форму</a-button>
        <a-button type="primary" size="large" :loading="calculating" @click="calculate">
          Рассчитать
        </a-button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-head h1 {
  font-size: 26px;
  font-weight: 600;
  margin: 0 0 8px;
  color: var(--nocco-text, #171717);
}
.page-head p {
  margin: 0 0 20px;
  max-width: 880px;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 13px;
  line-height: 1.6;
}
.panel {
  background: var(--nocco-surface, #f7f7f7);
  border: 1px solid var(--nocco-border, #e5e7eb);
  border-radius: 10px;
}
.product-name {
  font-weight: 500;
}
.summary-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.summary {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 32px;
  margin-top: 20px;
  padding: 16px 20px;
  border: 1px solid var(--nocco-border, #e5e7eb);
  border-radius: 10px;
  background: var(--nocco-surface, #f7f7f7);
  flex-wrap: wrap;
}
.summary-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.summary-label {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--nocco-text-secondary, #4b5563);
}
.summary-value {
  font-size: 18px;
  font-weight: 600;
  color: var(--nocco-text, #171717);
}
.summary-value.strong {
  color: var(--nocco-primary, #9e7fff);
}
</style>
