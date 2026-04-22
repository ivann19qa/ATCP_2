import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'ValidateUserDeviceByAuthToken',
  name: 'Auth/ValidateUserDevice (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/ValidateUserDevice',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
