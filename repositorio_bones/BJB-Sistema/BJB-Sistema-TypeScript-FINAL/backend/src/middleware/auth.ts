import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface UsuarioToken {
  id: number;
  nome: string;
  email: string;
  papel: string;
}

export function autenticar(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ erro: 'Token de autenticação não informado.' });
    return;
  }
  try {
    req.usuario = jwt.verify(token, process.env.JWT_SECRET as string) as UsuarioToken;
    next();
  } catch {
    res.status(401).json({ erro: 'Token inválido ou expirado.' });
  }
}
