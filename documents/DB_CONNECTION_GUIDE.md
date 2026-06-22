# Подключение к MariaDB через SSH и проверка записей из сценариев

Ниже шаги и готовые вставки для подключения к MariaDB через SSH-туннель, чтобы
делать SQL-проверки прямо в YAML-сценариях (runner `controllers:run:catalog`).

## 1) Конвертация SSH-ключа .ppk -> OpenSSH/PEM
`ssh2` не умеет читать PuTTY `.ppk`, нужен OpenSSH/PEM.

GUI (PuTTYgen):
1. `Load` -> выбрать `.ppk`
2. `Conversions` -> `Export OpenSSH key`
3. Сохранить, например: `D:\Soft\acc_to_BD\USER.pem`

CLI:
```bash
puttygen.exe D:\Soft\acc_to_BD\USER.ppk -O private-openssh -o D:\Soft\acc_to_BD\USER.pem
```

Если у ключа есть passphrase, используйте `DB_SSH_passphrase` в `env.db.txt`.

## 2) Создать env.db.txt в корне проекта
Файл уже добавлен в `.gitignore`. Пример (значения берём из `env.txt`):
```txt
DB_SSH_host=<YOUR_SERVER_IP>
DB_SSH_port=22
DB_SSH_user=root
DB_SSH_user_SecretKey=D:\Soft\acc_to_BD\USER.pem
DB_SSH_passphrase=

DB_server=127.0.0.1
DB_port=3306
DB_name=wallet
DB_user=USER
DB_user_pasword=<ваш_пароль_из_env.txt>
```

Если нужно использовать другой файл, можно задать переменную окружения:
`AUTO_DB_ENV_FILE=D:\path\to\env.db.txt`

## 3) Установить зависимости
```bash
npm install mysql2 ssh2
```

## 4) Пример шага проверки в YAML-сценарии
```yaml
Db_CheckWithdrawal:
  title: Проверяем запись в БД
  type: endpoint
  use: ScenarioHelperController.dbQuery
  saveAs: Db_CheckWithdrawal
  requireMatch: true
  request:
    body:
      sql: "SELECT Id, Status, Amount FROM withdrawals WHERE Id = ?"
      params:
        - "{{ Withdrawal_Prepare[activeIndex]?.WithdrawalId }}"
      match:
        Id: "{{ Withdrawal_Prepare[activeIndex]?.WithdrawalId }}"
```

## 4.1) Готовый сценарий FilesDbCheck
Файл: `scenarios/FilesDbCheck.yaml`
- загружает файл через `Files/Upload`
- берет строку из `wallet.files` по Id
- вызывает `Files/List` по Id
- сравнивает пересекающиеся поля (по именам, без учета регистра)

Сценарий уже добавлен в `scenarios/catalog.yaml` с `true`.

Опции `dbQuery`:
- `match` — критерии совпадения (как в `ScenarioHelperController.paginatedList`)
- `single: true` — вернуть `Single` (первую строку)
- `limit` — ограничить количество строк
- `useSsh: false` — отключить SSH (если туннель уже поднят вручную)
- `debug: true` — вернуть `Columns` и `Params`

## 5) Запуск сценария
```bash
npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml
```

## 6) Типовые ошибки
- `SSH key is in PuTTY .ppk format` -> ключ не конвертирован в OpenSSH/PEM.
- `Missing SSH config values` -> не заполнены SSH-поля в `env.db.txt`.
- `ECONNREFUSED` -> неверные `DB_server/DB_port` или доступ к MariaDB закрыт.
