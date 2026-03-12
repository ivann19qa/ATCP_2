# Многопользовательский запуск сценариев

## 1. Назначение

Поддерживается запуск сценариев от разных пользователей в одном каталоге. Сессии, отчеты и артефакты изолированы по пользователям, чтобы не конфликтовать между собой.

## 2. Формат `env.txt`

По умолчанию используется root-пользователь (как раньше):

```text
LOGIN_EMAIL=...
KEY_PATH=...
PINCODE=...
```

Дополнительные пользователи описываются через `USER_<ALIAS>_...`:

```text
USER_USER1_LOGIN_EMAIL=...
USER_USER1_KEY_PATH=...
USER_USER1_PINCODE=...

USER_USER2_LOGIN_EMAIL=...
USER_USER2_KEY_PATH=...
USER_USER2_PINCODE=...
```

Где `<ALIAS>` — это значение `UserType` из сценария или `--user`.

Поддерживается legacy-формат `1LOGIN_EMAIL`, `1KEY_PATH`, `1PINCODE` (если нужен для обратной совместимости).

## 3. Параметр `UserType` в сценарии

Если в сценарии указан `UserType`, он имеет приоритет над `--user`.

```yaml
scenario: Example
UserType: user1

steps:
  step1:
    type: endpoint
    use: AddressController.getAddresses
    request:
      body:
        Token: "{{sessionToken}}"

execution_order:
  - step1
```

Если `UserType` отсутствует, указан пустым или равен `root`, используется root-пользователь из `env.txt`.

## 4. Запуск

- Обычный запуск каталога (root по умолчанию):

`npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml`

- Запуск каталога от указанного пользователя (если сценарий не задает `UserType`):

`npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml --user user1`

В одном запуске допускаются сценарии с разными `UserType`.

## 5. Параллельный запуск

По умолчанию сценарии выполняются последовательно. Для параллельного запуска настройте `settings.json`:

```json
{
  "catalog": {
    "runMode": "parallel",
    "parallel": {
      "maxWorkers": 2
    }
  }
}
```

`runMode` может быть `sequential` или `parallel`.

## 6. Куда складываются результаты

Все пути изолированы по пользователям. Для отчетов используется email из `env.txt`, чтобы папка совпадала с `USER_*`.

- Сессии и токены: `artifacts/auth/<userKey>/...`
- Артефакты сценариев: `artifacts/users/<userKey>/...`
- Allure результаты: `allure-results/` (общий каталог, пользователь есть в label `user`)
- HTML-отчеты: `reports/<login_email>/...`
- Внутренние stats-файлы сценариев: `reports/<login_email>/statistics_runs/...`
- Сводная статистика каталога: `reports/statistic_scenarios_<date>.html`
