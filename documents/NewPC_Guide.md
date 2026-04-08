# Инструкция для нового ПК: установка и запуск AutoTestsBH (Windows)

## 0) Краткий список того, что понадобится
1. Доступ к репозиторию и URL проекта.
2. Git (чтобы скачать проект).
3. Node.js LTS и npm (чтобы запускать команды `npm ...`).
4. Java (JRE 8+ / 11 / 17) для Allure‑отчётов (если нужны).
5. Доступы к тестовой среде: `AUTH_SERVER`, email, PIN, файл ключа `.key`.
6. (Опционально) Доступы к MariaDB и SSH‑ключ в формате OpenSSH/PEM для SQL‑проверок.
7. (Опционально) Windows App Installer (winget) для автоустановки через `install.ps1`.

## 1) Установить Git (если ещё не установлен)
1. Открой браузер и перейди на официальный сайт Git для Windows: `https://git-scm.com`.
2. Скачай установщик и запусти его.
3. В установщике можно оставлять настройки по умолчанию.
4. Открой PowerShell и проверь, что Git доступен:
```powershell
# Команда должна показать версию Git.
git --version
```
Если команда не найдена — закрой все терминалы, открой снова и повтори проверку.

## 2) Установить Node.js и npm
1. Открой браузер и перейди на официальный сайт Node.js: `https://nodejs.org`.
2. Скачай установщик версии LTS и запусти его.
3. В установщике оставь настройки по умолчанию.
4. Закрой терминал и открой PowerShell заново.
5. Проверь, что Node.js и npm установлены:
```powershell
# Команды должны показать версии.
node -v
npm -v
```
Если команды не найдены — перезапусти ПК или переустанови Node.js.

## 2.1) Установить Java (для Allure‑отчётов)
Allure‑отчёты (`npm run report:*` / `npm run allure:*`) требуют установленную Java.

1. Перейди на официальный сайт Eclipse Temurin: `https://adoptium.net`.
2. Установи JRE 17 (подойдёт также JRE 11/8+).
3. Проверь, что Java доступна:
```powershell
java -version
```
Если команда не найдена — перезапусти PowerShell.

## 3) Получить доступ к репозиторию
1. Попроси у руководителя:
   - логин для репозитория;
   - способ доступа (SSH‑ключ);
   - URL репозитория.
2. Для этого проекта используется URL:
```
ssh://username@tmxpub.boxhub.top:22000/var/repo/AutoTestsBH
```
Замени `username` на свой логин.


## 4) Скопировать проект на новый ПК
Можно использовать GUI‑клиент (Fork) или обычные команды Git.

### Вариант A: через Fork (GUI)
1. Установи Fork с официального сайта: `https://git-fork.com`.
2. Открой Fork и выбери **Clone**.
3. Вставь URL репозитория, выбери папку для проекта и нажми **Clone**.
4. Дождись окончания загрузки.

### Вариант B: через PowerShell и Git
1. Открой PowerShell.
2. Создай папку под проекты и перейди в неё:
```powershell
# Пример папки для проектов (можно выбрать другую).
mkdir D:\work\DataTest\auto\-=AT=-\BH_AT
cd D:\work\DataTest\auto\-=AT=-\BH_AT
```
3. Склонируй репозиторий:
```powershell
# Заменяй username на свой логин.
git clone ssh://username@tmxpub.boxhub.top:22000/var/repo/AutoTestsBH AutoTestsBH
```
4. Перейди в папку проекта:
```powershell
cd D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH
```

### Вариант C: если дали архив
1. Скачай архив проекта.
2. Распакуй его в папку, например:
```
D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH
```

## 4.1) Быстрая установка через install.ps1 (рекомендуется)
Скрипт ставит Git, Node.js LTS, Java (для Allure) и npm‑зависимости проекта.

```powershell
# Запуск из корня проекта.
cd D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Можно запускать через bat‑обёртку:
```bat
install.bat
```

Если `winget` недоступен, установи Git/Node.js/Java вручную и запусти:
```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1 -SkipWinget
```

Если Allure‑отчёты не нужны, можно добавить `-SkipJava`.

После установки через `winget` открой PowerShell заново, чтобы обновился PATH.

## 5) Установить зависимости проекта
1. Открой PowerShell.
2. Перейди в корень проекта (там лежит `package.json`):
```powershell
# Укажи свой путь, если он другой.
cd D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH
```
3. Установи зависимости:
```powershell
# Первая установка может занять несколько минут.
npm install
```
Если ошибок нет — установка завершена.

### 5.1) Что устанавливает npm install (по package.json)
Зависимости:
- `axios` — HTTP‑клиент для запросов к API.
- `dotenv` — загрузка переменных из `env.txt`.
- `form-data` — мультипарт‑запросы (файлы).
- `mysql2` — SQL‑проверки (MariaDB/MySQL).
- `ssh2` — SSH‑туннели для БД.
- `yaml` — разбор YAML‑сценариев.

Dev‑зависимости:
- `mocha` — тест‑раннер.
- `allure-mocha` и `allure-commandline` — генерация Allure‑отчётов (нужна Java).
- `rimraf` — очистка каталогов отчётов.

## 6) Настроить `env.txt` (обязательный шаг)
`env.txt` лежит в корне проекта и читается автоматически.

### 6.1) Открыть файл
В PowerShell:
```powershell
# Откроется Блокнот с файлом env.txt.
notepad D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH\env.txt
```

### 6.2) Заполнить значения
Минимальный набор переменных:
```text
# Адрес сервера авторизации (выдаётся руководителем).
AUTH_SERVER=...

