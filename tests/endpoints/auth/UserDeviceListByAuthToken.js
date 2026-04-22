import { executeAuthFlowRequest } from '../../common/authFlowRequest.js';

export const meta = {
  id: 'UserDeviceListByAuthToken',
  name: 'Auth/UserDeviceList (by auth token)',
  domain: 'auth',
  method: 'POST',
  path: '/UserDeviceList',
};

export default async function execute(options = {}) {
  return executeAuthFlowRequest(meta, options);
}
