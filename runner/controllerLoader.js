// --- controllerLoader.js ---

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadEnv, resolveFromRepo } from '../lib/common/env.js';
import { registerEndpoint, getRegistrySize } from './endpointRegistry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);
const CONTROLLERS_PATH = resolveFromRepo('controllers');

let isControllerLoaded = false;
let counter = 0; // ← порядковый номер энд-поинта

function extractEndpointCallInfo(methodSource, fallbackAction) {
  const source = String(methodSource || '');
  // ???????????: meta.path ?????? ????????? ?? ???????? action ?? ???????????, ? ?? ?? ??? JS-??????.
  const match = source.match(/(?:this|super)\.(postForm|post|get)\(\s*['"`]([^'"`]+)['"`]/);
  if (!match) {
    return { httpMethod: 'POST', action: fallbackAction };
  }

  const [, callType, action] = match;
  return {
    httpMethod: callType === 'get' ? 'GET' : 'POST',
    action: action || fallbackAction,
  };
}

/**
 * @typedef {Object} EndpointMeta
 * @property {string} name
 * @property {string} domain
 * @property {string} method
 * @property {string} path
 * @property {string} id
 */

/**
 * Сканирует папку controllers, динамически импортирует классы
 * и регистрирует их методы как энд-поинты.
 * @returns {Promise<number>} количество зарегистрированных энд-поинтов
 */
export async function loadControllers() {
  if (isControllerLoaded) {
    console.log(`[loader] Controllers already loaded. Returning cached size.`);
    return getRegistrySize();
  }

  console.log(`[loader] Scanning controllers in: ${CONTROLLERS_PATH}`);
  let registeredCount = 0;

  const env = loadEnv(undefined, { useCache: true });

  try {
    const files = await fs.readdir(CONTROLLERS_PATH, { withFileTypes: true });

    for (const dirent of files) {
      if (
        !dirent.isFile() ||
        !dirent.name.endsWith('.js') ||
        dirent.name === 'index.js'
      ) {
        if (dirent.isDirectory()) {
          console.log(`[loader] Skipping directory: ${dirent.name}`);
        } else {
          console.log(`[loader] Skipping non-controller file: ${dirent.name}`);
        }
        continue;
      }

      if (
        dirent.name === 'BaseController.js' ||
        dirent.name.startsWith('Abstract')
      ) {
        console.log(`[loader] Skipping base controller: ${dirent.name}`);
        continue;
      }

      const absolutePath = path.join(CONTROLLERS_PATH, dirent.name);
      const fileUrl =
        path.normalize(absolutePath).startsWith('/')
          ? `file://${absolutePath}`
          : `file:///${absolutePath}`;

      let module;
      try {
        module = await import(`${fileUrl}?update=${Date.now()}`);

        let ControllerClass = module.default;
        let controllerInstance;

        if (
          typeof ControllerClass === 'function' &&
          /^\s*class\s+/.test(ControllerClass.toString())
        ) {
          controllerInstance = new ControllerClass(env);
        } else if (
          module.default &&
          module.default.constructor &&
          module.default.constructor.name
        ) {
          controllerInstance = module.default;
        }

        if (
          controllerInstance &&
          controllerInstance.constructor &&
          controllerInstance.constructor.name
        ) {
          const registryName = controllerInstance.constructor.name;
          const domainName =
            controllerInstance.constructor.CONTROLLER_NAME || registryName;

          try {
            const methodNames = Object.getOwnPropertyNames(
              Object.getPrototypeOf(controllerInstance)
            );

            for (const methodName of methodNames) {
              const method = controllerInstance[methodName];

              if (
                typeof method === 'function' &&
                methodName !== 'constructor' &&
                !['post', 'saveArtifact', 'getArtifact'].includes(methodName) &&
                !methodName.startsWith('_')
              ) {
                const methodString = method.toString();
                const endpointCall = extractEndpointCallInfo(methodString, methodName);
                const finalMethod = endpointCall.httpMethod;
                const actionName = endpointCall.action;
 
                /** @type {EndpointMeta} */
                const meta = {
                  name: methodName,
                  domain: domainName,
                  method: finalMethod,
                  path: `/api/v1/${domainName}/${actionName}`,
                  id: `${registryName}.${methodName}`,
                };

                registerEndpoint({
                  id: meta.id,
                  meta: meta,
                  execute: method.bind(controllerInstance),
                });

                console.log(
                  `[${String(++counter).padStart(3, ' ')}] ${registryName}.${methodName}  ${finalMethod.padEnd(4)}  ${meta.path}`
                );
                registeredCount++;
              }
            }
          } catch (err) {
            console.error(
              `[loader] CRITICAL: Failed to process methods for ${dirent.name}. Skipping methods...`
            );
            console.error(`[loader] Error details: ${err.message}`);
            if (err.stack) console.error(err.stack);
            else console.error(err);
          }
        }

        // статические экспорты
        for (const [exportName, exportedFunction] of Object.entries(module)) {
          if (
            typeof exportedFunction === 'function' &&
            exportedFunction.meta &&
            !controllerInstance
          ) {
            /** @type {EndpointMeta} */
            const meta = exportedFunction.meta;
            const endpointId = meta.id || `${meta.domain}.${meta.name.split('/').pop()}`;

            registerEndpoint({
              id: endpointId,
              meta: meta,
              execute: exportedFunction,
            });

            console.log(
              `[${String(++counter).padStart(3, ' ')}] ${endpointId}  ${meta.method.padEnd(4)}  ${meta.path}`
            );
            registeredCount++;
          }
        }

        console.log(`[loader] DEBUG: Successfully finished processing file: ${dirent.name}`);
      } catch (err) {
        console.error(
          `[loader] FATAL ERROR processing controller ${dirent.name}. Check for syntax errors or constructor issues.`
        );
        console.error(`[loader] Error details: ${err.message}`);
        if (err.stack) console.error(err.stack);
        else console.error(err);
        continue;
      }
    }

    isControllerLoaded = true;
    console.log(`[loader] Successfully loaded and registered ${registeredCount} endpoints.`);
    return registeredCount;
  } catch (err) {
    console.error(
      `[loader] FATAL ERROR during controller loading (File system error or initial setup): ${err.message}`
    );
    console.error(err.stack);
    return 0;
  }
}
