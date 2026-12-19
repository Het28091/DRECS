import axios from 'axios';
import { API_BASE_URL } from './constants';

const api = axios.create({ baseURL: API_BASE_URL, withCredentials: true, timeout: 30000 });
let account = '';
export function setAccount(id: string) { account = id; }

api.interceptors.request.use(config => {
  if (account) config.headers['X-DRECS-Account'] = account;
  return config;
});
api.interceptors.response.use(response => response, error => {
  if (typeof window !== 'undefined' && error.response?.status === 401 && account &&
      error.config?.headers?.['X-DRECS-Account'] === account) {
    window.dispatchEvent(new Event('drecs:expired'));
  }
  return Promise.reject(error);
});
export default api;
