// tests/common/allureUtils.js
import { allure } from 'allure-mocha/runtime.js';

/**
 * Логирует запрос и ответ в Allure
 * @param {string} title - название действия (например, "Создание GasStation")
 * @param {object} requestData - тело и метаданные запроса
 * @param {object} responseData - объект ответа (результат axios и т.п.)
 */
export async function logRequestResponse(title, requestData, responseData) {
    await allure.step(title, async () => {
        if (requestData) {
            allure.attachment('Request', JSON.stringify(requestData, null, 2), 'application/json');
        }

        if (responseData) {
            // Если это axios-ответ
            if (responseData?.config && responseData?.data) {
                allure.attachment(
                    'Response',
                    JSON.stringify({
                        status: responseData.status,
                        statusText: responseData.statusText,
                        headers: responseData.headers,
                        data: responseData.data
                    }, null, 2),
                    'application/json'
                );
            } else {
                allure.attachment('Response', JSON.stringify(responseData, null, 2), 'application/json');
            }
        }
    });
}
