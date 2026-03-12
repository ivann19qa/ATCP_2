# Руководство по автотестам через контроллеры

Этот документ описывает как писать и запускать автотесты, которые вызывают API через контроллеры, без прямых HTTP-эндпоинтов.

## 1. Общая архитектура

```text
scenarios/*.yaml              ← сценарии тестов
runner/
  ├─ controllerLoader.js      ← загрузка контроллеров
  ├─ endpointRegistry.js      ← реестр endpoint-ов
  ├─ runControllerScenarioOnly.js   ← запуск сценариев
controllers/*.js              ← контроллеры API
artifacts/                    ← результаты прогонов
```

## 2. Список доступных контроллеров

В проекте автоматически загружаются следующие контроллеры:

- ActivityEventController
- AddressController
- AdminController
- AmlController
- AuthController
- BillingController
- BlockchainController
- BlockchainSyncController
- CurrencyController
- ExchangerController
- FilesController
- GasStationController
- MerchantController
- MobileAddressController
- MobileGroupController
- MobileMerchantController
- MobileNotificationController
- MobileReportController
- MobileRoleController
- MobileUserController
- PaymentProjectController
- PermissionController
- PortfolioController
- RegistrationController
- RoleController
- RolePermissionController
- SettingsController
- TransactionController
- UpdateController
- WalletBackupController
- WithdrawalController

## 3. Формат сценария (YAML)

Минимальный корректный сценарий:

```yaml
scenario: example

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

Ключевые поля:

| Поле | Обязательно | Описание |
| --- | --- | --- |
| scenario | да | имя сценария |
| steps | да | набор шагов |
| execution_order | да | порядок выполнения |
| type | да | всегда `endpoint` |
| use | да | `Controller.method` |

## 4. sessionToken и авторизация

### Как получается токен

При запуске сценария раннер:

1. Вызывает `authenticate()`
2. Получает `sessionToken`
3. Использует один и тот же токен для всех шагов

```js
const preAuth = await authenticate({ forceRefresh: false });
const sessionToken = preAuth.sessionToken;
```

### Как подставляется токен

Во всех шагах:

`Token: "{{sessionToken}}"`

Для вызова необходимого эндпоинта используем конструкцию `use: AddressController.getAddresses` где мы обращаемся к контролеру AddressController в котором есть эндпоинт `getAddresses`. Данные контролеров и энпоинтов можно получить из Swagger.

## 5. Зависимости шагов (dependencies)

`dependencies` описывает логическую зависимость, но не порядок выполнения.

Правильно:

```yaml
dependencies: [getAddresses]
```

Но выполняется шаг только если он есть в `execution_order`.

## 6. Передача данных между шагами

Для использования данных из предыдущего шага данные предварительно нужно сохранить, использовав для этого `saveAs` и указать имя переменной для сохранения.

```yaml
getAddresses:
  saveAs: addressList
```

После этого доступно:

`{{addressList.Addresses[0].Address}}`

Пример (AML):

```yaml
aml_check_eth:
  use: AmlController.check
  request:
    body:
      Token: "{{sessionToken}}"
      PinCode: "${env:PINCODE}"
      AddressBlockchainPairs:
        - Address: "{{addressList.Addresses[1].Address}}"
          Blockchain: "ETH"
```

Если сохраняем список то для следующих шагов используем как индекс с этого списка.

## 7. Пример сценария

```yaml
scenario: aml-check

steps:
  getAddresses:
    type: endpoint
    use: AddressController.getAddresses
    saveAs: addressList
    request:
      body:
        Token: "{{sessionToken}}"
        Page: 1
        Count: 50

  aml_check_eth:
    type: endpoint
    use: AmlController.check
    request:
      body:
        Token: "{{sessionToken}}"
        PinCode: "${env:PINCODE}"
        AddressBlockchainPairs:
          - Address: "{{addressList.Addresses[1].Address}}"
            Blockchain: "ETH"
    dependencies: [getAddresses]

execution_order:
  - getAddresses
  - aml_check_eth
```

В первом шаге `getAddresses` мы получаем список всех адресов. В последующих шагах мы используем данные из первого шага и проверяем уже их.

## 8. Пример сценария: GetGasStationsByCurrency

Цель: написать сценарий для выполнения атомарного теста для получения газовых станций по валюте TRX с id = 2.

Создаем новый сценарий в папке со сценариями `GasStation.yaml` и записываем сам сценарий:

```yaml
scenario: GetGasStationsByCurrency
steps:
  GetGasStationsByCurrency:
    title: Get all settings
    type: endpoint
    use: GasStationController.getGasStationsByCurrency
    request:
      body:
        Token: "{{sessionToken}}"
        CurrencyId: 2

execution_order:
  - GetGasStationsByCurrency
```

Где:

- `scenario` - название сценария
- `steps` - список шагов
- `GetGasStationsByCurrency` - первый шаг для получения газовых станций
- `title` - наименование шага
- `type` - тип шага `endpoint`
- `use` - используемый эндпоинт контролера `GasStationController.getGasStationsByCurrency`
- `request` - перечень параметров
- `body` - параметры для тела запроса
- `Token: "{{sessionToken}}"` - токен берется из уже полученного токена сессии при запуске раннера
- `CurrencyId` - id валюты для которой мы выполняем запрос
- `execution_order` - шаги которые мы хотим осуществить для данного сценария

В сценарий каталога помещаем ссылку на сценарий `GasStation.yaml |` и указываем, что сценарий будет выполняться.

После сохранения сценариев выполняем их командой:

`npm run controllers:run:catalog -- --catalog scenarios/catalog1.yaml`
