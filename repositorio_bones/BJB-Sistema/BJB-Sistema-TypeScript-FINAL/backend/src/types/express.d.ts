import type { UsuarioToken } from '../middleware/auth';

declare global {
  namespace Express {
    interface Request {
      usuario?: UsuarioToken;
    }
  }
}
export {};
