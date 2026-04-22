import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'LoginConfigByAuthToken',
  name: 'Auth/LoginConfig (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/LoginConfig',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
