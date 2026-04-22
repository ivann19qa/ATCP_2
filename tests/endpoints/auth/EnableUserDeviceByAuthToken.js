import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'EnableUserDeviceByAuthToken',
  name: 'Auth/EnableUserDevice (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/EnableUserDevice',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
