import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'DisableUserDeviceByAuthToken',
  name: 'Auth/DisableUserDevice (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/DisableUserDevice',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
