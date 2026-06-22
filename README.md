# ATCP\_2 — API Test Automation v1.1.0

Фреймворк автоматизированного тестирования REST API платформы **BHFront** (криптовалютный процессинг). Сценарии описываются декларативно в YAML-файлах, каждый шаг исполняется через типизированный контроллер на базе Axios. Результаты выводятся в Allure-отчёт, HTML-репорт и/или Telegram.

---

## Содержание

1. [Требования](#требования)
2. [Установка](#установка)
3. [Конфигурация](#конфигурация)
   - [env.txt](#envtxt)
   - [settings.json](#settingsjson)
4. [Структура проекта](#структура-проекта)
5. [Запуск](#запуск)
   - [Каталог сценариев](#каталог-сценариев)
   - [Один сценарий](#один-сценарий)
   - [Негативные тесты](#негативные-тесты)
   - [Public API](#public-api)
6. [Формат сценария](#формат-сценария)
7. [Мультипользовательский режим](#мультипользовательский-режим)
8. [Контроллеры](#контроллеры)
9. [Отчёты](#отчёты)
10. [Дополнительные инструменты](#дополнительные-инструменты)
11. [Добавление нового сценария](#добавление-нового-сценария)

---

## Требования

| Компонент | Версия |
|-----------|--------|
| Node.js   | ≥ 18 (ES Modules) |
| npm       | ≥ 9 |
| Allure CLI | ≥ 2.27 (для HTML-отчётов) |

Ключевые файлы (`.key`) должны находиться в доступном месте на машине, путь указывается в `env.txt`.

---

## Установка

```bash
git clone <repo-url> ATCP_2
cd ATCP_2
npm install
```

---

## Конфигурация

### env.txt

Главный файл переменных окружения в корне проекта. **Не коммитится** — должен быть создан вручную по шаблону:

```ini
# Адрес BHFront API
AUTH_SERVER=https://10.20.5.135:8646

# ── Основной пользователь (root) ──────────────────────────────────────
LOGIN_EMAIL=your_email@example.com
KEY_PATH=C:/path/to/keys/BitHide_your_email.key
PINCODE=1234

# ── Дополнительные пользователи (опционально) ─────────────────────────
USER_USER1_LOGIN_EMAIL=reviewer@example.com
USER_USER1_KEY_PATH=C:/path/to/keys/BitHide_reviewer.key
USER_USER1_PINCODE=1234

USER_USER2_LOGIN_EMAIL=auditor@example.com
USER_USER2_KEY_PATH=C:/path/to/keys/BitHide_auditor.key
USER_USER2_PINCODE=1234

# ── Public API ────────────────────────────────────────────────────────
PUBLIC_API_SERVER=https://10.20.5.135:8645
PUBLIC_API_API_KEY=<api-key>
PUBLIC_API_TEST_ADDRESS=<tron-address>

# ── Уведомления ───────────────────────────────────────────────────────
TELEGRAM_BOT_TOKEN=<bot-token>
TELEGRAM_CHAT_ID=<chat-id>

# Отключить проверку SSL-сертификата (true/false)
USE_SSL=false
```

| Переменная | Назначение |
|---|---|
| `AUTH_SERVER` | Базовый URL BHFront API |
| `LOGIN_EMAIL` | Email основного аккаунта |
| `KEY_PATH` | Путь к `.key`-файлу авторизации |
| `PINCODE` | PIN-код (обычно 4 цифры) |
| `USER_USERn_*` | Учётные данные для дополнительных пользователей |
| `TELEGRAM_BOT_TOKEN` | Токен бота для уведомлений о завершении каталога |
| `TELEGRAM_CHAT_ID` | ID чата/группы Telegram |
| `USE_SSL` | `false` — отключить проверку TLS-сертификата |

### settings.json

Управляет поведением фреймворка:

```jsonc
{
  "catalog": {
    "runMode": "sequential",   // "sequential" | "parallel"
    "parallel": {
      "maxWorkers": 2          // число параллельных процессов
    }
  },
  "cleanup": {
    "enabled": true,           // чистить артефакты перед запуском
    "scope": "all",
    "includeAllure": true,     // удалять allure-results
    "includeLogs": true,       // удалять logs/
    "includeReportsHtml": false
  },
  "scenario": {
    "timeouts": {
      "defaultStepMs": 60000   // таймаут одного шага, мс
    }
  }
}
```

---

## Структура проекта

```
ATCP_2/
├── Controllers/            # Типизированные обёртки над API-эндпоинтами
│   ├── BaseController.js   # Базовый класс: executeRequest, postForm, заголовки
│   ├── MerchantController.js
│   ├── AddressController.js
│   ├── WithdrawalController.js
│   ├── ScenarioHelperController.js  # Утилиты: paginatedList, echo
│   └── ...                 # ~50 контроллеров
│
├── scenarios/              # YAML-сценарии
│   ├── catalog.yaml        # Главный каталог (~58 сценариев)
│   ├── MerchantLifecycle.yaml
│   ├── AddressLifecycle.yaml
│   ├── GasStationLifecycle.yaml
│   ├── withdrawals/        # Сценарии вывода средств
│   ├── Exchange/           # Сценарии обмена
│   ├── publicApi/          # Сценарии Public API
│   ├── negative/           # Негативные тесты
│   ├── Combos/             # Комбинированные сценарии
│   └── PostConditions/     # Пост-условия
│
├── runner/
│   ├── runControllerCatalog.js      # Запуск каталога (оркестратор)
│   ├── runControllerScenarioOnly.js # Запуск одного сценария
│   ├── login.js                     # Аутентификация для runner'а
│   ├── allureWriter.js              # Запись Allure-шагов
│   ├── htmlReporter.js              # HTML-репорты
│   └── logger.js
│
├── lib/common/             # Общие модули (env, auth, http-клиент, swagger)
├── tests/common/           # Вспомогательные утилиты тестов
│
├── tools/                  # CLI-утилиты
│   ├── cleanup.js          # Ручная очистка артефактов
│   ├── gui/server.js       # Web-интерфейс для запуска тестов
│   └── updateVersion.js
│
├── env.txt                 # Переменные окружения (не в git)
├── settings.json           # Конфигурация фреймворка
└── package.json
```

---

## Запуск

### Каталог сценариев

Запускает все сценарии из `scenarios/catalog.yaml` последовательно:

```bash
npm run controllers:run:catalog
```

С указанием каталога явно:

```bash
node runner/runControllerCatalog.js --catalog scenarios/catalog.yaml
```

С параллельным режимом (настраивается в `settings.json → catalog.runMode: "parallel"`):

```bash
node runner/runControllerCatalog.js --catalog scenarios/catalog.yaml
```

После завершения в Telegram отправляется сводка с результатами.

### Один сценарий

```bash
npm run controllers:run -- scenarios/MerchantLifecycle.yaml
# или
node runner/runControllerScenarioOnly.js --file scenarios/MerchantLifecycle.yaml
```

С принудительным пользователем:

```bash
node runner/runControllerScenarioOnly.js --file scenarios/AdminEndpoints_User1.yaml --user user1
```

### Негативные тесты

```bash
npm run controllers:run:catalog:negative
# или
node runner/runControllerCatalog.js --catalog scenarios/negative/catalog.yaml
```

### Public API

```bash
node runner/runControllerCatalog.js --catalog scenarios/publicApi/catalog.yaml
```

### Allure-отчёт

```bash
npm run report:generate   # сгенерировать отчёт
npm run report:open       # открыть в браузере
npm run report:serve      # стриминг (живое обновление)
```

---

## Формат сценария

Каждый сценарий — YAML-файл со следующей структурой:

```yaml
scenario: Название сценария
UserType: user1        # опционально; root — по умолчанию

variables:             # переменные, доступные между шагами
  merchantId: null
  merchantName: null

steps:
  StepName:
    title: Человекочитаемое название шага
    type: endpoint                        # тип: endpoint | helper
    use: MerchantController.create        # Контроллер.метод
    saveAs: StepName                      # сохранить ответ в переменную
    continueOnError: false                # не останавливать при ошибке

    request:
      body:
        Token: "{{sessionToken}}"         # переменная сессии
        PinCode: "${env:PINCODE}"         # переменная из env.txt
        Name: "{{ merchantName = merchantName || ('Auto_' + Date.now()) }}"

    dependencies: [PreviousStep]          # шаги-предусловия

    expect:                               # опциональная проверка
      matched: true

execution_order:       # явный порядок выполнения
  - StepName
  - NextStepName
```

### Шаблонизация значений

| Синтаксис | Описание |
|---|---|
| `{{sessionToken}}` | Токен сессии текущего пользователя |
| `${env:PINCODE}` | Значение переменной из `env.txt` |
| `{{ JS-выражение }}` | Произвольный JavaScript |

Выражения имеют доступ к:
- Всем переменным сценария (`merchantId`, `merchantName`, …)
- Ответам предыдущих шагов (`StepName?.Field?.SubField`)
- Функции `ensure(value, 'Сообщение')` — выброс ошибки при falsy-значении

### Специальные шаги (ScenarioHelperController)

**paginatedList** — постраничный поиск с ожиданием появления записи:

```yaml
use: ScenarioHelperController.paginatedList
request:
  body:
    controller: "MerchantController"
    method: "list"
    listPath: "Merchants"
    baseBody:
      Token: "{{sessionToken}}"
    match:
      Id: "{{ merchantId }}"
    startPage: 1
    pageSize: 50
    maxPages: 20
    stopWhenFound: true
expect:
  matched: true
```

**echo** — возврат вычисленного значения (для проверок без HTTP-вызова):

```yaml
use: ScenarioHelperController.echo
request:
  body:
    count: "{{ someArray.length }}"
```

---

## Мультипользовательский режим

Фреймворк поддерживает одновременную работу под несколькими учётными записями. Каждый пользователь хранит сессию и артефакты в изолированном подкаталоге.

**Задание пользователя:**

1. В YAML-сценарии: `UserType: user1`
2. В аргументе CLI: `--user user1`
3. В переменной окружения: `AUTO_USER_TYPE=user1`

**Приоритет:** `UserType` в YAML > `--user` CLI > `AUTO_USER_TYPE`.

**Добавление нового пользователя** — добавить строки в `env.txt`:

```ini
USER_USER3_LOGIN_EMAIL=new_user@example.com
USER_USER3_KEY_PATH=C:/path/to/BitHide_new_user.key
USER_USER3_PINCODE=4321
```

Артефакты пользователей сохраняются в:
```
artifacts/auth/<user-key>/session.json
artifacts/auth/<user-key>/auth_token.txt
```

---

## Контроллеры

Все контроллеры расположены в `Controllers/` и наследуют `BaseController`. Каждый метод контроллера инкапсулирует один эндпоинт API.

| Контроллер | Покрываемая область |
|---|---|
| `MerchantController` | CRUD мерчантов, архив, избранное, баланс |
| `AddressController` | Адреса, активация, AML |
| `WithdrawalController` | Ручные и автоматические выводы |
| `GasStationController` | Газовые станции |
| `ExchangerController` | Обменник |
| `PaymentProjectController` | Payment Page проекты |
| `AmlController` | AML-проверки адресов |
| `TransactionController` | Транзакции |
| `ReportController` | Экспортные отчёты |
| `AuthController` | Авторизация |
| `AdminController` | Администрирование пользователей |
| `RoleController` / `RolePermissionController` | Роли и права |
| `BillingController` | Биллинг |
| `BlockchainController` / `BlockchainSyncController` | Блокчейн |
| `CurrencyController` | Справочник валют |
| `FilesController` | Загрузка файлов |
| `LicenseController` | Лицензии |
| `PortfolioController` | Портфолио |
| `Public*Controller` | Public API (внешний API) |
| `ScenarioHelperController` | Утилиты: paginatedList, echo |

---

## Отчёты

### Allure

Результаты накапливаются в `allure-results/`. После прогона:

```bash
npm run report:generate   # → allure-report/
npm run report:open
```

### HTML-репорты

Генерируются автоматически после каждого сценария в `reports/<scenario>_<date>.html`. Содержат детали запросов/ответов, статус каждого шага и ссылки на артефакты.

### Telegram

По завершении каталога бот отправляет сводку:
- Всего / пройдено / упало
- Список упавших сценариев
- Общее время выполнения

Настройка: `TELEGRAM_BOT_TOKEN` и `TELEGRAM_CHAT_ID` в `env.txt`.

---

## Дополнительные инструменты

### GUI (веб-интерфейс)

```bash
npm run gui
```

Запускает локальный сервер, позволяющий выбирать и запускать сценарии через браузер.

### Ручная очистка артефактов

```bash
npm run maintenance:cleanup          # мягкая очистка
npm run maintenance:cleanup:force    # полная очистка
```

### Версионирование

```bash
npm run version:patch    # 1.1.0 → 1.1.1
npm run version:minor    # 1.1.0 → 1.2.0
npm run version:major    # 1.1.0 → 2.0.0
npm run version:current  # показать текущую версию
```

---

## Добавление нового сценария

1. Создать файл `scenarios/MyNewFeature.yaml` по шаблону выше.
2. Добавить строку в `scenarios/catalog.yaml`:
   ```
   scenarios/MyNewFeature.yaml | true
   ```
3. Проверить сценарий отдельно:
   ```bash
   node runner/runControllerScenarioOnly.js --file scenarios/MyNewFeature.yaml
   ```
4. Убедиться в наличии Allure-шагов и корректном HTML-репорте.

### Если нужен новый контроллер

1. Создать `Controllers/MyController.js`, унаследовав `BaseController`.
2. Объявить методы, вызывающие `this._executeRequest(...)` или `this.postForm(...)`.
3. Экспортировать экземпляр: `export default new MyController(...)`.
4. Использовать в сценарии: `use: MyController.methodName`.

---

## Структура аутентификации

Каждый запуск сценария проходит следующий путь:

```
POST /Auth/CreateAuthToken  (multipart: Email + File + PinCode)
        ↓
POST /Auth/Login            (JSON: { Token })
        ↓
GET  /Admin/Self            (проверка токена, получение имени)
        ↓
artifacts/auth/<user>/session.json  (кэш сессии)
```

Сессия кэшируется и повторно используется до перезапуска или очистки. При ответе 401 клиент автоматически обновляет токен.

---

## Часто задаваемые вопросы

**Q: Сценарии падают сразу с ошибкой ~400 мс, без артефактов.**  
A: Проверьте, установлены ли все зависимости: `npm install`. Причина — отсутствие `mysql2` или другого пакета.

**Q: Ошибка `Required property 'KeyType'` при создании мерчанта.**  
A: API ввёл обязательное поле. Добавьте `KeyType: 0` (Common) или `KeyType: 1` (Custom) в тело запроса Merchant_Create.

**Q: `Ответ CreateAuthToken не содержит токен авторизации`.**  
A: Проверьте, что ключевой файл существует и учётные данные в `env.txt` корректны для данного `UserType`.

**Q: Как запустить только один сценарий без каталога?**  
```bash
node runner/runControllerScenarioOnly.js --file scenarios/MerchantLifecycle.yaml
```

**Q: Как включить параллельный запуск?**  
A: В `settings.json` установите `catalog.runMode: "parallel"` и `catalog.parallel.maxWorkers: N`.
