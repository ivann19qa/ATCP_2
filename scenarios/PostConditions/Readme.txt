
Если умышленно менялся баланс на адресе при выводе и сценарий упал, адреса фиксируются во временный файл.
Файл: scenarios/PostConditions/balance_override_addresses.jsonl
Каждая строка — JSON с полями AddressId, Currency, Merchant, Address.

После выполнения всех сценариев запускается сценарий:
scenarios/PostConditions/BlockchainSyncBalanceOverrideAddresses.yaml
Он читает файл, синхронизирует адреса (SyncBy=1), и если всё прошло успешно —
переименовывает файл, добавляя префикс complete_.
