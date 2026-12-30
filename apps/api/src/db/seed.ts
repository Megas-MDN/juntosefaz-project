import { hash } from '@node-rs/argon2';
import { credentialsSchema } from '@livraria/shared';
import { count } from 'drizzle-orm';
import { DEMO_ACCOUNTS } from '../demo.js';
import { createDb } from './client.js';
import { books, users } from './schema.js';

const catalog = [
  ['Dom Casmurro', 'Machado de Assis', 3490, 'Bentinho revisita o passado e as dúvidas sobre Capitu.'],
  ['Memórias Póstumas de Brás Cubas', 'Machado de Assis', 3690, 'Um defunto autor conta a própria vida com ironia.'],
  ['O Cortiço', 'Aluísio Azevedo', 3290, 'A vida coletiva em uma habitação popular do Rio de Janeiro.'],
  ['Iracema', 'José de Alencar', 2590, 'A lenda da origem do Ceará em prosa poética.'],
  ['Triste Fim de Policarpo Quaresma', 'Lima Barreto', 3190, 'Um patriota idealista enfrenta a realidade da República.'],
  ['Os Sertões', 'Euclides da Cunha', 5990, 'Relato da Guerra de Canudos.'],
  ['Senhora', 'José de Alencar', 2990, 'Amor, orgulho e dinheiro na corte do século XIX.'],
  ['A Moreninha', 'Joaquim Manuel de Macedo', 2490, 'Uma aposta entre estudantes vira romance.'],
  ['Quincas Borba', 'Machado de Assis', 3590, 'Rubião herda uma fortuna, um cachorro e uma filosofia.'],
  ['O Ateneu', 'Raul Pompeia', 2890, 'Memórias de um internato e de suas crueldades.'],
  ['Inocência', 'Visconde de Taunay', 2690, 'Um amor proibido no sertão do Mato Grosso.'],
  ['Clara dos Anjos', 'Lima Barreto', 2790, 'Preconceito e desigualdade no subúrbio carioca.'],
  ['Lucíola', 'José de Alencar', 2690, 'O romance entre Paulo e a cortesã Lúcia.'],
] as const;

const { DATABASE_URL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, DEMO_MODE } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL não definida');
const admin = credentialsSchema.parse({ email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD });

const { db, pool } = createDb(DATABASE_URL);
try {
  await db
    .insert(users)
    .values({ email: admin.email, passwordHash: await hash(admin.password), role: 'admin' })
    .onConflictDoNothing();
  if (DEMO_MODE === 'true') {
    for (const { email, password, role } of DEMO_ACCOUNTS) {
      const passwordHash = await hash(password);
      await db
        .insert(users)
        .values({ email, passwordHash, role })
        .onConflictDoUpdate({ target: users.email, set: { passwordHash, role } });
    }
  }
  const [existing] = await db.select({ total: count() }).from(books);
  if (!existing?.total) {
    await db.insert(books).values(
      catalog.map(([title, author, priceCents, description]) => ({ title, author, priceCents, description })),
    );
  }
  console.log('Seed concluído');
} finally {
  await pool.end();
}
