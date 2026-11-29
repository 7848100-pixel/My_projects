<script setup lang="ts">
import { computed } from 'vue';

const route = useRoute();
const { user, hasRole, logout } = useAuth();

const PATHS: Record<string, string> = {
  scenario: '/scenario',
  optimize: '/optimize',
  report: '/report',
  resources: '/refs/resources',
  sales: '/refs/sales',
  production: '/refs/production',
  users: '/refs/users',
};

const current = computed(() => {
  const path = route.path;
  if (path.startsWith('/report')) return 'report';
  if (path.startsWith('/optimize')) return 'optimize';
  if (path.startsWith('/refs/resources')) return 'resources';
  if (path.startsWith('/refs/sales')) return 'sales';
  if (path.startsWith('/refs/production')) return 'production';
  if (path.startsWith('/refs/users')) return 'users';
  return 'scenario';
});

const roleLabel = computed(() => {
  const role = user.value?.role;
  if (role === 'admin') return 'Администратор';
  if (role === 'viewer') return 'Просмотр';
  return role ?? '';
});

const go = (key: string) => {
  const path = PATHS[String(key)];
  if (path) navigateTo(path);
};

useHead({ title: 'Производство МОК — сценарии выпуска' });
</script>

<template>
  <a-layout class="shell">
    <a-layout-header class="shell-header">
      <div class="brand">
        <div class="brand-mark">
          <svg class="brand-logo" viewBox="0 0 216 36" role="img" aria-label="МОК">
            <path
              d="M93.7192 18C93.7192 27.665 85.8962 35.5 76.246 35.5C66.5959 35.5 58.7728 27.665 58.7728 18C58.7728 8.33502 66.5959 0.5 76.246 0.5C85.8962 0.5 93.7192 8.33502 93.7192 18Z"
              fill="currentColor"
            />
            <path d="M52.6323 19.3775V16.5687L0 0.5V35.4462L52.6323 19.3775Z" fill="currentColor" />
            <path
              d="M109.313 34.1974H115.021V10.819L125.369 25.1342H126.205L136.461 10.6796V34.1974H142.122V1.66287H136.739L126.158 16.8611L115.067 1.66287H109.313V34.1974Z"
              fill="currentColor"
            />
            <path
              d="M148.729 17.9301C148.729 28.0623 155.968 34.7087 165.621 34.7087C175.274 34.7087 182.559 27.6905 182.559 17.9301C182.559 7.79796 175.274 1.15162 165.621 1.15162C155.644 1.15162 148.729 8.49513 148.729 17.9301ZM154.762 17.9301C154.762 11.1908 159.403 6.49658 165.621 6.49658C171.747 6.49658 176.527 11.1908 176.527 17.9301C176.527 24.3441 172.443 29.3637 165.621 29.3637C159.542 29.3637 154.762 24.437 154.762 17.9301Z"
              fill="currentColor"
            />
            <path
              d="M189.165 34.1974H194.873V17.4189L208.145 34.1974H215.385L201.184 16.8147L214.549 1.66287H207.681L194.873 17.0935V1.66287H189.165V34.1974Z"
              fill="currentColor"
            />
          </svg>
        </div>
        <div>
          <div class="brand-title">Производство МОК</div>
          <div class="brand-sub">Сценарии выпуска: загрузка мощностей и маржа</div>
        </div>
      </div>
      <div class="header-right">
        <a-menu
          mode="horizontal"
          class="nav"
          :selected-keys="[current]"
          @click="({ key }) => go(String(key))"
        >
          <a-menu-item key="scenario">Сценарий</a-menu-item>
          <a-menu-item key="optimize">Оптимальный сценарий</a-menu-item>
          <a-menu-item key="report">Отчёт</a-menu-item>
          <a-sub-menu key="refs" title="Справочники">
            <a-menu-item key="resources">Ресурсы</a-menu-item>
            <a-menu-item key="sales">Номенклатура продаж</a-menu-item>
            <a-menu-item key="production">Номенклатура производства</a-menu-item>
            <a-menu-item v-if="hasRole('admin')" key="users">Пользователи</a-menu-item>
          </a-sub-menu>
        </a-menu>

        <div v-if="user" class="account">
          <div class="account-text">
            <span class="account-name">{{ user.username }}</span>
            <span class="account-role">{{ roleLabel }}</span>
          </div>
          <a-button size="small" @click="logout">Выйти</a-button>
        </div>
      </div>
    </a-layout-header>
    <a-layout-content class="shell-content">
      <div class="page">
        <slot />
      </div>
    </a-layout-content>
  </a-layout>
</template>

<style scoped>
.shell {
  min-height: 100vh;
  background: var(--nocco-bg, #fff);
}
.shell-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: auto;
  min-height: 64px;
  padding: 12px 32px;
  background: var(--nocco-surface, #f7f7f7);
  border-bottom: 1px solid var(--nocco-border, #e5e7eb);
  line-height: 1.3;
  flex-wrap: wrap;
}
.brand {
  display: flex;
  align-items: center;
  gap: 14px;
}
.brand-mark {
  display: flex;
  align-items: center;
  padding: 9px 12px;
  border-radius: 10px;
  background: #000;
  color: #e21b1b;
}
.brand-logo {
  display: block;
  height: 22px;
  width: auto;
}
.brand-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--nocco-text, #171717);
}
.brand-sub {
  font-size: 12px;
  color: var(--nocco-text-secondary, #4b5563);
}
.header-right {
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.nav {
  border-bottom: none;
  background: transparent;
  min-width: 320px;
  justify-content: flex-end;
}
.account {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-left: 18px;
  border-left: 1px solid var(--nocco-border, #e5e7eb);
}
.account-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}
.account-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--nocco-text, #171717);
}
.account-role {
  font-size: 11px;
  color: var(--nocco-text-secondary, #4b5563);
}
.shell-content {
  background: var(--nocco-bg, #fff);
}
.page {
  max-width: 1280px;
  margin: 0 auto;
  padding: 28px 32px 64px;
}
@media (max-width: 720px) {
  .shell-header {
    padding: 12px 16px;
  }
  .page {
    padding: 20px 16px 48px;
  }
}
</style>
