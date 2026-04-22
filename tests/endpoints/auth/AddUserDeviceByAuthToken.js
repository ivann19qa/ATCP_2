import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'AddUserDeviceByAuthToken',
  name: 'Auth/AddUserDevice (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/AddUserDevice',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
