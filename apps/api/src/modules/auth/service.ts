import { hash, verify } from '@node-rs/argon2';
import type { Role, User } from '@livraria/shared';
import { eq } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import type { Db } from '../../db/client.js';
import { users } from '../../db/schema.js';
import { isDemoEmail } from '../../demo.js';
import { AppError, conflict } from '../../lib/errors.js';

export const SESSION_SECONDS = 2 * 60 * 60;

export function createAuthService(db: Db, secret: string, demoMode: boolean) {
  // Usado quando o e-mail não existe, para o tempo de resposta não revelar isso.
  const dummyHash = hash('senha-inexistente');
  const publicUser = (u: { id: string; email: string; role: Role }): User => ({ id: u.id, email: u.email, role: u.role });

  return {
    async register(email: string, password: string): Promise<User> {
      const [user] = await db
        .insert(users)
        .values({ email, passwordHash: await hash(password) })
        .onConflictDoNothing()
        .returning();
      if (!user) throw conflict('email_in_use', 'E-mail já cadastrado');
      return publicUser(user);
    },

    async login(email: string, password: string): Promise<User> {
      const [user] = await db.select().from(users).where(eq(users.email, email));
      const valid = await verify(user?.passwordHash ?? (await dummyHash), password);
      // Desligar o modo de demonstração bloqueia as contas mesmo que ainda existam no banco.
      const blocked = !demoMode && isDemoEmail(email);
      if (!user || !valid || blocked) throw new AppError(401, 'invalid_credentials', 'E-mail ou senha incorretos');
      return publicUser(user);
    },

    issueToken: (user: User) =>
      jwt.sign({}, secret, { subject: user.id, algorithm: 'HS256', expiresIn: SESSION_SECONDS }),

    /** Relê o usuário no banco para que mudanças de papel valham imediatamente. */
    async userFromToken(token: string): Promise<User | null> {
      let id: string | undefined;
      try {
        const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
        if (typeof payload !== 'string') id = payload.sub;
      } catch {
        return null;
      }
      if (!id) return null;
      const [user] = await db.select().from(users).where(eq(users.id, id));
      return user ? publicUser(user) : null;
    },
  };
}
export type AuthService = ReturnType<typeof createAuthService>;
