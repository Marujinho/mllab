/**
 * Vercel Function única de /api/* (vercel.json reescreve /api/:path* para cá). O roteamento,
 * a sessão e as checagens ficam em server/account; aqui só o ambiente de produção.
 */
import { buildAccountApp, restoreApiPath } from '../server/account/app.js';

const handle = buildAccountApp(process.env);

export default {
  fetch(request: Request): Promise<Response> {
    return handle(restoreApiPath(request));
  },
};