# root пользователь (по умолчанию).
LOGIN_EMAIL=...
KEY_PATH=...   # полный путь к .key файлу
PINCODE=...

# Дополнительные пользователи (если нужны).
USER_USER1_LOGIN_EMAIL=...
USER_USER1_KEY_PATH=...
USER_USER1_PINCODE=...

# Прочие параметры среды (если используются).
USE_SSL=false
```
Подсказки:
- `KEY_PATH` должен указывать на существующий `.key`‑файл.
- В путях можно использовать `/` вместо `\`, так проще.
- Если не хочешь прописывать путь, положи `.key` в корень проекта — код умеет искать его там.

### 6.3) Сохранить файл
Нажми **Ctrl+S** и закрой Блокнот.

## 7) Выбор другого файла окружения (если нужен)
По умолчанию берётся `env.txt`.  
Если нужно использовать другой файл (например `env_stage201.txt`), есть два способа:

### Вариант A: через переменную окружения
```powershell
# Действует только в текущем окне PowerShell.
$env:AUTO_ENV_FILE="D:\path\to\env_stage201.txt"
```

### Вариант B: через флаг запуска
```powershell
npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml --env-file D:\path\to\env_stage201.txt
```

## 8) (Опционально) Настроить БД для SQL‑проверок
Если сценарии используют SQL‑проверки, нужен файл `env.db.txt`.

### 8.1) Где инструкция
Полная инструкция уже есть в файле:
```
documents/DB_CONNECTION_GUIDE.md
```

### 8.2) Быстрый порядок действий
1. Создай/заполни `env.db.txt` в корне проекта.
2. Укажи параметры БД и SSH:
```text
# Пример структуры (значения выдаёт руководитель).
DB_SSH_host=...
DB_SSH_port=22
DB_SSH_user=...
DB_SSH_user_SecretKey=...  # путь к PEM-ключу

DB_server=127.0.0.1
DB_port=3306
DB_name=...
DB_user=...
DB_user_pasword=...
```
3. Если ключ в формате `.ppk`, конвертируй его в OpenSSH/PEM (есть шаги в `documents/DB_CONNECTION_GUIDE.md`).
4. Если файл БД не стандартный — укажи:
```powershell
$env:AUTO_DB_ENV_FILE="D:\path\to\env.db.txt"
```

## 9) Выбрать сценарии для запуска
Список сценариев хранится в `scenarios/catalog.yaml`.

1. Открой файл:
```powershell
notepad D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH\scenarios\catalog.yaml
```
2. Строки вида `... | true` будут запускаться, `... | false` — нет.
3. Включи нужные сценарии, поставив `true`.

Пример:
```text
scenarios/MerchantList.yaml | true
scenarios/SettingsSmoke.yaml | false
```

## 10) Запустить автотесты
Запуск каталога сценариев:
```powershell
# Запускает все сценарии, у которых в catalog.yaml стоит true.
npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml
```

Запуск одного сценария:
```powershell
# Подставь имя файла нужного сценария.
npm run controllers:run -- --file scenarios/<Имя_сценария>.yaml
```

Запуск от конкретного пользователя:
```powershell
# user1 соответствует USER_USER1_* из env.txt.
npm run controllers:run:catalog -- --catalog scenarios/catalog.yaml --user user1
```
Про формат пользователей см. `documents/MultiUserRunGuide.md`.

## 11) Где смотреть результаты
1. HTML‑отчёты: `reports/<login_email>/...`
2. Allure‑отчёты:
```powershell
# Генерация HTML-отчёта Allure.
npm run report:generate

# Открыть готовый отчёт.
npm run report:open

# Или поднять локальный сервер отчёта.
npm run report:serve
```
Если команды Allure не запускаются, проверь `java -version` и что Java есть в PATH.
3. Логи: `logs/`.
4. Артефакты сценариев и сессий: `artifacts/`.

## 12) GUI (по желанию)
Варианты запуска:
```powershell
# Запуск через bat-файл (откроется браузер).
start_gui.bat
```
```powershell
# Или запуск напрямую.
npm run gui
```
Откроется `http://localhost:3030`.  
Если нужен другой порт:
```powershell
$env:GUI_PORT=3031
```

## 13) Параллельный запуск (если нужен)
1. Открой `settings.json`:
```powershell
notepad D:\work\DataTest\auto\-=AT=-\BH_AT\AutoTestsBH\settings.json
```
2. Измени настройки:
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
3. Сохрани файл и запусти каталог снова.

## 14) Самопроверка
1. `git --version` показывает версию.
2. `node -v` и `npm -v` показывают версии.
3. `npm install` отработал без ошибок.
4. После запуска сценария появился файл отчёта в `reports/`.

Если планируешь писать новые сценарии — см. `documents/Readme.md` и `ScenarioCreationGuide.md`.
