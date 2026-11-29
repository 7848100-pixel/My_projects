<script setup lang="ts">
import { message, Modal } from 'ant-design-vue';
import { computed, onMounted, reactive, ref } from 'vue';

type ProductRow = {
  id: number;
  key: string;
  name: string;
  margin: number;
  annualDemand: number;
  maxDemand: number;
  orders: Record<string, number>;
  inclusion: Record<string, number>;
};
type ComponentRef = { id: number; name: string; designation: string };

const products = ref<ProductRow[]>([]);
const { hasRole } = useAuth();
const isAdmin = computed(() => hasRole('admin'));
const contractors = ref<string[]>([]);
const components = ref<ComponentRef[]>([]);
const loading = ref(true);

const open = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);
const newComponentId = ref<number | null>(null);
const form = reactive<{
  name: string;
  margin: number;
  annualDemand: number;
  orders: Record<string, number>;
  inclusion: Record<string, number>;
}>({ name: '', margin: 0, annualDemand: 0, orders: {}, inclusion: {} });

// The yearly demand is the source; the month is its twelfth.
const monthlyDemand = computed(() => (Number(form.annualDemand) || 0) / 12);

const formatNumber = (value: number, digits = 0) =>
  new Intl.NumberFormat('ru-RU', { maximumFractionDigits: digits }).format(value);
const money = (value: number) => `${formatNumber(Math.round(value))} ₽`;

// The contractor columns stay in the card; the list shows the product itself.
const columns = [
  { title: 'Изделие', key: 'name', dataIndex: 'name', width: 260 },
  { title: 'Маржа за шт.', key: 'margin', align: 'right' as const, width: 160 },
  { title: 'Годовой спрос, шт/год', key: 'annualDemand', align: 'right' as const, width: 190 },
  { title: 'Средний спрос в мес.', key: 'monthly', align: 'right' as const, width: 190 },
  { title: 'Комплектующих', key: 'inclusion', align: 'right' as const, width: 160 },
  { title: '', key: 'actions', width: 170 },
];

const included = computed(() =>
  components.value
    .filter((component) => Number(form.inclusion[String(component.id)] ?? 0) > 0)
    .map((component) => ({ ...component, qty: form.inclusion[String(component.id)] })),
);

const availableComponents = computed(() =>
  components.value
    .filter((component) => !(String(component.id) in form.inclusion))
    .map((component) => ({
      value: component.id,
      label: component.designation ? `${component.name} — ${component.designation}` : component.name,
    })),
);

const filterOption = (input: string, option: { label?: string }) =>
  String(option?.label ?? '').toLowerCase().includes(input.toLowerCase());

const errorText = (error: unknown) => {
  const data = (error as { data?: { statusMessage?: string } })?.data;
  return data?.statusMessage || 'Не удалось сохранить изменения';
};

const load = async () => {
  try {
    const data = await $fetch<{
      products: ProductRow[];
      contractors: string[];
      components: ComponentRef[];
    }>('/api/refs/products');
    products.value = data.products;
    contractors.value = data.contractors;
    components.value = data.components;
  } catch {
    message.error('Не удалось загрузить номенклатуру продаж');
  } finally {
    loading.value = false;
  }
};

const openCreate = () => {
  editingId.value = null;
  newComponentId.value = null;
  const orders: Record<string, number> = {};
  for (const company of contractors.value) orders[company] = 0;
  Object.assign(form, { name: '', margin: 0, annualDemand: 0, orders, inclusion: {} });
  open.value = true;
};

const openEdit = (row: ProductRow) => {
  editingId.value = row.id;
  newComponentId.value = null;
  const orders: Record<string, number> = {};
  for (const company of contractors.value) orders[company] = row.orders[company] ?? 0;
  Object.assign(form, {
    name: row.name,
    margin: row.margin,
    annualDemand: row.annualDemand,
    orders,
    inclusion: { ...row.inclusion },
  });
  open.value = true;
};

const addComponent = () => {
  if (newComponentId.value === null) return;
  form.inclusion[String(newComponentId.value)] = 1;
  newComponentId.value = null;
};

const removeComponent = (id: number) => {
  delete form.inclusion[String(id)];
};

