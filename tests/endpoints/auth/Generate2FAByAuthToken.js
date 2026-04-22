import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'Generate2FAByAuthToken',
  name: 'Auth/Generate2FA (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/Generate2FA',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
