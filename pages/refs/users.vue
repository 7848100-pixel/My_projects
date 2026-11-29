<script setup lang="ts">
import { message, Modal } from 'ant-design-vue';
import { computed, onMounted, reactive, ref } from 'vue';

type UserRow = { id: number; username: string; role: string; createdAt: string | null };

const { user, hasRole } = useAuth();
const isAdmin = computed(() => hasRole('admin'));

const users = ref<UserRow[]>([]);
const loading = ref(true);
const forbidden = ref(false);

const open = ref(false);
const saving = ref(false);
const editingId = ref<number | null>(null);
const form = reactive({ username: '', password: '', role: 'viewer' });

const roleOptions = [
  { value: 'admin', label: 'Администратор' },
  { value: 'viewer', label: 'Просмотр' },
];
const roleLabel = (role: string) => roleOptions.find((option) => option.value === role)?.label ?? role;

const columns = [
  { title: 'Логин', key: 'username', dataIndex: 'username' },
  { title: 'Роль', key: 'role', width: 190 },
  { title: 'Создан', key: 'createdAt', width: 180 },
  { title: '', key: 'actions', width: 190 },
];

const formatDate = (value: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('ru-RU');
};

const errorText = (error: unknown) => {
  const data = (error as { data?: { message?: string; statusMessage?: string } })?.data;
  return data?.message || data?.statusMessage || 'Не удалось сохранить изменения';
};

const load = async () => {
  try {
    const data = await $fetch<{ users: UserRow[] }>('/api/users');
    users.value = data.users;
    forbidden.value = false;
  } catch (error) {
    const status = (error as { statusCode?: number; data?: { statusCode?: number } });
    const code = status?.statusCode ?? status?.data?.statusCode;
    if (code === 403) forbidden.value = true;
    else message.error('Не удалось загрузить список пользователей');
  } finally {
    loading.value = false;
  }
};

const openCreate = () => {
  editingId.value = null;
  Object.assign(form, { username: '', password: '', role: 'viewer' });
  open.value = true;
};

const openEdit = (row: UserRow) => {
  editingId.value = row.id;
  Object.assign(form, { username: row.username, password: '', role: row.role });
  open.value = true;
};

const save = async () => {
  saving.value = true;
  try {
    if (editingId.value) {
      await $fetch(`/api/users/${editingId.value}`, {
        method: 'PUT',
        body: { role: form.role, ...(form.password ? { password: form.password } : {}) },
      });
      message.success('Изменения сохранены');
    } else {
      await $fetch('/api/users', {
        method: 'POST',
        body: { username: form.username, password: form.password, role: form.role },
      });
      message.success('Пользователь создан');
    }
    open.value = false;
    await load();
  } catch (error) {
    message.error(errorText(error));
  } finally {
    saving.value = false;
  }
};

const remove = (row: UserRow) => {
  Modal.confirm({
    title: 'Удалить пользователя?',
    content: `Учётная запись «${row.username}» будет удалена, вход под ней станет невозможен.`,
    okText: 'Удалить',
    okType: 'danger',
    cancelText: 'Отмена',
    async onOk() {
      try {
        await $fetch(`/api/users/${row.id}`, { method: 'DELETE' });
        message.success('Пользователь удалён');
        await load();
      } catch (error) {
        message.error(errorText(error));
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
        <h1>Пользователи</h1>
        <p>
          Учётные записи для входа в приложение. Администратор может менять справочники и управлять пользователями,
          роль «Просмотр» даёт доступ к сценарию и отчёту без права редактирования.
        </p>
      </div>
      <a-button v-if="isAdmin" type="primary" @click="openCreate">Добавить пользователя</a-button>
    </header>

    <a-alert
      v-if="forbidden"
      type="warning"
      show-icon
      message="Раздел доступен только администратору"
      description="Обратитесь к администратору, чтобы получить нужные права."
    />

    <a-spin v-else :spinning="loading">
      <a-table
        :columns="columns"
        :data-source="users"
        :pagination="false"
        row-key="id"
        size="middle"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'username'">
            <span class="name">{{ record.username }}</span>
            <a-tag v-if="user?.username === record.username" class="self-tag">это вы</a-tag>
          </template>
          <template v-else-if="column.key === 'role'">
            <a-tag :class="record.role === 'admin' ? 'role-admin' : 'role-viewer'">{{ roleLabel(record.role) }}</a-tag>
          </template>
          <template v-else-if="column.key === 'createdAt'">{{ formatDate(record.createdAt) }}</template>
          <template v-else-if="column.key === 'actions'">
            <a-space>
              <a-button type="link" size="small" @click="openEdit(record)">Изменить</a-button>
              <a-button
                type="link"
                size="small"
                danger
                :disabled="user?.username === record.username"
                @click="remove(record)"
              >
                Удалить
              </a-button>
            </a-space>
          </template>
        </template>
      </a-table>
    </a-spin>

    <a-modal
      v-model:open="open"
      :title="editingId ? 'Изменить пользователя' : 'Новый пользователь'"
      :confirm-loading="saving"
      ok-text="Сохранить"
      cancel-text="Отмена"
      @ok="save"
    >
      <a-form layout="vertical" class="form">
        <a-form-item label="Логин">
          <a-input
            v-model:value="form.username"
            :disabled="editingId !== null"
            placeholder="Например: ivanov"
          />
        </a-form-item>

        <a-form-item :label="editingId ? 'Новый пароль' : 'Пароль'">
          <a-input-password
            v-model:value="form.password"
            :placeholder="editingId ? 'Оставьте пустым, чтобы не менять' : 'Не короче 6 символов'"
          />
        </a-form-item>

        <a-form-item label="Роль">
          <a-select v-model:value="form.role" :options="roleOptions" />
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
  max-width: 900px;
  color: var(--nocco-text-secondary, #4b5563);
  font-size: 13px;
  line-height: 1.6;
}
.name {
  font-weight: 500;
}
.self-tag {
  margin-left: 8px;
  font-size: 11px;
  background: var(--nocco-surface, #f7f7f7);
  border-color: var(--nocco-border, #e5e7eb);
  color: var(--nocco-text-secondary, #4b5563);
}
.role-admin {
  background: rgba(239, 68, 68, 0.1);
  border-color: rgba(239, 68, 68, 0.35);
  color: #b91c1c;
}
.role-viewer {
  background: var(--nocco-surface, #f7f7f7);
  border-color: var(--nocco-border, #e5e7eb);
  color: var(--nocco-text-secondary, #4b5563);
}
.form {
  margin-top: 8px;
}
</style>
