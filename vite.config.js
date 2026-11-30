import { defineConfig, loadEnv } from 'vite';
import api from './api/civic.js';
export default defineConfig(({mode}) => {
  Object.assign(process.env, loadEnv(mode,process.cwd(),['TURSO_','CIVICFIX_']));
  return {plugins:[{name:'local-civic-api',configureServer(server) {
    server.middlewares.use('/api/civic',api);
  }}]};
});
