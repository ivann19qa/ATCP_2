import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'Validate2FAByAuthToken',
  name: 'Auth/Validate2FA (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/Validate2FA',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
