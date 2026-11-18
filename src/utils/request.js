import axios from 'axios';
import router from '@/router';
import { doLogout, getCookie } from '@/utils/auth';

const baseURL = process.env.VUE_APP_NETEASE_API_URL || '/api';
const service = axios.create({ baseURL, withCredentials: true, timeout: 22000 });
service.interceptors.request.use(config => {
  const params = { ...(config.params || {}) };
  const cookie = getCookie('MUSIC_U');
  const csrf = getCookie('__csrf');
  // Cookies belong to this browser. Body transport avoids putting login tokens
  // and passwords in URLs, access logs, browser history, or shared caches.
  config.method = 'post';
  config.data = { ...params, ...(config.data || {}), timestamp: Date.now() };
  if (cookie) config.data.cookie = `MUSIC_U=${cookie};${csrf ? ` __csrf=${csrf};` : ''}`;
  delete config.params;
  return config;
});
service.interceptors.response.use(response => response.data, error => {
  if (error.response?.data?.code === 301 && !String(error.config?.url).includes('/logout') && !location.hash.includes('/login')) {
    doLogout();
    router.push({ path: '/login/account' });
  }
  return Promise.reject(error);
});
export default service;
