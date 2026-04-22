import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'DeleteUserDeviceByAuthToken',
  name: 'Auth/DeleteUserDevice (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/DeleteUserDevice',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
