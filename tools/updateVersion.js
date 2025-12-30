import fs from 'fs';
import path from 'path';

// Определяем пути к файлам в корне проекта
const ROOT_DIR = process.cwd();
const VERSION_FILE = path.resolve(ROOT_DIR, 'VERSION.txt');
const PACKAGE_FILE = path.resolve(ROOT_DIR, 'package.json');

// Читаем текущую версию
function getVersion() {
    if (!fs.existsSync(VERSION_FILE)) {
        console.error(`Ошибка: Файл версии не найден по пути: ${VERSION_FILE}`);
        // Выход с ошибкой, если файл не существует
        process.exit(1);
    }
    const version = fs.readFileSync(VERSION_FILE, 'utf8').trim();
    if (!/^\d+\.\d+\.\d+$/.test(version)) {
        console.error(`Ошибка: Неверный формат версии в файле ${VERSION_FILE}. Требуется X.Y.Z.`);
        process.exit(1);
    }
    return version;
}

// Обновляем версию
function bumpVersion(currentVersion, type) {
    let [major, minor, patch] = currentVersion.split('.').map(Number);

    if (type === 'major') {
        major += 1;
        minor = 0;
        patch = 0;
    } else if (type === 'minor') {
        minor += 1;
        patch = 0;
    } else if (type === 'patch') {
        patch += 1;
    } else {
        // Эта ошибка, по идее, не должна произойти, если проверяется 'type'
        throw new Error(`Неизвестный тип обновления: ${type}.`);
    }

    return `${major}.${minor}.${patch}`;
}

// Записываем новую версию в VERSION.txt и package.json
function writeVersion(newVersion) {
    // 1. Обновляем VERSION.txt
    fs.writeFileSync(VERSION_FILE, newVersion + '\n', 'utf8');
    
    // 2. Обновляем package.json
    const pkg = JSON.parse(fs.readFileSync(PACKAGE_FILE, 'utf8'));
    
    // Предоставляем полный текст изменения для package.json
    console.log(`\n📄 Изменение в package.json:`);
    console.log(`- "version": "${pkg.version}",`);
    console.log(`+ "version": "${newVersion}",`);
    
    pkg.version = newVersion;
    // Используем пробелы для форматирования JSON (стандартное форматирование npm)
    fs.writeFileSync(PACKAGE_FILE, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
}

async function main() {
    // Получаем тип обновления из аргументов командной строки
    const type = process.argv[2];

    if (!['major', 'minor', 'patch'].includes(type)) {
        console.error("Использование: node tools/bumpVersion.js [major|minor|patch]");
        console.error("Пример: npm run version:minor");
        process.exit(1);
    }
    
    try {
        const currentVersion = getVersion();

        const newVersion = bumpVersion(currentVersion, type);
        writeVersion(newVersion);

        console.log(`\n✅ Версия успешно обновлена!`);
        console.log(`Старая версия: ${currentVersion}`);
        console.log(`Новая версия: ${newVersion}`);
        console.log('Файлы package.json и VERSION.txt синхронизированы.');

    } catch (error) {
        console.error(`\n❌ Произошла ошибка при обновлении версии: ${error.message}`);
        process.exit(1);
    }
}

main();