const save = async () => {
  if (!form.name.trim()) {
    message.warning('Укажите название изделия');
    return;
  }
  saving.value = true;
  try {
    const body = {
      name: form.name.trim(),
      margin: form.margin,
      annualDemand: form.annualDemand,
      orders: form.orders,
      inclusion: form.inclusion,
    };
    if (editingId.value) {
      await $fetch(`/api/refs/products/${editingId.value}`, { method: 'PUT', body });
    } else {
      await $fetch('/api/refs/products', { method: 'POST', body });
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

const remove = (row: ProductRow) => {
  Modal.confirm({
    title: 'Удалить изделие?',
    content: `«${row.name}» будет удалено из номенклатуры вместе с его входимостью комплектующих.`,
    okText: 'Удалить',
    okType: 'danger',
    cancelText: 'Отмена',
    async onOk() {
      try {
        await $fetch(`/api/refs/products/${row.id}`, { method: 'DELETE' });
        message.success('Удалено');
        await load();
      } catch {
        message.error('Не удалось удалить изделие');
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
        <h1>Номенклатура продаж</h1>
        <p>
          Изделия готовой продукции: маржа за единицу, максимальный спрос в месяц, заказы подрядчикам и входимость
          комплектующих. Именно здесь задаётся, из чего состоит изделие; время операций остаётся за номенклатурой
          производства.
        </p>
      </div>
      <a-button v-if="isAdmin" type="primary" @click="openCreate">Добавить изделие</a-button>
    </header>

    <a-spin :spinning="loading">
      <a-table
        :columns="columns"
        :data-source="products"
        :pagination="false"
        row-key="id"
        size="middle"
        :scroll="{ x: 930 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="name">{{ record.name }}</span>
          </template>
          <template v-else-if="column.key === 'margin'">{{ money(record.margin) }}</template>
          <template v-else-if="column.key === 'annualDemand'">{{ formatNumber(record.annualDemand) }}</template>
          <template v-else-if="column.key === 'monthly'">{{ formatNumber(record.annualDemand / 12, 2) }}</template>
          <template v-else-if="column.key === 'inclusion'">{{ Object.keys(record.inclusion).length }}</template>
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
      :title="editingId ? 'Изменить изделие' : 'Новое изделие'"
      :width="820"
      :confirm-loading="saving"
      ok-text="Сохранить"
      cancel-text="Отмена"
      :body-style="{ maxHeight: '66vh', overflowY: 'auto' }"
      @ok="save"
    >
      <a-form layout="vertical" class="form">
        <a-form-item label="Название изделия">
          <a-input v-model:value="form.name" placeholder="Например: Аркуда Тактика" />
        </a-form-item>

        <div class="two-col">
          <a-form-item label="Маржа за единицу, ₽">
            <a-input-number v-model:value="form.margin" :min="0" :step="5000" style="width: 100%" />
          </a-form-item>
          <a-form-item label="Годовой спрос, шт/год">
            <a-input-number v-model:value="form.annualDemand" :min="0" :step="12" style="width: 100%" />
          </a-form-item>
        </div>
        <div class="monthly-note">
          Средний спрос в месяц: <b>{{ formatNumber(monthlyDemand, 2) }}</b> шт. (годовой ÷ 12)
        </div>

        <a-form-item label="Заказы у подрядчиков, шт на изделие">
          <div v-if="contractors.length" class="matrix">
            <div v-for="company in contractors" :key="company" class="matrix-row">
              <span class="matrix-label">{{ company }}</span>
              <a-input-number
                v-model:value="form.orders[company]"
                :min="0"
                :step="1"
                size="small"
                style="width: 110px"
              />
            </div>
          </div>
          <div v-else class="field-hint">Подрядчиков пока нет — добавьте их в справочнике ресурсов.</div>
        </a-form-item>

        <a-form-item label="Входимость комплектующих, шт на изделие">
          <div v-if="included.length" class="include-list">
            <div v-for="component in included" :key="component.id" class="include-row">
              <span class="matrix-label" :title="component.name">
                {{ component.name }}
                <span v-if="component.designation" class="desig">{{ component.designation }}</span>
              </span>
              <a-input-number
                v-model:value="form.inclusion[String(component.id)]"
                :min="0"
                :step="1"
                size="small"
                style="width: 100px"
              />
              <a-button type="text" danger size="small" @click="removeComponent(component.id)">✕</a-button>
            </div>
          </div>
          <div v-else class="field-hint">Комплектующие не добавлены.</div>

          <div class="add-row">
            <a-select
              v-model:value="newComponentId"
              show-search
              allow-clear
              :options="availableComponents"
              :filter-option="filterOption"
              placeholder="Найти комплектующее"
              style="flex: 1"
            />
            <a-button :disabled="newComponentId === null" @click="addComponent">Добавить</a-button>
          </div>
        </a-form-item>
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
.name {
  font-weight: 500;
}
.form {
  margin-top: 8px;
}
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.monthly-note {
  margin: -8px 0 16px;
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.matrix {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 6px 20px;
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
.desig {
  margin-left: 6px;
  font-size: 11px;
  opacity: 0.7;
}
.include-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 2px 20px;
  margin-bottom: 10px;
}
.include-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 2px 0;
  border-bottom: 1px dashed var(--nocco-border, #e5e7eb);
}
.add-row {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}
.field-hint {
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
</style>
